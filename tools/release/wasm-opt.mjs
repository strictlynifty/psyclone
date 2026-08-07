#!/usr/bin/env node
/**
 * Optional wasm-opt pass after wasm-pack.
 * When binaryen `wasm-opt` is missing, copies through and exits 0 so local
 * builds stay unblocked (release CI may install binaryen and re-run).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, copyFileSync, statSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const wasm = resolve(root, 'packages/core-bindings/wasm/psyclone_wasm_bg.wasm');
const dev = process.argv.includes('--dev');

if (!existsSync(wasm)) {
  console.error('wasm-opt: missing', wasm);
  process.exit(1);
}

const before = statSync(wasm).size;
const which = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['wasm-opt'], {
  encoding: 'utf8',
});
if (which.status !== 0) {
  console.warn(
    `[wasm-opt] binaryen not on PATH — keeping ${before} byte package (${dev ? 'dev' : 'release'}).`,
  );
  process.exit(0);
}

const out = wasm + '.opt';
const args = dev
  ? ['-O0', wasm, '-o', out]
  : ['-Os', '--enable-bulk-memory', '--enable-mutable-globals', wasm, '-o', out];
const r = spawnSync('wasm-opt', args, { stdio: 'inherit' });
if (r.status !== 0) {
  console.warn('[wasm-opt] failed — keeping unoptimized wasm');
  process.exit(0);
}
if (existsSync(out)) {
  copyFileSync(out, wasm);
  const after = statSync(wasm).size;
  console.info(`[wasm-opt] ${before} → ${after} bytes`);
}
