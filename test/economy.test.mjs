import test from 'node:test';
import assert from 'node:assert/strict';
import { economyCycle, economyIdleMs, economyWorker } from '../scripts/worker.mjs';
import { createAgentHarness, baseline } from './harness.mjs';
import { demoEvent, demoKey } from './fake-tms.mjs';
import { createWorkspace } from '../lib/workspace.mjs';
import { createHandler } from '../lib/http.mjs';

test('economy cycle bounds workspace pages, pilot pages and records next wake', async () => {
  let now = baseline;
  let imports = 0;
  let pollOptions;
  let heartbeat;
  let dueCalls = 0;
  const runtime = {
    pilotKey: 'pilot',
    rescue: { runDue: async () => { dueCalls++; }, poll: async (_key, _signal, options) => { pollOptions = options; } },
    store: { tx: async run => run({ put: async (_kind, _id, _scope, value) => { heartbeat = value; } }) }
  };
  await economyCycle(runtime, { clock: () => now, importPage: async () => { imports++; now += 1000; return true; } });
  assert.equal(dueCalls, 1);
  assert.equal(imports, 4);
  assert.deepEqual(pollOptions, { maxPages: 1 });
  assert.equal(heartbeat.mode, 'economy');
  assert.equal(heartbeat.nextAt - heartbeat.at, economyIdleMs);
});

test('economy worker idles after each cycle and honors shutdown', async () => {
  const controller = new AbortController();
  let delay;
  const runtime = { rescue: { runDue: async () => {} }, store: { tx: async run => run({ put: async () => {} }) } };
  await economyWorker(runtime, { signal: controller.signal, sleep: async ms => { delay = ms; controller.abort(); },
    log: { error: () => {} } });
  assert.equal(delay, economyIdleMs);
});

test('bounded polling persists its next page for the next cycle', async t => {
  const events = Array.from({ length: 101 }, (_, i) => demoEvent({ id: `bounded-${i}`, now: baseline }));
  const h = await createAgentHarness({ initial: events });
  t.after(() => h.store.close());
  await h.rescue.poll(demoKey, undefined, { maxPages: 1 });
  assert.equal((await h.rescue.queue(demoKey)).total, 50);
  await h.rescue.poll(demoKey, undefined, { maxPages: 1 });
  assert.equal((await h.rescue.queue(demoKey)).total, 100);
  await h.rescue.poll(demoKey, undefined, { maxPages: 1 });
  assert.equal((await h.rescue.queue(demoKey)).total, 101);
});

test('workspace starts are limited without creating extra sandbox tenants', async t => {
  const h = await createAgentHarness();
  t.after(() => h.store.close());
  let created = 0;
  const runtime = { store: h.store, rescue: h.rescue, security: h.security,
    tms: { ...h.tms, createWorkspace: async () => `limited-workspace-${++created}` } };
  const clock = () => baseline;
  assert.ok((await createWorkspace(runtime, clock)).workspace);
  assert.ok((await createWorkspace(runtime, clock)).workspace);
  const blocked = await createWorkspace(runtime, clock);
  assert.equal(blocked.retryAfter, 24 * 60 * 60);
  assert.equal(created, 2);
});

test('active workspace queue assists its own import at most once per 30 seconds', async t => {
  const events = Array.from({ length: 101 }, (_, i) => demoEvent({ id: `assisted-${i}`, now: baseline }));
  const h = await createAgentHarness({ initial: events });
  t.after(() => h.store.close());
  const runtime = { store: h.store, rescue: h.rescue, security: h.security, workspaceEnabled: true,
    tms: { ...h.tms, createWorkspace: async () => 'assisted-workspace-key' } };
  const handle = createHandler(runtime);
  const start = await handle(new Request('https://local.test/api/ops/workspace', { method: 'POST',
    headers: { 'Content-Type': 'application/json' }, body: '{}' }));
  assert.equal(start.status, 200);
  const cookie = start.headers.get('set-cookie').split(';')[0];
  const queue = async () => (await handle(new Request('https://local.test/api/ops/queue', { headers: { cookie } }))).json();
  assert.equal((await queue()).workspace.imported, 50);
  assert.equal((await queue()).workspace.imported, 50);
  await h.store.tx(async tx => {
    const [workspace] = await tx.list('workspace');
    await tx.put('workspace', workspace.id, workspace.tenant, { ...workspace, lastAssistAt: Date.now() - 31_000 });
  });
  assert.equal((await queue()).workspace.imported, 100);
});

test('failed workspace provisioning does not consume a creation allowance', async t => {
  const h = await createAgentHarness();
  t.after(() => h.store.close());
  let failures = 0;
  const runtime = { store: h.store, rescue: h.rescue, security: h.security,
    tms: { ...h.tms, createWorkspace: async () => {
      if (failures++ < 2) throw new Error('sandbox offline');
      return 'retry-workspace-key';
    } } };
  await assert.rejects(createWorkspace(runtime, () => baseline));
  await assert.rejects(createWorkspace(runtime, () => baseline));
  assert.ok((await createWorkspace(runtime, () => baseline)).workspace);
});

test('pilot reminders start when the customer opens the chat, not when the event is imported', async t => {
  const event = demoEvent({ id: 'pilot-open', now: baseline });
  const h = await createAgentHarness({ initial: [event] });
  t.after(() => h.store.close());
  await h.rescue.poll(demoKey);
  const [c] = await h.store.tx(tx => tx.list('conversation'));
  assert.equal(await h.store.tx(tx => tx.get('silence', c.id)), null);
  await h.rescue.view(c.id, { share: c.share });
  const job = await h.store.tx(tx => tx.get('silence', c.id));
  assert.equal(job.stage, 'remind');
  assert.equal(job.nextAt, h.clock() + 30 * 60_000);
});

test('old unopened pilot reminder jobs are cancelled without sending a reminder', async t => {
  const event = demoEvent({ id: 'pilot-old-reminder', now: baseline });
  const h = await createAgentHarness({ initial: [event] });
  t.after(() => h.store.close());
  await h.rescue.poll(demoKey);
  const [c] = await h.store.tx(tx => tx.list('conversation'));
  await h.store.tx(tx => tx.put('silence', c.id, c.tenant, { id: c.id, stage: 'remind', nextAt: h.clock() }));
  await h.rescue.runDue({ deferDeliveryChecks: true });
  assert.equal((await h.store.tx(tx => tx.get('silence', c.id))).nextAt, null);
  assert.equal((await h.rescue.view(c.id, { ops: true })).timeline.filter(item => item.type === 'reminder_sent').length, 0);
});
