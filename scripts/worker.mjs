import { pathToFileURL } from 'node:url';
import { makeRuntime } from '../lib/runtime.mjs';
import { pause } from '../lib/tms.mjs';
import { AppError } from '../lib/security.mjs';
import { importWorkspacePage } from '../lib/workspace.mjs';

export async function worker(runtime, { interval = 5000, pollEvery = 300_000, clock = Date.now, log = console, signal } = {}) {
  const { rescue, store, pilotKey } = runtime;
  let nextPoll = 0;
  let polling;
  let heartbeatAt = 0;
  let workspaceImport;
  while (!signal?.aborted) {
    const now = clock();
    try {
      if (now >= heartbeatAt) {
        await store.tx(tx => tx.put('system', 'worker', 'system', { at: now }));
        heartbeatAt = now + 30_000;
      }
      if (pilotKey && !polling && now >= nextPoll) {
        nextPoll = now + pollEvery;
        polling = rescue.poll(pilotKey, signal).catch(async error => {
          const code = error instanceof AppError && /^(tms_|unexpected_tms_|invalid_tms_)/.test(error.message)
            ? error.message : 'poll_unavailable';
          log.error('poll_failed', { code });
          await store.tx(tx => tx.put('system', 'poll_error', 'system', { at: clock(), code })).catch(() => {});
        }).finally(() => { polling = undefined; });
      }
      if (!workspaceImport) {
        workspaceImport = importWorkspacePage(runtime, clock).catch(() => {
          log.error('workspace_import_failed');
        }).finally(() => { workspaceImport = undefined; });
      }
      await rescue.runDue({ deferDeliveryChecks: Boolean(polling) });
    } catch {
      log.error('background_job_failed');
    }
    if (!signal?.aborted) await pause(interval);
  }
  await polling;
  await workspaceImport;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const controller = new AbortController();
  process.on('SIGTERM', () => controller.abort());
  process.on('SIGINT', () => controller.abort());
  let runtime;
  try {
    runtime = await makeRuntime();
    await worker(runtime, { signal: controller.signal });
  } catch {
    console.error('worker_startup_failed');
    process.exitCode = 1;
  } finally {
    await runtime?.store.close();
  }
}
