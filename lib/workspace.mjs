import { randomUUID } from 'node:crypto';
import { AppError } from './security.mjs';

const hour = 60 * 60_000;

export async function createWorkspace(runtime, clock = Date.now) {
  const now = clock();
  const retryAfter = await runtime.store.tx(async tx => {
    const current = await tx.get('system', 'workspace_starts');
    const times = (current?.times ?? []).filter(at => at > now - hour);
    if (times.length >= 6) return Math.ceil((Math.min(...times) + hour - now) / 1000);
    await tx.put('system', 'workspace_starts', 'system', { times: [...times, now] });
    return 0;
  });
  if (retryAfter) return { retryAfter };
  const key = await runtime.tms.createWorkspace();
  const tenant = runtime.security.id('tenant', key);
  const workspace = {
    id: randomUUID(), tenant, page: 1, imported: 0,
    status: 'importing', createdAt: now, until: now + 8 * hour, nextAt: now
  };
  await runtime.store.tx(async tx => {
    if (key === runtime.pilotKey || key === runtime.demoKey || await tx.get('tenant', tenant)) {
      throw new AppError('workspace_tenant_conflict', 503);
    }
    await tx.put('tenant', tenant, tenant, { id: tenant, key: runtime.security.seal(key) });
    await tx.put('workspace', workspace.id, tenant, workspace);
  });
  return { workspace };
}

export async function importWorkspacePage(runtime, clock = Date.now) {
  const lease = randomUUID();
  const job = await runtime.store.tx(async tx => {
    const [due] = await tx.due('workspace', clock(), 1);
    if (!due) return null;
    if (due.until <= clock()) {
      const operations = await tx.list('operation', due.tenant);
      if (operations.some(operation => ['pending', 'writing'].includes(operation.status))) {
        await tx.put('workspace', due.id, due.tenant, { ...due, status: 'expired', nextAt: clock() + hour });
        return null;
      }
      for (const kind of ['message', 'turn']) await tx.deleteByConversation(kind, due.tenant);
      await tx.deleteByConversation('event', due.tenant, 'shipment');
      for (const kind of ['conversation', 'operation', 'silence', 'handoff_reply', 'delivery_check', 'suppression', 'brand', 'tenant', 'budget']) {
        await tx.deleteScoped(kind, due.tenant);
      }
      await tx.deleteScoped('workspace', due.tenant);
      return null;
    }
    await tx.put('workspace', due.id, due.tenant, { ...due, lease, nextAt: clock() + 90_000 });
    return due;
  });
  if (!job) return false;
  try {
    const tenant = await runtime.store.tx(tx => tx.get('tenant', job.tenant));
    if (!tenant) throw new Error('tenant_missing');
    const auth = { id: job.tenant, key: runtime.security.open(tenant.key) };
    const page = await runtime.tms.page(auth, job.page);
    await runtime.rescue.ingest(auth, page.events, 'workspace');
    await runtime.store.tx(async tx => {
      const current = await tx.get('workspace', job.id);
      if (current?.lease !== lease) return;
      await tx.put('workspace', job.id, job.tenant, {
        ...current, page: page.next, imported: job.imported + page.events.length,
        status: page.next === null ? 'ready' : 'importing',
        nextAt: page.next === null ? job.until : clock(), lease: null, error: null
      });
    });
  } catch {
    await runtime.store.tx(async tx => {
      const current = await tx.get('workspace', job.id);
      if (current?.lease !== lease) return;
      await tx.put('workspace', job.id, job.tenant, { ...current, error: 'tms_unavailable', nextAt: clock() + 30_000, lease: null });
    });
  }
  return true;
}
