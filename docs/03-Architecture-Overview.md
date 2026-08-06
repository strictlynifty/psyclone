# 03 — Architecture Overview

> **Status:** Draft 1. Conforms to [`_SPINE.md`](_SPINE.md) (NORMATIVE), including §2a amendments A1–A7.
> **Owns:** components, data flow, process & thread model, the UI/core boundary, history architecture, job scheduling, build & release, observability.
> **Must not duplicate:** data structures ([`04-Document-Model.md`](04-Document-Model.md)), blend math (`05`), tool behaviour (`06`), wire formats (`07`), ADR reasoning (`08`), phase plan (`09`).
> **Primary sources:** [R4 — Electron & GPU constraints](../research/R4-electron-gpu-constraints.md), [R6 — cross-platform strategy](../research/R6-cross-platform-strategy.md), [R1 — Photopea/GIMP/Krita](../research/R1-photopea-gimp-krita.md).
> **Marking convention:** `[INFERRED]` = derived from research, not stated by it. `[UNVERIFIED]` = could not confirm against a fetched source.
> **Last updated:** 2026-08-06

This is the map. A new engineer or coding agent reads this document first, then `04-Document-Model.md` for the types, then the doc that owns their subsystem. Where this document names a type that `04` defines, it references it — it does not redefine it.

---

## 1. System context

```mermaid
graph TB
    U["Artist<br/>retoucher · designer · illustrator"]
    subgraph Sys["Psyclone"]
        SH["Platform shell<br/>Electron / Capacitor"]
        UI["UI — TypeScript + React"]
        CORE["psyclone-core — Rust<br/>document · tiles · compositor · history"]
        GPU["GPU backend<br/>WebGPU / WebGL2"]
    end
    OS["Operating system<br/>windowing · menus · clipboard<br/>colour profiles · stylus stack"]
    FS["Local filesystem<br/>.psy · .psd · .png · scratch"]
    UP["Update feed<br/>signed release manifest — the only network call"]

    U -->|"pointer · pen · keyboard"| SH
    SH --> UI
    UI <-->|"coarse, batched, serializable"| CORE
    CORE --> GPU
    SH <--> OS
    SH <--> FS
    GPU --> OS
    SH -.->|"opt-in, versioned, no document data"| UP

    style Sys fill:#0f172a,color:#fff
    style CORE fill:#1f2937,color:#fff
    style GPU fill:#374151,color:#fff
    style UP stroke-dasharray: 4 4
```

There are **no external services**. No account, no cloud document store, no telemetry-by-default, no font service, no asset CDN. The only outbound connection Psyclone ever makes is an update check, it is opt-out at install time, and it carries a version string and a platform triple — nothing else (§14). Offline-first is not a feature here; it is the absence of a feature, and it is what makes the privacy posture cheap to keep honest.

**The architectural thesis, in one paragraph.** Every professional cross-platform creative tool that shipped — Figma, Photoshop Web, Photoshop iPad, Affinity — converged on the same shape: *one portable compiled core, thin platform-specific shells* ([R6 §6](../research/R6-cross-platform-strategy.md)). Psyclone copies that shape exactly. The pixels, the document tree, the compositor, the history log and the file codecs live in a Rust workspace that compiles to WASM, to a native Node addon, and to an iOS XCFramework from one source. Above it sits a TypeScript/React UI that owns panels, menus and input, and **owns zero pixels**. Between them is a boundary that is deliberately *coarse* — batched op-graphs over tile sets, never per-pixel or per-object chatter — because on the iPad shell that boundary is nearly a network hop and on every platform it is a real cost ([Spine Rule 3](_SPINE.md)). The shells are thin enough that adding iPadOS is "build a shell", not "rewrite the app". That optionality is the entire justification for paying the Rust tax up front.

---

## 2. Layer cake

Seven layers. Dependencies point **inward and downward only**.

| # | Layer | Responsibility | Language | Runs where | May depend on |
|---|---|---|---|---|---|
| 7 | **Platform Shell** | Process lifecycle, native windows/menus/dialogs, file associations, auto-update, crash reporting, the native addon host | TypeScript (Node), Swift (later) | Electron **main** + **preload**; Capacitor host app | 1 (`shared-types`), 6 (`platform` interface only) |
| 6 | **Platform Services** | The `PlatformServices` interface and its per-shell implementations: dialogs, clipboard, menus, scratch root, display info | TypeScript | Preload-bridged into the renderer; Node in main | 1 |
| 5 | **UI (React)** | Panels, menus, options bar, dialogs, viewport host, overlay renderer, tool UI, input capture | TypeScript + React 19 | Renderer main thread | 4, 3, 2, 1, 6 |
| 4 | **UI State** | Session/view state, the document read-model, keymap, preferences, command registry | TypeScript (Zustand) | Renderer main thread | 3, 2, 1 |
| 3 | **Core Bindings** | `CoreHandle` implementation, worker lifecycle, command codec, tile-view leases, protocol handshake | TypeScript | Renderer main thread + document worker | 2, 1 |
| 2 | **Core** | Document model, tile store, compositor, filters, history, selection, scheduler, codecs | **Rust** | Document worker (WASM) · utility process (napi) · iOS framework | 1 (protocol crate) |
| 1 | **GPU Backend** | `GpuBackend` interface, WebGPU and WebGL2 implementations, shader library, atlas allocator, present pipeline | TypeScript + WGSL/GLSL | Document worker | — (leaf) |

> **Objection:** Spine Rule 4(b) assigns "the GPU backend abstraction and shader dispatch" to TypeScript while Rule 1 puts the compositor in Rust. Taken literally, that puts a boundary crossing on every draw call, which violates Rule 3. This document writes to the Spine and resolves the tension with an intermediate representation: the Rust compositor **emits a serialized render graph once per frame** — a flat, typed command list over 512×512 atlas pages — and the TypeScript `GpuBackend` executes it. One crossing per frame, not one per draw. If profiling in Phase 2 shows the IR encode/decode is itself the bottleneck, the correct fix is to move dispatch into Rust via `wgpu`, which ADR-004 explicitly defers rather than forbids. Registered as **OQ-03-02**.

### 2.1 The dependency rule

> **A layer may depend on layers below it and on layer 1. It may never depend on a layer above it, and there are no cycles anywhere in the graph.**

Concretely:
- React components may not import from `apps/desktop`. The UI cannot know it is inside Electron.
- `packages/core-bindings` may not import React. It is usable from a CLI and from a test harness.
- `crates/psyclone-core` may not depend on `wasm-bindgen`, `napi`, or `uniffi`. Those live in the three thin adapter crates. The core does not know what it is embedded in.
- The GPU backend may not import the document model. It consumes the render IR and nothing else.

### 2.2 What enforces it

| Rule | Tool | Where it runs |
|---|---|---|
| Layer-to-layer import allowlist | **ESLint 9 flat config + `eslint-plugin-boundaries`** — every package declares an `elementType`, `rules.allow` encodes the table above | `pnpm lint:boundaries`, pre-commit, CI |
| No cyclic imports (module *and* package level) | **`dependency-cruiser`** with `no-circular` at error severity, plus `no-orphans` at warn | `pnpm lint:deps`, CI |
| No undeclared cross-package imports | **pnpm workspaces** with `workspace:*` protocol — an import from a package not in `dependencies` simply fails to resolve; no `node_modules` hoisting rescue | build time |
| Compile-time layer isolation | **TypeScript project references** (`composite: true`, one `tsconfig.json` per package) | `pnpm typecheck` |
| No Rust crate cycles | **Cargo** — cyclic crate dependencies are impossible by construction |  build time |
| Core stays embedder-agnostic | **`tools/arch-check`** — a CI script asserting `cargo tree -p psyclone-core` contains none of `wasm-bindgen`, `napi`, `uniffi`, `web-sys`, `js-sys` | CI |
| No React in the hot path | **`eslint-plugin-boundaries`** forbids `react` imports inside `packages/gpu`, `packages/core-bindings`, and `packages/ui/src/viewport/overlay/**` | CI |

All seven run in CI on every PR. A boundary violation is a build failure, not a review comment.

---

## 3. Repository layout

### 3.1 Monorepo tooling: pnpm workspaces + Turborepo + one Cargo workspace

**Chosen: pnpm workspaces for package resolution, Turborepo for the task graph, a single Cargo workspace for Rust.**

- **pnpm over npm/yarn** — strict, non-hoisted `node_modules` is what makes the dependency rule (§2.2) enforceable at resolution time rather than by lint alone. It is also the fastest installer for a repo that will carry Electron plus six platform-specific `.node` optional dependencies.
- **Turborepo over Nx** — we need exactly two things from a task runner: a correct task dependency graph (build wasm → build bindings → build ui → package desktop) and content-hash caching so an untouched Rust crate does not trigger a wasm rebuild. Turborepo does both with a ~40-line `turbo.json` and no code generators, no plugin runtime, and no project-graph daemon. Nx's generators and module boundaries are genuinely better *for large teams onboarding many apps*; for a solo developer plus coding agents, its configuration surface is a liability and its boundary enforcement duplicates what `eslint-plugin-boundaries` already does.
- **Not Bazel.** Correct, and a full-time job.
- **One Cargo workspace**, not one per crate: shared `Cargo.lock`, one `target/` directory (incremental compilation reuse is the single biggest lever on Rust rebuild time), and `[workspace.dependencies]` so version drift between the core and its adapters is impossible.

### 3.2 The tree

```
psyclone/
├── package.json                     # root scripts; "packageManager": "pnpm@10.x"
├── pnpm-workspace.yaml              # packages: apps/*, packages/*, tools/*
├── turbo.json                       # task graph + cache keys (includes crates/** in inputs)
├── Cargo.toml                       # [workspace] members — see §3.4
├── rust-toolchain.toml              # pinned stable channel + wasm32 target + components
├── eslint.config.js                 # flat config; boundaries rules live here
├── .dependency-cruiser.cjs
├── CLAUDE.md                        # agent onboarding contract (Spine §10)
│
├── apps/
│   ├── desktop/                          # THE Electron app
│   │   ├── src/main/{index,windows,menu}/    # lifecycle, BaseWindow + WebContentsView, menus
│   │   ├── src/main/protocol/            # privileged `psy://` scheme + COOP/COEP (R4 §3)
│   │   ├── src/main/services/            # ElectronPlatformServices impl, MemoryBroker
│   │   ├── src/main/native/              # utilityProcess bootstrap for the .node addon
│   │   ├── src/preload/                  # contextBridge — the ONLY main↔renderer API
│   │   ├── src/renderer/                 # ~200 lines: mounts @psyclone/ui, nothing else
│   │   ├── src/shell-renderer/           # chrome-only WebContentsView: tab strip, title bar
│   │   ├── electron.vite.config.ts · electron-builder.yml · package.json
│   ├── ipad/                             # Phase 5. Capacitor shell over the same UI
│   │   ├── ios/App/                      # Xcode project, WKWebView host, entitlements
│   │   └── src/plugins/                  # CapacitorPlatformServices impl
│   └── cli/                              # Phase 6. Headless: open → transform → export
│
├── packages/
│   ├── ui/                               # @psyclone/ui — React
│   │   ├── src/app/                      # AppShell, docking, layout persistence
│   │   ├── src/panels/                   # layers, properties, history, channels, navigator
│   │   ├── src/viewport/ViewportHost.tsx # <canvas>, DPR, OffscreenCanvas transfer
│   │   ├── src/viewport/overlay/         # imperative 2D: ants, handles, cursors (NO React)
│   │   ├── src/viewport/input/           # pointer/gesture state machines (Spine Rule 4c)
│   │   ├── src/tools/ · src/commands/ · src/widgets/
│   ├── ui-state/                         # @psyclone/ui-state — Zustand stores, selectors (§7)
│   ├── core-bindings/                    # @psyclone/core-bindings — §6
│   │   ├── src/{CoreHandle,CoreClient}.ts · src/worker/ · src/protocol/ · src/tiles/
│   ├── gpu/                              # @psyclone/gpu
│   │   ├── src/backend.ts                # the ~20-method interface (Spine §3)
│   │   ├── src/webgpu/ · src/webgl2/ · src/atlas/   # atlas = 512×512 pages (Spine A1)
│   │   └── shaders/                      # WGSL source of truth + generated GLSL ES 3.00
│   ├── shared-types/                     # GENERATED from psyclone-protocol. Never hand-edited
│   ├── platform/                         # PlatformServices interface + per-shell impls
│   ├── psd-ts/                           # ag-psd wrapper, Phases 1–3 (ADR-008)
│   └── tokens/                           # design tokens → CSS vars
│
├── crates/
│   ├── psyclone-protocol/                # envelopes; ts-rs exports → shared-types
│   ├── psyclone-core/                    # THE core. No embedder deps. See §4
│   │   └── src/{document,tiles,composite,filters,history,select,sched,color,psy}/
│   ├── psyclone-psd/                     # PSD/PSB in Rust (Phase 4; ADR-008 revisit)
│   ├── psyclone-wasm/                    # wasm-bindgen → wasm32-unknown-unknown
│   ├── psyclone-napi/                    # napi-rs → .node (ADR-012)
│   ├── psyclone-uniffi/                  # uniffi-rs → iOS XCFramework (ADR-011 hatch)
│   ├── psyclone-testkit/                 # fixtures, golden-image harness, corpus loader
│   └── psyclone-bench/                   # criterion benches
│
├── tools/{arch-check,shader-gen,psd-corpus,perf-report,release}/
├── tests/{golden,e2e,fidelity,fixtures}/
├── docs/                                 # 00..11 + _SPINE.md + adr/ + assets/
└── research/                             # R1..R6
```

### 3.3 Root `package.json` scripts

These names are stable; CI, the agent playbook (`11-Coding-Agent-Playbook.md`) and this document all reference them.

**`build:headless` / `test:headless` are not conveniences (ADR-033).** They build and test `psyclone-core` with **no UI, no windowing and no GPU** — the GPU is behind a Cargo feature that is default-off in the core and enabled by the wasm, napi and uniffi targets. A CI job runs both **on every merge from Phase 0 onward** (work item P0-29), because the property being protected — *the core depends on no host* — is destroyed by accretion and is expensive to recover once lost. The raster payoff is immediate: the fast tier of `10` §2's pyramid runs as plain `cargo test`, `cargo-fuzz`/`miri`/`proptest` (`10` §3) get a target they can drive directly, and CLI batch processing and server-side thumbnail rendering become packaging problems rather than porting problems ([R7 §4.1 item 10](../research/R7-collaborative-design-tools.md)).

```jsonc
{
  "scripts": {
    "dev":            "turbo run dev --parallel",          // wasm watch + vite + electron
    "dev:desktop":    "electron-vite dev --watch",
    "dev:wasm":       "cargo watch -w crates -s 'pnpm build:wasm:fast'",
    "build":          "turbo run build",
    "build:wasm":     "wasm-pack build crates/psyclone-wasm --target web --out-dir ../../packages/core-bindings/wasm --release",
    "build:wasm:fast":"wasm-pack build crates/psyclone-wasm --target web --out-dir ../../packages/core-bindings/wasm --dev --profile dev-fast",
    "build:napi":     "napi build --platform --release --no-js --manifest-path crates/psyclone-napi/Cargo.toml -o apps/desktop/native",
    "build:headless": "cargo build -p psyclone-core --no-default-features",  // ADR-033
    "build:xcframework": "tools/release/build-xcframework.sh",   // Phase 5
    "codegen:types":  "cargo run -p psyclone-protocol --bin export-ts && prettier -w packages/shared-types",
    "codegen:shaders":"node tools/shader-gen/index.mjs",
    "typecheck":      "tsc -b --pretty false",
    "lint":           "eslint . && pnpm lint:deps && pnpm lint:rust",
    "lint:boundaries":"eslint . --rule 'boundaries/element-types: error'",
    "lint:deps":      "depcruise --config .dependency-cruiser.cjs packages apps",
    "lint:rust":      "cargo clippy --workspace --all-targets -- -D warnings",
    "test":           "turbo run test",
    "test:unit":      "vitest run",
    "test:rust":      "cargo test --workspace",
    "test:headless":  "cargo test -p psyclone-core --no-default-features",   // ADR-033
    "test:golden":    "vitest run --project golden",
    "test:fidelity":  "node tests/fidelity/run.mjs",
    "test:e2e":       "playwright test",
    "bench":          "cargo bench -p psyclone-bench",
    "package":        "turbo run build && node tools/release/package.mjs",
    "release":        "node tools/release/index.mjs"
  }
}
```

> **Corrected 2026-08-06 (P0-13, P0-27) — two commands in this table did not run.** Both were written from the shape of the tool rather than from the tool, and both were found by executing them.
>
> 1. **`build:napi`** was `napi build --platform --release --cargo-cwd crates/psyclone-napi -o apps/desktop/native`. `@napi-rs/cli` 3.x rejects it outright — *"Unsupported Syntax Error: Unsupported option name (`--cargo-cwd`)"* — and ADR-012 pins 3.8.2, so `--manifest-path` is the spelling that exists. `--no-js` is a second, separate correction: the generated `index.js` loader is CommonJS, `apps/desktop/package.json` sets `"type": "module"`, so Node parses the loader as ESM and it dies on its own `require`. The addon is loaded directly by `apps/desktop/src/main/native/nativeHostEntry.ts`, which is what a `utilityProcess` wants anyway.
> 2. **`package`** was a bare `electron-builder` at the repo root. `electron-builder` is a devDependency of `apps/desktop`, and ADR-017's pnpm workspace is deliberately non-hoisted, so the root `.bin` does not carry it and the script failed on a clean clone. `tools/release/package.mjs` resolves it from `apps/desktop`, validates the config, and forces `--publish never` with `CSC_IDENTITY_AUTO_DISCOVERY=false` so an unattended run cannot pick up a developer's keychain identity.
>
> The definition is unchanged in both cases — `package` is still "build + electron-builder" — and no script was renamed. §13.2's `build:napi × 6` row is unaffected.

### 3.4 `Cargo.toml` workspace members

```toml
[workspace]
resolver = "3"
members = [
  "crates/psyclone-protocol", "crates/psyclone-core", "crates/psyclone-psd",
  "crates/psyclone-wasm", "crates/psyclone-napi", "crates/psyclone-uniffi",
  "crates/psyclone-testkit", "crates/psyclone-bench",
]

