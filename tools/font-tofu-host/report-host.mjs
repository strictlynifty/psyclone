#!/usr/bin/env node
/**
 * Exit #6 partial host report — run on each OS, collect JSON for the matrix.
 * Does NOT claim product-complete zero-tofu without all three desktop OSes.
 *
 * Usage: node tools/font-tofu-host/report-host.mjs
 *        node tools/font-tofu-host/report-host.mjs --out target/glyph-ink-win.json
 */
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '../..');
const args = process.argv.slice(2);
const outIdx = args.indexOf('--out');
const outPath =
  outIdx >= 0 && args[outIdx + 1]
    ? resolve(args[outIdx + 1])
    : null;

// Reuse filename heuristic suite (no browser).
const r = spawnSync(process.execPath, [resolve(root, 'tools/font-tofu-host/run.mjs')], {
  encoding: 'utf8',
  cwd: root,
});
let body = {};
try {
  body = JSON.parse(r.stdout || '{}');
} catch {
  body = { parseError: true, stdout: (r.stdout || '').slice(0, 500) };
}

const report = {
  suite: 'exit6_host_glyph_presence',
  generatedAt: new Date().toISOString(),
  platform: process.platform,
  arch: process.arch,
  node: process.version,
  presence: body,
  productComplete: false,
  note:
    'Filename presence only. Full exit #6 needs glyph-ink canvas proof on Windows + macOS + Linux. Never self-bless goldens.',
  nextSteps: [
    'Run this script on macOS and Linux hosts; archive JSON under target/glyph-ink-*.json',
    'In browser/Electron: Type ▸ Glyph Ink Probe and Type ▸ Check Missing Fonts…',
    'Exit #6 PASS only when all three OS reports show zeroTofuLikely + glyphInkSuite.coreHaveInk',
  ],
};

const text = JSON.stringify(report, null, 2);
console.log(text);
if (outPath) {
  const dir = dirname(outPath);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  writeFileSync(outPath, text + '\n', 'utf8');
  console.error(`wrote ${outPath}`);
}
process.exit(r.status === 0 || body.zeroTofuLikely ? 0 : 1);
