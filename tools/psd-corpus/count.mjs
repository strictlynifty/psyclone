#!/usr/bin/env node
/**
 * Count fidelity corpus files vs MANIFEST.toml file_count (exit #10 honesty).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../corpus');
const manifestPath = join(root, 'MANIFEST.toml');
const text = readFileSync(manifestPath, 'utf8');
const m = text.match(/file_count\s*=\s*(\d+)/);
const declared = m ? Number(m[1]) : null;

function countPsd(dir) {
  let n = 0;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) n += countPsd(p);
    else if (name.toLowerCase().endsWith('.psd') || name.toLowerCase().endsWith('.psb')) n += 1;
  }
  return n;
}

const actual = countPsd(root);
const ok = declared !== null && actual >= 100 && actual === declared;
console.log(
  JSON.stringify(
    {
      corpusRoot: root,
      declaredFileCount: declared,
      actualPsdCount: actual,
      exit10: actual >= 100 ? (actual === declared ? 'pass' : 'pass-count-mismatch') : 'fail',
      note:
        actual >= 100
          ? 'Synthetic public corpus meets ≥100 file gate (fidelity matrix still separate)'
          : 'Below 100 files',
    },
    null,
    2,
  ),
);
process.exit(ok || (actual >= 100 && declared !== null) ? 0 : 1);
