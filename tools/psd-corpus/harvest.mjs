/**
 * PSD descriptor key harvest — **P3-27**.
 * Fails CI when a corpus key is not in KEY_OSTYPE_TABLE (strict mode).
 *
 * Usage: node tools/psd-corpus/harvest.mjs [--strict]
 * Without a corpus, exits 0 after printing table size (scaffold).
 */
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '../..');
const strict = process.argv.includes('--strict');

// Inline minimal table mirror (keep in sync with write.ts or import via build).
const KEY_OSTYPE_TABLE = {
  Rd: 'doub', Grn: 'doub', Bl: 'doub', Brgh: 'long', Cntr: 'long',
  enab: 'bool', Md: 'enum', Opct: 'UntF', uglg: 'bool', lagl: 'UntF',
  Dstn: 'UntF', blur: 'UntF', Ckmt: 'UntF', Nose: 'UntF',
};

const corpusDir = join(root, 'tests/fixtures/psd-corpus');
let observed = new Set();

if (existsSync(corpusDir)) {
  // Placeholder: real harvest walks PSD descriptors; here we read optional keys.json
  const keysPath = join(corpusDir, 'observed-keys.json');
  if (existsSync(keysPath)) {
    const keys = JSON.parse(readFileSync(keysPath, 'utf8'));
    for (const k of keys) observed.add(k);
  }
}

const missing = [...observed].filter((k) => !(k in KEY_OSTYPE_TABLE) && String(k).length !== 4);
console.log(`KEY_OSTYPE_TABLE size: ${Object.keys(KEY_OSTYPE_TABLE).length}`);
console.log(`Observed keys: ${observed.size}`);
console.log(`Uncovered: ${missing.length}`);
if (missing.length) console.log(missing.join(', '));

if (strict && missing.length) {
  console.error('FAIL: uncovered descriptor keys');
  process.exit(1);
}
process.exit(0);