[workspace.dependencies]
serde = { version = "1", features = ["derive"] }
hashbrown = "0.15"
parking_lot = "0.12"
im = "15"                             # persistent maps for TileSnapshot (04 §5.3)
thiserror = "2"
tracing = "0.1"
ts-rs = "10"                          # protocol → TypeScript (§6.7)

[profile.dev-fast]                    # fast wasm iteration — §13.1
inherits = "dev"
opt-level = 1
incremental = true

[profile.release]
opt-level = 3
lto = "fat"
codegen-units = 1
panic = "unwind"                      # NOT "abort" — ADR-028. Under `abort`,
                                      # `catch_unwind` is a no-op on every target,
                                      # which deletes ADR-021 rule 1 outright.
```

**`panic = "unwind"` is deliberate and is not a size oversight (ADR-028).** An earlier version of this section specified `panic = "abort"`; that contradicted ADR-021 rule 1, because `abort` makes `std::panic::catch_unwind` a no-op everywhere — including in `psyclone-napi`, which ADR-012 puts the codecs and PSD I/O behind precisely because those are the paths that meet hostile input. The size lever `abort` offers is not binding here: the only size budget in the project is §13.2's wasm gate, and the release wasm artifact measures 157 KiB raw / 69 KiB gzipped against a 4 MB gzipped budget. Note separately that on `wasm32-unknown-unknown` the panic strategy is `abort` in practice regardless of this setting — see **ADR-027**, which records that gap and the Poison path (§6.6) that carries it.

Build tooling, named: **Vite 7 + electron-vite** (renderer + main + preload, one config, HMR for the renderer and fast main-process restarts), **wasm-pack** (`--target web`, ES module output loadable from a worker), **`@napi-rs/cli` 3.x** (per-platform npm packages as `optionalDependencies`, the cleanest native distribution model available and what SWC and Rolldown ship — [R4 §6](../research/R4-electron-gpu-constraints.md)), **electron-builder 26.x** for packaging ([R4 §8](../research/R4-electron-gpu-constraints.md)), **Vitest** for unit and golden tests, **Playwright** for Electron E2E.

---

## 4. Component inventory

`Owns` names the types a component is authoritative for. Where a type is defined in `04-Document-Model.md`, the component *uses* it — the doc-model reference is given instead.

| # | Component | Layer | Responsibility | Key types it owns | Depends on |
|---|---|---|---|---|---|
| C01 | `ShellMain` | Shell | App lifecycle, single-instance lock, privileged `psy://` protocol with COOP/COEP headers | `AppConfig` | C02–C09 |
| C02 | `WindowManager` | Shell | `BaseWindow` + one `WebContentsView` per document + one shell view (ADR-005) | `DocumentViewHandle`, `TabModel` | C01 |
| C03 | `MenuController` | Shell | One menu template; per-focus enable/check mutation, never rebuild ([R4 §2](../research/R4-electron-gpu-constraints.md)) | `MenuSpec`, `MenuState` | C24 |
| C04 | `ShellIntegration` | Shell | Open/save dialogs with explicit `defaultPath`; `.psy` owner + `.psd` **alternate** rank; cold-launch path buffering; electron-updater channel and staged rollout | `FileDialogRequest`, `OpenRequest`, `UpdateState` | C02 |
| C07 | `NativeAddonHost` | Shell | `utilityProcess` hosting `psyclone-napi`; fill-my-buffer API discipline (V8 cage) | `NativeCall`, `NativeCaps` | C01 |
| C08 | `MemoryBroker` | Shell | Divides one global tile-cache ceiling among live document processes (§5.1) | `MemoryGrant`, `PressureLevel` | C02 |
| C09 | `Diagnostics` | Shell | `crashReporter`, `child-process-gone`, GPU-death recovery signal, log sink, opt-in telemetry (§14) | `CrashRecord`, `LogRecord`, `PerfSample` | C04, C11 |
| C10 | `PreloadBridge` | Shell | The only main↔renderer surface; `contextBridge`, no Node in the renderer | `PsycloneBridge` | C04 |
| C11 | `PlatformServices` | Services | The portable OS-capability interface (§12.2) | `PlatformServices`, `DisplayInfo`, `ScratchRoot` | C10 |
| C12 | `AppShell` + `PanelHost` | UI | Region layout, docking, workspace persistence, tab strip; the uniform panel contract (`02` §3) | `LayoutTree`, `PanelDescriptor`, `PanelState` | C23, C24 |
| C14 | `LayersPanel` | UI | Tree render, drag-reorder, per-row thumbnail, blend/opacity editing | `LayerRowVM` | C22, C23, C25 |
| C15 | `PropertiesPanel` + `HistoryPanel` | UI | Adjustment/effect/shape parameter editors with live-preview transactions; history list, snapshots, History Brush source pin | `PropertyFormSchema`, `HistoryRowVM` | C25, C29, C36 |
| C17 | `OptionsBar` | UI | Declarative per-tool control schema (`02` §5.2) | `OptionSchema`, `OptionValue` | C20, C24 |
| C18 | `ViewportHost` | UI | The `<canvas>`, DPR/backing-store sizing, `transferControlToOffscreen`, resize + display-change handling | `ViewportGeometry`, `ZoomPan` | C23, C29 |
| C19 | `OverlayRenderer` | UI | Marching ants, handles, guides, grid, brush cursor — **imperative 2D, no React** | `OverlayScene`, `OverlayLayerId` | C18, C23 |
| C20 | `InputRouter` | UI | Pointer/pen/touch capture, `getCoalescedEvents()`, gesture state machines (Spine Rule 4c) | `InputSample`, `GesturePhase` | C18 |
| C21 | `ToolRuntime` | UI | Per-tool state machines; translates input into command batches | `ToolId`, `ToolSession` | C20, C29 |
| C22 | `ThumbnailService` | UI | Every panel thumbnail as a mip read blitted into a 2D canvas — never a second GPU context ([R4 §3](../research/R4-electron-gpu-constraints.md)) | `ThumbRequest`, `ThumbCacheKey` | C29 |
| C23 | `SessionStore` | UI State | Zoom, pan, active tool, panel layout, in-progress selection, modal state; plus persisted `Preferences` (cache budget, GPU override, colour settings) | `SessionState`, `Preferences` | C11 |
| C24 | `CommandRegistry` | UI State | Stable command ids, enablement predicates, keymap binding, palette index | `CommandId`, `CommandDescriptor`, `Keymap` | C23 |
| C25 | `DocumentMirror` | UI State | Read-model of the document tree, rebuilt only from the core change feed (§7.1) | `DocumentView`, `LayerView`, `Revision` | C29 |
| C27 | `CoreClient` | Bindings | Implements `CoreHandle`; batching, ordering, backpressure, error mapping; spawns and supervises the worker topology, restarting on poison | `CoreHandle`, `CommandBatch`, `BatchAck`, `WorkerTopology` | C30 |
| C29 | `CoreProxy` | Bindings | The document-worker-side dispatcher: decode → core call → change notification | `ChangeNotification`, `DirtyRegion` | C31 |
| C30 | `TileLeaseManager` | Bindings | Zero-copy pixel access with the WASM memory-epoch guard (§6.5) | `TileLease`, `TileView`, `MemoryEpoch` | C29 |
| C31 | `DocumentStore` | Core | Owns the `Document` tree, ids, invariants, revision counter | [`Document`, `LayerArena`, `LayerId`](04-Document-Model.md) (04 §3) | C32 |
| C32 | `TileSystem` | Core | Tiled COW storage, mip pyramid, LRU cache, scratch paging | [`TileStore`, `TileCache`, `TileSnapshot`, `ScratchStore`](04-Document-Model.md) (04 §5) | C40 |
| C33 | `Compositor` | Core | Builds the per-frame render graph over dirty tiles; emits render IR | `RenderGraph`, `RenderPass`, `AtlasPage` | C32, C31 |
| C34 | `FilterEngine` | Core | Adjustment + filter kernels; CPU SIMD path and GPU kernel descriptors | `FilterId`, `FilterParams`, `KernelDesc` | C32, C38 |
| C35 | `SelectionEngine` | Core | Selection as a mask; boolean ops, feather, ants geometry extraction | [`SelectionState`](04-Document-Model.md) (04 §3.2) | C32 |
| C36 | `HistoryLog` | Core | Command log, inverses, COW snapshots, coalescing, byte budget (§9) | `Command`, `HistoryEntry`, `HistoryEntryId` | C31, C32 |
| C37 | `Scheduler` | Core | Priority tiers, cancellation, sequentiality contracts, backpressure (§10) | `Job`, `JobPriority`, `CancellationToken` | — |
| C38 | `ColorEngine` | Core | ICC transforms via lcms2, working-space policy, gamma vs linear per C8/A2 | `ColorSpaceId`, `Transform` | — |
| C39 | `CodecHub` | Core | Format registry; `.psy` reader/writer; PNG/JPEG/TIFF/WebP; PSD via `psyclone-psd` or `@psyclone/psd-ts` | `FormatId`, `FormatCaps`, `IngestPlan` | C32, C31 |
| C40 | `ScratchProvider` | Core | `OpfsScratch` / `NodeFsScratch` behind one trait (04 §5.6) | [`ScratchStore`, `ScratchRef`](04-Document-Model.md) | C11 |
| C41 | `GpuBackend` | GPU | ~20-method abstraction; WebGPU primary, WebGL2 fallback, capability report | `GpuBackend`, `GpuCaps`, `TextureHandle` | — |
| C42 | `ShaderLibrary` + `AtlasAllocator` | GPU | WGSL source of truth, generated GLSL ES 3.00, pipeline cache, blend-mode permutations; 512×512 atlas pages of 4×4 storage tiles (Spine A1) with residency and eviction | `ShaderKey`, `PipelineCache`, `AtlasPageId` | C41 |
| C44 | `PresentPipeline` | GPU | Executes render IR, resolves to the viewport surface, frame pacing, context-loss recovery | `FrameToken`, `PresentStats` | C41, C42 |

### 4.1 Component diagram

```mermaid
graph TB
    subgraph Main["Electron main process"]
        C01["ShellMain"]
        C02["WindowManager"]
        C03["MenuController"]
        C08["MemoryBroker"]
        C07["NativeAddonHost"]
    end
    subgraph Util["utilityProcess"]
        NAPI["psyclone-napi<br/>RAW · ICC · large-file scratch"]
    end
    subgraph Renderer["Document renderer — main thread"]
        C12["AppShell"]
        C14["LayersPanel"]
        C17["OptionsBar"]
        C18["ViewportHost"]
        C19["OverlayRenderer"]
        C20["InputRouter"]
        C21["ToolRuntime"]
        C23["SessionStore"]
        C25["DocumentMirror"]
        C27["CoreClient"]
        C22["ThumbnailService"]
    end
    subgraph DocWorker["Document worker"]
        C29["CoreProxy"]
        C30["TileLeaseManager"]
        C31["DocumentStore"]
        C32["TileSystem"]
        C33["Compositor"]
        C36["HistoryLog"]
        C37["Scheduler"]
        C41["GpuBackend"]
        C44["PresentPipeline"]
    end
    subgraph Pool["Filter worker pool"]
        FW["SIMD kernels over shared wasm memory"]
    end
    subgraph IO["I/O worker"]
        C39["CodecHub"]
        C40["ScratchProvider"]
    end

    C01 --> C02 --> C12
    C03 --> C27
    C08 -. "budget grants" .-> C32
    C07 --> NAPI
    NAPI -. "fill-my-buffer" .-> C39

    C20 --> C21 --> C27
    C18 -->|"transferControlToOffscreen"| C44
    C23 --> C12
    C25 --> C14
    C27 -->|"CommandBatch"| C29
    C29 -->|"ChangeNotification"| C25
    C29 --> C31 --> C32
    C33 --> C32
    C33 -->|"render IR"| C41 --> C44
    C36 --> C32
    C37 --> C33
    C37 --> FW
    C32 <--> C40
    C39 --> C32
    C22 -->|"mip read + blit"| C44
    C19 -. "imperative, no React" .-> C18

    style DocWorker fill:#1f2937,color:#fff
    style Pool fill:#374151,color:#fff
    style Main fill:#0f172a,color:#fff
```

---

## 5. Process & thread model

Per Spine §4, extended with the detail the Spine leaves to this document.

### 5.1 Processes

```mermaid
graph TB
    M["<b>Electron main</b> — Node 24<br/>windows · menus · dialogs · updater<br/>MemoryBroker · crash pipeline"]
    SV["<b>Shell renderer</b><br/>WebContentsView: title bar, tab strip<br/>no document, no GPU context"]
    R1["<b>Document renderer 1</b><br/>WebContentsView<br/>React UI + workers"]
    R2["<b>Document renderer N</b>"]
    U["<b>utilityProcess</b><br/>psyclone-napi: RAW, ICC read,<br/>large-file scratch"]
    G["<b>GPU process</b><br/>one per app, shared by all renderers"]

    M -->|"IPC · MessagePortMain"| SV
    M -->|"IPC"| R1
    M -->|"IPC"| R2
    M -->|"MessagePortMain"| U
    R1 -->|"command buffers"| G
    R2 -->|"command buffers"| G
    U -. "transferable ArrayBuffer via main" .-> R1

    style M fill:#0f172a,color:#fff
    style G fill:#374151,color:#fff
```

**One document = one renderer process** (Spine §4, ADR-005), realised as `BaseWindow` + one `WebContentsView` per document plus a chrome-only shell view — the shape [R4 §2](../research/R4-electron-gpu-constraints.md) recommends. This buys per-document V8 heaps, per-document 16-WebGL-context budgets, and per-document crash isolation: a GPU context loss or a renderer crash costs one document, not the session.

> **Objection:** Spine §4's "one document = one renderer process" is incompatible with [`04-Document-Model.md` §5.5](04-Document-Model.md), which specifies "one cache per process, **shared across all open documents**" with a 1 GiB desktop budget. With one document per process those two sentences cannot both hold, and taken together they imply N × 1 GiB across N open documents — 4 GiB of tile cache with four documents open, on a machine that also has to run Chromium. This document writes to the Spine (one renderer per document) and resolves the budget problem with a **`MemoryBroker`** in the main process (C08): a single global ceiling (default `min(1 GiB × 1.5, 0.5 × system RAM)`) is divided among live documents, weighted by focus and working-set size, and re-granted on focus change and on `PressureLevel` transitions. Each renderer's `TileCache` treats its grant as the hard budget of C3. `04` §5.5's "shared across all open documents" should be amended to "shared across all tile stores **within a document process**, with the process budget granted by the MemoryBroker." Registered as **OQ-03-01**. **(Done, 2026-08-06 — `04` §5.5 now carries an explicit amendment note deferring to this section, so the doc conflict is closed; OQ-03-01 is narrowed to the broker's weighting function alone.)**

`psyclone-napi` runs in a `utilityProcess`, never in the main process ([R4 §6](../research/R4-electron-gpu-constraints.md) rec 9). Its API is strictly *fill-my-buffer*: the caller allocates via `napi_create_buffer` and the native code decodes into it, because the V8 memory cage forbids external `ArrayBuffer`s and the alternative is a full memcpy of every image ([R4 §1, §6](../research/R4-electron-gpu-constraints.md)).

### 5.2 Threads inside a document renderer

```mermaid
graph LR
    MT["<b>Renderer main thread</b><br/>React 19 · panels · menus<br/>InputRouter · OverlayRenderer<br/>SessionStore · DocumentMirror"]
    DW["<b>Document worker</b><br/>WASM core instance<br/>DocumentStore · TileSystem<br/>Compositor · History · Scheduler<br/><b>+ the GPU context</b>"]
    FP["<b>Filter pool</b><br/>2..6 workers<br/>SIMD kernels"]
    IOW["<b>I/O worker</b><br/>codecs · OPFS sync handles<br/>PSD parse"]

    MT -->|"postMessage: CommandBatch"| DW
    DW -->|"postMessage: ChangeNotification"| MT
    MT -->|"transferControlToOffscreen"| DW
    DW -->|"job dispatch"| FP
    FP -->|"shared wasm memory (COI) or transfer"| DW
    DW <-->|"page in/out"| IOW
    IOW -->|"ingest plan"| DW

    style DW fill:#1f2937,color:#fff
```

**The WASM core is instantiated in the document worker, not on the main thread.** The argument, in order of weight:

1. **OPFS forces it.** `FileSystemSyncAccessHandle` — the only usable OPFS API for scratch paging — is **worker-only**. Spine C4 makes OPFS scratch mandatory, so the tile store's paging path must live in a worker. Instantiating the core on the main thread and the scratch store in a worker would put a message hop inside `TileStore::read`, which is the hottest read path in the system.
2. **Synchronous core calls would block React.** A `TileStore::write` that triggers a COW clone, a mip invalidation and a scratch page-in is a synchronous Rust call. On the main thread it stalls layout, input dispatch and `requestAnimationFrame`. Spine §4 already says workers are the default for anything >4 ms; the core is *routinely* >4 ms.
3. **`ag-psd` is synchronous.** `readPsd` "will stall the event loop on a large file" ([`07-File-Formats.md` §7.2](07-File-Formats.md)); the PSD path is already worker-resident, and it must hand tiles to the core without crossing back through the main thread.
4. **It is the iPad-shaped answer.** On WebKit the main thread is more precious, not less, and the memory-pressure ladder deletes compiled JS at 65% ([R6 §3.7](../research/R6-cross-platform-strategy.md)). Keeping the main thread small keeps the recompile cost small.

