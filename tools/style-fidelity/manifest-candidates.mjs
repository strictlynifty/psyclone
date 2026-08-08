#!/usr/bin/env node
/**
 * Build a checksum manifest of style fidelity **candidates** only.
 * Never invents or renames goldens (case-NN.rgba). Exit #1 handoff helper.
 *
 * Usage:
 *   node tools/style-fidelity/manifest-candidates.mjs
 *   PSYCLONE_STYLE_GOLDENS=D:\goldens node tools/style-fidelity/manifest-candidates.mjs
 *
 * Writes `candidates.manifest.json` next to the candidate dir.
 */
import { createHash } from 'node:crypto';
import {
  existsSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const outDir =
  process.env.PSYCLONE_STYLE_GOLDENS ||
  join(root, 'tests/golden/style-fidelity/candidates');

if (!existsSync(outDir) || !statSync(outDir).isDirectory()) {
  console.error(JSON.stringify({ ok: false, error: 'missing candidate dir', outDir }));
  process.exit(1);
}

const files = readdirSync(outDir)
  .filter((f) => /^case-\d+\.out\.rgba$/i.test(f))
  .sort((a, b) => {
    const na = Number(a.match(/case-(\d+)/i)?.[1] ?? 0);
    const nb = Number(b.match(/case-(\d+)/i)?.[1] ?? 0);
    return na - nb;
  });

/** FNV-1a 32-bit — matches core style fingerprint spirit (stable, no deps). */
function fnv1a32(buf) {
  let h = 0x811c9dc5;
  for (let i = 0; i < buf.length; i++) {
    h ^= buf[i];
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

const cases = [];
for (const name of files) {
  const full = join(outDir, name);
  const buf = readFileSync(full);
  const m = name.match(/case-(\d+)\.out\.rgba/i);
  cases.push({
    id: Number(m?.[1] ?? -1),
    file: name,
    bytes: buf.length,
    fnv1a32: fnv1a32(buf),
    sha256: createHash('sha256').update(buf).digest('hex').slice(0, 16),
  });
}

const manifest = {
  suite: 'style_fidelity_candidates_manifest',
  generatedAt: new Date().toISOString(),
  outDir,
  wroteGoldens: false,
  note:
    'Candidates only (*.out.rgba). Place PS case-NN.rgba goldens separately; never rename these to .rgba.',
  cases: cases.length,
  expectedCases: 40,
  complete: cases.length >= 40,
  entries: cases,
};

const dest = join(outDir, 'candidates.manifest.json');
writeFileSync(dest, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
console.log(
  JSON.stringify(
    {
      ok: true,
      dest,
      cases: cases.length,
      complete: manifest.complete,
      sample: cases.slice(0, 2),
    },
    null,
    2,
  ),
);
process.exit(cases.length > 0 ? 0 : 1);
