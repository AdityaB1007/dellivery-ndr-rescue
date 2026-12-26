import assert from 'node:assert/strict';
import { addDays, istDate } from '../lib/dialogue.mjs';
import { defaultTms, pause, writeMatches } from '../lib/tms.mjs';

const workerOnly = process.argv.includes('--worker');
const key = workerOnly ? process.env.LIVE_PILOT_TMS_KEY : process.env.LIVE_EVAL_TMS_KEY;
const publicUrl = process.env.LIVE_APP_URL;
if (!key || !publicUrl) {
  console.error(`BLOCKED: provide LIVE_APP_URL and ${workerOnly ? 'LIVE_PILOT_TMS_KEY' : 'LIVE_EVAL_TMS_KEY'}`);
  process.exit(2);
}
const base = new URL(publicUrl);
if (base.protocol !== 'https:') throw new Error('The live acceptance check requires a public HTTPS URL');
const tms = new URL(process.env.TMS_BASE_URL || defaultTms);
if (tms.origin !== defaultTms) throw new Error('Live acceptance runs only against the challenge sandbox');

async function exchange(origin, path, { method, body, cookie, useKey, retryReads = false } = {}) {
  const headers = { Accept: 'application/json' };
  if (useKey) headers.Authorization = 'Bearer ' + key;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (cookie) headers.Cookie = cookie;
  let response;
  for (let i = 0; i < (retryReads ? 4 : 1); i++) {
    try {
      response = await fetch(new URL(path, origin), { method, headers, body: body === undefined ? undefined : JSON.stringify(body),
        redirect: 'error', signal: AbortSignal.timeout(55000) });
    } catch {
      if (!retryReads || i === 3) throw new Error('Network unavailable during live check');
    }
    if (response && response.status < 500 && response.status !== 429) break;
    if (retryReads && i < 3) await pause(Math.max(1000, (Number(response?.headers.get('retry-after')) || 0) * 1000));
  }
  if (!response?.ok) throw new Error(`Live check received HTTP ${response?.status ?? 'unavailable'}`);
  const json = await response.json();
  return { json, cookie: response.headers.get('set-cookie')?.split(';')[0] };
}
async function fresh(reason_code, language) {
  const { json } = await exchange(tms, '/v1/sandbox/ndr', {
    method: 'POST', useKey: true, body: { reason_code, language, customer_name: 'Acceptance Test' }
  });
  const awb = json.awb ?? json.ndr?.awb ?? json.event?.awb ?? json.shipment?.awb ?? json.data?.awb;
  assert.equal(typeof awb, 'string', 'fresh NDR exposes an AWB');
  return awb;
}
function replyShape(data) {
  assert.ok(Array.isArray(data.messages) && data.messages.length > 0);
  for (const message of data.messages) {
    assert.deepEqual(Object.keys(message), ['text']);
    assert.equal(typeof message.text, 'string');
  }
}

