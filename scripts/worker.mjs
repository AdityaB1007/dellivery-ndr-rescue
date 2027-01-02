import { pathToFileURL } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';
import { makeRuntime } from '../lib/runtime.mjs';
import { pause } from '../lib/tms.mjs';
import { AppError } from '../lib/security.mjs';
import { importWorkspacePage } from '../lib/workspace.mjs';

// Neon Free needs at least five minutes without queries to suspend its compute.
// These limits bound background work; interactive requests can still wake it.
export const economyIdleMs = 20 * 60_000;
export const economyBudgetMs = 90_000;

export async function economyCycle(runtime, { clock = Date.now, log = console, signal,
  importPage = importWorkspacePage, budgetMs = economyBudgetMs } = {}) {
  const { rescue, store, pilotKey } = runtime;
  const started = clock();
  const withinBudget = () => !signal?.aborted && clock() - started < budgetMs;
  try {
    await rescue.runDue();
    if (withinBudget()) await importPage(runtime, clock);
    if (pilotKey && withinBudget()) {
      try {
        await rescue.poll(pilotKey, signal, { maxPages: 1 });
      } catch (error) {
        const code = error instanceof AppError && /^(tms_|unexpected_tms_|invalid_tms_)/.test(error.message)
          ? error.message : 'poll_unavailable';
        log.error('poll_failed', { code });
        await store.tx(tx => tx.put('system', 'poll_error', 'system', { at: clock(), code })).catch(() => {});
      }
    }
    // Continue a limited number of workspace pages while this compute is awake.
    for (let page = 1; page < 4 && withinBudget(); page++) {
      if (!await importPage(runtime, clock)) break;
    }
  } finally {
    const at = clock();
    await store.tx(tx => tx.put('system', 'worker', 'system', { at, nextAt: at + economyIdleMs, mode: 'economy' }));
  }
}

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

export async function economyWorker(runtime, { clock = Date.now, log = console, signal,
  sleep = ms => wait(ms, undefined, { signal }).catch(error => { if (error.name !== 'AbortError') throw error; }) } = {}) {
  while (!signal?.aborted) {
    try {
      await economyCycle(runtime, { clock, log, signal });
    } catch {
      log.error('background_job_failed');
    }
    if (!signal?.aborted) await sleep(economyIdleMs);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const controller = new AbortController();
  process.on('SIGTERM', () => controller.abort());
  process.on('SIGINT', () => controller.abort());
  let runtime;
  try {
    runtime = await makeRuntime();
    await economyWorker(runtime, { signal: controller.signal });
  } catch {
    console.error('worker_startup_failed');
    process.exitCode = 1;
  } finally {
    await runtime?.store.close();
  }
}
