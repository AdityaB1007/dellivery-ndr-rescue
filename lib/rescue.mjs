import { randomUUID } from 'node:crypto';
import { AppError, contactNumber, equal } from './security.mjs';
import { actionNames, confirmation, defaultBrand, detectLanguage, isStop, languages, normalizeLanguage, opener, say } from './dialogue.mjs';
import { decide, validateAction } from './agent.mjs';
import { pause, writeMatches } from './tms.mjs';

const terminal = new Set(['resolved', 'closed', 'opted_out']);
const minute = 60_000;

export function createRescue({ store, vault, tms, model = async () => null, clock = Date.now, silenceMs = 30 * minute, sleep = pause, costs }) {
  const event = async (tx, c, type, details = {}) => {
    const id = randomUUID();
    await tx.put('event', id, c.shipment, { id, type, at: clock(), conversationId: c.id, ...details });
  };
  const save = (tx, c) => tx.put('conversation', c.id, c.tenant, c);
  const brandFor = async (tx, c) => await tx.get('brand', c.channel === 'workspace' ? vault.id('workspace_brand', c.tenant, c.brand) : c.brand) ?? defaultBrand;
  const muted = (tx, c) => tx.get('suppression', c.contact);
  const cancelSilence = (tx, c) => tx.put('silence', c.id, c.tenant, { id: c.id, nextAt: null });
  const optionsFor = (c, brand, text) => {
    const lang = detectLanguage(text, c.language);
    return brand.languages.includes(lang) ? lang : c.language;
  };

  async function message(tx, c, author, text) {
    c.sequence++;
    const entry = { sequence: c.sequence, author, at: clock(), sealed: vault.seal(text) };
    await tx.put('message', `${c.id}:${c.sequence}`, c.id, entry);
    await event(tx, c, `${author}_message`, { sequence: c.sequence });
    return text;
  }
  const replyEnvelope = replies => ({ messages: replies.map(text => ({ text })) });
  async function register(key) {
    if (typeof key !== 'string' || !key.trim() || key.length > 512 || /\s/.test(key)) throw new AppError('invalid_tms_api_key', 400);
    const id = vault.id('tenant', key);
    await store.tx(async tx => {
      if (!await tx.get('tenant', id)) await tx.put('tenant', id, id, { id, key: vault.seal(key) });
    });
    return { id, key };
  }
  async function authFor(tenant) {
    const item = await store.tx(tx => tx.get('tenant', tenant));
    if (!item) throw new AppError('tenant_not_found', 404);
    return { id: tenant, key: vault.open(item.key) };
  }
  const shipmentFor = c => vault.open(c.source);

  async function addNdr(tx, auth, ndr, channel) {
    const id = vault.id('ndr', auth.id, ndr.ndr_id);
    const existing = await tx.get('conversation', id);
    if (existing) {
      if (!existing.deliveryStatus && !await tx.get('delivery_check', id)) {
        await tx.put('delivery_check', id, existing.tenant, { id, nextAt: clock(), expiresAt: clock() + 30 * 24 * 60 * minute });
      }
      return existing;
    }
    const number = contactNumber(ndr.customer?.phone);
    const contact = number ? vault.id('contact', auth.id, number) : vault.id('shipment_contact', auth.id, ndr.awb);
    const language = normalizeLanguage(ndr.customer?.preferred_language);
    const c = {
      id, tenant: auth.id, channel, contact, shipment: vault.id('shipment', auth.id, ndr.awb),
      source: vault.seal(ndr), reason: ndr.reason_code, brand: String(ndr.brand ?? 'Unknown').slice(0, 80),
      attemptAt: Number.isFinite(Date.parse(ndr.attempted_at)) ? Date.parse(ndr.attempted_at) : null,
      createdAt: clock(), sequence: 0, status: 'open', language: language ?? 'en',
      privateState: vault.seal({}), share: vault.id('share', id), owner: null
    };
    const brand = await brandFor(tx, c);
    if (!brand.languages.includes(c.language)) c.language = brand.languages[0];
    await event(tx, c, 'ndr_ingested', { reason: c.reason, channel });
    await tx.put('delivery_check', id, auth.id, { id, nextAt: clock() + (channel === 'workspace' ? 6 * 60 : 5) * minute, expiresAt: clock() + 30 * 24 * 60 * minute });
    if (await muted(tx, c)) {
      c.status = 'opted_out';
      c.resolvedAt = clock();
      await event(tx, c, 'outreach_suppressed');
    } else {
      c.openerAt = clock();
      await message(tx, c, 'agent', opener(c.reason, c.language, brand.tone, !language));
      if (channel !== 'workspace') await tx.put('silence', id, auth.id, { id, stage: 'remind', nextAt: c.openerAt + silenceMs });
    }
    return save(tx, c);
  }
  async function ingest(auth, events, channel = 'pilot', checkpoint) {
    return store.tx(async tx => {
      const result = [];
      for (const ndr of events) {
        result.push(await addNdr(tx, auth, ndr, channel));
      }
      if (checkpoint) {
        await tx.put('poll_cursor', auth.id, auth.id, checkpoint);
        if (checkpoint.page === 1) {
          await tx.put('system', 'poll', 'system', { at: clock(), pages: checkpoint.pages });
        }
      }
      return result;
    });
  }
  async function start(awb, key) {
    if (typeof awb !== 'string' || !/^[A-Za-z0-9_.:-]{1,100}$/.test(awb)) throw new AppError('invalid_awb');
    const auth = await register(key);
    const ndr = await tms.lookup(auth, awb);
    const [c] = await ingest(auth, [ndr], 'eval');
    const first = await store.tx(async tx => await muted(tx, c) ? null : await tx.get('message', `${c.id}:1`));
    return { conversation_id: c.id, ...replyEnvelope(first ? [vault.open(first.sealed)] : []) };
  }

  async function startDemo(awb, key) {
    const auth = await register(key);
    const ndr = await tms.lookup(auth, awb);
    const synthetic = { ...ndr, customer: { ...ndr.customer, phone: '' } };
    const [c] = await ingest(auth, [synthetic], 'demo');
    return { id: c.id, share: c.share };
  }

  async function poll(pilotKey, signal) {
    if (!pilotKey) return 0;
    const auth = await register(pilotKey);
    const cursor = await store.tx(tx => tx.get('poll_cursor', auth.id));
    let page = cursor?.page ?? 1;
    let count = page > 1 ? cursor.pages : 0;
    while (!signal?.aborted) {
      if (count >= 1000) {
        await store.tx(tx => tx.put('poll_cursor', auth.id, auth.id, { page: 1, pages: 0 }));
        throw new AppError('tms_page_limit', 502);
      }
      const result = await tms.page(auth, page);
      count++;
      await ingest(auth, result.events, 'pilot', { page: result.next ?? 1, pages: count });
      if (result.next === null) break;
      page = result.next;
    }
    return count;
  }

  async function prepareOperation(tx, c, action, body, actor, turnId) {
    const id = vault.id('write', c.id, action, body);
    const prior = await tx.get('operation', id);
    if (prior && !['cancelled', 'rejected'].includes(prior.status)) return prior;
    const op = {
      id, conversationId: c.id, tenant: c.tenant, key: id, action, body: vault.seal(body), actor, turnId,
      createdAt: clock(), status: 'pending', nextAt: clock(), attempts: 0
    };
    await tx.put('operation', id, c.tenant, op);
    await event(tx, c, 'write_queued', { action, operationId: id, actor });
    c.operation = id;
    await save(tx, c);
    return op;
  }
  async function optOut(tx, c, text) {
    if (await muted(tx, c)) {
      const pending = c.status === 'opted_out' && c.operation ? await tx.get('operation', c.operation) : null;
      return pending?.action === 'opt_out' ? {
        operation: pending.id, replies: pending.acknowledgement ? [vault.open(pending.acknowledgement)] : []
      } : { replies: [] };
    }
    await tx.put('suppression', c.contact, c.tenant, { id: c.contact, at: clock(), conversationId: c.id });
    await cancelSilence(tx, c);
    await message(tx, c, 'customer', text);
    const reply = await message(tx, c, 'agent', say(c.language, 'opted'));
    c.status = 'opted_out';
    c.resolvedAt = clock();
    c.lease = null;
    await event(tx, c, 'opted_out');
    const op = await prepareOperation(tx, c, 'opt_out', {}, 'customer', null);
    await tx.put('operation', op.id, c.tenant, { ...op, acknowledgement: vault.seal(reply) });
    return { replies: [reply], operation: op.id };
  }

  async function execute(id, deadline = clock() + 16_000, { waitForLease = true } = {}) {
    let claim;
    while (!claim && clock() < deadline) {
      claim = await store.tx(async tx => {
        const op = await tx.get('operation', id);
        if (!op) throw new AppError('operation_not_found', 404);
        if (op.status === 'done') return { result: op.reply ? [vault.open(op.reply)] : [] };
        if (op.status === 'cancelled') return { result: [] };
        if (op.status === 'rejected') throw new AppError(op.error, 422);
        if ((op.leaseUntil ?? 0) > clock()) return null;
        const c = await tx.get('conversation', op.conversationId);
        if (op.action !== 'opt_out' && await muted(tx, c) && !op.dispatched) {
          await tx.put('operation', id, op.tenant, { ...op, status: 'cancelled', nextAt: null });
          await event(tx, c, 'write_cancelled', { action: op.action, reason: 'opt_out' });
          return { result: [] };
        }
        const lease = randomUUID();
        await tx.put('operation', id, op.tenant, { ...op, lease, leaseUntil: clock() + 25_000, nextAt: clock() + 25_000 });
        return { op, c, lease };
      });
      if (!claim) {
        if (!waitForLease) return [];
        await sleep(120);
      }
    }
    if (!claim) throw new AppError('write_in_progress', 503, 1);
    if (claim.result) return claim.result;
    const { op, c, lease } = claim;
    const auth = await authFor(op.tenant);
    const shipment = shipmentFor(c);
    const body = vault.open(op.body);
    let failure;
    let outcome = 'acknowledged';
    try {
      await tms.write(auth, shipment.awb, op.action, body, {
        key: op.key, deadline,
        onAttempt: () => store.tx(async tx => {
          const current = await tx.get('operation', id);
          if (current.lease !== lease) throw new AppError('write_in_progress', 503, 1);
          if (op.action !== 'opt_out' && await muted(tx, c)) throw new AppError('outreach_suppressed', 409);
          await tx.put('operation', id, op.tenant, { ...current, dispatched: true, attempts: current.attempts + 1 });
          await event(tx, c, 'write_attempt', { action: op.action, operationId: id, attempt: current.attempts + 1 });
        })
      });
    } catch (error) {
      failure = error instanceof AppError ? error : new AppError('tms_unavailable', 503);
      if (clock() < deadline && (failure.status >= 500 || failure.status === 409)) {
        try {
          if (writeMatches(await tms.shipment(auth, shipment.awb, { deadline }), op, body)) {
            failure = null;
            outcome = 'reconciled';
          }
        } catch {
          // The original write remains the authoritative failure for retry.
        }
      }
    }
    const result = await store.tx(async tx => {
      const current = await tx.get('operation', id);
      if (current.lease !== lease) return { error: new AppError('write_in_progress', 503, 1) };
      const latest = await tx.get('conversation', c.id);
      current.leaseUntil = null;
      current.lease = null;
      if (failure) {
        const suppressed = failure.message === 'outreach_suppressed';
        const permanent = failure.status >= 400 && failure.status < 500;
        current.status = suppressed ? 'cancelled' : permanent ? 'rejected' : 'pending';
        current.error = failure.message;
        current.nextAt = permanent ? null : clock() + Math.max(2000, (failure.retryAfter ?? 0) * 1000, Math.min(60_000, 800 * 2 ** Math.min(current.attempts, 7)));
        if (permanent && latest.operation === id) {
          latest.operation = null;
          await save(tx, latest);
        }
        await tx.put('operation', id, op.tenant, current);
        await event(tx, c, suppressed ? 'write_cancelled' : permanent ? 'write_rejected' : 'write_pending_retry', { action: op.action, operationId: id, code: failure.message });
        return suppressed ? { replies: [] } : { error: failure };
      }
      await event(tx, latest, 'write_committed', { action: op.action, operationId: id, outcome, recovered: outcome === 'reconciled' || current.attempts > 1 });
      current.status = 'done';
      current.nextAt = null;
      if (op.action !== 'opt_out') {
        latest.outcome = op.action;
        latest.resolvedAt = clock();
        if (!await muted(tx, latest)) {
          latest.status = 'resolved';
          const text = confirmation(latest.language, op.action, body, true);
          await message(tx, latest, op.actor === 'customer' ? 'agent' : 'operator', text);
          current.reply = vault.seal(text);
        }
        await cancelSilence(tx, latest);
      }
      if (latest.operation === id) latest.operation = null;
      if (op.turnId) await tx.put('turn', op.turnId, latest.id, { replies: current.reply ? [current.reply] : [] });
      await save(tx, latest);
      await tx.put('operation', id, op.tenant, current);
      return { replies: current.reply ? [vault.open(current.reply)] : [] };
    });
    if (result.error) throw result.error;
    return result.replies;
  }

  async function receive(id, input, { share, grader = false, requestId, handoff = false } = {}) {
    if (typeof input !== 'string' || !input.trim() || input.length > 1300) throw new AppError('invalid_text');
    if (requestId !== undefined && (typeof requestId !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(requestId))) throw new AppError('invalid_request_id');
    const text = input.trim();
    const claim = await store.tx(async tx => {
      const c = await tx.get('conversation', id);
      if (!c || (grader ? c.channel !== 'eval' : !equal(share, c.share))) throw new AppError('conversation_not_found', 404);
      if (handoff) {
        const job = await tx.get('handoff_reply', c.id);
        if (!job?.nextAt || job.requestId !== requestId || c.owner || c.status !== 'open') return { replies: [] };
      }
      if (isStop(text)) return optOut(tx, c, text);
      if (await muted(tx, c)) return { replies: [] };
      const fingerprint = vault.id('turn_text', c.id, text);
      const turnId = requestId ? vault.id('turn_request', c.id, requestId) : randomUUID();
      const replay = requestId ? await tx.get('turn', turnId) : null;
      if (replay?.replies) return { replies: replay.replies.map(enc => vault.open(enc)) };
      if (c.operation) return { operation: c.operation };
      if (terminal.has(c.status)) {
        const lastTurn = c.lastFingerprint === fingerprint && c.lastTurn ? await tx.get('turn', c.lastTurn) : null;
        return { replies: lastTurn?.replies?.map(enc => vault.open(enc)) ?? [] };
      }
      if (c.lease?.until > clock()) throw new AppError('turn_in_progress', 503, 1);
      if (!replay?.inbound) {
        await message(tx, c, 'customer', text);
        await tx.put('turn', turnId, c.id, { inbound: true });
        const pending = await tx.get('handoff_reply', c.id);
        if (pending?.nextAt) await tx.put('handoff_reply', c.id, c.tenant, { ...pending, nextAt: null });
      }
      c.respondedAt ??= clock();
      await cancelSilence(tx, c);
      if (c.owner || c.status === 'handoff') {
        await tx.put('turn', turnId, c.id, { replies: [] });
        await save(tx, c);
        return { replies: [] };
      }
      const brand = await brandFor(tx, c);
      const lease = randomUUID();
      c.language = optionsFor(c, brand, text);
      c.lease = { id: lease, until: clock() + 35_000 };
      await save(tx, c);
      return { c, brand, lease, fingerprint, turnId };
    });
    if (!claim.c) {
      if (claim.operation) {
        const replies = await execute(claim.operation);
        return replyEnvelope(claim.replies ?? replies);
      }
      return replyEnvelope(claim.replies ?? []);
    }
    const { c, brand, lease, fingerprint, turnId } = claim;
    const state = { ...vault.open(c.privateState), reason: c.reason };
    let decision;
    try {
      const auth = await authFor(c.tenant);
      decision = await decide({ text, state, brand, tms, auth, lang: c.language, city: shipmentFor(c).address?.city, now: clock(), model });
    } catch (error) {
      await store.tx(async tx => {
        const latest = await tx.get('conversation', id);
        if (latest.lease?.id !== lease) return;
        latest.lease = null;
        await save(tx, latest);
        await event(tx, latest, 'turn_retry', { code: error instanceof AppError ? error.message : 'decision_unavailable' });
      });
      throw error;
    }
    const result = await store.tx(async tx => {
      const latest = await tx.get('conversation', id);
      if (latest.lease?.id !== lease || latest.owner || await muted(tx, latest)) return { replies: [] };
      latest.lease = null;
      latest.lastFingerprint = fingerprint;
      latest.lastTurn = turnId;
      latest.privateState = vault.seal(decision.state);
      await event(tx, latest, 'decision', { signal: decision.signal, model: decision.usedModel, language: latest.language });
      if (decision.action) {
        const op = await prepareOperation(tx, latest, decision.action, decision.body, 'customer', turnId);
        return { operation: op.id };
      }
      const reply = await message(tx, latest, 'agent', decision.text);
      if (decision.close) {
        latest.status = 'closed';
        latest.resolvedAt = clock();
      }
      await tx.put('turn', turnId, latest.id, { replies: [vault.seal(reply)] });
      await save(tx, latest);
      return { replies: [reply] };
    });
    return replyEnvelope(result.operation ? await execute(result.operation) : result.replies);
  }

  async function runDue({ deferDeliveryChecks = false } = {}) {
    const handoffs = await store.tx(tx => tx.due('handoff_reply', clock(), 4));
    for (const job of handoffs) {
      try {
        const c = await store.tx(tx => tx.get('conversation', job.id));
        if (c && !c.owner && c.status === 'open') {
          await receive(c.id, vault.open(job.text), { share: c.share, requestId: job.requestId, handoff: true });
        }
        await store.tx(async tx => {
          const current = await tx.get('handoff_reply', job.id);
          if (current?.requestId === job.requestId) await tx.put('handoff_reply', job.id, job.tenant, { ...current, nextAt: null });
        });
      } catch {
        await store.tx(async tx => {
          const current = await tx.get('handoff_reply', job.id);
          if (current?.requestId === job.requestId) await tx.put('handoff_reply', job.id, job.tenant, { ...current, nextAt: clock() + minute });
        });
      }
    }
    const reminders = await store.tx(async tx => {
      const due = await tx.due('silence', clock(), 40);
      for (const job of due) {
        const c = await tx.get('conversation', job.id);
        if (!c || c.respondedAt || c.owner || c.status !== 'open' || await muted(tx, c)) {
          await tx.put('silence', job.id, c?.tenant ?? '', { ...job, nextAt: null });
          continue;
        }
        if (job.stage === 'remind') {
          await message(tx, c, 'agent', say(c.language, 'reminder'));
          await event(tx, c, 'reminder_sent');
          await tx.put('silence', c.id, c.tenant, { id: c.id, stage: 'handoff', nextAt: clock() + silenceMs });
        } else {
          c.status = 'handoff';
          await event(tx, c, 'ops_handoff', { cause: 'no_reply' });
          await cancelSilence(tx, c);
        }
        await save(tx, c);
      }
      return due.length;
    });
    const writes = await store.tx(tx => tx.due('operation', clock(), 4));
    for (const op of writes) {
      try {
        await execute(op.id, clock() + 12_000, { waitForLease: false });
      } catch {
        // The operation and its sanitized failure are already durable.
      }
    }
    const checks = deferDeliveryChecks ? [] : await store.tx(tx => tx.due('delivery_check', clock(), 2));
    for (const check of checks) {
      const c = await store.tx(tx => tx.get('conversation', check.id));
      if (!c) continue;
      let status;
      let retry = 6 * 60 * minute;
      try {
        const payload = await tms.shipment(await authFor(c.tenant), shipmentFor(c).awb, { priority: false, deadline: clock() + 4500 });
        const shipment = payload.shipment ?? payload.data?.shipment ?? payload.data ?? payload;
        const value = String(shipment.status ?? '').toLowerCase().replace(/[- ]/g, '_');
        if (['delivered', 'delivery_completed'].includes(value)) status = 'delivered';
        if (['rto', 'rto_delivered', 'rto_completed', 'returned_to_origin', 'returned'].includes(value)) status = 'rto';
      } catch {
        retry = 30 * minute;
      }
      await store.tx(async tx => {
        const latest = await tx.get('conversation', c.id);
        if (status && !latest.deliveryStatus) {
          latest.deliveryStatus = status;
          if (latest.outcome === 'reattempt') latest.reattemptResult = status;
          await save(tx, latest);
          await event(tx, latest, 'delivery_status_verified', { status });
        }
        await tx.put('delivery_check', c.id, c.tenant, { ...check, nextAt: status || check.expiresAt <= clock() ? null : clock() + retry });
      });
    }
    return { reminders, writes: writes.length, checks: checks.length };
  }

  async function view(id, { share, ops = false, tenant } = {}) {
    return store.tx(async tx => {
      const c = await tx.get('conversation', id);
      if (!c || (tenant && (c.tenant !== tenant || c.channel !== 'workspace')) || (!ops && !equal(share, c.share))) throw new AppError('conversation_not_found', 404);
      if (!ops && !c.openedAt) {
        c.openedAt = clock();
        await event(tx, c, 'chat_opened');
        if (c.channel === 'workspace' && c.status === 'open' && !c.owner && !await muted(tx, c)) {
          await tx.put('silence', c.id, c.tenant, { id: c.id, stage: 'remind', nextAt: clock() + silenceMs });
        }
        await save(tx, c);
      }
      const messages = (await tx.list('message', c.id)).sort((a, b) => a.sequence - b.sequence)
        .map(({ sealed, ...item }) => ({ ...item, text: vault.open(sealed) }));
      const suppressed = Boolean(await muted(tx, c));
      const summary = { id: c.id, status: suppressed ? 'opted_out' : c.status, language: c.language, brand: c.brand, owner: c.owner, messages };
      if (!ops) return summary;
      return { ...summary, awb: shipmentFor(c).awb, reason: c.reason, share: c.share, outcome: c.outcome,
        timeline: (await tx.list('event', c.shipment)).sort((a, b) => a.at - b.at),
        allowedActions: (await brandFor(tx, c)).actions };
    });
  }

  async function demoView(id, share) {
    await store.tx(async tx => {
      const c = await tx.get('conversation', id);
      if (!c || c.channel !== 'demo' || !equal(share, c.share)) throw new AppError('conversation_not_found', 404);
    });
    return view(id, { ops: true });
  }

  async function demoOperate(id, share, command, value) {
    await demoView(id, share);
    return operate(id, 'Demo operator', command, value);
  }

  async function operate(id, actor, command, value, tenant) {
    const snapshot = await store.tx(async tx => {
      const c = await tx.get('conversation', id);
      if (!c || (tenant && (c.tenant !== tenant || c.channel !== 'workspace'))) throw new AppError('conversation_not_found', 404);
      if (await muted(tx, c)) throw new AppError('outreach_suppressed', 409);
      if (terminal.has(c.status)) throw new AppError('conversation_closed', 409);
      if (command === 'claim') {
        if (c.owner && c.owner !== actor) throw new AppError('claimed_by_another_operator', 409);
        c.owner = actor;
        c.status = 'human';
        c.lease = null;
        await cancelSilence(tx, c);
        await event(tx, c, 'takeover', { actor });
      } else {
        if (c.owner !== actor) throw new AppError('takeover_required', 409);
        if (command === 'release') {
          c.owner = null;
          c.status = 'open';
          await event(tx, c, 'released', { actor });
          const messages = (await tx.list('message', c.id)).sort((a, b) => b.sequence - a.sequence);
          if (messages[0]?.author === 'customer') {
            const requestId = randomUUID();
            const turnId = vault.id('turn_request', c.id, requestId);
            await tx.put('turn', turnId, c.id, { inbound: true });
            await tx.put('handoff_reply', c.id, c.tenant, { id: c.id, tenant: c.tenant, text: messages[0].sealed, requestId, nextAt: clock() });
          }
          if (!c.respondedAt && !c.operatorSentAt) {
            const stage = (await tx.list('event', c.shipment)).some(item => item.conversationId === c.id && item.type === 'reminder_sent') ? 'handoff' : 'remind';
            await tx.put('silence', c.id, c.tenant, { id: c.id, stage, nextAt: clock() + silenceMs });
          }
        } else if (command === 'reply') {
          if (typeof value !== 'string' || !value.trim() || value.length > 1300) throw new AppError('invalid_text');
          if (/refund|discount|free\s+deliver|रिफंड|धनवापसी|छूट|मुफ्त|தள்ளுபடி|இலவச|பணத்தைத் திருப்பி/i.test(value)) throw new AppError('restricted_promise', 422);
          c.operatorSentAt = clock();
          await message(tx, c, 'operator', value.trim());
        } else if (command === 'action') {
          if (c.operation) throw new AppError('write_in_progress', 503, 1);
          return { c, brand: await brandFor(tx, c) };
        } else throw new AppError('unknown_op_command');
      }
      await save(tx, c);
      return null;
    });
    if (!snapshot) return { ok: true };
    const { c, brand } = snapshot;
    const auth = await authFor(c.tenant);
    const body = await validateAction({ action: value?.action, body: value?.body ?? {}, brand, tms, auth, now: clock(), city: shipmentFor(c).address?.city });
    const operation = await store.tx(async tx => {
      const latest = await tx.get('conversation', id);
      if (await muted(tx, latest)) throw new AppError('outreach_suppressed', 409);
      if (latest.owner !== actor || latest.operation || terminal.has(latest.status)) throw new AppError('conversation_changed', 409);
      const latestBrand = await brandFor(tx, latest);
      if (!latestBrand.actions.includes(value.action)) throw new AppError('action_unavailable', 409);
      return prepareOperation(tx, latest, value.action, body, actor, null);
    });
    await execute(operation.id);
    return { ok: true };
  }

  async function queue(pilotKey, filters = {}, tenantScope) {
    const scope = tenantScope ?? (pilotKey ? vault.id('tenant', pilotKey) : undefined);
    const shipment = scope && filters.awb ? vault.id('shipment', scope, filters.awb) : undefined;
    return store.tx(async tx => {
      const fields = ['id', 'contact', 'shipment', 'channel', 'brand', 'reason', 'status', 'language', 'owner', 'createdAt', 'outcome',
        'openerAt', 'openedAt', 'respondedAt', 'resolvedAt', 'attemptAt', 'deliveryStatus', 'reattemptResult'];
      const all = (await tx.summary('conversation', scope, fields)).filter(c => c.channel !== 'eval' && c.channel !== 'demo');
      const stopped = new Set((await tx.list('suppression', scope)).map(x => x.id));
      const start = filters.from ? Date.parse(filters.from) : NaN;
      const end = filters.to ? Date.parse(filters.to) : NaN;
      const cohort = all.filter(c => (!shipment || c.shipment === shipment) && (!filters.brand || c.brand === filters.brand) && (!filters.language || c.language === filters.language) &&
        (!filters.reason || c.reason === filters.reason) && (!Number.isFinite(start) || c.attemptAt >= start) && (!Number.isFinite(end) || c.attemptAt < end));
      const enriched = cohort.map(c => stopped.has(c.contact) ? { ...c, status: 'opted_out' } : c);
      const matching = enriched.filter(c => !filters.status || c.status === filters.status).sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id));
      const page = Math.max(1, Math.min(1000, Number(filters.page) || 1));
      const rows = matching.slice((page - 1) * 30, page * 30).map(c => ({
        id: c.id, brand: c.brand, reason: c.reason, status: c.status, owner: c.owner, language: c.language, createdAt: c.createdAt, outcome: c.outcome
      }));
      return { rows, page, total: matching.length, brands: [...new Set(all.map(c => c.brand))].sort(), metrics: summarize(enriched, costs),
        health: {
          worker: await tx.get('system', 'worker'), poll: await tx.get('system', 'poll'),
          pollCursor: scope ? await tx.get('poll_cursor', scope) : null,
          pollError: await tx.get('system', 'poll_error'), modelError: await tx.get('system', 'model_error'),
          overdueWrites: await tx.countDue('operation', clock()), overdueDeliveryChecks: await tx.countDue('delivery_check', clock())
        } };
    });
  }
  async function setBrand(name, value, tenant) {
    if (typeof name !== 'string' || !name.trim() || name.length > 80 || !value || !['standard', 'warm'].includes(value.tone) ||
        !Array.isArray(value.languages) || !value.languages.length || value.languages.some(x => !languages.includes(x)) ||
        !Array.isArray(value.actions) || value.actions.some(x => !actionNames.includes(x))) throw new AppError('invalid_brand_config');
    const brand = { tone: value.tone, languages: [...new Set(value.languages)], actions: [...new Set(value.actions)] };
    return store.tx(tx => tx.put('brand', tenant ? vault.id('workspace_brand', tenant, name) : name, tenant ?? 'brands', brand));
  }
  return { register, ingest, start, startDemo, poll, receive, runDue, view, demoView, demoOperate, operate, queue, setBrand, getBrand: (name, tenant) => store.tx(tx => tx.get('brand', tenant ? vault.id('workspace_brand', tenant, name) : name)).then(value => value ?? defaultBrand) };
}

