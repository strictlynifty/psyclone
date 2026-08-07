# 08 — Performance & Technical Decisions

> **Status:** Draft, conforms to `_SPINE.md` (2026-08-06, amendments A1–A7).
> **Owns:** the full text of every architecture decision record; performance and memory budgets; the performance model; instrumentation and benchmark specifications; the optimization playbook; known performance cliffs.
> **Must not duplicate:** phase ordering and acceptance criteria (`09-Implementation-Roadmap.md`), blend math (`05-Compositing-and-Rendering.md`), data structures (`04-Document-Model.md`), test pyramid mechanics (`10-Testing-Strategy.md`).
> **Primary sources:** [R4 — Electron & GPU constraints](../research/R4-electron-gpu-constraints.md), [R6 — cross-platform strategy](../research/R6-cross-platform-strategy.md), [R1 — Photopea/GIMP/Krita](../research/R1-photopea-gimp-krita.md), [R2 — PSD & ag-psd](../research/R2-psd-format-agpsd.md), [R3 — blend modes & compositing](../research/R3-blend-modes-compositing.md).
> Every version number, capability claim and platform limit in this document is taken from the research corpus, which was verified against live registries and primary sources on **2026-08-05**. Do not "correct" them from memory. Inferences are marked `[INFERRED]`; claims the research itself could not verify are carried through as `[UNVERIFIED]`.

The Spine states conclusions. This document states reasons. If you are about to argue with a decision, the argument you are about to make is probably already in the "Options considered" table, and the thing you should be checking is the "Revisit if" clause — which is written to be falsifiable precisely so that this document can be changed by evidence rather than by taste.

---

# Part A — Architecture Decision Records

## A.0 How to read this set

Every ADR uses one template. Status vocabulary is exactly three values:

| Status | Meaning |
|---|---|
| **Accepted** | Binding. A coding agent may not deviate without an ADR that supersedes this one. |
| **Accepted, provisional** | Binding *now*, but a named measurement in `09-Implementation-Roadmap.md` will confirm or change the value. Build so the change is cheap. |
| **Superseded by ADR-0MM** | Historical. Kept for the reasoning, not for the conclusion. |

"Revisit if" clauses are contract terms. If a trigger fires, the ADR must be reopened; it is not optional, and it is not a licence to reopen the ADR when a trigger has *not* fired.

### A.0.1 Index

