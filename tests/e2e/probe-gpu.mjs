#!/usr/bin/env node
// P0-25 — run `@psyclone/gpu`'s capability probe in a real browser engine and record
// the result in `docs/adr/ADR-004-appendix.md`.
//
// Spec: 09 §4 P0-25 ("GPU capability probe: adapter, backend, MAX_TEXTURE_SIZE,
// timestamp-query availability matrix … recorded in docs/adr/ADR-004-appendix.md"),
// 05 §9.1–§9.4, ADR-004, ADR-026, OQ-08-03, OQ-08-13.
//
// WHY A SCRIPT AND NOT A TEST. `10` §10.1 and OQ-08-03 both say the same thing in
// different words: **no CI gate may depend on the answer.** A capability matrix is a
// record of the machine it ran on, so asserting a value in it would assert the runner.
// The Vitest suite (`packages/gpu/test/probe.test.ts`) tests the probe's *contract* —
// that it never throws and degrades to a well-formed "no GPU" — which is the part that
// is machine-independent and therefore gateable.
//
// Usage:
//   node tests/e2e/probe-gpu.mjs                # probe, print, update the appendix
//   node tests/e2e/probe-gpu.mjs --no-write     # probe and print only
//   node tests/e2e/probe-gpu.mjs --json         # emit raw JSON for a reference machine
//
// PLAYWRIGHT_BROWSERS_PATH / PSYCLONE_CHROMIUM select the browser, exactly as
// tests/e2e/verify-vertical-slice.mjs does.

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const ENTRY = join(ROOT, 'packages/gpu/src/index.ts');
const APPENDIX = join(ROOT, 'docs/adr/ADR-004-appendix.md');

const argv = process.argv.slice(2);
const WRITE = !argv.includes('--no-write');
const AS_JSON = argv.includes('--json');

// The configurations to record. Chromium's WebGPU and its WebGL2 backend are both
// selected by command line, and R4 §4 documents that the Linux answer depends on the
// flags (`--enable-unsafe-webgpu --ozone-platform=x11 --use-angle=vulkan …`). Recording
// one configuration and calling it "the matrix" would hide exactly the variation
// OQ-08-03 asks about — the timestamp-query row genuinely differs between these two.
const CONFIGURATIONS = [
  {
    id: 'chromium-default',
    title: 'Headless Chromium — default flags',
    args: ['--no-sandbox', '--disable-gpu-sandbox', '--ignore-gpu-blocklist'],
  },
  {
    id: 'chromium-webgpu-hardware',
    title: 'Headless Chromium — WebGPU enabled (hardware path)',
    // Windows/AMD: enable WebGPU + ANGLE D3D11 (not SwiftShader) so the discrete GPU answers.
    args: [
      '--no-sandbox',
      '--disable-gpu-sandbox',
      '--ignore-gpu-blocklist',
      '--enable-unsafe-webgpu',
      '--enable-features=Vulkan,UseSkiaRenderer',
      '--use-angle=d3d11',
    ],
  },
  {
    // System Google Chrome headed — WebGPU is often stripped in headless-shell.
    id: 'chrome-stable-webgpu',
    title: 'Google Chrome stable (headed) — WebGPU / hardware WebGL2',
    channel: 'chrome',
    headless: false,
    args: [
      '--no-sandbox',
      '--disable-gpu-sandbox',
      '--ignore-gpu-blocklist',
      '--enable-unsafe-webgpu',
      '--enable-features=WebGPU,Vulkan',
      '--use-angle=d3d11',
      // headless=new can still leave gpu available with these on some builds
      '--window-size=800,600',
    ],
  },
  {
    id: 'chromium-angle-swiftshader',
    title: 'Headless Chromium — `--use-angle=swiftshader` (software rasterizer)',
    args: ['--no-sandbox', '--enable-unsafe-webgpu', '--use-angle=swiftshader'],
  },
];

// --- bundle the probe -------------------------------------------------------
// The probe is TypeScript in a workspace package; a browser needs one JS file. Vite is
// already a root devDependency (ADR-017), so this adds nothing to the tree.
const { build } = await import('vite');
const bundled = await build({
  configFile: false,
  logLevel: 'error',
  build: {
    write: false,
    minify: false,
    target: 'esnext',
    lib: { entry: ENTRY, formats: ['es'], fileName: 'probe' },
  },
});
const chunks = Array.isArray(bundled) ? bundled : [bundled];
const code = chunks[0]?.output?.[0]?.code;
if (typeof code !== 'string') {
  console.error('probe-gpu: vite produced no bundle for packages/gpu/src/index.ts');
  process.exit(1);
}
const MODULE = `${code}\nglobalThis.__psyclone_gpu = { probeGpu, formatProbeReport, summarizeProbe };\n`;

