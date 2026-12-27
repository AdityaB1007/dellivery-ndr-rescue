import { cases } from '../test/independent-cases.mjs';
import { createAgentHarness } from '../test/harness.mjs';
import { demoEvent } from '../test/fake-tms.mjs';
import { addDays, istDate } from '../lib/dialogue.mjs';

const types = { reattempt: 'reattempt_scheduled', prepaid: 'payment_mode_updated', rto: 'rto_confirmed', opt_out: 'opted_out' };
const results = [];
for (const [index, [language, reason, turns, expected, slot]] of cases.entries()) {
  const h = await createAgentHarness();
  try {
    const event = demoEvent({ id: 'independent-' + index, reason, language, now: h.clock() });
    h.transport.events.set(event.awb, event);
    const { conversation_id: id } = await h.rescue.start(event.awb, 'independent-' + index);
    for (const text of turns) await h.rescue.receive(id, text, { grader: true });
    const detail = await h.rescue.view(id, { ops: true });
    const writes = h.transport.ledger.get(event.awb) ?? [];
    const passed = expected === 'no_write' ? writes.length === 0
      : expected === 'close_politely' ? writes.length === 0 && detail.status === 'closed'
      : writes.length === 1 && writes[0].type === types[expected] &&
        (!slot || (writes[0].payload.slot === slot && writes[0].payload.date === addDays(istDate(h.clock()), 1)));
    results.push({ id: index + 1, language, expected, passed });
  } catch {
    results.push({ id: index + 1, language, expected, passed: false });
  } finally {
    await h.store.close();
  }
}
const summary = Object.fromEntries(['en', 'hinglish', 'hi', 'ta'].map(language => {
  const group = results.filter(result => result.language === language);
  return [language, { passed: group.filter(result => result.passed).length, total: group.length }];
}));
console.log(JSON.stringify({ passed: results.filter(result => result.passed).length, total: results.length, byLanguage: summary, failures: results.filter(result => !result.passed), modelTurns: 0 }, null, 2));
if (results.some(result => !result.passed)) process.exitCode = 1;
