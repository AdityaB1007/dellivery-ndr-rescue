import { createGroq } from '../lib/agent.mjs';
import { classify } from '../lib/dialogue.mjs';
import { openStore } from '../lib/store.mjs';
import { modelProbes } from '../test/model-probes.mjs';

if (!process.env.GROQ_API_KEY) throw new Error('GROQ_API_KEY is required');
const store = await openStore({ file: ':memory:' });
try {
  const model = createGroq({ store, apiKey: process.env.GROQ_API_KEY, model: process.env.GROQ_MODEL });
  for (const probe of modelProbes) {
    const rule = classify(probe.text, {}, Date.now());
    const result = rule === 'unknown' ? await model(probe.text, {}) : null;
    const passed = result === probe.expected;
    console.log(JSON.stringify({ language: probe.language, expected: probe.expected, rule, result, passed }));
    if (!passed) process.exitCode = 1;
  }
  const error = await store.tx(tx => tx.get('system', 'model_error'));
  if (error) console.error(error.code);
} finally {
  await store.close();
}
