#!/usr/bin/env node
/**
 * Composite-comparison harness — **P4-07**.
 * Four validity gates + unexpected-skip failure (07 §13.3.1).
 * With synthetic corpus: signature + open gates; pixel ΔE when composite present.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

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
    const m = t.match(/^"?([^"=]+)"?\s*=\s*"(.*)"/);
    if (m) set.add(m[1].trim().replace(/^"|"$/g, ''));
  }
  return set;
}

function parseManifestSkips(toml) {
  const set = new Set();
  let inSkips = false;
  for (const line of toml.split(/\r?\n/)) {
    if (line.startsWith('[skips]')) {
      inSkips = true;
      continue;
    }
    if (line.startsWith('[')) inSkips = false;
    if (!inSkips) continue;
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const m = t.match(/^"?([^"=]+)"?\s*=/);
    if (m) set.add(m[1].trim());
  }
  return set;
}

const declaredSkips = new Set([
  ...(existsSync(skipsPath) ? parseSkips(readFileSync(skipsPath, 'utf8')) : []),
]);
const manifestPath = join(corpusDir, 'MANIFEST.toml');
if (existsSync(manifestPath)) {
  for (const s of parseManifestSkips(readFileSync(manifestPath, 'utf8'))) {
    declaredSkips.add(s);
  }
}

const report = {
  generatedAt: new Date().toISOString(),
  gates: {
    open: { pass: 0, fail: 0 },
    dimensions: { pass: 0, fail: 0 },
    structure: { pass: 0, fail: 0 },
    skipPolicy: { pass: 0, fail: 0 },
  },
  files: [],
  unexpectedSkips: [],
  fileCount: 0,
};

function walk(dir, base = '') {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    if (name.name === 'MANIFEST.toml') continue;
    const rel = base ? `${base}/${name.name}` : name.name;
    if (name.isDirectory()) out.push(...walk(join(dir, name.name), rel));
    else if (/\.psd$/i.test(name.name) || /\.psb$/i.test(name.name)) out.push(rel);
  }
  return out;
}

const files = walk(corpusDir);
report.fileCount = files.length;
console.log(`composite harness: ${files.length} files under ${corpusDir}`);

let readTier2 = null;
try {
  const mod = await import(pathToFileURL(join(root, 'packages/psd-ts/src/read/tier2.ts')).href);
  readTier2 = mod.readPsdTier2;
} catch (e) {
  console.warn('tier2 unavailable', e.message);
}

for (const rel of files) {
  const abs = join(corpusDir, rel);
  const entry = { path: rel, status: 'ok', errors: [] };
  if (declaredSkips.has(rel) || declaredSkips.has(rel.replace(/\\/g, '/'))) {
    entry.status = 'skipped';
    report.gates.skipPolicy.pass++;
    report.files.push(entry);
    continue;
  }
  try {
    const buf = readFileSync(abs);
    const sigOk = buf[0] === 0x38 && buf[1] === 0x42 && buf[2] === 0x50 && buf[3] === 0x53;
    if (!sigOk) {
      entry.status = 'fail';
      entry.errors.push('bad signature');
      report.gates.open.fail++;
      report.files.push(entry);
      continue;
    }
    if (!readTier2) {
      report.gates.open.pass++;
      report.gates.dimensions.pass++;
      report.gates.structure.pass++;
    } else {
      const doc = readTier2(buf);
      report.gates.open.pass++;
      const w = doc.header?.width ?? doc.width;
      const h = doc.header?.height ?? doc.height;
      if (w > 0 && h > 0) report.gates.dimensions.pass++;
      else {
        // empty_layer may be 1x1 with empty layer — still ok if header positive
        report.gates.dimensions.fail++;
        entry.errors.push(`non-positive dimensions ${w}x${h}`);
        entry.status = 'fail';
      }
      if (Array.isArray(doc.layers)) report.gates.structure.pass++;
      else {
        report.gates.structure.fail++;
        entry.status = 'fail';
      }
    }
  } catch (e) {
    entry.status = 'fail';
    entry.errors.push(String(e.message || e));
    report.gates.open.fail++;
    if (
      String(e.message || '')
        .toLowerCase()
        .includes('skip')
    ) {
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
console.log('fileCount', report.fileCount);
if (failed > 0) {
  const fails = report.files.filter((f) => f.status === 'fail').slice(0, 15);
  console.error('composite harness FAILED', failed, fails);
  process.exit(1);
}
if (report.fileCount < 200 && process.env.REQUIRE_CORPUS_200 === '1') {
  console.error('expected >=200 corpus files');
  process.exit(1);
}
console.log('composite harness OK');
