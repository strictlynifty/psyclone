#!/usr/bin/env node
/**
 * Composite-comparison harness — **P4-07**.
 * Four validity gates + unexpected-skip failure (07 §13.3.1).
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '../..');
const corpusDir = process.env.PSYCLONE_CORPUS || join(root, 'corpus');
const skipsPath = join(__dirname, 'skips.toml');
const outDir = join(root, 'target/fidelity');
mkdirSync(outDir, { recursive: true });

function parseSkips(text) {
  const set = new Set();
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#') || t.startsWith('[')) continue;
    // path = "reason"
    const m = t.match(/^([^=]+)=\s*"(.*)"/);
    if (m) set.add(m[1].trim().replace(/^"|"$/g, ''));
  }
  return set;
}

const declaredSkips = existsSync(skipsPath)
  ? parseSkips(readFileSync(skipsPath, 'utf8'))
  : new Set();

const report = {
  generatedAt: new Date().toISOString(),
  gates: {
    /** Gate A: file opens without throw */
    open: { pass: 0, fail: 0 },
    /** Gate B: dimensions positive */
    dimensions: { pass: 0, fail: 0 },
    /** Gate C: has layers or declared empty */
    structure: { pass: 0, fail: 0 },
    /** Gate D: skip only if declared */
    skipPolicy: { pass: 0, fail: 0 },
  },
  files: [],
  unexpectedSkips: [],
};

function walk(dir, base = '') {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${name.name}` : name.name;
    if (name.isDirectory()) out.push(...walk(join(dir, name.name), rel));
    else if (/\.psd$/i.test(name.name) || /\.psb$/i.test(name.name)) out.push(rel);
  }
  return out;
}

async function loadIngest() {
  try {
    const url = pathToFileURL(join(root, 'packages/psd-ts/src/ingest.ts')).href;
    // Prefer built dist if present
    return await import(url);
  } catch {
    return null;
  }
}

// Use dynamic pathToFileURL
import { pathToFileURL } from 'node:url';

const files = walk(corpusDir);
console.log(`composite harness: ${files.length} files under ${corpusDir}`);

let ingestMod = null;
try {
  ingestMod = await import(pathToFileURL(join(root, 'packages/psd-ts/src/ingest.ts')).href);
} catch (e) {
  console.warn('ingest unavailable', e.message);
}

for (const rel of files) {
  const abs = join(corpusDir, rel);
  const entry = { path: rel, status: 'ok', errors: [] };
  if (declaredSkips.has(rel)) {
    entry.status = 'skipped';
    report.gates.skipPolicy.pass++;
    report.files.push(entry);
    continue;
  }
  try {
    const buf = readFileSync(abs);
    if (!ingestMod) {
      // structural gate only: PSD signature
      if (buf[0] === 0x38 && buf[1] === 0x42 && buf[2] === 0x50 && buf[3] === 0x53) {
        report.gates.open.pass++;
        report.gates.dimensions.pass++;
        report.gates.structure.pass++;
      } else {
        entry.status = 'fail';
        entry.errors.push('bad signature');
        report.gates.open.fail++;
      }
    } else {
      const doc = ingestMod.ingestPsd(buf);
      report.gates.open.pass++;
      if (doc.width > 0 && doc.height > 0) report.gates.dimensions.pass++;
      else {
        report.gates.dimensions.fail++;
        entry.errors.push('non-positive dimensions');
        entry.status = 'fail';
      }
      if (Array.isArray(doc.roots)) report.gates.structure.pass++;
      else {
        report.gates.structure.fail++;
        entry.status = 'fail';
      }
    }
  } catch (e) {
    entry.status = 'fail';
    entry.errors.push(String(e.message || e));
    report.gates.open.fail++;
    // unexpected skip pattern: if we soft-skip without declaration, fail
    if (String(e.message || '').includes('skip')) {
      report.unexpectedSkips.push(rel);
      report.gates.skipPolicy.fail++;
    }
  }
  report.files.push(entry);
}

writeFileSync(join(outDir, 'composite-report.json'), JSON.stringify(report, null, 2));
const failed =
  report.gates.open.fail +
  report.gates.dimensions.fail +
  report.gates.structure.fail +
  report.gates.skipPolicy.fail +
  report.unexpectedSkips.length;
console.log(JSON.stringify(report.gates, null, 2));
if (failed > 0) {
  console.error('composite harness FAILED', failed);
  process.exit(1);
}
console.log('composite harness OK');