**The GPU context lives in the document worker too, in the same thread as the core.** This is the non-obvious half of the decision. The compositor's inputs are tile bytes in WASM linear memory; if the GPU context lived on the main thread, every texture upload would cross a thread boundary and either copy or require `SharedArrayBuffer`. Co-locating them makes `writeTexture(viewIntoWasmMemory)` a direct call with zero copies **and no cross-origin-isolation requirement** — which is exactly the degradation path C6 asks for. The viewport `<canvas>` is transferred with `transferControlToOffscreen()` at mount. The worker WebGL/WebGPU context budget is 4 per worker ([R4 §3](../research/R4-electron-gpu-constraints.md)); we need exactly one.

Consequence, stated plainly: **the document worker must never run a job longer than one frame slice.** Long CPU work goes to the filter pool (or is chunked by the scheduler, §10). That is the entire reason §10 exists.

The **overlay** — ants, handles, cursors — stays on the main thread as a separate stacked `<canvas>` with `getContext('2d', { desynchronized: true })`, because overlay latency is dominated by input-to-paint and `desynchronized` is the documented low-latency path ([R4 §9](../research/R4-electron-gpu-constraints.md)) and is not available on a worker-owned WebGPU surface.

### 5.3 What runs where, and why

| Work | Thread | Why there |
|---|---|---|
| React render, panel state, menus | Renderer main | It is a DOM library. Nothing else can touch the DOM. |
| Pointer capture + `getCoalescedEvents()` | Renderer main | Input events are only delivered to the main thread. Samples are batched and forwarded. |
| Gesture / tool state machines | Renderer main | Spine Rule 4(c). They are pure logic over input samples; keeping them here avoids a round trip per sample for hit-testing UI affordances. |
| Marching ants, handles, brush cursor | Renderer main (2D canvas, `desynchronized`) | Latency-critical, tiny, and must not contend with the compositor for the GPU queue. |
| Document tree mutation, tile writes, COW, history | Document worker | Owns the authoritative state. Single-writer by construction — no locks on the tree. |
| Compositing + render-IR execution + present | Document worker | Co-located with tile memory; zero-copy upload; one GPU context per document. |
| Mip generation | Document worker (idle tier) or filter pool | Cheap per tile, batched by parent quad (04 §5.4). |
| Filter and adjustment kernels | Filter pool (COI) / document worker chunked (no COI) | The only genuinely parallel pixel work. Degrades per C6. |
| PSD/PNG/JPEG parse and encode | I/O worker | `readPsd` is synchronous; decode must not stall the compositor. |
| OPFS scratch read/write, the "wash" | I/O worker (COI) / document worker idle (no COI) | Sync access handles are worker-only; keeping them off the compositor thread is only possible when memory is shared. |
| RAW decode, ICC profile read, >4 GiB files | `utilityProcess` (native) | Needs threads, mmap, and a >4 GiB address space ([R4 §6](../research/R4-electron-gpu-constraints.md)). |
| File dialogs, menus, window management | Electron main | Native APIs only exist there. |

Filter pool size: `clamp(hardwareConcurrency - 2, 2, 6)`, halved on iPadOS. **[INFERRED]** — the −2 reserves the main thread and the document worker; the cap of 6 is because tile-granular work stops scaling once memory bandwidth saturates, per GEGL's own cost model ([R1 §2.2](../research/R1-photopea-gimp-krita.md)).

### 5.4 SharedArrayBuffer, COOP/COEP, and the degradation path

Spine C6 forbids assuming `SharedArrayBuffer`. The path:

1. **Try to earn it.** In Electron, register a privileged scheme before `app.ready` and serve the app over `psy://` with `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`. `file://` cannot set response headers and therefore *cannot* give you SAB ([R4 §3](../research/R4-electron-gpu-constraints.md)). In Capacitor the same headers are set on the local server. This is the supported route; do not rely on `--enable-features=SharedArrayBuffer`.
2. **Feature-detect at boot**, once, before the core is instantiated:

```ts
export type ThreadingMode = 'shared' | 'isolated';

export function detectThreading(): ThreadingMode {
  const ok = typeof SharedArrayBuffer === 'function'
    && globalThis.crossOriginIsolated === true;
  return ok ? 'shared' : 'isolated';
}
```

3. **Degrade, do not branch the design.** In `'isolated'` mode the core is built with the same API and instantiated with unshared memory:

| Capability | `shared` | `isolated` |
|---|---|---|
| WASM threads / filter pool | Yes — pool shares one `WebAssembly.Memory` | No — filters run in the document worker, chunked to ≤4 ms slices |
| Scratch I/O thread | I/O worker writes directly into core memory | Scratch runs in the document worker on the idle "wash" |
| Tile handoff to main thread | View over `SharedArrayBuffer`, no transfer | `ImageBitmap` transfer (still zero-copy) or a copied `ArrayBuffer` transfer |
| `Arc<TileData>` refcounts | Real atomics | Effectively `Rc`; same code, unused atomic (04 §5.3) |
| Expected filter throughput | 1.0× | 0.25–0.45× on a 4-core machine **[INFERRED]** |

4. **Tell the user.** Per `02` P7 (honest degradation), the About/Performance panel states the active mode and, on desktop, links to the reason. Silently running at a third of speed is worse than saying so.

---

## 6. The core boundary

This is the most important interface in the system. Spine Rule 3: coarse, batched, serializable. Design as if it were a network hop.

### 6.1 API style: command/query split with a change feed

**Rejected: fine-grained method calls** (`core.setLayerOpacity(id, 0.5)`, `core.getLayer(id)`). Ergonomic, and wrong here. (1) *Cost per crossing dominates* — [R6 §4.2](../research/R6-cross-platform-strategy.md) names JS↔WASM crossings and marshalling as "the tax you cannot vectorize away"; a slider drag at 120 Hz over six layers is 720 crossings/second on a latency-critical path. (2) *Not transactional* — "move three layers into a group" as three calls has two intermediate states that violate the doc-model invariants (04 §10). (3) *Force synchronous returns* — a getter that must answer now pins the core to the caller's thread, which is exactly what §5.2 avoids. (4) *Break on the iPad shell* — behind a `uniffi` FFI or an XPC hop (ADR-011), a fine-grained API is unusable overnight; a coarse one does not notice.

**The design:**

- **Commands are batched, asynchronous, and transactional.** The UI submits a `CommandBatch`; the core applies all of it or none of it.
- **Queries are separate, asynchronous, and never mutate.** They carry the revision they answered from.
- **Change notification is a subscription, not a return value.** One batch may dirty tiles the caller never mentioned — an adjustment layer above the edited one, a group composite, a mip chain. The core reports what actually changed; the UI never infers it.
- **Pixels never travel in a message.** They travel as leases over memory the core already owns (§6.5).

### 6.2 `CoreHandle` — the surface the UI codes against

```ts
// packages/core-bindings/src/CoreHandle.ts
import type {
  Document, DocumentId, LayerId, DocRect, BlendParams, Adjustment,
  TileStoreHandle, SelectionState, Brand,
} from '@psyclone/shared-types';   // generated from crates/psyclone-protocol — §6.7

export type BatchId       = Brand<string, 'BatchId'>;
export type JobId         = Brand<string, 'JobId'>;
export type InteractionId = Brand<string, 'InteractionId'>;
/** 04 §3.2 `Document.revision`. u64 on the Rust side; safe as a JS number below 2^53. */
export type Revision      = Brand<number, 'Revision'>;

export interface ProtocolVersion { readonly major: number; readonly minor: number }

export interface CoreCapabilities {
  readonly threading: 'shared' | 'isolated';
  readonly simd: boolean;
  readonly gpu: 'webgpu' | 'webgl2' | 'none';
  readonly maxBitDepth: 8 | 16 | 32;
  readonly nativeAddon: boolean;          // psyclone-napi reachable
  readonly scratch: 'opfs' | 'nodefs' | 'memory';
  readonly tileCacheBudgetBytes: number;  // granted by the MemoryBroker, §5.1
}

export interface CoreHandle {
  readonly protocol: ProtocolVersion;
  readonly caps: CoreCapabilities;

  // ---- lifecycle -------------------------------------------------------
  openDocument(src: DocumentSource, opts?: OpenOptions): Promise<OpenTicket>;
  createDocument(spec: NewDocumentSpec): Promise<DocumentId>;
  closeDocument(id: DocumentId): Promise<void>;

  // ---- commands (mutate) ----------------------------------------------
  submit(batch: CommandBatch): Promise<BatchAck>;

  /** Live preview without history. See §8.3. */
  beginInteraction(id: DocumentId, kind: InteractionKind): Promise<InteractionId>;
  updateInteraction(ix: InteractionId, patch: InteractionPatch): void;   // fire-and-forget
  commitInteraction(ix: InteractionId, label: string): Promise<BatchAck>;
  cancelInteraction(ix: InteractionId): Promise<void>;

  // ---- queries (never mutate) -----------------------------------------
  query<Q extends Query>(q: Q): Promise<QueryResult<Q>>;

  // ---- change feed -----------------------------------------------------
  subscribe(id: DocumentId, sink: (n: ChangeNotification) => void): Unsubscribe;

  // ---- pixels (zero copy) ---------------------------------------------
  leaseTiles(req: TileLeaseRequest): Promise<TileLease>;

  // ---- viewport & scheduling ------------------------------------------
  setViewport(id: DocumentId, vp: ViewportSpec): void;   // drives priority, §10
  cancel(job: JobId): void;

  dispose(): Promise<void>;
}

export type Unsubscribe = () => void;
```

### 6.3 The command envelope

```ts
export interface CommandBatch {
  readonly batchId: BatchId;
  readonly documentId: DocumentId;
  /** Optimistic concurrency. Reject if the core has moved past it. `null` = don't care. */
  readonly baseRevision: Revision | null;
  readonly transaction: TransactionMode;
  readonly history: HistoryIntent;
  /** Applied in order. Non-empty. */
  readonly commands: readonly Command[];
  /** Soft deadline; the scheduler may shed non-essential work to meet it. */
  readonly deadlineMs?: number;
  /** Monotonic per-document sequence, assigned by CoreClient. Detects dropped batches. */
  readonly seq: number;
}

export type TransactionMode =
  | 'atomic'      // all-or-nothing; one revision bump; the default
  | 'streaming';  // in-flight interaction (stroke); per-batch revision, no invariant check

export type HistoryIntent =
  | { kind: 'none' }                                    // preview, viewport, cache warm
  | { kind: 'entry'; label: string }                    // one new HistoryEntry
  | { kind: 'coalesce'; label: string; key: string }    // merge into the open entry with this key
  | { kind: 'amend' };                                  // extend the entry this batch continues

export type Command =
  | { readonly op: 'AddLayer';         parent: LayerId | null; index: number; spec: NewLayerSpec }
  | { readonly op: 'RemoveLayers';     layers: readonly LayerId[] }
  | { readonly op: 'ReorderLayers';    moves: readonly LayerMove[] }
  | { readonly op: 'SetLayerBlend';    layer: LayerId; blend: Partial<BlendParams> }
  | { readonly op: 'SetLayerName';     layer: LayerId; name: string }
  | { readonly op: 'SetLayerVisible';  layers: readonly LayerId[]; visible: boolean }
  | { readonly op: 'SetAdjustment';    layer: LayerId; adjustment: Adjustment }
  | { readonly op: 'GroupLayers';      layers: readonly LayerId[]; name: string }
  | { readonly op: 'BeginStroke';      layer: LayerId; brush: BrushSpec; seed: number }
  | { readonly op: 'StrokeSamples';    samples: Float32Array }   // x,y,pressure,tiltX,tiltY,t × N
  | { readonly op: 'EndStroke' }
  | { readonly op: 'ApplyFilter';      layers: readonly LayerId[]; filter: FilterSpec; region: DocRect | null }
  | { readonly op: 'SetSelection';     selection: SelectionOp }
  | { readonly op: 'TransformLayers';  layers: readonly LayerId[]; matrix: readonly number[]; resample: ResampleMode }
  | { readonly op: 'Undo' }
  | { readonly op: 'Redo' }
  | { readonly op: 'SeekHistory';      entry: HistoryEntryId };

export interface BatchAck {
  readonly batchId: BatchId;
  readonly ok: boolean;
  readonly revision: Revision;          // revision AFTER the batch (unchanged on failure)
  readonly entryId: HistoryEntryId | null;
  readonly error?: CoreError;
  /** Wall-clock ms inside the core. Feeds the perf HUD. */
  readonly elapsedMs: number;
}
```

**Commands are Layer A; they lower to patches (ADR-032).** The `Command` union above is rich, intent-shaped and deliberately **not commutative** — it is what the undo stack, the scripting API (ADR-023), the macro recorder and the plugin API speak, and no effort will be spent making it commute. The single write path into the document is `apply(doc, cmd) -> Vec<Patch>` (§6.4), and four rules bind every member of the union:

1. **Every command lowers.** A command that cannot express itself as a patch list is not a document command — it is a UI action, a query or a view operation, and it belongs on the other side of this boundary. Exhaustiveness over the `Command` union is asserted by a test, not by a hand-maintained list (work item P1-37).
2. **`apply` is pure and deterministic.** No dependence on selection, active tool, wall-clock time, or an unseeded RNG; randomised paths draw from the seeded deterministic streams `05` §2.7 and `06` §2.9 already specify, and a generated value (a `frac` index, a dab seed) is recorded *in* the command rather than re-derived on redo. Transforms are stored as **canonical absolute values, not accumulated deltas**, so replay from a base state is bit-identical. This is what makes crash journals (§9.6) replayable, macros testable and redo exact.
3. **Every command names its targets by `LayerId`.** "Apply to the current layer" is a UI affordance resolved at the boundary; the core never reads an ambient selection to decide what to touch.
4. **Every command carries an origin tag** — user gesture, script, plugin, migration — which `HistoryEntry.origin` (§9.2) persists. It costs nothing now and it is what lets the History panel say *what produced this step*.

**Batching per frame.** `CoreClient` (C27) does not forward `submit()` immediately. It maintains one open batch per document, appends to it, and flushes on the earliest of: (a) the next `requestAnimationFrame` tick, (b) an explicit `flush()` from a command that needs its ack before the UI can proceed (Save, Undo, anything opening a modal), (c) the batch reaching 256 commands, (d) a 4 ms timer, so a burst arriving between frames does not wait a whole frame. Ordering is total per document and enforced by `seq`; a gap in `seq` is a fatal protocol error, not a recoverable one.

**The transactional boundary is the batch.** In `'atomic'` mode the core clones the document handle (structural sharing, 04 P1), applies every command, runs the debug-build invariant check (04 §10), and only then swaps in the new tree and bumps `revision`. Any command failing rolls the whole batch back — tile writes included, because uncommitted writes are still exclusively owned and the pre-batch `TileSnapshot` still holds the old `Arc`s. `'streaming'` mode exists only for in-flight strokes, where a per-sample rollback is meaningless and the invariant check is deferred to `EndStroke`.

### 6.4 The change-notification format

**The change feed emits patches (ADR-032).** A `Command` is rich and intent-shaped; a `Patch` is one of five things and nothing else. Every command lowers to a patch list through `apply(doc, cmd) -> Vec<Patch>`, and that list is what the feed carries. The UI stops re-deriving what changed and applies it.

```ts
/**
 * Layer B — the minimal write vocabulary. ADR-032. This is deliberately too
 * small to express intent: intent lives in the Command that produced it and in
 * the HistoryEntry's label (§9.2). Every field named here is a property
 * boundary, which is the granularity at which change is reported, inverted,
 * autosaved and handed to plugins.
 */
export type Patch =
  | { readonly op: 'SetProperty'; id: LayerId; prop: PropertyPath; value: Json }
  | { readonly op: 'SetPosition'; id: LayerId; position: LayerPosition }   // (parent, frac) — atomic, ADR-030
  | { readonly op: 'SetBlobRef';  id: LayerId; slot: BlobSlot; hash: ContentHash }  // ADR-031
  | { readonly op: 'Insert';      id: LayerId; node: LayerSpec }
  | { readonly op: 'Delete';      id: LayerId };

/** Dotted path into a layer's properties, e.g. `blend.opacity`, `mask.density`. */
export type PropertyPath = Brand<string, 'PropertyPath'>;
/** Which pixel-content reference on the node: the layer's tiles, its mask's, … */
export type BlobSlot     = 'tiles' | 'mask' | 'realMask';
/** 04 §9.4 — BLAKE3-128 over the compressed record bytes. */
export type ContentHash  = Brand<string, 'ContentHash'>;

export interface ChangeNotification {
  readonly documentId: DocumentId;
  readonly revision: Revision;
  /** The batch that caused it, or null for internal causes (mip build, cache wash, page-in). */
  readonly cause: BatchId | null;

  /**
   * What actually changed, in order. The authoritative content of this
   * notification (ADR-032); every field below it is a coalesced summary the
   * core computes so common consumers do not have to walk the list.
   * Empty for a notification whose only cause is derived-state motion
   * (mip build, cache wash, page-in) — those change no document property.
   */
  readonly patches: readonly Patch[];

  /** True when the tree shape changed: add/remove/reorder/group. Forces a mirror rebuild. */
  readonly structureChanged: boolean;
  /** Layers whose *properties* changed. Property-only edits leave `structureChanged` false. */
  readonly changedLayers: readonly LayerId[];
  /** Layers whose rendered output is no longer valid, INCLUDING those dirtied transitively. */
  readonly invalidatedLayers: readonly LayerId[];

  /** Tile-aligned, document-space, per level. Union of everything that must be recomposited. */
  readonly dirty: readonly DirtyRegion[];
  /** Composite dirt in document space — what the viewport must repaint. Already coalesced. */
  readonly compositeDirty: readonly DocRect[];

  readonly history?: HistoryDelta;
  readonly selectionChanged: boolean;
  /** Set when the notification is a partial result of a still-running job (§8.2). */
  readonly progress?: { readonly jobId: JobId; readonly done: number; readonly total: number };
}

export interface DirtyRegion {
  readonly layer: LayerId;
  readonly rect: DocRect;     // 04 §2.2 — integer, document space, top-left origin
  readonly level: number;     // mip level, 0 = full resolution
}

export interface HistoryDelta {
  readonly headId: HistoryEntryId | null;
  readonly addedEntries: readonly HistoryEntryId[];
  readonly removedEntries: readonly HistoryEntryId[];   // eviction or redo-branch discard
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly bytesUsed: number;
  readonly bytesBudget: number;
}
```

