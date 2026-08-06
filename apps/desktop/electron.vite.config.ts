/**
 * electron-vite configuration.
 *
 * Spec: [`03-Architecture-Overview.md` §3.4] ("**Vite 7 + electron-vite** — renderer +
 * main + preload, one config, HMR for the renderer and fast main-process restarts") and
 * §13.1 (the dev loop).
 *
 * # The one thing that must not be broken
 *
 * `03` §13.1: "**The wasm artifact is loaded at runtime**, not bundled, so a Rust
 * rebuild never invalidates the Vite module graph." That is what keeps the `cargo
 * watch` → `build:wasm:fast` loop at 5–15 s instead of a full renderer rebuild. The
 * `assetsInclude` and the worker format below exist to preserve it.
 *
 * # First-party workspace packages are bundled into main and preload
 *
 * **Architect's ruling, 2026-08-06** (`09` §4 Phase 0 exit criterion 3; `13` §6.1):
 *
 * > Our own workspace packages are **first-party source, not third-party
 * > dependencies.** Treating `@psyclone/*` as external in the main build is the actual
 * > mistake — electron-vite bundles app code by default, and these *are* app code that
 * > happens to live behind a package boundary for dependency-rule enforcement
 * > (`03` §2.2), not for distribution. The alternative fixes are worse: a `node` export
 * > condition pointing at `dist/` makes every workspace package require a build step
 * > before `pnpm dev` works, which adds a build-ordering footgun and slows the dev loop
 * > — exactly what makes a monorepo miserable; and `rewriteRelativeImportExtensions` is
 * > a TS-version-specific flag with sharp edges. Bundling keeps the `.ts` as the single
 * > source of truth, keeps HMR working, and changes no package's public contract for
 * > any consumer.
 *
 * Before the ruling, `externalizeDepsPlugin()` externalised **everything** in
 * `dependencies`, `@psyclone/*` included. `@psyclone/core-bindings` publishes
 * `exports["."] → ./src/index.ts`, so plain Node was handed TypeScript at runtime and
 * the main process died before creating a window: `ERR_MODULE_NOT_FOUND` from the
 * `out/` tree, `ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING` from the asar.
 *
 * **The boundary is exactly `@psyclone/`.** Everything else stays external, and the
 * two that matter are not negotiable:
 *
 * - **Node built-ins and `electron`** — externalised by electron-vite's own base config
 *   for the main and preload environments, independently of this plugin, so they are
 *   unaffected by the `exclude` below.
 * - **Native `.node` addons** — a bundled addon does not load. Nothing here bundles
 *   one: `src/main/native/nativeHostEntry.ts` reaches its artifact through
 *   `createRequire(dir)(path)` with a path computed at runtime, which no bundler can
 *   follow, and the addon lives in a `utilityProcess` child anyway (ADR-012).
 *
 * `tools/arch-check` asserts all three properties against the built bundle rather than
 * trusting this comment.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import react from '@vitejs/plugin-react';
import { defineConfig, externalizeDepsPlugin } from 'electron-vite';

const rendererRoot = resolve(import.meta.dirname, 'src/renderer');

/**
 * Every `@psyclone/*` entry in this app's `dependencies`, read from disk rather than
 * hard-coded so that adding a workspace dependency cannot silently re-introduce the
 * defect. `externalizeDepsPlugin` starts from `dependencies` and subtracts `exclude`.
 */
const firstPartyDeps: string[] = Object.keys(
  (
    JSON.parse(readFileSync(resolve(import.meta.dirname, 'package.json'), 'utf8')) as {
      dependencies?: Record<string, string>;
    }
  ).dependencies ?? {},
).filter((dep) => dep.startsWith('@psyclone/'));

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin({ exclude: firstPartyDeps })],
    build: {
      rollupOptions: {
        // TWO entries, not one. `nativeHostEntry` is launched by
        // `utilityProcess.fork()` (P0-13, `03` §4 C07) and is therefore a process
        // entry point in its own right — bundling it into `index.js` would make it
        // unreachable, and importing it from `index.ts` would load the addon into the
        // main process, which is exactly what ADR-012 forks a child to avoid.
        input: {
          index: resolve(import.meta.dirname, 'src/main/index.ts'),
          nativeHostEntry: resolve(import.meta.dirname, 'src/main/native/nativeHostEntry.ts'),
        },
        output: { format: 'es', entryFileNames: '[name].js' },
      },
    },
  },
  preload: {
    // Same rule. The Phase 0 preload imports only `electron`, but the exclusion is
    // applied here too so that the first `@psyclone/*` import added to it does not
    // reproduce the defect in a second place.
    plugins: [externalizeDepsPlugin({ exclude: firstPartyDeps })],
    build: {
      lib: { entry: resolve(import.meta.dirname, 'src/preload/index.ts') },
      // **CommonJS, and the `.cjs` extension is load-bearing.**
      //
      // `src/main/windows/createDocumentWindow.ts` sets `sandbox: true`, which `03` §4
      // C10 calls non-negotiable. A *sandboxed* preload script is evaluated by
      // Electron's own sandbox bundle and must be CommonJS — Electron only supports an
      // ESM preload with `sandbox: false`. The ESM output this used to emit failed with
      // `SyntaxError: Cannot use import statement outside a module` on load, so
      // `contextBridge.exposeInMainWorld` never ran and `window.psyclone` was undefined
      // in the shell. The renderer's own fallback ("no preload bridge — running outside
      // the Electron shell") hid it, and with it `09` §4 exit criterion 11's second
      // half: the app could not log which threading mode it selected, because the
      // channel that reports it lives in the preload. Found 2026-08-06, the first time
      // the shell was ever launched.
      //
      // `.cjs` rather than `.js` because `apps/desktop/package.json` is
      // `"type": "module"`, which would make a bare `.js` be parsed as ESM again.
      rollupOptions: { output: { format: 'cjs', entryFileNames: 'index.cjs' } },
    },
  },
  renderer: {
    root: rendererRoot,
    plugins: [react()],
    // The generated wasm-bindgen glue resolves its .wasm with
    // `new URL('psyclone_wasm_bg.wasm', import.meta.url)`. Treating it as an asset is
    // what makes that URL survive bundling.
    assetsInclude: ['**/*.wasm'],
    worker: {
      // The document worker is an ES module (03 §5.2); classic workers cannot use
      // `import`, and wasm-bindgen's `--target web` output is ESM.
      format: 'es',
    },
    build: {
      outDir: resolve(import.meta.dirname, 'out/renderer'),
      emptyOutDir: true,
      target: 'chrome152', // Electron 44 / Chromium M152 (Spine §5).
      rollupOptions: {
        input: { index: resolve(rendererRoot, 'index.html') },
      },
    },
  },
});
