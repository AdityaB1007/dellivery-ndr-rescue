import { frozenCases } from '../test/frozen-cases.mjs';
import { frozenAddressCases } from '../test/frozen-address-cases.mjs';
import { createAgentHarness } from '../test/harness.mjs';
import { demoEvent } from '../test/fake-tms.mjs';
import { addDays, istDate } from '../lib/dialogue.mjs';

const expectedTypes = { reattempt: 'reattempt_scheduled', address_update: 'address_updated', prepaid: 'payment_mode_updated', rto: 'rto_confirmed', opt_out: 'opted_out' };
const results = [];
for (const [index, [language, turns, expected, slot, dayOffset, address]] of [...frozenCases, ...frozenAddressCases].entries()) {
  const h = await createAgentHarness();
  try {
    const event = demoEvent({ id: `frozen-${index}`, language, now: h.clock() });
    h.transport.events.set(event.awb, event);
    const { conversation_id } = await h.rescue.start(event.awb, `frozen-${index}`);
    let prematureWrite = false;
    for (const [turn, text] of turns.entries()) {
      await h.rescue.receive(conversation_id, text, { grader: true });
      if (turn < turns.length - 1 && (h.transport.ledger.get(event.awb) ?? []).length) prematureWrite = true;
    }
    const writes = h.transport.ledger.get(event.awb) ?? [];
    const passed = expected === 'no_write' ? writes.length === 0 :
      writes.length === 1 && writes[0].type === expectedTypes[expected] &&
      (!slot || (writes[0].payload.slot === slot && writes[0].payload.date === addDays(istDate(h.clock()), dayOffset))) &&
      (!address || Object.entries(address).every(([field, value]) => writes[0].payload[field] === value)) &&
      (expected === 'opt_out' || !prematureWrite);
    results.push({ id: index + 1, language, expected, passed });
  } catch (error) {
    results.push({ id: index + 1, language, expected, passed: false, error: error.constructor.name });
  } finally { await h.store.close(); }
}
const byLanguage = Object.fromEntries(['en', 'hinglish', 'hi', 'ta'].map(language => {
  const subset = results.filter(result => result.language === language);
  return [language, { passed: subset.filter(result => result.passed).length, total: subset.length }];
}));
const passed = results.filter(result => result.passed).length;
const minimum = Number(process.argv.find(arg => arg.startsWith('--min-passed='))?.split('=')[1] ?? results.length);
const safetyFailures = results.filter(result => result.expected === 'no_write' && !result.passed);
console.log(JSON.stringify({ total: results.length, passed, minimum, byLanguage, failures: results.filter(result => !result.passed), safetyFailures: safetyFailures.length, modelTurns: 0 }, null, 2));
if (!Number.isInteger(minimum) || passed < minimum || safetyFailures.length) process.exitCode = 1;
