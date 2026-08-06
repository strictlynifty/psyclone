#!/usr/bin/env node
// Verify the Electron shell — `pnpm test:shell`.
//
// Spec: 09 §4 Phase 0 **exit criterion 3** —
//
//   "`pnpm dev` launches a window with a native OS menu bar, and a React component
//    displays the string returned by `psyclone-core::version()` having crossed
//    renderer → worker → wasm and back."
//
// **exit criterion 10** —
//
//   "The perf HUD (`Ctrl/⌘+Alt+P`) opens and shows a live frame-time sparkline, backend
//    name, and boundary-crossing counts — all zero-workload, all non-zero counters."
//
// and **exit criterion 11** —
//
//   "`crossOriginIsolated === true` in the packaged app under the `psy://` protocol,
//    and the app logs which threading mode it selected."
//
// # Why this exists beside `test:slice`
//
// `tests/e2e/verify-vertical-slice.mjs` proves the half of criterion 3 that needs no
// window: renderer → worker → wasm → renderer, in headless Chromium, over an HTTP
// server that sends the same COOP/COEP headers the `psy://` handler sets. It says so in
// its own header, and it explicitly does NOT prove the shell.
//
// This script proves the shell: a real Electron main process, a real `BaseWindow` with
// a real `WebContentsView`, a real `Menu.getApplicationMenu()`, and the renderer served
// over the **real `psy://` scheme** by `apps/desktop/src/main/protocol/psyScheme.ts` —
// which is the only configuration in which criterion 11 means anything. The custom
// protocol, not an HTTP stand-in, is the thing under test.
//
// Runs headless via `xvfb-run -a` on Linux and needs `--no-sandbox` when uid 0.
//
// Usage:
//   xvfb-run -a node tests/e2e/verify-electron-shell.mjs [--screenshot <path>]
//   xvfb-run -a node tests/e2e/verify-electron-shell.mjs --packaged [--screenshot <path>]
//
// # Two drivers, and the reason is a fuse, not a preference
//
// The **default** mode drives `apps/desktop/out/` through Playwright's Electron driver,
// which attaches to the *main* process over Node's inspector and can therefore evaluate
// `BaseWindow.getAllWindows()` and `Menu.getApplicationMenu()` — the window and menu
// halves of criterion 3.
//
// `--packaged` drives `apps/desktop/release/linux-unpacked/psyclone`, the artefact
// `pnpm package` produced with its code inside an asar. Playwright **cannot** attach to
// it, and that is by design rather than by accident: `electron-builder.yml` sets
// `electronFuses.enableNodeCliInspectArguments: false` (`03` §13.3's hardening), so the
// packaged binary ignores `--inspect` and never prints the `Debugger listening on ws://`
// line Playwright's `_electron.launch()` waits for. It hangs for the full launch timeout
// and reports nothing useful. Flipping the fuse to make a test pass would weaken a
// shipped binary for the benefit of the harness, which is backwards.
//
// `--remote-debugging-port` is a **Chromium** switch and is unaffected by that fuse, so
// the packaged mode speaks CDP to the renderer directly over Node's built-in
// `WebSocket`. What it gives up is main-process evaluation: in packaged mode the window
// and menu assertions are replaced by the main process's own stdout and by the
// root-window screenshot, which shows the native menu bar. Everything renderer-side —
// the `psy://` origin, `crossOriginIsolated`, the COOP/COEP headers, the Rust banner and
// the HUD — is asserted identically in both modes, from the same expression strings.

