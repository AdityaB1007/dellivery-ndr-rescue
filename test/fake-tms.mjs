export function demoEvent({ reason = 'CUSTOMER_NOT_REACHABLE', language = 'en', id = 'sample-1', now = Date.now(), phone = '9000000101', brand = 'Demo Brand' } = {}) {
  return {
    ndr_id: 'DEMO-NDR-' + id, awb: 'DEMO-AWB-' + id, brand, reason_code: reason,
    attempted_at: new Date(now).toISOString(), attempt_no: 1, payment_mode: 'COD', cod_amount: 850,
    customer: { name: 'Demo Customer', phone, preferred_language: language },
    address: { line1: '15 Demo Road', landmark: 'Demo Library', city: 'Chennai', pincode: '600001' }
  };
}
export const demoKey = 'synthetic-tenant-key';
export function demoTransport({ initial = [], clock = Date.now, dropFirstWrite = false } = {}) {
  const events = new Map(initial.map(ndr => [ndr.awb, ndr]));
  const ledger = new Map();
  const repeats = new Map();
  const calls = [];
  const pins = new Map();
  let dropped = false;
  const timeline = awb => ledger.get(awb) ?? [];
  const json = (data, status = 200, extra) => Response.json(data, { status, headers: extra });
  return {
    events, ledger, calls, pins,
    async fetch(url, request = {}) {
      const target = new URL(url);
      const method = request.method ?? 'GET';
      const headers = new Headers(request.headers);
      const key = headers.get('idempotency-key');
      calls.push({ method, path: target.pathname, key, body: request.body });
      if (!headers.get('authorization')?.startsWith('Bearer ')) return json({}, 401);
      if (target.pathname === '/v1/ndr') {
        const awb = target.searchParams.get('awb');
        const page = Number(target.searchParams.get('page') ?? 1);
        const size = Number(target.searchParams.get('per_page') ?? 50);
        const records = awb ? (events.has(awb) ? [events.get(awb)] : []) : [...events.values()];
        return json({ events: records.slice((page - 1) * size, page * size), next_page: records.length > page * size ? page + 1 : null });
      }
      if (target.pathname.startsWith('/v1/pincodes/')) {
        const pin = target.pathname.split('/').at(-1);
        return json({ serviceable: pins.get(pin) ?? (/^[1-8]\d{5}$/.test(pin) && pin !== '123456') });
      }
      const match = target.pathname.match(/^\/v1\/shipments\/([^/]+)(?:\/([^/]+))?$/);
      if (!match) return json({}, 404);
      const awb = decodeURIComponent(match[1]);
      if (!events.has(awb)) return json({}, 404);
      if (method === 'GET') return json({ ...events.get(awb), timeline: timeline(awb) });
      if (!key) return json({}, 400);
      const previous = repeats.get(key);
      if (previous) {
        if (previous.body !== request.body || previous.path !== target.pathname) return json({}, 409);
        return json(previous.reply);
      }
      const body = JSON.parse(request.body);
      const type = match[2].replaceAll('-', '_');
      const action = { reattempt: 'reattempt_scheduled', address: 'address_updated', payment_mode: 'payment_mode_updated', rto: 'rto_confirmed', opt_out: 'opted_out' }[type];
      if (!action) return json({}, 404);
      const reply = { ok: true, action };
      repeats.set(key, { body: request.body, path: target.pathname, reply });
      ledger.set(awb, [...timeline(awb), { type: action, payload: body, idempotency_key: key, created_at: new Date(clock()).toISOString() }]);
      if (dropFirstWrite && !dropped) {
        dropped = true;
        throw new TypeError('simulated lost response after commit');
      }
      return json(reply);
    }
  };
}
