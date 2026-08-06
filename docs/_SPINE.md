# Psyclone — Architectural Spine (Normative Constraints)

> **Status:** NORMATIVE. Every other document in `docs/` must conform to this file.
> If a document contradicts the Spine, the Spine wins and the document is a bug.
> **Last updated:** 2026-08-06

This file exists so that fifteen documents written at different times tell **one** consistent story. It is deliberately terse. The reasoning lives in `08-Performance-and-Tech-Decisions.md`; the conclusions live here.

---

## 0. Product identity

| Field | Value |
|---|---|
| Name | **Psyclone** |
| One-liner | A professional, non-destructive raster image editor with high-fidelity PSD interop. |
| Primary platforms (v1) | **Windows** (primary), macOS, Linux — via Electron |
| Committed second platform | **iPadOS** — via WKWebView shell (Capacitor) or SwiftUI shell over the same core |
| Explicit non-goals (v1) | Video/timeline, 3D, cloud collaboration, mobile phone form factor, plugin marketplace |
| Legal posture | Functional equivalence only. No Adobe assets, code, trademarks, or icon copies. "Psyclone" never described as "Photoshop" in shipped strings. |

---

## 1. THE decision: portable core, thin shells

```mermaid
graph TB
    subgraph Shells["Platform Shells (thin, per-platform)"]
        E["Electron shell<br/>main + preload<br/>Win / macOS / Linux"]
        I["iPadOS shell<br/>WKWebView (Capacitor)<br/>or SwiftUI"]
        W["Web shell<br/>(optional, later)"]
    end
    subgraph UI["UI Layer — TypeScript + React"]
        R["Panels, menus, dialogs,<br/>options bar, tool UI"]
        VP["Viewport host<br/>(canvas + input)"]
    end
    subgraph Core["psyclone-core — Rust (the portable core)"]
        DM["Document model<br/>layers, masks, groups"]
        TS["Tile store + LRU cache<br/>+ OPFS/disk scratch"]
        CP["Compositor<br/>blend modes, clipping, groups"]
        FX["Filters / adjustments"]
        HX["History (command log)"]
        IO["Codecs + PSD I/O"]
    end
    subgraph GPU["GPU Backend Abstraction"]
        WGPU["WebGPU (primary)"]
        WGL["WebGL2 (fallback)"]
    end

    E --> R
    I --> R
    W --> R
    R <-->|"coarse, batched API"| Core
    VP <-->|"coarse, batched API"| Core
    Core --> GPU

    style Core fill:#1f2937,color:#fff
    style GPU fill:#374151,color:#fff
```

**Rule 1 — The core is Rust.** The document model, tile store, compositor, filters, history, and PSD I/O live in a Rust workspace (`psyclone-core`). It compiles to:

| Target | Build | Used by |
|---|---|---|
| `wasm32-unknown-unknown` | `wasm-bindgen` / `wasm-pack` | Electron renderer, iPad WKWebView, web |
| Native `.node` | `napi-rs` | Electron desktop hot paths (codecs, PSD I/O, large-file scratch) |
| `aarch64-apple-ios` XCFramework | `cargo` + `lipo` + `uniffi-rs` | Future native iPad shell (escape hatch) |

**Rule 2 — The UI is TypeScript + React.** It owns panels, menus, dialogs, the options bar, and input capture. It owns **zero** pixels. React must never appear in a per-frame render path.

**Rule 3 — The boundary is coarse and serializable.** The UI/core API accepts *batched op-graphs over tile sets*, never per-pixel or per-object chatter. Every crossing is a cost. Design as if the boundary were a network hop, because on the iPad shell it nearly is.

**Rule 4 — TypeScript is allowed to own exactly three things** beyond the UI: (a) `ag-psd`-based PSD parsing during Phase 1–3, until/unless profiling forces a Rust port; (b) the GPU backend abstraction and shader dispatch, since it lives against browser APIs; (c) the input/gesture state machines. Everything else that touches pixels is Rust.

**Rule 5 — Rejected: Flutter.** See ADR-002. Recorded as rejected, with reasons, permanently. Do not relitigate without the flip conditions in ADR-002 §"What would have to be true".

---

## 2. Non-negotiable design constraints (the iPad tax, paid up front)

These are load-bearing. Every doc that describes storage, rendering, or memory must honour them.