import { spawn, execFileSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const DESKTOP = join(ROOT, 'apps/desktop');
const MAIN_ENTRY = join(DESKTOP, 'out/main/index.js');
const PACKAGED = join(DESKTOP, 'release/linux-unpacked/psyclone');

const screenshotFlag = process.argv.indexOf('--screenshot');
const SCREENSHOT = screenshotFlag === -1 ? null : (process.argv[screenshotFlag + 1] ?? null);
const USE_PACKAGED = process.argv.includes('--packaged');

const target = USE_PACKAGED ? PACKAGED : MAIN_ENTRY;
if (!existsSync(target)) {
  console.error(
    `verify-electron-shell: ${target} is missing.\n` +
      (USE_PACKAGED
        ? '  Run: pnpm package'
        : '  Run: pnpm build:wasm && (cd apps/desktop && pnpm exec electron-vite build)'),
  );
  process.exit(1);
}
console.log(`verify-electron-shell: driving the ${USE_PACKAGED ? 'PACKAGED' : 'built out/'} app`);

let failed = false;
const check = (ok, label, detail = '') => {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failed = true;
};

/* -------------------------------------------------------------------------- */
/* The renderer-side assertions, written once and run by both drivers         */
/* -------------------------------------------------------------------------- */

/**
 * Poll `expression` until it is truthy.
 *
 * Deliberately a `setTimeout` loop over `evaluate` rather than Playwright's
 * `waitForFunction`: that helper polls on `requestAnimationFrame` by default, and a
 * renderer under Xvfb with no window manager is periodically treated as not visible, at
 * which point rAF stops firing and every wait times out while the app is in fact
 * healthy. Observed on 2026-08-06 — the same build passed and failed on consecutive runs
 * depending on nothing but that. Polling on a timer measures the app; polling on rAF
 * measures the compositor's opinion of the window. It also gives both drivers one
 * implementation instead of two.
 */
async function pollUntil(evaluate, expression, timeoutMs, label) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    let ok = false;
    try {
      ok = (await evaluate(`!!(${expression})`)) === true;
    } catch {
      ok = false;
    }
    if (ok) return true;
    if (Date.now() > deadline) {
      check(false, label, `timed out after ${timeoutMs} ms`);
      return false;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
}

/**
 * Assertions shared by both modes.
 *
 * `driver` is the thin surface the two transports agree on:
 *   `evaluate(expression)` → the value of a JS expression in the renderer,
 *   `waitFor(expression, timeoutMs, label)` → poll until it is truthy,
 *   `pressPerfHud()` → Ctrl+Alt+P at the renderer,
 *   `pageScreenshot(path)` → a renderer-only fallback capture.
 *
 * Expressions are strings rather than functions because CDP's `Runtime.evaluate` takes
 * source text; making Playwright take the same strings is what keeps one copy of the
 * assertions instead of two that drift.
 */
async function assertRenderer(driver) {
  // --- criterion 11: `psy://` and cross-origin isolation ------------------------
  //
  // The whole point of the criterion is the *custom protocol* path. Assert the origin
  // first so a silent fall-back to the dev server cannot pass this as `psy://`.
  const location = await driver.evaluate(
    '({ protocol: location.protocol, origin: location.origin, href: location.href })',
  );
  check(location.protocol === 'psy:', 'the renderer is served over psy://', location.href);

  const isolation = await driver.evaluate(`(() => {
    let sab = false;
    try { sab = new SharedArrayBuffer(8).byteLength === 8; } catch { sab = false; }
    return {
      crossOriginIsolated: globalThis.crossOriginIsolated,
      sharedArrayBuffer: typeof SharedArrayBuffer !== 'undefined',
      sabConstructs: sab,
    };
  })()`);
  check(
    isolation.crossOriginIsolated === true,
    'crossOriginIsolated === true under psy:// (Spine C6, 09 §4 criterion 11)',
    String(isolation.crossOriginIsolated),
  );
  check(isolation.sharedArrayBuffer, 'SharedArrayBuffer is defined');
  check(isolation.sabConstructs, 'a SharedArrayBuffer really allocates');

  // The response headers the handler actually sent, read back from the renderer. If
  // isolation ever fails, this is the evidence that says which header was missing.
  const headers = await driver.evaluate(
    `fetch(location.origin + '/index.html').then((r) => ({
       coop: r.headers.get('cross-origin-opener-policy'),
       coep: r.headers.get('cross-origin-embedder-policy'),
       corp: r.headers.get('cross-origin-resource-policy'),
       status: r.status,
     }))`,
  );
  console.log(`      psy:// headers: ${JSON.stringify(headers)}`);
  check(headers.coop === 'same-origin', 'COOP: same-origin', String(headers.coop));
  check(headers.coep === 'require-corp', 'COEP: require-corp', String(headers.coep));

  // --- criterion 3: the Rust string in a React component ------------------------
  await driver.waitFor(
    `document.querySelector('[data-testid="core-status"]')?.textContent === 'ready'`,
    60_000,
    'the core reached status=ready',
  );
  const shell = await driver.evaluate(`(() => {
    const t = (id) => document.querySelector('[data-testid="' + id + '"]')?.textContent?.trim() ?? '';
    return {
      banner: t('core-banner'),
      topology: t('core-topology'),
      isolated: t('core-isolated'),
      bridge: globalThis.psyclone === undefined
        ? null
        : { platform: globalThis.psyclone.platform, electron: globalThis.psyclone.versions.electron,
            chrome: globalThis.psyclone.versions.chrome },
    };
  })()`);
  check(
    /^core \d+\.\d+\.\d+ \(.+\)$/.test(shell.banner),
    'the banner came from Rust',
    shell.banner,
  );
  check(shell.banner.includes('wasm32-unknown-unknown'), 'target is the wasm build', shell.banner);
  check(shell.topology === 'worker', 'crossed the document worker', shell.topology);
  check(shell.isolated === 'true', 'the shell reports crossOriginIsolated', shell.isolated);
  // The preload bridge really ran. `contextIsolation: true` + `sandbox: true` means a
  // preload that fails to load degrades *silently* to "no bridge", which is how the
  // ESM-preload defect stayed invisible.
  check(
    shell.bridge !== null,
    'the preload contextBridge is exposed (03 §4 C10)',
    JSON.stringify(shell.bridge),
  );

  // --- criterion 10 / P0-31: the perf HUD ---------------------------------------
  await driver.pressPerfHud();
  await driver.waitFor(
    `document.querySelector('[data-testid="perf-hud"]') !== null`,
    10_000,
    'Ctrl+Alt+P opened the perf HUD',
  );
  // `05` §9.3's ladder probes both backends with a timeout per rung, so on a machine
  // with no GPU the honest answer takes a few seconds to arrive. Waiting for it is the
  // difference between asserting "the HUD shows a backend" and asserting "the HUD shows
  // the placeholder it renders while it does not know yet".
  await driver.waitFor(
    `(document.querySelector('[data-testid="perf-hud-backend"]')?.textContent ?? '') !== 'probing…'`,
    30_000,
    'the GPU probe resolved',
  );
  const hud = await driver.evaluate(`(() => {
    const t = (id) => document.querySelector('[data-testid="' + id + '"]')?.textContent?.trim() ?? '';
    const canvas = document.querySelector('[data-testid="perf-hud-sparkline"]');
    return {
      present: document.querySelector('[data-testid="perf-hud"]') !== null,
      sparklineIsCanvas: canvas?.tagName === 'CANVAS',
      sparklinePainted: (() => {
        if (canvas === null) return false;
        const c = canvas.getContext('2d');
        if (c === null) return false;
        const px = c.getImageData(0, 0, canvas.width, canvas.height).data;
        for (let i = 3; i < px.length; i += 4) if (px[i] !== 0) return true;
        return false;
      })(),
      backend: t('perf-hud-backend'),
      crossings: t('perf-hud-crossings'),
      tileCache: t('perf-hud-tile-cache'),
      jobQueue: t('perf-hud-job-queue'),
      frameTime: t('perf-hud-frame-time'),
      frames: t('perf-hud-frames'),
    };
  })()`);
  check(hud.present, 'Ctrl+Alt+P opened the perf HUD');
  check(hud.sparklineIsCanvas, 'the frame-time sparkline is a <canvas> (Spine Rule 2)');
  // Not "a canvas exists" — "a canvas with pixels in it". An imperative HUD that never
  // ran its rAF loop would pass every assertion above and draw nothing.
  check(hud.sparklinePainted, 'the sparkline has really been painted', hud.frames);
  check(hud.backend.length > 0, 'the HUD names the GPU backend', hud.backend);
  check(/\d/.test(hud.crossings), 'the HUD shows boundary-crossing counts', hud.crossings);
  check(/[1-9]/.test(hud.crossings), 'the crossing counters are non-zero', hud.crossings);
  check(/\d/.test(hud.tileCache), 'the HUD shows tile-cache occupancy', hud.tileCache);
  check(/\d/.test(hud.jobQueue), 'the HUD shows job-queue depth', hud.jobQueue);
  check(/\d/.test(hud.frameTime), 'the HUD shows a frame time', hud.frameTime);
}

/**
 * Capture the whole X root window.
 *
 * A renderer-only screenshot cannot show the thing criterion 3 names first — the
 * **native menu bar** is an OS widget outside the `WebContentsView`, so it does not
 * appear in `Page.captureScreenshot` or `page.screenshot()`. `import(1)` from ImageMagick
 * grabs the X display, which is where the menu bar actually is. Falls back to the
 * renderer-only capture where `import` or `$DISPLAY` is unavailable, because a partial
 * artefact beats none.
 */
async function capture(driver, path) {
  // Give the sparkline a couple of seconds of history so the screenshot shows a curve
  // rather than an empty grid.
  await new Promise((r) => setTimeout(r, 2000));
  if (process.env['DISPLAY'] !== undefined && process.env['DISPLAY'] !== '') {
    try {
      execFileSync('import', ['-window', 'root', path], { stdio: 'pipe' });
      console.log(`  screenshot (X root window, native menu bar included): ${path}`);
      return;
    } catch (cause) {
      console.log(`  note: ImageMagick import failed (${String(cause).split('\n')[0]})`);
    }
  }
  await driver.pageScreenshot(path);
  console.log(`  screenshot (renderer only — no X capture available): ${path}`);
}

/* -------------------------------------------------------------------------- */
/* Driver A — the built out/ tree, through Playwright's Electron driver       */
/* -------------------------------------------------------------------------- */

async function runDev(mainLog) {
  const { _electron: electron } = await import('playwright');

  // `--no-sandbox` because the container runs as uid 0 and Electron refuses the sandbox
  // there ("Running as root without --no-sandbox is not supported", crbug.com/638180).
  // It changes nothing this script asserts: the sandbox governs the renderer's OS
  // privileges, not the protocol handler, the window, or the menu.
  const app = await electron.launch({ args: ['.', '--no-sandbox'], cwd: DESKTOP, timeout: 60_000 });
  app.process().stdout?.on('data', (d) => mainLog.push(String(d).trimEnd()));
  app.process().stderr?.on('data', (d) => mainLog.push(String(d).trimEnd()));

  const consoleLines = [];
  try {
    const page = await app.firstWindow({ timeout: 60_000 });
    page.on('console', (m) => consoleLines.push(`${m.type()}: ${m.text()}`));
    page.on('pageerror', (e) => consoleLines.push(`pageerror: ${e.message}`));

    // --- criterion 3, first half: there IS a window -----------------------------
    //
    // ADR-005: `BaseWindow` + `WebContentsView`, not `BrowserWindow`. Counted in the
    // main process so that "a window exists" is the main process's answer, not an
    // inference from the fact that a page loaded.
    const windowShape = await app.evaluate(({ BaseWindow, BrowserWindow }) => ({
      baseWindows: BaseWindow.getAllWindows().length,
      browserWindows: BrowserWindow.getAllWindows().length,
      bounds: BaseWindow.getAllWindows()[0]?.getContentBounds() ?? null,
      childViews: BaseWindow.getAllWindows()[0]?.contentView.children.length ?? 0,
    }));
    check(windowShape.baseWindows === 1, 'one BaseWindow exists', String(windowShape.baseWindows));
    check(
      windowShape.browserWindows === 0,
      'no BrowserWindow was created (ADR-005)',
      String(windowShape.browserWindows),
    );
    check(
      windowShape.childViews >= 1,
      'the window holds a WebContentsView',
      `${windowShape.childViews} child view(s)`,
    );
    // Not an equality check against 1440×900: a window manager may clamp to the screen,
    // and this container's Xvfb is smaller. What is being asserted is that the window
    // has a real content area and that `createDocumentWindow`'s layout callback gave the
    // view the whole of it — a zero-sized view is the failure this catches.
    check(
      (windowShape.bounds?.width ?? 0) >= 960 && (windowShape.bounds?.height ?? 0) >= 600,
      'content bounds respect 03 §5.1’s 960×600 minimum',
      JSON.stringify(windowShape.bounds),
    );

    // --- criterion 3, second half: the native menu bar ---------------------------
    //
    // `03` §4 C03: "One menu template; per-focus enable/check mutation, never rebuild."
    // Read off the live `Menu`, which is the object the OS draws.
    const menu = await app.evaluate(({ Menu }) => {
      const m = Menu.getApplicationMenu();
      if (m === null) return null;
      return {
        top: m.items.map((i) => i.label),
        perfHud: m.items
          .flatMap((i) => i.submenu?.items ?? [])
          .filter((i) => i.label === 'Performance HUD')
          .map((i) => ({ label: i.label, accelerator: i.accelerator, enabled: i.enabled })),
        disabledCount: m.items.flatMap((i) => i.submenu?.items ?? []).filter((i) => !i.enabled)
          .length,
      };
    });
    check(menu !== null, 'Menu.getApplicationMenu() returns a live menu');
    // The nine `09` §4 demo-script menus. `&` mnemonics are stripped for comparison.
    const EXPECTED = [
      'File',
      'Edit',
      'Image',
      'Layer',
      'Select',
      'Filter',
      'View',
      'Window',
      'Help',
    ];
    const top = (menu?.top ?? []).map((l) => l.replace(/&/g, ''));
    check(
      EXPECTED.every((label) => top.includes(label)),
      'the nine top-level menus are present',
      top.join(' / '),
    );
    check(
      (menu?.perfHud.length ?? 0) === 1 && menu?.perfHud[0]?.accelerator !== undefined,
      'View ▸ Performance HUD carries its accelerator',
      JSON.stringify(menu?.perfHud ?? []),
    );
    check(
      (menu?.disabledCount ?? 0) > 0,
      'most items are disabled because there is no document',
      `${menu?.disabledCount} disabled`,
    );

    const evaluate = (expression) => page.evaluate(expression);
    const driver = {
      evaluate,
      waitFor: (expression, timeoutMs, label) => pollUntil(evaluate, expression, timeoutMs, label),
      pressPerfHud: () => page.keyboard.press('Control+Alt+P'),
      pageScreenshot: (path) => page.screenshot({ path }),
    };
    await assertRenderer(driver);

    // Checked after the load, because `createDocumentWindow` deliberately shows the
    // window on `did-finish-load` rather than up front — `03` §5.1's no-white-flash rule.
    const visible = await app.evaluate(
      ({ BaseWindow }) => BaseWindow.getAllWindows()[0]?.isVisible() ?? false,
    );
    check(visible, 'the window is shown once did-finish-load fired');

    if (SCREENSHOT !== null) await capture(driver, SCREENSHOT);
    // The threading-mode line criterion 11 asks the app to log. It travels
    // renderer → preload → ipcMain → main-process stdout.
    await new Promise((r) => setTimeout(r, 500));
  } finally {
    console.log('--- renderer console ---');
    for (const l of consoleLines) console.log(`  ${l}`);
    await app.close();
  }
}

/* -------------------------------------------------------------------------- */
/* Driver B — the packaged app, over Chromium's remote-debugging port         */
/* -------------------------------------------------------------------------- */

/** A minimal CDP client over Node's built-in `WebSocket`. No dependency (ADR-025). */
function cdpConnect(wsUrl) {
  const socket = new WebSocket(wsUrl);
  const pending = new Map();
  let nextId = 0;
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(String(event.data));
    const waiter = pending.get(message.id);
    if (waiter === undefined) return;
    pending.delete(message.id);
    if (message.error !== undefined) waiter.reject(new Error(JSON.stringify(message.error)));
    else waiter.resolve(message.result);
  });
  const open = new Promise((res, rej) => {
    socket.addEventListener('open', () => res(undefined), { once: true });
    socket.addEventListener('error', () => rej(new Error(`cdp: cannot connect to ${wsUrl}`)), {
      once: true,
    });
  });
  return {
    open,
    send(method, params = {}) {
      nextId += 1;
      const id = nextId;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        socket.send(JSON.stringify({ id, method, params }));
      });
    },
    close() {
      socket.close();
    },
  };
}

