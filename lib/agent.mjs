import {
  actionNames, addDays, classify, confirmation, istDate, modelProjection, parseAddress, say, slotFor, validSlot
} from './dialogue.mjs';
import { AppError } from './security.mjs';

export function createGroq({ apiKey, model = 'qwen/qwen3.8-27b', store, clock = Date.now, cap = 85, fetcher = fetch, minutely = 8 }) {
  if (!apiKey) return async () => null;
  const intents = ['reattempt', 'address_update', 'prepaid', 'rto', 'confirm', 'decline', 'redirect', 'no_promise', 'close_politely', 'unknown'];
  return async (text, conversation) => {
    const cues = modelProjection(text);
    if (!cues.length) return null;
    const now = clock();
    const day = new Date(now).toISOString().slice(0, 10);
    const allowed = await store.tx(async tx => {
      const usage = await tx.get('model_usage', day) ?? { count: 0, recent: [] };
      const recent = usage.recent.filter(time => time > now - 60_000);
      if (usage.count >= cap || recent.length >= minutely || usage.blockedUntil > now) return false;
      await tx.put('model_usage', day, 'groq', { ...usage, count: usage.count + 1, recent: [...recent, now] });
      return true;
    });
    if (!allowed) return null;
    try {
      const response = await fetcher('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        redirect: 'error',
        signal: AbortSignal.timeout(4500),
        body: JSON.stringify({
          model, reasoning_effort: 'low', max_completion_tokens: 180, temperature: 0,
          messages: [{
            role: 'system',
            content: 'Classify a delivery request from fixed vocabulary signals. A signal indicates a topic, not consent. Use reattempt for scheduling, address_update for an address correction, prepaid for electronic_payment, and rto for a return. Delivery is context and does not conflict with those signals. Use unknown if signals conflict or indicate only general delivery, availability, or payment. Return only the schema output.'
          }, { role: 'user', content: JSON.stringify({ cues, proposal: conversation.proposedAction ?? null }) }],
          response_format: { type: 'json_schema', json_schema: { name: 'delivery_intent', strict: true, schema: {
            type: 'object', properties: { intent: { type: 'string', enum: intents } }, required: ['intent'], additionalProperties: false
          } } }
        })
      });
      if (response.status === 429) {
        const seconds = Number(response.headers.get('retry-after'));
        await store.tx(async tx => {
          const usage = await tx.get('model_usage', day);
          await tx.put('model_usage', day, 'groq', { ...usage, blockedUntil: clock() + 1000 * (seconds > 0 ? seconds : 60) });
        });
      }
      if (!response.ok) {
        await store.tx(tx => tx.put('system', 'model_error', 'system', { at: clock(), code: response.status === 429 ? 'rate_limited' : 'provider_error' }));
        return null;
      }
      const payload = await response.json();
      const value = JSON.parse(payload.choices?.[0]?.message?.content ?? '{}');
      return intents.includes(value.intent) ? value.intent : null;
    } catch {
      await store.tx(tx => tx.put('system', 'model_error', 'system', { at: clock(), code: 'provider_unavailable' })).catch(() => {});
      return null;
    }
  };
}

export async function validateAction({ action, body, brand, tms, auth, now, city }) {
  if (!actionNames.includes(action) || !brand.actions.includes(action)) throw new AppError('action_unavailable', 409);
  if (action === 'reattempt') {
    if (!validSlot(body, now)) throw new AppError('invalid_slot', 422);
    return { date: body.date, slot: body.slot, note: 'NDR rescue: customer-confirmed delivery slot' };
  }
  if (action === 'address_update') {
    const corrected = { ...body, city: body.city || city };
    for (const field of ['line1', 'landmark', 'city']) {
      if (typeof corrected[field] !== 'string' || !corrected[field].trim() || corrected[field].length > 180) throw new AppError('address_incomplete', 422);
    }
    if (typeof corrected.pincode !== 'string' || !/^\d{6}$/.test(corrected.pincode)) throw new AppError('invalid_pincode', 422);
    const good = await tms.serviceable(auth, corrected.pincode).catch(error => {
      if (error.status === 404 || error.status === 422) return false;
      throw error;
    });
    if (!good) throw new AppError('invalid_pincode', 422);
    return Object.fromEntries(['line1', 'landmark', 'city', 'pincode'].map(field => [field, corrected[field].trim()]));
  }
  if (action === 'prepaid') return { mode: 'prepaid' };
  return { reason: body.reason === 'not_ordered' ? 'not_ordered' : 'customer_refused' };
}

const deniedOrder = /never ordered|not order|didn.t order|order hi nahi|ऑर्डर नहीं|ஆர்டர் செய்யவில்லை/i;
export async function decide({ text, state, auth, tms, brand, lang, city, now, model }) {
  let intent = classify(text, state, now);
  let usedModel = false;
  if (intent === 'unknown') {
    const guess = await model(text, { proposedAction: state.proposal?.action });
    if (guess) {
      usedModel = true;
      intent = guess === 'confirm' || guess === 'decline' ? 'unknown' : guess;
    }
  }
  const ask = key => ({ text: say(lang, key), state, signal: intent, usedModel });
  if (intent === 'close_politely') return { ...ask('abuse'), close: true, state: {} };
  if (intent === 'redirect') return ask('redirect');
  if (intent === 'no_promise') return ask('promise');
  if (intent === 'decline') return { ...ask('ask'), state: { ...state, proposal: null } };
  if (intent === 'confirm' && state.proposal) {
    const { action, body } = state.proposal;
    if (brand.actions.includes(action) && (action !== 'reattempt' || validSlot(body, now))) {
      return { action, body, state, signal: intent, usedModel };
    }
    return { ...ask(action === 'reattempt' ? 'slot' : 'ask'), state: { ...state, proposal: null } };
  }
  if (!actionNames.includes(intent) || !brand.actions.includes(intent)) return ask('ask');

  let body = {};
  const draft = { awaiting: intent };
  if (intent === 'reattempt') {
    const slot = slotFor(text, now, state.slot);
    draft.slot = slot;
    if (!validSlot(slot, now)) {
      if (slot.date && slot.date > addDays(istDate(now), 3)) delete slot.date;
      return { ...ask('slot'), state: draft };
    }
    body = slot;
  }
  if (intent === 'address_update') {
    const address = parseAddress(text, state.address);
    draft.address = address;
    try {
      body = await validateAction({ action: intent, body: address, brand, tms, auth, now, city });
    } catch (error) {
      if (error.message === 'invalid_pincode' || (address.pincode && !/^\d{6}$/.test(address.pincode))) {
        return { ...ask('pin'), state: draft, signal: 'pincode_rejected' };
      }
      if (error.message === 'address_incomplete') return { ...ask('address'), state: draft };
      throw error;
    }
  } else {
    if (intent === 'rto') body.reason = deniedOrder.test(text) ? 'not_ordered' : 'customer_refused';
    body = await validateAction({ action: intent, body, brand, tms, auth, now, city });
  }
  draft.proposal = { action: intent, body };
  return { text: confirmation(lang, intent, body), state: draft, signal: `${intent}_proposed`, usedModel };
}