Four rules make this usable:

- **`patches` is the fact; the rest is a summary.** `changedLayers`, `structureChanged` and `selectionChanged` are derivable from the patch list and are computed by the core because almost every consumer wants them and none should recompute them. `invalidatedLayers`, `dirty` and `compositeDirty` are *not* derivable from patches — they encode transitive render dependency and pixel extent, which only the compositor knows. If the summary and the patch list ever disagree, the patch list is right and the summary is a bug.
- **Whether `patches` rides in this notification or in a separate subscription is still open.** It is placed here because one message per rAF tick with everything in it is the simpler contract and because `03` §6.1 rule 3 says the core reports what changed rather than letting the UI infer it. But `ChangeNotification` is on the render hot path and this adds bytes to it, so **[`14` OQ-14-02](14-Collaborative-Design-Platform.md)** holds the question open: measure the patch array's encode cost at G1's 60-layer/4K working point against OQ-03-02's 2 ms threshold, and if it is material, split patches onto their own non-coalesced subscription. **The vocabulary is settled (ADR-032); only its delivery channel is not.**
- **A patch is per-property, so an incremental consumer stops diffing.** `03` §7.2's mirror reducer patches the one field named by the path instead of rebuilding a view model; render invalidation can distinguish `blend.opacity` (recomposite) from `name` (repaint one panel row); autosave writes a delta instead of a revision; and the plugin change API (§11) has something to hand out that is not the document. This is the raster-editor payoff [R7 §4.1 item 7](../research/R7-collaborative-design-tools.md) names, and it is why that item is called the highest-leverage one on its list.
- **Dirty rects are already coalesced and tile-aligned.** The core unions overlapping rects and snaps to the tile grid (`DocRect::align_to_tiles`, 04 §2.3) before sending. The UI never sees 400 one-dab rectangles. GIMP snaps damage to a 32×32 grid for the same reason ([R1 §2.3](../research/R1-photopea-gimp-krita.md)); our grid is the storage tile.
- **`structureChanged` is the expensive bit and is reported separately.** A layer-opacity change sets `changedLayers: [id]` and leaves `structureChanged` false, which lets the mirror patch one entry instead of rebuilding (§7.2).
- **Notifications are coalesced per frame.** The worker accumulates and emits at most one notification per document per rAF tick, except for `progress` notifications during long ingests, which are rate-limited to 10 Hz.

### 6.5 Zero-copy pixel strategy, and the memory-growth hazard

Pixels cross the boundary in exactly one of three ways, chosen at boot by capability:

| Mode | Mechanism | When | Lifetime |
|---|---|---|---|
| **A — shared** | `Uint8Array` view over the WASM `SharedArrayBuffer` at a core-provided offset | `crossOriginIsolated === true` | Until the lease is released **or the memory epoch changes** |
| **B — transfer** | `ArrayBuffer`/`ImageBitmap` moved with `postMessage(msg, [buf])` — O(1) ownership handover, no copy ([R4 §3](../research/R4-electron-gpu-constraints.md)) | no COI; also always for handing a composite to the main thread | Receiver owns it; sender's handle is detached |
| **C — direct view (same thread)** | `Uint8Array` over the non-shared WASM memory, inside the document worker | Compositor → GPU upload | **One synchronous scope only** |

```ts
export interface TileLeaseRequest {
  readonly documentId: DocumentId;
  readonly store: TileStoreId;
  readonly coords: readonly TileCoord[];
  readonly level: number;
  readonly intent: 'read' | 'readwrite';
}

export interface TileLease {
  readonly leaseId: Brand<string, 'LeaseId'>;
  readonly epoch: MemoryEpoch;
  readonly views: readonly TileView[];
  /** MUST be called. The core cannot grow memory or evict while a lease is open. */
  release(): void;
}

export interface TileView {
  readonly coord: TileCoord;
  readonly bytes: Uint8Array;    // view into core memory in mode A/C; owned buffer in mode B
  readonly stride: number;
}

/** Bumped on every WebAssembly.Memory.grow(). Any view created at an older epoch is poison. */
export type MemoryEpoch = Brand<number, 'MemoryEpoch'>;
```

**The hazard, stated so nobody has to rediscover it.** `WebAssembly.Memory.prototype.grow()` **detaches the existing `ArrayBuffer`**. Every `Uint8Array` created over `memory.buffer` before the grow silently becomes a zero-length view onto nothing. Under a non-shared memory this is a detach; under a shared memory the old buffer stays valid but no longer maps the whole heap. Either way, code that cached a view across an allocation is reading garbage or reading nothing, and it fails *far* from the cause. This bites every WASM project exactly once, and it always costs a day.

**The guard, in three parts, all mandatory:**

1. **Epoch stamping.** `psyclone-wasm` exports `memory_epoch(): u32`, incremented in the one place that ever calls `grow`. Every `TileView` records the epoch it was minted at. `TileLeaseManager` (C30) validates the epoch on every access in debug builds and on every `release()` in release builds; a mismatch throws `CoreError { code: 'MemoryEpochStale' }` rather than returning wrong pixels.
2. **Grow is deferred to a safepoint.** The core never grows memory while a lease is outstanding. Allocation requests that would grow are queued; the allocator returns `WouldGrow`, the scheduler drains open leases (they are all short-lived by rule), and the grow happens at the top of the next job. `TileCache` accounting (04 §5.5) makes this predictable: the core knows its ceiling before it asks.
3. **Views are scoped, never stored.** The only supported access pattern is a callback scope:

```ts
export function withTiles<T>(
  core: CoreHandle, req: TileLeaseRequest, fn: (views: readonly TileView[]) => T,
): Promise<T> {
  return core.leaseTiles(req).then(lease => {
    try { return fn(lease.views); } finally { lease.release(); }
  });
}
```

An ESLint rule (`psyclone/no-escaping-tile-view`) forbids assigning `TileView.bytes` to anything outliving the callback. **A `TileView` is never held across an `await`.** That single sentence prevents the entire class of bug.

**React never receives a `TileView`.** Thumbnails reach the UI as transferable `ImageBitmap`s (mode B), which is both zero-copy and immune to the epoch problem because an `ImageBitmap` is not a view into WASM memory at all.

### 6.6 Error model

Errors are **values, not exceptions**. Rust `Result<T, CoreError>` maps to a rejected promise carrying a structured `CoreError`; a Rust `panic!` is a different category entirely.

```ts
export type CoreErrorCode =
  | 'InvalidDocument' | 'UnknownLayer' | 'InvariantViolation'
  | 'RevisionConflict' | 'ProtocolMismatch' | 'MemoryEpochStale'
  | 'BudgetExceeded'  | 'ScratchFailure'  | 'Cancelled'
  | 'UnsupportedFeature' | 'CodecError' | 'Poisoned';

export interface CoreError {
  readonly code: CoreErrorCode;
  readonly message: string;            // developer-facing, English, never shown raw to users
  readonly userMessage?: string;       // localisable key when the user must be told
  readonly retryable: boolean;
  readonly context?: Readonly<Record<string, string | number>>;
  readonly commandIndex?: number;      // which command in the batch failed
}
```

| Class | Example | Behaviour |
|---|---|---|
| **Rejected command** | `UnknownLayer` after a concurrent delete | Batch rolls back, revision unchanged, UI re-reads the mirror and retries or drops |
| **Rejected batch** | `RevisionConflict` | The UI is stale. Refresh the mirror from the change feed and re-issue. |
| **Cancelled** | scheduler killed a superseded viewport job | Not an error path. `Cancelled` never surfaces to the user. |
| **Degradation** | `UnsupportedFeature` (32-bit filter on WebGL2) | Surfaced in place per `02` P7, with the next-best option offered. |
| **Poison** | Rust panic, WASM trap, OOM | The instance is **dead**. No further calls are valid. `WorkerHost` tears down the worker, spawns a fresh one, replays from the last journal checkpoint (§9.6), and reports a recoverable-crash dialog. `Poisoned` is returned to every in-flight promise. |

The core **never throws across the boundary for control flow**, and it never returns a partially-applied batch.

**The Poison path is not a rare fallback on wasm — it is the *only* containment a Rust panic gets there (ADR-027).** `catch_unwind` cannot catch a panic on `wasm32-unknown-unknown` with the stable toolchain Spine §5 pins, so ADR-021 rule 1's "leaves the tile store intact" does not hold on the target that ships. Three things carry the requirement instead, and all three are load-bearing rather than defensive:

1. **A panic hook reports the cause before the trap**, so the payload and location reach ADR-022's crash record even though the instance does not survive.
2. **The document worker converts the trap into a `Poisoned` reply** rather than leaving a promise hung — which is what keeps ADR-021 rule 3 ("`throw` is never control flow across a boundary") true even here.
3. **`CoreClient` latches poison.** Once latched, every subsequent call fails fast with `Poisoned`. This is the part that must not be optimised away: a trap leaves WASM linear memory in an arbitrary state, so the hazard is not the panic itself but the *next* call reading half-written tiles and returning plausible wrong pixels.

Until journal-backed crash recovery lands (§9.6, **Phase 3**), a poison event on wasm means total loss of the unsaved document, not a degraded operation. ADR-027 states the scope of the gap and the two conditions that close it.

### 6.7 Versioning the boundary

The Rust core and the TypeScript UI must build, test and ship independently. That requires the wire contract to be a *artifact*, not a convention.

- **`crates/psyclone-protocol` is the single source of truth.** It defines the envelope, the `Command` union, the query set, `ChangeNotification`, and `CoreError` as Rust types with `#[derive(TS)]` (`ts-rs`).
- **`pnpm codegen:types` emits `packages/shared-types`.** The output is committed. CI runs the generator and fails if the working tree differs — the same discipline as a checked-in lockfile. Hand-editing `shared-types` is a build failure.
- **`PROTOCOL_VERSION = { major, minor }`** lives in the protocol crate and is embedded in both the WASM artifact and the generated TS.
- **Handshake on instantiation.** `CoreClient` compares versions before the first command:

| Situation | Behaviour |
|---|---|
| `major` differs | **Refuse to start.** Fail with `ProtocolMismatch` and a build-mismatch dialog. Mixing majors is a packaging bug. |
| core `minor` > UI `minor` | Start. The core accepts a subset; unknown *response* fields are ignored by the UI (structural typing makes this free). |
| core `minor` < UI `minor` | Start **only if** every command the UI intends to send is in the core's `supportedCommands` bitset, reported at handshake. Otherwise `ProtocolMismatch`. |

- **`major` bumps** only for a change in the meaning of an existing field, the removal of a command, or a change in transactional semantics. **`minor` bumps** for additive commands, additive query kinds, additive notification fields. This mirrors the `.psy` `formatVersion` policy (04 §9.5) deliberately: one versioning mental model for the whole product.
- **Compatibility tests** live in `tests/protocol/` and run the previous minor's recorded command corpus against the current core.

---

## 7. State management

There are exactly three kinds of state in Psyclone, and conflating any two of them is how editors become unmaintainable.

| Kind | Lives in | Authoritative? | Persisted in | Survives undo? |
|---|---|---|---|---|
| **Document state** | `psyclone-core` (Rust) | **Yes — single source of truth** | `.psy` / `.psd` | It *is* what undo restores |
| **View / session state** | UI State layer (Zustand), renderer main thread | Yes, for itself | Workspace prefs; per-document session sidecar | No — zoom and tool selection are not undoable |
| **Derived / cached state** | Tile cache, GPU atlas, thumbnail cache, histogram cache | **Never** — always reconstructible | Nothing (except mip levels opportunistically written to `.psy`, 04 §9.3) | Invalidated, not restored |

**Document state** is everything in `04-Document-Model.md`: the tree, layer properties, masks, effects, tile stores, the selection. The UI holds a *mirror*, never the original. If the mirror and the core disagree, the core is right and the mirror is a bug.

**View/session state** is zoom, pan, active tool and its options, panel layout, docking, the in-progress selection *geometry* (the committed selection mask is document state — 04 §1.3, ADR-034), modal/tool-mode flags, ruler and guide visibility, and the History panel's scrub position. None of it is undoable and none of it belongs in `.psy`.

**Stated as a rule, because it is one (Spine A7 item 4).** The following **never** enter the document model and **never** enter the undo log, under any circumstances:

> **viewport** (zoom, pan, rotation, scroll position) · **active tool** and its option values · **hover** state of any kind · **the active layer** and the Layers panel's row highlighting · **panel layout**, docking, sizes, collapse state, and which panel has focus · **marquee handles, transform gizmo state and marching-ants geometry** · **the in-progress selection** — the marquee being dragged right now, the lasso path mid-draw, every transient coverage value before commit · **the History panel's scrub position**.

The failure modes are concrete and none of them are hypothetical: if any of these lives in the document, every mouse move is a document mutation, the undo stack fills with "undo my selection change," a second view of the same document is impossible without a schema break, and autosave churns on nothing. [R7 §2.4](../research/R7-collaborative-design-tools.md) is blunt about the cost of getting this wrong late — *"presence sync is impossible without a schema break"* — but the reasons to get it right are all present-tense: clean undo, and multi-view/multi-window as a possibility rather than a rewrite. Cost of holding the line at design time: *"~0"* ([R7 §4.1 item 4](../research/R7-collaborative-design-tools.md)). Cost later: painful.

**Selection is not an exception to the rule — it is two different things, and the rule cuts between them (ADR-034).** R7 item 4 lists "selection" flatly, which is right for the state a pointer is currently producing and wrong for the state a document has committed. The architect's ruling of 2026-08-06 splits the concept and both halves are now stated above and below rather than carved out:

- **In-progress / live selection is ephemeral.** The marquee being dragged, the lasso path mid-draw, the transient coverage before commit, the handles and the ants path. It never enters the document, never enters the undo log, and lives in session state beside viewport, active tool, hover and panel state. It is in the rule's list above, explicitly.
- **The committed selection mask is document data** — `Document.selection` (04 §1.3, §3.2). Four reasons, in the order they decided it: (1) **PSD fidelity requires it** — Photoshop's *Save Selection* writes an alpha channel and a saved selection persists across save and reload, so a mask that could not live in the document could not round-trip a PSD, and PSD fidelity is the market wedge (`00` §4); (2) **it is a mask, and masks are tiles** ([R1 §5](../research/R1-photopea-gimp-krita.md) recommendation 5) — in the document it inherits copy-on-write, the LRU budget, scratch paging and `.psy` serialization with no new machinery, and modelling it separately duplicates all of that; (3) **users expect selection changes to be undoable** — *Deselect* is undoable in Photoshop, and an editor whose Ctrl+Z cannot recover a lost selection is broken, which requires history participation; (4) **R7's rule is about a different product** — a multi-participant document where one user's selection must not appear as another's, which is a Phase 7 concern, and the Phase 7 change is *additive*: the mask becomes per-participant, keyed by author. Nothing in today's design blocks it.

The asymmetry seals it: moving the mask *out* of the document later is far cheaper than moving it *in*, and when two designs are both defensible you take the one that is cheaper to reverse. This closes **OQ-03-15** and `04`'s **OQ-04-09**; the reasoning is recorded as **ADR-034**.

**Derived state** is thumbnails, histograms, composited tiles, mip levels, marching-ants path geometry, and the GPU atlas. Every entry is keyed by `{revision, subtreeHash}` and may be dropped at any moment without correctness consequence. If dropping a cache changes a pixel, it was not a cache.

### 7.1 The library choice: Zustand

| Candidate | Verdict |
|---|---|
| **Redux Toolkit** | Excellent devtools and time-travel — which we do not want, because we have a real history system and a second time-travel mechanism would be actively confusing. Costs an action/reducer ceremony per interaction on a UI with several hundred commands, and reading state outside React (`store.getState()`) works but is culturally discouraged, whereas for us it is a primary access pattern. |
| **Jotai** | Atom granularity is genuinely the best fit for "re-render one layer row". But our state does not originate in React — it arrives as an external event stream — and atom families keyed by `LayerId` over a stream-fed mirror means writing an atom-lifecycle manager. Good library, wrong ingestion model. |
| **Signals** (`@preact/signals-react`) | Finest-grained updates of the lot, and the reactivity model is the right one. Rejected on risk: the React adapter works by patching React internals, and Spine §5 pins React 19.x with a major upgrade cadence we do not control. A rendering library that can be broken by a React patch release is not a foundation for a tool people trust with their work. |
| **Zustand — chosen** | Built on `useSyncExternalStore`, so it *is* an external store and needs no adapter to be fed by a worker message. Selector subscriptions with custom equality give the granularity we need. `subscribe()` works entirely outside React, which is what lets `OverlayRenderer` and `ViewportHost` read session state at 120 Hz without rendering anything. Tiny, unopinionated, no ceremony. |

Three stores, deliberately separate so that a document swap does not touch session state:

```ts
// packages/ui-state/src/stores.ts
export const useSession   = create<SessionState>()(subscribeWithSelector(sessionSlice));
export const useDocuments = create<DocumentMirrorState>()(subscribeWithSelector(mirrorSlice));
export const usePrefs     = create<Preferences>()(persist(prefsSlice, { name: 'psyclone.prefs' }));
```

### 7.2 Subscription granularity

The requirement: **changing one layer's opacity must re-render one row, not the panel tree.**