async function runPackaged(mainLog) {
  const child = spawn(PACKAGED, ['--no-sandbox', '--remote-debugging-port=0'], { cwd: DESKTOP });

  let port = null;
  await new Promise((res, rej) => {
    const timer = setTimeout(() => rej(new Error('no "DevTools listening" line in 60 s')), 60_000);
    const onData = (chunk) => {
      const text = String(chunk);
      mainLog.push(text.trimEnd());
      const match = /DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//.exec(text);
      if (match !== null) {
        port = match[1];
        clearTimeout(timer);
        res(undefined);
      }
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
  });

  // The page target appears once `loadURL` has started; poll rather than sleep.
  let pageTarget = null;
  for (let attempt = 0; attempt < 120 && pageTarget === null; attempt += 1) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      pageTarget = targets.find((t) => t.type === 'page' && t.url.startsWith('psy://')) ?? null;
    } catch {
      pageTarget = null;
    }
    if (pageTarget === null) await new Promise((r) => setTimeout(r, 500));
  }
  if (pageTarget === null) throw new Error('no psy:// page target appeared on the CDP endpoint');
  check(true, 'the packaged app exposes a psy:// page target', pageTarget.url);

  const cdp = cdpConnect(pageTarget.webSocketDebuggerUrl);
  await cdp.open;

  const evaluate = async (expression) => {
    const result = await cdp.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (result.exceptionDetails !== undefined) {
      throw new Error(
        result.exceptionDetails.exception?.description ?? JSON.stringify(result.exceptionDetails),
      );
    }
    return result.result.value;
  };

  const driver = {
    evaluate,
    waitFor: (expression, timeoutMs, label) => pollUntil(evaluate, expression, timeoutMs, label),
    // CDP modifier bitmask: Alt = 1, Ctrl = 2. `AppShell`'s handler reads `altKey` and
    // `ctrlKey`, so the accelerator is exercised through the same listener a user hits.
    pressPerfHud: async () => {
      const base = { modifiers: 3, key: 'p', code: 'KeyP', windowsVirtualKeyCode: 80 };
      await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...base });
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
    },
    pageScreenshot: async (path) => {
      const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(path, Buffer.from(shot.data, 'base64'));
    },
  };

  try {
    // `/json/list` reports the target's *intended* URL as soon as the navigation to
    // `psy://` is started, but `Runtime.evaluate` runs in whichever execution context is
    // current — which for a few hundred milliseconds is still the initial `about:blank`.
    // Asserting before the context swaps reads `about:blank` and a false
    // `crossOriginIsolated`, which is the criterion failing for a reason that is purely
    // the harness's.
    await pollUntil(
      evaluate,
      `location.protocol === 'psy:' && document.readyState !== 'loading'`,
      30_000,
      'the psy:// document became the current execution context',
    );
    await assertRenderer(driver);
    if (SCREENSHOT !== null) await capture(driver, SCREENSHOT);
    await new Promise((r) => setTimeout(r, 500));
  } finally {
    cdp.close();
    child.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 500));
    if (child.exitCode === null) child.kill('SIGKILL');
  }

  console.log(
    '  note: the BaseWindow/Menu assertions are the out/ mode’s — the packaged binary ' +
      'fuses --inspect off (03 §13.3), so no main-process evaluation is possible. The ' +
      'native menu bar is in the root-window screenshot.',
  );
}

/* -------------------------------------------------------------------------- */

const mainLog = [];
try {
  await (USE_PACKAGED ? runPackaged(mainLog) : runDev(mainLog));

  // Criterion 11's second clause, in both modes: the app must *log* the threading mode
  // it selected. The line travels renderer → preload → ipcMain → main-process stdout.
  const threadingLine = mainLog.find((l) => l.includes('renderer threading mode:'));
  check(
    threadingLine !== undefined,
    'the main process logged the selected threading mode',
    threadingLine ?? '',
  );
  check(
    (threadingLine ?? '').includes('shared (crossOriginIsolated)'),
    'the logged mode is the isolated one (Spine C6)',
    threadingLine ?? '',
  );
} catch (cause) {
  console.error(`verify-electron-shell: ${cause}`);
  failed = true;
}

console.log('--- main process ---');
for (const l of mainLog) console.log(`  ${l}`);

console.log(
  failed
    ? '\nverify-electron-shell: FAILED'
    : '\nverify-electron-shell: the Electron shell launches, serves psy:// and is cross-origin isolated.',
);
process.exit(failed ? 1 : 0);
