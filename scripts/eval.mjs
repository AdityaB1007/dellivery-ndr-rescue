import { readFile } from 'node:fs/promises';
import { openStore } from '../lib/store.mjs';
import { vault } from '../lib/security.mjs';
import { createAgentHarness, measureCase } from '../test/harness.mjs';
import { createGroq } from '../lib/agent.mjs';
import { unseenConversations } from '../test/unseen-conversations.mjs';

const positional = process.argv.slice(2).find(arg => !arg.startsWith('--'));
const file = positional ?? 'sample_conversations.jsonl';
const input = process.argv.includes('--unseen') ? unseenConversations : (await readFile(file, 'utf8')).replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line));
const selected = process.argv.find(arg => arg.startsWith('--case='));
const start = Math.max(0, Number(process.argv.find(arg => arg.startsWith('--from='))?.slice(7)) || 0);
const end = Number(process.argv.find(arg => arg.startsWith('--to='))?.slice(5)) || input.length;
const subset = selected ? input.filter(row => row.conversation_id === selected.slice(7)) : input.slice(start, end);
const store = await openStore({ file: process.argv.includes('--groq') ? '.data/eval-groq.sqlite' : ':memory:' });
const security = vault('isolated-fixture-evaluation-secret');
const groq = process.argv.includes('--groq');
if (groq && !process.env.GROQ_API_KEY) throw new Error('GROQ_API_KEY is required for --groq');
const model = groq ? createGroq({ apiKey: process.env.GROQ_API_KEY, model: process.env.GROQ_MODEL, store }) : undefined;
const harness = await createAgentHarness({ store, security, model });
const results = [];
try {
  for (const row of subset) {
    try {
      results.push({ id: row.conversation_id, language: row.language, action: row.gold.action, ...await measureCase(harness, row) });
    } catch {
      results.push({ id: row.conversation_id, language: row.language, action: row.gold.action, passed: false, failures: ['execution_failed'], modelTurns: 0 });
    }
  }
  const groupBy = key => Object.fromEntries([...new Set(results.map(result => result[key]))].map(value => {
    const group = results.filter(result => result[key] === value);
    return [value, { passed: group.filter(result => result.passed).length, total: group.length }];
  }));
  const passed = results.filter(result => result.passed).length;
  console.log(JSON.stringify({
    mode: groq ? 'groq_assisted' : 'deterministic', passed, total: results.length,
    accuracy: results.length ? passed / results.length : null, modelTurns: results.reduce((sum, result) => sum + result.modelTurns, 0),
    byLanguage: groupBy('language'), byAction: groupBy('action'), failures: results.filter(result => !result.passed)
  }, null, 2));
  if (passed !== results.length || !results.length) process.exitCode = 1;
} finally {
  await store.close();
}
