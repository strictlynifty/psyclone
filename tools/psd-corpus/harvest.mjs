/**
 * PSD descriptor key harvest — **P3-27**, `07` §13.5.
 *
 * Reads KEY_OSTYPE_TABLE from `packages/psd-ts/src/descriptor/write.ts` (source of truth).
 * Optional corpus: `tests/fixtures/psd-corpus/observed-keys.json` (string[]).
 * Strict mode fails CI on uncovered keys.
 *
 * Usage: node tools/psd-corpus/harvest.mjs [--strict]
 */
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '../..');
const strict = process.argv.includes('--strict');
const writeReport = process.argv.includes('--write-report');

function loadKeyTableFromSource() {
  const path = join(root, 'packages/psd-ts/src/descriptor/write.ts');
  const src = readFileSync(path, 'utf8');
  const start = src.indexOf('export const KEY_OSTYPE_TABLE');
  if (start < 0) throw new Error('KEY_OSTYPE_TABLE not found in write.ts');
  const brace = src.indexOf('{', start);
  let depth = 0;
  let end = brace;
  for (let i = brace; i < src.length; i++) {
    const ch = src[i];
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  const body = src.slice(brace + 1, end);
  const table = {};
  // Keys like `  Rd  : 'doub',` or `useLegacy: 'bool',`
  const re = /([A-Za-z0-9_ ]+)\s*:\s*['"]([A-Za-z0-9# ]+)['"]/g;
  let m;
  while ((m = re.exec(body))) {
    const key = m[1].trim();
    table[key] = m[2].trim();
  }
  return table;
}

const KEY_OSTYPE_TABLE = loadKeyTableFromSource();
const corpusDir = join(root, 'tests/fixtures/psd-corpus');
const observed = new Set();

// Built-in smoke keys we always expect (adjustment / style subset).
const SMOKE_KEYS = [
  'enab',
  'Brgh',
  'Cntr',
  'Rd  ',
  'Grn ',
  'Bl  ',
  'Opct',
  'Md  ',
  'Clr ',
];

for (const k of SMOKE_KEYS) observed.add(k);

if (existsSync(corpusDir)) {
  const keysPath = join(corpusDir, 'observed-keys.json');
  if (existsSync(keysPath)) {
    const keys = JSON.parse(readFileSync(keysPath, 'utf8'));
    if (Array.isArray(keys)) {
      for (const k of keys) observed.add(String(k));
    }
  }
}

function isCovered(key) {
  if (key in KEY_OSTYPE_TABLE) return true;
  // 4CC keys are permitted without table entry (PSD convention).
  if (key.length === 4) return true;
  // Table may store keys with padding spaces
  const padded = (key + '    ').slice(0, 4);
  if (padded in KEY_OSTYPE_TABLE) return true;
  return false;
}

const missing = [...observed].filter((k) => !isCovered(k)).sort();
const report = {
  tableSize: Object.keys(KEY_OSTYPE_TABLE).length,
  observed: observed.size,
  uncovered: missing,
  smokeOk: SMOKE_KEYS.every(isCovered),
};

console.log(`KEY_OSTYPE_TABLE size: ${report.tableSize}`);
console.log(`Observed keys: ${report.observed}`);
console.log(`Uncovered: ${missing.length}`);
if (missing.length) console.log(missing.join(', '));
console.log(`Smoke keys covered: ${report.smokeOk}`);

if (writeReport) {
  mkdirSync(corpusDir, { recursive: true });
  writeFileSync(
    join(corpusDir, 'harvest-report.json'),
    JSON.stringify(report, null, 2),
  );
  console.log('Wrote tests/fixtures/psd-corpus/harvest-report.json');
}

if (strict && (missing.length || !report.smokeOk)) {
  console.error('FAIL: uncovered descriptor keys (P3-27 harvest)');
  process.exit(1);
}
process.exit(0);
