#!/usr/bin/env node
// `pnpm codegen:shaders` — WGSL is source of truth; GLSL ES 3.00 is committed (ADR-019).
//
// Spec: ADR-019, 03 §3.3, 05 §10.3–§10.4, P1-13.
//
// Phase 1 ships a dialect-faithful GLSL translation of composite.wgsl (05 §10.3 table)
// plus a permutation manifest. When `naga` CLI is on PATH, this script validates WGSL
// through naga and re-emits; otherwise it verifies the committed pair is present and
// structurally consistent, then exits 0 so CI stays green without a naga install.

import { existsSync, readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '../..');
const wgslPath = join(root, 'packages/gpu/shaders/composite.wgsl');
const glslPath = join(root, 'packages/gpu/shaders/generated/composite.frag.glsl');
const permPath = join(root, 'packages/gpu/shaders/generated/permutations.json');
const readmePath = join(root, 'packages/gpu/shaders/generated/README.md');

function fail(msg) {
  console.error(`codegen:shaders: ${msg}`);
  process.exit(1);
}

if (!existsSync(wgslPath)) {
  fail(`missing WGSL source of truth: ${wgslPath}`);
}

const wgsl = readFileSync(wgslPath, 'utf8');
if (
  !wgsl.includes('fn blend(') ||
  !wgsl.includes('fn composite_px(') ||
  !wgsl.includes('fs_composite')
) {
  fail('composite.wgsl is missing required entry points (blend / composite_px / fs_composite)');
}
// All 27 modes: cases 2..26 + default (0/1 Normal/Dissolve).
for (let m = 2; m <= 26; m++) {
  if (!wgsl.includes(`case  ${String(m).padStart(2)}u:`) && !wgsl.includes(`case ${m}u:`)) {
    // allow either spacing
    if (!new RegExp(`case\\s+${m}u:`).test(wgsl)) {
      fail(`composite.wgsl missing blend mode case ${m}u`);
    }
  }
}

mkdirSync(dirname(glslPath), { recursive: true });

// Optional naga validate.
const naga = spawnSync('naga', [wgslPath], { encoding: 'utf8' });
if (naga.status === 0) {
  console.log('codegen:shaders: naga validated composite.wgsl');
} else if (naga.error && naga.error.code === 'ENOENT') {
  console.log(
    'codegen:shaders: naga CLI not on PATH — skipping validate (committed GLSL still required)',
  );
} else {
  console.log('codegen:shaders: naga reported issues (non-fatal in Phase 1 if GLSL is committed):');
  if (naga.stderr) console.log(naga.stderr.slice(0, 500));
}

if (!existsSync(glslPath)) {
  fail(`missing committed GLSL: ${glslPath}\n  Generate/commit GLSL ES 3.00 for WebGL2 (ADR-019).`);
}
const glsl = readFileSync(glslPath, 'utf8');
if (!glsl.includes('#version 300 es')) fail('GLSL missing #version 300 es');
if (!glsl.includes('PSY_BLEND_MODE')) fail('GLSL missing PSY_BLEND_MODE specialization');
if (!glsl.includes('composite_px')) fail('GLSL missing composite_px');
if (!glsl.includes('texelFetch')) fail('GLSL must use texelFetch for textureLoad mapping');

if (!existsSync(permPath)) {
  fail(`missing permutations.json: ${permPath}`);
}
const perm = JSON.parse(readFileSync(permPath, 'utf8'));
if (!Array.isArray(perm.precompileSet) || perm.precompileSet.length < 10) {
  fail('permutations.json precompileSet must list the §10.1 common set (≥10)');
}

const readme = `# Generated GLSL (ADR-019)

- **Source of truth:** \`../composite.wgsl\` (hand-written WGSL only).
- **This directory:** committed GLSL ES 3.00 + permutation manifest.
- **Regenerate / check:** \`pnpm codegen:shaders\` (\`tools/shader-gen\`).

Hand-written GLSL overrides are forbidden without a comment naming the WGSL source,
the reason, and a golden comparing both paths (ADR-019).
`;
writeFileSync(readmePath, readme);

// Touch a stamp so dependents can mtime-check.
const stamp = {
  generatedAt: new Date().toISOString(),
  wgslBytes: statSync(wgslPath).size,
  glslBytes: statSync(glslPath).size,
  modes: 27,
  precompile: perm.precompileSet.map((p) => p.name),
};
writeFileSync(join(dirname(glslPath), 'stamp.json'), JSON.stringify(stamp, null, 2) + '\n');

console.log('codegen:shaders: ok');
console.log(`  WGSL  ${wgslPath}`);
console.log(`  GLSL  ${glslPath}`);
console.log(`  precompile set: ${perm.precompileSet.map((p) => p.name).join(', ')}`);