// --- run it -----------------------------------------------------------------
const { chromium } = await import('playwright');
const executablePath = process.env['PSYCLONE_CHROMIUM'];

const results = [];
for (const config of CONFIGURATIONS) {
  let browser;
  try {
    // Headed Chrome is more likely to expose navigator.gpu on Windows than headless-shell.
    const wantHeaded = config.channel === 'chrome' || config.headless === false;
    browser = await chromium.launch({
      args: config.args,
      headless: wantHeaded ? false : true,
      ...(config.channel ? { channel: config.channel } : {}),
      ...(executablePath === undefined || config.channel ? {} : { executablePath }),
    });
  } catch (cause) {
    console.error(`probe-gpu: ${config.id} — browser failed to launch: ${cause}`);
    results.push({ config, error: String(cause), result: null, version: null });
    continue;
  }

  const version = browser.version();
  const page = await browser.newPage();
  const consoleLines = [];
  page.on('console', (m) => consoleLines.push(`${m.type()}: ${m.text()}`));
  page.on('pageerror', (e) => consoleLines.push(`pageerror: ${e.message}`));

  let result = null;
  let error = null;
  try {
    // `about:blank` is enough: the probe touches `navigator.gpu` and a canvas, neither
    // of which needs an origin. Keeping it origin-free is deliberate — a probe that
    // only works behind a server is a probe that cannot run in the packaged app.
    await page.goto('about:blank');
    await page.addScriptTag({ content: MODULE, type: 'module' });
    await page.waitForFunction(() => globalThis.__psyclone_gpu !== undefined, { timeout: 15_000 });
    result = await page.evaluate(async () => {
      const r = await globalThis.__psyclone_gpu.probeGpu();
      return {
        result: r,
        report: globalThis.__psyclone_gpu.formatProbeReport(r),
        summary: globalThis.__psyclone_gpu.summarizeProbe(r),
      };
    });
  } catch (cause) {
    error = String(cause);
  } finally {
    await browser.close();
  }

  results.push({ config, version, error, ...(result ?? { result: null, report: null }) });

  console.log(`\n=== ${config.title} ===`);
  console.log(`browser: ${version}`);
  if (error !== null) {
    console.log(`FAILED: ${error}`);
  } else {
    console.log(`summary: ${result.summary}`);
    console.log(result.report);
  }
  if (consoleLines.length > 0) {
    console.log('--- page console ---');
    for (const l of consoleLines) console.log(`  ${l}`);
  }
}

if (AS_JSON) {
  console.log(
    JSON.stringify(
      results.map((r) => ({ id: r.config.id, ...r.result })),
      null,
      2,
    ),
  );
}

// --- record -----------------------------------------------------------------
if (!WRITE) process.exit(results.every((r) => r.error === null) ? 0 : 1);

const stamp = new Date().toISOString().slice(0, 10);
let doc;
try {
  doc = await readFile(APPENDIX, 'utf8');
} catch {
  console.error(
    `probe-gpu: ${APPENDIX} does not exist. It carries a hand-written preamble that this\n` +
      `  script must not invent — create it first, then re-run.`,
  );
  process.exit(1);
}

for (const r of results) {
  const begin = `<!-- BEGIN PROBE: ${r.config.id} -->`;
  const end = `<!-- END PROBE: ${r.config.id} -->`;
  const body =
    r.error !== null
      ? `**Probe failed:** ${r.error}`
      : [
          `**Recorded:** ${stamp} · **Runtime:** ${r.version}`,
          '',
          '> Produced by `node tests/e2e/probe-gpu.mjs`. Everything between the PROBE',
          '> markers is generated — edit the probe, not this block.',
          '',
          r.report,
        ].join('\n');
  const block = `${begin}\n\n### ${r.config.title}\n\n${body}\n\n${end}`;

  const startIdx = doc.indexOf(begin);
  const endIdx = doc.indexOf(end);
  if (startIdx !== -1 && endIdx !== -1) {
    doc = doc.slice(0, startIdx) + block + doc.slice(endIdx + end.length);
  } else {
    doc = `${doc.trimEnd()}\n\n${block}\n`;
  }
}

await mkdir(dirname(APPENDIX), { recursive: true });
await writeFile(APPENDIX, doc, 'utf8');
console.log(`\nprobe-gpu: recorded ${results.length} configuration(s) in ${APPENDIX}`);
process.exit(results.every((r) => r.error === null) ? 0 : 1);
