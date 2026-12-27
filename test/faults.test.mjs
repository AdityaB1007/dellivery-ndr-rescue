import test from 'node:test';
import assert from 'node:assert/strict';
import { createAgentHarness, baseline } from './harness.mjs';
import { demoEvent } from './fake-tms.mjs';

test('seeded transient 500/429 faults and lost acknowledgements preserve one write', async () => {
  for (let seed = 1; seed <= 12; seed++) {
    const event = demoEvent({ id: `fault-${seed}`, now: baseline });
    let state = seed;
    let failures = 0;
    const h = await createAgentHarness({ initial: [event], dropFirstWrite: true, fetcher: (transport, url, request) => {
      if (new URL(url).pathname === '/v1/ndr' && failures < 2) {
        state = (state * 48271) % 2147483647;
        failures++;
        const status = state % 2 ? 500 : 429;
        return Response.json({}, { status, headers: status === 429 ? { 'Retry-After': '1' } : {} });
      }
      return transport.fetch(url, request);
    } });
    try {
      const { conversation_id } = await h.rescue.start(event.awb, `fault-key-${seed}`);
      await h.rescue.receive(conversation_id, 'Tomorrow morning please', { grader: true });
      await h.rescue.receive(conversation_id, 'Yes', { grader: true });
      assert.equal(h.transport.ledger.get(event.awb)?.length, 1, `seed ${seed}`);
    } finally { await h.store.close(); }
  }
});

test('concurrent confirmations never create two TMS writes', async t => {
  const event = demoEvent({ id: 'concurrent', now: baseline });
  const h = await createAgentHarness({ initial: [event], dropFirstWrite: true });
  t.after(() => h.store.close());
  const { conversation_id } = await h.rescue.start(event.awb, 'concurrent-key');
  await h.rescue.receive(conversation_id, 'Tomorrow morning please', { grader: true });
  await Promise.allSettled(Array.from({ length: 5 }, () => h.rescue.receive(conversation_id, 'Yes', { grader: true })));
  await h.rescue.runDue();
  assert.equal(h.transport.ledger.get(event.awb)?.length, 1);
  assert.equal(h.transport.ledger.get(event.awb)?.[0].type, 'reattempt_scheduled');
});
