import { readFile } from 'node:fs/promises';
import { compareOutcomes } from '../lib/outcome-comparison.mjs';

const path = process.argv[2];
if (!path) {
  console.error('Usage: node scripts/compare-outcomes.mjs <aggregate-json>');
  process.exit(1);
}
try {
  const input = JSON.parse(await readFile(path, 'utf8'));
  console.log(JSON.stringify(compareOutcomes(input), null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