```ts
export interface DocumentMirrorState {
  readonly revision: Revision;
  /** Structure. Changes identity ONLY when structureChanged is true. */
  readonly order: { readonly roots: readonly LayerId[];
                    readonly children: Readonly<Record<LayerId, readonly LayerId[]>> };
  /** Per-layer view models. Only touched entries get a new identity. */
  readonly layers: Readonly<Record<LayerId, LayerView>>;
  readonly selection: { readonly active: boolean; readonly bounds: DocRect | null };
}

// The reducer that keeps the promise:
function applyChange(s: DocumentMirrorState, n: ChangeNotification): DocumentMirrorState {
  const layers = n.changedLayers.length === 0 ? s.layers : { ...s.layers };
  for (const id of n.changedLayers) layers[id] = patchLayerView(s.layers[id], n, id);
  return {
    revision: n.revision,
    order: n.structureChanged ? rebuildOrder(n) : s.order,   // identity preserved otherwise
    layers,
    selection: n.selectionChanged ? readSelection(n) : s.selection,
  };
}
```

Components subscribe to the narrowest slice they need:

```tsx
// One row. Re-renders iff THIS layer's view model identity changes.
const LayerRow = memo(function LayerRow({ id }: { id: LayerId }) {
  const layer = useDocuments(s => s.layers[id]);     // reference equality — default comparator
  ...
});

// The list. Re-renders iff the ORDER changed, never on a property edit.
function LayersList() {
  const roots = useDocuments(s => s.order.roots);    // identity preserved on property edits
  return <>{roots.map(id => <LayerRow key={id} id={id} />)}</>;
}
```

`order` keeps its identity across property-only edits, so `LayersList` does not re-render; `layers[id]` gets a new identity only for touched layers, so exactly the touched rows re-render. A 60-layer document with a slider drag re-renders **one** component per frame.

Three supporting rules:

- **Transient subscriptions for anything per-frame.** The viewport reads zoom/pan through `useSession.subscribe(sel, cb)` with no hook and no render. React is not in that path at all.
- **No derived state in the store.** Selectors compute; the store holds facts. Expensive derivations use `useMemo` keyed on the view-model identity, which is stable by construction above.
- **Suspense is not used for document data.** The mirror is always populated (possibly with placeholders during ingest); a panel never suspends mid-edit.

### 7.3 The rule: React never holds pixel data

Stated as an enforceable invariant:

> No value of type `ArrayBuffer`, `SharedArrayBuffer`, `TypedArray`, `ImageData`, or `TileView` may be stored in React state, React context, a Zustand store, or a `useRef` that outlives one frame.

Pixels reach the screen by exactly two routes: the GPU compositor writing to the transferred `OffscreenCanvas` (the document), and `ImageBitmap` handles blitted into small 2D canvases by imperative refs (thumbnails, navigator, histogram — C22). An `ImageBitmap` is an opaque GPU-or-CPU-side handle, not a buffer, and it is `close()`d by the same code that drew it. Enforced by the ESLint rule from §2.2 plus a `tests/unit/no-pixels-in-state.test.ts` that walks the store shapes.

---

## 8. Data flow walkthroughs

Budgets below are **p95 targets on the reference laptop** (Vision §6: 4-core x86-64, integrated GPU, 16 GB, Windows 11). The controlling acceptance criteria are Vision Phase 2: sustained 60 fps with no frame over 33 ms, and median pen-down-to-pixel ≤ 32 ms.

### 8.1 A brush stroke — the latency-critical path

```mermaid
sequenceDiagram
    participant P as Pen
    participant MT as Renderer main<br/>InputRouter + ToolRuntime
    participant OV as Overlay canvas<br/>desynchronized 2D
    participant DW as Document worker<br/>core + GPU
    participant GPU as GPU process

    P->>MT: pointerdown
    MT->>MT: hit test, tool state → Painting
    MT->>DW: BeginStroke {layer, brush, seed}  [streaming]
    MT->>OV: draw brush cursor
    loop every frame (rAF)
        P-->>MT: pointermove (1 dispatched, ~4-16 coalesced)
        MT->>MT: getCoalescedEvents() → InputSample[]
        MT->>MT: smoothing + spacing → dab positions
        MT->>DW: StrokeSamples(Float32Array)  [transfer]
        DW->>DW: dabs → FixedBuffer, SIMD [ADR-015]
        DW->>DW: blit → tiles, Arc::make_mut COW
        DW->>DW: union dirty rects, invalidate mips up
        DW->>DW: composite dirty tiles only
        DW->>GPU: upload changed atlas pages + draw
        GPU-->>DW: present
        DW-->>MT: ChangeNotification {compositeDirty}
    end
    P->>MT: pointerup
    MT->>DW: EndStroke  [atomic, history: entry]
    DW->>DW: commit tiles, one HistoryEntry, revision++
    DW-->>MT: ChangeNotification {history}
```

| Step | Where | Budget (p95) | Notes |
|---|---|---|---|
| 1. `pointerdown` → tool state | main | **0.3 ms** | Pure logic. No core call, no React render. |
| 2. `BeginStroke` post | main → worker | **0.2 ms** | Small structured clone. Phase 0 gate is <2 ms p99 round trip. |
| 3. `getCoalescedEvents()` drain | main | **0.2 ms** | 4–16 samples at 200 Hz. Non-negotiable for stroke quality ([R4 §9](../research/R4-electron-gpu-constraints.md)). |
| 4. Smoothing + spacing → dabs | main | **0.4 ms** | Rule 4(c) puts this in TS. Output is a flat `Float32Array`. |
| 5. `StrokeSamples` transfer | main → worker | **0.1 ms** | Transferred, never cloned ([R4 §3](../research/R4-electron-gpu-constraints.md)). |
| 6. Dab render into `FixedBuffer` | worker (Rust SIMD) | **1.5–3 ms** | Flat, bounded, transient — ADR-015 / Spine A3. Dab cache keyed by `{size, angle, seed, precision}` ([R1 §3.6](../research/R1-photopea-gimp-krita.md)). |
| 7. Blit to tiles + COW | worker | **0.5–2 ms** | `Arc::make_mut` clones only tiles shared with history (04 §5.3) — once per tile per stroke, not per dab. |
| 8. Dirty union + mip invalidate | worker | **0.1 ms** | ~6 hash-set inserts per touched tile (04 §5.4). |
| 9. Composite dirty tiles | worker + GPU | **3–6 ms** | Only tiles in `compositeDirty ∩ viewport`. Layers above the stroke re-blend; nothing else. |
| 10. Upload + draw + present | worker → GPU | **1–2 ms** | Changed 512×512 atlas pages only (Spine A1). |
| 11. `ChangeNotification` | worker → main | **0.1 ms** | Coalesced, one per frame. Does **not** re-render React: the viewport repaints imperatively. |
| **Per-frame total** | | **≤ 12 ms** | Leaves ≥4 ms of the 16.7 ms budget for main-thread overlay and OS compositing. |
| 12. `EndStroke` commit | worker | **2–8 ms** | Happens once, on pointer-up, off the per-frame path. |

**What must happen within one frame:** steps 3–11. What must *not*: any React render, any `structuredClone` of a tile, any history commit, any scratch write (the wash is suspended while a stroke is in flight, 04 §5.6), any invariant validation (deferred to `EndStroke` by `'streaming'` mode, §6.3), and any mip regeneration (invalidate now, rebuild lazily).

**Degradation ladder** when the frame budget is missed twice consecutively: (1) drop to the next mip level for the composite while the stroke continues — Krita's Instant Preview, which has a documented "popping" artifact on stroke end that we accept ([R1 §3.5](../research/R1-photopea-gimp-krita.md)); (2) reduce dab-cache precision one grade; (3) narrow the composited region to the pointer's neighbourhood and repaint the rest on stroke end.

### 8.2 Opening a PSD — progressive, two-pass

```mermaid
sequenceDiagram
    participant U as User
    participant M as Electron main
    participant MT as Renderer main
    participant IO as I/O worker
    participant DW as Document worker

    U->>M: File → Open
    M->>M: showOpenDialog (defaultPath set explicitly)
    M-->>MT: path
    MT->>IO: readFile via preload → main → transfer
    IO-->>MT: header parsed: canvas, colorMode, layer count
    MT->>MT: open a tab, show skeleton UI
    IO->>IO: PASS A — readPsd {skipLayerImageData:true}
    IO->>DW: DocumentSkeleton (tree, blend params, unknownData)
    DW-->>MT: ChangeNotification {structureChanged}
    MT->>MT: Layers panel renders, rows show placeholders
    IO->>DW: composite image (image resource 1057 checked)
    DW->>DW: ingest composite as a temporary display layer
    DW-->>MT: FIRST PAINT
    loop per layer, bottom-first, viewport-intersecting first
        IO->>IO: PASS B — decode layer channels
        IO->>DW: tiles for layer N (transferred)
        DW->>DW: TileStore::write, try_compact, extent union
        DW-->>MT: ChangeNotification {progress, invalidatedLayers:[N]}
    end
    DW->>DW: drop the temporary composite layer
    DW-->>MT: ChangeNotification {revision, complete}
```

| Step | Budget (12-layer 4000×4000, ~120 MB PSD) | Notes |
|---|---|---|
| Dialog → path | user-paced | `defaultPath` must be set explicitly; Electron 43 changed the default to Downloads ([R4 §7](../research/R4-electron-gpu-constraints.md)). |
| Read bytes off disk | **150–400 ms** | Streamed into the I/O worker; never through the V8 heap on the main thread. |
| Pass A (structure only) | **200–450 ms** | `readPsd` is synchronous, hence the dedicated worker ([`07` §7.2](07-File-Formats.md)). |
| Tree → mirror → panel | **20 ms** | One `structureChanged` notification. |
| Composite ingest → **first paint** | **≤ 900 ms** | Only if image resource 1057 says the merged data is real (04 §3.2 `sourceHadRealMergedData`); otherwise skip and paint after the first layers land. |
| Pass B (all layer pixels) | **1.2–2.2 s** | Ordered: layers intersecting the viewport first, then bottom-up. Cancellable. |
| **Total to fully interactive** | **< 3 s** | The Phase 1 acceptance criterion (Vision §6). |

**The streaming strategy in one sentence:** parse structure before pixels, paint the file's own composite immediately, then fill layers in viewport-priority order, emitting one `ChangeNotification` per layer so the UI fills in visibly rather than waiting. The document is *editable* only when Pass B completes; until then the UI shows a determinate progress affordance in the tab and commands that would mutate un-ingested layers are disabled (never queued — queueing them makes failure modes unexplainable).

**Cancellation:** closing the tab during Pass B cancels the ingest job via its `CancellationToken` (§10) and releases every allocated tile. Partial documents are never left in the store.

### 8.3 Dragging an adjustment-layer slider — live preview without history

```mermaid
sequenceDiagram
    participant U as User
    participant PP as PropertiesPanel
    participant CC as CoreClient
    participant DW as Document worker

    U->>PP: pointerdown on Curves slider
    PP->>CC: beginInteraction(doc, 'adjustmentParams')
    CC->>DW: open interaction, snapshot params, pin affected tiles
    DW-->>CC: InteractionId
    loop pointermove, coalesced to one per rAF
        U->>PP: drag
        PP->>PP: local optimistic value → knob position (React, cheap)
        PP->>CC: updateInteraction, fire-and-forget
        CC->>DW: preview batch, history:{kind:'none'}
        DW->>DW: re-evaluate ONLY this layer's op on viewport tiles
        DW-->>PP: ChangeNotification {compositeDirty}
    end
    U->>PP: pointerup
    PP->>CC: commitInteraction(ix, 'Curves')
    CC->>DW: atomic batch, history:{kind:'entry'}
    DW->>DW: ONE HistoryEntry, revision++
    DW-->>PP: BatchAck + ChangeNotification {history}
```

| Step | Budget | Notes |
|---|---|---|
| `beginInteraction` | **≤ 2 ms** | Snapshots the previous `Adjustment` value and pins the affected tiles against eviction (04 §5.5). |
| Knob follows pointer | **< 8 ms** | Local React state. Never waits on the core — the knob must never lag the finger, even if the preview does. |
| Preview recompute | **≤ 40 ms** | Adjustment layers are non-destructive: nothing is written to a tile store. Only the composite for viewport-visible tiles is re-evaluated, at the current mip level. |
| First pixel after a parameter change | **< 100 ms** | Vision Phase 3 acceptance criterion, 60-layer / 20-adjustment document. |
| `commitInteraction` | **≤ 5 ms** | One entry. Not 300. |
| `cancelInteraction` (Esc) | **≤ 5 ms** | Restores the snapshotted params, drops preview caches, no history entry ever existed. |

The key property: **preview batches carry `history: {kind:'none'}` and never bump the undo stack.** The interaction, not the message, is the transactional unit. This same mechanism serves filter dialogs, transform handles, gradient drags, and crop.

### 8.4 Undo of a multi-layer operation

Scenario: the user merged four layers into one, then presses `Ctrl+Z`.

```mermaid
sequenceDiagram
    participant MT as Renderer main
    participant DW as Document worker
    participant H as HistoryLog
    participant TS as TileSystem

    MT->>DW: submit [{op:'Undo'}]  (atomic, history:{kind:'none'})
    DW->>H: pop head entry
    H->>H: read inverse: recreate 4 layers, delete 1, restore tree order
    H->>TS: restore(TileSnapshot) × 4 destination stores
    TS->>TS: swap tile Arc pointers back — O of differing tiles, NO pixel copy
    TS->>TS: invalidate mips above every restored coord
    H->>DW: tree diff applied to the arena; external ULIDs re-bound
    DW->>DW: validateDocument() in debug builds (04 §10)
    DW->>DW: revision++
    DW-->>MT: ChangeNotification {structureChanged:true,<br/>invalidatedLayers:[...5], compositeDirty}
    MT->>MT: mirror rebuild (order identity changes), panel re-render
    DW->>DW: recomposite dirty ∩ viewport, present
```

| Step | Budget | Notes |
|---|---|---|
| Pop + read inverse | **≤ 1 ms** | The entry already holds everything; nothing is recomputed. |
| Restore 4 tile snapshots | **2–10 ms** | O(differing tiles) pointer swaps and refcount decrements. A 512×512 painted region must undo in **< 16 ms and < 5 MB** (Vision Phase 2). |
| Tree diff + id rebinding | **≤ 1 ms** | Keyed on external ULIDs, not arena handles — §9.6. |
| Invariant validation | **≤ 3 ms** debug / 0 release | 04 §10, INV-01..INV-08. |
| Notification + mirror rebuild | **≤ 4 ms** | `structureChanged: true` forces an `order` rebuild; ~60 rows re-render once. |
| Recomposite + present | **4–10 ms** | Restricted to the union of restored bounds ∩ viewport. |
| **Total** | **≤ 30 ms** | Perceived as instant; well inside two frames. |

Note what does *not* happen: no re-parse, no re-render of unaffected layers, no full-document composite, and no pixel copying anywhere. That is the entire payoff of COW tiles (C5).

---

## 9. History & undo architecture

**This section is the authoritative specification for history.** ADR-007. No other document owns it; `02` §4.3 owns the History *panel's* presentation only.

### 9.1 Command log, not snapshots

Three designs were available:

| Design | Undo cost | Memory | Redo | Verdict |
|---|---|---|---|---|
| **Full-image snapshots** | O(1) restore | O(document) **per step** — a 6000×4000 20-layer doc is ~940 MiB *per undo step* (04 §5.8, recomputed at 128²) | free | Absurd. Ten steps exhausts the entire tile budget. |
| **Pure memento** (each object snapshots itself) | O(changed objects) | Better, but a memento of a `PixelLayer` is still its whole tile store, and non-pixel edits still serialise whole subtrees | free | Correct shape, wrong granularity — the memento boundary is the object, and our expensive objects are enormous. |
| **Command log + COW tile snapshots — chosen** | O(tiles actually touched) | O(tiles actually touched) — a 512×512 brush stroke costs ~16 tiles at 128², i.e. **1 MiB** | free (re-apply, or restore the "after" snapshot) | Krita's design, and [R1 §3.3](../research/R1-photopea-gimp-krita.md) calls it "the best design in the survey". |

The decisive property is that **undo and COW are the same mechanism**. When a history entry captures a tile it takes an `Arc<TileData>`, raising `strong_count` above 1, which makes the *next* write to that tile clone it (04 §5.3). Nothing extra is copied or tracked, and the old state stays readable concurrently — which is what lets the compositor read a consistent frame while a stroke writes. A command log additionally gives three things snapshots cannot: a human-readable History panel (each entry has a label because each entry *is* a named operation), the ability to re-apply an operation to a different target (the seam for Actions in Phase 6), and a journal we can persist for crash recovery (§9.6).

### 9.2 `HistoryEntry`

**An entry is op-based and authored — never a document snapshot.** [R7 §2.4](../research/R7-collaborative-design-tools.md) and [R7 §4.1 item 9](../research/R7-collaborative-design-tools.md) state the required shape as `(origin, [inverse patches], [touched ids], [blob hashes])`, and R7 is blunt about the alternative: *"A snapshot-based undo ('restore document state N') is **unimplementable** in multiplayer and is the most common thing that has to be thrown away in a retrofit."* The raster-editor reason to adopt it now is simpler and does not mention multiplayer: **undo memory becomes proportional to the change rather than to the document**, and selective or branching undo (§9.5) becomes expressible instead of requiring a second mechanism.

**This refines ADR-007; it does not overturn it.** ADR-007 rejected full-image snapshots and chose a command log with COW tile snapshots, and that decision stands in full: the log is still a log, the COW tile snapshots still exist, undo still costs O(touched tiles), and `Arc::strong_count` is still the refcount (C5). What changes is the *representation of the non-pixel delta* — an ordered patch list (ADR-032) rather than an opaque `TreeDelta` — and the *reference to pixel state* — a content hash (ADR-031) rather than a positional description. ADR-007's arithmetic, its Krita citation and its "undo and COW are the same mechanism" argument are untouched.

