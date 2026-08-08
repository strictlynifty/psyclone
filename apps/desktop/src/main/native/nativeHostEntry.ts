/**
 * The `utilityProcess` child that owns the `.node` addon — **P0-13**.
 *
 * Spec: [`03-Architecture-Overview.md` §4 C07], **ADR-012**, `09` §4 P0-13.
 *
 * # Why this runs in its own process
 *
 * ADR-012: the addon is "loaded in a **`utilityProcess`** rather than a renderer". Two
 * reasons, both load-bearing. (1) **Crash isolation** — libraw decoding a malformed RAW
 * takes down a child, not the window and every open document with it; ADR-012 puts the
 * hostile paths here deliberately. (2) **Address space** — `R4` §6 lists ">4 GB in one
 * address space" and memory-mapped files as things WASM cannot do, and a renderer's V8
 * heap is capped at 4 GB regardless.
 *
 * # This file is an entry point, not a module
 *
 * It is bundled separately (`electron.vite.config.ts`, `main.rollupOptions.input`) and
 * launched by `NativeAddonHost` via `utilityProcess.fork()`. Nothing imports it.
 *
 * # Phase 0 reality
 *
 * The `.node` is produced by `pnpm build:napi` and is **absent from a fresh clone**.
 * That is the normal case in Phase 0, not an error: this reports `not-built` and the
 * host degrades. `03` §6.2's `CoreCapabilities.nativeAddon` is exactly that boolean.
 */

import { createRequire } from 'node:module';
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import type {
  NativeCaps,
  NativeReadyMessage,
  NativeRequest,
  NativeResponse,
  NativeStatus,
} from './types.js';

/** The addon's Rust surface, as this file uses it. Mirrors `crates/psyclone-napi`. */
interface PsycloneAddon {
  caps(): NativeCaps;
  versionBanner(): string;
  coreVersion(): string;
  versionBannerByteLen(): number;
  /** ADR-012's fill-my-buffer entry point. Returns bytes written. */
  fillVersionBanner(dest: Uint8Array): number;
  /** P5-11 display ICC. */
  displayProfileStatus(): string;
  displayProfileIccByteLen(): number;
  fillDisplayProfileIcc(dest: Uint8Array): number;
}

const HERE = dirname(fileURLToPath(import.meta.url));

/**
 * Where `pnpm build:napi` writes the artifact (`03` §3.3:
 * `napi build … -o apps/desktop/native`).
 *
 * Two candidates because the layout differs between a dev build (`out/main/` beside the
 * repo's `apps/desktop/native/`) and a packaged one (`app.asar.unpacked/native/`, per
 * `electron-builder.yml`'s `asarUnpack` — a `.node` cannot be `dlopen`ed from inside an
 * asar archive).
 */
const CANDIDATE_DIRS = [
  resolve(HERE, '../../native'),
  resolve(HERE, '../../../native'),
  resolve(HERE, '../native'),
];

const post = (msg: NativeResponse | NativeReadyMessage): void => {
  process.parentPort.postMessage(msg);
};

/**
 * Find the `.node`.
 *
 * `pnpm build:napi` runs with `--no-js`, so the directory contains
 * `index.<platform>-<arch>-<abi>.node` and a `.d.ts` — no generated JS loader. That is
 * deliberate: napi-rs's loader is CommonJS, `apps/desktop` is `"type": "module"`, and
 * Node therefore parses it as ESM and dies on its own `require` (observed 2026-08-06).
 * Loading the binary directly is also what a `utilityProcess` wants — the loader's
 * value is picking between npm optional-dependency packages, and we ship exactly one
 * binary per installer.
 *
 * The exact triple is tried first, then any `.node` in the directory: a packaged build
 * carries only the binary for the platform it was built for, so a scan cannot pick the
 * wrong one, and hard-coding every abi suffix (musl, msvc, the Apple variants) is a
 * table that goes stale.
 */
