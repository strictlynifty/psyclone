#!/usr/bin/env node
/**
 * Style fidelity suite driver — exit #1.
 * - Always documents 40-case Rust harness (determinism).
 * - If PSYCLONE_STYLE_GOLDENS points at a dir of case-NN.rgba files (raw RGBA8
 *   width×height×4 from Photoshop), compares max |delta| ≤ 2.
 * - NEVER writes goldens from self (Spine trap).
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { spawnSync } from 'node:child_process';

const goldensDir = process.env.PSYCLONE_STYLE_GOLDENS ?? '';
const runCargo = process.env.PSYCLONE_STYLE_SKIP_CARGO !== '1';
let cargoDeterminism = null;
if (runCargo) {
  const r = spawnSync(
    'cargo',
    ['test', '-p', 'psyclone-core', '--lib', 'style::fidelity', '--', '--quiet'],
    { encoding: 'utf8', env: process.env, shell: true },
  );
  cargoDeterminism = {
    status: r.status,
    pass: r.status === 0,
    stderrTail: (r.stderr || r.stdout || '').split('\n').slice(-5).join('\n'),
  };
}

const manifest = {
  suite: 'style_fidelity_cases',
  cases: 40,
  asserts: ['determinism', 'expand>=0', 'ten_effect_kinds'],
  vsPhotoshop: 'NOT measured unless PSYCLONE_STYLE_GOLDENS is set',
  command: 'cargo test -p psyclone-core style::fidelity -- --nocapture',
  bench: 'cargo bench -p psyclone-bench --bench style_stack',
  exit1: 'partial-harness',
  cargoDeterminism,
  goldensDir: goldensDir || null,
  goldensFound: 0,
  goldensCompared: 0,
  goldensMaxDelta: null,
  goldensPass: null,
  note: 'Place external PS-sourced case-00.rgba … case-39.rgba; do not self-bless. See tests/golden/style-fidelity/README.md',
  goldensReadme: 'tests/golden/style-fidelity/README.md',
};

if (goldensDir && existsSync(goldensDir) && statSync(goldensDir).isDirectory()) {
  const files = readdirSync(goldensDir).filter((f) => /^case-\d+\.rgba$/i.test(f));
  manifest.goldensFound = files.length;
  // Without a rendered candidate set we only inventory — comparison needs
  // tools that emit case-N.out.rgba next to goldens (ref machine).
  const outs = readdirSync(goldensDir).filter((f) => /^case-\d+\.out\.rgba$/i.test(f));
  let maxD = 0;
  let compared = 0;
  for (const g of files) {
    const m = g.match(/case-(\d+)\.rgba/i);
    if (!m) continue;
    const outName = `case-${m[1]}.out.rgba`;
    if (!outs.includes(outName) && !outs.includes(outName.toLowerCase())) continue;
    const a = readFileSync(join(goldensDir, g));
    const b = readFileSync(join(goldensDir, outName));
    if (a.length !== b.length) {
      maxD = 255;
      compared += 1;
      continue;
    }
    for (let i = 0; i < a.length; i++) {
      const d = Math.abs(a[i] - b[i]);
      if (d > maxD) maxD = d;
    }
    compared += 1;
  }
  manifest.goldensCompared = compared;
  if (compared > 0) {
    manifest.goldensMaxDelta = maxD;
    manifest.goldensPass = maxD <= 2;
    manifest.vsPhotoshop = maxD <= 2 ? `PASS maxΔ=${maxD}` : `FAIL maxΔ=${maxD}`;
    manifest.exit1 = maxD <= 2 ? 'measured-pass' : 'measured-fail';
  } else if (files.length > 0) {
    manifest.vsPhotoshop = `${files.length} golden(s) present — run renderer to produce case-N.out.rgba`;
    manifest.exit1 = 'partial-goldens-present';
  }
}

console.log(JSON.stringify(manifest, null, 2));
if (manifest.goldensPass === false) process.exit(1);
if (cargoDeterminism && cargoDeterminism.pass === false) process.exit(1);