```rust
pub struct HistoryEntry {
    pub id: HistoryEntryId,               // ULID — stable across save/reload
    pub label: String,                    // "Brush Tool", "Curves", "Merge Layers"
    pub kind: EntryKind,                  // Pixel | Structure | Property | Selection | Meta
    pub created_at: u64,                  // ms since epoch

    // ---- the four fields R7 §4.1 item 9 requires -------------------------
    /// WHO. User gesture, script, plugin, migration. Carried on every command
    /// (§6.3 rule 4). Free now; the thing that makes per-author undo possible
    /// at all if it is ever needed, and the thing that makes the History panel
    /// able to say what produced a step today.
    pub origin: Origin,
    /// WHAT, inverted. Applied in order to undo. The forward list is
    /// `commands` below; the inverse is patches, not commands, because a
    /// patch's inverse is always exactly expressible and a rich command's is
    /// not (ADR-032).
    pub inverse: Vec<Patch>,              // §6.4
    /// WHICH NODES. Keyed on `LayerId` — the ULID (04 §2.3, ADR-029), never on
    /// an arena handle. See §9.6.
    pub touched: Vec<LayerId>,
    /// WHICH PIXELS. Content hashes into the PixelStore (04 §9.4, ADR-031),
    /// not "the previous state of layer at position 3". The COW TileSnapshots
    /// below are what hold those payloads alive; the hashes are how the entry
    /// names them across a save and reload.
    pub blobs: Vec<ContentHash>,

    // ---- ADR-007's machinery, unchanged ---------------------------------
    /// The forward, human-meaningful record. Re-applied to redo; carries the
    /// label's meaning and is what `Edit > Fade` and Actions read.
    pub commands: Vec<Command>,
    /// Pixel state captured BEFORE the entry, per touched store. COW — no pixel copy.
    pub before: Vec<TileSnapshot>,        // 04 §5.3
    /// Present only when the inverse is not derivable (destructive filters, flatten).
    pub after: Option<Vec<TileSnapshot>>,
    /// Union of dirtied regions, for cheap invalidation on undo/redo.
    pub dirty: Vec<(LayerId, DocRect)>,
    /// Coalescing key. `None` closes the entry immediately.
    pub coalesce: Option<CoalesceKey>,
    /// Bytes uniquely retained by this entry — see §9.4.
    pub retained_bytes: u64,
    pub revision_before: u64,
    pub revision_after: u64,
}

pub trait Invertible {
    fn apply(&self, doc: &mut Document, ctx: &mut ApplyCtx) -> Result<(), CoreError>;
    fn invert(&self, doc: &Document) -> Result<Box<dyn Invertible>, CoreError>;
    /// True when `invert` needs an `after` snapshot to be recoverable.
    fn is_lossy(&self) -> bool { false }
}
```

`TreeDelta` is retired: it was an opaque per-entry encoding of "what happened to the tree," and `Vec<Patch>` is the same information in the vocabulary the change feed, the mirror and the plugin API already speak. One representation, four consumers.

An entry retains: the origin, the inverse patch list, the touched ids, the blob hashes, the forward commands, the *before* tile snapshots for every store it wrote, and the dirty regions. It does **not** retain: composited output, mip levels (regenerable), thumbnails, or the document tree itself.

### 9.3 Coalescing rules

Without coalescing a 400-dab stroke is 400 entries and the History panel is useless.

| Interaction | Rule | Key |
|---|---|---|
| **Brush / eraser / clone stroke** | The whole stroke, pointer-down to pointer-up, is **one** entry. The `'streaming'` batches carry `history:{kind:'none'}`; `EndStroke` writes the entry. | n/a — bounded by the interaction |
| **Slider / numeric drag** | One entry per interaction (`beginInteraction`…`commitInteraction`), §8.3. | n/a |
| **Repeated discrete nudges** (arrow-key move) | Coalesce while the same key is held **and** ≤ 500 ms elapsed since the last, **and** the target set is identical. | `move:{layerSet}` |
| **Text typing** | Coalesce on a **1200 ms idle timer**, and force-break on: caret jump, selection change, style change, blur, or 200 characters. | `text:{layerId}` |
| **Sequential same-property edits** from the panel (e.g. opacity typed twice) | Coalesce within 800 ms if the property path and target are identical. | `prop:{layerId}:{path}` |
| **Structural ops** (add, delete, reorder, group, merge) | **Never coalesce.** Always their own entry. | `None` |
| **Selection changes** | Own entry; coalesce only within a single marquee drag. | `sel` |

Coalescing merges the *commands* and extends the dirty union, but keeps the **original `before` snapshot** — that is what makes "undo the whole stroke" a single O(touched tiles) restore. Merging is refused if it would push `retained_bytes` past 25% of the history budget; the entry closes and a new one opens instead, so one pathological operation cannot eat the whole log.

### 9.4 Memory accounting and the byte budget

```rust
pub struct HistoryBudget {
    pub max_bytes: u64,        // desktop 512 MiB, iPad 128 MiB  [INFERRED]
    pub max_entries: usize,    // 200 desktop, 60 iPad — a UX cap, not a memory one
    pub used_bytes: u64,       // sum of retained_bytes over live entries
}
```

**Accounting rule:** an entry is charged for the `TileData` payloads that **only** it keeps alive — that is, tiles whose `Arc::strong_count` would drop to zero if the entry were dropped. Charging every referenced tile would wildly over-report immediately after a layer duplication, exactly as 04 §5.5 notes for the tile cache. `retained_bytes` is recomputed lazily when the budget is queried, not on every write.

Defaults **[INFERRED]** — no research source fixes a history budget. They are chosen to sit *inside* the tile-cache budget of C3 (1 GiB desktop / 400 MiB iPad) rather than beside it, because history tiles and live tiles are the same allocations. The combined ceiling is the `MemoryBroker` grant (§5.1); history is capped at 50% of it on desktop and 32% on iPad, so a long session cannot starve the working set.

**Eviction:** when `used_bytes > max_bytes` or `entries > max_entries`, drop the **oldest** entry, releasing its `Arc`s. Dropping is O(entries in that snapshot) refcount decrements. Pinned entries are never evicted: the entry that is the current **History Brush source**, the entry immediately below the current head (so one undo is always available), and any entry marked as a user snapshot (§9.5).

**What "you can't undo further" means to the user.** The History panel shows an explicit, non-scary boundary marker at the top of the list: *"Earlier steps discarded — history limit reached (512 MB)."* It is a row, not a toast, so it stays visible and explains itself. `Ctrl+Z` at the boundary is a no-op with a one-shot inline hint, never a beep and never a silent nothing. Preferences expose the byte budget and the entry cap with the current usage shown live, so a user who wants 200 steps of a 30-layer document can pay for it knowingly. Per `02` P7: honest degradation, stated in place.

### 9.5 Snapshots, non-linear history, History Brush — and what ships when

```mermaid
graph LR
    subgraph Log["Command log (linear spine)"]
        E0["Open"] --> E1["Brush"] --> E2["Curves"] --> E3["Merge"] --> H(("head"))
    end
    subgraph Snaps["User snapshots — pinned, never evicted"]
        S1["Snapshot 1<br/>TileSnapshot set + tree"]
    end
    subgraph Branch["Non-linear branch — Phase 4"]
        B1["Levels"] --> B2["Blur"]
    end
    HB["History Brush source<br/>points at ONE entry or snapshot"]

    E1 -.->|"created from"| S1
    E2 -.->|"redo discarded here<br/>becomes a branch"| B1
    HB -.-> S1

    style Log fill:#1f2937,color:#fff
    style Branch stroke-dasharray: 4 4
```

| Feature | Design | Ships |
|---|---|---|
| Linear undo/redo | The command log above | **Phase 1** |
| Coalescing | §9.3 | **Phase 2** |
| Byte budget + eviction + boundary UI | §9.4 | **Phase 2** |
| **Snapshots** | A named, pinned `HistoryEntry` carrying a full `TileSnapshot` set for every store plus the tree. Costs refcounts, not pixels; a snapshot of a 940 MiB document costs ~a few hundred KiB of index until divergence. | **Phase 3** |
| **History Brush** | Paints from a designated source entry/snapshot. Implemented as a read from that entry's `TileSnapshot` composited through the brush — no new storage mechanism. Requires snapshots. | **Phase 4** |
| **Non-linear history** (branches) | Redo-past-a-new-edit preserves the discarded tail as a branch instead of dropping it. Cheap in storage, expensive in UI. `02` OQ-02-05 questions whether the branch UI should ship at all. | **Phase 4, gated on OQ-02-05** |
| Journal-backed crash recovery | §9.6 | **Phase 3** |

Honest note: **snapshots and the History Brush are the same feature wearing two hats**, and neither is hard once §9.1 exists. Non-linear history is the opposite — trivial in the data model, and a genuinely difficult UI that Photoshop itself does not attempt. Do not build the branch UI before the fidelity gate.

### 9.6 Save, reload, and the arena-handle problem

`04-Document-Model.md` OQ-04-13 raised this precisely: the Rust `LayerId` *was* `{index, generation}` into a generational arena (04 §3.5), and **on load the arena is rebuilt densely, so generations reset**. A history entry captured before a save-and-reload would hold stale handles that either fail or, worse, silently alias a recycled slot.

**Ruling — history keys on stable ULIDs, never on arena handles.** This section made that ruling for history in isolation; **ADR-029 has since generalised it to the whole system and closed OQ-04-13 at its root.** The ULID *is* `LayerId` in both languages now, the arena handle is renamed `LayerHandle` and is barred from every reference that outlives the process, and `ExternalLayerId` is retired as a separate name. The consequences below are unchanged in substance; only the names are:

- `HistoryEntry.touched`, `HistoryEntry.inverse` and `HistoryEntry.dirty` are keyed on `LayerId` — the ULID (04 §2.3) — and never on a `LayerHandle`.
- `TileSnapshot` already keys on `TileStoreId`, which is persisted verbatim in `manifest.json` (04 §9.3), so pixel snapshots are unaffected. `HistoryEntry.blobs` additionally names the payloads by content hash (04 §9.4, ADR-031), which is what makes an entry's pixel references meaningful across a save and reload rather than only within a session.
- Resolution `LayerId → LayerHandle` happens at *apply* time through `LayerArena`'s index map, so a rebuilt arena is transparent.
- A history entry referencing a `LayerId` that no longer exists is a hard error (`InvariantViolation`), not a silent skip. This is what makes the failure loud in tests instead of quiet in production.

**Persistence.** `history.json` in the `.psy` archive (04 §9.2) is **optional and off by default**: it stores the command log and the inverse patch lists, and the `before` tile snapshots survive only because tile payloads are content-addressed and deduplicated in the archive (04 §9.4) — an undo snapshot sharing 99% of a layer's tiles writes 1% of the bytes. Loading a `.psy` with history restores an undoable session; loading one without starts the log at "Open".

**Crash recovery** uses the same log written incrementally to scratch: every committed entry appends `{entryId, origin, commands, inverse, ScratchRefs}` to a journal, fsync-batched every 2 s or 32 entries. After a poison event (§6.6) or a process kill, `WorkerHost` replays the journal onto the last clean checkpoint. This is also what makes the WebKit content-process death on iPad survivable rather than catastrophic (§15).

---

## 10. Job scheduling & concurrency

The scheduler decides what to compute when. It is modelled on Krita's stroke/update scheduler, which [R1 §3.5, §3.8](../research/R1-photopea-gimp-krita.md) identifies as the reason Krita stays responsive, and on GIMP's chunked projection ([R1 §2.3](../research/R1-photopea-gimp-krita.md)) for its adaptive slicing.

### 10.1 Priority tiers

| Tier | Value | What | Preemptible | Deadline |
|---|---|---|---|---|
| **Interactive** | 0 | Stroke dabs, transform handles, live filter preview, hit tests | No | current frame |
| **Viewport** | 1 | Composite + upload for tiles intersecting the visible viewport at the current mip level | Yes | current frame, best effort |
| **Prefetch** | 2 | One-tile apron around the viewport; the mip level above and below the current one; layer thumbnails | Yes | ≤ 500 ms |
| **Background** | 3 | Mip regeneration, tight-bounds scans, histogram, `.psy` autosave, PSD Pass-B ingest | Yes | none |
| **Idle** | 4 | The scratch "wash" (04 §5.6), scratch compaction, cache defragmentation | Yes | none, suspended during a stroke |

**The balancing ratio.** Krita's single most important knob is `ratio = stroke jobs / update jobs`; below 1.0 the scheduler favours canvas refresh over dab throughput ([R1 §3.5](../research/R1-photopea-gimp-krita.md)). We adopt it verbatim as `Scheduler::responsiveness_ratio`, default **0.8** (favour refresh slightly), exposed in Preferences as a three-position "Painting feel: Smooth / Balanced / Responsive" control **[INFERRED]** — the mapping to numeric values is ours; the mechanism is Krita's.

### 10.2 Types

```rust
pub struct Job {
    pub id: JobId,
    pub kind: JobKind,
    pub priority: JobPriority,
    pub sequentiality: Sequentiality,
    pub document: DocumentId,
    /// Monotonic per-document counter. A job whose epoch < current is DEAD ON ARRIVAL.
    pub epoch: u64,
    /// Region this job produces. Used for supersession and for viewport intersection.
    pub extent: Option<DocRect>,
    pub token: CancellationToken,
    /// Scheduler's slice estimate, updated from a 3-sample sliding window of actuals.
    pub estimate_ms: f32,
    pub deadline: Option<Instant>,
}

#[derive(Copy, Clone, PartialEq, Eq, PartialOrd, Ord)]
#[repr(u8)]
pub enum JobPriority { Interactive = 0, Viewport = 1, Prefetch = 2, Background = 3, Idle = 4 }

/// Krita's concurrency contract, adopted directly (R1 §3.5).
pub enum Sequentiality {
    /// May run in parallel with anything.
    Concurrent,
    /// Runs alone with respect to other Sequential jobs on the same document.
    Sequential,
    /// All previously queued jobs complete before this starts; nothing starts until it ends.
    Barrier,
    /// Concurrent, but at most one instance of this JobKind at a time.
    UniquelyConcurrent,
}

#[derive(Clone)]
pub struct CancellationToken(Arc<AtomicU32>);   // 0 = live, 1 = cancelled, 2 = superseded

impl CancellationToken {
    pub fn is_cancelled(&self) -> bool { self.0.load(Ordering::Relaxed) != 0 }
    pub fn cancel(&self) { self.0.store(1, Ordering::Release) }
    pub fn supersede(&self) { self.0.store(2, Ordering::Release) }
    /// Call at every tile boundary. Cheap: one relaxed atomic load.
    pub fn check(&self) -> Result<(), CoreError> {
        if self.is_cancelled() { Err(CoreError::cancelled()) } else { Ok(()) }
    }
}
```

```ts
// The TS mirror, for jobs the UI can observe or cancel.
export const enum JobPriority { Interactive = 0, Viewport = 1, Prefetch = 2, Background = 3, Idle = 4 }
export interface JobStatus {
  readonly id: JobId; readonly kind: string; readonly priority: JobPriority;
  readonly progress: number;      // 0..1, -1 when indeterminate
  readonly cancellable: boolean;
}
```

### 10.3 Cancellation

**A tile job for a viewport you have scrolled past must die, and it must die cheaply.**

- `setViewport()` bumps the document's **epoch**. Every queued job with a lower epoch and priority ≥ `Viewport` is dropped from the queue without running. Every *running* such job has `supersede()` called on its token.
- Every job body calls `token.check()?` at each tile boundary — one relaxed atomic load per 128×128 tile, which is free relative to the tile's own cost.
- Cancellation is **cooperative and never partial-visible**: a cancelled job discards its output rather than publishing half of it. Because outputs are per-tile and tiles are atomic units, "discard" means "do not commit the tile", which costs nothing.
- Cancelled jobs never surface as errors (§6.6).
- `Interactive` jobs are never cancelled by epoch — only by an explicit `EndStroke`/`cancelInteraction`.

### 10.4 Backpressure and the "never block the canvas" rule

`02` P2: *"Never block the canvas. No operation owns the whole application."* Mechanically:

| Pressure | Mechanism |
|---|---|
| Command batches arriving faster than they can be applied | `CoreClient` maintains **one** open batch per document; new commands merge into it rather than queueing (§6.3). The queue depth to the worker is therefore ≤ 2 by construction. |
| Dirty rects accumulating faster than compositing | Rects are unioned and tile-snapped on arrival. The dirty set is bounded by the tile count of the document, and re-dirtying an already-dirty tile is free. |
| Filter/ingest jobs saturating the pool | Bounded queue per tier (32 Viewport, 128 Prefetch, unbounded Background). Overflow at `Prefetch` **drops the oldest**, because prefetch is by definition speculative. |
| A single job exceeding the frame slice | **Adaptive chunking**, GIMP's design: maintain a 3-sample sliding window of achieved throughput and size the next chunk so each slice costs ~4 ms on the document worker (GIMP targets ~66 ms on the *main* thread; we are stricter because we are on the present path). |
| Memory pressure | `MemoryBroker` (C08) lowers the grant; `TileCache` evicts; the scheduler suspends `Idle` and `Background` tiers until the grant is met. |
| No-COI mode | The filter pool does not exist; all pixel work runs on the document worker in ≤ 4 ms slices. Throughput drops; responsiveness does not. |

**The hard rule, enforced in debug builds by an assertion:** no job at any tier may occupy the document worker for more than **8 ms** in one slice. Violating it is a bug in the job, not a tuning problem.

---

## 11. Plugin & extension architecture — design for, build later

Spine §0 lists "plugin marketplace" as an explicit non-goal, and `00-Vision-and-Scope.md` scopes a **sandboxed script API to Phase 6**. This section therefore specifies **seams, not implementations**. The rule that makes the seams real: **every built-in filter, tool, format and panel registers through the same registry a plugin would use.** A seam that only third parties travel is a seam that is already broken.

### 11.1 The four registries