export function summarize(rows, costs) {
  const resolved = rows.filter(c => c.resolvedAt);
  const intervals = resolved.filter(c => c.attemptAt && c.resolvedAt >= c.attemptAt).map(c => (c.resolvedAt - c.attemptAt) / minute).sort((a, b) => a - b);
  const midpoint = Math.floor(intervals.length / 2);
  const median = !intervals.length ? null : intervals.length % 2 ? intervals[midpoint] : (intervals[midpoint - 1] + intervals[midpoint]) / 2;
  const provisional = rows.filter(c => ['reattempt', 'address_update', 'prepaid'].includes(c.outcome));
  const eligible = rows.filter(c => c.status !== 'opted_out' || c.openerAt);
  const known = rows.filter(c => c.deliveryStatus);
  const rtoCount = known.filter(c => c.deliveryStatus === 'rto').length;
  const unknownCount = rows.length - known.length;
  const verified = provisional.filter(c => c.deliveryStatus === 'delivered');
  const attempts = rows.filter(c => c.reattemptResult);
  const ratio = (a, b) => b ? a / b : null;
  const rescueCount = verified.length || provisional.length;
  return {
    eligible: eligible.length, contacted: rows.filter(c => c.openerAt).length, opened: rows.filter(c => c.openedAt).length,
    responded: rows.filter(c => c.respondedAt).length, resolved: resolved.length,
    outreachWithin30: rows.filter(c => c.openerAt && c.attemptAt && c.openerAt >= c.attemptAt && c.openerAt - c.attemptAt <= 30 * minute).length,
    medianMinutes: median, provisional: provisional.length, verified: known.length ? verified.length : null,
    provisionalRate: ratio(provisional.length, eligible.length), verifiedRate: known.length ? ratio(verified.length, eligible.length) : null,
    rtoRate: ratio(rtoCount, known.length),
    rtoCount, unknownFinalStatus: unknownCount,
    finalStatusCoverage: ratio(known.length, rows.length),
    rtoLowerBound: ratio(rtoCount, rows.length),
    rtoUpperBound: ratio(rtoCount + unknownCount, rows.length),
    finalStatusCount: known.length,
    shipmentCount: rows.length,
    reattemptSuccess: ratio(attempts.filter(c => c.reattemptResult === 'delivered').length, attempts.length),
    actualRupeesPerRescue: ratio(costs?.actual ?? 0, rescueCount),
    estimatedRupeesPerRescue: typeof costs?.estimate === 'number' ? ratio(costs.estimate, rescueCount) : null,
    costBasis: verified.length ? 'verified deliveries' : 'provisional rescue actions'
  };
}
