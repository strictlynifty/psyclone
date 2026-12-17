# Psyclone

A layered raster image editor that opens and saves PSD files, with a Rust core
compiled to WebAssembly and a TypeScript/React interface. It runs in the browser.

**Try it:** https://ps.strictlynifty.xyz

> **Early preview / experiment.** Psyclone was built with a very early version of
> Grok Build, before the current wave of Photoshop clones existed. It was a fun
> experiment in how far an AI coding agent could push a real PSD editor. I've since
> moved on to other Photoshop replacements for my own work, so I'm releasing this for
> free as-is. Expect rough edges, missing features and the odd bug.

## What works today

- Open PSD files and see their layers (visibility, opacity, blend modes, groups)
- Brush and eraser painting with undo / redo
- Add, duplicate, merge and reorder layers; move, crop, fill, blur and sharpen
- Zoom and pan
- Save back to PSD, and export layers as PNG
- Most commands live in the command palette: press **Ctrl+Shift+P**

## Current limitations

- **Early preview.** Not every PSD feature round-trips. Complex files (smart objects,
  adjustment layers, some layer styles and text) may look different or be flattened.
- **Rendering:** the WebGPU path is untested. In practice the app falls back to a
  WebGL2 presenter with CPU compositing, which is slower on very large documents.
- **Web only so far.** The Electron desktop shell and the iPad target exist in the
  tree but haven't been tested for this release.
- There's no visible menu bar in the web build yet; use the toolbar buttons and the
  command palette. Some keyboard shortcuts (for example Ctrl+Shift+S) don't fire yet.
- Layer thumbnails in the Layers panel are placeholders for now.
- The TypeScript typecheck and the strict Clippy lint currently report errors, so the
  full CI lint gate is red even though the unit and integration tests pass.

## Building from source

You need:

- Node.js 24 and pnpm 10 (`corepack enable` or `npm i -g pnpm@10`)
- Rust 1.95 with the `wasm32-unknown-unknown` target (pinned in `rust-toolchain.toml`)
- [wasm-pack](https://rustwasm.github.io/wasm-pack/) and `wasm-opt` from
  [binaryen](https://github.com/WebAssembly/binaryen) on your `PATH`

```bash
pnpm install
pnpm build:wasm                      # builds the Rust core to WebAssembly
cp packages/core-bindings/wasm/psyclone_wasm* apps/web/public/wasm/
pnpm --filter @psyclone/web build    # builds the web app
pnpm --filter @psyclone/web start    # serves it on http://127.0.0.1:3001
```

For development, `pnpm --filter @psyclone/web dev` runs the Vite dev server.

Tests:

```bash
cargo test --workspace     # Rust core and PSD codec
pnpm test:unit             # TypeScript (Vitest)
pnpm test:fidelity         # PSD round-trip checks
```

The server sends COOP/COEP headers so the page is cross-origin isolated; if you host
it yourself, keep those headers.

## Layout

```
apps/web         the browser app (Vite) and its small Node server
apps/desktop     Electron shell (untested for this release)
packages/        @psyclone/* TypeScript packages: ui, ui-state, core-bindings, gpu, ...
crates/          psyclone-* Rust crates: core, psd, wasm, protocol, napi, uniffi, testkit, bench
tools/           build, corpus and release helpers
tests/           golden, e2e and fidelity tests
docs/            design documents
```

## Issues and feedback

Found a bug or have an idea? Open an issue:
https://github.com/strictlynifty/psyclone/issues

Pull requests are welcome, but this is a side project, so replies may be slow.

## Support

Psyclone is free. If it's useful or fun for you and you'd like to say thanks, you can
leave a tip at https://strictlynifty.gumroad.com/l/psyclone. Totally optional.

## Licence

MIT. See [LICENSE](LICENSE).

Psyclone is an independent project. It isn't affiliated with or endorsed by Adobe, and
it contains no Adobe code or assets. "Photoshop" is a trademark of Adobe.
