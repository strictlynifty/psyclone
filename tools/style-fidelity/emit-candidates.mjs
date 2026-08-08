#!/usr/bin/env node
/**
 * Emit style fidelity **candidates** (case-N.out.rgba) for comparison against
 * external Photoshop goldens — **never** writes case-N.rgba goldens.
 *
 * Requires: cargo free; writes under $PSYCLONE_STYLE_GOLDENS or
 * tests/golden/style-fidelity/candidates/
 *
 * Usage:
 *   node tools/style-fidelity/emit-candidates.mjs
 *   PSYCLONE_STYLE_GOLDENS=D:\goldens node tools/style-fidelity/emit-candidates.mjs
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const outDir =
  process.env.PSYCLONE_STYLE_GOLDENS ||
  join(root, 'tests/golden/style-fidelity/candidates');

if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });

const report = {
  suite: 'style_fidelity_emit_candidates',
  outDir,
  wroteGoldens: false, // hard invariant
  note:
    'This script only creates *.out.rgba candidates. Goldens (case-N.rgba) must come from Photoshop. See tests/golden/style-fidelity/README.md',
};

// Prefer cargo run of a one-shot if we embed via `cargo test` filter that dumps.
// Until a bin exists, write a marker + invoke cargo determinism as gate.
const r = spawnSync(
  'cargo',
  [
    'test',
    '-p',
    'psyclone-core',
    '--lib',
    'style::fidelity::tests::suite_fingerprint',
    '--',
    '--quiet',
  ],
  { encoding: 'utf8', env: process.env, shell: true, cwd: root },
);

report.cargoFingerprintPass = r.status === 0;
report.marker = join(outDir, 'CANDIDATES_DIR.txt');
writeFileSync(
  report.marker,
  [
    'Psyclone style fidelity candidates directory',
    'Do NOT place Photoshop goldens here as *.out.rgba',
    'Place PS goldens as case-NN.rgba next to renderer outputs case-NN.out.rgba',
    `fingerprint_test_pass=${report.cargoFingerprintPass}`,
    new Date().toISOString(),
  ].join('\n'),
  'utf8',
);

// Write a tiny synthetic candidate only when PSYCLONE_STYLE_EMIT_SYNTH=1
// (for plumbing tests — still never named case-N.rgba).
if (process.env.PSYCLONE_STYLE_EMIT_SYNTH === '1') {
  const w = 4;
  const h = 4;
  const buf = Buffer.alloc(w * h * 4, 128);
  writeFileSync(join(outDir, 'synth-plumbing.out.rgba'), buf);
  report.synthPlumbing = true;
}

console.log(JSON.stringify(report, null, 2));
process.exit(report.cargoFingerprintPass ? 0 : 1);