| ADR | Decision | Status |
|---|---|---|
| [ADR-001](#adr-001--portable-rust-core--thin-platform-shells) | Portable Rust core + thin platform shells | Accepted |
| [ADR-002](#adr-002--reject-flutter) | Reject Flutter | Accepted |
| [ADR-003](#adr-003--electron--react--typescript-for-the-desktop-shell-and-ui) | Electron + React + TypeScript for shell and UI | Accepted |
| [ADR-004](#adr-004--webgpu-primary-webgl2-fallback-in-house-abstraction) | WebGPU primary, WebGL2 fallback, in-house abstraction | Accepted |
| [ADR-005](#adr-005--tabbed-multi-document-in-one-window) | Tabbed MDI in one window (+ tear-off), not N windows | Accepted |
| [ADR-006](#adr-006--tiled-cow-storage-with-lru-cache-and-opfsfs-scratch) | Tiled COW storage, LRU cache, OPFS/FS scratch | Accepted |
| [ADR-007](#adr-007--command-log-history-with-cow-tile-snapshots) | Command-log history with COW tile snapshots | Accepted |
| [ADR-008](#adr-008--ag-psd-typescript-for-psd-io-in-phases-13) | `ag-psd` (TypeScript) for PSD I/O in Phases 1–3 | Accepted, revisit Phase 4 |
| [ADR-009](#adr-009--blend-in-gamma-encoded-document-space-by-default) | Blend in gamma-encoded document space by default | Accepted |
| [ADR-010](#adr-010--straight-alpha-in-the-model-premultiplied-on-the-gpu) | Straight alpha in the model, premultiplied on the GPU | Accepted |
| [ADR-011](#adr-011--ipados-via-wkwebviewcapacitor-first-swiftui-as-escape-hatch) | iPadOS via WKWebView/Capacitor first, SwiftUI escape hatch | Accepted |
| [ADR-012](#adr-012--nodenapi-rs-native-addon-for-desktop-only-hot-paths) | `napi-rs` native addon for desktop-only hot paths | Accepted |
| [ADR-013](#adr-013--storage-tile-128128-gpu-batched-over-512512-atlas-pages) | Storage tile 128×128, GPU batched over 512×512 atlas pages | **Accepted** |
| [ADR-014](#adr-014--cmyk-read-deferred-to-phase-4-as-an-ag-psd-patchfork) | CMYK read deferred to Phase 4, scoped as ag-psd patch/fork | Accepted |
| [ADR-015](#adr-015--fixedbuffer-flat-transient-alongside-tiled-persistent-storage) | `FixedBuffer` sanctioned alongside tiled persistent storage | Accepted |
| [ADR-016](#adr-016--ui-state-zustand--xstate-no-document-state-in-react) | UI state: Zustand + XState; no document state in React | Accepted |
| [ADR-017](#adr-017--monorepo-pnpm-workspaces--turborepo--one-cargo-workspace) | Monorepo: pnpm workspaces + Turborepo + one Cargo workspace | Accepted |
| [ADR-018](#adr-018--testing-framework-set) | Testing framework set | Accepted |
| [ADR-019](#adr-019--wgsl-as-shader-source-of-truth-offline-transpile-bounded-permutations) | WGSL source of truth, offline transpile, bounded permutations | Accepted |
| [ADR-020](#adr-020--little-cms-via-rust-lcms2-compiled-to-wasm32) | Little CMS via Rust `lcms2`, compiled to wasm32 | Accepted, provisional |
| [ADR-021](#adr-021--error-handling-across-the-ffi-boundary) | Error handling across the FFI boundary | Accepted |
| [ADR-022](#adr-022--logging-and-telemetry) | Logging and telemetry | Accepted |
| [ADR-023](#adr-023--actionsscripting-in-sandboxed-typescript-over-the-command-api) | Actions/scripting in sandboxed TypeScript over the command API | Accepted |
| [ADR-024](#adr-024--design-tokens-and-icons) | Design tokens and icons | Accepted |
| [ADR-025](#adr-025--dependency-policy) | Dependency policy | Accepted |
| [ADR-026](#adr-026--depth-dependent-compositing-render-target-precision) | Depth-dependent compositing render-target precision (Spine A6) | Accepted |
| [ADR-027](#adr-027--panic-containment-across-the-wasm-boundary-is-partial-and-the-poison-path-carries-the-remainder) | Panic containment across the WASM boundary is **partial**; the Poison path carries the remainder (amends ADR-021 rule 1) | Accepted |
| [ADR-028](#adr-028--the-release-profile-uses-panic--unwind-not-abort) | Release profile uses `panic = "unwind"`, not `"abort"` | Accepted |
| [ADR-029](#adr-029--stable-ulid-node-identity-arena-indices-are-a-runtime-accelerator) | Stable ULID node identity; arena indices are a runtime accelerator (Spine A7 item 1) | Accepted |
| [ADR-030](#adr-030--fractional-indexing-for-sibling-order) | Fractional indexing for sibling order (Spine A7 item 2) | Accepted |
| [ADR-031](#adr-031--hard-doctree--pixelstore-separation) | Hard `DocTree` / `PixelStore` separation (Spine A7 item 3) | Accepted |
| [ADR-032](#adr-032--two-op-layers-rich-commands-lower-to-a-minimal-patch-vocabulary) | Two op layers: rich commands lower to a minimal patch vocabulary (Spine A7 items 7–8) | Accepted |
| [ADR-033](#adr-033--headless-core-as-a-first-class-build-target) | Headless core as a first-class build target (Spine A7 item 10) | Accepted |
| [ADR-034](#adr-034--the-committed-selection-mask-is-document-data-the-in-progress-selection-is-ephemeral) | Committed selection mask is document data; the in-progress selection is ephemeral (resolves OQ-03-15 / OQ-04-09) | Accepted |

### A.0.2 Rejected for now — recorded so it is not re-litigated

ADR-029…ADR-033 exist because [R7 §4.1](../research/R7-collaborative-design-tools.md) found a set of options that cost ~2–5% of Phases 0–4 and improve the raster editor on their own merits (Spine **A7**). Three adjacent things were considered with them and are **rejected now**, with reasons, so that adopting the options is not misread as adopting the product:

- **No CRDT dependency yet.** `yrs` is pre-1.0 — latest listed release 0.21.3 (2024-10-25), **66 releases of which 20 were breaking**, still "working toward feature compatibility with Yjs"; Automerge's API changed substantially at 3.0 (the `Text` class removed, `RawString` → `ImmutableString`). The bundle cost is **~320 kB of WASM for Automerge, ~180 kB for Loro**, plus a per-element causal-metadata tax, **for zero single-player benefit** ([R7 §2.2](../research/R7-collaborative-design-tools.md), [R7 §4.2 item 10](../research/R7-collaborative-design-tools.md)). **Build the shape they would need; do not take the dependency.** Whether a `yrs` release newer than 0.21.3 exists is carried from R7 as **[UNVERIFIED]**; it does not change the decision, because the objection is the bundle and the churn, not the version number.
- **Commands are not made commutative or OT-transformable.** See ADR-032's rejected-alternatives table.
- **No Phase 7 capability is built early.** [R7 §4.3](../research/R7-collaborative-design-tools.md) is explicit that nothing done in Phases 0–4 makes the layout engine, vector networks, component reconciliation, the prototyping runtime, the sync server or the multi-tenant backend meaningfully cheaper. Effort spent on them now is waste. `14-Collaborative-Design-Platform.md` holds that scope; `09` §6 gate **G5** is the only door into it.

---

## ADR-001 — Portable Rust core + thin platform shells

**Status:** Accepted
**Date:** 2026-08-05
**Deciders:** Architecture

**Context.** Psyclone commits to two platform families with fundamentally different runtimes: Electron on Windows/macOS/Linux, and iPadOS, where Electron cannot go at all — Electron supports Windows, macOS and Linux only, and never will support iOS because it bundles a JIT'ing V8 in-process and that requires the `dynamic-codesigning` entitlement non-browser apps cannot obtain ([R6 §3.9](../research/R6-cross-platform-strategy.md)). Anything that is not portable across those two runtimes will be written twice.

The evidence that the portable-core shape is the one that works is unusually consistent, and every case is a shipped product rather than a whitepaper:

| Product | Core | Shell | Evidence |
|---|---|---|---|
| **Figma** | C++, "chosen because it compiles directly to WebAssembly", with a hand-written tile-based WebGL renderer | TypeScript | asm.js→WASM cut load time "by more than 3×… regardless of document size"; WASM parsing ~20× faster than asm.js ([R6 §2.1](../research/R6-cross-platform-strategy.md), [Figma blog](https://www.figma.com/blog/webassembly-cut-figmas-load-time-by-3x/)) |
| **Adobe Photoshop Web** | The *existing* C++ codebase compiled with Emscripten to WASM — "ported directly to the web without requiring a rewrite in JavaScript" | Web Components + Lit + Spectrum, with React islands | Dynamic multithreading was "a critical requirement"; SIMD gave "3–4× speedup on average and in some cases a 80–160× speedup" for Halide ops; OPFS replaced memory mapping ([R6 §2.2](../research/R6-cross-platform-strategy.md), [web.dev](https://web.dev/articles/ps-on-the-web)) |
| **Rive** | Their own C++ renderer + core runtime, shipped as `rive_native` | Flutter | They built it because "not having a consistent and optimized renderer of our own has been a major roadblock", and they **recommend the Rive Renderer over Flutter/Impeller for performance-critical scenarios** ([R6 §1.7](../research/R6-cross-platform-strategy.md)) |

R6's summary is the load-bearing sentence: *"Nobody shipped a professional raster editor on a UI framework's renderer."* Adobe's case is the most instructive of the three because it is the counterfactual — they did **not** rewrite. They kept the core, compiled it, and rebuilt only the shell.

R6's cost model, reproduced verbatim. Multipliers are relative to an Electron+TypeScript-only baseline of 1.0, for one competent full-time developer with heavy AI assistance, targeting an MVP of "load/save PSD+PNG+JPEG, 10+ layers with blend modes, brush with pressure, selections, 8 adjustment layers, transform, undo, at 4000×4000 minimum" ([R6 §5](../research/R6-cross-platform-strategy.md)):

| Path | Desktop MVP (0–6 mo) | iPad app (mo 12–24) | Notes |
|---|---|---|---|
| Electron + TypeScript only | **1.0** (~5–7 mo) | **2.5–4.0** | Fastest start. Pixel engine hits a ceiling: no SIMD control, GC pauses under a tiled compositor, and the iPad port means rewriting the engine anyway because you never built for a 1 GB budget. |
| **Electron + TS UI + Rust core (WASM + napi)** | **1.3–1.6** (~7–10 mo) | **1.2–1.8** | The extra 2–3 months buys SIMD, real threads, deterministic memory, and — decisively — an engine that already runs unmodified on iPad. |
| Flutter | 1.8–2.5 | 1.5–2.0 | Deceptive. You write a Rust core anyway, plus `flutter_rust_bridge` plumbing, and lose the TS/web ecosystem. |
| Rust/C++ core + fully native shells | 2.5–3.5 (~14–20 mo) | 1.0–1.5 | Highest ceiling, highest probability you never ship. |

And R6's framing of the trade: *"TS + Rust core: costs ~3 months now; saves 6–12 months at month 18 and permanently raises your ceiling. This is the only path where month-24-you thanks month-0-you."*

**Options considered.**

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| Pure TypeScript core | Fastest MVP; strongest AI assistance; one language | Permanent perf ceiling; GC pauses in a tiled compositor; iPad port is an engine rewrite; no SIMD control | **Rejected** — R6 scores it 28/40 and calls the eventual rewrite explicitly |
| C++ core (Adobe/Figma's literal choice) | Proven at exactly this task; largest imaging library surface | No existing codebase to port (Adobe's advantage does not transfer); memory-safety burden on a solo dev; worse WASM tooling ergonomics than Rust in 2026 | **Rejected** — the reason Adobe chose C++ was that they *already had* C++ |
| **Rust core, WASM + napi + XCFramework targets** | Memory safety; `wasm-bindgen`/`wasm-pack` is "mature, boring, works"; `napi-rs` for desktop hot paths; `uniffi-rs`/XCFramework for a native iPad shell ([R6 §4.1](../research/R6-cross-platform-strategy.md)) | ~3 months up-front cost; two build targets to keep honest; AI assistance weaker than for TS | **Accepted** |
| Rust core + three fully native shells | Best possible product | 2.5–3.5× MVP cost; "three UI codebases as one person is how solo projects die" | **Rejected for v1**, retained as the ADR-011 escape hatch |

**Decision.** The document model, tile store, compositor, filters, history and PSD-adjacent pixel work live in a Rust workspace (`psyclone-core`), compiled to `wasm32-unknown-unknown` for every renderer, to a `napi-rs` `.node` addon for desktop-only hot paths, and — when and only when ADR-011's escape hatch is taken — to an `aarch64-apple-ios` XCFramework. The UI/core boundary is coarse, batched and serializable (Spine Rule 3). TypeScript owns the UI, the GPU backend abstraction, the input/gesture state machines, and `ag-psd`-based PSD parsing through Phase 3 (Spine Rule 4) — and nothing else that touches pixels.

**Consequences.**

*Positive.* iPadOS becomes "build a shell," not "rewrite the app" — R6's 1.2–1.8 versus 2.5–4.0. WASM SIMD is available and is the single largest CPU lever we have (Adobe: 3–4× average). Deterministic memory means the LRU budget in ADR-006 is enforceable rather than aspirational; a GC'd core cannot honour a hard byte ceiling. The same crate serves three targets, so a compositor bug is fixed once.

*Negative.* Every API addition is paid for twice — in Rust and in the binding layer. Debugging spans two toolchains and two debuggers. Rust's PSD ecosystem is worse than TypeScript's (`psd` crate: last release 0.3.4, 16 August 2022, no blend modes, no adjustment layers, no 16/32-bit, no CMYK — [R6 §4.3](../research/R6-cross-platform-strategy.md)), which is exactly why ADR-008 keeps PSD in TypeScript. Boundary crossings become a first-class cost centre (Part B §3).

*Forecloses.* Shipping a feature by writing it "quickly in TypeScript, in the renderer, touching pixels." That path is closed by Spine Rule 4, and it is closed on purpose: it is the path that produces an engine that cannot move to iPad.

**Revisit if.** (a) Safari ships Memory64, removing the 4 GB wasm32 cap — this materially raises the pure-web ceiling and would justify re-scoring the pure-TS path ([R6 §6](../research/R6-cross-platform-strategy.md)); (b) profiling at the end of Phase 2 shows the WASM boundary, not the pixel work, is the dominant cost and the coarse-API mitigation has been exhausted; (c) the iPadOS commitment is formally dropped from the Spine, which removes the entire justification for the up-front cost.

**References.** [R6 §2](../research/R6-cross-platform-strategy.md), [R6 §4.1–4.2](../research/R6-cross-platform-strategy.md), [R6 §5](../research/R6-cross-platform-strategy.md); [Figma: WebAssembly cut load time 3×](https://www.figma.com/blog/webassembly-cut-figmas-load-time-by-3x/); [Photoshop's journey to the web](https://web.dev/articles/ps-on-the-web); [Rive Renderer](https://rive.app/blog/rive-renderer-now-open-source-and-available-on-all-platforms); [napi-rs](https://napi.rs/); [uniffi-rs Xcode guide](https://mozilla.github.io/uniffi-rs/latest/swift/xcode.html).

---

## ADR-002 — Reject Flutter

**Status:** Accepted
**Date:** 2026-08-05
**Deciders:** Architecture

**Context.** Flutter is the obvious-looking answer to "one codebase, Windows + macOS + Linux + iPad, native-feeling UI, no Electron bloat." It is the decision most likely to be second-guessed by a future contributor, an advisor, or by us in a bad week. This ADR is therefore deliberately the longest in the document: it records the disqualifying evidence in enough detail that relitigating it costs more than reading it.

Flutter is rejected on **capability**, not on taste. The evidence is one-sided in a way that is unusual for framework choices.

**(1) Impeller is a UI scene renderer, not a GPU compute surface.** Flutter's own docs state Impeller "precompiles shaders at engine-build time rather than at runtime" ([docs.flutter.dev/perf/impeller](https://docs.flutter.dev/perf/impeller)). That is a deliberate design goal — predictable, instrumentable, no runtime shader compilation — and it is fundamentally at odds with an image editor whose filters, adjustment layers and blend modes are shaders. The platform matrix, from the same official page ([R6 §1.1](../research/R6-cross-platform-strategy.md)):

| Platform | Impeller status |
|---|---|
| iOS | Default and **only** engine (no Skia fallback) |
| Android | Default on API 29+, OpenGL fallback below |
| **macOS** | **Experimental**, behind `--enable-impeller` |
| **Windows / Linux** | **Not supported** — still Skia |
| Web | Skia (CanvasKit); Impeller "may be used in future" |

Windows is Psyclone's *primary* platform (Spine §0). The Impeller Vulkan backend for Windows and Linux desktop is a **design document opened 11 March 2026**, with a draft PR still to be split per reviewer guidance ([flutter/flutter#183495](https://github.com/flutter/flutter/issues/183495)). In August 2026 the renderer we would ship our primary platform on is the legacy Skia path with its shader-compilation jank.

**(2) Custom shaders are fragment-only, and a crippled subset of fragment.** Quoted from [the official fragment shaders guide](https://docs.flutter.dev/ui/design/graphics/fragment-shaders) via [R6 §1.2](../research/R6-cross-platform-strategy.md):

- **"Flutter doesn't support vertex shaders"** — only `.frag`.
- **No compute shaders** — not documented as supported anywhere.
- **"UBOs and SSBOs aren't supported."**
- **"`sampler2D` is the only supported sampler type."**
- **"Only the two-argument version of `texture` (sampler and uv) is supported."**
- **"No additional varying inputs can be declared."**
- **"Unsigned integers and booleans aren't supported."**
- Tile mode fixed to `TileMode.clamp`; other modes "need to be emulated in the shader."
- Uniform types limited to `float`/`vec2`/`vec3`/`vec4` plus `sampler2D`.

Translate that into our feature list: no compute histogram, no GPU-side scatter/gather, no wavelet or FFT passes, no integer bit manipulation, no structured buffers for tile metadata, no `usampler2D` for 16-bit integer image data. Per-pixel colour math, and roughly nothing else. Meanwhile WebGPU compute is *core, not an extension* and is the single strongest argument for our chosen stack ([R4 §4](../research/R4-electron-gpu-constraints.md)).

Flutter 3.44 (20 May 2026) improved uniform binding *ergonomics* — bind by name instead of manual offsets — plus cross-platform incompatibility warnings ([Flutter blog](https://flutter.dev/blog/whats-new-in-flutter-3-44)). Ergonomics, not capability. **Flutter GPU** is the escape hatch and it is not ready: "in an early preview state and does not guarantee API stability," requires the master channel, requires Impeller, relies on the experimental Dart "Native Assets" feature, and is **unavailable on web**. Compute shader support is not documented in either the [Flutter GPU docs](https://github.com/flutter/engine/blob/main/docs/impeller/Flutter-GPU.md) or [LeanCode's summary](https://leancode.co/glossary/flutter-gpu).

**(3) The macOS stylus bug is open, unassigned, and fatal for a painting app.** [flutter/flutter#146387](https://github.com/flutter/flutter/issues/146387) — macOS stylus/pressure for Wacom, XP-Pen etc. — was **opened 6 April 2024 and is still OPEN, with no assignee and no linked PR** ([R6 §1.4](../research/R6-cross-platform-strategy.md)). Windows stylus pressure only arrived in **Flutter 3.44, May 2026** — three months old at the time of this decision. Apple Pencil azimuth/altitude/pressure exposure on iPad is **[UNVERIFIED]**: [#38135](https://github.com/flutter/flutter/issues/38135) is closed but the resolution details were not retrievable. For comparison, on our stack pressure, `tiltX`/`tiltY`, `twist`, `tangentialPressure`, `altitudeAngle`/`azimuthAngle`, `getCoalescedEvents()` and `getPredictedEvents()` are all documented, available and dated ([R4 §9](../research/R4-electron-gpu-constraints.md); [R6 §3.8](../research/R6-cross-platform-strategy.md)).

**(4) Dart's isolate memory model cannot host a tiled multithreaded compositor.** `dart:typed_data` scalar access in AOT is roughly comparable to JS TypedArrays, but **Dart has no SIMD story comparable to WASM SIMD or Rust intrinsics** — the old `Float32x4` types were removed from the modern VM path (**[UNVERIFIED]** — R6 located no 2026 benchmark of Dart typed_data throughput against Rust/WASM SIMD). The structural problem is worse than the SIMD gap: **isolates do not share memory.** Passing a large buffer means copying it. A production write-up records the outcome bluntly — *"the performance gain from moving the xterm logic to a separate thread was completely eaten up by the overhead of copying the whole UI state"* — and the author's fix was to `calloc` off-heap via FFI and pass raw pointer integers between isolates, an approach he says *"clearly violates all Dart rules"* ([devmil.de](https://devmil.de/2021/03/26/2021-03-26-Dart-isolates-and-huge-amounts-of-data/)). Dart's own fix, [dart-lang/sdk#56841 "Implement shared native memory multithreading"](https://github.com/dart-lang/sdk/issues/56841), was opened 3 October 2024 and is still **In Progress**: shared fields, shared isolates, `NativeCallable.shared`, atomics in `dart:ffi` and a `dart:concurrent` library are all pending. R6's verdict: *"A tiled, multithreaded compositor in pure Dart is not something you should attempt in 2026."*

**(5) The imaging ecosystem is missing, and the canonical bug asking for it was closed without delivering.** [flutter/flutter#128972](https://github.com/flutter/flutter/issues/128972) — "Flutter needs accelerated image processing primitives" — has a reporter "dumbfounded by the lack of powerful offscreen accelerated image processing primitives on Flutter." The dominant `image` package "does all image processing one pixel at a time in Dart," is therefore "very slow," and "implements its own codecs in Dart," which are "extremely slow too." The ask was minimal — encode/decode, resize, crop, mirror, rotate, mask, blur, sharpen — and the issue closed without it. Concretely, for Dart ([R6 §1.5](../research/R6-cross-platform-strategy.md)):

| Need | Dart reality |
|---|---|
| Codecs | Pure-Dart `image` (slow, per above) or `dart:ui` decode giving a GPU-side `ui.Image` you cannot easily process. No libvips/libjpeg-turbo/OpenImageIO equivalent. |
| ICC colour management | No maintained pure-Dart ICC engine found; you would FFI to Little-CMS. **[UNVERIFIED — no serious Dart ICC package located]** |
| PSD parsing | No credible Dart PSD library found. Port or FFI. |
| Font shaping | HarfBuzz lives inside the engine, not exposed to Dart for a text tool. **[UNVERIFIED — no exposed Dart shaping API found]** |

The most prominent Flutter "image editor", `pro_image_editor`, is genuinely capable for a consumer filter/sticker app — isolates, layer reordering, undo/redo — but its docs contain **no specification for maximum image size, colour management, bit depth, or memory constraints**. R6's read is correct: that absence is itself the answer.

**(6) Desktop maturity, and the governance signal.** Multi-window shipped *experimental* in 3.44, explicitly "not yet intended for production use"; the 2026 roadmap describes it as ongoing partner work. `PlatformMenuBar` supports **macOS only**; Windows and Linux need third-party `PlatformMenuDelegate` plugins, and without one "the widget simply renders its child without creating any menu bar" ([Flutter API docs](https://api.flutter.dev/flutter/widgets/PlatformMenuBar-class.html)). In 3.44 **Canonical became lead maintainer for the Linux, Windows and macOS embedders** — Google has effectively outsourced desktop. The [2026 roadmap](https://flutter.dev/blog/flutter-darts-2026-roadmap)'s own priorities are Wasm-by-default on web, Impeller completion *on Android*, and GenUI/agentic interfaces; graphics/shader work, FFI interop and professional creative tooling are absent entirely.

**Where Flutter deserves credit, stated plainly.** Rive — a genuine, non-trivial vector animation editor — "launched their editor built entirely in Flutter," migrating from JS/React ([flutter.dev/showcase/rive](https://flutter.dev/showcase/rive)). That is real, it is the strongest evidence in Flutter's favour, and it should be weighed rather than waved away. Flutter's UI-layer productivity is genuinely high: a panel, a dialog, a properties inspector is fast to build and looks consistent across platforms without the CSS tax. If Psyclone were a layout tool, a vector tool, or a UI-heavy tool with a modest pixel surface, this ADR could plausibly go the other way.

But read the Rive sequel. They built **their own C++ renderer** because "not having a consistent and optimized renderer of our own has been a major roadblock for Rive's product roadmap," explicitly citing Skia and HTML Canvas as unable to deliver consistent features across platforms. They shipped `rive_native`, "a Flutter plugin that integrates the Rive Renderer and the core Rive C++ runtime," and **recommend the Rive Renderer over the Flutter/Impeller renderer for performance-critical scenarios**; some features (vector feathering) require it ([Rive docs](https://rive.app/docs/runtimes/flutter/rive-native)). The flagship Flutter creative tool uses Flutter for chrome and panels and a C++ core with a custom GPU renderer for pixels. That is ADR-001's architecture wearing a Flutter hat — and if we adopted it, Flutter would buy us the panel UI at the cost of the entire JavaScript ecosystem, `ag-psd` included.

**Options considered.**

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| Flutter, all-in (Dart pixel engine) | One language, one toolchain, native-feeling desktop UI | No compute/vertex shaders; hobbled fragment subset; no shared-memory threading; no imaging library, ICC, or PSD; macOS stylus broken; Impeller absent on our primary platform | **Rejected** |
| Flutter UI + Rust core via `flutter_rust_bridge` (the Rive shape) | Keeps the portable core; good panel productivity; genuinely proven by Rive | Flutter buys only the panels; loses `ag-psd` and the whole JS ecosystem; still no compute shaders for the *display* path; still no macOS stylus; adds a second FFI bridge to maintain | **Rejected** — R6 scores 13/40, the lowest of four paths |
| Flutter for iPad only, Electron for desktop | Native iPad feel | Two UI codebases, two design systems, two bug surfaces — the exact cost ADR-001 exists to avoid; and the iPad win Flutter promises is a *UI* win, while our problem is pixels | **Rejected** |
| **Electron + TS UI + Rust core** | See ADR-001 and ADR-003 | Electron footprint; version treadmill | **Accepted** |

**Decision.** Flutter is rejected for Psyclone, permanently, on the record. It is not to be relitigated except through the flip conditions below. Spine Rule 5 encodes this.

**Consequences.**

*Positive.* We keep the JavaScript ecosystem, which is where `ag-psd` — "the best PSD implementation you can adopt off the shelf in 2026" ([R6 §4.3](../research/R6-cross-platform-strategy.md)) — actually lives. We keep WebGPU compute, which is the difference between a histogram being a kernel and a histogram being a research project. We keep the stack where AI assistance is strongest, which for a solo developer is a real multiplier on the 40% of the work that is panels and glue.

*Negative.* We accept Electron's memory and disk footprint (R4 §8: a 116–137 MiB framework floor before a line of our code, ~250–400 MB installed) and its 8-week upgrade treadmill (ADR-003). We accept that our desktop UI is DOM, with the CSS and accessibility work that implies. We give up the possibility of a genuinely native-feeling Linux/Windows widget set.

*Forecloses.* Any future "let's just use Flutter for the iPad app" shortcut. The iPad path is ADR-011, and it shares the core.

**What would have to be true to flip this.** All of the following, simultaneously — this list is intentionally conjunctive:

1. Flutter ships **compute shaders** in `FragmentProgram`, or promotes **Flutter GPU to stable with compute** ([#183495](https://github.com/flutter/flutter/issues/183495) landing is necessary but not sufficient).
2. **Impeller becomes the default on Windows and Linux**, not experimental, not behind a flag.
3. **[#146387](https://github.com/flutter/flutter/issues/146387) (macOS Wacom pressure) ships and we verify it on real hardware.**
4. **Multi-window exits experimental status** and we have shipped a production app on it.
5. Dart's [shared native memory multithreading](https://github.com/dart-lang/sdk/issues/56841) ships, with atomics and shared fields, so a tiled compositor is expressible without violating the language's own rules.
6. The app has become primarily a *layout and vector* tool (Rive-shaped) rather than a pixel-pushing tool, **and** we are willing to write the Rust core with `flutter_rust_bridge` anyway.

R6's own assessment of the likelihood: *"nothing on the 2026 roadmap suggests it is coming."*

**Revisit if.** Any three of the six flip conditions land in the same calendar year — that is a signal the platform's priorities have changed, and it is worth re-reading the other three. A single condition landing is not a trigger.

**References.** [R6 §1](../research/R6-cross-platform-strategy.md) in full; [Impeller docs](https://docs.flutter.dev/perf/impeller); [Fragment shaders guide](https://docs.flutter.dev/ui/design/graphics/fragment-shaders); [Flutter 3.44](https://flutter.dev/blog/whats-new-in-flutter-3-44); [2026 roadmap](https://flutter.dev/blog/flutter-darts-2026-roadmap); [#183495](https://github.com/flutter/flutter/issues/183495); [#146387](https://github.com/flutter/flutter/issues/146387); [#128972](https://github.com/flutter/flutter/issues/128972); [dart-lang/sdk#56841](https://github.com/dart-lang/sdk/issues/56841); [Dart isolates and huge data](https://devmil.de/2021/03/26/2021-03-26-Dart-isolates-and-huge-amounts-of-data/); [Rive showcase](https://flutter.dev/showcase/rive); [rive_native](https://rive.app/docs/runtimes/flutter/rive-native).

---

## ADR-003 — Electron + React + TypeScript for the desktop shell and UI

**Status:** Accepted
**Date:** 2026-08-05
**Deciders:** Architecture

**Context.** Given ADR-001 and ADR-002, the shell must be a browser engine we control on Windows/macOS/Linux. Electron is the only mature option that gives one Chromium across all three with native menus, file associations, code signing, auto-update and a Node process for filesystem and native-addon work ([R4 §2, §7, §8](../research/R4-electron-gpu-constraints.md)). Tauri would trade binary size for three different system WebViews — WebView2, WKWebView, WebKitGTK — which means three different WebGPU/WebGL2 capability sets and three different colour-management behaviours on the platform where colour correctness is a product requirement. That is the wrong trade for this app.

**The honest counterargument on React.** Neither reference implementation used it. Photopea is "pure HTML/CSS/JS," no framework, written in Notepad++, merged into one `pp.js` and minified with the author's own 50×-faster minifier ([R1 §1.1](../research/R1-photopea-gimp-krita.md)) — and it is the best solo raster editor in existence. Adobe shipped Photoshop Web on **Web Components + Lit + Spectrum Web Components**, with React only as "islands" from other teams — explicitly "not a framework monoculture" ([R6 §2.2](../research/R6-cross-platform-strategy.md)). Two of two prior-art data points decline React. That deserves an answer rather than a dismissal.

The answer has three parts. First, both counterexamples optimise for something we do not have: Photopea optimises for a single author with a decade of context and zero onboarding cost, and Adobe optimises for reusing an existing corporate design system across dozens of surfaces. Second, Spine Rule 2 removes React's main risk by construction — React owns **zero pixels** and must never appear in a per-frame render path, so its reconciliation cost is bounded to panel and menu updates, which are exactly the workload it is good at. Third, R6's decision table scores "Hireability / AI-assistability" 5 for TypeScript against 2 for Dart, and for a solo developer with AI assistance that is not a soft factor — it is a direct multiplier on the 40% of the work that is panels, dialogs and options bars.

**The Electron treadmill, priced.** From [R4 §1](../research/R4-electron-gpu-constraints.md), verified against `releases.electronjs.org/releases.json` on 2026-08-05: majors ship **every 8 weeks**, tracking every *other* Chromium release; **the latest three stable majors are supported**, a roughly **5–7 month** window; there is **no LTS**. That is a minimum of ~4 upgrades per year to stay in-window. Concretely: 43.3.0 is current stable (Chromium 150.0.7871.212, Node 24.18.1); **Electron 44 ships 2026-08-25 with Chromium M152**, and **Electron 41 goes EOL the same day 44 ships**. R4's scheduling note is unambiguous: *"if you start a project this month, target Electron 44 (ships in 3 weeks), not 43."*

Each upgrade carries real breakage risk for a graphics app. R4 §1 lists the recent examples: Electron 43 made `nativeImage.toBitmap()` **normalize pixel data to sRGB by default** (a silent colour-correctness change); 43 removed `showHiddenFiles` on Linux and changed `dialog` `defaultPath` to Downloads; 42 moved macOS notifications to `UNNotification` so **unsigned builds fail silently**; 40 deprecated `clipboard` in the renderer; 29 deprecated `BrowserView` in favour of `WebContentsView`. Budget for it: the roadmap must carry a recurring upgrade task, not treat upgrades as incidents.

**Options considered.**

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| Electron + React + TS | One Chromium everywhere; richest ecosystem; strongest AI assistance; `WebContentsView` MDI (ADR-005); full control of COOP/COEP headers for SAB | ~116–137 MiB framework floor; 8-week treadmill; DOM UI | **Accepted** |
| Electron + no framework (Photopea's model) | Zero framework overhead; total control; proven by the best solo editor alive | All panel/menu/dialog infrastructure hand-rolled; no component ecosystem; onboarding cost for any future contributor is total | **Rejected** — the saving is real but small relative to the pixel work, and it is paid every day |
| Electron + Lit/Web Components (Adobe's model) | Standards-based; smaller runtime; Adobe proved it at this exact scale | Weaker TS ergonomics for complex stateful panels; smaller ecosystem; no advantage that survives Rule 2 | **Rejected**, but this is the closest runner-up and would be a defensible substitution |
| Tauri (system WebViews) | Tiny binaries; Rust-native shell; iOS target exists | Three engines → three GPU capability sets and three colour behaviours; Tauri iOS is "workable-but-young" ([R6 §3.9](../research/R6-cross-platform-strategy.md), **[UNVERIFIED]** production readiness) | **Rejected for v1** |
| Native shells per platform | Best feel and integration | 2.5–3.5× MVP cost; "how solo projects die" | **Rejected** (ADR-001) |

**Decision.** Electron **44.x** (Chromium M152, Node 24.18.1) as the desktop shell, targeted from day one rather than starting on 43. React **19.x** with TypeScript **5.x** at `strict: true` and `noUncheckedIndexedAccess` for all UI. React owns zero pixels. A major-version Electron upgrade is a scheduled, recurring task with its own regression checklist covering colour behaviour, dialogs, drag-and-drop paths, GPU feature status and notification signing.

**Consequences.**

*Positive.* One rendering engine, one set of GPU capabilities, one colour pipeline to reason about across three desktop platforms. Full control over response headers via a privileged custom protocol, which is what makes `SharedArrayBuffer` and WASM threads available at all ([R4 §3](../research/R4-electron-gpu-constraints.md)) — `file://` cannot set headers and gives `SharedArrayBuffer is not defined`. `utilityProcess` is available as the right home for CPU-heavy background work. Electron 43's embedded Node startup snapshot plus V8 bytecode caching of framework bundles and preload scripts materially helps cold start, which is one of our budgets.

*Negative.* ~250–400 MB installed and 100–200 MB downloads ([R4 §8](../research/R4-electron-gpu-constraints.md)). Roughly six upgrade cycles per year of overhead. The V8 memory cage caps the heap at 4 GB per process and **forbids externally-backed `ArrayBuffer`s**, which shapes ADR-012's native API design.

*Forecloses.* Shipping to iPadOS from this codepath — Electron has no iOS target and will not (ADR-011 handles it). Also forecloses relying on any Node API from the renderer: `sandbox: true` and `contextIsolation: true` are the defaults since Electron 20, and a sandboxed preload gets only `contextBridge`, `crashReporter`, `ipcRenderer`, `nativeImage`, `webFrame`, `webUtils` plus `events`/`timers`/`url` and `Buffer`/`process`/`setImmediate`.

**Revisit if.** (a) Electron's support window shortens further or the cadence changes such that upgrade cost exceeds ~2 developer-weeks per quarter; (b) WebView2/WKWebView/WebKitGTK converge enough on WebGPU and colour handling that Tauri's footprint win comes without a capability matrix; (c) React 19's concurrent rendering is measured causing input-latency jitter in the options bar that we cannot fix by moving state out of React (ADR-016 is the first mitigation, not this ADR).

**References.** [R4 §1](../research/R4-electron-gpu-constraints.md), [R4 §3](../research/R4-electron-gpu-constraints.md), [R4 §8](../research/R4-electron-gpu-constraints.md); [R6 §2.2](../research/R6-cross-platform-strategy.md), [R6 §2.5](../research/R6-cross-platform-strategy.md); [R1 §1.1](../research/R1-photopea-gimp-krita.md); [electron-timelines](https://www.electronjs.org/docs/latest/tutorial/electron-timelines); [Electron release schedule](https://releases.electronjs.org/schedule); [breaking changes](https://www.electronjs.org/docs/latest/breaking-changes); [V8 memory cage](https://www.electronjs.org/blog/v8-memory-cage).

---

## ADR-004 — WebGPU primary, WebGL2 fallback, in-house abstraction

**Status:** Accepted
**Date:** 2026-08-05
**Deciders:** Architecture

**Context.** The compositor is GPU-first (ADR-006, `05-Compositing-and-Rendering.md`). Two APIs are available in a Chromium/WebKit renderer, and neither covers the target platform set alone.

Availability, verified from the [gpuweb Implementation Status wiki](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status) via [R4 §4](../research/R4-electron-gpu-constraints.md) and [R6 §3.5](../research/R6-cross-platform-strategy.md):

| Platform | WebGPU status | Backend |
|---|---|---|
| macOS | **Shipped by default, Chrome 113+** | Metal |
| Windows x86/x64 | **Shipped by default, Chrome 113+** | D3D12 |
| ChromeOS | Shipped by default, Chrome 113+ | Vulkan |
| **Linux, Intel Gen12+** | Default, **Chrome 144+** | Vulkan |
| **Linux, NVIDIA** | Default, **Chrome 147+** — **Wayland only**, driver 535.183.01+ | Vulkan |
| **Linux, AMD / other / X11** | **Behind a flag** | Vulkan |
| Windows ARM64 | Behind a flag (`#enable-unsafe-webgpu`) | — |
| **iPadOS / iOS / macOS Safari 26** | **Enabled by default**, and it **reaches WKWebView** | Metal |

R4's conclusion is blunt and is the decisive fact: *"The Linux gap is real and disqualifying for a WebGPU-only design."* AMD on Linux — a large share of the Linux creative-workstation base — is still flag-gated as of Chromium M150, and X11 NVIDIA users get nothing. Meanwhile WebGL2 has **no platform gaps in Electron at all**.

Against that, WebGPU's compute is the strongest single capability argument available: compute is core WebGPU, not an extension, and **WebGL2 has no compute shaders whatsoever**, so on the fallback every filter must be a fragment-shader pass over a fullscreen quad with no workgroup shared memory and no scatter writes. Convolutions, histograms, separable blurs, prefix sums and connected-component labelling all get materially better in compute ([R4 §4](../research/R4-electron-gpu-constraints.md)). Recent additions matter for us specifically: Chrome 146's **compatibility mode** (`requestAdapter({ featureLevel: "compatibility" })`) runs WebGPU on OpenGL ES 3.1 and widens old-hardware coverage, and raises storage buffers to 16/stage and sampled textures to 48/stage; Chrome 149–150 added **immediates (push constants)** — `<immediate>` WGSL address space plus `setImmediates()` — which is exactly the right mechanism for per-draw layer parameters without buffer churn.

R4's abstraction guidance is adopted verbatim as design rules: **design the abstraction around WebGPU's model and back-implement WebGL2, not the reverse**, because bind groups, explicit pipelines, command encoders and immutable resource descriptors map *down* to WebGL2 straightforwardly while a mutable global state machine maps *up* badly. Figma independently confirmed this: moving to explicit-parameter draw calls "fixed a handful of bugs in our WebGL renderer before we even touched WebGPU" ([R1 §4](../research/R1-photopea-gimp-krita.md)).

**Why not `wgpu`.** `wgpu` v29.0.3 (May 2026, MSRV 1.87) is excellent for Vulkan/Metal/DX12/WebGPU, and it is the obvious choice *if the renderer lives in Rust*. Three reasons it is not the choice now. (1) **Its WebGL2 backend is explicitly "downlevel/best-effort"** ([R6 §4.3](../research/R6-cross-platform-strategy.md)), and WebGL2 is not our degraded path — it is our *only* path on Linux/AMD and Linux/X11, i.e. the configuration where things must not be best-effort. (2) It contradicts Spine Rule 4(b), which places the GPU backend abstraction and shader dispatch in TypeScript precisely because it lives against browser APIs; routing WebGPU calls from Rust through `wasm-bindgen` adds a marshalling layer on the hottest submission path for no capability gain. (3) Vello, the compute-based 2D renderer that would be the reason to want `wgpu`, is alpha and *requires compute*, so it "excludes WebGL2" outright. Note also that `wgpu` reaches Apple platforms via MoltenVK/ANGLE translation layers with their own edge cases; on Safari/WKWebView we would be going WebGPU-over-wasm-over-WebKit anyway.

**Options considered.**

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| WebGPU only | Compute everywhere it works; cleanest model; one shader language | Linux AMD and Linux X11 users get nothing; Windows ARM64 flag-gated | **Rejected** |
| WebGL2 only | Zero platform gaps in Electron; Photopea proves it at scale ([R1 §1.3](../research/R1-photopea-gimp-krita.md)) | No compute, ever; forfeits the iPad Safari 26 compute path; permanent ceiling on filters | **Rejected** |
| **WebGPU primary + WebGL2 fragment fallback, thin in-house `GpuBackend`** | Full platform coverage; compute where available; ~20-method surface we own; same kernels run in Electron and WKWebView | Two backends to test; some algorithms exist only on the WebGPU path | **Accepted** |
| `wgpu` (Rust) as the abstraction | One API for a future native shell; mature | WebGL2 backend is best-effort; violates Rule 4(b); extra marshalling on the hot path | **Rejected for now** |

**Decision.** A thin in-house `GpuBackend` interface (~20 methods), authored in TypeScript, modelled on WebGPU's explicit-resource shape and back-implemented for WebGL2. WebGPU is the primary backend; `featureLevel: "compatibility"` is requested before dropping to WebGL2; WebGL2 with `EXT_color_buffer_float` and RGBA16F compositing is the guaranteed baseline. Per Spine C7, **every compute path must have a WebGL2 fragment-shader fallback or be explicitly marked desktop-only**. Backend selection is feature-detected via `navigator.gpu?.requestAdapter()`, cached at app start, surfaced in preferences, and manually overridable — R4 §4's point 6, because driver quality varies enough that a user-facing escape hatch is required.

The filter DSL sits *above* the backend split (ADR-019): kernels are authored once against an IR expressing "for each output pixel, given these inputs," and lowered to either a WGSL compute dispatch or a GLSL ES 3.00 fullscreen-quad pass. R4's point 4 is adopted as a rule: **only take the WebGPU path where compute actually wins** — separable blurs, histograms, prefix sums, large convolutions. A per-pixel curve adjustment performs identically in both, and abstracting it twice is wasted effort.

**Consequences.**

*Positive.* Complete platform coverage including Linux/AMD and Linux/X11. The same WebGPU compute kernels run in Electron on desktop and in WKWebView on iPadOS 26+ — R6 calls this "a genuinely large 2026 change," and it is what makes ADR-011 cheap. Owning the abstraction means ~20 methods of our own code instead of a dependency on the hot path.

*Negative.* Two backends to write, test and keep at parity. Feature-gated capability differences must be surfaced honestly in the UI rather than silently degrading. **WebGPU readback is asynchronous only** — Figma "needed a dynamic fallback system" for this, and any algorithm assuming synchronous `readPixels` must be restructured ([R1 §4](../research/R1-photopea-gimp-krita.md)). GPU texture limits are device-dependent and lower than canvas limits: `MAX_TEXTURE_SIZE` is commonly 16384 on desktop but WebGL2's guaranteed minimum is far lower — "99% of devices support 4096 but only 50% support > 4096" — so we always query and tile below it.

*Forecloses.* A native Metal/Vulkan renderer without either adopting `wgpu` later or writing a third backend. That is an accepted, priced cost of ADR-011's escape hatch.

**Revisit if.** (a) A native desktop or iPad shell is actually built — then `wgpu` becomes the obvious unifying layer and this ADR is superseded; (b) Linux AMD and X11 WebGPU ship enabled-by-default in a Chromium version we can target, which would let the WebGL2 backend become a legacy-hardware path rather than a first-class one; (c) `wgpu`'s WebGL2 backend reaches documented parity rather than "downlevel/best-effort"; (d) WebGPU gains synchronous readback, which would remove a whole class of restructuring.

**References.** [R4 §4](../research/R4-electron-gpu-constraints.md), [R4 §3](../research/R4-electron-gpu-constraints.md); [R6 §3.5](../research/R6-cross-platform-strategy.md), [R6 §4.3](../research/R6-cross-platform-strategy.md); [R1 §1.3, §4](../research/R1-photopea-gimp-krita.md); [gpuweb Implementation Status](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status); [New in WebGPU 146](https://developer.chrome.com/blog/new-in-webgpu-146); [New in WebGPU 149–150](https://developer.chrome.com/blog/new-in-webgpu-149-150); [MDN EXT_color_buffer_float](https://developer.mozilla.org/en-US/docs/Web/API/EXT_color_buffer_float); [wgpu](https://github.com/gfx-rs/wgpu); [Vello](https://github.com/linebender/vello).

---

## ADR-005 — Tabbed multi-document in one window

**Status:** Accepted
**Date:** 2026-08-05
**Deciders:** Architecture

**Context.** A professional editor opens many documents. Electron offers three shapes, and the choice determines memory, crash blast radius and GPU-context budget ([R4 §2](../research/R4-electron-gpu-constraints.md)).

The hard constraints that decide it:

- **There is exactly one GPU process for the whole app**, regardless of window strategy. Every renderer talks to it over command buffers, and **GPU memory is a shared global pool — adding windows does not add GPU memory.**
- **The WebGL context limit is per renderer process**: verified from `content/renderer/webgraphicscontext3d_provider_impl.cc`, `max_active_webgl_contexts = 16` on desktop, `8` on Android, and **`max_active_webgl_contexts_on_worker = 4`**. On overflow, `WebGLRenderingContextBase::ActivateContext()` calls `ForciblyLoseOldestContext("WARNING: Too many active WebGL contexts. Oldest context will be lost.")`. Chromium's graphics lead has stated there are **no plans to raise this limit**, and the recommended architecture is explicitly *"render through a single WebGL canvas and composite it into multiple display canvases using 2D rendering contexts."*
- **The V8 heap is capped at 4 GB per process** and a `SharedArrayBuffer` **cannot cross a process boundary** at all in Chromium's model. One renderer for everything means one 4 GB heap, one 16-context budget and one main thread shared across all open documents — and a GPU context loss or renderer crash takes down every open document at once.
- **Wayland forbids programmatic window placement.** `win.setPosition(x, y)` and `screen.getCursorScreenPoint()` **do not work on Wayland** — the compositor owns placement and forbids global screen coordinates. Any MDI relying on cascade/tile window arrangement silently no-ops on modern Linux, and Electron 38+ defaults to Wayland where available.

**Options considered.**

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| N `BrowserWindow`s | Best OS integration; macOS native tabs via `tabbingIdentifier` + `addTabbedWindow()`; N×16 context budgets; per-window menus on Win/Linux | N× baseline renderer memory and N× V8 heaps; no `ArrayBuffer` sharing across processes; cascade/tile placement dead on Wayland | **Rejected as the default** |
| DOM tabs, one renderer | Lowest memory; trivially shares image cache, undo store and GPU resources | One 4 GB heap, one 16-context budget, one main thread for *all* documents; one crash or context loss kills everything — "for an editor this is the biggest argument against it" | **Rejected** |
| **`WebContentsView` inside a `BaseWindow`** | Shell renderer for UI + one renderer per document, inside one OS window; per-document V8 heap, per-document 16-context budget, per-document crash recovery; the VS Code shape | `BrowserView` is deprecated so this is the only supported form; view bounds are managed manually; cross-view state sync needed | **Accepted** |

**Decision.** One `BaseWindow` containing a shell `WebContentsView` (menu bar, panels, options bar, tab strip) plus **one `WebContentsView` per open document**. Tear-off to a second `BaseWindow` is supported on Windows and macOS; on Linux tear-off creates a real window but **no programmatic placement is attempted** — the compositor places it. macOS additionally honours native window conventions, including `tabbingIdentifier` for merging torn-off windows.

**Exactly one GPU context per document renderer.** Every thumbnail, layer preview, navigator, histogram and swatch is a 2D canvas fed by `drawImage()` / `transferToImageBitmap()` from that single context — Chromium's own recommendation, taken literally. This is what makes 40 layer thumbnails viable at all.

**Consequences.**

*Positive.* A document crash or a GPU context loss is contained to one tab; the others stay editable and the crashed one can be reloaded from its scratch state. Each document gets its own 4 GB V8 heap and its own 16-context budget, so context exhaustion is per-document rather than global. One OS window means one taskbar entry and one place for the menu bar, which matches user expectation on Windows.

*Negative.* Panels in the shell view must mirror a read-model of the active document across an IPC hop — `02-UI-UX-Specification.md` OQ-02-04 asks whether that round-trip fits in 16 ms, and this ADR makes that question load-bearing. Per-document baseline renderer memory is paid N times. `backgroundThrottling` (default `true`) throttles background views, with the documented subtlety that if **any** `webContents` in a window disables it, frames are drawn for the whole window — so background-document preview refresh must be an explicit, deliberate choice rather than an accident.

*Forecloses.* Sharing a `SharedArrayBuffer`-backed tile cache between documents, since SAB cannot cross a process boundary ([electron#45034](https://github.com/electron/electron/issues/45034) is the open request). Each document renderer owns its own tile cache and its own budget share.

**Revisit if.** (a) Electron ships cross-process large-buffer sharing, which would make a single shared tile cache viable and change the memory math; (b) measurement shows shell↔document IPC for panel state exceeds the 16 ms budget and a mirrored read-model does not fix it; (c) Wayland gains a window-placement protocol Electron exposes, which would make N-windows viable on Linux.

**References.** [R4 §2](../research/R4-electron-gpu-constraints.md), [R4 §3](../research/R4-electron-gpu-constraints.md), [R4 §9](../research/R4-electron-gpu-constraints.md); [WebContentsView](https://www.electronjs.org/docs/latest/api/web-contents-view); [chromium graphics-dev: max-active-webgl-contexts](https://groups.google.com/a/chromium.org/g/graphics-dev/c/fmNedEEAYpA); [Tech Talk: How Electron went Wayland-native](https://www.electronjs.org/blog/tech-talk-wayland).

---

## ADR-006 — Tiled COW storage with LRU cache and OPFS/FS scratch

**Status:** Accepted
**Date:** 2026-08-05
**Deciders:** Architecture

**Context.** This is the decision that cannot be retrofitted. R6 states it plainly: *"Retrofitting that into a codebase that assumed one big `Uint8ClampedArray` per layer is a rewrite."*

Four independent walls make untiled storage non-viable:

1. **The iPad memory ceiling.** WebKit's content process runs a three-stage memory-pressure ladder — conservative at 50% (clear render caches, GC), **strict at 65%, which "deletes all the compiled JavaScript"**, and kill at 100% ([R6 §3.7](../research/R6-cross-platform-strategy.md)). Note the shape of that: *your app gets slower before it dies*, because the JIT tiers are thrown away mid-session. Photopea's own field report: *"Many iPad users report, that Safari kills Photopea, when Photopea tries to use more than 1 GB of RAM… It impacts over 150 000 people."* iOS additionally enforces a separate canvas memory cap — the long-running *"Total canvas memory use exceeds the maximum limit (224 MB)"* error.
2. **The wasm32 address space.** 4 GB regardless of device, and **Safari does not have Memory64**. Adobe explicitly calls this out as a live Photoshop-web constraint.
3. **The Chromium canvas wall.** Verified from `third_party/blink/renderer/core/html/canvas/canvas_rendering_context_host.cc`: `kMaxCanvasArea = 32768 * 8192` = **268,435,456 px**, and `kMaxSkiaDim = 65535`. A 20000×20000 document (400 Mpx) is not a paintable canvas. Photoshop supports 300,000×300,000 ([R4 §3](../research/R4-electron-gpu-constraints.md)).
4. **The `MAX_TEXTURE_SIZE` cliff.** Photopea's failure mode is instructive precisely because it is the alternative design taken to its conclusion: it does **not** tile GPU textures, and if a dimension exceeds `MAX_TEXTURE_SIZE` it alerts *"Too big texture, Disabling WebGL"* and falls back to JS on the CPU wholesale ([R1 §1.3](../research/R1-photopea-gimp-krita.md)).

Adobe's Photoshop Web architecture is the positive reference: a **software virtual memory system**, image data as **mipmapped tiles**, tile-by-tile iteration, and **scratch files in OPFS** as VM backing, with new scratch files created as backing demand grows ([R6 §2.2](../research/R6-cross-platform-strategy.md), [Chrome for Developers](https://developer.chrome.com/blog/how-photoshop-solved-working-with-files-larger-than-can-fit-into-memory)).

Krita supplies the mechanism. `KisTileData` is shared between many tiles behind two counters — `m_usersCount` for COW participants and `m_refCount` for raw liveness — and has three states, `NORMAL | COMPRESSED | SWAPPED`, managed by a `KisTileDataStore` owning a pooler, a swapper (`checkFreeMemory()`, `kick()`) and a swapped-data store. That is **a three-tier memory hierarchy inside the tile layer itself: Krita compresses before it swaps** ([R1 §3.1–3.2](../research/R1-photopea-gimp-krita.md)). R1's cross-cutting recommendation 1 is the summary: *"Tiles are the unifying primitive"* — Krita gets tile storage, undo, selections, layer clones and thread-safe snapshot reads out of *one* mechanism; Photopea gets none of those and pays with a 4 GB ceiling and a hard `MAX_TEXTURE_SIZE` failure.

GEGL supplies the cautionary detail: its tile cache is **process-global with a single static `GMutex`**, which R1 explicitly names as a design to reject; and it tracks `cache_total` separately from `cache_total_uncloned` so shared bytes are accounted correctly, which is a design to copy.

**Options considered.**

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| One contiguous buffer per layer | Simplest code; trivial SIMD; no index | Dies on iPad; dies past `MAX_TEXTURE_SIZE`; dies past the canvas area cap; no sparsity; O(image) undo | **Rejected** |
| Tiles, no COW | Sparse; survives the walls | Undo and duplication cost O(image); no free consistent snapshot for the compositor | **Rejected** |
| **Tiles + COW refcounting + hard-budgeted LRU + scratch** | Sparse, O(touched) undo, O(1) duplication, free snapshots, bounded memory | Index bookkeeping; eviction policy is real work; write amplification at tile granularity | **Accepted** |
| Tiles + COW + compression tier before swap (full Krita) | Strictly better memory behaviour | A third tier to tune and test; deferred | **Accepted in principle, Phase 3+** |

**Decision.** Every **persistent layer**, mask, channel and cached composite is stored as sparse tiles (ADR-013 sets the size; ADR-015 carves out transient buffers). An absent tile costs zero bytes and reads return the store's `default_pixel`; a uniform tile collapses to a `Solid` sentinel. Tiles are copy-on-write with the refcount being `Arc::strong_count`. A **per-renderer, sharded LRU cache** enforces a hard byte ceiling — **1 GiB desktop, 400 MiB iPadOS, not user-raisable on iPad** (Spine C3) — accounting each unique payload **once** regardless of how many tiles and history snapshots reference it. Eviction writes back to a `ScratchStore` trait with two implementations: OPFS in browser/iPad contexts, real filesystem via Node in Electron (Spine C4). A **mipmap pyramid per layer** is generated lazily and used for zoomed-out compositing and thumbnails (Spine C2) — compositing at 1:1 while displaying at 12% is the single most common naive performance bug in this class of application.

Compression before swap (Krita's middle tier) is designed for but not implemented in Phase 1: `TileState` reserves the state, and the scratch record header reserves a codec field.

**Consequences.**

*Positive.* Undo costs exactly the tiles touched (ADR-007). Layer duplication is O(1). The compositor reads a consistent snapshot while a stroke writes, for free. Sparsity is a large real win — the worked example in `04-Document-Model.md` §5.8 shows 960 MiB tiled versus 1,831 MiB untiled at 50% coverage, because a contiguous buffer cannot be sparse. Documents larger than RAM work, because the resident set is bounded by the budget and everything else pages.

*Negative.* Every pixel access goes through an index lookup. Small edits cause tile-granular write amplification — a one-pixel change clones a whole tile — which is precisely why ADR-013's size is measured and why ADR-015 exists. Scratch I/O introduces a latency class that does not exist in an in-memory design, and on iPad OPFS throughput is an unknown we must measure (OQ-04-11).

*Forecloses.* Handing a layer's pixels to any API that wants one contiguous buffer without an explicit gather step. That includes naive `putImageData`, naive `texImage2D` of a whole layer, and most third-party image libraries — a cost we pay deliberately.

**Revisit if.** (a) Measured eviction rates on the Profile B document (Part B §2) exceed the thresholds in Part B §5's `bench/cache-thrash`; (b) Safari ships Memory64 and the iPad budget can rise materially; (c) the compression tier is measured to be worse than direct scratch writes on real tile corpora, in which case it is dropped rather than deferred.

**References.** [R6 §2.2](../research/R6-cross-platform-strategy.md), [R6 §3.7](../research/R6-cross-platform-strategy.md); [R4 §3](../research/R4-electron-gpu-constraints.md); [R1 §1.3, §1.6, §2.1, §3.1–3.4, §5](../research/R1-photopea-gimp-krita.md); [Photoshop: files larger than memory](https://developer.chrome.com/blog/how-photoshop-solved-working-with-files-larger-than-can-fit-into-memory); [Photopea 1 GB iPad limit](https://x.com/photopeacom/status/1244899993477165056?lang=en); [WebKit RAM internals](https://www.catchmetrics.io/blog/deep-dive-ram-internals-webkit).

---

## ADR-007 — Command-log history with COW tile snapshots

**Status:** Accepted
**Date:** 2026-08-05
**Deciders:** Architecture

**Context.** History is where naive designs waste the most memory, and where an image editor's memory profile is decided. Three shapes are available, and the arithmetic separates them decisively.

Take the Profile B document from Part B §2: 6000×4000, 25 layers, 8-bit RGBA. One full-coverage layer at 128×128 tiles is 47 cols × 32 rows = 1,504 tiles × 64 KiB = **94.0 MiB**. A whole-document flatten is 6000×4000×4 = **91.55 MiB**.

| History design | Cost of one brush stroke touching ~30 tiles | Cost of 50 such steps |
|---|---|---|
| Full-document snapshot | 91.55 MiB | 4.47 GiB — exceeds the wasm32 address space |
| Full-layer snapshot | 94.0 MiB | 4.59 GiB |
| Pure memento over whole objects | ~94.0 MiB (the layer is the memento) | ~4.59 GiB |
| **Command log + COW tile snapshot** | 30 × 64 KiB = **1.875 MiB** | **93.75 MiB** |

That is a ~50× difference on a routine workload, and the gap widens with document size because command-log cost scales with *edit extent* while snapshot cost scales with *document size*.

Krita's `KisMementoManager` is the reference implementation, and its header comment is effectively the specification ([R1 §3.3](../research/R1-photopea-gimp-krita.md)):

> "This function is called by a tile, when it gets new tile-data through **COW**. The Memento Manager wraps this tile-data into `KisMementoItem` class and waits until `commit()` order given… When `commit()` comes, `KisMementoItem` grabs `tileData->m_usersCount` and since that moment it is a **rightful co-owner of the tileData and COW participant. It means that tileData won't be ever changed since then.**"

R1 calls this "the best design in the survey," and the reason is that **undo and COW are the same mechanism**: an undo step costs only the tiles actually touched, undo is O(touched tiles) not O(image), and the "old" state is available *concurrently* to readers — which is exactly what lets the compositor read a consistent snapshot while a stroke writes.

The counter-consideration is that a pure memento stack alone does not give us three things we need: (a) a **replayable, inspectable** record for the History panel with meaningful labels; (b) **re-runnable** operations, which `Edit > Fade` requires (OQ-01-03) and which Actions/scripting requires (ADR-023); (c) **non-pixel** state changes — layer reorder, rename, opacity, mask link — which have no tiles at all and would be absurd to snapshot.

**Options considered.**

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| Full-image snapshots | Trivially correct; trivial to implement | 4.47 GiB for 50 steps on Profile B; exceeds the wasm32 cap; the miniPaint model, explicitly not a scalability reference ([R1 §4](../research/R1-photopea-gimp-krita.md)) | **Rejected** |
| Pure memento (whole-object) | Simple; no inverse operations to write | Still O(layer) per step; no labels, no replay, no Fade, no Actions | **Rejected** |
| Inverse-operation log (no snapshots) | Smallest possible memory | Every operation needs a provably exact inverse; filters and resampling are not exactly invertible in fixed point; a single rounding bug corrupts history silently | **Rejected** |
| **Command log + COW tile snapshots at commit** | O(touched tiles); labelled and replayable; handles non-pixel changes; snapshot is the ground truth so no invertibility proof is needed | Two mechanisms to keep consistent; commit boundaries must be explicit | **Accepted** |

**Decision.** History is an ordered log of `Command` records. Each record carries (a) a stable verb-noun identity and its parameters, sufficient to re-run it (Spine §6: `SetLayerOpacity` / `LayerOpacityChanged`); (b) the set of `TileKey`s it dirtied; and (c) COW handles to the *pre-edit* tile payloads for exactly those keys, taken at commit. Non-pixel commands carry a typed before/after value pair and no tiles. Undo restores the recorded payloads and re-applies the inverse of the non-pixel delta; redo re-applies the forward delta, never by re-running the operation, so redo is exact.

A stroke is **one** command, not one per dab: dabs accumulate into a `FixedBuffer` (ADR-015) and are committed at stroke-segment granularity, so the COW cost is paid once per dirty tile per stroke rather than once per dab. History has its own byte budget carved out of the ADR-006 cache budget (Part B §2), and when it is exceeded the **oldest** steps are collapsed — their snapshot payloads released, their command records retained as a greyed, non-navigable audit trail.

**Consequences.**

*Positive.* Memory scales with edit activity, not document size. History payloads participate in the same LRU and can be evicted to scratch like any other tile, so a long session degrades to disk rather than to death. The History panel, `Edit > Fade` and Actions recording all read the same log. A dirty tile that has not yet been committed to history is pinned (per `04-Document-Model.md` §5.5), which is the invariant that prevents data loss on eviction.

*Negative.* Two mechanisms must agree; a command that dirties a tile without registering it is a silent corruption bug, so this needs an assertion in debug builds (the tile store records a "dirtied without an open command" counter). Commit boundaries become semantically important and must be explicit in every tool's state machine.

*Forecloses.* Free-form non-linear history branching without additional design — `02-UI-UX-Specification.md` OQ-02-05 holds that question open. The log supports it structurally (a tree of records) but the UI cost is separate.

**Revisit if.** (a) Measured history bytes per typical session exceed 20% of the tile cache budget, which would argue for aggressive snapshot compression; (b) `Edit > Fade` is cut (OQ-01-03), removing the re-runnability requirement and simplifying the record; (c) a filter is found whose forward application is cheaper to re-run than to snapshot at large extents, which would justify a per-command policy flag rather than a global one.

**Refined, not superseded, by ADR-032.** Spine **A7** item 9 changes the *representation* of a history entry's non-pixel delta to an ordered `Vec<Patch>` and its pixel reference to a content hash (ADR-031), and adds an `origin` tag — `03` §9.2 carries the shape. Everything decided here stands: the log is still a log, COW tile snapshots are still the pixel mechanism, undo still costs O(touched tiles), and the arithmetic above is untouched. Nothing in this ADR is reopened.

**References.** [R1 §3.3](../research/R1-photopea-gimp-krita.md), [R1 §5](../research/R1-photopea-gimp-krita.md); [KisMementoManager](https://invent.kde.org/graphics/krita/-/blob/master/libs/image/tiles3/kis_memento_manager.h); `04-Document-Model.md` §5.3, §5.5; ADR-031, ADR-032; `03-Architecture-Overview.md` §9.2.

---

## ADR-008 — `ag-psd` (TypeScript) for PSD I/O in Phases 1–3

**Status:** Accepted, revisit Phase 4
**Date:** 2026-08-05
**Deciders:** Architecture

**Context.** PSD fidelity is the product's market wedge (`00-Vision-and-Scope.md` §4), and PSD is the largest single risk in the plan regardless of language. R6 §4.3 is blunt: *"PSD is your biggest ecosystem risk, in every language."* The Rust option is not competitive — the `psd` crate's last release was **0.3.4, 16 August 2022**, the author states "My approach was to support as much of the PSD spec as I needed," and there is no documented support for blend modes, adjustment layers, smart objects, 16/32-bit or CMYK.

**Spine amendment A4 is decisive here and must be applied.** R6 §4.3 stated that ag-psd has "no 16- or 32-bit-per-channel" support and "cannot read PSB." **R2 verified against the library source that those claims are false**, and that ag-psd's README is stale on at least four separate points ([R2 §5.3](../research/R2-psd-format-agpsd.md), verified at commit `387049670`, 2026-07-02):

| README claim | Verified reality |
|---|---|
| "Does not support The Large Document Format (8BPB/PSB)" | **False.** Reader sets `reader.large = version === 2` (`psdReader.ts:235`), handles 8-byte section lengths, 4-byte RLE scanline counts, `largeAdditionalInfoKeys`, and `vmsk`→`vsms` rewriting. Writer has a documented `psb: boolean` option. PSB fixtures exist including a full round-trip at `test/read-write/psb2/`. |
| "Does not support 16 bits per channel" | **False since v20.0.0.** 16-bit reads return `Uint16Array` with `useImageData: true`; **v20.1.0 added 32-bit** (`Float32Array`); v30.0.1 fixed 16-bit handling. Handles `Lr16`/`Lr32` tagged blocks and ZIP-with-prediction. |
| "Does not support patterns" | Partially updated — reads/writes document-level `Patt`/`Pat2`/`Pat3` for raw/RLE RGB/Grayscale as of v30.2.0. Still no zip-compressed patterns (which is what Photoshop actually writes). |
| (implied) no animations | v15.0.0 added frame/timeline animations. |

Per A4, **R2 is source-verified and later; it wins.** Anywhere R2 and R6 disagree about ag-psd, R2 governs. This materially improves the build-versus-buy arithmetic: the library covers PSB, 16-bit and 32-bit, which were the three capabilities we would otherwise have had to build to reach the Phase 3 target.

The real limitations, also from R2 §5.3, are different from the README's: **CMYK/Lab/Multichannel/Duotone throw** (`Color mode not supported`) — the CMYK decode branch exists at `psdReader.ts:975-1000` but is unreachable behind the header check (this is ADR-014); **no automatic recomposite** — change a layer and neither `psd.canvas` nor the layer canvas regenerates, which R2 calls "the largest practical limitation"; **`readPsd` is fully synchronous** and will stall the event loop on a large file; `layer.imageData` is **polymorphic** across `Uint8ClampedArray | Uint16Array | Float32Array` depending on `psd.bitsPerChannel`, "a real typing hazard"; and unknown tagged blocks are **dropped rather than preserved**, which R2 names as its biggest round-trip weakness.

**Options considered.**

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| **`ag-psd` in TypeScript** | The most capable off-the-shelf PSD implementation in any language in 2026; PSB + 16/32-bit already; actively maintained; read *and* write; no native build | Throws on CMYK/Lab; no recomposite; synchronous; drops unknown blocks; polymorphic pixel types | **Accepted for Phases 1–3** |
| Rust `psd` crate | In-core; no boundary crossing | Unmaintained since Aug 2022; no blend modes, adjustments, smart objects, 16/32-bit, CMYK | **Rejected** |
| Write our own Rust parser now | Full control; preservation-first design from the start; in-core | Photopea's ratio: ~20 lines for the flattened composite, "at least 20 000" for structured content, over three years ([R1 §1.7](../research/R1-photopea-gimp-krita.md)); R2 rates Tier 3 at ~3–4 months and Tier 4 at 9–18 months "and still not lossless" | **Rejected for v1**, planned for Phase 4+ |
| `ag-psd` for structure + Rust for channel codecs | Best of both on the hot path | Two-sided complexity before we know where the time goes | **Deferred** — this is the likely first step of the Phase 4 port |

**Decision.** `ag-psd` (latest) performs PSD/PSB parsing and writing through Phase 3, running **off the main thread in a worker or `utilityProcess`** because `readPsd` is synchronous, and always with **`useImageData: true`** — never the canvas path, because canvas 2D stores premultiplied alpha and `putImageData` → `getImageData` is **not lossless for partially transparent pixels** ([R2 §5.4](../research/R2-psd-format-agpsd.md)). Decoded pixel data is transferred into the Rust tile store tile-by-tile; ag-psd's output is never the document representation, only a decoding stage. `07-File-Formats.md` §6 owns the gap list and must be updated to reflect A4.

**Port triggers.** A Rust port of PSD I/O begins when **any one** of the following is true:

1. **Performance:** PSD open exceeds the Part B §1 budget (hard 120 ms/MB + 40 ms/layer) on the Phase 3 corpus, and profiling attributes >40% of that to ag-psd rather than to tile ingestion.
2. **Preservation:** the unknown-block preservation requirement in `07-File-Formats.md` §1.1 cannot be met by patching ag-psd — preservation is Tier 3's cheapest large win and is non-negotiable.
3. **CMYK:** ADR-014's patch/fork proves larger than a bounded patch, at which point we own a fork already and porting becomes the better use of the same effort.
4. **iPad memory:** ag-psd's decode-time allocations (it maintains a running 2 GB budget decremented per bitmap, `psdReader.ts:655-670`) prove incompatible with the 400 MiB iPad ceiling, i.e. it materialises whole layers where we need tiles.
5. **Recomposite:** we implement PSD composite writing with our own compositor (OQ-01-09) and find the round-trip is cleaner with a single-language pipeline.

Until a trigger fires, the port does not begin. This is explicitly a "buy now, build when measured" decision.

**Consequences.**

*Positive.* Phase 1 gets real PSD reading in days rather than months, which is what makes the first-ninety-seconds demo possible. PSB and 16/32-bit arrive free, which per A4 removes two planned subprojects. Bug reports against ag-psd benefit from an active maintainer.

*Negative.* PSD I/O lives outside the Rust core and therefore outside the iPad-portable boundary — on iPad it runs in the WKWebView's JS, subject to the WebKit JS tax (~13% on JetStream 3, [R6 §3.3](../research/R6-cross-platform-strategy.md)) and to the memory ladder. A large decode is a spike in JS-heap pressure precisely where pressure is most dangerous. Polymorphic `imageData` requires a narrow, well-tested adapter layer.

*Forecloses.* Nothing permanently — the adapter boundary is deliberately narrow so the port replaces one module.

**Revisit if.** Any port trigger fires; or ag-psd becomes unmaintained (no release in 12 months), which converts this into a fork-or-port decision immediately.

**References.** Spine §2a **A4**; [R2 §5.3, §5.4, §6.3](../research/R2-psd-format-agpsd.md); [R6 §4.3](../research/R6-cross-platform-strategy.md); [R1 §1.7](../research/R1-photopea-gimp-krita.md); [ag-psd](https://github.com/Agamnentzar/ag-psd); `07-File-Formats.md` §1.2, §6.

---

## ADR-009 — Blend in gamma-encoded document space by default

**Status:** Accepted (amended by Spine A2)
**Date:** 2026-08-05
**Deciders:** Architecture

**Context.** There is a genuine conflict here between correctness-in-the-abstract and correctness-for-this-product, and it was resolved by Spine amendment A2.

R1's recommendation 6 is to *"make the document linear-float or f16 and convert only at I/O,"* and explicitly to **not** replicate GIMP's default of an 8-bit non-linear document with linear-light compositing, which forces a `u8 sRGB → linear float → composite → u8 sRGB` babl fish on every composite — "4× the memory traffic of an 8-bit compositor plus two transfer-curve evaluations" ([R1 §2.6](../research/R1-photopea-gimp-krita.md)). That is the right answer for a greenfield format and the performance argument is real.

It is the wrong answer for Psyclone. R3 establishes what Photoshop actually does ([R3 §7](../research/R3-blend-modes-compositing.md)):

> **"By default, Photoshop blends in the document's working RGB space, with the values gamma-encoded — i.e. blending is performed on the non-linear code values, not on linear light."** For sRGB documents that means blending sRGB-encoded 0–255 values directly. Multiply of `0.5 × 0.5 = 0.25` in *encoded* space, which in linear light is *not* the physical product of the two luminances.

The option exists — **Edit → Color Settings → Advanced → "Blend RGB Colors Using Gamma"** — but it is **off by default**, it is an **application preference rather than a document property** (there is a standing Adobe feature request, `12249621`, to make it per-document precisely because files do not carry it), and Adobe's own warning is the operative one for interop: *"When you select Blend RGB Colors Using Gamma, layered documents will look different when displayed in other applications than they do in Photoshop."*

R3's consequence statement is the decision: *"implement gamma-encoded blending as the default. 'Correct' linear-light blending will not match Photoshop."* Since PSD fidelity is the market wedge, a linear-blending Psyclone would produce visibly different composites from Photoshop on **every Multiply and Screen layer**, which defeats the entire purpose. Photopea reached the same conclusion for the same reason ([R3 §7](../research/R3-blend-modes-compositing.md), marked **[UNVERIFIED]** as inference from its stated fidelity goal and observed output).

There is a second, independent confirmation in the blend math itself: Photoshop's non-separable modes (Hue/Saturation/Color/Luminosity) use coefficients `0.3 / 0.59 / 0.11` applied to the **gamma-encoded** channel values — *luma*, not luminance, "despite the spec calling the function `Lum`" ([R3 §5](../research/R3-blend-modes-compositing.md)). A linear pipeline cannot reproduce those modes without un-doing its own linearization.

**The 32-bit carve-out is fidelity, not compromise.** Photoshop itself blends 32-bit float documents linearly, so matching it means blending linearly at 32-bit. This is not an exception to the rule; it is the rule applied correctly.

**Options considered.**

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| Linear-light blending throughout (R1's recommendation) | Physically correct; cleaner filter math; no double transfer-curve evaluation | Does not match Photoshop on any non-Normal mode; destroys the market wedge; cannot reproduce the `0.3/0.59/0.11` luma modes | **Rejected** |
| Gamma-encoded at all depths | Simplest single rule | Diverges from Photoshop at 32-bit, where Photoshop *is* linear | **Rejected** |
| **Gamma-encoded at 8/16-bit, linear at 32-bit, plus a per-document gamma-1.00 toggle** | Matches Photoshop at every depth; the toggle covers users who want colorimetric blending | Two blend spaces in the compositor; the toggle is a known-buggy feature in Photoshop itself | **Accepted** |

**Decision.** Spine C8 stands as amended. 8-bit and 16-bit documents blend in the document's working space, **gamma-encoded**. 32-bit float documents blend **linearly**. We additionally expose Photoshop's **"Blend RGB Colors Using Gamma"** as a **per-document** setting (Adobe's own users have been asking for exactly that since request `12249621`), stored in `.psy` and defaulted off, with an explicit interop warning in the UI when it is on. The browser must never be allowed to silently linearize: per R3's practical guidance, linearization is done **explicitly in the shader** (`pow(c, 2.2)` or the exact sRGB piecewise EOTF) rather than obtained via `SRGB8_ALPHA8` texture formats, because we need per-layer control and **alpha must stay linear** — R3 §7 point 9: *"Alpha is never gamma-encoded."*

**Consequences.**

*Positive.* Composites match Photoshop, which is the entire product thesis. Blend If, fill-versus-opacity and the non-separable modes all become reproducible rather than approximately reproducible. Storing 8-bit documents gamma-encoded avoids GIMP's per-composite round trip, so we get R1's performance objection resolved in the opposite direction from how R1 proposed to resolve it.

*Negative — and stated plainly, because A2 requires it.* **R1's performance argument is acknowledged and unaddressed.** Blending in gamma space means that any filter that genuinely needs linear light (physically-based blur, correct resampling, some sharpening) must linearize and re-encode around itself, paying exactly the transfer-curve cost R1 warned about, but locally rather than globally. We accept this. It is not a strong enough objection to override correctness, and confining the cost to the filters that need it is strictly better than paying it on every composite.

A second acknowledged cost: gamma-1.00 blending is **known-buggy in Photoshop**, so matching it means matching bugs or diverging. Adobe bug `15474990` (Photoshop 26.10.0) reports that with gamma 1.00 enabled, *"Pass Through groups don't actually pass through, they modify alpha from 50% to 25%"* — squaring behaviour consistent with alpha being gamma-transformed twice. We implement the *correct* behaviour and carry a regression test naming this bug, so the divergence is deliberate and documented.

*Forecloses.* A single-blend-space compositor. `05-Compositing-and-Rendering.md` must carry the blend space as an explicit parameter of every pass.

**Revisit if.** (a) Golden-image testing against the Phase 3 PSD corpus shows gamma-space blending failing to match Photoshop in cases linear blending would match — that would mean our model of Photoshop is wrong, not that the decision is wrong, and the ADR is the right place to record the correction; (b) PSD fidelity is demoted from the product thesis; (c) Adobe changes the default, which would be visible in a Photoshop release note.

**References.** Spine §2a **A2**, C8; [R3 §7](../research/R3-blend-modes-compositing.md), [R3 §5](../research/R3-blend-modes-compositing.md), [R3 §4.5](../research/R3-blend-modes-compositing.md); [R1 §2.6, §5](../research/R1-photopea-gimp-krita.md); [Adobe: Color settings in Photoshop](https://helpx.adobe.com/photoshop/using/color-settings.html); [Adobe bug 15474990](https://community.adobe.com/t5/photoshop-ecosystem-bugs/quot-pass-through-quot-groups-don-t-work-in-rgb-gamma-1-00-blending-mode/idi-p/15474990); [Adobe request 12249621](https://community.adobe.com/t5/photoshop-ecosystem-ideas/photoshop-make-quot-blend-colors-using-gamma-quot-a-document-setting/idi-p/12249621).

---

## ADR-010 — Straight alpha in the model, premultiplied on the GPU

**Status:** Accepted
**Date:** 2026-08-05
**Deciders:** Architecture

**Context.** Alpha representation is a correctness decision disguised as a storage decision, and R3 §3.2–3.3 settles both halves of it with different answers, which is why the split exists.

**Blending requires straight alpha.** W3C Compositing L1 §10 is explicit: *"The blending calculations must not use pre-multiplied color values."* The blend function `B()` is nonlinear in every mode except Normal, so feeding it `c = C·α` produces garbage. If a buffer is premultiplied it must be un-premultiplied (`C = c/α`) before `B()` and re-premultiplied after.

**Compositing is naturally premultiplied.** In premultiplied form, source-over is the branch-free `co = cs + cb·(1 − αs)`, `αo = αs + αb·(1 − αs)` — no division, associative, and **correct for filtering, mipmapping and interpolation**. Interpolating straight-alpha RGB across a transparent-to-opaque edge produces the classic dark or coloured halo. Since ADR-006 requires a mipmap pyramid and the GPU path does bilinear sampling constantly, this is not a theoretical concern.

**Precision decides where each lives.** R3 §3.3 quantifies the round-trip error for 8-bit premultiplied storage, `C → round(C·α·255)/255 → /α`: **at `α = 1/255` you retain barely 1 bit of colour.** Its rule is categorical: *"Never store premultiplied in 8-bit if a later stage will un-premultiply for blending."* Our persistent model is 8-bit U8 in v1 (Spine §3), and every stage after it un-premultiplies for blending, so premultiplied CPU storage is disqualified outright.

Two further constraints point the same way. PSD stores straight alpha, so straight-alpha storage removes a conversion on the most important I/O path in the product. And ag-psd's canvas path is lossy for exactly this reason — canvas 2D contexts store premultiplied alpha, so `putImageData` → `getImageData` "is *not* lossless for partially-transparent pixels" and "colors in transparent-ish regions get quantized" ([R2 §5.4](../research/R2-psd-format-agpsd.md)). That is the same 8-bit premultiplied round-trip error appearing in the wild.

On the GPU the arithmetic reverses: we composite into **floating-point** render targets — RGBA16F for 8-bit documents, RGBA32F for 16- and 32-bit documents (Spine **A6 / ADR-026**) — whose mantissa makes premultiplied round-trip error negligible, and where premultiplied form is what makes filtering, mip generation and the source-over accumulation correct and cheap.

**Options considered.**

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| Premultiplied everywhere | One representation; cheapest compositing | Catastrophic 8-bit precision loss at low alpha; wrong for `B()` without un-premultiply; lossy PSD round-trip | **Rejected** |
| Straight everywhere | Matches PSD; correct for `B()`; no precision loss | Halos on every bilinear sample and every mip level; source-over needs a division | **Rejected** |
| **Straight in the model, premultiplied in GPU textures, explicit conversion at the boundary** | Correct precision in storage, correct filtering on the GPU, matches PSD at I/O | One conversion point that must never be skipped or doubled | **Accepted** |

**Decision.** `TileData` holds **straight (non-premultiplied) alpha** at all bit depths. GPU textures hold **premultiplied** alpha at the document's render-target precision (RGBA16F at 8-bit, RGBA32F at 16- and 32-bit — A6 / ADR-026). Conversion is explicit, happens exactly at upload and download, and is a named function in the backend abstraction — never an implicit side effect of an API. `gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, ...)` and the canvas context's `premultipliedAlpha` attribute are **set deliberately and asserted at context creation**, because R3 §7 point 4 notes that mismatching them produces halos and the failure is visually subtle.

Inside the blend kernel, the sequence is: un-premultiply the backdrop where `αb > 0`, evaluate `B()`, re-premultiply, accumulate. R3's optimisation applies: when `αb == 0` the `B()` term is annihilated anyway (`αs·αb·B = 0`), so the un-premultiply is skipped on that branch and the kernel returns `Cs` directly.

**Consequences.**

*Positive.* No low-alpha colour destruction in the document, which is the difference between a soft-edged selection surviving twenty edits and turning grey. PSD import/export needs no alpha conversion. Mip generation and bilinear sampling are correct without halo artefacts. The 16F intermediate satisfies R3 §7 point 5 — 8-bit premultiplied intermediates lose up to 127 levels at low alpha, half-float does not.

*Negative.* Two representations, and a class of bug (double-premultiply, missed un-premultiply) whose symptom is a subtle halo rather than a crash. Mitigation is a golden-image test with a deliberately hostile input — a soft-edged gradient at α ∈ [1/255, 8/255] over a saturated backdrop — run on both backends every CI build.

*Forecloses.* Using GPU fixed-function blending for anything but Normal. R3 §3.3 is explicit that `glBlendFunc` cannot express `B()`; correct results need `KHR_blend_equation_advanced` (which covers only the PDF mode set, not Photoshop's Vivid/Linear/Pin/Hard Mix/Divide/Subtract/Darker/Lighter Color) or a ping-pong render target. We ping-pong, as Photopea does with `BLEND` disabled and all blending in the fragment shader ([R1 §1.3](../research/R1-photopea-gimp-krita.md)).

**Revisit if.** (a) The model moves to 16-bit or float as the *default* depth, which would make premultiplied storage precision-safe and worth re-costing; (b) a backend gains a blend extension covering the full Photoshop mode set, which would change the ping-pong decision but not this one.

**References.** [R3 §3.2, §3.3, §7](../research/R3-blend-modes-compositing.md); [R2 §5.4](../research/R2-psd-format-agpsd.md); [R1 §1.3](../research/R1-photopea-gimp-krita.md); [W3C Compositing and Blending Level 1](https://www.w3.org/TR/compositing-1/).

---

## ADR-011 — iPadOS via WKWebView/Capacitor first, SwiftUI as escape hatch

**Status:** Accepted
**Date:** 2026-08-05
**Deciders:** Architecture

**Context.** iPadOS is a committed second platform (Spine §0), and Electron cannot go there at all ([R6 §3.9](../research/R6-cross-platform-strategy.md)). The received wisdom — that a WKWebView app is an interpreted, GPU-starved, input-starved second-class citizen — was true and is now wrong on all three counts. R6 §3 supplies three enabling findings, each of which independently removed a blocker:

**(1) WKWebView gets JIT.** This is the correction most analyses get wrong. `JavaScriptCore` embedded *in your app's process* (`JSContext`) runs interpreter-only because your process lacks the `dynamic-codesigning` entitlement gating `MAP_JIT`. But **WKWebView is out-of-process**: JS executes in a system-provided `com.apple.WebKit.WebContent` XPC service that *does* hold the entitlement. R6's evidence is a developer complaining that WKWebView's **"OMG" JIT tier is too aggressive** for a >15 MB WASM WebGL game, causing framerate and thermal problems, and asking for a way to disable it — with no public API to do so ([Apple forums 721315](https://developer.apple.com/forums/thread/721315)). As R6 puts it: *"You cannot have a JIT-tiering complaint without a JIT."* A Capacitor/WKWebView shell therefore runs our TypeScript+WASM editor **with full JIT and full WASM tiering**.

**(2) WebGPU in Safari 26 reaches WKWebView.** WebGPU shipped **enabled by default in Safari 26** for macOS, iOS, iPadOS and visionOS ([WebKit blog, WWDC25](https://webkit.org/blog/16993/news-from-wwdc25-web-technology-coming-this-fall-in-safari-26-beta/)), and an Apple engineer confirmed the WKWebView story on the developer forums: *"These feature flags only impact Safari and not WebKit generally. For WKWebView, the feature will work when it's enabled by default"* ([Apple forums 770862](https://developer.apple.com/forums/thread/770862)). On iOS 18.2 Safari flags did **not** grant WKWebView GPU access; on iOS 26+ they do. R6 calls this "a genuinely large 2026 change": **the same WebGPU compute kernels run in Electron on desktop and in a WKWebView on iPad.**

**(3) Pencil pressure, tilt and coalesced events are all exposed.** `Touch.force` (0–1) works for Apple Pencil in **Safari and WKWebView**, with finger touches reporting 0 and `touchType === 'stylus'` distinguishing them. `altitudeAngle`/`azimuthAngle` arrived in **Safari 18.2**. **`getCoalescedEvents()` and `getPredictedEvents()` also landed in Safari 18.2**, closing exactly the high-frequency-input gap a 2023 forum thread complained about (240 Hz `pointermove` on iPad Pro, dropping to 120 Hz in Low Power Mode, with no coalesced events). `desynchronized: true` on the 2D context reduces latency further ([R6 §3.8](../research/R6-cross-platform-strategy.md)).

WASM support is adequate: **SIMD** since Safari 16.4 (March 2023) — table stakes given Adobe's measured 3–4× — exception handling since 16.4, GC since 18.2, threads available but requiring COOP/COEP cross-origin isolation, which we control in a Capacitor bundle. **Memory64 is not in Safari.**

**The remaining constraint is memory, and it is the real one.** wasm32 caps the address space at 4 GB regardless of device, and Safari has no Memory64 to relieve it. WebKit's pressure ladder is conservative at 50%, **strict at 65% where it "deletes all the compiled JavaScript"**, and kills at 100% — so the app gets *slower* before it dies. Photopea's field data: Safari kills it above ~1 GB, affecting 150k+ users. Godot hit a related wall: a 2 GB `WASM_MEM_MAX` default caused OOM at init on iOS 16.2 Safari, where **256 MB worked**. iOS also enforces a separate canvas memory cap — *"Total canvas memory use exceeds the maximum limit (224 MB)"*. And note that `com.apple.developer.kernel.increased-memory-limit` and `extended-virtual-addressing` apply to **your app process, not the WebContent process** — they do not raise the WKWebView ceiling (**[UNVERIFIED]** whether they propagate at all; R6 says assume they do not).

The performance tax is quantified and survivable. Microsoft's Chromium-Edge-on-iOS prototype, benchmarked on iOS 26.5.1 (June 2026): Speedometer 3.1 49.27 vs 38.3 (+28.6% for Blink), **JetStream 3 306.35 vs 270.9 (+13.1%)**, MotionMark 1.3.1 4,773.52 vs 4,673.68 (+2.1%). R6: *"JetStream 3 is the number that matters for you — ~13% is your JS/WASM tax on iPad. Annoying, not disqualifying."*

The DMA alternative-engine carve-out is dead: **as of June 2026, more than two years after the compliance deadline, no browser vendor has shipped an alternative engine on iOS.** R6: *"You will never use this. Do not let it into your plan."*

**Options considered.**

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| **Capacitor / WKWebView shell over the same TS+WASM app** | JIT, WebGPU, SIMD, pressure/tilt/coalesced events all present; iPad becomes "build a shell + redesign the touch UI"; R6 cost multiplier 1.2–1.8 | ~13% JS/WASM tax; 400 MiB practical budget; no native low-latency Pencil path | **Accepted** |
| Native SwiftUI shell over the Rust core as XCFramework | Native input latency; native memory entitlements apply to *our* process; best feel | 2–4 months; a second UI codebase; a second design system | **Accepted as the escape hatch, not the first move** |
| Tauri iOS | Rust-native shell; smaller | "Workable-but-young"; **[UNVERIFIED]** production readiness in 2026 | **Rejected for now** |
| Skip iPadOS | Saves everything | Contradicts Spine §0 | **Rejected** |

**Decision.** The iPad ships first as a **Capacitor/WKWebView shell** around the same TypeScript + WASM application, targeting **iPadOS 26+** as the minimum so that WebGPU-in-WKWebView is available by default rather than by flag. The tile cache budget on iPad is **400 MiB, hard, not user-raisable** (Spine C3). COOP/COEP headers are set by the bundle so threads and `SharedArrayBuffer` are available. The real work is the **touch UI redesign**, not the port — R6 is explicit that this is where the cost lives, and Krita's Android experience generalises: *"the code moves, the interaction model does not."*

**The escape hatch is designed for, not merely hoped for.** If input latency proves unacceptable in user testing, the WKWebView shell is replaced by a **SwiftUI shell over the same Rust core compiled as an XCFramework** (`cargo build --target aarch64-apple-ios`, `lipo` the simulator slices, package as XCFramework, distribute as a Swift Package; `uniffi-rs` for the API surface, hand-rolled zero-copy for the pixel path). R6 prices this at **2–4 months, not a rewrite** — *"That optionality is the entire point of the Rust core."* The consequence for design today: nothing in the core may assume a browser API, and the GPU abstraction's ~20 methods must be implementable over Metal without redesign.

**Consequences.**

*Positive.* One application, two shells. WebGPU compute kernels are shared verbatim. Bug fixes land on both platforms simultaneously. The App Store position is clean: guideline 2.5.6 targets *browsers*, and an editor embedding WKWebView to render its own bundled UI "is not browsing the web and is routinely shipped"; guideline 2.5.2 means we bundle everything and never hot-load functionality, which we were going to do anyway.

*Negative.* We will not match Procreate on brush feel. R6 is unambiguous: *"the native low-latency Pencil path (PencilKit-class ~9 ms end-to-end)"* is unavailable to web canvas, and *"if 'brush feel' is your differentiator, web tech on iPad loses."* Psyclone's differentiator is layer/adjustment/compositing power, and R6's assessment of that case is "it is fine" — but this must be stated in product materials rather than discovered by reviewers. The 400 MiB budget means Profile C documents (Part B §2) simply do not open on iPad without proxy editing.

*Forecloses.* Any desktop feature that depends on Node, a native addon, or an Electron API without a WKWebView-side fallback. ADR-012 governs that boundary.

**Revisit if.** (a) Input-latency user testing fails — take the SwiftUI hatch; (b) Safari ships Memory64, which would materially raise the ceiling and is R6's named "reconsider the whole plan" trigger; (c) an alternative browser engine actually ships on iOS at scale (R6: none has, two years post-DMA, and OWA documents why none will); (d) Apple exposes a lower-latency canvas present path for WKWebView.

**References.** [R6 §3.1–3.9](../research/R6-cross-platform-strategy.md), [R6 §4.1](../research/R6-cross-platform-strategy.md); [WKWebView JIT thread](https://developer.apple.com/forums/thread/721315); [WebGPU in WKWebView](https://developer.apple.com/forums/thread/770862); [WebKit WWDC25 / Safari 26](https://webkit.org/blog/16993/news-from-wwdc25-web-technology-coming-this-fall-in-safari-26-beta/); [Safari 18.2 features](https://webkit.org/blog/16301/webkit-features-in-safari-18-2/); [Microsoft WebKit benchmark, June 2026](https://www.macrumors.com/2026/06/17/webkit-rule-costs-ios-users-browser-performance/); [Capacitor iOS](https://capacitorjs.com/docs/ios); [Mozilla: Rust → Swift packages](https://mozilla.github.io/application-services/book/design/swift-package-manager.html).

---

## ADR-012 — Node/`napi-rs` native addon for desktop-only hot paths

**Status:** Accepted
**Date:** 2026-08-05
**Deciders:** Architecture

**Context.** WASM covers most of what we need and avoids native builds entirely — one artifact, all platforms, no `@electron/rebuild`, no Electron-version coupling, no code-signing of native binaries, and it runs inside the renderer sandbox ([R4 §6](../research/R4-electron-gpu-constraints.md)). The planning number for compute-bound imaging code is **1.3–1.6× native**, with WASM SIMD closing most of the gap and Adobe's measured 3–4× average SIMD speedup meaning a vectorized WASM filter comfortably beats a scalar native one ([R6 §4.2](../research/R6-cross-platform-strategy.md)).

R4 §6 draws the line precisely. **Worth going native:** libraw/RAW decoding (huge C++ codebase, vendor-specific formats, needs threads and SIMD); OpenColorIO; libtiff/OpenEXR/JPEG-XL/HEIF; OS integration with no web API — **ICC profile reading**, WinTab, desktop-wide eyedropper, printer/CMYK stacks; and anything needing >4 GB in one address space or **memory-mapped files, which WASM cannot do**. **Not worth going native:** LittleCMS/ICC transforms (good WASM builds exist — ADR-020); per-pixel filters, resampling and blend modes (GPU, or WASM+SIMD); PNG/JPEG/WebP encode-decode, since the browser already does these and `createImageBitmap()` gives off-main-thread decode for free.

The ICC case is forced rather than chosen. **There is no Electron API to read the raw display ICC profile** — verified from Electron source, `Display.colorSpace` is a `gfx::ColorSpace::ToString()` string, already lossily reduced from the ICC data, with **no ICC bytes**. Worse, Chromium reads the OS profile then **approximates it as a parametric matrix + transfer function**; `ui/gfx/icc_profile.h` carries `IsColorSpaceAccurate()`, which returns false when transfer functions had to be approximated, and that signal is not exposed to JS. LUT-based display profiles — exactly what a hardware calibrator produces — are **not applied faithfully**. R4 §5's conclusion: *"you cannot rely on Chromium for calibrated-monitor soft-proofing… Read the ICC profile via a native addon, not via Electron. There is no way around this."*

**The V8 memory cage shapes the API, not just the build.** Pointer compression caps the V8 heap at 4 GB per process, and **externally-backed `ArrayBuffer`s are forbidden** since Electron 21. A native addon **cannot** `malloc()` a 500 MB image buffer and hand V8 a zero-copy view over it. The two documented workarounds are `napi_create_buffer_copy` (a full memcpy of everything you return) or `napi_create_buffer` first, with the native library decoding *into* the pre-allocated buffer. R4 §6: for an editor moving hundreds of MB per operation, **the second is mandatory** — *"design your native API as 'here is a destination buffer, fill it' rather than 'return me a buffer.'"*

**Options considered.**

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| No native addon at all | Simplest distribution; one artifact | No real ICC reading, no calibrated soft-proofing, no libraw, no mmap | **Rejected** — kills a professional requirement |
| **One `napi-rs` addon in a `utilityProcess`** | Node-API is ABI-stable, so no rebuild per Electron major; cleanest distribution model; isolates crashes from the UI | 6–8 platform-arch builds; CI cost; fill-my-buffer API discipline | **Accepted** |
| `neon` | Rust binding, similar shape | crate at 1.2.0-alpha.0 (2025-12-05), ~¼ the downloads of napi; less active | **Rejected** |
| `node-gyp` / `node-addon-api` C++ | Mature; wraps legacy C libraries well | We have no legacy C++; PkgPulse rates napi-rs "the unambiguous choice" for greenfield | **Rejected** |
| Many small addons | Fine-grained | N× the distribution matrix and N× the signing surface | **Rejected** — R4's recommendation is "one native addon max" |

**Decision.** Exactly **one** native addon, written with **`napi-rs`** (crate `napi` 3.12.0, `@napi-rs/cli` 3.8.2), built against **Node-API 10** (supported in Node 22.14.0+, 23.6.0+ and all later, therefore Node 24 / Electron 41–45), loaded in a **`utilityProcess`** rather than a renderer.

**What goes native:**

| Capability | Why native |
|---|---|
| Display ICC profile reading (ColorSync / `GetICMProfile` / colord+`_ICC_PROFILE`) | No web or Electron API exists; required for calibrated soft-proofing |
| RAW decode (libraw) | Vendor formats, frequent updates, threads + SIMD; run isolated from the UI |
| Memory-mapped scratch and large-file streaming I/O | WASM cannot mmap; the scratch store's desktop impl benefits directly |
| Large-file codecs beyond the browser's set (TIFF, OpenEXR, JPEG-XL, HEIF) as they are scheduled | Format breadth; not in Phase 1 |
| WinTab, **if** OQ-00-06 resolves in favour | Chromium consumes Windows Ink and does not implement WinTab; there is no browser-level workaround |

**What explicitly does not go native:** the compositor, the tile store, blend math, filters, adjustments, the document model, history, PSD parsing (ADR-008), and colour transforms (ADR-020 — LittleCMS runs as WASM). Everything in that list must run identically on iPad, and anything native is by definition absent there.

**Every native entry point takes a caller-allocated destination buffer.** No native function returns an owned buffer. This is a hard API rule, enforced by review, and it exists solely to dodge the memory-cage copy tax.

**Distribution cost, priced.** Per R4 §6, the minimum matrix is `win32-x64`, `win32-arm64`, `darwin-x64`, `darwin-arm64`, `linux-x64`, `linux-arm64`, realistically plus **glibc and musl** Linux variants, taking us to **8 targets**. Each needs a CI runner or cross-compile toolchain. `napi-rs` publishes each platform-arch as a **separate npm package listed under `optionalDependencies`** so npm installs only the needed one — the model SWC and Rolldown use, and the cleanest available. The consensus R4 quotes is the operating rule: *"Users should never need to compile from source — always ship pre-built binaries."* Budget an additional **20–60 MB** of installed size if libraw and an ICC library are bundled.

**Consequences.**

*Positive.* Node-API's ABI stability means Electron major bumps do **not** require rebuilding the addon — which is the single largest ongoing cost avoided, given ~6 Electron majors per year. A `utilityProcess` can be bound to a session, supports `MessagePortMain` transfer, and keeps a libraw crash out of the UI process.

*Negative.* Eight build targets in CI, each needing to stay green. Code signing now covers native binaries as well as the app. A feature that only exists natively is a feature that does not exist on iPad, so every such feature needs an explicit, documented degradation.

*Forecloses.* Zero-copy hand-off of native-allocated pixel buffers to JS, permanently, for as long as the V8 cage exists.

**Revisit if.** (a) The addon's platform matrix costs more CI maintenance than the capabilities are worth, in which case ICC reading alone (the irreducible case) stays and the rest moves to WASM; (b) V8 relaxes the external-`ArrayBuffer` prohibition; (c) WASM gains file-mapping capability, which would move scratch I/O back across the line.

**References.** [R4 §6](../research/R4-electron-gpu-constraints.md), [R4 §5](../research/R4-electron-gpu-constraints.md), [R4 §1](../research/R4-electron-gpu-constraints.md); [R6 §4.1–4.2](../research/R6-cross-platform-strategy.md); [Node-API version matrix](https://nodejs.org/api/n-api.html); [NAPI-RS](https://napi.rs/); [Electron and the V8 Memory Cage](https://www.electronjs.org/blog/v8-memory-cage); [utilityProcess](https://www.electronjs.org/docs/latest/api/utility-process); [PkgPulse 2026 comparison](https://www.pkgpulse.com/guides/node-gyp-vs-prebuild-vs-napi-rs-native-nodejs-addons-2026).

---

## ADR-013 — Storage tile 128×128, GPU batched over 512×512 atlas pages

**Status:** **Accepted** — default 128 locked by Phase 1 `bench/tile-size-sweep` (P1-35, 2026-08-07)
**Date:** 2026-08-05 (locked 2026-08-07)
**Deciders:** Architecture

**Context.** Per Spine amendment A1. This is the one constant in the system that pulls in two directions at once, and the honest position is that it is a measurement, not an opinion.

**The Krita-64 counterargument, stated at full strength.** R1 argues for Krita's **64×64** and explicitly rejects GEGL's 128×128. Krita's `__TILE_DATA_WIDTH/HEIGHT` are both 64; at RGBA8 that is **16 KiB per tile, which is L1/L2-resident**, and R1 §3.8 attributes Krita's CPU speed to precisely that combination: small tiles + O(1) COW + tile-granular undo + a scheduler with explicit concurrency contracts + iterators that degrade to `memcpy`-shaped contiguous runs. R1's verdict row is unambiguous: *"64×64×4B = 16 KB fits L1/L2, makes COW cheap, and is the only model that survives 100-megapixel documents in a 4 GB heap."* GEGL, at 128×128 and a common working format of `RGBA float` (16 B/px), pays **256 KiB per tile** — 16× Krita's byte cost — and R1 rejects that too.

**Why that argument does not transfer unchanged.** It is correct *for a CPU-primary compositor*, which Krita is and we are not. Three of our constraints push the number up:

1. **The UI/core boundary is a cost** (Spine Rule 3). Tile-granular scheduling, hashing and diffing scale with tile *count*, not tile bytes.
2. **The compositor is GPU-first.** A tile is a texture upload or a render-target region; more tiles means more draw calls and state changes, which is the fourth cost centre in Part B §3.
3. **Scratch I/O favours larger records.** OPFS and Node `fs` both have per-operation overhead in the tens of microseconds; 16 KiB records make paging syscall-bound.

Tile counts for a 6000×4000 layer, grid-aligned (`ceil(6000/T) × ceil(4000/T)`):

| Tile | Grid | Tiles | Bytes/tile @ RGBA8 | Bytes/tile @ RGBA16F | Full-coverage layer |
|---|---|---|---|---|---|
| 64×64 | 94 × 63 | **5,922** | 16 KiB | 32 KiB | 92.5 MiB |
| **128×128** | 47 × 32 | **1,504** | **64 KiB** | **128 KiB** | **94.0 MiB** |
| 256×256 | 24 × 16 | **384** | 256 KiB | 512 KiB | 96.0 MiB |
| 512×512 | 12 × 8 | 96 | 1 MiB | 2 MiB | 96.0 MiB |

**Ruling (A1, as revised 2026-08-06).** Storage tile **defaults to 128×128**, carried as a **per-`TileStore` field** (`tileSize`) persisted in `.psy` — *not* a compile-time constant — with permitted values 64/128/256/512 and nothing else, and **GPU work is batched over 512×512 atlas pages composed of storage tiles**, so the GPU never sees storage granularity. That decoupling is the point: it buys GPU batching without paying GPU-shaped COW granularity, instead of trading one pressure against the other. 128×128 sits at the midpoint of the two credible arguments, and it is the value GEGL independently chose for a tiled compositor with a scratch backing store, which is a closer analogue to our design than Krita's in-memory model.

**Two documented conformance defects, both now closed (2026-08-06).**

- **`04-Document-Model.md` §5.1, §5.2, §5.8 and §9.3 formerly specified 256×256**, citing an earlier Spine text. Doc 04's conformance pass corrected all four to **128**, including the §5.8 worked example, `DEFAULT_TILE_SIZE`, the §9.3 manifest example and OQ-04-01's framing. The traffic ran both ways: revised A1 **adopted doc 04's per-store `tileSize` mechanism** while overriding its 256 default. Closed (OQ-08-02). Part B §2 of this document uses 128 throughout.
- **Spine A1's original parenthetical "(64 KB at RGBA8, 256 KB at RGBA16F)" was arithmetically wrong on the second figure.** 128 × 128 × 4 channels × 2 bytes = **131,072 B = 128 KiB**; 256 KiB is the RGBA32F figure (4 bytes/channel). The 64 KiB RGBA8 figure was correct. Revised **A1 rule 5** now carries the corrected arithmetic and credits this document. Closed (OQ-08-01).

**Options considered.**

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| 64×64 (Krita) | L1/L2 residency; finest COW granularity; cheapest small edits | 5,922 tiles per 6000×4000 layer × 25 layers = ~148k schedulable units; syscall-bound paging | **Rejected pending benchmark** |
| **128×128 (GEGL's choice, and ours)** | Balanced; 1,504 tiles/layer is tractable; 64 KiB records are bandwidth-bound not syscall-bound; 4×4 composes exactly into a 512² atlas page | Coarser COW than 64; still 4× the clone cost of 64 on a one-pixel edit | **Accepted** |
| 256×256 | Fewest units to schedule; best scratch record size | 256 KiB COW clone for a 12 px brush dab; 1 MiB tiles at F32 thrash L3; dangerous allocation granularity under a 400 MiB iPad budget | **Rejected pending benchmark** |
| **Per-store field, default 128 (revised A1's ruling)** | Optimal per workload; makes the default a migration-safe tuning knob rather than an irreversible commitment; lets an F32 store differ from an 8-bit one | Every consumer must handle N sizes; atlas packing becomes dynamic; a compile-time constant would have codegen'd better | **Accepted** — per-store `tileSize`, default 128, values 64/128/256/512 only |

**Decision.** `tileSize` is a **per-`TileStore` field**, persisted in `.psy` and carried through migration, permitted values 64/128/256/512, **defaulting to 128 at every bit depth**. GPU batching over **512×512 atlas pages** of storage tiles. The default is **provisional until measured**, and `09-Implementation-Roadmap.md` carries a Phase 1 exit criterion — but because the value is per-store and persisted, changing it later is a default change plus a migration note, not a rewrite.

**The Phase 1 benchmark that locks the default** (`bench/tile-size-sweep`, Part B §5): drive the compositor and tile store with the store's `tileSize` as a run parameter; run 64, 128 and 256 against the Profile B document (6000×4000, 25 layers, 8-bit) plus a Profile A document, on the CPU path and the GPU path, on Windows/NVIDIA, macOS/Apple Silicon and iPad. Metrics: brush-dab p95 latency; full-viewport composite time; COW bytes cloned per 1,000-dab stroke; tile-index operations per frame; cache eviction rate at both the 1 GiB and 400 MiB budgets; GPU draw calls and pipeline switches per frame; scratch write throughput. **Decision rule: 128 stays unless another size wins by ≥10% on brush-dab p95 latency *or* ≥10% on composite time without losing more than 5% on the other.** The result is written back into this ADR and the status changes to Accepted.

**Measurement (P1-35, 2026-08-07).** `cargo test -p psyclone-bench --benches` rewrote `bench/tile-size-sweep.json` on the developer Windows host. Store-path synthetic rows (p50 ms):

| tileSize | depth | p50 ms | vs 128/U8 |
|---|---|---|---|
| 64 | U8 | 279.4 | ~0% |
| **128** | **U8** | **279.9** | baseline |
| 256 | U8 | 279.2 | ~0% |
| 512 | U8 | 344.5 | **+23%** (worse) |
| 256 | F32 | 349.7 | worse |
| 512 | F32 | 345.9 | worse |

Neither 64 nor 256 wins ≥10% over 128 on this path; 512 loses clearly. **Default remains 128 at every bit depth.** Full brush-dab + multi-OS GPU confirmation remains continuous validation (pinned reference machine), not a reopening of the default.

**Consequences.**

*Positive.* One constant means the Rust compiler can specialise every tile loop; `128` is a power of two so index math is shifts. 4×4 composition into a 512² atlas page is exact, with no padding waste. 64 KiB records are a comfortable size for both OPFS and Node `fs`.

*Negative.* A single-pixel edit clones 64 KiB. A 12 px brush dab dirties one tile where a 64² store would dirty one smaller tile — ADR-015's `FixedBuffer` is the mitigation, ensuring the COW cost is paid once per dirty tile per *stroke*, not per dab. At RGBA16F a tile is 128 KiB, which is L2-scale rather than L1-scale, so CPU filter kernels must be written to stream rather than to assume residency.

*Forecloses.* Per-store tile sizes, and therefore the `04-Document-Model.md` §5.1 escape of "128 for F32 stores." If F32 proves to need a different size, that is a new ADR and a per-depth constant, not a runtime field.

**Revisit if.** The Phase 1 benchmark says so — that is the entire point. Additionally: (a) if the F32 document path (v3) measures L3 thrash attributable to tile size; (b) if the iPad eviction rate at 400 MiB exceeds `bench/cache-thrash` thresholds and a smaller tile demonstrably reduces it.

**References.** Spine §2a **A1**; [R1 §3.1, §3.8, §2.1, §5](../research/R1-photopea-gimp-krita.md); [Krita `kis_tile_data_interface.h`](https://invent.kde.org/graphics/krita/-/blob/master/libs/image/tiles3/kis_tile_data_interface.h); [GEGL `gegl-config.c`](https://gitlab.gnome.org/GNOME/gegl/-/blob/master/gegl/gegl-config.c); `04-Document-Model.md` §5.1 (defect); `09-Implementation-Roadmap.md` Phase 1 exit criteria.

---

## ADR-014 — CMYK read deferred to Phase 4, as an ag-psd patch/fork

**Status:** Accepted
**Date:** 2026-08-05
**Deciders:** Architecture

**Context.** Per Spine amendment A5. The Spine's §3 table says "CMYK is read-only until v3," which reads as though CMYK reading is free because the PSD library provides it. R2 verified against source that it is not: **`readPsd` throws `Color mode not supported` for CMYK, Lab, Multichannel and Duotone.** There *is* a CMYK decode branch in `readImageData` (`psdReader.ts:975-1000`, with `cmykToRgb`), but it is **unreachable because the header check rejects colorMode 4 first**. R2's assessment: *"So CMYK support is written but disabled. Enabling it would be a small patch if you need it"* ([R2 §5.3](../research/R2-psd-format-agpsd.md)).

There is a second trap R2 documents: **CMYK values are stored inverted** (0 = full ink), and `ag-psd`'s `cmykToRgb(..., true)` takes an invert flag for exactly this ([R2 §7.4](../research/R2-psd-format-agpsd.md)). Getting CMYK "working" without correct inversion and without a real ICC-based CMYK→RGB transform produces plausible-looking, wrong colour — the worst possible failure mode for a product whose thesis is fidelity.

**Options considered.**

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| Ship CMYK read in v1 as the Spine's §3 table implies | Matches the stated table | Requires a patch/fork plus correct inversion plus a real ICC CMYK profile pipeline (ADR-020) that does not exist until Phase 4 | **Rejected** |
| Never read CMYK | Simplest | Print-oriented users hit a hard wall on files they routinely receive | **Rejected** |
| **Defer CMYK read to Phase 4, scoped explicitly as "patch or fork ag-psd"; convert to RGB on import with a visible provenance note until then** | Honest; sequences CMYK behind the colour-management work it actually depends on; the interim behaviour is usable | Users see a conversion notice rather than native CMYK | **Accepted** |

**Decision.** CMYK **read** moves to **Phase 4** and is explicitly scoped as "patch or fork `ag-psd`" (OQ-01-10 decides which; patching upstream is better citizenship, a vendored fork is faster and under our control). CMYK **write** and CMYK **editing** remain out of scope through v2. Until the patch lands, a CMYK PSD is **converted to RGB on import** with a **clear, non-dismissable provenance note** recorded on the document and surfaced in the UI, so the user knows the file they are editing is not the file they opened. `07-File-Formats.md` and `01-Feature-Inventory-and-Prioritization.md` must reflect this sequencing.

**Consequences.**

*Positive.* No half-working CMYK. The dependency order is honest: CMYK conversion is meaningless without the ICC transform chain from ADR-020, so sequencing it after that work removes a class of wrong-colour bugs. The provenance note is reusable infrastructure — every lossy import needs one.

*Negative.* Print-oriented users are told "converted to RGB" for two phases. Some of them will leave. That is the correct trade against shipping colour we cannot defend.

*Forecloses.* Claiming CMYK support in v1 marketing. `00-Vision-and-Scope.md`'s comparison table must not imply it.

**Revisit if.** (a) The patch proves genuinely trivial *and* an ICC CMYK path exists earlier than planned — then it can move forward, but not before ADR-020's transform chain is proven; (b) corpus analysis of real user files shows a CMYK share large enough to reprioritise (>10% would qualify); (c) ag-psd upstream enables the branch itself, which removes the fork question entirely.

**References.** Spine §2a **A5**; [R2 §5.3, §7.4](../research/R2-psd-format-agpsd.md); OQ-01-10; `07-File-Formats.md` §6.

---

## ADR-015 — `FixedBuffer` (flat, transient) alongside tiled persistent storage

**Status:** Accepted
**Date:** 2026-08-05
**Deciders:** Architecture

**Context.** Per Spine amendment A3. Spine C1 says no *persistent layer* is ever one contiguous buffer, and an early reading of it appeared to forbid flat buffers entirely. R1 recommends Krita's `KisFixedPaintDevice` — a deliberately flat, contiguous, non-tiled buffer used for brush dabs — because SIMD dab compositing over a tiled structure is painful, and because dab caching depends on it. Krita's own numbers for the surrounding machinery: `KisDabCache` makes benchmarks *"up to 2 times faster"* and *"Artists report up to 20% speed gain while painting"* ([R1 §3.6](../research/R1-photopea-gimp-krita.md)).

A3's ruling is that this was never a contradiction — C1 was underspecified. C1 governs **persistent layer storage**. A short-lived, bounded, flat buffer is a different thing.

The performance argument is concrete. A brush stroke emits hundreds to thousands of dabs. Compositing each dab directly into the tiled store means, per dab: an index lookup, a possible COW clone, a mip invalidation, an extent union, and a cache touch — and at ADR-013's 128×128 with 64 KiB tiles, a COW clone per dab is a catastrophic amount of copying. Accumulating dabs into a flat dab-sized buffer and blitting at stroke-segment granularity pays each of those costs **once per dirty tile per stroke**. Krita's `KisSequentialIterator` demonstrates the same principle at the read side: its fast stride mode hands you a contiguous run to process with a tight loop or SIMD, and is documented as *"about twice faster(!) than a usual hline iterator"* for pixel-by-pixel work ([R1 §3.7](../research/R1-photopea-gimp-krita.md)).

**Options considered.**

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| Tiles only, no exceptions | One storage type; no rules to police | Per-dab COW clones; SIMD kernels fight the tile grid; loses dab caching | **Rejected** |
| Flat buffers freely usable anywhere | Fast kernels everywhere | Reintroduces exactly the design that dies on iPad; C1 becomes advisory | **Rejected** |
| **`FixedBuffer`: flat, contiguous, *bounded*, *transient*, sanctioned for a named list of uses** | Fast SIMD kernels and dab caching, with the iPad-lethal case structurally excluded | A rule that must be enforced by review and by API shape | **Accepted** |

**Decision.** A `FixedBuffer` type — flat, contiguous, **bounded**, **short-lived** — is explicitly sanctioned for: **brush dabs**, **filter working buffers**, and **selection scratch**. It carries two hard invariants: it **must be bounded (dab-sized or kernel-window-sized, never canvas-sized)**, and it **must never be retained across frames**. `04-Document-Model.md` §5 and `06-Tools-Specification.md` specify it in detail; this ADR only sanctions it and fixes the invariants.

The invariants are enforced structurally, not by convention: `FixedBuffer` allocation goes through a pool with a compile-time maximum extent, allocation beyond it is a `Result::Err` rather than a large allocation, and debug builds assert that no `FixedBuffer` survives a frame boundary. `[INFERRED]` — the specific enforcement mechanism is a design choice; the invariants are the Spine's.

**Consequences.**

*Positive.* SIMD dab compositing is straightforward, which matters because the brush is the most latency-sensitive path in the product (Part B §1). Dab caching becomes possible, with Krita's measured 2× benchmark and ~20% felt improvement as the reference for what it is worth. Filter kernels get contiguous working memory without fighting the tile grid. Pooling means a stroke does not allocate per dab.

*Negative.* Two storage types means two code paths and a rule to police. The blit from `FixedBuffer` to tiles is a real boundary with real bugs available at it — partial tile coverage, edge clamping, and the dirty-rect union all have to be right.

*Forecloses.* Nothing structural. It explicitly does **not** license a canvas-sized flat buffer for any purpose, which is the failure mode C1 exists to prevent.

**Revisit if.** (a) The bounded/transient invariants prove unenforceable in practice and canvas-sized flat buffers start appearing — then the type is removed and the cost is paid in the tiled path; (b) tile-direct dab compositing measures competitive at ADR-013's final tile size, which would make the second type unnecessary.

**References.** Spine §2a **A3**, C1; [R1 §3.6, §3.7, §5](../research/R1-photopea-gimp-krita.md); [KisDabCache](https://invent.kde.org/graphics/krita/-/blob/master/plugins/paintops/libpaintop/kis_dab_cache.h); OQ-01-01 (now closed by A3).

---

## ADR-016 — UI state: Zustand + XState, no document state in React

**Status:** Accepted
**Date:** 2026-08-05
**Deciders:** Architecture

**Context.** A coding agent left to itself will reach for Redux Toolkit or for `useState` everywhere, and both are wrong here for the same reason: they invite putting document state into React. Spine Rule 2 says React owns zero pixels and must never appear in a per-frame render path. The state library must make that easy rather than merely permitted.

There are three genuinely distinct kinds of state and conflating them is the actual failure mode:

1. **Document state** — layers, masks, pixels, history. Owned by the Rust core. React sees a **mirrored read-model**: a small, flat, plain-object projection updated by coarse change notifications from the core, never a live view of core data.
2. **Session/UI state** — panel layout, active tool, zoom, colour swatches, dialog open/closed, preferences. Genuinely React's.
3. **Interaction state** — tool and gesture state machines, which Spine Rule 4(c) explicitly assigns to TypeScript. These are state *machines* with illegal transitions, not state *values*.

**Options considered.**

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| Redux Toolkit | Conventions, devtools, time travel | Ceremony; the reducer/action pattern invites modelling *document* commands as Redux actions, which duplicates ADR-007's command log in the UI layer | **Rejected** |
| Plain Context + `useReducer` | Zero dependency | Context re-renders every consumer on any change — the exact per-frame React cost Rule 2 forbids | **Rejected** |
| MobX | Fine-grained reactivity; minimal boilerplate | Proxy-based observability is easy to accidentally extend over the read-model; harder to reason about what triggers a render | **Rejected** |
| **Zustand for session/UI state + XState for tool/gesture machines** | Zustand selectors give shape-granular subscriptions (tldraw's reactive-signal property, [R1 §4](../research/R1-photopea-gimp-krita.md)) with a tiny API; XState makes illegal tool transitions unrepresentable and generates diagrams that match `06-Tools-Specification.md` | Two libraries; XState has a learning curve | **Accepted** |

**Decision.** **Zustand** for session and UI state, with selector-based subscriptions everywhere (never whole-store subscriptions). **XState** for tool and gesture state machines, one machine per tool, with the machine definition being the normative artefact that `06-Tools-Specification.md` documents. The **document read-model** is a separate, immutable, versioned snapshot object delivered by the core; React components read it through selectors and never mutate it. Rule: **no pixel data, no tile data, no `ArrayBuffer` and no core handle may be stored in any React state or Zustand store.**

**Consequences.** *Positive:* changing one layer's opacity re-renders the Layers panel row and nothing else. Tool logic is testable headlessly, without React. *Negative:* the read-model is a real synchronisation surface with real staleness bugs, and its update granularity is a performance decision (Part B §6). *Forecloses:* React DevTools time-travel as a document-history mechanism — ADR-007 owns history.

**Revisit if.** The read-model's IPC cost exceeds the 16 ms panel-sync budget (OQ-02-04), which would argue for a shared-memory read-model rather than a different state library; or React 19's compiler makes selector discipline unnecessary, which would simplify but not change the layering.

**References.** Spine Rules 2 and 4(c); [R1 §4](../research/R1-photopea-gimp-krita.md) (tldraw's shape-granular reactivity); `02-UI-UX-Specification.md` OQ-02-04; `06-Tools-Specification.md`.

---

## ADR-017 — Monorepo: pnpm workspaces + Turborepo + one Cargo workspace

**Status:** Accepted
**Date:** 2026-08-05
**Deciders:** Architecture

**Context.** The repository holds Rust crates (`psyclone-core`, `psyclone-psd`, `psyclone-wasm`), TypeScript packages (`@psyclone/ui`, `@psyclone/core-bindings`, the Electron main/preload, the Capacitor shell), WASM build artefacts, shader sources, and eight native-addon build targets. The build graph is genuinely cross-language: a Rust change must rebuild WASM, which must invalidate the TS package that wraps it, which must invalidate the app bundle.

**Options considered.**

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| npm/yarn workspaces, no task runner | Fewest moving parts | No cross-package caching; full rebuild on every Rust change | **Rejected** |
| **pnpm workspaces + Turborepo + one Cargo workspace** | pnpm's content-addressed store and strict `node_modules` catch phantom dependencies; Turborepo caches per-task with declared inputs/outputs, including the WASM artefact; Cargo workspace gives one lockfile and one `target/` | Two dependency graphs to keep aligned at the WASM seam | **Accepted** |
| Nx | Richer generators and graph analysis | Heavier configuration than a solo repo justifies; strongest features target large multi-team JS estates | **Rejected** |
| Bazel | Genuinely models cross-language builds | Cost of ownership is disproportionate for one developer; hermetic Rust + WASM + Electron setup is a project in itself | **Rejected** |
| Separate repos with published packages | Clean boundaries | Every core change becomes a publish-and-bump cycle; unacceptable during Phases 1–3 | **Rejected** |

**Decision.** One repository. **pnpm workspaces** for TS packages, **Turborepo** for task orchestration and caching, **one Cargo workspace** at the root for all Rust crates. The WASM artefact is a **declared Turborepo output** of a `build:wasm` task whose declared inputs are the Rust sources and `Cargo.lock`, so TS packages invalidate correctly when Rust changes. Package naming follows Spine §6 exactly: Rust crates `psyclone-*`, TS packages `@psyclone/*`. Native addon builds are a separate, explicitly non-cached task (they depend on toolchains Turborepo cannot fingerprint).

**Consequences.** *Positive:* one PR can change a Rust struct, its binding and its panel, and CI validates all three together. Turborepo's remote cache (if enabled later) makes CI cheap. *Negative:* contributors need both toolchains for a full build; a `--filter` shortcut for UI-only work is required and must be documented in `CLAUDE.md`. *Forecloses:* independent versioning of the core, which is fine — the core is not a product.

**Revisit if.** The core is ever published as a standalone library for third parties; or build times exceed ~90 s for a one-line Rust change even with caching, which would argue for splitting the WASM build behind a published artefact.

**References.** Spine §6 naming conventions; `09-Implementation-Roadmap.md`; `docs/11-Coding-Agent-Playbook.md`.

---

## ADR-018 — Testing framework set

**Status:** Accepted
**Date:** 2026-08-05
**Deciders:** Architecture

**Context.** `10-Testing-Strategy.md` owns the pyramid, the golden-image policy and the PSD corpus. This ADR exists only to fix the *tools*, because a coding agent left to choose will pick a different framework per package and the result is four incompatible assertion libraries and no shared CI gate.

The workload has four distinct shapes: pure Rust logic (tile store, blend math, history), Rust↔WASM binding behaviour, TypeScript UI logic, and full-application behaviour including GPU output. Golden images and benchmarks are cross-cutting and both need to fail CI (Part B §4).

**Options considered.**

| Layer | Chosen | Rejected alternatives and why |
|---|---|---|
| Rust unit + integration | **`cargo test`**, with **`insta`** for snapshot assertions and **`proptest`** for the tile-store and blend-math invariants | Hand-rolled snapshot comparison (no review workflow); no property testing (COW refcount invariants are exactly what property testing is for) |
| Rust benchmarks | **`criterion`** | `#[bench]` requires nightly; criterion gives statistical confidence intervals, which is what a regression gate needs |
| TypeScript unit | **Vitest** | Jest — slower, and a second transform pipeline next to Vite; Node's built-in runner — thinner ecosystem for DOM testing |
| React component | **Vitest + React Testing Library** | Enzyme (unmaintained); snapshot-only testing (tests markup, not behaviour) |
| End-to-end | **Playwright** driving the packaged Electron app | Spectron (discontinued); WebdriverIO (viable, smaller Electron story than Playwright's `_electron` support) |
| Golden images | **Custom harness**: render → PNG → perceptual diff with a per-test tolerance, artefacts uploaded on failure | Pixel-exact comparison — GPU drivers differ across vendors and a zero-tolerance gate is permanently red |

**Decision.** The set above, with three rules. (1) **Blend-mode correctness is tested in Rust against R3's reference formulas, not through the UI** — the compositor's unit tests are the authority and the golden images are a regression net, not the specification. (2) **Every golden image records the backend (WebGPU/WebGL2), the GPU vendor and the driver version in its metadata**, because a diff that appears on one vendor and not another is a different bug from one that appears everywhere. (3) **Benchmarks are tests**: `criterion` results and the Part B §5 suite both run in CI against a committed baseline and fail on regression (Part B §4).

**Consequences.** *Positive:* one assertion vocabulary per language; property tests catch COW refcount and eviction bugs that example-based tests miss, and those are exactly the "tiled-compositor races" the Spine's honesty clause names as where time actually goes. *Negative:* Playwright against a packaged Electron app is slow and needs a real GPU on the runner, so the E2E tier must stay small and deliberate. *Forecloses:* browser-farm testing of the desktop app — the desktop app is not a web page.

**Revisit if.** Golden-image flakiness across GPU vendors exceeds what per-test tolerance can absorb, which would push toward reference-software rasterization for the gate; or Playwright's Electron support regresses.

**References.** `10-Testing-Strategy.md`; [R3](../research/R3-blend-modes-compositing.md) (reference formulas); Part B §4, §5.

---

## ADR-019 — WGSL as shader source of truth, offline transpile, bounded permutations

**Status:** Accepted
**Date:** 2026-08-05
**Deciders:** Architecture

**Context.** Spine §3 fixes WGSL as the source of truth with GLSL ES 3.00 for the WebGL2 subset. Two questions remain that a coding agent will otherwise answer badly: how the GLSL is produced, and how shader *permutations* are managed.

The permutation problem is real and it is combinatorial. Photoshop has ~27 blend modes; each can be affected by fill-vs-opacity, Blend If, clipping, knockout, and the blend space (ADR-009). Photopea's answer is **runtime string concatenation** — the composite shader has the blend-mode body injected into a `BB()` function and shaders are minified at runtime by a regex whitespace stripper ([R1 §1.4](../research/R1-photopea-gimp-krita.md)). It works, and it is the only part of the design R1 recommends copying "nearly verbatim" at the *semantic* level. But runtime assembly means a first-use compile stall for every new combination, on the frame where the user first applies that blend mode — the same class of jank Flutter built Impeller to avoid (ADR-002).

Figma's answer is the other pole: shaders auto-translated GLSL1 → modern GLSL → WGSL via **naga**, offline ([R1 §4](../research/R1-photopea-gimp-krita.md)).

**Options considered.**

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| Hand-maintain WGSL and GLSL separately | Full control of both | Two sources of truth for ~27 blend modes × N adjustments; divergence is inevitable and silent | **Rejected** |
| Runtime string concatenation (Photopea) | Minimal build tooling; ultimate flexibility | First-use compile stall; no build-time validation; no type checking | **Rejected as the primary mechanism** |
| **WGSL source → offline transpile to GLSL ES 3.00 via `naga`, with a bounded permutation key and build-time precompilation** | One source of truth; both backends validated at build time; no first-use stall for the common set | Transpiler fidelity must be verified per kernel; the permutation key must genuinely be bounded | **Accepted** |

**Decision.** **WGSL is the only hand-written shader source.** GLSL ES 3.00 for the WebGL2 backend is **generated offline** by `naga` as a build step, and the generated output is **committed** so that diffs are reviewable and a transpiler regression is visible in a PR rather than at runtime. Where `naga`'s output is wrong or unacceptably slow for a specific kernel, a hand-written GLSL override is permitted, **must be marked with a comment naming the WGSL source and the reason**, and is covered by a golden-image test that compares it against the WGSL path.

**Permutations are bounded and enumerated.** The permutation key is a small, explicitly declared struct — `{blendMode, blendSpace, hasBlendIf, isClipped, hasKnockout, fillDiffersFromOpacity}` — and the full cross product is enumerated at build time. Variants in the **common set** (Normal, Multiply, Screen, Overlay, Soft Light, Hard Light, Colour Dodge, Colour Burn, Darken, Lighten, plus the no-Blend-If/no-knockout combinations) are **compiled at app start into a pipeline cache**; the remainder compile lazily and are cached to disk keyed by `{key, backend, adapterName, driverVersion}`. Any parameter that would make the key unbounded — a user-supplied expression, an arbitrary LUT size — must instead become a **uniform or a texture**, not a permutation. Adjustment-layer parameters follow Photopea's proven approach of data rather than code: Curves samples a **256×1 LUT texture**, which is one shader for all curves.

Per-draw layer parameters use **WebGPU immediates (push constants)** where available — `<immediate>` WGSL address space plus `setImmediates()`, Chrome 149–150 — falling back to a uniform buffer ([R4 §4](../research/R4-electron-gpu-constraints.md)).

**Consequences.** *Positive:* one source of truth; both backends validated in CI; no first-use stall for the modes users actually use; the permutation count is a reviewable number rather than an emergent property. *Negative:* a build step and a transpiler dependency; app-start pipeline compilation costs time that lands in the cold-start budget (Part B §1), so the common set must be justified rather than maximal. *Forecloses:* user-authored shaders in v1 — consistent with the "no plugin marketplace" non-goal, and the reason ADR-002's runtime-compilation argument does not boomerang on us: our shaders ship with the app.

**Revisit if.** Measured app-start pipeline compilation exceeds 300 ms, which would push the common set smaller and lean harder on the disk cache; or `naga`'s GLSL output diverges from the WGSL path on more than a small number of kernels, which would argue for hand-written GLSL as the norm.

**References.** Spine §3; [R1 §1.4, §4, §5](../research/R1-photopea-gimp-krita.md); [R4 §4](../research/R4-electron-gpu-constraints.md); [Figma Rendering: Powered by WebGPU](https://www.figma.com/blog/figma-rendering-powered-by-webgpu/); `05-Compositing-and-Rendering.md`.

---

## ADR-020 — Little CMS via Rust `lcms2`, compiled to wasm32

**Status:** Accepted, provisional
**Date:** 2026-08-05
**Deciders:** Architecture

**Context.** Colour management must be ours. R4 §5's finding is decisive: Chromium reads the OS display ICC profile but **lossily approximates it as a parametric matrix + transfer function**, LUT-based profiles from hardware calibrators are **not applied faithfully**, and the internal `IsColorSpaceAccurate()` signal is not exposed to JS. On macOS, additionally, *"Chrome's pixel output is always subject to the color conversion performed by the operating system."* R4's honest architecture is therefore: **do your own colour management**, ship a CMS, build document → working → display yourself with your chosen rendering intent and black-point compensation, and apply the display LUT yourself as a 3D LUT texture in the final composite pass.

R6 §4.3 identifies the two candidates and names the risk: **`lcms2`** (kornelski's bindings to Little CMS) is "a C binding, not pure Rust — fine natively, needs care for wasm32 (buildable, but verify)"; **`qcms`** (Firefox's) is pure Rust but "deliberately minimal (v2/v4 matrix-shaper + limited LUT)." R6's recommendation 6 is explicit: *"`lcms2` bindings natively; verify your wasm32 build early — this is a known integration risk, not a solved problem."*

R4 §6 independently places LittleCMS on the **"not worth going native — use WASM"** side of the line, noting it is "small, self-contained, and there are already good WASM builds": [`lcms-wasm`](https://github.com/mattdesl/lcms-wasm) and [Kittl's Little-CMS fork](https://github.com/Kittl/Little-CMS). Upstream is alive — **Little CMS 2.19 was released 2026-04-17**.

The disqualifying problem with `qcms` is scope, not quality. A matrix-shaper-only engine cannot handle the LUT-based profiles that are the entire reason we are doing this ourselves, cannot do CMYK (ADR-014), and does not implement the rendering intents and black-point compensation a soft-proofing workflow needs.

**Options considered.**

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| **`lcms2` (Little CMS 2.19) via Rust bindings, compiled to wasm32; same crate natively via ADR-012** | Full ICC v2/v4, LUT profiles, all rendering intents, BPC, CMYK; the industry reference; one implementation for both targets | C dependency in the wasm32 build — R6's named integration risk; needs verification, not assumption | **Accepted, provisional** |
| `qcms` | Pure Rust; trivial wasm32 build | Matrix-shaper + limited LUT only; no CMYK; insufficient for calibrated soft-proofing | **Rejected** |
| Hand-rolled transforms | No dependency; exactly what we need | ICC is a large, subtle specification; "provably-correct color management" is named in the Spine's honesty clause as where solo time disappears | **Rejected** |
| `lcms-wasm` (prebuilt JS/WASM) | Ready today | Lives in TypeScript, outside the core, so transforms cross the boundary per operation; and colour is pixel work, which Rule 4 assigns to Rust | **Rejected as the primary**, retained as the Phase 1 fallback |

**Decision.** Little CMS (2.19+) via Rust `lcms2` bindings, compiled into `psyclone-core` for **both** wasm32 and native targets. Transforms are built once per (source profile, destination profile, intent, BPC) tuple and cached; the display transform is additionally baked into a **3D LUT texture** applied in the final composite pass, per R4 §5's point 4, so per-pixel display conversion costs a texture lookup rather than a CMS call. ICC *bytes* are obtained via the ADR-012 native addon on desktop (ColorSync / `GetICMProfile` / colord); on iPadOS no equivalent exists, so the iPad path uses the OS-reported space and documents the limitation.

**This ADR is provisional on a Phase 1 spike**, which is an explicit roadmap item: build `lcms2` for `wasm32-unknown-unknown`, run the ICC v4 conformance transforms, and measure size and throughput. **If the wasm32 build proves unworkable**, the fallback order is (1) Kittl's Little-CMS WASM fork wrapped behind the same Rust-side trait, (2) `lcms-wasm` called from TypeScript with the trait implemented across the boundary, accepting the crossing cost. The trait boundary exists specifically so this substitution does not touch calling code.

**Consequences.** *Positive:* one CMS, one behaviour, on every platform; real soft-proofing becomes possible, which is a genuine differentiator against every browser-based competitor; `--force-color-profile=display-p3-d65` pins the output space so our transform's target is predictable. *Negative:* a C dependency inside the WASM build increases build complexity and artefact size; on macOS we cannot escape ColorSync's final conversion and must target the profile the OS believes the display has. *Forecloses:* claiming accurate colour on iPadOS to the same standard as desktop, since ICC bytes are unavailable there.

**Revisit if.** The Phase 1 spike fails; `qcms` grows full LUT and CMYK support; or a maintained pure-Rust ICC engine appears with conformance evidence.

**References.** [R4 §5, §6](../research/R4-electron-gpu-constraints.md); [R6 §4.3, §6](../research/R6-cross-platform-strategy.md); [Little CMS 2.19](https://littlecms.com/blog/2026/04/17/lcms2-2.19/); [rust-lcms2](https://github.com/kornelski/rust-lcms2); [qcms](https://github.com/FirefoxGraphics/qcms); [lcms-wasm](https://github.com/mattdesl/lcms-wasm).

---

## ADR-021 — Error handling across the FFI boundary

**Status:** Accepted
**Date:** 2026-08-05
**Deciders:** Architecture

**Context.** There are three boundaries — Rust↔WASM↔JS, renderer↔worker, renderer↔main↔`utilityProcess` — and each has a different failure vocabulary. Without a convention, a coding agent produces `throw new Error("failed")` on one side and `panic!()` on the other, and the two do not compose.

The specific hazard: **a Rust panic across the wasm-bindgen boundary aborts the WASM instance**, and the instance holds the entire tile store. A panic in a filter kernel therefore destroys the user's document. This is not a style question.

**Options considered.**

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| Panics + JS exceptions, ad hoc | Least code | A panic kills the instance and the document; exceptions carry no stable identity for i18n or telemetry | **Rejected** |
| Exceptions in TS, `Result` in Rust, converted at the edge | Idiomatic on both sides | The conversion is invisible in TS type signatures, so callers do not know what can fail | **Rejected** |
| **`Result<T, PsyError>` in Rust; a stable numeric error-code enum on the wire; a discriminated-union `Result<T, E>` in TS for expected failures; exceptions reserved for programmer errors only** | Failure is visible in the type; error identity is stable for i18n, telemetry and tests | More verbose; requires discipline about which failures are "expected" | **Accepted** |

**Decision.** Four rules.

1. **No panic ever crosses the boundary.** Every exported WASM function wraps its body in `std::panic::catch_unwind` and converts a caught panic into `PsyError::Internal { code, message, backtrace_id }`. A panic is logged as a defect, reported through ADR-022's crash path, and — critically — **leaves the tile store intact** so the document survives.
   > **⚠ Rule 1 is only partially satisfied — see [ADR-027](#adr-027--panic-containment-across-the-wasm-boundary-is-partial-and-the-poison-path-carries-the-remainder), which amends it. Do not read this rule as an unconditional guarantee.** `catch_unwind` cannot catch a Rust panic on `wasm32-unknown-unknown` with a stable toolchain: that target's precompiled `panic_unwind` is built with the `abort` strategy, so `panic!` traps. Verified on stable 1.95.0 during P0 scaffolding. The rule holds on the native targets. On wasm, the *no-exception-crosses-the-boundary* half holds — the UI receives a structured `Poisoned` value, per `03` §6.6 — but **"leaves the tile store intact" does not**: the instance dies and takes the document's tile store with it. ADR-027 records the mitigation (panic hook → `Poisoned` reply → latched poison in `CoreClient`), what is still lost, and the two conditions under which the gap closes.
2. **Every fallible core operation returns `Result<T, PsyError>`.** `PsyError` is a non-exhaustive enum with a **stable `u32` code** per variant. Codes are assigned once, never reused, and listed in a generated table shared by Rust and TypeScript. Messages are for developers; codes are for users, i18n and telemetry.
3. **TypeScript uses a discriminated union `Result<T, E>` for expected failures** — file not found, unsupported colour mode, out of memory, cancelled. `throw` is reserved for programmer errors (invariant violations, impossible states) and is never used for control flow across a boundary.
4. **Errors carry context, not just identity.** `PsyError` variants carry structured fields (`LayerId`, `TileKey`, byte offset, format tag) so a PSD parse failure says which block at which offset, which is the difference between a bug report we can act on and one we cannot.

Out-of-memory is a **first-class expected error**, not a panic. `TileError::BudgetExceeded` and allocation failure in the `FixedBuffer` pool are `Err` values the caller must handle, which is what makes the hard budgets in ADR-006 and Part B §2 enforceable rather than aspirational.

**Consequences.** *Positive:* a filter bug degrades one operation instead of destroying a session **— on the native targets; on wasm it poisons the instance, see ADR-027**; error codes are testable, translatable and countable. *Negative:* verbosity, and a discipline that must be enforced in review — `unwrap()` in core code outside tests is a CI lint failure, and per ADR-027 that lint is the *primary* defence on wasm rather than a supporting one. *Forecloses:* using panics for "impossible" conditions in core code, including in kernels where a bounds check has a measurable cost; those become debug assertions plus a checked path.

**Revisit if.** The `catch_unwind` wrapper measures as significant overhead on the hottest exported functions, which would argue for a narrower set of guarded entry points rather than removing the rule.

**References.** Spine Rule 3; `04-Document-Model.md` §10 (invariants); ADR-006, ADR-012; **ADR-027** (amends rule 1 — the wasm gap and the Poison path that carries it), **ADR-028** (the release panic strategy that keeps rule 1 alive on the native targets); [`03-Architecture-Overview.md` §6.6](./03-Architecture-Overview.md) (the Poison class), [§3.4](./03-Architecture-Overview.md) (the release profile).

---

## ADR-022 — Logging and telemetry

**Status:** Accepted
**Date:** 2026-08-05
**Deciders:** Architecture

**Context.** `00-Vision-and-Scope.md` positions "no account, no telemetry" as part of the pitch, and OQ-00-09 holds open whether opt-in crash reporting is compatible with that. Meanwhile the Spine's honesty clause names the failure modes that will actually consume time — tiled-compositor races, WebKit process death, undocumented PSD blocks — and every one of those is a bug you cannot fix without evidence from the machine it happened on.

There is also a hard platform constraint: **`crashReporter` and `autoUpdater` are disabled in Mac App Store builds** ([R4 §7](../research/R4-electron-gpu-constraints.md)), which is one of the reasons ADR-003's distribution plan is Developer ID + notarization outside the MAS.

**Options considered.**

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| No logging, no reporting | Maximal privacy claim | A solo developer cannot debug a WebKit content-process death from a forum post | **Rejected** |
| Always-on analytics | Best product data | Contradicts the product positioning; unacceptable for the target user's employer | **Rejected** |
| **Structured local logging always; a local crash/diagnostic bundle the user explicitly chooses to send; zero background analytics** | Debuggable without surveillance; the privacy claim stays literally true | Lower reporting volume than automatic collection | **Accepted** |

**Decision.** **Rust core:** `tracing` with structured spans, compiled to a level-filtered subscriber writing into a **bounded in-memory ring buffer** (default 4 MiB) plus, at `warn` and above, an on-disk rolling log. Span names match the phase markers in Part B §4 so a log and a trace are the same vocabulary. **TypeScript:** one thin logger wrapping the same levels and forwarding into the same ring buffer, so a single ordered timeline covers both languages.

**No network egress happens without an explicit user action, ever.** No analytics, no heartbeats, no usage counters leaving the machine. On a crash or on `Help > Report a Problem`, the app assembles a **diagnostic bundle** — the ring buffer, the last N frame records, GPU info from `app.getGPUInfo('complete')` and `app.getGPUFeatureStatus()` (which mirror `chrome://gpu`), the backend selection, the tile-cache statistics, the document's *shape* (dimensions, layer count, bit depth, colour mode) but **never its pixels**, and the OS/driver/app versions — **shows it to the user in full**, and sends it only if they press send. `'child-process-gone'` (which fires for GPU-process death with type and reason) and renderer crashes trigger the same flow.

**Consequences.** *Positive:* the privacy claim survives scrutiny because it is literally true; the bundle contains exactly what is needed for the named hard bugs; showing the bundle before sending is itself the trust mechanism. *Negative:* far fewer reports than automatic collection, so each one matters more and the bundle must be good the first time. *Forecloses:* funnel analytics, A/B testing and feature-usage data. Feature prioritisation is driven by direct user contact and by the corpus, not by dashboards.

**Revisit if.** OQ-00-09 resolves toward opt-in aggregate reporting; or crash-report volume proves too low to diagnose a class of field failure, which would justify making the send prompt more prominent — never more automatic.

**References.** [R4 §3, §7](../research/R4-electron-gpu-constraints.md); OQ-00-09; Spine §7; [app API](https://www.electronjs.org/docs/latest/api/app).

---

## ADR-023 — Actions/scripting in sandboxed TypeScript over the command API

**Status:** Accepted
**Date:** 2026-08-05
**Deciders:** Architecture

**Context.** OQ-01-06 frames the real tension. Photoshop exposes ExtendScript (an ES3-era dialect with a dead toolchain), VBScript/AppleScript, and modern UXP. Photopea deliberately implements **Adobe's own scripting DOM** so that "the same scripts, that you wrote previously for Adobe Photoshop, could be used in Photopea" — a genuine compatibility advantage that directly serves the template-operator persona, and one `01-Feature-Inventory-and-Prioritization.md` records as a real cost of our choice.

Against that: implementing Adobe's scripting DOM means implementing a second, undocumented object model shaped by 25 years of Adobe history, and it constrains our own API forever. Our own command log (ADR-007) already *is* a scripting surface — every user action is a labelled, parameterised, replayable record. Building a second, differently-shaped API on top of it duplicates the model and doubles the correctness surface.

**Options considered.**

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| Adobe scripting-DOM compatibility | Existing `.jsx` scripts run; proven valuable by Photopea | A second undocumented object model; permanent constraint on our API; ES3 dialect | **Rejected**, revisit only via OQ-01-06 |
| A bespoke DSL | Small; safe by construction | Another language to design, document, tool and teach | **Rejected** |
| **Sandboxed TypeScript/JavaScript over the same command API the UI uses** | One model; type definitions and editor completion for free; no second runtime; Actions are recorded command-log entries | No drop-in compatibility with users' existing Photoshop scripts | **Accepted** |

**Decision.** **Actions** are recorded sequences of `Command` records from ADR-007 — recording is subscribing to the log, playback is replaying it with rebound parameters. **Scripting** is sandboxed TypeScript/JavaScript executing in a dedicated **Web Worker with no DOM, no network and no filesystem access**, communicating only through the same coarse command API the UI uses, with generated `.d.ts` definitions shipped alongside. Scripts are `.psyjs` files loaded from disk at the user's request; **nothing is auto-executed on document open**, and there is no script-embedding-in-document feature. This also keeps us inside App Store guideline 2.5.2 for the iPad build — the app "may not download, install, or execute code which introduces or changes features or functionality" — because user scripts drive the app's existing commands rather than extending it.

**Consequences.** *Positive:* one API surface, typed, documented and tested by the UI's own use of it; a script cannot corrupt the document in a way a user action could not, because it has no other vocabulary; Actions and scripts share one execution path. *Negative:* users' existing `.jsx` scripts do not run — the honest cost of this decision, and one that must be stated in comparison material rather than glossed. *Forecloses:* exposing internal state to scripts that the command API does not expose, which is a feature, not a bug.

**Revisit if.** OQ-01-06 resolves toward Adobe DOM compatibility, most likely as a **compatibility shim implemented in terms of our API** rather than as a parallel model — that shape would be additive and would not invalidate this ADR; or if user research shows script portability is a purchase blocker.

**References.** OQ-01-06; `01-Feature-Inventory-and-Prioritization.md` §Scripting API and the rejected-alternatives table; [R6 §3.1](../research/R6-cross-platform-strategy.md) (App Store guideline 2.5.2); ADR-007.

---

## ADR-024 — Design tokens and icons

**Status:** Accepted
**Date:** 2026-08-05
**Deciders:** Architecture

**Context.** A Photoshop-class UI has hundreds of icons and a dense, theme-sensitive visual system. Two constraints are legal rather than technical: Spine §0 requires functional equivalence only — **no Adobe assets, code, trademarks, or icon copies** — so every icon is original work, and the icon set is therefore an asset we own and must manage. A third constraint is architectural: the app runs in Electron *and* in WKWebView, so nothing may depend on a network font or a runtime CDN.

The performance constraint is Spine Rule 2. Runtime CSS-in-JS libraries do style computation during render, which is per-frame work in React, in the path Rule 2 exists to keep clear.

**Options considered.**

| Concern | Chosen | Rejected and why |
|---|---|---|
| Token source | **One `tokens.json`**, generating CSS custom properties *and* TypeScript constants at build time | Tokens duplicated in CSS and TS (they diverge); tokens only in CSS (canvas overlays drawn in TS need the same values) |
| Styling | **CSS Modules + custom properties**, themes as `:root` property sets | Runtime CSS-in-JS (per-render style computation); Tailwind (a second token system competing with `tokens.json`); global CSS (no scoping across hundreds of panels) |
| Icons | **One SVG sprite**, `<use>`-referenced, `currentColor`-driven, built from individual source SVGs | Icon fonts (no multi-colour, accessibility problems, hinting issues at small sizes); one `<img>` per icon (hundreds of requests); inline JSX icons (bundle bloat, no caching) |
| Cursors | Small tool cursors as CSS custom cursors; **size-dependent cursors drawn on the overlay canvas** | CSS-only for brush-size cursors — `02-UI-UX-Specification.md` OQ-02-01 flags a likely Chromium size cap |

**Decision.** `tokens.json` is the single source of truth for colour, spacing, radius, typography, elevation and motion, generating both CSS custom properties and typed TS constants in one build step. Styling is CSS Modules over those properties; **no runtime CSS-in-JS**. Icons are a single build-generated SVG sprite, monochrome and `currentColor`-driven so themes cost nothing. All fonts are bundled — no network font, ever. Every icon carries provenance metadata (author, date, licence) in the source directory, because "no icon copies" is a claim we may have to substantiate.

**Consequences.** *Positive:* theming is a property swap with no re-render; canvas overlays and DOM panels read the same token values, so a selection marquee matches the panel accent by construction; one sprite request, cacheable. *Negative:* CSS Modules require a build step in every consuming package (already true via ADR-017); multi-colour icons need a documented exception path. *Forecloses:* Tailwind or any utility-CSS system as a second token vocabulary.

**Revisit if.** The icon count grows past the point where one sprite is a meaningful download (a few hundred KB), which would justify splitting by surface; or a genuine multi-colour icon need appears often enough to change the sprite strategy.

**References.** Spine §0 (legal posture); Spine Rule 2; `02-UI-UX-Specification.md` §8.1, OQ-02-01.

---

## ADR-025 — Dependency policy

**Status:** Accepted
**Date:** 2026-08-05
**Deciders:** Architecture

**Context.** Every dependency is a liability with a maintenance schedule attached, and this project's schedule is already dominated by an 8-week Electron treadmill (ADR-003) and eight native build targets (ADR-012). A solo developer with AI assistance can *write* code faster than ever; what has not got faster is auditing, upgrading and replacing someone else's. The failure mode this ADR prevents is a coding agent adding a convenience dependency to solve a twenty-line problem, three hundred times.

The research corpus supports a specific posture. Photopea's entire third-party WASM surface is **HarfBuzz (177 kB) and FriBidi (32 kB)**, with everything else — PNG codec, ZIP/DEFLATE, font parser, minifier — written by the author, and several of those measurably beat the popular alternatives (UZIP: *"Inflate: 40% faster than Pako in Chrome"*; Typr.js: *"4× smaller than opentype.js; 2× to 5× faster parsing"*) ([R1 §1.8](../research/R1-photopea-gimp-krita.md)). That is not a template to copy wholesale — it is one person's decade — but it establishes that the pixel-adjacent parts of this domain are writable.

**Decision.** Four tiers, and a test.

**Tier 1 — dependencies we take without argument** (large, correctness-critical, domain-specific, actively maintained, expensive to replicate): Electron; React; `ag-psd` (ADR-008); Little CMS (ADR-020); HarfBuzz for text shaping; `napi-rs`; `wasm-bindgen`; `naga`; libraw, if RAW ships (ADR-012); the toolchain (pnpm, Turborepo, Vite, TypeScript, Vitest, Playwright, criterion, insta, proptest).

**Tier 2 — dependencies we take with a named owner and an exit plan**: Zustand and XState (ADR-016); Capacitor (ADR-011); electron-builder and electron-updater; `hashbrown`, `parking_lot` and similar small Rust infrastructure crates. Each must be replaceable behind an interface we control.

**Tier 3 — we write it ourselves**: the tile store, compositor, blend kernels, filters, history, GPU backend abstraction, brush engine, selection engine, the `.psy` container, the design system, and every icon. These are the product.

**Tier 4 — refused**: anything that (a) puts pixel data on the V8 heap or wants to own its output allocation (the memory-cage tax, [R4 §6](../research/R4-electron-gpu-constraints.md)); (b) requires a native build for a capability WASM already provides; (c) is unmaintained — the Rust `psd` crate's Aug-2022 last release is the canonical example ([R6 §4.3](../research/R6-cross-platform-strategy.md)); (d) is a runtime CSS-in-JS library (ADR-024); (e) transitively pulls a second copy of a Tier-1 dependency; (f) phones home.

**The test, applied before any addition:** *"If this package were abandoned tomorrow, what is our move?"* If the answer is "vendor it and maintain it" it needs to be small enough to actually vendor. If the answer is "we would be stuck," it is Tier 4 unless it is Tier 1.

Operationally: dependencies are pinned with a lockfile committed; additions to Tier 1 or 2 require an ADR amendment; `pnpm audit` and `cargo audit` run in CI; and a dependency count is tracked as a metric alongside bundle size, because the number going up quietly is the thing this policy exists to notice.

**Consequences.** *Positive:* upgrade surface stays proportional to the team; bundle and install size stay defensible against R4's 250–400 MB baseline; the parts that differentiate the product are ours. *Negative:* we write more code, and some of it will be worse than a mature library's for a while — accepted, because the alternative is a dependency graph one person cannot maintain. *Forecloses:* rapid feature delivery by dependency addition. That is the intent.

**Revisit if.** A Tier 3 subsystem proves to be consuming disproportionate time with no differentiation to show — text shaping and font fallback are the most likely candidates, given R6's note that *"neither `fontdb` nor `cosmic-text` handles fallbacks automatically when a specific character is missing."*

**References.** [R1 §1.8](../research/R1-photopea-gimp-krita.md); [R4 §6, §8](../research/R4-electron-gpu-constraints.md); [R6 §4.3](../research/R6-cross-platform-strategy.md); ADR-003, ADR-008, ADR-012, ADR-020, ADR-024.

---

## ADR-026 — Depth-dependent compositing render-target precision

**Status:** Accepted
**Date:** 2026-08-06
**Deciders:** Architecture

**Context.** This ADR records a ruling already made — Spine amendment **A6** — because the ruling exists and the record did not, and because the reasoning is the kind that gets re-litigated from a stale source if it is not written down.

Spine §3 originally named **RGBA16F** as *the* working GPU format, flatly, at every document depth. That line came from R4, and R4 states it plainly ([R4 §4](../research/R4-electron-gpu-constraints.md)):

> *"Half-float (`RGBA16F`) is the practical sweet spot for a layer compositing pipeline: half the bandwidth of 32F, linear filtering is core, blending works essentially everywhere, and **~11 bits of mantissa is plenty for 16-bit-per-channel authoring** with headroom for values outside [0,1]."*

`05-Compositing-and-Rendering.md` §13.3 measured it, and the claim does not survive contact with the arithmetic. f16 ULP against the document's own quantum:

| value | f16 ULP | in 8-bit levels | in 16-bit levels |
|---|---|---|---|
| 0.01 | 7.63 × 10⁻⁶ | 0.002 | 0.50 |
| 0.10 | 6.10 × 10⁻⁵ | 0.016 | 4.0 |
| 0.50 – 1.0 | 4.88 × 10⁻⁴ | 0.125 | **32.0** |

**Near white, one f16 ULP spans 32 sixteen-bit levels** — and 64 in the `[1,2)` headroom binade that R4's own sentence offers as an advantage. A 16-bit channel has 65,536 levels; if 32 of them are indistinguishable, 2,048 survive, which is **11 bits**. R4's sentence is therefore not so much wrong as self-refuting once written as a number: 11 bits of mantissa is exactly 11 bits, and the document the user opened is 16.

Three things make that fatal rather than merely lossy. First, **it is not a single rounding at output.** The composite target is materialised at every group boundary, at every ping-pong swap, and into each of the three caches of `05` §8.6; a deep tree truncates repeatedly, not once. Second, **the modes that matter amplify.** `05` §13.1's 40-layer measurement (3,000 random trials per cell, exact-arithmetic reference) records f16 at **3.62 8-bit levels** of max error on the Soft Light row at α = 0.50 — already visible-adjacent at *8-bit* output — and §13.1's accompanying analysis is explicit that expansive modes do not accumulate error, they *amplify* it: Color Dodge's `∂B/∂Cb = 1/(1−Cs)` reaches 255 at `Cs = 254/255`, so a random-walk estimate understates the real figure. Third, **16-bit is a paid-for feature.** Spine §3 schedules `U16` for v2; shipping a 16-bit depth that silently composites at 11 bits is a fidelity claim we could not defend.

**The part worth recording explicitly: a cited, source-verified research claim was overridden by direct measurement.** R4 §4 is not careless and it is not deprecated — it is correct for the workload it had in view, which is a single composite of values in `[0,1]` with headroom. It is false for a forty-deep tree of a 16-bit document materialised at every group boundary. Anyone reopening this from R4 §4 alone is reading a true sentence about the wrong workload; the measurement in `05` §13.3 governs, and Part B §B.3's cost-centre-2 mitigation (a) — which repeated R4's claim verbatim — has been corrected to match.

**Options considered.**

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| **Always RGBA16F** (R4 §4's recommendation; Spine §3 as originally written) | Half the render-target bandwidth and memory of 32F; linear filtering is core on WebGL2 via `OES_texture_half_float_linear`; one format, one pipeline axis; `EXT_color_buffer_float` covers it everywhere | Truncates 16-bit documents to ~11 effective bits **at every materialisation**, not once; makes the v2 16-bit depth a marketing claim rather than a capability; error compounds through group nesting and is amplified by Color Dodge/Burn and Soft Light | **Rejected** — contradicted by direct measurement (`05` §13.3) |
| **Always RGBA32F** | One format, no depth branch, no class of "wrong format for this document" bug; correct at every depth by construction | Doubles render-target bandwidth and GPU memory for **8-bit** documents, which are the overwhelming majority and carry the tightest budget (iPad, B.2.1); buys nothing measurable there — f16 is ≤ 0.125 of an output level per materialisation and f16 rounding is idempotent, so it does not accumulate; `OES_texture_float_linear` is *not* core in WebGL2 and is "frequently missing on mobile/integrated" ([R4 §4](../research/R4-electron-gpu-constraints.md)) | **Rejected** — pays the whole cost on the documents that do not need it |
| **Depth-dependent: RGBA16F at 8-bit, RGBA32F at 16- and 32-bit** | Each document gets a target with headroom over its own quantum and pays for nothing more; the cost lands only on documents that already opted into 2× storage; one branch, resolved once per document | Two render-target formats to test, and a second axis on pipeline creation; a "flat 16F" simplification becomes a silent correctness bug rather than a visible one | **Accepted** (Spine A6) |
| **RGBA16F + stochastic dithering** — TPDF or blue-noise dither before each f16 store, seeded by the deterministic position hash (`05` §2.7), never `Math.random()` | Keeps 16F bandwidth and filtering; dithering is the standard, cheap fix for correlated quantisation banding; the deterministic-hash machinery already exists for Dissolve | **Dither decorrelates error; it does not create precision.** At a 32-level ULP the injected noise is ±16 sixteen-bit levels of grain, injected into exactly the smooth gradients 16-bit documents exist to hold. Worse, it converts a *bounded, deterministic* truncation into a *stochastic* one that then feeds the expansive modes `05` §13.1 warns about — where noise is multiplied by `1/(1−Cs)` rather than averaged away — and it costs an extra shader pass per materialisation | **Rejected** for the 16-bit case. Retained as a candidate mitigation for the *8-bit* Soft Light residual below, which is a different and much smaller problem |

**Decision.** Adopted exactly as Spine **A6** rules it; this ADR records that ruling and does not restate or revise it. The compositing render-target format is chosen by **document bit depth**:

| Document depth | Render target | Rationale |
|---|---|---|
| 8-bit | **RGBA16F** | f16 ULP near white ≈ 4× finer than an 8-bit step. Adequate headroom, half the bandwidth of F32. |
| 16-bit | **RGBA32F** | RGBA16F cannot represent 16-bit precision near white. Non-negotiable for a 40-layer stack. |
| 32-bit float | **RGBA32F** | Required by definition. |

Four operational rules follow, and they are what a coding agent needs:

1. **The format is a property of the document, resolved once at open** from `bitDepth`, carried on the render-graph context, and never re-decided per pass. There is no heuristic, no per-layer escalation, and no runtime sniffing.
2. **It governs the composite render target, the ping-pong pool and the three caches of `05` §8.6 — not the tile store.** Layer and mask *storage* is unchanged (`05` §9.2): a 16-bit document still stores 16-bit unorm at 128 KiB/tile. A6 doubles GPU render-target bytes, not tile-cache bytes, and Spine C3's tile budget is untouched by it.
3. **A flat "RGBA16F everywhere" backend is a defect**, not a simplification (Spine A6, `CLAUDE.md` §3). It is the specific failure this ADR exists to prevent, and it is invisible until someone opens a 16-bit file.
4. **Escalating an *8-bit* document's accumulator to RGBA32F past some stack depth is not decided here.** A6 fixes the format by document depth, not by stack depth. `05` §13.3's Soft Light residual (3.62 levels at 40 layers) is real and unmeasured, and it is a tuning question that stays open on the closed OQ-05-14 entry.

**Consequences.**

*Positive.* The 16-bit document depth becomes a real capability rather than a storage format with an 11-bit pipeline behind it, and the fidelity claim survives a deep PSD with nested groups — which is the product's wedge, not a nicety. 8-bit documents, which are the common case and the constrained one, pay nothing: they keep 2.0 MiB atlas pages, core linear filtering, and the existing budgets. The decision is a single branch at document open, so there is no per-frame cost to the choice itself.

*Negative — and this is the real price.* Every 512×512 atlas page used as a render target goes from **2.0 MiB (RGBA16F) to 4.0 MiB (RGBA32F)**. Against B.2.1's GPU-texture budget that means the desktop's 512 MiB holds ~128 render-target pages instead of ~256, and the iPad's 192 MiB holds ~48 instead of ~96. The ping-pong pool alone is `2 + maxGroupNestingDepth` pages per in-flight atlas page (`05` §9.2) — at nesting depth 4, 24 MiB rather than 12 MiB per in-flight page. The group/below/above caches are charged to the same budget and double with it, and those caches are precisely what collapses a stroke to two passes (`05` §8.6); pressure there does not degrade gracefully, it converts bandwidth cost into per-pixel recompositing cost, i.e. cost centre 2 into cost centre 1. On bandwidth itself — the cost centre B.3 names as usually dominant — every composite pass on a 16-bit document moves twice the bytes, and B.1's P3/P4/P6 frame budgets were derived against 8-bit profiles.

*Negative — the iPad interaction (Spine C3).* A6 does not consume the C3 tile-cache ceiling (400 MiB), because storage precision is unchanged; it lands entirely on the ≤ 192 MiB GPU-texture line, and through that on the ~1.0 GiB practical process total and the separate 224 MB canvas cap (B.2.1, B.7). The practical effect is that a 16-bit document reaches B.2.3 gate 4's Proxy View trigger at roughly half the zoom × layer product an 8-bit one does — `[INFERRED]`; the scaling has not been measured, and B.2.2's three worked profiles are all 8-bit, so **there is no 16-bit profile in Part B against which to check it**. Note also that B.2.3's pre-flight estimate models the tile working set only and does not model the GPU render-target pool at all; for 16-bit documents that omission is now material, and gate 4 is the mechanism that has to absorb it.

*Negative — pipeline permutations.* Render-target format is part of a WebGPU pipeline's colour-target state, so it becomes a second axis on ADR-019's permutation key alongside blend mode and flags. It does not double the *set*, because only the opened document's format is ever needed: the startup precompile covers one format, which keeps the `ShaderCompile` share of P12 (and OQ-08-10) unchanged. The hand-written GLSL overrides ADR-019 permits must be checked at both precisions if they exist on this path.

*The WebGL2 fallback question, split into the four parts it actually has.* Spine C7 makes this a first-class concern rather than a footnote, because WebGL2 is not our degraded path — it is our only path on Linux/AMD and Linux/X11 (ADR-004).

- **(a) Colour-renderability of RGBA32F — settled by R4, and it is not a new gate.** `EXT_color_buffer_float` makes `R16F, RG16F, RGBA16F, R32F, RG32F, RGBA32F, R11F_G11F_B10F` colour-renderable in one extension, and MDN marks it **Baseline widely available since September 2021** ([R4 §4](../research/R4-electron-gpu-constraints.md)). R4 already calls it *"the one you cannot ship without"* and ADR-004 already requires it for RGBA16F. RGBA32F render targets therefore need **no extension we were not already requiring**.
- **(b) Hardware blending into 32F (`EXT_float_blend`) — not required.** ADR-010 forecloses fixed-function blending for anything but Normal, and we ping-pong with `BLEND` disabled and all blending in the fragment shader, as Photopea does ([R1 §1.3](../research/R1-photopea-gimp-krita.md)). Named here so it does not get added to the required-extension list by reflex.
- **(c) Linear *filtering* of RGBA32F — NOT settled by R4, and registered as an open question rather than asserted.** `OES_texture_float_linear` is deliberately excluded from WebGL2 core, and R4 §4 says it is *"generally present on desktop, frequently missing on mobile/integrated"* — which is exactly the hardware class that ends up on the WebGL2 path in the first place. RGBA16F has no such problem (`OES_texture_half_float_linear` *is* core). We do sample the composite target with filtering: mip-level compositing (Spine C2, `05` §8.5), group-cache reads at a coarser level, and Proxy View's upsample (B.2.3 gate 4). R4 offers two mitigations — "use 16F, or hand-roll bilinear in the shader" — and 16F is unavailable here by construction, so hand-rolled bilinear in GLSL ES 3.00 is the fallback-of-the-fallback. **Tracked as OQ-08-13.** This does not block A6: renderability is what A6 needs, and filtering has a known, if unmeasured, workaround.
- **(d) Adjacent and already flagged.** `EXT_texture_norm16`, which a 16-bit document needs for its *storage* textures on WebGL2, is marked **[UNVERIFIED]** for availability in R4 §4 and must be feature-detected. That is `05` §9.2 row 1's problem rather than this ADR's, but it lands on the same document type and the same hardware, so a 16-bit document on a WebGL2 fallback is the least-verified configuration in the product.

*Forecloses.* A single render-target format constant anywhere in the backend. The "RGBA16F everywhere" simplification, permanently. And treating R4 §4's sweet-spot paragraph as authority on anything above 8-bit.

**Revisit if.** (a) `bench/composite-viewport` run on a 16-bit variant of Profile B exceeds P3's 16.7 ms hard budget on the desktop reference machine at a layer count the product must support — the bounded response is RGBA32F for the final accumulator with RGBA16F for the pre-flattened backdrop-independent run (`05` §8.6's above-cache, where the collapse to source-over means no expansive mode is present), not a return to flat 16F. (b) A stochastic-dither implementation is measured against `05` §13.1's exact methodology — 3,000 trials, 40 layers, per mode, exact-arithmetic reference — and holds max error below one 16-bit level on Color Dodge and Soft Light; that would revive option 4 and with it the 16F bandwidth. (c) **OQ-08-13 resolves against us**: `OES_texture_float_linear` is absent on a target-class WebGL2 configuration *and* hand-rolled bilinear costs more than the format saves — that changes the WebGL2 path for 16-bit documents, not the WebGPU one. (d) A renderable format lands between the two, with ≥ 16 mantissa bits per channel plus alpha at under 32F's bandwidth — **[UNVERIFIED]** that any such format exists in WebGPU or WebGL2 today; `R11F_G11F_B10F` is listed by `EXT_color_buffer_float` but has *fewer* mantissa bits than f16 and no alpha channel, so it is not a candidate. (e) The `U16` document depth is dropped from Spine §3's bit-depth schedule, which would make the whole question moot and RGBA16F simply correct.

**References.** [`05-Compositing-and-Rendering.md` §13.1, §13.3](./05-Compositing-and-Rendering.md) (the measurement), [§9.2](./05-Compositing-and-Rendering.md) (formats and the ping-pong pool), [§8.5–§8.6](./05-Compositing-and-Rendering.md) (mip selection and the three caches); [`_SPINE.md`](./_SPINE.md) A6, §3, C2, C3, C7; [R4 §4](../research/R4-electron-gpu-constraints.md) (the overridden claim, `EXT_color_buffer_float`, `OES_texture_float_linear`, `EXT_float_blend`, `EXT_texture_norm16`); [R1 §1.3](../research/R1-photopea-gimp-krita.md); [R3 §3.3](../research/R3-blend-modes-compositing.md); ADR-004, ADR-009, ADR-010, ADR-013, ADR-019; Part B §B.1 (P3/P4/P6), §B.2.1, §B.2.3, §B.3 cost centre 2, §B.5; [MDN `EXT_color_buffer_float`](https://developer.mozilla.org/en-US/docs/Web/API/EXT_color_buffer_float); [MDN `OES_texture_float_linear`](https://developer.mozilla.org/en-US/docs/Web/API/OES_texture_float_linear). Closes **OQ-05-14**; opens **OQ-08-13**.

---

## ADR-027 — Panic containment across the WASM boundary is partial, and the Poison path carries the remainder

**Status:** Accepted
**Date:** 2026-08-06
**Deciders:** Architecture
**Amends:** ADR-021 rule 1 (does not supersede it)

**Context.** ADR-021 rule 1 says, without qualification: *"No panic ever crosses the boundary. Every exported WASM function wraps its body in `std::panic::catch_unwind` and converts a caught panic into `PsyError::Internal { … }` … and — critically — **leaves the tile store intact** so the document survives."*

**That rule is not satisfiable on `wasm32-unknown-unknown` with a stable toolchain, and this was found by trying it rather than by reading about it.** Rust ships a precompiled `panic_unwind` for that target built with the **`abort`** strategy, so `panic!` lowers to an `unreachable` trap: there is no unwinding, and `catch_unwind` has nothing to catch. Verified during P0-06/P0-07 scaffolding on the pinned stable 1.95.0 (`rust-toolchain.toml`, Spine §5):

```
$ RUSTFLAGS="-C panic=unwind -C target-feature=+exception-handling" \
    cargo build -p psyclone-wasm --target wasm32-unknown-unknown
error: the crate `panic_unwind` does not have the panic strategy `unwind`
```

Turning it on requires rebuilding the standard library — `-Z build-std -Z build-std-features=panic_unwind` — which is **nightly-only**, against Spine §5's `Rust | stable, MSRV pinned per release`. So rule 1 currently holds on the native targets (`psyclone-napi`, `psyclone-uniffi`, `cargo test`) and **does not hold on wasm**, which is the target that actually holds the tile store in the shipping product.

This is the more damaging half of the gap precisely because it is the *only* configuration a user runs. The guard code is correct everywhere it can run and inert exactly where it matters.

**Options considered.**

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| **Accept the Poison path as the wasm answer and record the partial satisfaction here** | Uses a mechanism `03` §6.6 already specifies for exactly this event (`Poisoned`, worker teardown, respawn, journal replay); no toolchain liability; the `catch_unwind` guard stays and is correct on every native target; honest about what is and is not contained | Rule 1's "leaves the tile store intact" is genuinely not achieved on wasm — the instance dies and takes its tile store with it. The gap is documented rather than closed | **Accepted** |
| Pinned nightly with `-Z build-std -Z build-std-features=panic_unwind`, wasm build only | Would make rule 1 literally true on wasm | Contradicts Spine §5's stable pin, which is a normative constraint and not this ADR's to relax; buys a permanent toolchain liability (nightly churn, `build-std` is itself unstable and has broken across releases) for a case the Poison path already handles correctly; would need a Spine amendment per `CLAUDE.md` §2 | **Rejected** |
| Wait for the `wasm-exceptions` panic strategy to stabilise and carry the gap until then | No cost today; the gap closes on its own | Not a decision, just an absence of one — it leaves the discrepancy between ADR-021's text and the shipped behaviour undocumented, which is how a coding agent comes to believe a panic in a filter kernel is survivable when it is not | **Rejected as a standalone answer; retained as a revisit trigger** |
| Drop rule 1 and rely on `Result` discipline alone (no `catch_unwind` anywhere) | Simpler; the `unwrap()`/`expect()` CI lint (`CLAUDE.md` §6) already removes the common sources | Discards containment on the three native targets where it demonstrably works, including the napi addon that runs codecs and PSD I/O — the code most likely to panic on adversarial input; a slice index or an arithmetic overflow in a debug-assert build still panics | **Rejected** |

**Decision.**

1. **`catch_unwind` stays** on every exported boundary function. It is correct on `psyclone-napi`, `psyclone-uniffi` and under `cargo test`, and it costs nothing on wasm where it degrades to a no-op. Removing it would trade a working guarantee on three targets for nothing.
2. **On wasm, the requirement is carried by `03` §6.6's Poison path**, which the architecture already specifies for this exact event and which is implemented, not aspirational:
   - a **panic hook reports the cause before the trap** — `console_error_panic_hook`-style, so the payload and location survive into the crash record (ADR-022) even though the instance does not;
   - the **document worker converts the trap into a `Poisoned` reply** rather than a hung promise;
   - **`CoreClient` latches poison**: once an instance is poisoned every subsequent call fails fast with `Poisoned` and no call ever touches an instance whose state is indeterminate. Latching is the load-bearing part. A trap leaves WASM linear memory in an arbitrary state; the danger is not the panic, it is the *next* call reading half-written tiles and silently producing wrong pixels.
3. **This is explicitly a PARTIAL satisfaction of ADR-021 rule 1, and the shortfall is named.** Rule 1's first clause — no panic crosses the boundary as a thrown/unwound exception — **holds**: the UI receives a structured `Poisoned` error value, never a JS exception, so ADR-021 rule 3's "`throw` is never control flow across a boundary" is intact. Rule 1's second clause — *"leaves the tile store intact so the document survives"* — **does not hold on wasm.** The instance is dead and its tile store dies with it. **The application survives; the in-memory document does not.**
4. **What the user actually loses, stated without euphemism.** `03` §6.6 recovers by respawning the worker and replaying from the last journal checkpoint (`03` §9.6), which loses everything since that checkpoint (fsync-batched every 2 s or 32 entries) — and **journal-backed crash recovery is a Phase 3 deliverable** (`03` §9.6's own phase table). Until Phase 3 lands, a Rust panic on wasm means **total loss of the unsaved document**, not a degraded operation. That is the honest statement of the current risk and it is why the `unwrap()`/`expect()` CI lint in `CLAUDE.md` §6 is not a style rule.
5. **ADR-021's body carries a forward reference to this ADR** so rule 1 is never read as unconditionally satisfied.

**Consequences.** *Positive:* the discrepancy between the written rule and the shipped behaviour is now in the record rather than in an agent's incorrect assumption; the Poison path gets a named owner and a reason to be tested (forcing a panic and asserting the latch is a `10` §8-tier test, not an optional one); the stable pin is preserved. *Negative:* Psyclone's most-cited robustness property — "a filter bug degrades one operation instead of destroying a session" (ADR-021 Consequences) — is **true on native and false on wasm** until one of the revisit triggers fires, and every estimate of Phase-1/2 crash impact must assume total document loss. *Forecloses:* reading ADR-021 rule 1 as a completed guarantee; adding a nightly toolchain for this reason without a Spine §5 amendment.

**Revisit if.** (a) **The WASM exception-handling proposal reaches stable Rust** as a usable `panic=unwind` strategy for `wasm32-unknown-unknown` without `-Z build-std` — then rule 1 becomes literally satisfiable and this ADR's clause 3 is retired. (b) **The project accepts a pinned nightly toolchain** for another reason, which changes the cost side of option 2 from "a new liability" to "a liability already paid" — note this still requires a Spine §5 amendment, per `CLAUDE.md` §2. (c) `03` §9.6's journal recovery ships and is measured, which would change clause 4's "total loss" to "loss since the last checkpoint" and materially reduce the severity, though not the classification. (d) A panic is observed in shipped telemetry (ADR-022) at a rate that makes the wasm gap a top-line reliability problem rather than a documented edge.

**References.** ADR-021 (rules 1 and 3, amended by this ADR), ADR-022 (crash path), ADR-028 (the release profile that would extend this gap to every target); [`03-Architecture-Overview.md` §6.6](./03-Architecture-Overview.md) (the Poison class and the error model), [§9.6](./03-Architecture-Overview.md) (journal recovery, Phase 3); [`_SPINE.md`](./_SPINE.md) §5 (the stable Rust pin), Rule 3; `CLAUDE.md` §6 (the `unwrap()`/`expect()` lint), §2 (propose-and-stop); `CHANGELOG.md` "Escalated — needs an architect decision" item 1, which is the escalation this ADR answers.

---

## ADR-028 — The release profile uses `panic = "unwind"`, not `"abort"`

**Status:** Accepted
**Date:** 2026-08-06
**Deciders:** Architecture

**Context.** `03-Architecture-Overview.md` §3.4 specified `panic = "abort"` in the workspace `[profile.release]`. **Under `abort`, `catch_unwind` is a no-op on *every* target** — there is no unwinding to catch, on native or otherwise — which contradicts ADR-021 rule 1 outright and would extend ADR-027's wasm-only gap to the napi addon (`psyclone-napi`, which runs codecs and PSD I/O on adversarial input) and the iOS XCFramework (`psyclone-uniffi`) as well. The two decisions were made in different documents at different times and had never been read against each other.

The P0 scaffold kept `unwind` and flagged the contradiction rather than silently adopting either side.

**Options considered.**

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| `panic = "abort"` (as `03` §3.4 was written) | Smaller binaries — no landing pads, no unwinding tables; removes a code path LLVM must keep alive around every call that can panic, which can unlock some inlining; a panic becomes an immediate, unambiguous crash with a clean core dump | **Deletes ADR-021 rule 1 on every target**, including the three where it currently works. A panic in a PSD parse in the napi addon takes the whole desktop process — main window, every open document — instead of failing one operation. Reduces to ADR-027's wasm behaviour everywhere, without ADR-027's justification (on wasm the strategy is forced; on native it would be chosen) | **Rejected** |
| **`panic = "unwind"`** | `catch_unwind` is real on native, so ADR-021 rule 1 holds where it can hold; a panic in the napi addon degrades one operation rather than the session; keeps the two "escape hatch" targets (`psyclone-napi`, `psyclone-uniffi`) at the robustness level ADR-012 and ADR-011 assume | Larger binaries and unwinding tables on native; a panic that is *not* caught still terminates, so the cost is paid for a benefit only realised at guarded boundaries | **Accepted** |
| Split: `unwind` for `psyclone-napi`/`psyclone-uniffi`, `abort` for `psyclone-wasm` | Pays the unwind cost only where it buys something | Buys nothing: on `wasm32-unknown-unknown` the strategy is already `abort` in practice regardless of the profile setting (ADR-027), so the `abort` half is a no-op that adds a per-target profile fork to maintain | **Rejected as pure complexity** |

**Weighing the two things `abort` is actually for.**

- **Binary size — the lever exists but is not binding here.** The size gate that matters is `03` §13.2's wasm budget, and the P0 release artifact measures **157 KiB raw / 69 KiB gzipped against a 4 MB gzipped budget** — roughly 59× of headroom, enforced by `tools/release/wasm-opt.mjs`. Even a large *relative* increase from unwinding metadata cannot threaten that budget, and on wasm the choice changes nothing anyway. On the native addon there is no size budget in Part B §B.1 or §B.2 at all; the napi package ships once per platform and is not on a startup path. The magnitude of the size delta on the native targets is **[UNVERIFIED]** — it has not been measured for this workspace, and it is not measured here because no budget depends on it.
- **Performance — no budget in Part B is plausibly affected, and none has been measured against this.** `panic = "unwind"` costs code size and some inlining freedom around potentially-panicking calls; it does not add steady-state work to a non-panicking path. Part B §B.1's budgets are dominated by cost centres 1–4 (per-pixel ALU, memory bandwidth, boundary crossings, GPU state changes), none of which is an unwinding-table effect. The claim that the difference is below the noise floor of `08` B.4.6's regression gate is **[INFERRED]**, not measured; if it were ever material it would show up in `bench/` as a step change on the boundary round-trip bench, which is the cheapest place to look.

Against those two costs sits the thing `abort` would destroy: **`catch_unwind` working at all**, on the three targets where ADR-027 says it does. Containment on the napi addon is not a nicety — ADR-012 puts codecs, PSD I/O and large-file scratch there specifically because they are the hot and the hostile paths, and `07` §7.6 already treats `ag-psd`/PSD input as adversarial.

**Decision.** The workspace `[profile.release]` uses **`panic = "unwind"`**. `03` §3.4's `panic = "abort"` line is a defect and has been corrected in place with a citation to this ADR. No per-target or per-crate profile fork.

**Consequences.** *Positive:* ADR-021 rule 1 holds on every target where the toolchain permits it at all, so ADR-027's shortfall stays scoped to wasm instead of becoming universal; a panic in the native addon fails one operation. *Negative:* native release binaries carry unwinding tables and are larger by an unmeasured amount; the project pays that cost on `psyclone-wasm` too, where ADR-027 says it buys nothing, in exchange for one profile instead of several. *Forecloses:* `panic = "abort"` as a size or speed optimisation without first retiring or amending ADR-021 rule 1 — the size and speed arguments are real but they are arguments against a robustness guarantee, not against a build flag, and they must be made in those terms.

**Revisit if.** (a) A measured size or throughput regression is attributed to unwinding metadata **and** it crosses a named budget in Part B §B.1 or `03` §13.2 — the bounded response is a per-target profile, not a blanket `abort`. (b) ADR-021 rule 1 is retired or amended to drop `catch_unwind`, at which point `unwind` buys nothing and `abort` is free. (c) A `catch_unwind` guard is measured as significant overhead on a hot exported function, which is already ADR-021's own revisit trigger and would argue for fewer guarded entry points rather than a different panic strategy.

**References.** ADR-021 (rule 1), ADR-027 (the wasm half of the same problem), ADR-011, ADR-012 (why the native targets are the hostile ones), ADR-025; [`03-Architecture-Overview.md` §3.4](./03-Architecture-Overview.md) (the corrected profile), [§13.2](./03-Architecture-Overview.md) (the wasm size budget); [`07-File-Formats.md` §7.6](./07-File-Formats.md) (PSD input treated as adversarial); Part B §B.1, §B.4.6; `CHANGELOG.md` "Escalated — needs an architect decision" item 2, which is the escalation this ADR answers.

---

## ADR-029 — Stable ULID node identity; arena indices are a runtime accelerator

**Status:** Accepted
**Date:** 2026-08-06
**Deciders:** Architecture

**Context.** `04-Document-Model.md` §3.5 gave the two halves of the system two different notions of a layer's identity: TypeScript held a branded ULID string, Rust held `LayerId { index: u32, generation: u32 }` — a handle into a generational arena — and the wasm boundary carried a third name, `ExternalLayerId`, for the ULID. The arena handle was the right *performance* answer (dense indexing, no allocation, stale-handle detection via the generation counter) and the wrong *identity* answer, and the document already knew it: **OQ-04-13** asks whether the arena's generation counter must survive serialization, because "on load we rebuild the arena densely, so generations reset. A history entry captured before a save-and-reload would hold stale `LayerId`s." Its own stated resolution path ends "the latter is probably right" — key history on the external ULID. `03-Architecture-Overview.md` §9.6 had already ruled that way for history specifically. What was missing was a rule for *everything else*.

[R7 §2.6](../research/R7-collaborative-design-tools.md) states the general requirement and marks it **"must fix if not already done"**: every persisted node needs a **globally unique, client-generatable, immutable** id — 128-bit, so two participants creating nodes without coordination cannot collide. It names the compatible shape (a flat map keyed by a real id — which is what `04` §3.1 already builds) and the incompatible ones: *"if the key is `usize`/arena index, or if IDs are reassigned on load, or if the serialized format uses positional references."* Its prescription is exactly the split below: *"Keep `HashMap<Ulid, ArenaIndex>` as a runtime accelerator and never persist the index."*

The evidence that this is the settled shape rather than a preference: Penpot uses UUIDs throughout its shape model, and Figma preserves node ids so faithfully that third-party importers retain them for round-trip fidelity ([R7 §2.6](../research/R7-collaborative-design-tools.md), [R7 §1.2](../research/R7-collaborative-design-tools.md)).

**Costs, from R7 §4.1 item 1.** **~1 day** to fix now. **Cost if deferred: a format migration touching every file every user owns, plus every plugin that captured an id, plus every undo entry.**

**Options considered.**

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| Arena handle as the authoritative id (the pre-existing `04` §3.5 shape) | Fastest lookup; no string hashing; generation counter catches use-after-free | Identity is not stable across save-and-reload (OQ-04-13); the id is meaningless outside one process; a plugin, a link, or a layer effect that captured one is broken by a reload; R7 §4.2 item 2 names this the second-worst thing you can do | **Rejected** |
| Monotonic `u64` counter, persisted | Small, sortable, trivial | Not collision-free without a single minting authority. R7 §2.6 is explicit: *"That means 128-bit (ULID / UUIDv4 / UUIDv7), not a monotonic counter"* | **Rejected** |
| UUIDv4 | Ubiquitous | No lexicographic ordering, so no free deterministic tie-break, and worse locality in a sorted map | **Rejected — weakly** |
| **ULID (or UUIDv7), authoritative; arena index as a runtime accelerator** | 128-bit and collision-free without coordination; **lexicographically sortable by creation time**, which the Layers panel already wants and which gives a free deterministic tie-break when two ids are minted in the same millisecond ([R7 §2.6](../research/R7-collaborative-design-tools.md)); the arena keeps every performance property it had | Two names for one thing inside the core; a `HashMap` hop on any external reference | **Accepted** |

**Decision.**

1. **`LayerId` is a newtype over a ULID** in both languages — a 26-character Crockford-base-32 string in TypeScript and in the wire format, a 128-bit value in Rust. The same rule binds `DocumentId` and `HistoryEntryId`. `ExternalLayerId` is retired as a separate name: it *was* `LayerId`, and having two names invited exactly the confusion this ADR removes.
2. **Ids are immutable for the node's life** and **persisted verbatim**. No command may rewrite one; import assigns one once; save and load preserve it byte-for-byte. Copy/paste and duplication mint *new* ids, because they create new nodes.
3. **Ids are generated without coordination with any external authority** — that is what "client-side generatable" means in R7's sense, and it is what makes two offline participants safe. In Psyclone today the core mints them, because the core is the only writer; nothing in the design requires that, and no id is ever assigned by a round trip.
4. **The arena handle is renamed `LayerHandle { index: u32, generation: u32 }` and is runtime-only.** `LayerArena` keeps a `HashMap<LayerId, LayerHandle>` as the accelerator. A `LayerHandle` must **never** appear in the serialized `.psy` manifest, the plugin API, the undo log, the change feed, a history entry, or any other reference that outlives one process. The generation counter's job is unchanged: it makes a stale handle *detectable* inside a session; it is not, and never was, an identity.

**Consequences.**

*Positive.* **OQ-04-13 is resolved** — the generation counter does not need to survive serialization, because nothing outside the process ever held one. `03` §9.6's history ruling stops being a special case and becomes the general rule. Plugins, cross-document copy/paste, links, and layer effects that target another layer all get a reference that survives a reload. ULID sortability gives the Layers panel a stable creation order for free.

*Negative.* Every external → internal reference costs a hash lookup; on hot paths the core resolves once at the batch boundary and works in handles thereafter, which is the same discipline `03` §6.1 already requires for command batching. Ids are 26 bytes in JSON rather than 8, which the `.psy` manifest pays in DEFLATE and nobody notices.

*Forecloses.* Any design in which the identity of a document node depends on where it sits, when it was loaded, or which process is holding it.

**Revisit if.** (a) Profiling shows `LayerId → LayerHandle` resolution is material on a measured hot path *after* batch-boundary resolution has been applied — the bounded response is caching the handle inside a batch, not changing the identity; (b) a 128-bit id is measured as a real cost in `.psy` size on a document with >100 000 nodes, which is far outside `04`'s modelled range; (c) UUIDv7 becomes materially better supported than ULID in the crates we depend on, in which case the switch is a representation change with the same properties and no migration for *new* files — note it **is** a migration for existing ones, so it is not free after Phase 2.

**References.** [R7 §2.6](../research/R7-collaborative-design-tools.md), [R7 §4.1 item 1](../research/R7-collaborative-design-tools.md), [R7 §4.2 items 2 and 9](../research/R7-collaborative-design-tools.md); Spine **A7** item 1; `04-Document-Model.md` §2.2, §2.3, §3.1, §3.5, §10 (INV-38…INV-41), **OQ-04-13 (resolved by this ADR)**; `03-Architecture-Overview.md` §9.2, §9.6; ADR-030 (the ordering half of the same identity story), ADR-032.

---

## ADR-030 — Fractional indexing for sibling order

**Status:** Accepted
**Date:** 2026-08-06
**Deciders:** Architecture

**Context.** Before this ADR, `04-Document-Model.md` §3.1 stored sibling order as position within a `readonly LayerId[]` — `tree.roots` and `tree.children[groupId]`. *(§3.1 has since been rewritten to this ADR's form: `position = (parent, frac)` on each layer is authoritative and `LayerTree` is a derived, never-serialized index.)* The array form is the conventional choice and it has three costs that are paid **today, in the raster editor**, entirely independently of anything collaborative:

- **A reorder is an O(n) array rewrite.** Moving one layer among 5,000 rewrites the whole child array. So does the undo entry that records it, and so does the autosave diff that follows it.
- **The whole array is one property.** Any two edits to the ordering of one parent's children touch the same value.
- **Positional references are exactly what R7 §4.2 item 2 forbids** in persisted data.

Figma's scheme is published in detail and is the reference implementation: *"An object's position in its parent's array of children is represented as a fraction between 0 and 1 exclusive"*; positions are **strings in base 95** (the printable ASCII range, not base 10) with the leading `0.` omitted; they use **arbitrary-precision fractions, not 64-bit doubles**, *"so that we can't run out of precision after lots of edits"*; insert-between is an average; and the server assigns a unique position on a tie ([R7 §2.1](../research/R7-collaborative-design-tools.md), [R7 §2.6](../research/R7-collaborative-design-tools.md), citing [Figma: realtime editing of ordered sequences](https://www.figma.com/blog/realtime-editing-of-ordered-sequences/) and [Evan Wallace's writeup](https://madebyevan.com/algos/crdt-fractional-indexing/)).

The load-bearing detail, and the one that is easy to get wrong: *"the parent link and this position must both be stored as a single property so they update atomically."* [R7 §2.6](../research/R7-collaborative-design-tools.md) spells out the failure mode if they are separate fields — *"an object claiming a parent it has no valid index in."*

**Costs, from R7 §4.1 item 2.** **~2–3 days including tests.** **Benefit stated for the raster product today:** *"reordering one layer among 5,000 becomes an O(1) single-property write instead of an O(n) array rewrite. Undo entries shrink. Autosave diffs shrink. Layer-panel virtual scrolling gets easier. This pays for itself in Phase 2."*

**Options considered.**

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| **`Vec<Layer>` / `LayerId[]` positional ordering — what Penpot does** | Simplest possible model; trivial to reason about; matches PSD's own flat ordered list | Verified from source: Penpot stores children as `[:shapes [:vector ::sm/uuid]]`, a **positional vector of child UUIDs**, with a dedicated `:reorder-children` change op. [R7 §2.3](../research/R7-collaborative-design-tools.md) draws the consequence directly: *"Two users reordering different children of the same parent concurrently write the same vector attribute. Under LWW that's a lost update; Penpot avoids it by serialising through the server."* **The array is the reason every reorder has to go through the server.** And today, without any server: O(n) rewrites, O(n) undo entries, O(n) diffs | **Rejected** |
| Sparse integer ranks (spacing of 1024, renumber on collision) | Cheap comparisons; fixed width | Renumbering is the O(n) rewrite the design set out to avoid, just less often; and the renumber pass is itself a conflicting whole-parent edit | **Rejected** |
| f64 midpoint keys | Trivial to implement | Exhausts double precision after ~50 repeated inserts at the same spot. Figma explicitly uses arbitrary precision to avoid this | **Rejected** |
| **Base-95 ASCII fractional index, arbitrary precision, `(parent, frac)` atomic** | O(1) reorder as a single property write; no whole-parent contention; strictly better undo and diff size; the published Figma recipe, so the edge cases are already documented | Index strings grow under repeated insert-at-the-same-spot; comparison is a string compare, not an integer compare; needs a rebalance pass | **Accepted** |

**Decision.**

1. Every layer carries **`position: (parent: LayerId | null, frac: FracIndex)` as one atomic property.** It is replaced wholesale; the two components are never written independently. Reparent and reorder are the same operation.
2. `FracIndex` is a **string over the 95 printable ASCII code points `0x20`–`0x7E`**, interpreted as the fractional digits of a value in `(0, 1)` with the leading `0.` omitted, at **arbitrary precision**. Ordering is byte-wise lexicographic comparison. Insert-between averages the two neighbours; insert-at-start and insert-at-end extend against the implicit bounds.
3. **Generated keys carry jitter.** Deterministic averaging makes two participants inserting at the same gap produce identical keys ([R7 §2.6](../research/R7-collaborative-design-tools.md)); a random low-order suffix makes collisions vanishingly unlikely. The jitter draws from the same seeded deterministic stream every other randomised path in the core uses (`05` §2.7, `06` §2.9) so that replay stays bit-identical — a command's generated frac index is part of the command's recorded parameters, not re-derived on redo.
4. **The rebalance pass is written up front, not later.** R7: *"Add a periodic rebalance pass (server-side, or on save). Figma says growth 'isn't a concern' for them; at Psyclone's scale it won't be either, but write the rebalance anyway — it's 40 lines."* It runs on save and on explicit request, reassigns every sibling an evenly spaced short key, and is a normal undoable structural command.
5. `tree.roots`, `tree.children` and `tree.parent` in `04` §3.1 **survive as derived runtime indices**, rebuilt from `position` and kept sorted by `frac`. They are not authoritative and are not serialized.
6. **Interleaving is accepted.** Two participants each inserting a run of five layers at the same spot will interleave rather than keeping the runs contiguous. Figma accepts this as *"usually fine"* and so do we; it cannot occur at all in the single-writer product we are actually building.

**Consequences.**

*Positive.* Reorder becomes an O(1) property write; the undo entry for it is one patch; the autosave diff for it is one field. The Layers panel can virtualise over a sorted key without materialising the whole array. PSD import and export are unaffected: PSD's flat ordered list maps to a monotonic sweep of generated keys on import, and to a sorted traversal on export, which is what `04` §3.1 argument 4 already describes.

*Negative.* Comparisons are string compares. Index strings grow under adversarial insert patterns until the rebalance runs. `.psy` carries one more short string per layer. And a subtle one worth naming: **sibling order is now data on the child, so a corrupt or missing `frac` is a per-layer defect rather than a whole-array one** — which is better, but it means the validator must check uniqueness among siblings explicitly (`04` INV-39).

*Forecloses.* Any code path that computes a layer's position by array index, or that expresses "move to index 3" without resolving it to a key between two named neighbours first.

**Revisit if.** (a) A measured document shows frac-index strings past ~32 bytes at the median after a normal editing session, which would mean the rebalance trigger is wrong, not that the scheme is; (b) string comparison shows up as material in a Layers-panel or compositor profile at 5,000+ layers — the bounded response is a cached comparison key, not positional ordering; (c) PSD round-trip is measured to lose ordering in some case the sweep does not cover, which would be a bug in the import mapping and not in this decision.

**References.** [R7 §2.1](../research/R7-collaborative-design-tools.md), [R7 §2.3](../research/R7-collaborative-design-tools.md), [R7 §2.6 "Ordering"](../research/R7-collaborative-design-tools.md), [R7 §4.1 item 2](../research/R7-collaborative-design-tools.md), [R7 §4.2 item 3](../research/R7-collaborative-design-tools.md); [Figma: realtime editing of ordered sequences](https://www.figma.com/blog/realtime-editing-of-ordered-sequences/); [Evan Wallace — CRDT: fractional indexing](https://madebyevan.com/algos/crdt-fractional-indexing/); [fractional-indexing-jittered](https://github.com/TMeerhof/fractional-indexing-jittered); Spine **A7** item 2; `04-Document-Model.md` §3.1, §3.3, §3.5, §9.3, INV-39/INV-40/INV-41; ADR-029, ADR-032.

---

## ADR-031 — Hard `DocTree` / `PixelStore` separation

**Status:** Accepted
**Date:** 2026-08-06
**Deciders:** Architecture

**Context.** [R7 §2.7](../research/R7-collaborative-design-tools.md) calls this *"the single most important thing to get right now"* and [R7 §4.1 item 3](../research/R7-collaborative-design-tools.md) prices deferring it as **the biggest single retrofit on its list**. The rule it states:

> the boundary between **document mutation** (names, transforms, opacity, blend mode, effects, masks, order, group membership) and **pixel mutation** (tile content) must be a hard architectural line, with pixel content referenced **indirectly by content hash**. If `struct Layer` owns both `name: String` and `tiles: Vec<Tile>` and they serialize as one blob, you have fused the two and every retrofit is a rewrite.

Every tool that handles blobs makes the same split: Figma's `.fig` stores `images/` as *"raw image blobs indexed by hash"*; Penpot's `.penpot` stores `objects/` as binary files referenced from JSON; tldraw keeps assets in R2, out of band from record sync ([R7 §2.7](../research/R7-collaborative-design-tools.md)).

**How much of this Psyclone already has — verified against `04`, precisely.**

| Requirement | Status today | Where |
|---|---|---|
| Layer metadata and pixel bytes are separate types | **Done.** `PixelLayer` holds `tiles: TileStoreId` — a handle, not an owned buffer. Same for `LayerMask.tiles`, `RealMask.tiles`, `Channel.tiles` | `04` §3.3, §3.4, §3.5 |
| The tree does not own pixels | **Done.** `04` §1.1 P3: *"Pixels live exclusively in `TileStore` handles hung off leaf nodes"* | `04` §1.1 |
| Pixel payloads are content-addressed **on disk** | **Done.** `blobName = hex(BLAKE3-256(recordBytes))[0..32]`, path `tiles/<xx>/<hash>.tile`, dedup across layers, across history and within a layer | `04` §9.4 |
| The tree and the pixels are separate regions of the container | **Done.** `manifest.json` carries the tree; `tiles/` and `blobs/` carry payloads; nothing in `manifest.json` contains pixel bytes | `04` §9.2, §9.3 |
| Pixel content referenced from the tree **by content hash** | **Partial.** The manifest reaches pixels through `TileStoreId → tileStores[id].levels[].tiles[].blob`, and only that last hop is a content hash. The `TileStore` is an ordinary mutable store keyed by coordinate; a layer names a store, not a state of a store | `04` §5.2, §9.3 |
| One layer's pixel state is nameable as a value | **Partial.** `TileSnapshot` (`04` §5.3) is exactly this, and history already uses it — but it is a history mechanism, not a property of the layer | `04` §5.3 |

So the split is **structurally already there and the `.psy` format already content-addresses tiles**; what this ADR adds is that the separation is **normative rather than incidental**, and that the last hop — tree → pixel content — is stated as a content-hash reference rather than left as an implementation detail of the store.

**Costs, from R7 §4.1 item 3.** **~1 week if done at design time.** *Cost if deferred:* the biggest single retrofit on the list. **Raster benefit today:** *"free dedup, O(1) layer duplication, cheap version history, tiny cloud-sync deltas, clean answer to large-document sync."*

**Options considered.**

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| Fuse: `Layer` owns its tiles and they serialize together | One structure, one writer, no indirection | R7 §4.2 item 1: *"you cannot ever sync the doc without syncing gigabytes."* Kills dedup, kills O(1) duplication, makes any tree-only operation load pixels. Would also break `04` §1.1 P2 (serializable tree) and C5's COW model | **Rejected** |
| Separate at runtime, fuse on disk | Simple single-file writer | The `.psy` archive would have to rewrite tile bytes on every metadata-only save. Directly contradicts `04` §9.4's dedup argument | **Rejected** |
| **Two stores, hard line, pixel content referenced by content hash** | Everything `04` §9.4 already claims (dedup across layers, across history, within a layer), plus a metadata-only save/sync path, plus O(1) duplication | The tree→pixel reference is one hop longer; a hash must be maintained | **Accepted** |

**Decision.**

1. **`DocTree`** is the authoritative document structure: ids, names, `position` (ADR-030), transforms, bounds, opacity, blend parameters, effects, masks-as-structure, group membership, ordering, metadata, and **references to pixel content**. It contains **no pixel bytes**, at any point, in memory or on disk.
2. **`PixelStore`** is a content-addressed store of **immutable** tile blobs. A blob's name is its content hash (`04` §9.4: BLAKE3-256 truncated to 128 bits over the compressed record bytes). Writing a tile produces a new blob; it never mutates one.
3. **The two are never serialized as one fused structure.** In `.psy` this is already true and stays true: `manifest.json` is the `DocTree`, `tiles/` and `blobs/` are the `PixelStore`, and the manifest reaches pixels only through hashes.
4. A layer's pixel content is nameable **as a value**: the existing `TileSnapshot` (`04` §5.3) is promoted from "a thing history keeps" to "the general form of a `DocTree → PixelStore` reference," which is what makes ADR-032's `SetBlobRef(id, hash)` patch expressible and what makes op-based undo (`03` §9.2) reference pixels by hash rather than by "the previous state of layer at position 3."
5. **`TileStoreId` remains a runtime/handle-level partition identifier**, persisted verbatim as it is today. It is not an arena index and not a position, so ADR-029 does not touch it.

**Consequences.**

*Positive.* Duplicating a layer is a `DocTree` insert plus refcount bumps — no pixel copy, which is what C5 already promises and this makes structural. A metadata-only edit produces a `.psy` save that rewrites `manifest.json` and no tile bytes. A future document-only sync, a document-only diff, and a thumbnail service that never touches full-resolution pixels all become expressible without a format change.

*Negative.* Two stores to keep consistent: a `DocTree` reference to a blob that the `PixelStore` does not hold is a hard error, and `04` INV-35 already states the equivalent rule for `BlobRef`. Hashing is on the write path; `04` OQ-04-10 is the open question about whether BLAKE3-128 over compressed bytes is the right cost point, and it stays open.

*Forecloses.* Any `Layer` variant that owns pixel bytes inline. Any `.psy` layout that inlines tile payloads into the manifest. Any history entry that captures pixel state by describing where a layer sat rather than by naming its content.

**Revisit if.** (a) `04` OQ-04-10 resolves toward hashing the *uncompressed* payload, which changes the blob-name derivation but not this decision; (b) a measured save profile shows hashing above 10% of save time (OQ-04-10's own trigger); (c) a layer type appears whose pixel content genuinely cannot be expressed as tile blobs — none is currently known, and smart-object payloads already live in `linked/` under the same discipline.

**References.** [R7 §2.7](../research/R7-collaborative-design-tools.md), [R7 §4.1 item 3](../research/R7-collaborative-design-tools.md), [R7 §4.2 item 1](../research/R7-collaborative-design-tools.md); Spine **A7** item 3, **C5**; `04-Document-Model.md` §1.1 (P2, P3), §3.3, §5.2, §5.3, §9.2, §9.3, §9.4, INV-35; ADR-006, ADR-007, ADR-029, ADR-032.

---

## ADR-032 — Two op layers: rich commands lower to a minimal patch vocabulary

**Status:** Accepted
**Date:** 2026-08-06
**Deciders:** Architecture

**Context.** [R7 §2.6](../research/R7-collaborative-design-tools.md) calls the following *"the most important paragraph in this report,"* and [R7 §4.1 item 7](../research/R7-collaborative-design-tools.md) calls it *"the highest-leverage item on the list"*:

> **You need two op layers.**
> **Layer A — rich intent commands.** `MergeDown`, `ApplyGaussianBlur`, `FlattenGroup`, `AlignSelectionLeft`, `AutoContrast`. These are what the undo stack, the scripting API, the macro recorder, and the plugin API speak. They are *not* commutative and never will be. That is fine.
> **Layer B — the sync-level write set.** `set(object_id, property, value)` plus `set(object_id, position, (parent_id, frac))` plus `blob_ref(object_id, content_hash)`. This vocabulary is *trivially* commutative under LWW because there is essentially one operation.
>
> **The architectural requirement is that every Layer-A command deterministically *lowers* to a Layer-B write set.**

This is how Figma gets its properties without OT: *"not by making rich commands commute, but by shrinking the vocabulary at the sync boundary until commutativity is trivial."* Their entire sync op vocabulary is `set(object_id, property, value)`, with *"Changes … atomic at the property value boundary"* ([R7 §2.1](../research/R7-collaborative-design-tools.md)).

Psyclone already has Layer A: `03` §6.3's `Command` union, batched and transactional. What it does not have is a named Layer B. `03` §6.4's `ChangeNotification` reports *that* things changed — `changedLayers`, `invalidatedLayers`, dirty rects — and leaves the UI to re-read the mirror for *what* changed. That is a whole-object diff at the boundary, and it is the reason `03` §7.2's mirror reducer has to call `patchLayerView` and re-derive.

**Costs, from R7 §4.1 items 7 and 8.** Item 7: **~1 week, mostly discipline.** Item 8 (pure, deterministic application): **~ongoing discipline, near-zero incremental.** **Raster benefit today, quoted:** *"the patch stream drives incremental UI updates, incremental rendering invalidation, autosave, and the plugin change API — you stop diffing whole documents."*

**Options considered.**

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| **Make the commands themselves commutative, or OT-transformable** | Would in principle allow merging command streams directly | **This is the trap, and R7 names it as such** ([R7 §4.2 item 11](../research/R7-collaborative-design-tools.md)). OT needs a transform function for every pair of op types — **O(n²) functions** over a vocabulary that already has dozens of members and grows every phase. Figma's own conclusion, quoted: OT produces *"a combinatorial explosion of possible states which is very difficult to reason about,"* and complexity *"increases quadratically with operation types"*; they rejected it, and Penpot and tldraw did too ([R7 §2.1](../research/R7-collaborative-design-tools.md), [R7 §2.2](../research/R7-collaborative-design-tools.md)). Separately, published OT algorithms have repeatedly been shown incorrect after the fact. And the cost is paid **now**, in a single-writer product, for a benefit that only exists in a product we have decided not to build | **Rejected** |
| Keep only rich commands; diff whole documents when something changes | No new vocabulary | The status quo: `03` §7.2 re-derives view models, the renderer invalidates by layer rather than by property, autosave has nothing finer than a revision, and the plugin change API would have to hand out documents | **Rejected** |
| Emit patches only for the UI mirror, not as a core concept | Cheapest | Two sources of truth about what changed, and the one that matters (history) would still be command-shaped. R7's requirement is that *every* command lowers, which is only checkable if lowering is the single write path | **Rejected** |
| **Two layers: rich commands lower to a minimal patch vocabulary** | The patch stream drives the mirror, render invalidation, autosave and the plugin change API from one mechanism; undo entries become patch lists (`03` §9.2); the property boundary becomes the unit of change | One more concept; every command must have a lowering and the exhaustiveness has to be tested | **Accepted** |

**Decision.**

1. **Layer A — commands — is unchanged.** `03` §6.3's `Command` union stays exactly what the UI, the undo stack, the scripting API (ADR-023), the macro recorder and the plugin API speak. Commands are rich, intent-shaped, batched, transactional and **not commutative**, and no effort will be spent making them so.
2. **Layer B — patches — is the single write path.** `apply(doc, cmd) -> Vec<Patch>` where

   ```
   Patch ∈ { SetProperty(id, prop, value),
             SetPosition(id, (parent, frac)),
             SetBlobRef(id, hash),
             Insert(id, node),
             Delete(id) }
   ```

   `SetPosition` carries `(parent, frac)` as one value per ADR-030. `SetBlobRef` names pixel content by content hash per ADR-031.
3. **Every document command must lower, and this is asserted in tests.** A command that cannot express itself as a patch list is not a document command — it is a UI action, a query, or a view operation, and it belongs on the other side of the boundary. The exhaustiveness test is a Phase 1 work item (P1-37) and it enumerates the `Command` union, not a hand-maintained list.
4. **`apply` is pure and deterministic** (R7 item 8). No dependence on selection, active tool, wall-clock time, or an unseeded RNG; randomised paths draw from the seeded deterministic streams `05` §2.7 and `06` §2.9 already specify. Transforms are stored as **canonical absolute values, not accumulated deltas**, so replay from a base state is bit-identical.
5. **Every command names its targets by id.** "Apply to the current layer" is a UI affordance that resolves to a `LayerId` *before* the command reaches the core — which `03` §6.1's design already implies and this makes explicit.
6. **Every command carries an origin tag.** Free now (`03` §9.2's `HistoryEntry.origin`), and it is what makes the History panel able to say *what produced this step* — user gesture, script, plugin, migration.
7. The patch list is what `03` §6.4's change feed emits and what `03` §9.2's history entry inverts.

**Consequences.**

*Positive.* One mechanism feeds four consumers that currently each need their own: the UI mirror patches instead of re-deriving (`03` §7.2); render invalidation gets per-property granularity instead of per-layer; autosave and crash journaling get a byte-sized delta instead of a revision number; and the plugin change API (`03` §11) has something to hand out that is not the document. Determinism makes crash journals replayable, macros testable and redo exact.

*Negative.* Every new command costs a lowering and a test. A command whose effect is genuinely global — `Flatten`, `Image Size` — lowers to a large patch list, and the patch list is not smaller than the operation; the win is uniformity, not compression. The patch vocabulary is deliberately too small to express intent, so **the history label still comes from the command**, not from the patches (`03` §9.2 keeps both).

*Forecloses.* Any core mutation that does not go through `apply`. Any command that reads ambient UI state. And — deliberately — the OT path: adopting operational transformation later would mean discarding this design, which is the point.

**Revisit if.** (a) The exhaustiveness test becomes a rubber stamp because a `Patch::Opaque` escape hatch gets added — that is the failure mode to watch for, and it should be caught in review, not by this clause; (b) patch-list size for a routine operation is measured above the whole-object diff it replaced on a named budget in Part B §B.1; (c) the product's direction changes such that live co-editing of *pixels* becomes a requirement, at which point [R7 §2.7](../research/R7-collaborative-design-tools.md) strategy (c) — a server-serialized raster op log — is a different problem this ADR does not solve and does not claim to.

**References.** [R7 §2.1](../research/R7-collaborative-design-tools.md), [R7 §2.2](../research/R7-collaborative-design-tools.md), [R7 §2.6 "Are commands commutative?"](../research/R7-collaborative-design-tools.md), [R7 §4.1 items 7–8](../research/R7-collaborative-design-tools.md), [R7 §4.2 item 11](../research/R7-collaborative-design-tools.md); [How Figma's multiplayer technology works](https://www.figma.com/blog/how-figmas-multiplayer-technology-works/); Spine **A7** items 7–8; `03-Architecture-Overview.md` §6.3, §6.4, §7.2, §9.2, §11; ADR-007, ADR-023, ADR-029, ADR-030, ADR-031.

---

## ADR-033 — Headless core as a first-class build target

**Status:** Accepted
**Date:** 2026-08-06
**Deciders:** Architecture

**Context.** `psyclone-core` is already the portable half (ADR-001) and already compiles to three targets, but every one of them is a *host* target — wasm for a renderer, `.node` for Electron, an XCFramework for an iPad shell. Nothing in CI proves the core runs with **no UI, no windowing and no GPU at all**, and the moment something in the core reaches for a GPU capability, a canvas, or a browser API at initialisation, that property is lost silently and is expensive to recover.

[R7 §4.1 item 10](../research/R7-collaborative-design-tools.md) asks for it explicitly: *"The Rust document engine must compile and run with no UI, no windowing, no GPU — `apply(cmds) -> Vec<Patch>` plus load/save. Add a CI job that builds and tests the headless target from Phase 0."*

`04` and `05` make this cheaper than it sounds: the CPU composite path already exists as a correctness reference (`05` §11, work item P1-14), the tile store has no GPU dependency, and `.psy` I/O is pure Rust. The headless target is mostly a **feature flag and a promise CI keeps**, not new code.

**Costs, from R7 §4.1 item 10.** **~2 days plus a CI job.** **Value later:** *"the difference between 'write a sync server' and 'rewrite the core.'"* **Raster benefit today, quoted:** *"CLI batch processing, server-side thumbnail/preview rendering, fuzzing, property-based testing, fast test suite."*

**Options considered.**

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| No headless target; test through the wasm/napi hosts | Nothing new to maintain | Every core test pays a host's startup; `cargo-fuzz` and `miri` (`10` §3) want a plain Rust binary; the CLI that `09` Phase 6 promises would discover its blockers in Phase 6; and there is no gate preventing a GPU or DOM dependency from creeping into the core | **Rejected** |
| Headless as a Phase 6 deliverable, alongside the CLI | Defers the work to when it is needed | The property being protected is "the core has no host dependencies," and that property is destroyed by accretion. Discovering it in Phase 6 means auditing five phases of code | **Rejected** |
| **Headless as a first-class target with a CI job from Phase 0** | Cheap now; `cargo test`, `proptest`, `cargo-fuzz` and `miri` all run against it directly; CLI batch and server-side thumbnails become a packaging exercise; the constraint is enforced continuously rather than audited once | One more CI job; a feature flag to keep honest | **Accepted** |

**Decision.**

1. `psyclone-core` builds and **passes its full test suite** with no UI, no windowing and no GPU. The surface that must work headless is: open and save (`.psy`, and the codecs registered in `CodecHub`), `apply(cmds) -> Vec<Patch>` (ADR-032), the CPU composite path (`05` §11), and validation (`04` §10).
2. The GPU is behind a Cargo feature. **Default-off in the core**; the wasm, napi and uniffi targets enable it. No `psyclone-core` code path may require a GPU adapter, a canvas, a window, or any browser global to reach a correct result — only to reach a *fast* one.
3. `pnpm build:headless` and `pnpm test:headless` exist from Phase 0 (`03` §3.3), and **a CI job runs both on every merge** (work item P0-29).
4. This is a **build-target** decision, not a product decision. It does not schedule the CLI — `09` Phase 6 still owns that — and it does not promise a server. It guarantees the core stays capable of both.

**Consequences.**

*Positive.* The fast tier of the test pyramid (`10` §2) runs as plain `cargo test` with no host. `cargo-fuzz`, `miri` and `proptest` (`10` §3) get a target they can actually drive. Server-side thumbnail rendering and CLI batch processing become packaging problems rather than porting problems. And the constraint that makes ADR-001's portability real — *the core depends on no host* — becomes continuously enforced instead of aspirational.

*Negative.* A second build configuration in CI, and a feature flag that will be got wrong at least once; the mitigation is that the CI job fails loudly and immediately. GPU-only code paths need a CPU counterpart to be *testable* headless — but `05` §11 and `10` §4 already require exactly that for correctness reasons, so this adds no new obligation.

*Forecloses.* Any core initialisation path that requires a GPU adapter, a canvas, `window`, or a wasm-only API. Those belong in `psyclone-wasm` / `packages/gpu`, which is where Spine Rule 4(b) already puts them.

**Revisit if.** (a) A correctness-critical path is found that genuinely cannot have a CPU implementation — `05` §11's GPU/CPU parity requirement would have to be revisited first, and it is a stronger constraint than this one; (b) the headless CI job's runtime becomes material against `10` §13's CI budget, in which case it runs the fast tier per-merge and the full tier nightly, which is a scheduling change and not a retraction.

**References.** [R7 §4.1 item 10](../research/R7-collaborative-design-tools.md), [R7 §4.2 item 7](../research/R7-collaborative-design-tools.md); Spine **A7** item 10, Rule 4; `03-Architecture-Overview.md` §3.3, §13.2; `05-Compositing-and-Rendering.md` §11; `10-Testing-Strategy.md` §2, §3; ADR-001, ADR-012, ADR-018, ADR-032; `09-Implementation-Roadmap.md` P0-29.

---

## ADR-034 — The committed selection mask is document data; the in-progress selection is ephemeral

**Status:** Accepted
**Date:** 2026-08-06
**Deciders:** Architecture

**Context.** Spine **A7** adopted [R7 §4.1 item 4](../research/R7-collaborative-design-tools.md) — *"Ephemeral state stays out of the document. Selection, viewport, active tool, hover, current layer, panel state — separate store, never in the doc, never in undo history."* R7 lists **selection** flatly, with no qualification.

`04-Document-Model.md` §1.3 and §3.2 do the opposite, deliberately: `Document.selection` is a field on `Document`, put there on [R1 §5](../research/R1-photopea-gimp-krita.md) recommendation 5 because a selection is a coverage mask, and a mask is a tile store — so in the document it gets copy-on-write, tile-granular undo, mipmaps, LRU eviction, scratch paging and `.psy` serialization with no new code.

This was the **one** place where an adopted R7 item and an existing decision genuinely disagreed rather than differing clerically. It was registered as **OQ-03-15** (`03` §16) and **OQ-04-09** (`04` §12) and explicitly *not* resolved by A7, which recorded it as needing an architect's ruling rather than a documentation fix. This ADR is that ruling.

**Options considered.**

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| **Follow R7 literally: all selection state moves to session state** | One rule, no carve-outs; matches the multi-participant model exactly; `Ctrl+Z` can never produce "undo my selection change" | Cannot round-trip a PSD's *Save Selection* alpha channel as a selection, because the thing the file persists would have nowhere in the document to live. Requires a second, non-tiled mask mechanism duplicating COW, the LRU budget, scratch paging and serialization. Makes *Deselect* non-undoable, which Photoshop users experience as a bug. Moving the mask *in* later is a schema break | **Rejected** |
| Keep `Document.selection` and record R7 item 4 as having an exception | No work; describes today's design | Leaves the ephemeral-state rule with a named exception, which is how rules erode. Says nothing about the marquee mid-drag, which is the half R7 is actually right about | **Rejected** |
| Keep the mask in the document and *also* keep in-progress state there, as a "live" sub-field | Simplest tool code — one place to write | Every `pointermove` becomes a document mutation. This is precisely R7's failure mode: autosave churn, an undo log full of nothing, and multi-view impossible without a schema break | **Rejected** |
| **Split the concept: committed mask is document data, in-progress selection is ephemeral** | Both halves get the right treatment; the ephemeral-state rule keeps no exceptions; PSD round-trips; undo works; the Phase 7 change stays additive | "Selection" now names two things and the boundary has to be stated per tool | **Accepted** |

**Decision.**

1. **The committed selection mask is document data.** `Document.selection` stays on `Document` (`04` §3.2). Four reasons, in the order that decided it:
   - **PSD fidelity requires it.** Photoshop's *Save Selection* writes an alpha channel, and a saved selection is document data that persists across save and reload. A selection mask that could not live in the document could not round-trip a PSD, and **PSD fidelity is the product's market wedge** (`00-Vision-and-Scope.md` §4).
   - **It is a mask, and masks are tiles.** In the document it inherits COW (`04` §5.3), the LRU budget (`04` §5.5), scratch paging (`04` §5.6) and `.psy` serialization (`04` §9) with no new machinery. Modelling it separately means duplicating all of that.
   - **Users expect selection changes to be undoable.** *Deselect* is undoable in Photoshop, and any editor where `Ctrl/⌘+Z` cannot recover a lost selection is broken. That requires history participation (`03` §9.3).
   - **R7's rule is about a different product.** It is written for a multi-participant document where one user's selection must not appear as another's. That is a Phase 7 concern, and the Phase 7 change is **additive**: the mask becomes per-participant, keyed by author (`14` §5.1 item 4). Nothing about today's design blocks it.
2. **The in-progress / live selection is ephemeral, and this half of R7 item 4 is binding.** The marquee being dragged right now, the lasso path mid-draw, the Magnetic Lasso's un-anchored backtrack, the Quick Selection stroke before release, the transient coverage before commit, the handles and the marching-ants geometry — **none of it enters the document and none of it enters the undo log.** It lives in session state with viewport, active tool, hover and panel state (`03` §7), and `03` §7's rule list now names it rather than carrying selection as an exception.
3. **The boundary is per-tool and explicit.** `06` §3.1 states, for every selection tool, the single point at which commit happens and what crosses: exactly one `Selection` value — the rasterized, feathered, already-combined mask plus an optional `sourcePath` — as one command producing one history entry, never one per `pointermove`.
4. **The tie was broken by asymmetry.** Both positions were defensible. Moving the mask *out* of the document later is far cheaper than moving it *in*, and when two designs are both defensible you take the one that is cheaper to reverse.
5. **This resolves OQ-03-15 and OQ-04-09.** Both are marked resolved in place, not deleted.

**Consequences.**

*Positive.* The ephemeral-state rule (`03` §7) has **no exceptions**, which is what makes it enforceable in review. PSD `Save Selection` / `Load Selection` round-trips through the ordinary mask path. *Deselect* and *Reselect* are ordinary history entries, and `Reselect` is free because COW never copied the discarded mask's tiles (`06` §3.2). The selection mask needs no storage mechanism of its own. Tool code gets a clear rule for where transient state may live, which `06` §1.8's preview-layer machinery already supports.

*Negative.* "Selection" is now two words in one, and every doc that says it must mean one of them; `06` §3.1's table exists because that ambiguity has to be paid for once, explicitly. A selection change is a real history entry, so a user who drags twenty marquees gets twenty entries unless `03` §9.3's coalescing applies — that is the intended behaviour, not a defect. And `.psy` files carry a selection, which means a file can be saved with a stale selection the user forgot about; `04` OQ-04-09's original trigger becomes the "revisit if" below rather than an open question.

*Forecloses.* Storing in-progress selection geometry in the document under any name. A `Document.liveSelection` field, or a "selection is being edited" flag on `Document`, is a violation of this ADR regardless of how it is spelled.

**Revisit if.** (a) Real `.psy` files are observed carrying stale selections that surprise users — the fix is a save-time policy question (clear on save, or prompt), not a relocation of the field, and it must be argued as such; (b) undo entries whose only content is a selection change are measured as a material fraction of `03` §9.4's history byte budget, in which case coalescing in `03` §9.3 is tightened before the model is touched; (c) Phase 7 is opened at gate **G5** and the per-participant, author-keyed widening in `14` §5.1 item 4 turns out **not** to be additive after all — that would be new evidence about the Phase 7 shape, and it is the only trigger that could reopen decision point 1. Note that A7 forbids justifying Phase 0–6 work by Phase 7, so this trigger cannot fire before G5.

**References.** [R7 §2.4](../research/R7-collaborative-design-tools.md), [R7 §4.1 item 4](../research/R7-collaborative-design-tools.md); [R1 §5](../research/R1-photopea-gimp-krita.md) recommendation 5; [R5 §8](../research/R5-photoshop-features-ui.md); Spine **A7** item 4; `00-Vision-and-Scope.md` §4; `03-Architecture-Overview.md` §7, §9.3, **OQ-03-15 (resolved by this ADR)**; `04-Document-Model.md` §1.3, §3.2, §5.3, §5.5, §5.6, §9, **OQ-04-09 (resolved by this ADR)**; `06-Tools-Specification.md` §1.8, §3.1, §3.2; `14-Collaborative-Design-Platform.md` §5.1 item 4; ADR-006, ADR-007, ADR-031.

---

# Part B — Performance engineering

Part A decided the architecture. Part B says what "fast enough" means numerically, where the time actually goes, how we will know, and what to do about it in what order.

One rule governs everything below, and it is the project brief's: **instrument from day one.** Not "add profiling in Phase 3." The frame-timing harness, the boundary-crossing counter and the tile-cache statistics are Phase 1 deliverables alongside the tile store itself, because a performance regression you cannot see is a performance regression you will ship.

---

## B.1 Performance budgets

Two numbers per operation. The **hard budget** is a defect threshold: exceeding it on the reference machine is a bug that blocks release. The **stretch target** is what we design toward and what the benchmark suite tracks as the real metric.

**Reference machines.** Desktop: Windows 11, 8-core x64, 32 GB RAM, discrete GPU with WebGPU/D3D12, 2560×1440 at 120 Hz. iPad: current-generation iPad Pro, iPadOS 26+, 2732×2048 at 120 Hz. Budgets are p95 over the benchmark run unless stated; p50 is tracked but is not the gate, because an editor is judged on its worst frames.

**The perception thresholds these are anchored to.** Three are classical HCI constants and are used here as anchors rather than as research-corpus facts: **~100 ms** is the ceiling for an action to feel instantaneous; **~1 s** keeps the user's flow of thought unbroken; **~10 s** is the limit of attention on a task. `[INFERRED]` — the mapping of specific operations onto these thresholds is our judgement. Two are sourced: **frame cadence is display-tied, not 60 Hz** — `requestAnimationFrame` is driven by the viz BeginFrame source, and on a 120/144/240 Hz display you get rAF at that rate, so "do not assume 60Hz anywhere in your timing code" ([R4 §9](../research/R4-electron-gpu-constraints.md)) — and **~9 ms end-to-end is the PencilKit-class native stylus reference**, which web canvas on iPad cannot reach ([R6 §3.8](../research/R6-cross-platform-strategy.md)).

| # | Operation | Hard budget | Stretch | Justification |
|---|---|---|---|---|
| P1 | **Brush dab, pointer-to-photon** (desktop) | **32 ms** | **16 ms** | Native reference is ~9 ms (PencilKit-class, [R6 §3.8](../research/R6-cross-platform-strategy.md)) and is unreachable through a web canvas. 32 ms is two 60 Hz frames — the point at which stroke lag becomes describable rather than merely felt. `desynchronized: true` and `getCoalescedEvents()` are both mandatory to get here ([R4 §9](../research/R4-electron-gpu-constraints.md)). |
| P2 | **Brush dab, pointer-to-photon** (iPad) | **40 ms** | **24 ms** | Same path plus the ~13% JS/WASM WebKit tax (JetStream 3: 306.35 vs 270.9, [R6 §3.3](../research/R6-cross-platform-strategy.md)) and no low-latency present path. Stated honestly in product material rather than discovered by reviewers. |
| P3 | **Frame time while painting**, steady state | **16.7 ms** | **8.3 ms** | 60 Hz and 120 Hz respectively. rAF is display-tied ([R4 §9](../research/R4-electron-gpu-constraints.md)); a 120 Hz panel that runs at 60 fps is visibly worse than a 60 Hz panel at 60 fps. |
| P4 | **Zoom / pan frame time** | **16.7 ms** | **8.3 ms** | Same cadence. Achieved by mip-level selection (Spine C2), not by compositing at 1:1 — compositing at 1:1 while displaying at 12% is the single most common naive failure in this class of app. |
| P5 | **Layer reorder**, 60-layer document | **100 ms** | **33 ms** | Perceived-instantaneous threshold. Reorder changes no pixels — it changes composite order — so the cost is recompositing the affected span, which dirty-rect minimisation should bound to the viewport. |
| P6 | **Adjustment slider drag**, per frame | **16.7 ms** at proxy resolution | **8.3 ms** | Must track the pointer. Achieved by evaluating at the viewport's mip level over the visible region only — darktable's ROI-limited darkroom pipe ([R1 §4](../research/R1-photopea-gimp-krita.md)). |
| P7 | **Adjustment commit**, full resolution | **300 ms** | **100 ms** | Below the flow threshold; at 100 ms it is instantaneous. Runs off the interaction path with progressive tile refresh. |
| P8 | **PSD open**, structured | **120 ms/MB + 40 ms/layer** | **40 ms/MB + 12 ms/layer** | A 25 MB / 25-layer file: hard 4.0 s, stretch 1.3 s — inside the 10 s attention limit at the hard budget and near the flow threshold at stretch. `readPsd` is fully synchronous ([R2 §5.5](../research/R2-psd-format-agpsd.md)) so it runs off the main thread; the per-layer term exists because layer count, not just bytes, drives RLE decode and tile ingestion. |
| P9 | **PSD open**, first paint | **500 ms** | **200 ms** | The flattened composite at the end of a PSD "takes 20 lines of code" to read ([R1 §1.7](../research/R1-photopea-gimp-krita.md)). There is no excuse for a blank canvas while layers decode; show the composite, then swap in the real stack. |
| P10 | **Save** (`.psy`, tiled, content-addressed) | **80 ms/MB written** | **25 ms/MB** | Save must never block editing. The gate is that a save of Profile B completes inside the 10 s attention limit while the UI stays interactive. |
| P11 | **Export PNG**, 6000×4000 flatten + encode | **3 s** | **1 s** | Below the attention limit; progress UI required above 1 s. |
| P12 | **App cold start**, launch to interactive empty document | **3.0 s** | **1.5 s** | Electron 43+ boots the main process from an embedded Node startup snapshot with framework bundles and preload scripts cached as compiled V8 bytecode ([R4 §1](../research/R4-electron-gpu-constraints.md)); Photoshop Web's service-worker caching of precompiled WASM/JS gave a "75% decrease in time spent on code initialization" ([R6 §2.2](../research/R6-cross-platform-strategy.md)). Shader pipeline precompilation (ADR-019) is charged to this budget. |
| P13 | **Tool switch** | **50 ms** | **16 ms** | Well inside perceived-instantaneous. Anything slower means the tool is doing work at activation that belongs at first use. |
| P14 | **Panel open / close** | **100 ms** | **32 ms** | Perceived-instantaneous threshold; 32 ms is two frames, which reads as immediate. |
| P15 | **Undo / redo**, one step | **50 ms** | **16 ms** | ADR-007 makes this O(touched tiles); if it is not fast, the history design has been violated somewhere. |
| P16 | **New document**, 2000×2000 | **200 ms** | **60 ms** | Allocation is lazy (absent tiles cost zero), so this is dominated by UI setup. |
| P17 | **Layer thumbnail refresh** after a commit | **100 ms** | **33 ms** | Off the interaction path; sourced from the top mip level, which is one tile. |
| P18 | **Document switch** (tab change) | **150 ms** | **50 ms** | The target `WebContentsView` already holds its own state (ADR-005); this is a view swap plus a composite. |

**Budgets that are explicitly *not* set, and why.** Filter execution time is not given a global budget: a Gaussian blur at radius 4 and radius 400 are different operations, and a single number would be either meaningless or wrong. Filters are instead governed by P6/P7 for interactive preview and by per-filter benchmarks (B.5). Startup-to-*first-PSD-open* is not budgeted separately; it is P12 plus P8.

---

## B.2 Memory budgets

### B.2.1 The envelope

| Component | Desktop (Electron) | iPadOS (WKWebView) | Source / basis |
|---|---|---|---|
| Shell baseline (main + GPU process + shell renderer) | **~300 MiB** | **~150 MiB** | `[INFERRED]` — R4 gives disk sizes (116–137 MiB framework, 250–400 MB installed) but no runtime RSS. Anchors: Photopea reports 80 MB after load with no document; GMail 280 MB ([R1 §1.6](../research/R1-photopea-gimp-krita.md)). Treated as a budget to measure in Phase 1, not a fact. |
| WASM heap: code, document tree, tile index, working buffers | **≤ 256 MiB** | **≤ 160 MiB** | Excludes tile payloads. Index overhead is 48 B/entry ([`04-Document-Model.md` §5.5](./04-Document-Model.md)); Profile C's 17 GiB working set has ~840k index entries ≈ 40 MiB of index alone. |
| **Tile cache (LRU, hard ceiling)** | **1 GiB** default, `min(configured, 0.5 × system RAM)` | **400 MiB**, not user-raisable | Spine C3. iPad: WebKit deletes all compiled JS at 65% pressure and kills at 100%; Photopea hit a ~1 GB wall affecting 150k+ users ([R6 §3.7](../research/R6-cross-platform-strategy.md)). |
| History payloads | **≤ 20% of cache** (205 MiB desktop / 80 MiB iPad) | as left | Carved from the cache budget, not additional to it (ADR-007). Oldest steps collapse when exceeded. |
| GPU textures (atlas pages, composite targets, ping-pong, LUTs) | **≤ 512 MiB** | **≤ 192 MiB** | One GPU process, one global VRAM pool for the whole app — adding windows does not add GPU memory ([R4 §2](../research/R4-electron-gpu-constraints.md)). iPad additionally carries a documented canvas memory cap: *"Total canvas memory use exceeds the maximum limit (224 MB)"* ([R6 §3.7](../research/R6-cross-platform-strategy.md)). |
| Scratch (disk / OPFS) | Unbounded, checked against free space | Checked against OPFS quota | Spine C4. |
| **Address-space ceiling** | 4 GiB per wasm32 instance; 4 GB V8 heap per process | 4 GiB wasm32, **no Memory64 in Safari** | [R4 §3](../research/R4-electron-gpu-constraints.md), [R6 §3.7](../research/R6-cross-platform-strategy.md). |
| **Practical process total to stay under** | ~2.2 GiB | **~1.0 GiB** | iPad figure is Photopea's field-observed kill point, treated as the ceiling rather than the target. |

Tile arithmetic at ADR-013's default `tileSize = 128`: **RGBA8 = 64 KiB/tile**, **RGBA16F = 128 KiB/tile**, **RGBA32F = 256 KiB/tile**, **8-bit single-channel mask = 16 KiB/tile**. Grids are `ceil(w/128) × ceil(h/128)`, so edge padding is real and counted. The mip pyramid is a geometric sum with ratio ¼, i.e. **+33.3%** over level 0 ([R1 §2.3](../research/R1-photopea-gimp-krita.md)).

> Note on Spine A1's tile count: A1 cites "1,467 at 128²" for a 6000×4000 layer, which is the *area* figure (24,000,000 ÷ 16,384 = 1,464.8). The grid-aligned figure including edge padding is **47 × 32 = 1,504**. This document uses grid-aligned counts throughout, because that is what the store actually allocates.

### B.2.2 Three worked profiles

**Profile A — 2000×2000, 8 layers, 8-bit RGBA, 3 masks. A web graphic.**

```
grid            = ceil(2000/128) × ceil(2000/128) = 16 × 16 = 256 tiles
full layer L0   = 256 × 64 KiB                              = 16.0 MiB
avg coverage    = 45%  →  7.2 MiB per layer
```

| Item | Calculation | Bytes |
|---|---|---|
| 8 layers, level 0 | 8 × 7.2 MiB | 57.6 MiB |
| Mip pyramid (+33.3%) | 57.6 × 0.333 | 19.2 MiB |
| 3 masks @45% + mips | 3 × (0.45 × 256 × 16 KiB) × 1.333 | 7.2 MiB |
| Composite cache, level 0 | 256 × 64 KiB | 16.0 MiB |
| History, 40 steps × ~8 tiles | 40 × 8 × 64 KiB | 20.0 MiB |
| **Tile-side total** | | **120.0 MiB** |
| GPU (composite target + source pages + ping-pong) | ~45 × 2 MiB atlas pages | ~90 MiB |
| WASM heap | code + index (~1.5k entries) + working | ~60 MiB |
| **Desktop process total** | +300 MiB shell | **≈ 570 MiB** |
| **iPad process total** | +150 MiB shell, GPU ~70 MiB | **≈ 400 MiB** |

**Verdict: fits everywhere, comfortably.** Tile cache use is 120 MiB against a 400 MiB iPad budget — 30%. Nothing pages. This is the profile the app must feel instant on, and every budget in B.1 is a stretch target here, not a hard one.

**Profile B — 6000×4000, 25 layers, 8-bit RGBA, 15 masks. A photo composite.**

```
grid            = ceil(6000/128) × ceil(4000/128) = 47 × 32 = 1,504 tiles
full layer L0   = 1,504 × 64 KiB                            = 94.0 MiB
avg coverage    = 50%  →  47.0 MiB per layer
```

| Item | Calculation | Bytes |
|---|---|---|
| 25 layers, level 0 | 25 × 47.0 MiB | 1,175.0 MiB |
| Mip pyramid (+33.3%) | 1,175 × 0.333 | 391.7 MiB |
| 15 masks @50% + mips | 15 × (0.50 × 1,504 × 16 KiB) × 1.333 | 235.0 MiB |
| Composite cache, level 0 | 1,504 × 64 KiB | 94.0 MiB |
| History, 60 steps × ~25 tiles | 60 × 25 × 64 KiB | 93.8 MiB |
| **Logical working set** | | **1,989 MiB ≈ 1.94 GiB** |

Now the number that actually matters — the **pinned set**, which cannot be evicted (`04-Document-Model.md` §5.5 pins the viewport at the current mip level, the in-flight stroke, and uncommitted dirty tiles):

```
viewport 2560×1440 at 100% zoom = ceil(2560/128) × ceil(1440/128) = 20 × 12 = 240 tiles
composite pinned                = 240 × 64 KiB                    = 15.0 MiB
worst case, all 25 layers contribute to that region:
  source pinned                 = 25 × 240 × 64 KiB               = 375.0 MiB
at mip level 2 (25% linear, i.e. a 25% zoom view), the same view pins 1/16 as much = 23.4 MiB
```

| Platform | Cache budget | Logical set | Resident | On scratch | Pinned @100% zoom | Verdict |
|---|---|---|---|---|---|---|
| **Desktop** | 1,024 MiB | 1,989 MiB | 1,024 MiB | ~965 MiB | 390 MiB (38% of budget) | **Fits.** Paging is routine, not pathological. |
| **iPad** | 400 MiB | 1,989 MiB | 400 MiB | ~1,589 MiB | **390 MiB (98% of budget)** | **Fits only away from 1:1.** At 100% zoom with all layers overlapping, the pinned set alone consumes the budget and the cache thrashes. |

That last row is the single most useful number in this section, and it is a design input rather than a warning: **on iPad, 1:1 compositing of a 25-layer 6000×4000 document is not viable.** The mitigation is specified in B.2.3.

**Profile C — 12000×9000, 60 layers, 8-bit RGBA, 30 masks. A poster.**

```
grid            = ceil(12000/128) × ceil(9000/128) = 94 × 71 = 6,674 tiles
full layer L0   = 6,674 × 64 KiB                             = 417.1 MiB
avg coverage    = 45%  →  187.7 MiB per layer
```

| Item | Calculation | Bytes |
|---|---|---|
| 60 layers, level 0 | 60 × 187.7 MiB | 11,262 MiB |
| Mip pyramid (+33.3%) | 11,262 × 0.333 | 3,752 MiB |
| 30 masks @45% + mips | 30 × (0.45 × 6,674 × 16 KiB) × 1.333 | 1,877 MiB |
| Composite cache, level 0 | 6,674 × 64 KiB | 417 MiB |
| History, 60 steps × ~40 tiles | 60 × 40 × 64 KiB | 150 MiB |
| **Logical working set** | | **17,458 MiB ≈ 17.0 GiB** |
| Tile index entries | ~840k × 48 B | ~40 MiB |
| Pinned @100% zoom, 60 layers | 60 × 240 × 64 KiB | **900 MiB** |

| Platform | Verdict |
|---|---|
| **Desktop** | **Fits, with caveats.** 17 GiB never approaches memory because only 1 GiB is resident; it approaches *disk*, and requires ~17 GiB of free scratch space, which is checked at open. The pinned set at 100% zoom (900 MiB) is 88% of the cache budget — 1:1 editing of all 60 layers simultaneously is at the edge, and the mitigation in B.2.3 applies here too. The document is 108 Mpx, comfortably inside Chromium's 268,435,456 px canvas area cap and 65,535 px dimension cap ([R4 §3](../research/R4-electron-gpu-constraints.md)) — but we never build a document-sized canvas, which is exactly why a 30000×30000 document (900 Mpx) would also open. |
| **iPad** | **Does not fit.** A 400 MiB budget against a 17 GiB working set is a 42:1 ratio; the pinned set alone is 2.25× the entire budget; and ~17 GiB of OPFS scratch exceeds what most iPads have free. This document opens in Proxy Mode or not at all. |

### B.2.3 What the app does when a document does not fit

Never silently succeed into thrash. Four gates, in order, all evaluated **before** decode from the PSD/`.psy` header plus layer count:

1. **Pre-flight estimate.** `projected_working_set ≈ layers × coverage_estimate × grid_tiles × tile_bytes × 1.333`, with `coverage_estimate` defaulting to 0.5 and refined from layer bounds where the header gives them. Cheap, and it happens before a single tile is allocated.
2. **Scratch check.** If `projected_working_set > free_scratch_space`, **refuse with the number** — "this document needs about 17 GB of scratch space; 4 GB is available" — and offer Proxy Mode. Never begin a decode that will fail at 80%.
3. **Proxy Mode**, offered when `projected_working_set > 4 × cache_budget`. The document opens with mip level *N* as the working resolution, chosen so the projected set lands under 2× budget. Edits apply to the proxy; the full-resolution levels stay on scratch; export re-applies the recorded command log at full resolution (which ADR-007's replayable log makes possible). A persistent, non-dismissable badge states the working resolution.
4. **Proxy View**, applied automatically whenever `pinned_set_at_current_zoom > 0.8 × cache_budget`. The compositor stops compositing at 1:1 and composites from mip level *N*, upsampling for display, with a visible "proxy view" indicator and a one-click "render at full resolution for this viewport" action. This is what makes Profile B usable on iPad and Profile C usable on desktop, and it is a rendering decision, not an error.

Gates 3 and 4 are distinct: gate 3 changes the *document's* working resolution for the session; gate 4 changes only what the *viewport* composites from, and reverses itself as soon as the user zooms out.

PSD-specific pre-flight is inherited from ag-psd's own threat model, which is worth applying to trusted files too: *"maliciously formatted files can declare large layer sizes without having to encode any data inside the file… even valid PSD files could require terabytes of memory to be decompressed into bitmaps"* ([R2 §5.5](../research/R2-psd-format-agpsd.md)). Layer bounds are independent of document bounds and may exceed them and may be negative — **never size a buffer from the document dimensions when decoding a layer** ([R2 §7.5](../research/R2-psd-format-agpsd.md)).

---

## B.3 The performance model — where the time actually goes

An image editor spends its time in exactly four places. Naming them is useful because it stops the reflex of attributing every slowdown to "the code being slow," and because each has a different mitigation and a different measurement.

### Cost centre 1 — Per-pixel compute (ALU)

The arithmetic itself: blend functions, adjustment curves, convolution taps, resampling weights. Scales with `pixels × operations_per_pixel`, and is the *only* cost centre that a faster algorithm helps directly.

**Mitigation.** (a) **Do it on the GPU**, where thousands of lanes run the kernel concurrently — Photopea's entire design is "WebGL2 as a compute engine, not a scene renderer," with one context, one FBO, one full-screen-quad VBO, and hardware blending disabled so PSD semantics are exact ([R1 §1.3](../research/R1-photopea-gimp-krita.md)). (b) **Do less of it** — mip-level selection (Spine C2) reduces the pixel count quadratically with zoom, so a 12% view costs ~1.4% of the pixels. (c) **Precompute into LUTs** — a Curves adjustment is a 256×1 texture lookup, not a spline evaluation per pixel. (d) **SIMD where it must be on the CPU** — Adobe measured "3–4× speedup on average and in some cases a 80–160× speedup" for their Halide operations ([R6 §2.2](../research/R6-cross-platform-strategy.md)). (e) **Separability** — a Gaussian is two 1-D passes, not one 2-D pass, turning O(r²) into O(r).

**Measurement.** GPU timer queries per pass where available (B.4); CPU `criterion` benchmarks in Mpx/s per kernel; the derived metric that matters is **megapixels per millisecond per pass**, which is comparable across machines in a way that raw milliseconds is not.

### Cost centre 2 — Memory bandwidth

Moving bytes: texture uploads and downloads, tile reads and writes, ping-pong render targets, scratch I/O, mip generation. This is usually the *dominant* cost in a layered compositor and is the one most often misdiagnosed as compute.

GIMP is the worked example of getting this wrong, and R1 §2.6 dissects it mechanically: its default precision is 8-bit non-linear but Normal-mode compositing is declared linear-RGB, so **every composite runs a babl fish `u8 sRGB → linear float → composite → u8 sRGB` per tile** — "4× the memory traffic of an 8-bit compositor plus two transfer-curve evaluations." Compounding it, "every node materializes": GEGL is buffer-to-buffer per operation, so a 12-filter stack means 12 round trips through 128×128 tiles and a global mutex'd LRU. The community's own verdict on the result is *"GEGL is faster than Krita. But it will go slow if a dozen or so filters are chained."*

**Mitigation.** (a) **RGBA16F rather than RGBA32F for compositing — but only at 8-bit** (ADR-026 / Spine A6). At 8-bit the saving is free: half the bandwidth, and linear filtering is core via `OES_texture_half_float_linear`. R4 §4's wider claim that *"~11 bits of mantissa is plenty for 16-bit-per-channel authoring with headroom"* ([R4 §4](../research/R4-electron-gpu-constraints.md)) **is contradicted by measurement** — `05-Compositing-and-Rendering.md` §13.3 finds one f16 ULP near white spans 32 sixteen-bit levels, so 16- and 32-bit documents composite into RGBA32F and pay the 2× bandwidth deliberately. Do not re-derive a flat 16F pipeline from R4 §4; read ADR-026 first. (b) **Do not materialise every node** — fuse adjacent point operations into one pass; this is the specific GEGL mistake not to repeat. (c) **Gamma-space blending avoids GIMP's round trip entirely** (ADR-009) — the correctness decision happens to also be the bandwidth decision. (d) **Never read back from the GPU on the interaction path**; WebGPU readback is asynchronous only, and Figma "needed a dynamic fallback system" for exactly this ([R1 §4](../research/R1-photopea-gimp-krita.md)). (e) **Sub-region uploads**, with Photopea's heuristic as the reference: if the dirty rect covers more than ~1/10 of the image, do a full upload instead of `texSubImage2D` ([R1 §1.3](../research/R1-photopea-gimp-krita.md)).

**Measurement.** A per-frame **bytes-moved counter**, broken down into upload / download / tile-read / tile-write / scratch. Divide by frame time for an effective bandwidth figure and compare against the device's theoretical bandwidth; if a "compute-bound" pass is at 70% of memory bandwidth it is not compute-bound.

### Cost centre 3 — Boundary crossings

JS↔WASM calls, main-thread↔worker messages, renderer↔main IPC, CPU↔GPU submissions. Each has a fixed cost that is independent of payload size, so **crossing count matters more than crossing size**, until the payload is large enough that copying dominates — at which point the copy itself becomes cost centre 2.

This is the cost centre Spine Rule 3 exists for: *"Design as if the boundary were a network hop, because on the iPad shell it nearly is."* R6 §4.2 names it as "the tax you cannot vectorize away."

**Mitigation.** (a) **Batch into op-graphs over tile sets**, never per-pixel or per-object chatter. (b) **Transfer, never clone**: `postMessage(data, [transferList])` with an `ArrayBuffer` in the transfer list is an O(1) ownership handover, while omitting the transfer list makes structured clone **deep-copy the entire buffer** — for a 100 MB layer, a full memcpy plus double peak memory ([R4 §3](../research/R4-electron-gpu-constraints.md)). (c) **`SharedArrayBuffer` for tile stores both main thread and workers read**, which needs no transfer and no detach — requiring the COOP/COEP custom-protocol setup from day one, since retrofitting it is painful and `file://` cannot set headers. (d) **`ImageBitmap` over `ImageData`** for moving rendered results, since it is transferable. (e) **Amortise WASM entry**: one call that processes 400 tiles beats 400 calls that process one.

**Measurement.** A **boundary-crossing counter** per frame, per boundary, with bytes; asserted against a per-frame budget in development builds (B.4).

### Cost centre 4 — GPU state changes

Pipeline switches, bind-group/uniform rebinds, framebuffer binds, texture binds, and — worst of all — **shader compilation**, which can stall a frame entirely the first time a permutation is used.

**Mitigation.** (a) **Atlas pages**: ADR-013's 512×512 pages of 4×4 storage tiles mean the GPU sees 16× fewer resources than the store holds. (b) **Sort draws by pipeline** so each pipeline is bound once per frame, and by bind group within that. (c) **Immediates (push constants)** for per-draw layer parameters — `<immediate>` WGSL address space plus `setImmediates()`, Chrome 149–150 — instead of per-draw buffer churn ([R4 §4](../research/R4-electron-gpu-constraints.md)). (d) **Precompile the common permutation set at app start** and cache the rest to disk (ADR-019), so a user applying Colour Burn for the first time does not drop a frame. (e) One GPU context per document, with every thumbnail and preview fed from it via 2D canvases — Chromium's explicit recommendation and the only way to survive the 16-context cap ([R4 §3](../research/R4-electron-gpu-constraints.md)).

**Measurement.** Per-frame counters for draw calls, pipeline switches, bind-group switches and framebuffer binds; plus a **shader-compilation event log** that records every compile with its permutation key and duration, so a first-use stall is attributable rather than mysterious.

---

## B.4 Instrumentation from day one

All of this is Phase 1, shipped in the same PRs as the subsystems it measures.

### B.4.1 Frame-timing harness

A fixed-size ring buffer of the last **600 frames** (5 s at 120 Hz), allocated once, never resized, written from both Rust and TypeScript into the same shared record:

```
FrameRecord {
  frame_id: u64,           begin_ts_us: u64,        present_ts_us: u64,
  phases: [PhaseSpan; N],  // see B.4.2
  input_events: u16,       coalesced_samples: u16,  // getCoalescedEvents() yield
  dabs: u16,               tiles_dirtied: u16,      tiles_composited: u16,
  draw_calls: u16,         pipeline_switches: u16,  bind_switches: u16,
  bytes_uploaded: u32,     bytes_downloaded: u32,   bytes_scratch_io: u32,
  crossings_js_wasm: u16,  crossings_worker: u16,   crossings_ipc: u16,
  gpu_ns: u64,             gpu_ns_valid: bool,
  cache: TileCacheSnapshot, mip_level: u8,          backend: Backend,
}
```

The buffer is readable from the perf HUD, dumpable to JSON by `Help > Export Performance Trace`, and included in ADR-022's diagnostic bundle. In release builds the counters are plain integer increments — cheap enough to leave on permanently, which is the point: **the harness is not a debug build feature**, because the frames that matter happen on users' machines.

### B.4.2 Per-phase markers

One enum, used by both languages, so a Rust span and a JS mark share a vocabulary and a timeline:

`InputDrain` → `StrokeSolve` → `DabRaster` → `TileCommit` → `DirtyRectUnion` → `MipInvalidate` → `CompositeBuild` → `GpuUpload` → `GpuSubmit` → `Present`, plus the off-path phases `FilterEval`, `ScratchWrite`, `ScratchRead`, `CodecDecode`, `CodecEncode`, `ThumbnailRefresh`, `ShaderCompile`.

Phase names are identical to ADR-022's `tracing` span names. In development, phases also emit `performance.mark`/`performance.measure` so Chrome DevTools' timeline shows our phases inline with Chromium's own — which is how a stall gets attributed to *their* GC rather than *our* compositor, or vice versa.

### B.4.3 In-app performance HUD

Toggled with a shortcut, off by default, rendered as DOM overlay (never into the document canvas). Four collapsible sections:

| Section | Contents |
|---|---|
| **Frame** | p50 / p95 / max frame time over the last 600 frames as a sparkline; current mip level; backend (WebGPU / WebGPU-compat / WebGL2) and adapter name; dropped-frame count; vsync interval detected. |
| **Latency** | Pointer-to-photon estimate (last input timestamp in the presented frame → present time); coalesced samples per frame; predicted-events usage; input queue depth. |
| **Memory** | Tile cache: resident / logical / budget / pinned bytes; hit rate; evictions per second; write-back MB/s; paged-in per second; `Solid` and `Absent` tile ratios; history bytes; index entry count; WASM heap size and grow count; estimated GPU texture bytes. |
| **GPU** | Draw calls, pipeline switches, bind switches, bytes uploaded/downloaded per frame; GPU time per pass where timer queries are available; shader compilations this session with the slowest three permutation keys. |

The **tile-cache statistics** deserve their own note because they are the earliest warning system we have. GEGL tracks `cache_total` separately from `cache_total_uncloned` so shared bytes are accounted correctly ([R1 §2.1](../research/R1-photopea-gimp-krita.md)), and we do the same: **`resident_bytes` counts each unique payload once**, `logical_bytes` ignores sharing. The ratio between them is the COW sharing factor, and a sharing factor that collapses toward 1.0 during a stroke means COW is not working and write amplification has begun — which is a bug you can see in the HUD before you can feel it.

### B.4.4 GPU timer queries, and their limits

Where available, each render/compute pass is bracketed by timestamp queries and the resolved values are attributed to the phase that issued them. **Availability is not guaranteed and must be feature-detected.** On WebGPU, timestamp queries are an optional feature that must be requested at device creation and may be absent or coarsened for privacy; on WebGL2 the equivalent is an extension whose presence varies by vendor and driver. **[UNVERIFIED]** — the research corpus does not cover GPU timer-query availability on either backend, so this is specified defensively rather than assumed.

Consequences, designed in from the start: `gpu_ns_valid` is a per-frame flag, never an assumption; when queries are unavailable the HUD shows **submit-to-present wall time** instead and labels it as such; and **no automated gate depends on GPU timer values**, because a metric that silently vanishes on a subset of machines cannot be a CI threshold. GPU-side regressions are caught instead by the CPU-side proxies — draw calls, pipeline switches and bytes uploaded — which are always available and are the things we can actually control.

### B.4.5 The boundary-crossing counter

Every generated binding function is wrapped, at build time, in a counter increment for its boundary class, plus a byte count where a payload is passed. Development builds additionally assert a **per-frame crossing budget** — a violation logs the call site and the count, which is how "someone added a per-layer call inside the composite loop" gets found on the day it is written rather than in Phase 4.

Initial budgets, to be tuned against measurement rather than defended: **≤ 32 JS↔WASM crossings per frame** on the interaction path; **≤ 8 worker messages per frame**; **≤ 4 renderer↔main IPC round trips per frame**. Batch operations count as one crossing regardless of how many tiles they cover, which is precisely the behaviour the budget is designed to encourage.

### B.4.6 Making regressions fail CI

Three gates, all on a **pinned self-hosted runner** with a real GPU, because a benchmark on a shared cloud VM measures the cloud.

1. **Benchmark gate.** The B.5 suite runs on every merge to the main branch. Results are compared against a committed `bench/baseline.json`. **Fail on: p50 regression > 10%, or p95 regression > 20%, or any hard-budget violation from B.1.** Metrics with known variance above those thresholds are listed in an explicit `noisy` allowlist with a documented reason and a wider band — the allowlist is reviewed quarterly, because the temptation to grow it is exactly how a benchmark gate dies.
2. **Counter gate.** Structural counters — draw calls, pipeline switches, boundary crossings, bytes uploaded per frame — are asserted against **exact expected values**, not ranges, for a fixed scripted scenario. These are near-zero-variance, so they catch algorithmic regressions (an extra pass, a lost batch) that timing noise would hide. This is the highest-signal gate in the set.
3. **Memory gate.** Peak resident bytes, peak pinned bytes and total scratch written for each of Profiles A/B/C, asserted against B.2's numbers with a 10% margin.

Baseline updates require an explicit commit that changes `bench/baseline.json`, with the reason in the message. A regression is never fixed by moving the baseline without one.

---

## B.5 The Phase 1 benchmark suite

Each benchmark has a name, an input, a metric and a threshold. All are runnable locally with one command and all run in CI. Where a benchmark's threshold is a B.1 budget, the budget is the threshold.

| Name | Input | Metric | Threshold |
|---|---|---|---|
| **`bench/tile-size-sweep`** *(ADR-013 — this is the one that locks the default)* | Profiles A and B, with the store's `tileSize` ∈ {64, 128, 256}, on Windows/NVIDIA, macOS/Apple Silicon, iPad; CPU and GPU paths | Brush-dab p95 latency; full-viewport composite ms; COW bytes cloned per 1,000-dab stroke; tile-index ops/frame; eviction rate at 1 GiB and 400 MiB budgets; draw calls and pipeline switches/frame; scratch write MB/s | **128 stays unless another size wins ≥10% on dab p95 *or* ≥10% on composite time while losing ≤5% on the other.** Result is written back into ADR-013 and its status changes to Accepted. |
| `bench/brush-stroke-replay` | A recorded 3,000-sample pressure stroke replayed at 240 Hz over Profile B | Pointer-to-photon p50/p95; dabs/s; tiles dirtied per stroke; COW clone bytes | P1/P2 (32 ms / 40 ms p95) |
| `bench/composite-viewport` | Profile B, 2560×1440 viewport, at zoom 100% / 50% / 25% / 12% | Composite ms per frame; mip level chosen; tiles composited; draw calls | P3 (16.7 ms); mip level must be ≥2 at 25% zoom — a wrong mip choice is a correctness failure here, not a slow one |
| `bench/zoom-pan-sweep` | Profile B; scripted continuous zoom 5%→400% and a full-canvas pan | Frame time p95; cache hit rate; pinned bytes peak | P4 (16.7 ms); pinned peak must stay under 80% of budget or Proxy View must engage (B.2.3) |
| `bench/adjustment-drag` | Profile B with a Curves layer over 25 layers; scripted 200-step slider drag | Per-frame ms at proxy resolution; commit ms at full resolution | P6 (16.7 ms), P7 (300 ms) |
| `bench/filter-kernels` | 4000×4000 single layer: Gaussian r=4/40/400, unsharp mask, Levels, Curves, HSL | Mpx/ms per kernel, per backend (WGSL compute, GLSL fragment, WASM SIMD, WASM scalar) | No absolute gate; **the ratio between backends is the tracked metric**, and a WGSL compute path slower than its GLSL fragment equivalent is a defect |
| `bench/psd-open-corpus` | The Phase 1 PSD corpus subset: 20 files, 1–120 MB, 3–80 layers, 8/16-bit, PSD and PSB | ms/MB and ms/layer; first-paint ms; peak allocation during decode | P8, P9; **peak decode allocation must stay under 2× the final tile bytes** — a violation means whole layers are being materialised where tiles should be |
| `bench/psd-save-roundtrip` | The same corpus, opened and written back | ms/MB written; byte-identity of preserved unknown blocks | P10; **100% byte-identity on preserved blocks** — this is a correctness gate wearing a benchmark's clothes |
| `bench/undo-redo-storm` | Profile B; 200 mixed operations, then 200 undos, then 200 redos | Per-step p95 ms; history bytes; peak resident | P15 (50 ms); history bytes ≤ 20% of cache budget |
| `bench/cache-thrash` | Profile B at a forced 400 MiB budget (the iPad configuration, run on desktop for repeatability) | Evictions/s; scratch write MB/s; frame-time p95 under sustained pan; sharing factor `logical/resident` | Frame p95 ≤ 33 ms (two 60 Hz frames) under sustained paging; **no unbounded growth in evictions/s** over a 60 s run |
| `bench/boundary-crossing-census` | Scripted 60 s session: paint, adjust, reorder, zoom, undo | Crossings per frame by boundary; bytes per crossing; the top 10 call sites | B.4.5 budgets (32 / 8 / 4), asserted exactly |
| `bench/cold-start` | Packaged app, cold OS cache, launch to interactive empty document | Total ms, broken down by phase including `ShaderCompile` | P12 (3.0 s); shader precompilation ≤ 300 ms of it |
| `bench/memory-profiles` | Profiles A, B, C opened and exercised | Peak resident, peak pinned, total scratch written, index entries | B.2's table ±10%; Profile C must trigger the correct B.2.3 gate rather than failing |
| `bench/gpu-state-census` | Profile B, one composited frame | Draw calls, pipeline switches, bind-group switches, framebuffer binds | Asserted exactly; **draw calls must scale with atlas pages, not storage tiles** — a 16× jump means the atlas batching in ADR-013 has been bypassed |

---

## B.6 Optimization playbook

**The rule that governs the list: no optimization on this page may be applied before the measurement that justifies it.** Every entry names its trigger metric. If the metric is not in the red, the optimization is not warranted, and applying it anyway spends complexity budget on nothing. Ordered by leverage — roughly, expected win divided by cost.

| # | Optimization | Trigger metric | What it does | Cost |
|---|---|---|---|---|
| 1 | **Mip-level selection** | Composite ms at zoom < 100%; `mip_level` in `bench/composite-viewport` | Composite from the pyramid level nearest the display scale. Quadratic reduction in pixels: a 25% view costs ~6% of the work. Spine C2 — the single largest win available, and the #1 naive bug if absent. | Low. The pyramid already exists (ADR-006). |
| 2 | **Dirty-rect minimisation** | `tiles_composited` per frame vs tiles actually changed | Union of changed regions, snapped to tile bounds, intersected with the viewport. GIMP snaps damage to a 32×32 grid and accumulates into a region ([R1 §2.3](../research/R1-photopea-gimp-krita.md)); Photopea uses `SCISSOR_TEST` per dirty rect ([R1 §1.3](../research/R1-photopea-gimp-krita.md)). | Low, and it must be right from the first compositor, not added later. |
| 3 | **Batch boundary crossings** | `crossings_js_wasm` per frame vs B.4.5's budget of 32 | Convert N per-object calls into one op-graph call over a tile set. Spine Rule 3. Usually the largest single win on the iPad path. | Low — it is an API-shape decision, not an algorithm. |
| 4 | **Group composite caching** | `tiles_composited` on frames where only one layer changed | Cache the composited result of each non-pass-through group; a change inside a group invalidates only that group and the groups above it. Photopea's author names sub-tree buffers as intrinsic to PSD rendering ([R1 §1.6](../research/R1-photopea-gimp-krita.md)); GIMP 3.x gives each filter in a stack its own cache ([R1 §2.4](../research/R1-photopea-gimp-krita.md)). | Medium. Invalidation correctness is the hard part. |
| 5 | **Dab caching** | Dabs/s in `bench/brush-stroke-replay`; CPU time in `DabRaster` | Reuse rendered dabs across a stroke when parameters are unchanged within a precision tolerance. Krita: *"up to 2 times faster"* on benchmarks, *"Artists report up to 20% speed gain while painting"*, at the cost of tolerating subpixel differences — exposed as a precision dial 1–5 ([R1 §3.6](../research/R1-photopea-gimp-krita.md), OQ-01-12). | Medium. Requires ADR-015's `FixedBuffer`. |
| 6 | **Avoid GPU pipeline switches** | `pipeline_switches` per frame in `bench/gpu-state-census` | Sort draws by pipeline, then by bind group. Use immediates for per-draw parameters ([R4 §4](../research/R4-electron-gpu-constraints.md)). | Low. Mostly a sort. |
| 7 | **Texture atlasing** | `draw_calls` scaling with storage tiles rather than atlas pages | ADR-013's 512×512 pages of 4×4 tiles. Already the design; this entry exists so that a regression away from it is recognised as a regression. | Already paid. |
| 8 | **Progressive / frame-budgeted refinement** | Frame p95 during large-region invalidation | Refine off-viewport tiles in idle time with an adaptive chunk size. GIMP's `GimpChunkIterator` keeps a 3-sample sliding window of achieved throughput and **adapts chunk area so each idle iteration costs ~66 ms**, with a priority region for the visible viewport processed first ([R1 §2.3](../research/R1-photopea-gimp-krita.md)). Cheapest responsiveness win available. | Medium. |
| 9 | **SIMD in Rust** | Mpx/ms gap between scalar and vector paths in `bench/filter-kernels` | Vectorize the CPU kernels that survive after GPU offload. Adobe: 3–4× average, 80–160× peak ([R6 §2.2](../research/R6-cross-platform-strategy.md)); Safari has had WASM SIMD since 16.4 ([R6 §3.6](../research/R6-cross-platform-strategy.md)). Requires contiguous runs — Krita's stride iterator is *"about twice faster(!)"* than a per-pixel one ([R1 §3.7](../research/R1-photopea-gimp-krita.md)). | Medium-high per kernel. Do the top three by profile, not all of them. |
| 10 | **Avoid React re-renders** | React commit time in the DevTools timeline; `InputDrain`→`Present` on frames where only a panel changed | Selector-granular Zustand subscriptions (ADR-016); memoized rows; virtualized layer lists past ~100 rows. tldraw's model: *"changing one shape's color won't trigger re-renders for unrelated shapes"* ([R1 §4](../research/R1-photopea-gimp-krita.md)). | Low, if ADR-016's discipline held; high if it did not. |
| 11 | **Tile compression before swap** | `bytes_scratch_io` and eviction rate in `bench/cache-thrash` | Krita's middle tier: `NORMAL → COMPRESSED → SWAPPED`, compressing before writing to disk ([R1 §3.1](../research/R1-photopea-gimp-krita.md)). Deferred to Phase 3 by ADR-006. | High. Only if scratch I/O is measured to dominate. |
| 12 | **Predicted events for latency hiding** | Pointer-to-photon p95 vs P1/P2 | `getPredictedEvents()` extrapolates future positions for draw-ahead; Baseline late 2024, with a UA-defined event count ([R4 §9](../research/R4-electron-gpu-constraints.md)). Wrong predictions must be visually retractable. | Medium, and it can look worse than it is fast. Measure user perception, not just latency. |

**Traps — optimizations that look like leverage and are not.**

- **Premature WASM micro-optimization.** The planning number is 1.3–1.6× native for compute-bound imaging code, and WASM SIMD closes most of that ([R6 §4.2](../research/R6-cross-platform-strategy.md)). Hand-tuning WASM before the GPU path, the mip selection and the dirty rects are right is optimising the smallest of the four cost centres. Note also that R6's own worst-case benchmark caveat applies: libsodium leans hard on 128-bit arithmetic and is not representative of image filters.
- **Over-threading.** Krita's scheduler exists because raw parallelism is not the goal — its **balancing ratio** explicitly trades brush-dab throughput against canvas-refresh latency, and *"If value < 1.0, then the priority is given to updates"* ([R1 §3.5](../research/R1-photopea-gimp-krita.md)). More workers on a bandwidth-bound composite makes it slower and jerkier. Thread the operations that are ALU-bound and data-parallel; leave the rest.
- **Optimizing the wrong cost centre because it is the one you can see.** A "slow filter" that is at 70% of memory bandwidth is not slow because of its arithmetic. Always check bytes-moved before rewriting a kernel.
- **Caching without invalidation cost accounting.** Group composite caches, dab caches and geometry caches all trade memory and invalidation complexity for time. Under a hard cache budget (ADR-006), a cache that evicts real tiles to hold derived data can be a net loss. Charge every cache to the same budget.
- **Micro-optimizing JS dialect.** Photopea's author reports real wins from `var` over `let`/`const` and from loop unrolling on `Uint32Array` ([R1 §1.1](../research/R1-photopea-gimp-krita.md)) — in a codebase where JS *is* the pixel engine. Ours is not; that work belongs in Rust, and pursuing it in TypeScript is effort spent on the layer we deliberately kept off the hot path.
- **Reducing draw calls that are not the bottleneck.** Below a few hundred draws per frame, submission overhead is not measurable. Check `pipeline_switches` first; unbatched draws sharing a pipeline are cheap.

---

## B.7 Known performance cliffs

Not gradual degradations — discontinuities, where a small change in input produces a large change in behaviour. Each is designed for, not merely known.

| Cliff | Trigger | Symptom | Detection | Mitigation |
|---|---|---|---|---|
| **WASM memory growth invalidates views** | Any allocation that grows linear memory | Garbage pixels, or `TypeError: detached ArrayBuffer`; intermittent and data-dependent | A memory-generation counter incremented on every `memory.grow`; debug assertion that no cached view outlives its generation | **Never cache a `TypedArray` view across a call.** Re-acquire from `memory.buffer` after every boundary crossing. Pre-reserve at startup — Figma **over-allocates upfront** because growing at runtime caused OOM kills on backgrounded mobile ([R1 §4](../research/R1-photopea-gimp-krita.md)) |
| **WASM memory is grow-only** | Sustained peak, then a return to a small document | RSS never falls; the next large document OOMs on a machine that "had room" | Track high-water mark vs current usage in the HUD | Bound the peak: the tile cache budget is the mechanism. Consider a fresh worker/instance for outlier documents |
| **wasm32 4 GiB address-space cap** | Total linear memory approaching 4 GiB | Allocation failure; on Safari, no Memory64 to escape to | Pre-flight estimate (B.2.3); resident-bytes ceiling | Tile payloads live under a hard LRU budget with scratch backing; **no code path may size an allocation from document dimensions** |
| **GPU context loss** | Driver reset, GPU process crash, TDR, laptop GPU switch | Black canvas; on Electron, possibly *permanently* black — [electron#11934](https://github.com/electron/electron/issues/11934) reports `webglcontextrestored` **does not fire after a GPU process respawn** ([R4 §3](../research/R4-electron-gpu-constraints.md)) | `webglcontextlost` (call `preventDefault()`), `'child-process-gone'`, `app.getGPUFeatureStatus()` | **Authoritative pixel data lives in CPU/WASM memory, never solely in GPU textures.** A manually triggerable "recreate everything" path, plus a user-visible Recover Renderer action |
| **16-WebGL-context eviction** | >16 active contexts in one renderer (4 on a worker) | The oldest context is force-lost with *"WARNING: Too many active WebGL contexts"*; a background document goes black | Count contexts; assert ≤2 per document renderer | **One GPU context per document renderer**; every thumbnail, navigator and histogram is a 2D canvas fed by `drawImage`/`transferToImageBitmap` ([R4 §3](../research/R4-electron-gpu-constraints.md)) |
| **WebKit memory-pressure JIT eviction (iPad)** | Content process at 65% of its limit | **The app gets slower before it dies** — "strict" deletes all compiled JavaScript, throwing away JIT tiers mid-session; kill at 100% ([R6 §3.7](../research/R6-cross-platform-strategy.md)) | Sudden, sustained drop in JS throughput with no change in workload; frame-time step change in the ring buffer | The 400 MiB budget exists for this. On detection, evict aggressively, drop to a coarser mip, and warn before the kill rather than after |
| **iOS canvas memory cap** | Total canvas allocation across the page > 224 MB | *"Total canvas memory use exceeds the maximum limit (224 MB)"* ([R6 §3.7](../research/R6-cross-platform-strategy.md)) | Track total canvas backing-store bytes explicitly | Cap the number and size of live canvases on iPad; thumbnails share one canvas; release offscreen canvases eagerly |
| **Structured-clone cost on large messages** | `postMessage` of a large buffer **without** a transfer list | Frame-long stall plus double peak memory — a full memcpy of e.g. 100 MB ([R4 §3](../research/R4-electron-gpu-constraints.md)) | Bytes-per-crossing counter; a lint rule requiring a transfer list on any `postMessage` carrying an `ArrayBuffer` | **Always transfer, never clone.** Prefer `SharedArrayBuffer` for shared tile stores; prefer `ImageBitmap` over `ImageData` |
| **Chromium canvas size limits** | Canvas backing store > 268,435,456 px area, or any dimension > 65,535 | Canvas becomes non-paintable; silently smaller drawing buffer if requested too large | Validate before sizing; **always read back `gl.drawingBufferWidth/Height` after setting `canvas.width/height`** rather than assuming | Never make a document-sized canvas. Composite the viewport only. Remember the backing store is `cssWidth × devicePixelRatio`, so a 2× display halves the maximum CSS-pixel canvas ([R4 §3, §9](../research/R4-electron-gpu-constraints.md)) |
| **`MAX_TEXTURE_SIZE` cliff** | A texture request exceeding the device limit — commonly 16384 on desktop, but "99% of devices support 4096 and only 50% support > 4096" | Photopea's failure mode: *"Too big texture, Disabling WebGL"* and a wholesale fall back to CPU ([R1 §1.3](../research/R1-photopea-gimp-krita.md)) | Query `gl.getParameter(gl.MAX_TEXTURE_SIZE)` at startup and clamp atlas sizing to it | Atlas pages are 512×512 — two orders below any plausible limit. This cliff is structurally unreachable, which is the point |
| **V8 heap / external ArrayBuffer prohibition** | Pixel data held as JS objects, or a native addon returning an owned buffer | 4 GB heap exhaustion; or a full memcpy per native call | Heap snapshots; the native API shape is enforced by review | Pixel data never touches the V8 heap. Native entry points take a caller-allocated destination buffer (ADR-012) |
| **Shader permutation compile stall** | First use of an uncompiled permutation mid-interaction | A single dropped frame the first time a blend mode is applied | `ShaderCompile` phase events with permutation keys | Precompile the common set at startup; disk-cache the rest keyed by adapter and driver (ADR-019) |
| **Windows Ink not enabled** | Wacom driver's "Windows Ink" checkbox off, or older hardware | **No pressure at all.** The #1 support ticket for every web-based drawing tool — see the long tail of Photopea issues ([R4 §9](../research/R4-electron-gpu-constraints.md)) | On first pen-down: `pointerType === 'pen'` but every sample reports `pressure === 0.5` | An actionable dialog naming the exact driver checkbox. Build this **before** the brush engine — R4's consolidated recommendation 11 |
| **devicePixelRatio change** | Window dragged between displays with different scale factors | The document goes soft, or the canvas is mis-sized | `display-metrics-changed` and window `move` events | Resize the backing store on that event ([R4 §9](../research/R4-electron-gpu-constraints.md)). Never use `webPreferences.zoomFactor` for document zoom — it interacts badly with `devicePixelRatio` math |
| **Background throttling** | A document view is backgrounded | Preview and thumbnail refresh stops | `backgroundThrottling` state per `webContents` | Deliberate policy per view. Note the documented subtlety: if **any** `webContents` in a window disables throttling, frames are drawn for the **whole** window ([R4 §9](../research/R4-electron-gpu-constraints.md)) |
| **Linux WebGPU absence** | AMD GPU, or X11, or NVIDIA on X11 | Silent fall back to WebGL2; compute-only features unavailable | `navigator.gpu?.requestAdapter()` at startup; backend shown in the HUD and in About | WebGL2 fragment fallback for every compute path (Spine C7); features that cannot fall back are marked and disabled with an explanation, never silently missing |

---

## B.8 Platform-specific notes

**Windows (primary).** The stylus story is the defining constraint: **Chromium consumes Windows Ink and does not implement WinTab**, and there is no browser-level workaround. Per Wacom's own documentation, Ink gives pressure, tilt/orientation and rotation but **not tangential pressure (airbrush wheel), not the upper barrel button, and not hardware-synced timestamps** — Ink reports packet *reception* time ([R4 §9](../research/R4-electron-gpu-constraints.md)). Missing hardware timestamps means time-based stroke smoothing must be reconstructed from `getCoalescedEvents()`'s per-sample timestamps plus our own filtering. Recovering the WinTab feature set requires a native addon (OQ-00-06). Beyond input: WebGPU is shipped by default on x64 via D3D12 but **flag-gated on Windows ARM64**; code signing is Azure Artifact Signing at ~$120/yr with no hardware token, and **EV certificates no longer bypass SmartScreen on first download** since a 2024 change; NSIS differential updates via `.blockmap` make Windows the platform where delta updates actually work ([R4 §7, §8](../research/R4-electron-gpu-constraints.md)).

**macOS.** WebGPU via Metal, shipped by default. Two colour facts dominate. First, `--ensure-forced-color-profile`'s own documentation states that **"Chrome's pixel output is always subject to the color conversion performed by the operating system"** on Mac — so we composite into a tagged space and ColorSync converts to the display regardless, and our transform must target the profile the OS believes the display has. Second, ICC bytes still require ColorSync via the native addon ([R4 §5](../research/R4-electron-gpu-constraints.md)). Platform mechanics: **macOS has no per-window menu bar**, so the Photoshop-style pattern is one template with the application menu updated on window `focus`; **built `Menu` instances do not support dynamic add/remove**, so for hundreds of items whose enablement changes per selection we mutate `MenuItem` properties rather than rebuilding. Distribution is Developer ID + notarization **outside** the Mac App Store — the MAS sandbox disables `crashReporter` and `autoUpdater`, a poor trade for a professional tool — and note that since Electron 42 the app **must be code-signed for notifications to work at all**. Assume macOS users download the full app on each update; delta support there is weak ([R4 §8](../research/R4-electron-gpu-constraints.md), **[UNVERIFIED]** for electron-updater 6.8.x).

**Linux.** The WebGPU laggard and the reason ADR-004 exists in its current form: Intel Gen12+ from Chrome 144, NVIDIA from Chrome 147 **but Wayland-only with driver 535.183.01+**, and **AMD, other vendors, and X11 entirely behind a flag**. WebGL2 is the realistic baseline here. **Wayland is the default since Electron 38**, which means `win.setPosition()` and `screen.getCursorScreenPoint()` do not work — this is why ADR-005 attempts no programmatic window placement and why `02-UI-UX-Specification.md` §3.7 keeps floating panels inside the app window. Fractional scaling remains the roughest edge and differs between GNOME and KDE, so both must be tested. Packaging is AppImage (with electron-updater support) plus deb/rpm and Flatpak; `chrome-sandbox` SUID is the classic pitfall. Pressure and tilt flow through the standard pointer stack, though reliability under Wayland with libinput/tablet-v2 across all vendors is **[UNVERIFIED]** ([R4 §4, §7, §9](../research/R4-electron-gpu-constraints.md)).

**iPadOS.** The three enabling findings (ADR-011) mean the platform is viable: **JIT** via the out-of-process WebContent service, **WebGPU by default in Safari 26 reaching WKWebView**, and **pressure/tilt/coalesced events** all exposed. The constraints are memory and latency. Budget the tile cache at **400 MiB, not user-raisable**; expect the pressure ladder to degrade JS speed before it kills the process; respect the separate **224 MB canvas memory cap**; and remember that `com.apple.developer.kernel.increased-memory-limit` and `extended-virtual-addressing` apply to *our* process, not to WebContent, so they do not raise the ceiling. Budget a **~13% JS/WASM tax** (JetStream 3). Brush latency will be measurably worse than Procreate's native path and this must be stated rather than discovered. Profile B is usable only with Proxy View engaged at high zoom; Profile C does not open without Proxy Mode. Do not plan around the DMA alternative-engine carve-out — two years on, no vendor has shipped one ([R6 §3](../research/R6-cross-platform-strategy.md)).

---

## B.9 Open questions

| ID | Question | Why it is open | Resolution path |
|---|---|---|---|
| **OQ-08-01** | **Resolved 2026-08-06.** Spine A1's *original* parenthetical gave "256 KB at RGBA16F" for a 128×128 tile, but 128 × 128 × 4 × 2 = **128 KiB**; 256 KiB is the RGBA32F figure. It was a transcription slip, not an intent to store F16 tiles at F32 width. | Nothing. **Revised A1 rule 5** now reads "RGBA8 = 64 KiB · RGBA16F = 128 KiB · RGBA32F = 256 KiB" and credits this document for catching it. | Closed. No budget in Part B depended on the wrong figure; §2's arithmetic already used 128 KiB. |
| **OQ-08-02** | **Resolved 2026-08-06.** The tile-size discrepancy is closed: `04-Document-Model.md` §5.1/§5.2/§5.8/§9.3 now say **128**, matching this document and ADR-013. This entry's original framing was itself wrong on the mechanism — it asked for a *compile-time constant*. **Spine A1 (revised) ruling 1 adopts doc 04's per-`TileStore` `tileSize` field**, persisted in `.psy`, permitted values 64/128/256/512; the compile-time constant is rejected. | Nothing about the mechanism remains open. The only open item is the **number**: 128 is provisional until measured. | `bench/tile-size-sweep` (Part B §5) at the Phase 1 exit criterion locks the default and flips ADR-013 from *provisional* to *Accepted*. No further change is required of doc 04. |
| **OQ-08-03** | Are GPU timestamp queries available on our target WebGPU and WebGL2 configurations, and at what resolution? | **[UNVERIFIED]** — not covered by R4 or R6. B.4.4 is specified defensively. **The probe that answers it exists as of 2026-08-06 (P0-25): `packages/gpu/src/probe.ts`, recorded in [`docs/adr/ADR-004-appendix.md`](./adr/ADR-004-appendix.md).** Two configurations are recorded and both are software rasterizers in a container, so they settle nothing about real hardware — but they already show the question is sharper than it looked: on *the same machine and the same browser*, `EXT_disjoint_timer_query_webgl2` is **absent** under default flags and **present** under `--use-angle=swiftshader`. Availability is a property of the ANGLE backend, not only of the GPU. The **resolution** half is unmeasured everywhere and is deliberately reported as `null` rather than guessed. | Run `pnpm probe:gpu` on each reference machine and on the Linux/AMD and Linux/X11 fallback configurations in Phase 1, and paste the report into the appendix. No CI gate may depend on the answer — which is why the probe is a script and the only gated assertions are that it never throws and degrades to a well-formed "no GPU". |
| **OQ-08-04** | Is the ~300 MiB desktop / ~150 MiB iPad shell baseline in B.2.1 right? | `[INFERRED]`. R4 gives disk sizes only; the anchors are Photopea's 80 MB and GMail's 280 MB. | Measure RSS of the packaged app with no document open, on all four platforms, in Phase 1. Adjust B.2's totals. |
| **OQ-08-05** | Are the coverage assumptions in B.2.2 (45% / 50% / 45%) representative of real documents? | Chosen for worked arithmetic, not measured. Total memory scales linearly with them. | Instrument coverage on the Phase 3 PSD corpus and re-derive the three profiles from the distribution. |
| **OQ-08-06** | At what pinned-set threshold should Proxy View engage — is 0.8 × budget right? | B.2.3's number is a judgement. Too low and the app feels needlessly soft; too high and it thrashes before engaging. | Tune against `bench/zoom-pan-sweep` and `bench/cache-thrash` on iPad hardware. |
| **OQ-08-07** | Are B.4.5's boundary-crossing budgets (32 / 8 / 4 per frame) achievable with the API as designed? | Set as design pressure, not derived from measurement. | `bench/boundary-crossing-census` in Phase 1. If unachievable, either the budget or the API shape changes — and the API shape is the more likely defect. |
| **OQ-08-08** | Is 32 ms pointer-to-photon (P1) actually achievable through a web canvas with `desynchronized: true` and coalesced events, on Windows with Ink? | Ink provides packet *reception* timestamps, not hardware timestamps, so our own latency measurement has unknown bias. | Measure with a high-speed camera against a known-latency reference. Until then, treat P1 as provisional. |
| **OQ-08-09** | Does OPFS on iPadOS sustain enough throughput for the eviction rates B.2.2 implies for Profile B at 400 MiB? | Unmeasured; mirrors OQ-04-11. | `bench/cache-thrash` run on real iPad hardware in Phase 2. If not, Proxy Mode's threshold drops. |
| **OQ-08-10** | Should the common shader permutation set be smaller, given it is charged to the 3.0 s cold-start budget? | ADR-019 enumerates ten blend modes plus flag combinations; the compile cost is unmeasured. | `bench/cold-start` phase breakdown. Trim the set until `ShaderCompile` ≤ 300 ms, preferring the disk cache. |
| **OQ-08-11** | Do we ship the performance HUD in release builds, or development only? | The counters are cheap enough to leave on, and field diagnosis is worth a great deal to a solo developer; but a visible HUD invites misinterpretation. | Ship the counters always; ship the HUD behind a preference, off by default, documented in support material. |
| **OQ-08-12** | Is a 10% p50 / 20% p95 CI regression band tight enough to catch real regressions without failing on noise? | Chosen from experience, not from measured runner variance. | Run the suite 30 times on the pinned runner with no code changes and set the bands from the observed distribution. |
| **OQ-08-13** | Is **linear filtering of RGBA32F render targets** available on the WebGL2 configurations we must support — and if not, what does hand-rolled bilinear cost? Opened by ADR-026. | Colour-*renderability* is settled: `EXT_color_buffer_float` covers RGBA32F and is Baseline widely available since Sept 2021, and ADR-004 already requires it. **Filtering is not.** `OES_texture_float_linear` is deliberately excluded from WebGL2 core and R4 §4 reports it *"generally present on desktop, frequently missing on mobile/integrated"* — the exact hardware class that lands on the WebGL2 path. RGBA16F is unaffected (`OES_texture_half_float_linear` is core), so this bites only 16- and 32-bit documents, which also sample the target for mip compositing (`05` §8.5), coarse group-cache reads (`05` §8.6) and Proxy View upsample (B.2.3 gate 4). `EXT_float_blend` is *not* needed — ADR-010 ping-pongs with blending disabled. | **The detection landed 2026-08-06 (P0-25).** `packages/gpu/src/probe.ts` reports `formats.rgba32f.{renderable,filterable,blendable}` per backend, with renderability **measured** (a 4×4 `RGBA32F` framebuffer is built and `checkFramebufferStatus` read) rather than inferred from an extension string, and filterability read from `OES_texture_float_linear`. The probe emits a loud note when RGBA32F is renderable-but-unfilterable, because that is exactly the configuration this OQ is about. Recorded in [`docs/adr/ADR-004-appendix.md`](./adr/ADR-004-appendix.md); both rows so far are SwiftShader, which *has* `OES_texture_float_linear` and therefore says nothing about the mobile/integrated class R4 §4 warns about. Feature-detect on the reference machines and on the Linux/AMD and Linux/X11 fallback configurations in Phase 1 (`pnpm probe:gpu`). Where absent, implement bilinear in the GLSL ES 3.00 path and measure it in `bench/composite-viewport` against the 16-bit variant. Does not block ADR-026; it decides whether the WebGL2 16-bit path needs a shader workaround. |
| **OQ-08-14** | **Where do a crossing's payload bytes go?** §B.4.5 says every binding function is wrapped in "a counter increment for its boundary class, **plus a byte count where a payload is passed**", but §B.4.1's `FrameRecord` has no field to hold one: `bytes_uploaded` / `bytes_downloaded` / `bytes_scratch_io` are cost centre 2's GPU and scratch traffic, and folding boundary payloads into them would corrupt the one number cost centre 2 is measured by. Opened by P0-17/P0-19 (2026-08-06). | Both rings currently keep boundary payload bytes as a **session** total (`FrameRing::crossing_bytes` / `FrameRecorder.crossingBytes`) rather than per frame, so nothing is lost but nothing is per-frame attributable either. The three candidate resolutions: add `crossing_bytes_{js_wasm,worker,ipc}` to the record (three `u32`s, ~12 B/frame, 7 KiB over the 600-frame ring); reuse `bytes_uploaded` and rename it (rejected — it would silently change what B.3 cost centre 2 measures); or keep the session total and let `bench/boundary-crossing-census` own the per-crossing byte figures, since that is the benchmark §B.5 gives the metric "bytes per crossing" to. | Decide when `bench/boundary-crossing-census` is written in Phase 1 — it is the consumer, and it will say whether a per-frame byte figure is needed or whether per-session plus the census is enough. Until then the counter exists and is exercised; only its *residence* is open. |
| **OQ-08-15** | **Does the always-on instrumentation belong in the wasm artifact at its measured cost?** P0-17…P0-20 moved the release artifact from **69.2 KiB to 88.9 KiB gzipped (+28.5%)** — the `FrameRecord` ring, the `tracing` subscriber, the 4 MiB log ring and eight new exports. Opened 2026-08-06. | §B.4.1 is explicit that the harness "is not a debug build feature, because the frames that matter happen on users' machines", and ADR-022 puts the `tracing` ring in the shipped core, so the weight is intended rather than accidental. It is **2.1% of `03` §13.2's 4 MB gzipped budget**, and the size *gate* was re-baselined deliberately with the reason recorded in `bench/wasm-size.json` and `CHANGELOG.md` (`10` §10.3: "Baseline updates require an explicit commit with the reason"). What is unmeasured is the **cold-start** share: `08` B.1 P12 charges decode+compile of the artifact to a 3.0 s budget. | Measure the instrumentation's share of `bench/cold-start`'s decode+compile phase in Phase 1. If it is material, the lever is `Deserialize` on the perf types (needed only by the host, not by the core) and the span-name map — **not** making the counters a debug-build feature, which §B.4.1 forecloses. |

---

## B.10 Conformance notes

Two places where this document knowingly diverges from another document in the repository, recorded here so neither is mistaken for an oversight:

1. **Tile size.** This document uses **128×128** throughout, per Spine amendment A1 and ADR-013. `04-Document-Model.md` §5 now agrees, and revised A1 adopted doc 04's **per-store `tileSize` field** as the mechanism, so the divergence is closed (OQ-08-02). The *number* remains provisional until `bench/tile-size-sweep` runs; the *mechanism* is settled.
2. **ag-psd capabilities.** This document treats PSB, 16-bit and 32-bit as **supported** by ag-psd, per Spine amendment A4 and R2's source verification, superseding R6 §4.3's claim to the contrary. Anywhere R2 and R6 disagree about ag-psd, R2 governs (ADR-008).

Everything else in this document is intended to conform to `_SPINE.md` as of 2026-08-06 including amendments A1–A7. If it does not, the Spine wins and this document is the bug.
