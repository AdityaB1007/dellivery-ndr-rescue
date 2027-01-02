import { AppError, equal } from './security.mjs';
import { createWorkspace, importWorkspacePage } from './workspace.mjs';

const json = (value, status = 200, headers = {}) => Response.json(value, {
  status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers }
});
const sessionCookie = 'ndr_ops';
const duration = 8 * 60 * 60 * 1000;
const getCookie = (request, name) => request.headers.get('cookie')?.split(';').map(value => value.trim()).find(value => value.startsWith(`${name}=`))?.slice(name.length + 1);

async function body(request) {
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) throw new AppError('json_required', 415);
  const value = await request.text();
  if (value.length > 12000) throw new AppError('request_too_large', 413);
  try {
    const result = JSON.parse(value);
    if (!result || typeof result !== 'object' || Array.isArray(result)) throw new Error();
    return result;
  } catch {
    throw new AppError('invalid_json');
  }
}
function session(request, runtime) {
  try {
    const token = getCookie(request, sessionCookie);
    if (!token || token.length > 800 || !/^[A-Za-z0-9_-]+$/.test(token)) throw new Error();
    const value = runtime.security.open(token);
    if (!['ops', 'workspace'].includes(value.type) || typeof value.actor !== 'string' || value.until < Date.now() ||
        (value.type === 'workspace' && (typeof value.tenant !== 'string' || typeof value.workspaceId !== 'string'))) throw new Error();
    return value;
  } catch {
    throw new AppError('ops_login_required', 401);
  }
}
function sameOrigin(request) {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) throw new AppError('origin_rejected', 403);
}
function shareToken(request) {
  return request.headers.get('authorization')?.match(/^Bearer ([A-Za-z0-9_-]+)$/)?.[1];
}

