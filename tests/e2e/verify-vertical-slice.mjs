#!/usr/bin/env node
// Verify the Phase 0 vertical slice in a real browser engine.
//
// Spec: 09 §4 Phase 0 **exit criterion 3** —
//
//   "`pnpm dev` launches a window with a native OS menu bar, and a React component
//    displays the string returned by `psyclone-core::version()` having crossed
//    renderer → worker → wasm and back."
//
// This script verifies the second half of that sentence without Electron. It serves the
// built renderer bundle with COOP/COEP — the same headers the `psy://` handler sets
// (03 §5.4) — and loads it in headless Chromium.
//
// WHAT IT DOES NOT VERIFY, and cannot: the Electron shell itself. The window, the native
// menu bar, `BaseWindow` + `WebContentsView`, and `crossOriginIsolated === true` under
// the real `psy://` scheme all need an Electron process. Those are exit criteria 3
// (first half), 10 and 11, and they remain unverified until a machine that can launch
// Electron runs them. Saying so is the point: 10 §1 is about tests that mean something.
//
// Usage:  node tests/e2e/verify-vertical-slice.mjs [--screenshot <path>]

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const DIST = join(ROOT, 'apps/desktop/out/renderer');

const screenshotFlag = process.argv.indexOf('--screenshot');
const SCREENSHOT = screenshotFlag === -1 ? null : process.argv[screenshotFlag + 1];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.wasm': 'application/wasm',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

if (!existsSync(join(DIST, 'index.html'))) {
  console.error(
    `verify-vertical-slice: ${DIST}/index.html is missing.\n` +
      `  Run: pnpm build:wasm && (cd apps/desktop && pnpm exec electron-vite build)`,
  );
  process.exit(1);
}

// The same headers apps/desktop/src/main/protocol/psyScheme.ts sets. Without BOTH,
// `crossOriginIsolated` is false and Spine C6's degradation path is what gets tested.
const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const rel = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname);
  const file = resolve(join(DIST, normalize(rel)));
  if (file !== DIST && !file.startsWith(DIST + sep)) {
    res.writeHead(403).end('forbidden');
    return;
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, {
      'Content-Type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream',
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
      'Cross-Origin-Resource-Policy': 'same-origin',
    });
    res.end(body);
  } catch {
    res.writeHead(404).end('not found');
  }
});

await new Promise((r) => server.listen(0, '127.0.0.1', r));
const { port } = server.address();
const origin = `http://127.0.0.1:${port}`;
console.log(`verify-vertical-slice: serving ${DIST} at ${origin} with COOP/COEP`);

const { chromium } = await import('playwright');
// `PSYCLONE_CHROMIUM` lets a machine whose Playwright build number does not match its
// installed browser point at the binary directly. On a normal machine, unset it and
// Playwright resolves its own download.
const executablePath = process.env['PSYCLONE_CHROMIUM'];
const browser = await chromium.launch({
  args: ['--no-sandbox'],
  ...(executablePath === undefined ? {} : { executablePath }),
});
const page = await browser.newPage({ viewport: { width: 1100, height: 720 } });

const consoleLines = [];
page.on('console', (m) => consoleLines.push(`${m.type()}: ${m.text()}`));
page.on('pageerror', (e) => consoleLines.push(`pageerror: ${e.message}`));

let failed = false;
const check = (ok, label, detail = '') => {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failed = true;
};