```ts
// packages/core-bindings/src/registry.ts — Phase 1 shape, Phase 6 opening
export interface FilterDescriptor {
  readonly id: `${string}.${string}`;        // 'psyclone.gaussianBlur' | 'acme.halftone'
  readonly label: string;
  readonly params: ParamSchema;              // drives the auto-generated UI (02 §5.2)
  readonly capabilities: readonly ('gpu' | 'cpu' | 'preview' | 'tiled')[];
  /** Kernel identity resolved by the core; a plugin supplies a WGSL/GLSL pair or a WASM export. */
  readonly kernel: KernelRef;
}

export interface ToolDescriptor {
  readonly id: string;
  readonly label: string; readonly icon: IconRef; readonly cursor: CursorSpec;
  readonly options: OptionSchema;            // 02 §5.2
  /** State machine factory. Receives input samples, emits CommandBatches. */
  readonly create: (ctx: ToolContext) => ToolSession;
}

export interface FormatDescriptor {
  readonly id: string;
  readonly extensions: readonly string[]; readonly mime: readonly string[];
  readonly caps: { read: boolean; write: boolean; layers: boolean; maxBitDepth: 8 | 16 | 32 };
  readonly sniff: (head: Uint8Array) => boolean;
  readonly read?: (src: ByteSource, sink: IngestSink) => Promise<void>;
  readonly write?: (doc: DocumentId, dst: ByteSink, opts: unknown) => Promise<void>;
}

export interface PanelDescriptor {
  readonly id: string; readonly title: string;
  readonly defaultDock: DockSlot; readonly minSize: { w: number; h: number };
  readonly render: (host: PanelHostApi) => void;   // NOT a React component — see below
}

export interface Registries {
  filters: Registry<FilterDescriptor>;
  tools:   Registry<ToolDescriptor>;
  formats: Registry<FormatDescriptor>;
  panels:  Registry<PanelDescriptor>;
}
```

Four seam properties that must hold from Phase 1, or Phase 6 becomes a rewrite:

1. **Ids are namespaced strings** (`vendor.name`), never enum members. An enum in a shipped signature cannot be extended by a plugin.
2. **Parameters are declared as data** (`ParamSchema`, `OptionSchema`), never as bespoke React forms. The Properties panel and the options bar *generate* their UI from the schema — which is already required by `02` §5.2 for searchability, so it costs nothing extra.
3. **`PanelDescriptor.render` receives a host API, not a React tree.** Built-in panels use a thin React adapter over that API. This keeps React out of the plugin contract, so a Phase 6 sandbox does not have to marshal a component tree across a process boundary.
4. **Formats stream through `IngestSink`**, the same interface the PSD importer uses (§8.2). A plugin format cannot hand us a decoded 4 GiB buffer, because no format can.

### 11.2 Sandboxing posture (Phase 6)

| Aspect | Position |
|---|---|
| Language | TypeScript/JavaScript, plus WASM modules for filter kernels |
| Isolation, desktop | A dedicated `utilityProcess` per plugin host, **no** Node integration, communicating over `MessagePortMain` with the same `CommandBatch` protocol the UI uses |
| Isolation, iPad | A `Worker` with no DOM access; same protocol |
| Filesystem / network | **Denied by default.** Access only via explicit, user-granted, per-plugin capabilities brokered by `PlatformServices`. Vision's Phase 6 criterion is literally that the script API cannot read the filesystem or open a socket without a granted capability. |
| GPU | No direct device access ever. Plugins declare kernels; the core dispatches them. |
| Distribution | Local install from a file. **No marketplace, no registry, no signing infrastructure** — Spine §0. |
| Compatibility | Plugins target the `PROTOCOL_VERSION` major (§6.7). We promise nothing across a major. |

**Do not build any of this before Phase 6.** What Phase 1–5 must do is register every built-in through the registries above and keep the four seam properties honest. `tests/unit/registry-seams.test.ts` asserts that no built-in bypasses a registry.

---

## 12. Cross-platform strategy

### 12.1 What is genuinely shared

| Component | Electron (Win/macOS/Linux) | iPadOS (Capacitor/WKWebView) | Shared? |
|---|---|---|---|
| `psyclone-core` (Rust) | WASM + optional napi addon | WASM only | **100% — same source, same crate** |
| `@psyclone/ui` React app | yes | yes, with touch layout variants (`02` §13) | **~85%** — layout and gestures differ, components do not |
| `@psyclone/gpu` | WebGPU / WebGL2 | WebGPU (Safari 26+, and it reaches WKWebView — [R6 §3.5](../research/R6-cross-platform-strategy.md)) | **~95%** |
| `@psyclone/core-bindings` | yes | yes | **100%** |
| Scratch store | `NodeFsScratch` via napi, else `OpfsScratch` | `OpfsScratch` | trait shared, impls differ (C4) |
| Shell | Electron main + preload | Capacitor host + Swift plugins | **0% — by design** |
| Menus | native `Menu` | in-app menu bar / radial (`02` §13.3) | 0% |
| Tile budget | 1 GiB grant | **400 MiB, not user-raisable** (C3) | policy differs, mechanism shared |
| Input | Pointer Events + `getCoalescedEvents()` | `Touch.force`, `altitudeAngle`/`azimuthAngle`, coalesced events (Safari 18.2+) | state machines shared, sample adapters differ |

```mermaid
graph TB
    subgraph Shared["Shared — one source of truth"]
        CORE["psyclone-core (Rust)"]
        UI["@psyclone/ui + ui-state + core-bindings + gpu"]
    end
    subgraph Desk["Electron shell"]
        EM["main + preload"]
        EPS["ElectronPlatformServices"]
        NAPI["psyclone-napi in utilityProcess"]
    end
    subgraph Pad["iPadOS shell — Phase 5"]
        CAP["Capacitor host app"]
        CPS["CapacitorPlatformServices"]
    end
    subgraph Esc["Escape hatch — ADR-011, only if triggered"]
        SW["SwiftUI shell"]
        XCF["psyclone-uniffi → XCFramework"]
    end

    EPS --> UI
    CPS --> UI
    UI --> CORE
    EM --> EPS
    CAP --> CPS
    NAPI -.-> CORE
    SW --> XCF --> CORE

    style Shared fill:#1f2937,color:#fff
    style Esc stroke-dasharray: 4 4
```

### 12.2 `PlatformServices`

The complete per-shell surface. If a capability is not in this interface, the UI cannot use it.

```ts
// packages/platform/src/PlatformServices.ts
export interface PlatformServices {
  readonly platform: 'win32' | 'darwin' | 'linux' | 'ipados';
  readonly caps: PlatformCaps;

  files: {
    openDialog(req: OpenDialogRequest): Promise<readonly FileRef[]>;
    saveDialog(req: SaveDialogRequest): Promise<FileRef | null>;
    read(ref: FileRef): Promise<ReadableStream<Uint8Array>>;
    write(ref: FileRef, data: ReadableStream<Uint8Array>): Promise<void>;
    /** macOS security-scoped bookmark / iOS bookmark data. Opaque, persistable. */
    bookmark(ref: FileRef): Promise<string | null>;
    resolveBookmark(token: string): Promise<FileRef | null>;
    recent: { add(ref: FileRef): void; list(): Promise<readonly FileRef[]>; clear(): void };
  };

  menus: {
    setApplicationMenu(spec: MenuSpec): void;
    setItemState(id: string, s: Partial<MenuItemState>): void;   // mutate, never rebuild
    popup(spec: MenuSpec, at: ViewPoint): Promise<string | null>;
  };

  clipboard: {
    readImage(): Promise<ImageBitmap | null>;
    writeImage(bmp: ImageBitmap): Promise<void>;
    readText(): Promise<string>;
    writeText(t: string): Promise<void>;
    /** Native flavours we round-trip verbatim where the OS allows (e.g. PNG + PSD on macOS). */
    readRaw(mime: string): Promise<Uint8Array | null>;
  };

  scratch: {
    root(): Promise<ScratchRoot>;            // 'opfs' | 'nodefs' + a base handle
    quotaBytes(): Promise<number>;
    onPressure(cb: (level: 'none' | 'moderate' | 'critical') => void): Unsubscribe;
  };

  display: {
    list(): Promise<readonly DisplayInfo[]>;   // id, bounds, scaleFactor, colorSpace, hdr
    current(): Promise<DisplayInfo>;
    onChange(cb: (d: DisplayInfo) => void): Unsubscribe;   // DPR / display-drag / metrics
  };

  shell: {
    setTitle(t: string): void;
    setDocumentEdited(edited: boolean): void;   // macOS dot, Windows title asterisk
    startDrag(ref: FileRef, icon: ImageBitmap): void;
    revealInFileManager(ref: FileRef): void;
    openExternal(url: string): Promise<void>;
  };
}

export interface PlatformCaps {
  readonly nativeMenus: boolean;       // true: Electron. false: iPadOS in-app menu bar
  readonly multiWindow: boolean;
  readonly nativeAddon: boolean;
  readonly fileSystemAccess: 'full' | 'scoped';
  readonly maxTileCacheBytes: number;  // 400 MiB hard on iPadOS (C3)
  readonly stylus: 'pointer-events' | 'touch-force';
}
```

| Method group | Electron impl | Capacitor impl |
|---|---|---|
| `files.*` | `dialog.showOpenDialog` / `showSaveDialog` + Node `fs` streams via preload; `securityScopedBookmarks` on macOS | `UIDocumentPickerViewController` through a Capacitor plugin; iOS bookmark data; OPFS for app-local |
| `menus.*` | `Menu.setApplicationMenu`, per-item property mutation ([R4 §2](../research/R4-electron-gpu-constraints.md)) | In-app React menu bar; `caps.nativeMenus === false`; long-press radial (`02` §13.3) |
| `clipboard.*` | `clipboard` API in **preload only** — renderer `clipboard` is deprecated since Electron 40 | `UIPasteboard` via plugin; PNG + native image flavours only |
| `scratch.*` | `NodeFsScratch` in the utility process where available, else `OpfsScratch` | `OpfsScratch`, always; `onPressure` bridged from `UIApplication` memory warnings |
| `display.*` | `screen.getAllDisplays()`, `display-metrics-changed` | `window.screen` + `visualViewport`; `matchMedia('(dynamic-range: high)')` |
| `shell.startDrag` | `webContents.startDrag` — file must exist on disk first ([R4 §7](../research/R4-electron-gpu-constraints.md)) | Not supported; `caps` reports it |

### 12.3 The native-SwiftUI escape hatch (ADR-011)

The `psyclone-uniffi` crate and the XCFramework build exist from Phase 0 as a **CI target that must keep compiling**, even though nothing consumes it. That is the whole insurance policy: if the crate stops building for iOS, we find out in a day rather than in month 18.

**What would trigger pulling it:**

| Trigger | Threshold | Evidence to collect first |
|---|---|---|
| Pen latency unacceptable | Median pen-down-to-pixel > 60 ms on the reference iPad after the Phase 5 optimisation pass. Web canvas on iPad cannot reach PencilKit's ~9 ms ([R6 §3.8](../research/R6-cross-platform-strategy.md)) and we know it; 60 ms is where "laggy but usable" becomes "unusable". | Instrumented latency histogram on real hardware, not a simulator |
| Content-process death | Any content-process termination in the 30-minute soak at a 400 MiB working set — Phase 5's stated criterion is **zero** | Crash logs + memory-pressure trace |
| WKWebView WebGPU regression | WebGPU disabled or degraded in WKWebView on a shipping iPadOS | gpuweb status + on-device check |
| App Review rejection | A rejection citing 2.5.6 or 2.5.2 that survives appeal | The rejection text |

**What it costs:** [R6 §6](../research/R6-cross-platform-strategy.md) estimates a SwiftUI shell over the same Rust core at **2–4 months**, not a rewrite — because the core, the tile system, the compositor, the history log and the codecs all come along unchanged. What does *not* come along is `@psyclone/ui`: every panel would be rebuilt in SwiftUI. That is the honest cost, and it is why the hatch is a hatch and not a plan.

---

## 13. Build & release pipeline

### 13.1 The dev loop

`pnpm dev` runs three watchers in parallel through Turborepo:

| Watcher | Trigger | Latency | Effect |
|---|---|---|---|
| `electron-vite dev` | any `.ts`/`.tsx` under `packages/ui`, `ui-state`, `core-bindings`, `gpu` | **< 300 ms** | React Fast Refresh; component state preserved; no document reload |
| `electron-vite` main watcher | `apps/desktop/src/main/**` | ~1.5 s | Main process restarts; renderers reload |
| `cargo watch` → `build:wasm:fast` | any `crates/**` | **5–15 s** | New `.wasm` written into `packages/core-bindings/wasm`; the document worker is torn down and respawned; **the React tree is not remounted** |

Four things keep the Rust loop tolerable. (1) **The `dev-fast` profile** (§3.4) — `opt-level = 1`, incremental, no LTO; full `--release` wasm builds take minutes and are for CI and benchmarks only. (2) **The wasm artifact is loaded at runtime**, not bundled, so a Rust rebuild never invalidates the Vite module graph. (3) **Worker-level hot swap** — `WorkerHost.reloadCore()` (the supervisor role inside C27) serialises the open document through the same `.psy` writer used for autosave, respawns the worker with the new module, and reloads, so document state survives a Rust rebuild. This is the highest-value dev tooling in the project and belongs in Phase 0. (4) **`cargo check` on save, `cargo build` only on the watcher**, so type errors surface in under a second without paying codegen.

`pnpm dev:wasm` alone plus `vitest --ui` is the fast loop for core work; most core changes need no browser at all.

### 13.2 CI matrix

| Job | Runner | Runs on | Gate |
|---|---|---|---|
| `lint` (eslint + boundaries + depcruise + clippy + fmt) | ubuntu | every PR | blocking |
| `typecheck` | ubuntu | every PR | blocking |
| `test:rust` (core unit + property tests) | ubuntu, windows, macos-14 (arm64) | every PR | blocking |
| `test:unit` (vitest) | ubuntu | every PR | blocking |
| `build:wasm` (release) + size report | ubuntu | every PR | blocking; **size budget: 4 MB gzipped**, regression >5% fails |
| `build:napi` × 6 targets | ubuntu (x64 + arm64 cross), windows (x64, arm64), macos-14 (x64, arm64) | every PR | blocking |
| `test:golden` (blend/composite reference images) | ubuntu + windows (GPU-enabled runner) | every PR | blocking — `10-Testing-Strategy.md` owns tolerances |
| `test:e2e` (Playwright + Electron) | ubuntu, windows, macos-14 | main + release branches | blocking on main |
| `test:fidelity` (200-file PSD corpus) | ubuntu | nightly + release | blocking for release (Phase 4 gate) |
| `bench` (criterion, tracked over time) | dedicated self-hosted | **every merge to main** | **blocking** — fails on p50 regression >10%, p95 >20%, or any B.1 hard-budget violation; `08` B.4.6 owns the bands and the `noisy` allowlist |
| `build:xcframework` | macos-14 | every PR | **blocking — the escape hatch must keep compiling** (§12.3) |
| `package` + sign + notarize | per-OS | tags only | blocking |

