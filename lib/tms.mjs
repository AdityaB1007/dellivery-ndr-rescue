import { AppError } from './security.mjs';

export const defaultTms = 'https://d2fx6o52qv8n2b.cloudfront.net';
export const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

export function createTms({ base = defaultTms, fetcher = fetch, store, clock = Date.now, sleep = pause, jitter = Math.random }) {
  const origin = new URL(base);
  if (origin.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(origin.hostname)) throw new Error('TMS requires HTTPS');

  async function reserve(tenant, priority) {
    return store.tx(async tx => {
      const now = clock();
      const budget = await tx.get('budget', tenant) ?? { times: [], until: 0 };
      const times = budget.times.filter(time => time > now - 60_000);
      const limit = priority ? 30 : 24;
      if (budget.until > now) return budget.until - now;
      if (times.length >= limit) return Math.max(1, times[times.length - limit] + 60_000 - now);
      await tx.put('budget', tenant, tenant, { times: [...times, now], until: budget.until });
      return 0;
    });
  }

  async function request(auth, path, { body, key, priority = true, deadline = clock() + 15_000, onAttempt } = {}) {
    let last = new AppError('tms_unavailable', 503);
    for (let attempt = 0; attempt < 4 && clock() < deadline; attempt++) {
      const wait = await reserve(auth.id, priority);
      if (wait) {
        if (clock() + wait >= deadline) throw new AppError('tms_rate_limited', 503, Math.ceil(wait / 1000));
        await sleep(wait);
        attempt--;
        continue;
      }
      let retry = 180 * 2 ** attempt + Math.floor(jitter() * 120);
      await onAttempt?.(attempt + 1);
      try {
        const headers = { Authorization: `Bearer ${auth.key}`, Accept: 'application/json' };
        if (body !== undefined) headers['Content-Type'] = 'application/json';
        if (key) headers['Idempotency-Key'] = key;
        const response = await fetcher(new URL(path, origin), {
          method: body === undefined ? 'GET' : 'POST', headers,
          body: body === undefined ? undefined : JSON.stringify(body),
          redirect: 'error', signal: AbortSignal.timeout(Math.max(1, Math.min(3200, deadline - clock())))
        });
        if (response.ok) {
          const raw = await response.text();
          return raw ? JSON.parse(raw) : {};
        }
        if (response.status === 429) {
          const header = response.headers.get('retry-after');
          if (header) retry = /^\d+(?:\.\d+)?$/.test(header) ? Number(header) * 1000 : Math.max(0, Date.parse(header) - clock()) || retry;
          await store.tx(async tx => {
            const budget = await tx.get('budget', auth.id);
            await tx.put('budget', auth.id, auth.id, { ...budget, until: Math.max(budget.until, clock() + retry) });
          });
          last = new AppError('tms_rate_limited', 503, Math.ceil(retry / 1000));
        } else if (response.status < 500 && ![408, 425].includes(response.status)) {
          throw new AppError(`tms_http_${response.status}`, response.status);
        } else {
          last = new AppError(`tms_http_${response.status}`, 503);
        }
      } catch (error) {
        if (error instanceof AppError) throw error;
        last = new AppError('tms_response_unavailable', 503);
      }
      if (clock() + retry >= deadline || attempt === 3) break;
      await sleep(retry);
    }
    throw last;
  }

  function assertNdr(event) {
    if (!event || typeof event.awb !== 'string' || typeof event.ndr_id !== 'string' || typeof event.reason_code !== 'string') {
      throw new AppError('unexpected_tms_ndr', 502);
    }
    return event;
  }
  function rows(payload) {
    if (Array.isArray(payload)) return payload;
    for (const key of ['events', 'ndr_events', 'items', 'results', 'data', 'ndrs']) {
      if (Array.isArray(payload?.[key])) return payload[key];
      if (payload?.[key] && typeof payload[key] === 'object') {
        for (const field of ['events', 'ndr_events', 'items', 'results', 'ndrs']) {
          if (Array.isArray(payload[key][field])) return payload[key][field];
        }
      }
    }
    if (payload?.awb) return [payload];
    if (payload?.ndr?.awb) return [payload.ndr];
    if (payload?.event?.awb) return [payload.event];
    if (payload?.data?.awb) return [payload.data];
    throw new AppError('unexpected_tms_feed', 502);
  }
  return {
    async createWorkspace() {
      let error = new AppError('tms_unavailable', 503);
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const response = await fetcher(new URL('/v1/sandbox/tenants', origin), {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: 'Independent judging workspace' }),
            redirect: 'error', signal: AbortSignal.timeout(8000)
          });
          if (response.ok) {
            const payload = await response.json();
            const key = payload.api_key ?? payload.key ?? payload.tenant?.api_key ?? payload.data?.api_key ?? payload.tms_api_key;
            if (typeof key === 'string' && key && !/\s/.test(key)) return key;
            throw new AppError('unexpected_tms_tenant', 502);
          }
          if (response.status < 500 && response.status !== 429) throw new AppError(`tms_http_${response.status}`, 502);
          error = new AppError('tms_unavailable', 503);
        } catch (caught) {
          if (caught instanceof AppError && caught.status < 500) throw caught;
          error = caught instanceof AppError ? caught : new AppError('tms_unavailable', 503);
        }
        if (attempt < 2) await sleep(500 * 2 ** attempt);
      }
      throw error;
    },
    async createDemo(auth, { reason, language } = {}) {
      const payload = await request(auth, '/v1/sandbox/ndr', {
        body: { reason_code: reason ?? 'CUSTOMER_NOT_REACHABLE', language: language ?? 'en', customer_name: 'Synthetic Demo' },
        priority: false
      });
      const awb = payload.awb ?? payload.ndr?.awb ?? payload.event?.awb ?? payload.shipment?.awb ?? payload.data?.awb;
      if (typeof awb !== 'string') throw new AppError('unexpected_tms_ndr', 502);
      return awb;
    },
    async lookup(auth, awb) {
      const payload = await request(auth, `/v1/ndr?status=open&awb=${encodeURIComponent(awb)}&page=1&per_page=50`);
      const item = rows(payload).find(event => event.awb === awb);
      if (!item) throw new AppError('ndr_not_found', 404);
      return assertNdr(item);
    },
    async page(auth, page, status = 'open') {
      const payload = await request(auth, `/v1/ndr?status=${status}&page=${page}&per_page=50`, { priority: false, deadline: clock() + 75_000 });
      const containers = [payload, payload?.data, payload?.pagination, payload?.data?.pagination];
      const envelope = containers.find(value => value && Object.hasOwn(value, 'next_page'));
      if (!envelope) throw new AppError('unexpected_tms_pagination', 502);
      const next = envelope.next_page === null ? null : Number(envelope.next_page);
      if (next !== null && (!Number.isSafeInteger(next) || next <= page)) throw new AppError('invalid_tms_next_page', 502);
      return { events: rows(payload).map(assertNdr), next };
    },
    shipment: (auth, awb, options) => request(auth, `/v1/shipments/${encodeURIComponent(awb)}`, options),
    async serviceable(auth, pin) {
      const value = await request(auth, `/v1/pincodes/${encodeURIComponent(pin)}`);
      const flag = value.serviceable ?? value.is_serviceable ?? value.data?.serviceable ?? value.data?.is_serviceable;
      if (typeof flag !== 'boolean') throw new AppError('unexpected_tms_pincode', 502);
      return flag;
    },
    write(auth, awb, action, body, options) {
      const paths = { reattempt: 'reattempt', address_update: 'address', prepaid: 'payment-mode', rto: 'rto', opt_out: 'opt-out' };
      if (!Object.hasOwn(paths, action)) throw new AppError('unknown_tms_action');
      return request(auth, `/v1/shipments/${encodeURIComponent(awb)}/${paths[action]}`, { ...options, body });
    }
  };
}