function addonCandidates(dir: string): string[] {
  const abi = process.platform === 'win32' ? 'msvc' : process.platform === 'darwin' ? '' : 'gnu';
  const triple = [process.platform, process.arch, abi].filter((p) => p !== '').join('-');
  const exact = [
    join(dir, `index.${triple}.node`),
    join(dir, `psyclone-napi.${process.platform}-${process.arch}.node`),
    join(dir, 'index.node'),
  ];
  let scanned: string[] = [];
  try {
    // Prefer same-platform binaries if the exact triple is missing. A leftover
    // cross-built `.node` (e.g. linux artifact on a Windows checkout) must not
    // win the scan — that was the load-failed path observed 2026-08-07.
    const all = readdirSync(dir).filter((f) => f.endsWith('.node'));
    const platformPrefixed = all.filter((f) => f.includes(`.${process.platform}-`));
    const rest = all.filter((f) => !f.includes(`.${process.platform}-`));
    scanned = [...platformPrefixed, ...rest].map((f) => join(dir, f));
  } catch {
    /* the directory may not exist — that is the `not-built` path */
  }
  return [...exact, ...scanned];
}

function locateAddon(): string | null {
  for (const dir of CANDIDATE_DIRS) {
    for (const candidate of addonCandidates(dir)) {
      if (existsSync(candidate)) return candidate;
    }
  }
  return null;
}

let addon: PsycloneAddon | null = null;
let status: NativeStatus;

const located = locateAddon();
if (located === null) {
  status = {
    kind: 'unavailable',
    reason: 'not-built',
    detail:
      `no .node artifact under ${CANDIDATE_DIRS.join(', ')}. Run \`pnpm build:napi\`. ` +
      `09 §4's risk table: "The addon is empty in Phase 0 by design", so a fresh ` +
      `clone legitimately has none and the app must run without it.`,
  };
} else {
  try {
    // `createRequire` because a `.node` is a CommonJS artifact and this bundle is ESM.
    // ADR-012 chose Node-API precisely so this load does not need rebuilding per
    // Electron major — the ABI is stable across them.
    //
    // The base is the ADDON's directory rather than this module's, so a relative
    // specifier inside anything we load resolves against the artifact, not the bundle.
    addon = createRequire(`${dirname(located)}/`)(located) as PsycloneAddon;
    status = { kind: 'ready', caps: addon.caps() };
  } catch (cause) {
    addon = null;
    status = {
      kind: 'unavailable',
      reason: 'load-failed',
      detail: `${located} failed to load: ${String(cause)}`,
    };
  }
}

post({ type: 'ready', status });

process.parentPort.on('message', (event: { data: NativeRequest }) => {
  const req = event.data;
  if (typeof req?.id !== 'number') return;

  if (addon === null) {
    post({ id: req.id, ok: false, error: 'the native addon is not loaded' });
    return;
  }

  try {
    switch (req.call.kind) {
      case 'caps':
        post({ id: req.id, ok: true, value: addon.caps() });
        return;
      case 'versionBanner':
        post({ id: req.id, ok: true, value: addon.versionBanner() });
        return;
      case 'versionBannerByteLen':
        post({ id: req.id, ok: true, value: addon.versionBannerByteLen() });
        return;
      case 'fillVersionBanner': {
        // **The fill-my-buffer discipline, at the boundary where it matters.**
        //
        // ADR-012 / R4 §6: externally-backed ArrayBuffers are forbidden since Electron
        // 21, so the addon must never return a buffer it owns. The destination is
        // allocated *here*, in the process that will hand it to the addon, and the
        // addon writes into it. The buffer never crosses the addon boundary in the
        // wrong direction and V8 never adopts foreign memory.
        const dest = new Uint8Array(req.call.capacity);
        const written = addon.fillVersionBanner(dest);
        post({
          id: req.id,
          ok: true,
          bytesWritten: written,
          bytes: dest.subarray(0, written),
        });
        return;
      }
      case 'displayProfileStatus':
        post({ id: req.id, ok: true, value: addon.displayProfileStatus() });
        return;
      case 'displayProfileIccByteLen':
        post({ id: req.id, ok: true, value: addon.displayProfileIccByteLen() });
        return;
      case 'fillDisplayProfileIcc': {
        const dest = new Uint8Array(req.call.capacity);
        const written = addon.fillDisplayProfileIcc(dest);
        post({
          id: req.id,
          ok: true,
          bytesWritten: written,
          bytes: dest.subarray(0, written),
        });
        return;
      }
    }
  } catch (cause) {
    // ADR-021 rule 3: no exception crosses a boundary as control flow. A panic inside
    // the addon has already been converted to a `napi::Error` by `guarded` (ADR-021
    // rule 1, real on native per ADR-028); this catches the rest.
    post({ id: req.id, ok: false, error: String(cause) });
  }
});