> **Changed 2026-08-06.** This table previously listed `bench` as *nightly, reports, non-blocking*. [`08` B.4.6](08-Performance-and-Tech-Decisions.md) specifies it as a **blocking gate on every merge to main**, and `08` owns performance — so this row now defers to it (`10`'s OQ-10-13, closed as a doc fix). `08` remains the authority for the regression bands; this table only records where the job runs.

Electron majors ship every 8 weeks with only the latest three supported ([R4 §1](../research/R4-electron-gpu-constraints.md)). A scheduled weekly job opens an Electron-bump PR automatically and runs the full matrix against it, so the treadmill is a review task rather than an emergency.

### 13.3 Artifacts and signing

| Platform | Artifacts | Signing | Auto-update |
|---|---|---|---|
| **Windows** (primary) | NSIS installer (x64, arm64), `.blockmap` for differential updates | **Azure Artifact Signing** ~$120/yr — no HSM dongle, CI-friendly, and EV's SmartScreen advantage disappeared in 2024 ([R4 §7](../research/R4-electron-gpu-constraints.md)) | electron-updater, NSIS differential |
| **macOS** | DMG per arch (arm64, x64) — **not** universal, which roughly doubles the binary | Developer ID + hardened runtime + notarization. **Not** Mac App Store: the sandbox disables `crashReporter` *and* `autoUpdater` ([R4 §7](../research/R4-electron-gpu-constraints.md)) | electron-updater; assume full-size downloads (mac delta support is weak) |
| **Linux** | AppImage (primary), deb, rpm, Flatpak | none required; Flatpak repo signed | electron-updater on AppImage/deb/rpm |
| **iPadOS** (Phase 5) | `.ipa` via Xcode Cloud or local archive | Apple Distribution + App Store | App Store |

Expect **~250–400 MB installed** and **100–200 MB downloads**; the Electron framework alone is ~116–138 MB before a line of our code ([R4 §8](../research/R4-electron-gpu-constraints.md)). ASAR integrity validation is enabled via the `EnableEmbeddedAsarIntegrityValidation` + `OnlyLoadAppFromAsar` fuses.

Release channels: `stable`, `beta`, `nightly`, selectable in Preferences, with staged rollout percentages on `stable`.

---

## 14. Observability

### 14.1 Structured logging

One log model across Rust and TypeScript. Rust uses `tracing` with a custom `Layer` that emits records into a ring buffer in WASM memory; `@psyclone/core-bindings` drains it on a 250 ms timer and merges it into the TS logger's stream, so a single chronological log covers both languages.

```ts
export interface LogRecord {
  readonly t: number;                       // ms since app start, monotonic
  readonly level: 'trace' | 'debug' | 'info' | 'warn' | 'error';
  readonly src: 'main' | 'renderer' | 'worker' | 'core' | 'gpu' | 'native';
  readonly scope: string;                   // 'tiles.cache', 'psd.reader', 'gpu.present'
  readonly msg: string;
  readonly fields?: Readonly<Record<string, string | number | boolean>>;
  readonly docId?: DocumentId;
}
```

Rules: **no user content in logs, ever** — no filenames (a stable hash instead), no layer names, no text-layer contents, no clipboard data. Levels default to `info`; a per-scope override is settable at runtime from the Diagnostics panel without a restart. Logs go to a rotating file (5 × 8 MB) under the OS log directory and to a 5 000-record in-memory ring the user can export as a single file with one click.

### 14.2 The performance HUD

Toggled with `Ctrl/⌘+Alt+P`, off by default, no measurable cost when off (counters are updated regardless — they are atomics — but nothing is formatted or rendered).

| Metric | Source | Warning threshold |
|---|---|---|
| Frame time (ms) + a 120-frame sparkline | `PresentPipeline` | any frame > 33 ms (Vision Phase 2) |
| CPU frame breakdown: input / dabs / composite / upload / present | `tracing` spans | composite > 8 ms |
| Tile cache: resident MB / budget MB, hit rate, evictions/s | `TileCache` (04 §5.5) | > 90% of grant, or > 50 evictions/s |
| Dirty bytes awaiting the wash | `TileStore` | > 15% of budget (04 §5.6) |
| GPU memory estimate: atlas pages resident, texture bytes | `AtlasAllocator` | > 70% of the adapter limit |
| Job queue depth per tier | `Scheduler` | Viewport > 32 |
| WASM heap: used / reserved / epoch | `psyclone-wasm` | > 3 GiB (wasm32 ceiling is 4) |
| History: entries, bytes, bytes/budget | `HistoryLog` | > 90% of budget |
| Scratch: bytes used, read/write MB/s | `ScratchStore` | — |
| Threading mode + GPU backend + adapter name | `CoreCapabilities` | informational |

The HUD is an overlay canvas, not a React tree — it is a per-frame path and Spine Rule 2 applies to it too.

### 14.3 Crash reporting and telemetry

**Crash reporting:** Electron's `crashReporter` with a **self-hosted** minidump endpoint; `app.on('child-process-gone')` catches GPU and utility-process deaths; `WorkerHost` catches WASM traps and poison (§6.6). **Opt-in at first launch**, with a plain-language explanation and a "show me what would be sent" button that displays the actual payload. A report carries version, OS, GPU adapter string, the last 200 log records (already user-content-free), the WASM epoch and heap size, the tile-cache counters, and a stack trace — and **no document data, no filenames, no thumbnails**.

**Telemetry:** opt-in, off by default, toggled separately from crash reporting. If enabled it sends at most once per day: version, platform, the GPU backend actually selected, threading mode, and feature-usage counts by command id. Never document dimensions, layer counts, file paths, or anything derived from file content. There is **no user identifier**, not even a random one, so sessions cannot be linked across days (see OQ-03-13 on whether that makes the data useless).

**The posture:** Psyclone is offline-first because the product is offline-first, not as a privacy feature bolted on. If a diagnostic would require document-derived data, we do not collect it — we ask the user to attach a file to a bug report, which keeps the decision with the person who owns the pixels.

---

## 15. Architectural risks

| # | Risk | Likelihood | Impact | Early warning sign | Mitigation | ADR |
|---|---|---|---|---|---|---|
| R1 | **WASM memory growth invalidates cached views** — a stale `Uint8Array` reads garbage or nothing, far from the cause | **High** (it happens to everyone once) | High — silent pixel corruption | Sporadic all-black or all-zero tiles after a large allocation; `byteLength === 0` on a view | Memory epoch stamping + deferred grow at safepoints + scoped `withTiles()` + the `no-escaping-tile-view` lint (§6.5). Debug builds validate the epoch on every access. | ADR-001 |
| R2 | **GPU context loss** — driver reset, GPU process respawn, laptop sleep; `webglcontextrestored` reportedly does **not** fire after an Electron GPU-process respawn ([R4 §3](../research/R4-electron-gpu-constraints.md)) | Medium | High — permanently black canvas | `child-process-gone{type:'GPU'}`; `device.lost`; a frame budget that suddenly goes to zero work | Authoritative pixels live in WASM/native memory, **never** solely in GPU textures. A `recreateEverything()` path rebuilds backend, shaders, atlas and re-uploads from tiles, invocable manually from the Diagnostics panel. Golden test that kills the context mid-stroke. | ADR-004 |
| R3 | **WebKit content-process death on iPad** — the memory ladder deletes compiled JS at 65% and kills at 100%; Photopea hit a ~1 GB wall affecting 150k users ([R6 §3.7](../research/R6-cross-platform-strategy.md)) | **High** on iPad | Severe — total loss of unsaved work | App gets *slower* before it dies (JIT tiers discarded); `onPressure('critical')` | Hard 400 MiB budget, not user-raisable (C3); OPFS scratch (C4); journal-backed crash recovery replays to the last entry (§9.6); pressure handler drops all regenerable caches first. Phase 5 gate: zero terminations in a 30-minute soak. | ADR-006, ADR-011 |
| R4 | **Electron major-version treadmill** — a major every 8 weeks, only the latest three supported, no LTS ([R4 §1](../research/R4-electron-gpu-constraints.md)) | **Certain** | Medium — recurring unplanned work, security exposure if skipped | An Electron major going EOL while we are still on it | Weekly automated bump PR through the full CI matrix; **only Node-API addons** so no `@electron/rebuild` coupling; the UI has no Electron-specific code outside `apps/desktop` (§2.1), so a bump is a shell change | ADR-003, ADR-012 |
| R5 | **PSD writer descriptor-table maintenance** — Photoshop adds tagged blocks every release; a parse-only design degrades by construction (04 P4) | **High** | High — the wedge *is* PSD fidelity | Corpus round-trip failures on files from a newer Photoshop; Photoshop showing a repair prompt | Default-**preserve** registry with byte-exact `PreservedBlock` re-emission (04 §1.2); `_classID`/`_name` preserved on every descriptor; the 200-file corpus is a **release gate**, not a test | ADR-008, ADR-014 |
| R6 | **React leaking into the hot path** — one `useState` in a pointer handler and the brush drops frames | **High** (entropy pressure) | High — the headline feature feels bad | Frame-time sparkline showing regular 20–40 ms spikes correlated with pointer events; React DevTools profiler showing renders during a stroke | Overlay and viewport are imperative canvases; ESLint forbids `react` imports in the hot-path directories (§2.2); a Playwright perf test fails the build if any React commit occurs during a scripted stroke | ADR-003 |
| R7 | **Tile size 128×128 is wrong for our workload** — Spine A1 is explicitly provisional | Medium | Medium — a measured constant change plus a migration note | Phase 1 benchmark showing >20% difference at 64 or 256 | `tileSize` is a per-store field persisted in `.psy` (04 §5.1), so changing the default is a constant plus a migration; Phase 1 exit criterion locks it with data | ADR-013 |
| R8 | **No cross-origin isolation** in some deployment (plain web build, a Capacitor config regression) → no threads, ~0.3× filter throughput | Medium | Medium | `crossOriginIsolated === false` at boot | Feature-detect and degrade (§5.4); both modes covered in CI; the app *tells the user* which mode it is in | — (C6) |
| R9 | **WebGPU absent on Linux/AMD and Linux/X11**, so the fallback is the real path for a chunk of users ([R4 §4](../research/R4-electron-gpu-constraints.md)) | Medium | Medium — reduced feature set, slower filters | `navigator.gpu.requestAdapter()` returning null on target hardware | Every compute path has a WebGL2 fragment-shader fallback or is explicitly desktop-only (C7); the backend choice is a user-visible preference with a manual override | ADR-004 |
| R10 | **`ag-psd` limits force an earlier Rust PSD port than planned** (CMYK throws; capabilities better than its README claims but still short — A4/A5) | Medium | High — schedule, not architecture | Corpus failures concentrated in one feature area; profile showing parse dominating open time | `psyclone-psd` crate exists from Phase 0 as a stub with the same `FormatDescriptor` shape, so the swap is a registration change | ADR-008, ADR-014 |
| R11 | **Multi-document memory blowup** — N renderer processes × a 1 GiB cache each (§5.1 objection) | Medium | High — OOM with four documents open | Total tile bytes across processes exceeding the machine's headroom | `MemoryBroker` grants a divided global ceiling; per-document budgets shrink on focus change | ADR-005, ADR-006 |
| R12 | **The render IR becomes the bottleneck**, making Spine Rule 4(b) untenable (§2 objection) | Low–Medium | Medium — a backend port | Per-frame IR encode/decode >2 ms in the HUD breakdown | Measure from Phase 2; if triggered, move dispatch into Rust via `wgpu`, which ADR-004 defers rather than forbids | ADR-004 |

---

## 16. Open questions

| ID | Question | Why it is open | Resolution path | Blocking |
|---|---|---|---|---|
| **OQ-03-01** | **Narrowed 2026-08-06.** What is the `MemoryBroker`'s grant-weighting function? | The *division* is settled: §5.1 ruled for the broker and **04 §5.5 now defers to it explicitly** — each renderer's `TileCache.budget` is its current grant, not a per-process entitlement — so the doc conflict is closed. What is still unmeasured is the weighting itself: how focus, working-set size and `PressureLevel` combine into a grant, and how fast it may be re-granted without thrashing. | Instrument total tile bytes across 1/2/4/8 open documents on 16 GB and 32 GB machines; derive the weighting from the distribution. No further amendment to 04 is required. | Phase 2 |
| **OQ-03-02** | Does the render IR (Rust compositor → TS `GpuBackend`) stay under 2 ms/frame at 60 layers, or must dispatch move into Rust? | Spine Rule 4(b) puts dispatch in TS; Rule 3 says the boundary is expensive. The IR is the reconciliation and it is unmeasured. | Measure IR encode+decode in the Phase 2 HUD on a 60-layer document at 4K. If >2 ms, prototype `wgpu` in `psyclone-core`. | Phase 2 |
| **OQ-03-03** | Should the GPU context live in the document worker (this doc's choice) or on the renderer main thread? | Worker co-location gives zero-copy uploads without COI, but forbids `desynchronized` on the document surface and caps worker GL contexts at 4 ([R4 §3](../research/R4-electron-gpu-constraints.md)). | A/B the two topologies in Phase 1 measuring present latency and upload cost on Windows + integrated GPU. | Phase 1 — architectural |
| **OQ-03-04** | Is the 4 ms `CoreClient` flush timer plus rAF flush the right batching policy, or does a stroke need a dedicated unbatched fast path? | Chosen from the frame budget, not measured. A 200 Hz tablet produces samples between frames. | Measure pen-down-to-pixel with 0/2/4/8 ms timers on a 200 Hz tablet. | Phase 2 |
| **OQ-03-05** | Filter pool size `clamp(hwConcurrency-2, 2, 6)` — is 6 the right cap, and should it scale with tile size? | **[INFERRED]**. GEGL solves an explicit cost model for thread count ([R1 §2.2](../research/R1-photopea-gimp-krita.md)); we picked a constant. | Port GEGL's cost model, benchmark on 4/8/16-core machines. | Phase 3 |
| **OQ-03-06** | History budget defaults (512 MiB desktop / 128 MiB iPad) and the 50%/32% caps against the tile grant | **[INFERRED]**. No source fixes these. Too small frustrates; too large starves the working set. | Instrument real sessions: bytes retained per entry by operation class; pick from the distribution. | Phase 2 |
| **OQ-03-07** | Does non-linear history ship at all, and with what UI? | Cheap in the data model, expensive in UI; `02` OQ-02-05 raises the same question from the UX side. | Decide jointly with `02` at the Phase 4 planning gate. | Phase 4 |
| **OQ-03-08** | Is `WorkerHost.reloadCore()` (state-preserving Rust hot swap) worth its complexity in Phase 0? | It is the highest-leverage dev-loop item, but it means the `.psy` writer must be correct before anything else is. | Timebox to 3 days in Phase 0; if the writer is not ready, fall back to reload-and-reopen. | Phase 0 |
| **OQ-03-09** | Turborepo vs plain pnpm scripts — is the caching worth the config once the Rust build dominates? | Turborepo caches TS tasks well; `cargo` has its own incremental cache that Turborepo cannot see into. | Measure cold and warm CI times with and without Turborepo at the end of Phase 1. | Phase 1 |
| **OQ-03-10** | Does the shell renderer (chrome-only `WebContentsView`) need a mirrored read-model of the active document to keep menus and the options bar in sync at <16 ms? | Same question as `02` OQ-02-04, from the process-model side. | Prototype in Phase 1: measure main↔shell IPC round-trip with a realistic menu-state payload. | Phase 1 — architectural |
| **OQ-03-11** | Are `utilityProcess` ESM/`.mjs` and `MessagePortMain` transfer of large buffers reliable enough for the native addon host? | [R4 §1](../research/R4-electron-gpu-constraints.md) marks `utilityProcess` ESM support **[UNVERIFIED]**; SAB cannot cross a process boundary at all in Chromium's model. | Empirical spike on Electron 44: transfer 200 MB through `MessagePortMain`, measure and check for copies. | Phase 2 |
| **OQ-03-12** | Should `psyclone-core` adopt `wgpu` for a native Metal/Vulkan path if the SwiftUI escape hatch is ever pulled? | ADR-004 defers it. The escape hatch would otherwise need a second backend written in Swift. | Only on the ADR-011 trigger. Until then, keep `psyclone-uniffi` compiling and do nothing else. | Phase 5+ |
| **OQ-03-13** | Telemetry with **no** identifier at all (this doc's position) vs a rotating install id — does the no-id posture make the data useless? | Without any id, "10 000 events" could be 10 users or 10 000. That may be an acceptable price. | Decide with `00`'s OQ-00-02 at the Phase 4 planning gate; if useless, delete the telemetry rather than add an id. | Phase 4 |
| **OQ-03-15** | ~~Does the committed pixel selection mask belong in the document, as `04` §3.2 has it, or in session state, as `R7` item 4 requires?~~ | **Resolved 2026-08-06 by architect's ruling — ADR-034. Split the concept: the committed mask is document data; the in-progress selection is ephemeral.** Opened by the Spine **A7** adoption pass as the one place where an adopted R7 item and an existing decision genuinely disagreed. It disagreed because "selection" names two things. The **committed mask** stays in the document (`04` §1.3, §3.2) on four grounds: PSD fidelity — *Save Selection* writes an alpha channel that persists across save and reload, and PSD fidelity is the market wedge (`00` §4); it is a mask, so the document gives it COW, the LRU budget, scratch paging and `.psy` serialization for free ([R1 §5](../research/R1-photopea-gimp-krita.md)); *Deselect* is undoable in Photoshop, so selection changes must participate in history; and [R7 §4.1 item 4](../research/R7-collaborative-design-tools.md)'s rule is written for a multi-participant document, a Phase 7 concern whose change is *additive* — the mask becomes per-participant, keyed by author. The **in-progress selection** — marquee mid-drag, lasso path mid-draw, transient state before commit — is ephemeral and is now named in §7's rule list. The asymmetry decided the tie: moving the mask out later is cheaper than moving it in. | Closed. §7 carries the split, `04` §1.3/§3.2 carry the data-model half, `06` §3 carries the commit boundary, `14` §5.1 item 4 records that the Phase 7 change is additive. Resolved jointly with **OQ-04-09**. |
| **OQ-03-16** | What is **`LayerSpec`** — the node payload of §6.4's `Patch::Insert`? It is named here and defined nowhere; §6.3's `AddLayer` names a *different* undefined type, `NewLayerSpec`; and `04` defines neither. Are they the same type under two names, and is it a full `Layer` minus its id, or a creation *spec* (kind + a few seeds) that `apply` expands? | Opened 2026-08-06 by **P0-30**, which had to emit the five-member `Patch` union and found one variant with no payload type to emit. The vocabulary is settled by ADR-032 and is not in question; only this payload is. Guessing would have invented a `04` data structure, which CLAUDE.md §8 makes escalate-not-decide. **Until it is answered, `Patch::Insert` carries an opaque JSON object** (`crates/psyclone-protocol/src/patch.rs`), so the union is exact and one payload is honest about being deferred. The distinction is load-bearing for undo: an inverse patch for `Delete` must be able to reconstruct the node exactly, which a thin creation spec cannot do. | Answer it with `04` §3.3's Rust layer union in **P1-07**, then type both fields against it and delete the placeholder; the command-lowering test (**P1-37**) is what proves the round trip. Name one type, not two. | Phase 1 — blocks P1-37 |
| **OQ-03-14** | ~~Does `04-Document-Model.md` §5.1/§5.8/§9.3 get amended to Spine A1's 128×128, or is A1 revisited?~~ | **Resolved 2026-08-06** — both, in the end: 04 §5.1, §5.2 (`DEFAULT_TILE_SIZE`), §5.8 and §9.3 now read **128**, and revised A1 adopted 04's **per-store `tileSize` field** as the mechanism while overriding its 256 default. Nothing in 04 is stale on tile size. | Closed. The default stays provisional until `bench/tile-size-sweep` (`08` B.5) runs at the Phase 1 gate — that is ADR-013's business, not this entry's. | — |

---

## 17. Conformance

This document conforms to `_SPINE.md` as amended, with two objections recorded in place (§2 on Rule 4(b), §5.1 on the tile-cache/process-model conflict). Both objections are written *to* the Spine: the Spine's rulings stand and the mitigations described here make them workable. The two documentation conflicts this document once flagged are both closed as of 2026-08-06 — **OQ-03-14** (`04` §5.1 predating Spine amendment A1) by 04's conformance pass and revised A1, and the `04` §5.5 half of **OQ-03-01** by 04's deferral to the `MemoryBroker`. The conflict opened by the Spine **A7** adoption pass — **OQ-03-15**, R7's "selection never enters the document" rule against `04` §3.2's `Document.selection` — is also **closed**, by the architect's ruling of 2026-08-06 recorded as **ADR-034**: the concept splits, the committed mask is document data and the in-progress selection is ephemeral. §7 carries the split.

Downstream documents that must conform to this one: `05-Compositing-and-Rendering.md` (render IR shape, atlas pages, present pipeline), `06-Tools-Specification.md` (tool sessions emit `CommandBatch`es; interaction lifecycle), `09-Implementation-Roadmap.md` (phase gates referenced in §9.5, §11, §13), `10-Testing-Strategy.md` (the CI matrix in §13.2), `11-Coding-Agent-Playbook.md` (the repository layout and script names in §3).
