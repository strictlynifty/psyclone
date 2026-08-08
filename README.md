# Psyclone

A professional, non-destructive raster image editor with high-fidelity PSD interop.
A portable Rust core, a TypeScript/React UI, an Electron shell on Windows (primary),
macOS and Linux, with iPadOS as the committed second platform.

**The documentation is the specification. Start at [`docs/README.md`](docs/README.md).**

Two files are mandatory before writing any code:

| File                               | What it is                                                                                                                               |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| [`docs/_SPINE.md`](docs/_SPINE.md) | **Normative.** Every other document must conform to it. If a doc contradicts the Spine, the Spine wins and the doc is a bug.             |
| [`CLAUDE.md`](CLAUDE.md)           | The coding-agent contract: what to read in what order, the non-negotiables, decide-vs-escalate, and the traps specific to this codebase. |

---

## Status

**Phases 0–6 code surface largely landed** (CAF OUT; residual polish ongoing).  
**Phase 3 is not product-complete** until human gates in [`docs/human-required.md`](docs/human-required.md) (style goldens, 3-OS glyphs, packaged kill recovery).

Live web build: **https://ps.strictlynifty.xyz** · Agent handoff: [`docs/AGENT-MEMORY.md`](docs/AGENT-MEMORY.md).

Roadmap: [`docs/09-Implementation-Roadmap.md`](docs/09-Implementation-Roadmap.md) §4.

**Phase 0 is complete as of 2026-08-06.** All **31** items (P0-01…P0-31) have an
implementation that something in the tree runs, and **12 of the 14 exit criteria pass**
against a real command. The other two are marked **UNVERIFIABLE**, not passed: they need
a Windows runner (NSIS, the remaining napi targets) and a macOS runner (DMG, the
XCFramework). WebGPU has never executed here either — `navigator.gpu` is undefined in
this container — so `05` §9's primary backend and **OQ-08-03/OQ-08-13** stay open.

What exists: the monorepo, the Rust↔WASM↔TypeScript boundary as a working vertical
slice, the tile-store skeleton, the golden-image harness, **the compositing oracle**
(`crates/psyclone-testkit/src/blend/` — the scalar reference implementation of `05` §2,
455 test-vector expectations, 419 comparisons green), the instrumentation cluster and
**the perf HUD that reads it** (P0-31), the benchmark gate and the ADR-013 sweep rig, the
headless core target, CI, the lint/boundary enforcement, and an **Electron shell that
launches** — a `BaseWindow` with a native menu bar, the privileged `psy://` scheme with
COOP/COEP, `crossOriginIsolated === true` in the packaged app, and the Rust version
string rendered by React having crossed renderer → worker → wasm and back. See
`mockup/dev-launch.png` and `mockup/packaged-launch.png`.

What does not: any product feature. No compositor, no blend modes on the GPU, no tools,
no PSD. That is deliberate — `09` §4 Phase 0's scope-out list, and `08` §B's opening rule
that _"a performance regression you cannot see is a performance regression you will
ship."_

**Phase 1 starts at P1-01.** Its critical path is Rust, and every Phase 0 dependency it
names is real and tested. The full evidence, command by command, is
[`09` §4's **Phase 0 status** block](docs/09-Implementation-Roadmap.md); the per-ID status
is [`docs/13-Coding-Model-Handoff.md`](docs/13-Coding-Model-Handoff.md) §1.3.

See [`CHANGELOG.md`](CHANGELOG.md) for what landed and what was escalated.

## Quick start

```bash
pnpm install
pnpm build:wasm      # the .wasm is loaded at runtime, not bundled (03 §13.1)
pnpm typecheck
pnpm test            # cargo nextest + vitest
pnpm dev             # wasm watch + vite + electron
```

On a headless machine, `pnpm dev` and the shell verification both need a display:
`xvfb-run -a pnpm dev` and `xvfb-run -a pnpm test:shell` (add `-- --packaged` to drive
the artefact `pnpm package` produced).

Requires Node 24 (`.nvmrc`), pnpm 10, and the Rust toolchain in `rust-toolchain.toml`.
`pnpm build:wasm` additionally needs `wasm-opt` from
[binaryen](https://github.com/WebAssembly/binaryen) on `PATH` — pinned, rather than
auto-downloaded, because it sits behind `03` §13.2's blocking size budget.

The full script list is fixed by [`docs/03-Architecture-Overview.md`](docs/03-Architecture-Overview.md) §3.3
and summarised in [`CLAUDE.md`](CLAUDE.md) §5. Use those names; do not invent variants.

## Layout

The authoritative tree is `03` §3.2. In brief:

```
apps/desktop     Electron shell: main · preload · renderer
packages/        @psyclone/* — ui, ui-state, core-bindings, gpu, shared-types, tokens, …
crates/          psyclone-* — protocol, core, psd, wasm, napi, uniffi, testkit, bench
tools/           arch-check, gen-golden, perf-report, release, shader-gen, psd-corpus
tests/           golden, e2e, fidelity, fixtures
bench/           baseline, rolling history, the noisy allowlist
docs/            00..14 + README.md + _SPINE.md   ·   research/  R1..R7
```

## Licence

Not licensed for redistribution. Functional equivalence only: no Adobe assets, code,
trademarks or icon copies, and "Psyclone" is never described as "Photoshop" in shipped
strings (Spine §0).