| # | Constraint | Why | Source |
|---|---|---|---|
| C1 | **Tiled layer storage from commit one.** No *persistent layer* is ever one contiguous buffer. Default storage tile **128×128** (see A1). Transient scratch buffers are exempt (see A3). | WebKit kills the content process; you cannot allocate a 30000×30000 RGBA buffer on iPad. Retrofitting tiling is a rewrite. | Adobe Photoshop Web architecture |
| C2 | **Mipmap pyramid per layer**, generated lazily, used for zoomed-out compositing and thumbnails. | Compositing at 1:1 when displaying at 12% is the #1 naive perf bug. | Photoshop Web; Krita |
| C3 | **Hard-budgeted LRU tile cache** with an explicit byte ceiling, configurable, defaulting to ~1 GB desktop / ~400 MB iPad. Eviction to scratch. | Safari's memory-pressure ladder deletes compiled JS at 65%. Photopea publicly hit a ~1 GB iPad wall affecting 150k users. | Photopea; WebKit internals |
| C4 | **Scratch backing store**: OPFS in browser/iPad contexts, real filesystem via Node in Electron. Same trait, two impls. | wasm32 has a 4 GB address space ceiling. Safari has no Memory64. | V8 4GB wasm; Photoshop Web |
| C5 | **Copy-on-write tiles with refcounting.** Undo, layer duplication, and snapshots share tiles until written. | Makes history cheap and duplication O(1). Krita's central trick. | Krita `KisTiledDataManager` |
| C6 | **No `SharedArrayBuffer` assumption without COOP/COEP.** Electron and Capacitor let you set headers; the plain web build may not. Feature-detect, degrade to message-passing. | Safari requires cross-origin isolation for threads. | WASM threads status |
| C7 | **All compute paths must have a WebGL2 fragment-shader fallback**, or be explicitly marked desktop-only. | WebGL2 has no compute shaders. Linux Chromium WebGPU is still partial. | wgpu docs; Chromium status |
| C8 | **Blending happens in the document's working space, gamma-encoded, by default** for 8- and 16-bit documents. 32-bit float documents blend **linearly**. Never let the browser silently linearize. | Photoshop blends in gamma space at 8/16-bit and linearly at 32-bit; matching it is a correctness requirement for PSD fidelity. See A2. | Adobe; W3C Compositing L1 |

---

## 2a. Spine amendments (conflict resolutions)

Research passes surfaced six places (A1–A6) where a source contradicted an earlier draft of this Spine, or where two sources contradicted each other. These are the architect's rulings. They are binding, and each carries its reasoning so it can be revisited on evidence rather than on taste.

**A7 is a different kind of entry.** It resolves no contradiction; it is an adoption ruling on a body of research (`R7`) that proposed a set of cheap architectural options. It is binding in the same way.

### A1 (revised) — `tileSize` is **per-store**, defaults to **128×128**, and GPU work batches over 512×512 atlas pages

*Revised 2026-08-06 after `04-Document-Model.md` §5.1 argued the case for 256 in more depth than the original amendment did. The revision adopts doc 04's better mechanism and overrides its default.*

Three positions were on the table:

| Source | Position | Core argument |
|---|---|---|
| `R1` | 64×64 (Krita) | 16 KB fits L1/L2; makes COW cheap. Explicitly rejects GEGL's 128. |
| `_SPINE.md` A1 (original) | 128×128 global constant | COW cost, iPad memory ceiling; decouple GPU via atlas pages. |
| `04-Document-Model.md` §5.1 | 256×256, **per-store**, 128 for F32 | "The compositor is GPU-first — 256 is a comfortable GPU tile"; per-store field persisted in the file. |

**Doc 04 contributed the better mechanism and the weaker default.** Its insight that `tileSize` must be a per-store field persisted in the file — not a compile-time constant — is correct and is adopted: it makes the value a migration-safe tuning knob rather than an irreversible commitment, and it lets an F32 store differ from an 8-bit one.

But doc 04's *primary* argument for 256 was GPU draw granularity. **The original A1 already removes that argument**: if GPU work is batched over 512×512 atlas pages assembled from N×N storage tiles, then storage granularity no longer drives draw-call count, texture-atlas packing, or state changes. The GPU never sees a storage tile. With the GPU argument neutralised, the remaining forces — COW clone cost on small brush dabs, cache residency for CPU SIMD, eviction granularity, and the iPad memory ceiling (C3) — all point the same direction, and none of them favour 256.

