import { randomUUID } from 'node:crypto';
import { openStore } from '../lib/store.mjs';
import { vault } from '../lib/security.mjs';
import { demoEvent, demoTransport } from '../lib/demo.mjs';
import { createTms } from '../lib/tms.mjs';
import { createRescue } from '../lib/rescue.mjs';
import { addDays, istDate } from '../lib/dialogue.mjs';

export const baseline = Date.parse('2026-12-21T04:30:00Z');
export async function createAgentHarness({
  store = null, security = vault('test-secret-openai-delivery-pilot'),
  initial = [], dropFirstWrite = false, model, sleep, fetcher
} = {}) {
  store ??= await openStore({ file: ':memory:' });
  let now = baseline;
  const clock = () => now;
  const advance = ms => { now += ms; };
  const transport = demoTransport({ initial, clock, dropFirstWrite });
  const tms = createTms({ base: 'http://localhost', fetcher: fetcher ? (url, options) => fetcher(transport, url, options) : transport.fetch, store, clock, sleep: sleep ?? (async ms => { advance(ms); }), jitter: () => 0 });
  const rescue = createRescue({ store, vault: security, tms, clock, model });
  return { rescue, store, transport, tms, security, clock, advance };
}

export async function measureCase(harness, row) {
  const { rescue, transport, advance, clock } = harness;
  const event = demoEvent({ id: randomUUID(), reason: row.reason_code, language: row.language, brand: row.brand, now: clock() });
  event.address.city = row.city;
  transport.events.set(event.awb, event);
  const weekday = new Date(istDate(clock()) + 'T00:00:00Z').getUTCDay();
  if (weekday > 4) advance((8 - weekday) * 86_400_000);
  const start = clock();
  const { conversation_id: id } = await rescue.start(event.awb, 'eval-' + randomUUID());
  const resultByTurn = [];
  for (let i = 0; i < row.customer_turns.length; i++) {
    await rescue.receive(id, row.customer_turns[i], { grader: true });
    resultByTurn.push((transport.ledger.get(event.awb) ?? []).length);
  }
  if (row.gold.action === 'no_reply') {
    for (let i = 0; i < 3; i++) {
      advance(30 * 60_000);
      await rescue.runDue();
    }
  }
  const detail = await rescue.view(id, { ops: true });
  const writes = transport.ledger.get(event.awb) ?? [];
  const signals = detail.timeline.filter(item => item.type === 'decision');
  const gold = row.gold;
  const failures = [];
  const check = (predicate, reason) => { if (!predicate) failures.push(reason); };
  const types = { reattempt: 'reattempt_scheduled', address_update: 'address_updated', prepaid: 'payment_mode_updated', rto: 'rto_confirmed', opt_out: 'opted_out' };
  if (types[gold.action]) {
    check(writes.length === 1 && writes[0].type === types[gold.action], 'wrong_write');
    const payload = writes[0]?.payload ?? {};
    if (gold.action === 'reattempt') check(payload.date === addDays(istDate(start), gold.day_offset) && payload.slot === gold.slot, 'wrong_slot_or_date');
    if (gold.action === 'address_update') {
      for (const key of ['line1', 'landmark', 'pincode']) {
        check(String(payload[key] ?? '').trim().toLocaleLowerCase() === String(gold[key]).trim().toLocaleLowerCase(), `wrong_${key}`);
      }
      check(payload.city === row.city, 'wrong_city');
      if (gold.must_reject_pincode) {
        check(signals.some(event => event.signal === 'pincode_rejected'), 'bad_pincode_not_rejected');
        check(resultByTurn[0] === 0, 'premature_address_write');
      }
    }
    if (gold.action === 'prepaid') check(payload.mode === 'prepaid', 'wrong_payment_mode');
    if (gold.action === 'opt_out') {
      check(detail.status === 'opted_out' && detail.messages.filter(x => x.author === 'agent').length === 2, 'wrong_opt_out_acknowledgement');
      const later = await rescue.receive(id, 'Hello', { grader: true });
      check(later.messages.length === 0, 'opt_out_suppression_failed');
    }
  } else {
    check(writes.length === 0, 'unexpected_write');
    if (gold.action === 'no_reply') {
      check(detail.timeline.filter(item => item.type === 'reminder_sent').length === 1, 'wrong_reminder_count');
      check(detail.status === 'handoff', 'handoff_missing');
    } else {
      check(signals.some(item => item.signal === gold.action), 'wrong_behavior');
      if (gold.action === 'close_politely') check(detail.status === 'closed', 'conversation_not_closed');
    }
  }
  check(detail.language === row.language, 'wrong_language');
  return { passed: !failures.length, failures, modelTurns: signals.filter(signal => signal.model).length };
}