export function createHandler(runtime) {
  const { rescue, store } = runtime;
  return async request => {
    try {
      const url = new URL(request.url);
      const method = request.method;
      const route = url.pathname.replace(/\/$/, '');
      if (route === '/api/health' && method === 'GET') {
        const state = await store.tx(async tx => {
          const worker = await tx.get('system', 'worker');
          return { workerAt: worker?.at ?? null, workerMode: worker?.mode ?? 'continuous',
            nextWorkerAt: worker?.nextAt ?? null, polledAt: (await tx.get('system', 'poll'))?.at ?? null };
        });
        return json({ status: 'ready', ...state });
      }
      if (route === '/api/eval/conversations' && method === 'POST' && runtime.evalEnabled) {
        const input = await body(request);
        return json(await rescue.start(input.awb, input.tms_api_key));
      }
      const evalTurn = route.match(/^\/api\/eval\/conversations\/([A-Za-z0-9_-]+)\/messages$/);
      if (evalTurn && method === 'POST' && runtime.evalEnabled) {
        return json(await rescue.receive(evalTurn[1], (await body(request)).text, { grader: true }));
      }
      const chat = route.match(/^\/api\/chat\/([A-Za-z0-9_-]+)(\/messages)?$/);
      if (chat) {
        const share = shareToken(request);
        if (method === 'GET' && !chat[2]) return json(await rescue.view(chat[1], { share }));
        if (method === 'POST' && chat[2]) {
          const input = await body(request);
          return json(await rescue.receive(chat[1], input.text, { share, requestId: input.request_id }));
        }
      }
      if (route === '/api/ops/workspace' && method === 'POST' && runtime.workspaceEnabled) {
        sameOrigin(request);
        const { workspace, retryAfter } = await createWorkspace(runtime);
        if (retryAfter) throw new AppError('workspace_busy', 429, retryAfter);
        const token = runtime.security.seal({ type: 'workspace', actor: 'Reviewer', workspaceId: workspace.id, tenant: workspace.tenant, until: workspace.until });
        return json({ operator: 'Reviewer' }, 200, { 'Set-Cookie': `${sessionCookie}=${token}; Max-Age=${duration / 1000}; Path=/api/ops; HttpOnly; SameSite=Strict${url.protocol === 'https:' ? '; Secure' : ''}` });
      }
      if (route === '/api/ops/login' && method === 'POST') {
        sameOrigin(request);
        const input = await body(request);
        const who = String(input.operator ?? '').trim();
        const attemptId = runtime.security.id('ops_login', request.headers.get('x-vercel-forwarded-for') ?? 'local');
        const limited = await store.tx(async tx => {
          const now = Date.now();
          const entry = await tx.get('login_limit', attemptId);
          const count = entry && now < entry.until ? entry.count : 0;
          if (count >= 12) return true;
          await tx.put('login_limit', attemptId, 'ops', { count: count + 1, until: count ? entry.until : now + 60_000 });
          return false;
        });
        if (limited) throw new AppError('login_rate_limited', 429, 60);
        if (!/^[\p{L}\p{N} ._-]{1,48}$/u.test(who) || !runtime.opsPassword || !equal(input.password, runtime.opsPassword)) throw new AppError('invalid_ops_login', 401);
        const token = runtime.security.seal({ type: 'ops', actor: who, until: Date.now() + duration });
        return json({ operator: who }, 200, { 'Set-Cookie': `${sessionCookie}=${token}; Max-Age=${duration / 1000}; Path=/api/ops; HttpOnly; SameSite=Strict${url.protocol === 'https:' ? '; Secure' : ''}` });
      }
      if (!route.startsWith('/api/ops/')) throw new AppError('not_found', 404);
      const current = session(request, runtime);
      const actor = current.actor;
      const workspace = current.type === 'workspace' ? await store.tx(tx => tx.get('workspace', current.workspaceId)) : null;
      if (current.type === 'workspace' && (!workspace || workspace.tenant !== current.tenant || workspace.until <= Date.now())) throw new AppError('ops_login_required', 401);
      if (method !== 'GET') sameOrigin(request);
      if (route === '/api/ops/logout' && method === 'POST') {
        return json({ ok: true }, 200, { 'Set-Cookie': `${sessionCookie}=; Max-Age=0; Path=/api/ops; HttpOnly; SameSite=Strict` });
      }
      if (route === '/api/ops/queue' && method === 'GET') {
        if (workspace?.status === 'importing') {
          const now = Date.now();
          const assist = await store.tx(async tx => {
            const currentWorkspace = await tx.get('workspace', workspace.id);
            if (!currentWorkspace || currentWorkspace.status !== 'importing' ||
                currentWorkspace.until <= now || (currentWorkspace.lastAssistAt ?? 0) + 30_000 > now) return false;
            await tx.put('workspace', workspace.id, workspace.tenant, { ...currentWorkspace, lastAssistAt: now });
            return true;
          });
          if (assist) await importWorkspacePage(runtime, Date.now, workspace.id);
        }
        const queue = await rescue.queue(workspace ? undefined : runtime.pilotKey, Object.fromEntries(url.searchParams), workspace?.tenant);
        const latestWorkspace = workspace ? await store.tx(tx => tx.get('workspace', workspace.id)) : null;
        return json({ operator: actor, ...queue, workspace: latestWorkspace ? { status: latestWorkspace.status, imported: latestWorkspace.imported, page: latestWorkspace.page, error: latestWorkspace.error ?? null } : null });
      }
      const opsChat = route.match(/^\/api\/ops\/conversations\/([A-Za-z0-9_-]+)(?:\/(claim|release|reply|action))?$/);
      if (opsChat) {
        if (method === 'GET' && !opsChat[2]) return json(await rescue.view(opsChat[1], { ops: true, tenant: workspace?.tenant }));
        if (method === 'POST' && opsChat[2]) {
          const input = await body(request);
          return json(await rescue.operate(opsChat[1], actor, opsChat[2], opsChat[2] === 'reply' ? input.text : input, workspace?.tenant));
        }
      }
      if (route === '/api/ops/brands' && method === 'GET') {
        return json(await rescue.getBrand(url.searchParams.get('brand') ?? '', workspace?.tenant));
      }
      if (route === '/api/ops/brands' && method === 'PUT') {
        const input = await body(request);
        return json(await rescue.setBrand(input.brand, input.config, workspace?.tenant));
      }
      throw new AppError('not_found', 404);
    } catch (error) {
      if (error instanceof AppError) return json({ error: error.message }, error.status, error.retryAfter ? { 'Retry-After': String(error.retryAfter) } : {});
      console.error('request_failed', { type: error?.name === 'SyntaxError' ? 'syntax' : 'internal' });
      return json({ error: 'service_unavailable' }, 503);
    }
  };
}