**Ruling, combining both:**

1. `tileSize` is a **per-`TileStore` field**, persisted in `.psy` and carried through migration. (doc 04's design — adopted.)
2. The default is **128×128 for all bit depths**, including F32. (Overrides doc 04's 256/128 split; doc 04 already wanted 128 at F32.)
3. Permitted values are 64, 128, 256, 512. Nothing else.
4. **GPU work batches over 512×512 atlas pages** composed of storage tiles, so storage granularity and GPU granularity are independent. (Original A1 — retained, and it is what makes rule 2 safe.)
5. Byte-per-tile arithmetic at 128×128 = 16,384 px: **RGBA8 = 64 KiB · RGBA16F = 128 KiB · RGBA32F = 256 KiB.** *(The original amendment mislabelled the RGBA16F figure as 256 KB; that is the RGBA32F value. Caught by `08-Performance-and-Tech-Decisions.md`. No budget depended on it.)*

**Still provisional until measured.** `09-Implementation-Roadmap.md` carries a Phase 1 exit criterion: benchmark 64/128/256 on a representative document across CPU and GPU paths and lock the default with data. Because `tileSize` is per-store and persisted, changing it later is a default change plus a migration note — not a rewrite. Recorded as ADR-013.

### A6 — Compositing render-target precision is **depth-dependent**, not always RGBA16F

`05-Compositing-and-Rendering.md` §13.3 measured what §3 of this Spine asserted, and found it wrong. One f16 ULP near white spans **~32–64 sixteen-bit levels**, so a 16-bit-per-channel document composited through an RGBA16F render target silently truncates to roughly 11 effective bits **at every group boundary** — error that compounds through a deep layer tree. `R4` §4's claim that "~11 bits of mantissa is plenty for 16-bit-per-channel authoring" is contradicted by direct measurement.

**Ruling:** compositing render-target format is chosen by document bit depth.

| Document depth | Render target | Rationale |
|---|---|---|
| 8-bit | **RGBA16F** | f16 ULP near white ≈ 4× finer than an 8-bit step. Adequate headroom, half the bandwidth of F32. |
| 16-bit | **RGBA32F** | RGBA16F cannot represent 16-bit precision near white. Non-negotiable for a 40-layer stack. |
| 32-bit float | **RGBA32F** | Required by definition. |

This supersedes the flat "RGBA16F on GPU" line in §3. Ratifies OQ-05-14. Recorded as ADR-026.

### A2 — Gamma-space blending stands, with the 32-bit carve-out

`R1` recommends a linear-float document model and converting only at I/O. That is the right answer for a greenfield format. It is the wrong answer for us, because **PSD fidelity is the product's market wedge** (`00-Vision-and-Scope.md` §4) and Photoshop blends 8/16-bit documents in gamma-encoded space. A linear-blending Psyclone would produce visibly different composites from Photoshop on every Multiply and Screen layer, which defeats the entire purpose.

**Ruling:** C8 stands, amended so 32-bit float documents blend linearly — which is what Photoshop itself does, so this is fidelity, not a compromise. Additionally expose Photoshop's per-document **"Blend RGB Colors Using Gamma 1.00"** toggle. R1's performance argument is acknowledged and unaddressed; it is not strong enough to override correctness. Recorded as ADR-009 (amended).

### A3 — Transient buffers may be flat; only persistent layers must be tiled

`R1` recommends Krita's `KisFixedPaintDevice` — a deliberately flat, non-tiled buffer used for brush dabs, because SIMD dab compositing over a tiled structure is painful. This does not actually contradict C1; C1 was underspecified.

**Ruling:** C1 governs **persistent layer storage**. A `FixedBuffer` type — flat, contiguous, bounded, short-lived — is explicitly sanctioned for brush dabs, filter working buffers, and selection scratch. It must be bounded (dab-sized, not canvas-sized) and must never be retained across frames. `04-Document-Model.md` §5 and `06-Tools-Specification.md` spec it.

### A4 — `ag-psd` is more capable than its own README claims; `R2` supersedes `R6`

`R6` §4.3 states ag-psd has no 16/32-bit support and cannot read PSB. `R2` §5.3 verified against the library source that **all three claims are false** (PSB via the reader's `large` flag; 16-bit since v20.0.0; 32-bit since v20.1.0) and that ag-psd's README is stale on four separate points.

**Ruling:** `R2` is source-verified and later; it wins. Anywhere the two disagree about ag-psd, `R2` governs. This materially improves the build-vs-buy math behind ADR-008 and should be reflected in `07-File-Formats.md` §6. `R6`'s Flutter and iOS analysis is unaffected.

### A5 — CMYK read requires patching ag-psd, and moves to Phase 4

`R2` §5.3 found that ag-psd **throws** on CMYK: the decode branch exists but is unreachable behind a header check. So §3's "CMYK is read-only until v3" is not free — it needs a patch or a fork.

**Ruling:** CMYK **read** moves to Phase 4 and is explicitly scoped as "patch or fork ag-psd." CMYK **write** and CMYK **editing** remain out of scope through v2. Documents opened from CMYK PSDs are converted to RGB on import with a clear, non-dismissable provenance note, until the patch lands. Recorded as ADR-014.

### A7 — Collaboration-readiness: buy the option, not the product

`R7` assessed Figma/Penpot-class collaborative design tooling against this architecture. Its verdict: a collaborative vector design tool is **a second product wearing the same binary** — roughly **15–25% of it is reusable** from a completed raster editor, and that fraction is the *bottom* half: rasterizer, text shaping, transforms, undo plumbing, plugin host, UI shell (`R7` §3.4). Roughly half of what users pay Figma for is not on the canvas at all.

**Ruling — take the options, don't take the product.**

1. **Collaborative vector design is Phase 7, gated, and outside the current plan.** `14-Collaborative-Design-Platform.md` holds its scope and its estimate; `09` §6 gate **G5** is the only door into it. No work in Phases 0–6 may be justified by it, scheduled for it, promised, marketed or roadmapped.
2. **`R7` §4.1's Tier 1 (items 1–6) and Tier 2 (items 7–10) are adopted now**, in Phases 0–4. `R7` §4.5 point 6 prices the whole set at **~2–5% additional effort in Phases 0–4**, and **every item independently improves the raster editor**. They are adopted on those merits, not as a bet on Phase 7. Do all of them even if Phase 7 never happens.

**The ten adopted items.** Reasoning lives in `08` (ADR-029…ADR-033); the deferred product lives in `14`.

| # | Item | Why it pays in the raster editor today | Owner |
|---|---|---|---|
| 1 | **Stable ULID/UUIDv7 node identity**, client-side, immutable, persisted. Arena indices are a runtime accelerator only | Stable references for plugins, layer effects targeting other layers, links and cross-document copy/paste; history survives save-and-reload | **ADR-029**, `04` §2–§3 |
| 2 | **Fractional indexing for sibling order** — base-95 ASCII, `(parent_id, frac_index)` as one atomic property | Reordering one layer among 5,000 is an O(1) property write, not an O(n) array rewrite. Smaller undo entries, smaller autosave diffs, simpler layer-panel virtualization. Pays for itself in Phase 2 | **ADR-030**, `04` §3.1 |
| 3 | **Hard `DocTree` / `PixelStore` separation**, pixel content referenced by content hash | Free dedup, O(1) layer duplication, cheap version history, tiny sync/autosave deltas. `R7` calls deferring this the biggest single retrofit on the list | **ADR-031**, `04` §5, §9 |
| 4 | **Ephemeral state never enters the document or the undo log** — selection UI state, viewport, active tool, hover, panel state | Clean undo (no "undo my selection change"); prerequisite for multi-view and multi-window | `03` §7 |
| 5 | **Schema version + forward-compatible serialization**, unknown keys round-trip rather than being dropped | An old build opening a new file must not silently destroy data. Without it no format change is ever safe to ship | `04` §9.5 |
| 6 | **Namespaced per-object metadata bag** `meta: Map<Namespace, Json>`; `psyclone.*` reserved | Plugins annotate without a schema change; features can be prototyped without format churn | `04` §1.2, task P2-41 |
| 7 | **Two op layers.** Rich commands lower to a minimal patch vocabulary: `apply(doc, cmd) -> Vec<Patch>` | The patch stream drives incremental UI updates, render invalidation, autosave and the plugin change API. You stop diffing whole documents. `R7`'s highest-leverage item | **ADR-032**, `03` §6.4 |
| 8 | **Pure, deterministic command application** — no ambient UI state, no wall clock, no unseeded RNG, no accumulated float drift | Reproducible bug reports, replayable crash journals, testable macros, exact redo | **ADR-032**, `03` §6.3 |
| 9 | **Op-based, authored undo entries** — `(origin, [inverse patches], [touched ids], [blob hashes])`, not document snapshots | Memory proportional to the change, not to the document. **Refines ADR-007; does not overturn it** — the COW tile snapshots stay, referenced by content hash | `03` §9.2 |
| 10 | **Headless core as a first-class build target** — the Rust engine compiles and runs with no UI, no windowing, no GPU, with a CI job from Phase 0 | CLI batch, server-side thumbnails, fuzzing, property testing, and a fast test suite that never boots a browser | **ADR-033**, `03` §3.3 |

**Rejected now, explicitly.**

- **No CRDT library.** Not `yrs` (pre-1.0, 20 breaking releases of 66), not Automerge (API changed substantially at 3.0), not Loro. The bundle cost alone is 320 kB / 180 kB of WASM for **zero single-player benefit**. Build the *shape* they would need; do not take the dependency.
- **Commands are not made commutative, and not OT-transformable.** Figma's own conclusion is that OT produces "a combinatorial explosion of possible states which is very difficult to reason about," and every new op type costs a transform function against every other. Commutativity, if it is ever needed, is bought by shrinking the *patch* vocabulary (item 7), never by constraining the command vocabulary.
- **No Phase 7 capability built early.** Layout engine, vector networks, component/instance reconciliation, prototyping runtime, the sync server, the multi-tenant backend, infinite-canvas spatial indexing. `R7` §4.3 is explicit that nothing done in Phases 0–4 makes any of these meaningfully cheaper, so effort spent on them now is pure waste.

---

## 3. Rendering stack

| Layer | Choice |
|---|---|
| Primary GPU API | **WebGPU** — Chromium desktop, Safari 26+/WKWebView on iPadOS |
| Fallback GPU API | **WebGL2** — Linux Chromium, older GPUs, driver blocklists |
| Abstraction | Thin in-house `GpuBackend` interface (~20 methods). **Not** `wgpu` initially — revisit only if a native Metal/Vulkan shell is built. |
| Shader authoring | WGSL as source of truth; GLSL ES 3.00 generated or hand-maintained for the WebGL2 subset. |
| Pixel format (working) | Depth-dependent render target — RGBA16F for 8-bit docs, **RGBA32F for 16- and 32-bit docs** (see **A6**). **Premultiplied** alpha in GPU textures, **straight** alpha in the CPU/PSD model. Conversion is explicit and documented. |
| Bit depths (model) | 8-bit U8 (v1), 16-bit U16 (v2), 32-bit F32 (v3) |
| Color spaces (v1) | sRGB, Display P3. Then: Adobe RGB, ProPhoto, Gray, Lab. **CMYK read lands in Phase 4 behind an ag-psd patch/fork — see A5**; CMYK write and editing stay out of scope through v2. |

---

## 4. Process & thread model

```mermaid
graph LR
    M["Electron main<br/>(Node)"] -->|IPC| Rz["Renderer<br/>React UI + core-wasm"]
    Rz -->|postMessage| W1["Worker: compositor"]
    Rz -->|postMessage| W2["Worker pool: filters"]
    Rz -->|postMessage| W3["Worker: I/O + codecs"]
    M -->|napi| N["Native addon<br/>(desktop only)"]
    style M fill:#1f2937,color:#fff
```

- **One document = one renderer process.** Multi-document uses `WebContentsView` tabs in one window on Windows/Linux, and honours macOS window conventions. Decided in ADR-005.
- Workers are the default execution context for anything >4 ms.
- The GPU context lives in exactly one place. `OffscreenCanvas` transfer where supported.

---

## 5. Version targets (verified 2026-08-05)

| Component | Target | Note |
|---|---|---|
| Electron | **44.x** (stable 2026-08-25, Chromium M152, Node 24.18.1) | Do not start on 43; 41 goes EOL the day 44 ships. Budget a major upgrade every ~8 weeks; only the latest 3 majors are supported. |
| Node | 24.x | |
| TypeScript | 5.x, `strict: true`, `noUncheckedIndexedAccess` | |
| React | 19.x | |
| Rust | stable, MSRV pinned per release | |
| PSD library | `ag-psd` (latest) | With a documented list of its gaps — see `07-File-Formats.md` |

---

## 6. Naming & code conventions (so generated code is consistent)

| Thing | Convention | Example |
|---|---|---|
| Rust crates | `psyclone-*` | `psyclone-core`, `psyclone-psd`, `psyclone-wasm` |
| TS packages | `@psyclone/*` | `@psyclone/ui`, `@psyclone/core-bindings` |
| Core IDs | Branded newtypes over a **ULID or UUIDv7**, generated client-side, **immutable for the node's life**, persisted verbatim. Never bare strings/numbers, never a counter, never derived from position (A7, ADR-029) | `LayerId`, `DocumentId`, `TileKey` |
| Arena indices | A **runtime accelerator only**: `HashMap<Ulid, Index>`. An arena index or generation counter must **never** appear in the serialized format, the plugin API, the undo log, the change feed, or any other external reference (A7, ADR-029) | `LayerHandle { index, generation }` |
| Sibling order | A **fractional index** — a base-95 printable-ASCII string, arbitrary precision. `(parent_id, frac_index)` is stored as **one atomic property**, never as two independent fields (A7, ADR-030) | `position: { parent, frac }` |
| Coordinates | `DocPoint` (document space), `ViewPoint` (CSS px), `DevicePoint` (device px) — never bare `{x,y}` | |
| Blend mode enum | PSD 4-char keys as the canonical wire value | `'mul '`, `'idiv'`, `'lbrn'` |
| Commands | Verb-noun, past-tense for events | `SetLayerOpacity` / `LayerOpacityChanged` |
| Units | All rects are `{x, y, width, height}`, integer, document space, top-left origin | |

---

## 7. The honesty clause

Any roadmap, estimate, or acceptance criterion in these docs must respect this calibration:

> **Photopea** — best-in-class solo raster editor, written by one person in the fastest-to-write stack available, with no build system and no framework — took **roughly five years of full-time work** to become excellent.

Psyclone with a Rust core and a solo developer + AI assistance is **not** faster than that to reach parity. AI assistance is strong on TypeScript panels, Rust boilerplate, and shader translation; it is weak on tiled-compositor races, WebKit process death, undocumented PSD blocks, and provably-correct color management — which is where the time actually goes. Estimates in `09-Implementation-Roadmap.md` must be phrased as *"a usable X by month N"*, never as *"Photoshop parity by month N"*.

---

## 8. Document register

| Doc | Owns | Must not duplicate |
|---|---|---|
| `00-Vision-and-Scope.md` | Product thesis, users, non-goals, success criteria | Feature lists |
| `01-Feature-Inventory-and-Prioritization.md` | Every feature, difficulty 1–5, MoSCoW, phase | Implementation detail |
| `02-UI-UX-Specification.md` | Layout, panels, shortcuts, interaction states | Data structures |
| `03-Architecture-Overview.md` | Components, data flow, process model | Algorithms |
| `04-Document-Model.md` | TypeScript + Rust data structures | Rendering |
| `05-Compositing-and-Rendering.md` | Blend math, render graph, GPU pipeline | Tool behavior |
| `06-Tools-Specification.md` | Per-tool behavior and state machines | Blend math |
| `07-File-Formats.md` | PSD/PNG/JPEG/TIFF/WebP + `.psy` native | Document model internals |
| `08-Performance-and-Tech-Decisions.md` | ADRs, budgets, profiling plan | Roadmap |
| `09-Implementation-Roadmap.md` | Phases, acceptance criteria, dependency order | ADR reasoning |
| `10-Testing-Strategy.md` | Test pyramid, golden images, PSD corpus | Feature lists |
| `12-Design-System.md` | Colour, typography, spacing/sizing/radius/elevation, iconography, component states, motion, brand-mark usage, the token pipeline | Layout, panel/dock structure, shortcuts, interaction state machines (`02`) |
| `13-Coding-Model-Handoff.md` | The procedure for pointing a coding model at this repository for the first time — what exists, what to hand it, the literal prompts, session order, the disclosure list of what is unproven | The agent contract (`CLAUDE.md`), the session loop and prompt templates (`11`), task IDs and acceptance criteria (`09` §4) |
| `14-Collaborative-Design-Platform.md` | The Phase 7 ruling on Figma/Penpot-class collaborative design — scope, estimate, what is adopted now, what is not built, gate **G5**. **Not normative**; A7 governs | The document tree and `.psy` (`04`), the core boundary and history (`03`), phases and gates (`09`), in/later/out scope (`00`) |

---

## 9. ADR index (authoritative decisions)

| ADR | Decision | Status |
|---|---|---|
| ADR-001 | Portable Rust core + thin platform shells | **Accepted** |
| ADR-002 | Reject Flutter | **Accepted** |
| ADR-003 | Electron + React + TypeScript for the desktop shell and UI | **Accepted** |
| ADR-004 | WebGPU primary, WebGL2 fallback, in-house abstraction | **Accepted** |
| ADR-005 | Tabbed multi-document in one window (+ tear-off), not N windows | **Accepted** |
| ADR-006 | Tiled COW storage with LRU cache and OPFS/FS scratch | **Accepted** |
| ADR-007 | Command-log history with COW tile snapshots, not full-image snapshots | **Accepted** |
| ADR-008 | `ag-psd` (TypeScript) for PSD I/O in Phases 1–3 | **Accepted, revisit Phase 4** |
| ADR-009 | Blend in gamma-encoded document space by default | **Accepted** |
| ADR-010 | Straight alpha in the model, premultiplied on the GPU | **Accepted** |
| ADR-011 | iPadOS via WKWebView/Capacitor shell first, native SwiftUI shell as escape hatch | **Accepted** |
| ADR-012 | Node/`napi-rs` native addon for desktop-only hot paths | **Accepted** |
| ADR-013 | Storage tile 128×128, GPU batched over 512×512 atlas pages; constant locked by Phase 1 benchmark | **Accepted, provisional** |
| ADR-014 | CMYK read deferred to Phase 4 and scoped as an ag-psd patch/fork | **Accepted** |
| ADR-015 | `FixedBuffer` (flat, transient) sanctioned alongside tiled persistent storage | **Accepted** |
| ADR-016 … ADR-025 | Tooling and convention decisions — see `08-Performance-and-Tech-Decisions.md` Part A | **Accepted** |
| ADR-026 | Depth-dependent compositing render-target precision (A6) | **Accepted** |
| ADR-027 | Panic containment across the WASM boundary is **partial**; the `03` §6.6 Poison path carries the remainder (amends ADR-021 rule 1) | **Accepted** |
| ADR-028 | Release profile uses `panic = "unwind"`, not `"abort"` | **Accepted** |
| ADR-029 | Stable ULID node identity; arena indices are runtime-only (A7 item 1) — resolves OQ-04-13 | **Accepted** |
| ADR-030 | Fractional indexing for sibling order, `(parent, frac)` atomic (A7 item 2) | **Accepted** |
| ADR-031 | Hard `DocTree` / `PixelStore` separation, pixel content by content hash (A7 item 3) | **Accepted** |
| ADR-032 | Two op layers: rich commands lower to a minimal patch vocabulary (A7 items 7–8) | **Accepted** |
| ADR-033 | Headless core as a first-class build target (A7 item 10) | **Accepted** |
| ADR-034 | Committed selection mask is document data; the in-progress selection is ephemeral (A7 item 4, split) — resolves OQ-03-15 and OQ-04-09 | **Accepted** |

---

## 10. Document register — extended

Beyond the fifteen numbered docs, the repository carries:

| File | Purpose |
|---|---|
| `docs/_SPINE.md` | This file. Normative constraints. |
| `CLAUDE.md` (repo root) | Onboarding contract for a coding agent: what to read, in what order, what it may and may not decide. |
| `docs/11-Coding-Agent-Playbook.md` | Per-phase, per-module work orders an agent can execute directly, with acceptance criteria and prompt templates. |
| `research/R1..R7-*.md` | Raw research corpus with citations. Docs cite into these; these cite primary sources. |
| `research/R7-collaborative-design-tools.md` | Collaborative design tooling (Figma/Penpot class) assessed against this architecture — the evidence behind **A7**. |