async function graderGate() {
  const today = istDate(Date.now());
  let date = addDays(today, 1);
  if (new Date(date + 'T00:00:00Z').getUTCDay() === 0) date = addDays(date, 1);
  const override = process.env.LIVE_CHECK_PINCODE;
  if (override && !/^\d{6}$/.test(override)) throw new Error('LIVE_CHECK_PINCODE must contain six digits');
  const addressAwb = await fresh('ADDRESS_ISSUE', 'en');
  const pincode = override || '400013';
  const city = process.env.LIVE_CHECK_CITY || 'Mumbai';
  const { json: pin } = await exchange(tms, `/v1/pincodes/${pincode}`, { useKey: true, retryReads: true });
  if ((pin.serviceable ?? pin.is_serviceable ?? pin.data?.serviceable) !== true) {
    throw new Error('Address check needs a serviceable pincode and a city');
  }
  const cases = [
    ['reattempt', 'CUSTOMER_NOT_REACHABLE', 'hi', [`${date} सुबह डिलीवरी करें`, 'हाँ, सही है'], { date, slot: 'morning' }, /[\u0900-\u097F]/],
    ['address_update', 'ADDRESS_ISSUE', 'en', [`Full address: 22 Demo Road, near Demo Library, city: ${city}, pincode ${pincode}`, 'Yes, correct'], { line1: '22 Demo Road', landmark: 'Demo Library', city, pincode }],
    ['prepaid', 'COD_NOT_READY', 'ta', ['ஆன்லைனில் செலுத்தலாமா?', 'ஆம், சரி'], { mode: 'prepaid' }, /[\u0B80-\u0BFF]/],
    ['rto', 'CUSTOMER_REFUSED', 'en', ['I never ordered this. Cancel it.', 'Yes, correct'], { reason: 'not_ordered' }],
    ['opt_out', 'CUSTOMER_NOT_REACHABLE', 'en', ['STOP'], {}]
  ];
  const failed = [];
  for (const [action, reason, language, turns, expected, script] of cases) {
    try {
      const awb = action === 'address_update' ? addressAwb : await fresh(reason, language);
      const { json: started } = await exchange(base, '/api/eval/conversations', { method: 'POST', body: { awb, tms_api_key: key } });
      replyShape(started);
      assert.deepEqual(Object.keys(started).sort(), ['conversation_id', 'messages']);
      assert.equal(typeof started.conversation_id, 'string');
      if (script) assert.match(started.messages[0].text, script);
      const turnPath = `/api/eval/conversations/${encodeURIComponent(started.conversation_id)}/messages`;
      const createdAt = Date.now() - 10_000;
      for (const text of turns) {
        const { json } = await exchange(base, turnPath, { method: 'POST', body: { text } });
        assert.deepEqual(Object.keys(json), ['messages']);
        replyShape(json);
        if (script) assert.match(json.messages[0].text, script);
      }
      const { json: shipment } = await exchange(tms, `/v1/shipments/${encodeURIComponent(awb)}`, { useKey: true, retryReads: true });
      assert.ok(writeMatches(shipment, { action, key: 'no-matching-key', createdAt }, expected), 'documented TMS timeline shows the expected write');
      if (action === 'opt_out') {
        const { json } = await exchange(base, turnPath, { method: 'POST', body: { text: 'Please reply' } });
        assert.deepEqual(json, { messages: [] });
      }
      console.log(`PASS ${action}`);
    } catch (error) {
      const diagnostic = error instanceof TypeError ? 'network or invalid response' : error.name === 'AssertionError' ? 'response or write verification failed' : error.message;
      console.error(`FAIL ${action}: ${diagnostic}`);
      failed.push(action);
    }
  }
  assert.equal(failed.length, 0, 'all five live actions must pass');
}

async function workerGate() {
  const password = process.env.LIVE_OPS_PASSWORD;
  if (!password) throw new Error('LIVE_OPS_PASSWORD is required for the worker gate');
  const awb = await fresh('CUSTOMER_NOT_REACHABLE', 'en');
  console.log('Fresh sandbox NDR created. Waiting 70 minutes for the real polling and silence timers.');
  await pause(70 * 60_000);
  const { cookie } = await exchange(base, '/api/ops/login', { method: 'POST', body: { operator: 'Acceptance', password } });
  const { json: queue } = await exchange(base, '/api/ops/queue?awb=' + encodeURIComponent(awb), { cookie });
  assert.equal(queue.rows.length, 1);
  const { json: detail } = await exchange(base, '/api/ops/conversations/' + queue.rows[0].id, { cookie });
  assert.equal(detail.awb, awb);
  assert.equal(detail.status, 'handoff');
  const ingested = detail.timeline.filter(item => item.type === 'ndr_ingested');
  const reminders = detail.timeline.filter(item => item.type === 'reminder_sent');
  const handoff = detail.timeline.filter(item => item.type === 'ops_handoff');
  assert.equal(ingested.length, 1);
  assert.equal(reminders.length, 1);
  assert.equal(handoff.length, 1);
  assert.ok(reminders[0].at >= ingested[0].at + 30 * 60_000);
  assert.ok(handoff[0].at >= reminders[0].at + 30 * 60_000);
  assert.equal(detail.messages.length, 2);
  console.log('PASS live worker: ingest, one reminder, ops handoff');
}

try {
  await (workerOnly ? workerGate() : graderGate());
} catch (error) {
  console.error('Live release gate failed:', error.message);
  process.exitCode = 1;
}