export function writeMatches(shipment, operation, expectedBody) {
  const timeline = shipment.timeline ?? shipment.data?.timeline ?? shipment.shipment?.timeline;
  if (!Array.isArray(timeline)) return false;
  const aliases = {
    reattempt: ['reattempt', 'reattempt_scheduled', 'reschedule', 'rescheduled'],
    address_update: ['address', 'address_update', 'address_updated'],
    prepaid: ['prepaid', 'payment_mode', 'payment_mode_updated', 'payment_mode_changed', 'payment_link_sent'],
    rto: ['rto', 'rto_confirmed', 'return_to_origin'],
    opt_out: ['opt_out', 'opted_out', 'optout', 'customer_opted_out']
  };
  return timeline.some(event => {
    if (event.idempotency_key === operation.key || event.idempotencyKey === operation.key) return true;
    const type = String(event.type ?? event.event_type ?? event.event ?? event.action ?? '').toLowerCase().replace(/[ .-]/g, '_').replace('re_attempt', 'reattempt');
    const at = Date.parse(event.at ?? event.created_at ?? event.timestamp ?? '');
    if (!aliases[operation.action]?.includes(type) || !(at >= operation.createdAt)) return false;
    if (operation.action === 'reattempt' && typeof event.detail === 'string') {
      const match = event.detail.match(/^(\d{4}-\d{2}-\d{2})\s+(morning|afternoon|evening)(?::|$)/i);
      return Boolean(match && match[1] === expectedBody.date && match[2].toLowerCase() === expectedBody.slot);
    }
    if (typeof event.detail === 'string') {
      const current = shipment.shipment ?? shipment.data?.shipment ?? shipment.data ?? shipment;
      if (operation.action === 'address_update') {
        return Object.keys(expectedBody).every(field => String(current.address?.[field] ?? '') === String(expectedBody[field]));
      }
      if (operation.action === 'prepaid') return expectedBody.mode === 'prepaid' && ['PREPAID', 'PREPAID_PENDING'].includes(current.payment_mode);
      if (operation.action === 'rto') return current.status === 'RTO_CONFIRMED' && event.detail === expectedBody.reason;
      if (operation.action === 'opt_out') return current.opted_out === true;
    }
    const details = event.payload ?? event.details ?? event.data ?? event;
    const fields = Object.keys(expectedBody).filter(field => field !== 'note');
    return fields.every(field => String(details[field] ?? '') === String(expectedBody[field]));
  });
}
