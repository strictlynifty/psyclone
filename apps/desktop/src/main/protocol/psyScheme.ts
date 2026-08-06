/**
 * The privileged `psy://` scheme — `09` §4 **P0-09**.
 *
 * Spec: [`03-Architecture-Overview.md` §5.4], **Spine C6**, `R4` §3.
 *
 * # Why a custom scheme rather than `file://`
 *
 * `09` §4's Phase 0 risk table is blunt about it:
 *
 * > "COOP/COEP is set up 'later' and threads silently never work. Early-warning sign:
 * > `crossOriginIsolated === false` in any packaged build. **`file://` cannot set
 * > headers; the custom protocol is not deferrable.**"
 *
 * `crossOriginIsolated` gates `SharedArrayBuffer`, which gates WASM threads, which
 * gates the entire worker-pool design in `03` §5.2. Spine C6 says feature-detect and
 * degrade — but degrading because we never registered a scheme is not a degradation,
 * it is a bug.
 *
 * Exit criterion 11 is the test: `crossOriginIsolated === true` in the packaged app
 * under `psy://`, with the selected threading mode logged.
 */

import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { Readable } from 'node:stream';

import { protocol, net } from 'electron';

/** The scheme the renderer is served from. */
export const PSY_SCHEME = 'psy';

/**
 * Register the scheme as privileged. **Must be called before `app.whenReady()`** —
 * Electron reads this table during protocol setup and a later call is ignored silently.
 */
export function registerPsySchemePrivileges(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: PSY_SCHEME,
      privileges: {
        standard: true,
        secure: true,
        // Required for `fetch()` of the .wasm artifact from the renderer and worker
        // (03 §13.1: the artifact is loaded at runtime, not bundled).
        supportFetchAPI: true,
        corsEnabled: true,
        stream: true,
      },
    },
  ]);
}

const MIME: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};

/**
 * Serve the renderer bundle over `psy://`, with COOP/COEP on every response.
 *
 * Both headers are required together — `crossOriginIsolated` is only true when the
 * document has `Cross-Origin-Opener-Policy: same-origin` **and**
 * `Cross-Origin-Embedder-Policy: require-corp`. Setting one is a common way to spend a
 * day wondering why `SharedArrayBuffer` is still undefined.
 */
export function registerPsySchemeHandler(rendererRoot: string): void {
  const root = resolve(rendererRoot);

  // `protocol.handle` takes the scheme **without** a colon — `'psy'`, not `'psy:'`.
  // Electron accepts the colon form silently and registers a handler for a scheme name
  // that can never match, so every `psy://` navigation falls through to the OS external
  // -protocol handler (`xdg-open: no method available for opening 'psy://app/index.html'`)
  // and `loadURL` rejects with `ERR_FAILED (-2)`. Found 2026-08-06, the first time this
  // file was ever executed — `protocol.isProtocolHandled('psy')` reads `false` with the
  // colon and `true` without it.
  protocol.handle(PSY_SCHEME, async (request) => {
    const url = new URL(request.url);
    // `psy://app/index.html` — the host is a namespace, the path is the file.
    const rawPath = decodeURIComponent(url.pathname);
    const relative = rawPath === '/' || rawPath === '' ? '/index.html' : rawPath;

    // Path containment. Without this, `psy://app/../../etc/passwd` reads the disk;
    // `normalize` alone is not enough because it happily produces a path outside root.
    const candidate = resolve(join(root, normalize(relative)));
    if (candidate !== root && !candidate.startsWith(root + sep)) {
      return new Response('forbidden', { status: 403 });
    }

    try {
      const info = await stat(candidate);
      if (!info.isFile()) return new Response('not found', { status: 404 });
    } catch {
      return new Response('not found', { status: 404 });
    }

    const body = Readable.toWeb(createReadStream(candidate)) as ReadableStream<Uint8Array>;
    return new Response(body, {
      status: 200,
      headers: {
        'Content-Type': MIME[extname(candidate).toLowerCase()] ?? 'application/octet-stream',
        // Spine C6 / 03 §5.4. Both, always, on every response.
        'Cross-Origin-Opener-Policy': 'same-origin',
        'Cross-Origin-Embedder-Policy': 'require-corp',
        'Cross-Origin-Resource-Policy': 'same-origin',
        // The renderer is our own bundle over a scheme we control; no remote content.
        'Content-Security-Policy':
          "default-src 'self' psy:; script-src 'self' psy: 'wasm-unsafe-eval'; " +
          "style-src 'self' psy: 'unsafe-inline'; img-src 'self' psy: data: blob:; " +
          "connect-src 'self' psy:; worker-src 'self' psy: blob:; object-src 'none'",
      },
    });
  });
}

/** Keep `net` referenced so the import is not pruned; Electron's protocol module
 * expects it to be initialised in the same tick in some versions. */
export const _netIsLoaded = typeof net === 'object';
