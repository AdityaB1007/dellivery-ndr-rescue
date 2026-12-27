import { openStore } from './store.mjs';
import { vault } from './security.mjs';
import { createTms, defaultTms } from './tms.mjs';
import { createGroq } from './agent.mjs';
import { createRescue } from './rescue.mjs';

export async function makeRuntime(env = process.env) {
  const deployed = Boolean(env.VERCEL) || env.NODE_ENV === 'production';
  if (deployed && !env.DATABASE_URL) throw new Error('DATABASE_URL is required for deployment');
  const security = vault(env.APP_SECRET);
  const store = await openStore({ url: !deployed && env.LOCAL_SQLITE === 'true' ? undefined : env.DATABASE_URL, file: env.LOCAL_DB || '.data/local.sqlite' });
  const tms = createTms({ store, base: env.TMS_BASE_URL || defaultTms });
  const model = createGroq({ store, apiKey: env.GROQ_API_KEY, model: env.GROQ_MODEL });
  const estimate = Number(env.ESTIMATED_PILOT_RUPEES);
  const rescue = createRescue({ store, vault: security, tms, model,
    costs: { actual: 0, estimate: env.ESTIMATED_PILOT_RUPEES && Number.isFinite(estimate) && estimate >= 0 ? estimate : undefined }
  });
  return {
    store, security, rescue, tms, pilotKey: env.TMS_API_KEY,
    demoKey: deployed ? env.DEMO_TMS_API_KEY : undefined,
    workspaceEnabled: deployed && env.JUDGE_WORKSPACE_ENABLED === 'true' &&
      new URL(env.TMS_BASE_URL || defaultTms).origin === defaultTms,
    opsPassword: env.OPS_PASSWORD || null,
    evalEnabled: env.ENABLE_EVAL_API === 'true'
  };
}

let runtime;
export function getRuntime() {
  if (!runtime) runtime = makeRuntime().catch(error => { runtime = undefined; throw error; });
  return runtime;
}
