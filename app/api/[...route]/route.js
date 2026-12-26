import { createHandler } from '../../../lib/http.mjs';
import { getRuntime } from '../../../lib/runtime.mjs';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

async function handle(request) {
  try {
    return await createHandler(await getRuntime())(request);
  } catch {
    return Response.json({ error: 'deployment_not_ready' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}

export { handle as GET, handle as POST, handle as PUT };