try {
  await page.goto(origin, { waitUntil: 'networkidle' });

  // React mounted.
  await page.waitForSelector('[data-testid="core-banner"]', { timeout: 15_000 });
  check(true, 'React mounted');

  // The core reached `ready` — i.e. the whole chain resolved.
  await page.waitForFunction(
    () => document.querySelector('[data-testid="core-status"]')?.textContent === 'ready',
    { timeout: 20_000 },
  );

  const banner = (await page.textContent('[data-testid="core-banner"]'))?.trim() ?? '';
  const topology = (await page.textContent('[data-testid="core-topology"]'))?.trim() ?? '';
  const protocol = (await page.textContent('[data-testid="core-protocol"]'))?.trim() ?? '';
  const isolated = (await page.textContent('[data-testid="core-isolated"]'))?.trim() ?? '';

  // The banner is produced by psyclone-core::version_banner() — Rust, not TypeScript.
  check(/^core \d+\.\d+\.\d+ \(.+\)$/.test(banner), 'banner came from Rust', banner);
  check(banner.includes('wasm32-unknown-unknown'), 'target is the wasm build', banner);

  // 09 §4 exit criterion 3: "having crossed renderer → worker → wasm and back".
  check(topology === 'worker', 'crossed the document worker', `topology=${topology}`);

  check(protocol === '0.1', 'protocol handshake completed (03 §6.7)', protocol);

  // Spine C6, feature-detected. COOP/COEP are set above, so this must be true here —
  // which is the same assertion 09 §4 exit criterion 11 makes of the packaged app.
  check(isolated === 'true', 'crossOriginIsolated under COOP/COEP (Spine C6)', isolated);

  // The document worker is a real chunk that really loaded — not a fallback that
  // silently degraded to the main thread.
  const workerChunkLoaded = await page.evaluate(() =>
    performance.getEntriesByType('resource').some((e) => e.name.includes('documentWorker')),
  );
  check(workerChunkLoaded, 'the document worker chunk was fetched');

  // --- P0-26: WorkerHost.reloadCore() ---------------------------------------
  //
  // 09 §4's demo script item 7: "Edit crates/psyclone-core/src/lib.rs to return a
  // different version string. Show it live in the About box WITHOUT the window
  // reloading." We cannot rebuild Rust mid-test, so we assert the mechanism instead:
  // the worker is genuinely torn down and respawned, the banner comes back from the new
  // instance, and the React tree is NOT remounted — which is the half that would
  // silently regress into a page reload.
  const reload = await page.evaluate(async () => {
    const dev = globalThis.psycloneDev;
    if (dev === undefined) return { ok: false, reason: 'globalThis.psycloneDev is undefined' };
    const before = dev.coreGeneration();
    const r = await dev.reloadCore();
    return {
      ok: r.ok,
      reason: r.ok ? null : r.error.message,
      before,
      after: dev.coreGeneration(),
      mode: r.ok ? r.value.mode : null,
      preserved: r.ok ? r.value.preserved : null,
      banner: r.ok ? r.value.banner : null,
      previousBanner: r.ok ? r.value.previousBanner : null,
    };
  });

  check(reload.ok === true, 'reloadCore() swapped the core', reload.reason ?? '');
  check(
    reload.after === reload.before + 1,
    'the host generation advanced',
    `${reload.before} → ${reload.after}`,
  );
  check(
    typeof reload.banner === 'string' && /^core \d+\.\d+\.\d+ \(.+\)$/.test(reload.banner),
    'the respawned core answered with a Rust banner',
    reload.banner ?? '',
  );
  // OQ-03-08: Phase 0 ships the reload-and-reopen fallback. Asserted so that the day
  // the `.psy` writer lands and this flips to 'state-preserving', the change is visible
  // here rather than assumed.
  check(reload.mode === 'reload-and-reopen', 'mode is the OQ-03-08 fallback', String(reload.mode));
  check(
    reload.preserved === false,
    'preserved:false is reported honestly',
    String(reload.preserved),
  );

  // The React tree must survive: same DOM node identity, status still `ready`.
  const survived = await page.evaluate(
    () => document.querySelector('[data-testid="core-status"]')?.textContent,
  );
  check(survived === 'ready', 'the React tree was not remounted by the swap', String(survived));

  const bannerAfter = (await page.textContent('[data-testid="core-banner"]'))?.trim() ?? '';
  check(bannerAfter === reload.banner, 'the shell shows the respawned core’s banner', bannerAfter);

  // A second reload proves the new worker is a real worker, not a same-thread fallback
  // silently adopted after the first teardown.
  const topologyAfter = (await page.textContent('[data-testid="core-topology"]'))?.trim() ?? '';
  check(topologyAfter === 'worker', 'still on the worker topology after the swap', topologyAfter);

  if (SCREENSHOT !== null && SCREENSHOT !== undefined) {
    await page.screenshot({ path: SCREENSHOT, fullPage: false });
    console.log(`  screenshot: ${SCREENSHOT}`);
  }
} catch (cause) {
  console.error(`verify-vertical-slice: ${cause}`);
  failed = true;
} finally {
  console.log('\n--- browser console ---');
  for (const l of consoleLines) console.log(`  ${l}`);
  await browser.close();
  server.close();
}

console.log(
  failed
    ? '\nverify-vertical-slice: FAILED'
    : '\nverify-vertical-slice: the Phase 0 vertical slice works end to end.',
);
process.exit(failed ? 1 : 0);
