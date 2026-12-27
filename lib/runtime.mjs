import { openStore } from './store.mjs';
import { vault } from './security.mjs';
import { createTms, defaultTms } from './tms.mjs';
import { createGroq } from './agent.mjs';
import { createRescue } from './rescue.mjs';
import { demoEvent, demoKey, demoTransport } from './demo.mjs';

export async function makeRuntime(env = process.env) {
  const deployed = Boolean(env.VERCEL) || env.NODE_ENV === 'production';
  const simulation = env.DEMO_MODE === 'true' || (!deployed && !env.TMS_API_KEY && !env.DATABASE_URL);
  if (deployed && !env.DATABASE_URL) throw new Error('DATABASE_URL is required for deployment');
  const security = vault(env.APP_SECRET || (simulation && !deployed ? 'local-development-only-secret-2026' : undefined));
  const store = await openStore({ url: !deployed && env.LOCAL_SQLITE === 'true' ? undefined : env.DATABASE_URL, file: env.LOCAL_DB });
  const fixture = simulation ? demoTransport({ initial: [
    demoEvent({ id: '1' }), demoEvent({ id: '2', phone: '9000000102', language: 'hi', reason: 'ADDRESS_ISSUE', brand: 'Demo Essentials' }),
    demoEvent({ id: '3', phone: '9000000103', language: 'ta', reason: 'COD_NOT_READY' }),
    demoEvent({ id: '4', phone: '9000000104', language: 'hinglish', reason: 'FUTURE_DELIVERY_REQUESTED' }),
    demoEvent({ id: '5', phone: '9000000105', reason: 'CUSTOMER_REFUSED' })
  ] }) : null;
  if (simulation) await store.tx(async tx => {
    if (!await tx.get('brand', 'Demo Essentials')) {
      await tx.put('brand', 'Demo Essentials', 'brands', { tone: 'warm', languages: ['hi', 'en'], actions: ['address_update', 'reattempt', 'rto'] });
    }
  });
  const tms = createTms({ store, base: simulation ? 'http://127.0.0.1' : env.TMS_BASE_URL || defaultTms, fetcher: fixture?.fetch });
  const model = createGroq({ store, apiKey: env.GROQ_API_KEY, model: env.GROQ_MODEL });
  const estimate = Number(env.ESTIMATED_PILOT_RUPEES);
  const rescue = createRescue({ store, vault: security, tms, model,
    silenceMs: simulation && !deployed && Number(env.DEMO_SILENCE_MS) >= 100 ? Number(env.DEMO_SILENCE_MS) : undefined,
    costs: { actual: 0, estimate: env.ESTIMATED_PILOT_RUPEES && Number.isFinite(estimate) && estimate >= 0 ? estimate : undefined }
  });
  return {
    store, security, rescue, simulation, fixture, tms, pilotKey: simulation ? demoKey : env.TMS_API_KEY,
    demoKey: env.DEMO_TMS_API_KEY,
    opsPassword: env.OPS_PASSWORD || (simulation && !deployed ? 'demo-delivery' : null),
    evalEnabled: env.ENABLE_EVAL_API === 'true'
  };
}

let runtime;
export function getRuntime() {
  if (!runtime) runtime = makeRuntime().catch(error => { runtime = undefined; throw error; });
  return runtime;
}
