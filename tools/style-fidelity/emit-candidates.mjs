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

const size = Number(process.env.PSYCLONE_STYLE_SIZE || 64);
const report = {
  suite: 'style_fidelity_emit_candidates',
  outDir,
  size,
  wroteGoldens: false, // hard invariant
  note:
    'Writes case-NN.out.rgba via cargo run -p psyclone-bench --bin style-emit-candidates. Goldens (case-N.rgba) must come from Photoshop.',
};

const r = spawnSync(
  'cargo',
  [
    'run',
    '-p',
    'psyclone-bench',
    '--bin',
    'style-emit-candidates',
    '--release',
    '--',
    outDir,
    String(size),
  ],
  { encoding: 'utf8', env: process.env, shell: true, cwd: root },
);

report.cargoStatus = r.status;
report.stdoutTail = (r.stdout || '').trim().split('\n').slice(-3).join('\n');
if (r.status !== 0) {
  report.stderrTail = (r.stderr || '').split('\n').slice(-8).join('\n');
}

console.log(JSON.stringify(report, null, 2));
process.exit(r.status === 0 ? 0 : 1);
