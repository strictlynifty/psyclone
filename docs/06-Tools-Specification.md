# 06 — Tools Specification

> **Status:** Normative for tool behaviour. Subordinate to [`_SPINE.md`](_SPINE.md).
> **Owns:** the `Tool` abstraction, the input pipeline, the brush engine, the selection system, and per-tool behaviour and state machines.
> **Does not own:** blend math ([`05-Compositing-and-Rendering.md`](05-Compositing-and-Rendering.md)), data structures ([`04-Document-Model.md`](04-Document-Model.md)), layout and widgets ([`02-UI-UX-Specification.md`](02-UI-UX-Specification.md)), priorities ([`01-Feature-Inventory-and-Prioritization.md`](01-Feature-Inventory-and-Prioritization.md)).
> **Last updated:** 2026-08-06

Two subsystems in this document are not tools and must not be built as tools: the **brush engine** (§2) and the **selection system** (§3). Ten tools consume the brush engine and twelve produce selections. Both are specified before any individual tool because every per-tool section in §4 is written assuming they exist.

---

## 0. Conformance and reading order

| Rule | Consequence for this document |
|---|---|
| Spine Rule 2 — the UI owns zero pixels | Every tool's *rendering* happens in `psyclone-core`. The TypeScript tool object owns a state machine and emits intents; it never touches a tile. |
| Spine Rule 3 — the boundary is coarse | A tool never sends one message per pointer sample. It sends a stroke-segment batch, a committed op-graph, or a parameter change. §1.4 stage 6 is the batching point. |
| Spine Rule 4(c) — TypeScript owns the input/gesture state machines | §1.2–§1.6 are TypeScript. §2 and §3 are Rust. |
| Spine A3 / ADR-015 — `FixedBuffer` is sanctioned | §1.9 defines it. It is what §2.5, §2.7, §4.4 and §4.9 allocate. This closes [OQ-01-01](01-Feature-Inventory-and-Prioritization.md#-open-questions) in the affirmative. |
| Spine C7 — every compute path needs a WebGL2 fallback | §2.12 concludes CPU dab compositing, which makes this trivially satisfied for painting. §3.7 and §3.12 are the paths that need the explicit fallback statement. |

Read [`04-Document-Model.md`](04-Document-Model.md) §2 (coordinates), §5 (tiles), §7 (masks) first. This document references `DocPoint`, `ViewPoint`, `DevicePoint`, `DocRect`, `TileStore`, `PathData`, `LayerId` and never redefines them.

---

## 1. The tool framework

### 1.1 What a tool is, and what it is not

A **tool** owns (a) an input state machine, (b) a declared options schema, (c) a cursor policy, and (d) a bounded mutation capability. It is *not* a rendering strategy and *not* a document mutation — those are `Command`s.

The framework exists because thirteen behaviours recur across twenty-one toolbar slots: modifier semantics, drag thresholds, snap consultation, preview-vs-commit, undo coalescing, cursor selection, options persistence, `Esc` cancellation, edge auto-scroll, capture and capture loss, tool-switch commit, spacebar interception, and Caps Lock. Implementing those per tool is how editors end up with twenty-one subtly different drag behaviours.

### 1.2 The `Tool` interface

```ts
// @psyclone/ui — tools/Tool.ts

/** What a tool may touch. Checked by the host before any Command is accepted (§1.10). */
export interface ToolCapabilities {
  readonly mutatesPixels: boolean;        // may emit Commands that write layer pixels
  readonly mutatesSelection: boolean;     // may replace or combine into Document.selection
  readonly mutatesPaths: boolean;         // work path, vector masks, shape layers
  readonly mutatesLayerTree: boolean;     // geometry/order/visibility, no pixels
  readonly mutatesView: boolean;          // view matrix; NEVER a history entry
  readonly drawsOverlay: true;            // 02 §7.3 — always true
  readonly requiresRasterTarget: boolean; // needs an unlocked raster layer to do anything
  readonly wantsCoalesced: boolean;       // §1.4 S1 — false for everything but the brush family
}

export interface ToolContext {
  readonly doc: DocumentHandle;      // coarse, batched (Spine Rule 3)
  readonly view: ViewMatrixHandle;   // zoom / pan / rotation
  readonly overlay: OverlayPainter;  // 2D overlay canvas, cleared each frame
  readonly history: HistorySession;  // §1.7
  readonly options: OptionsReader;   // live values for this tool's schema
  readonly snap: SnapEngine;         // 02 §6.4 — tool supplies candidates
  readonly cursor: CursorController; // 02 §8
  readonly status: StatusReporter;   // status hint line + non-modal warnings
}

export interface Tool {
  readonly id: ToolId;
  readonly capabilities: ToolCapabilities;
  readonly schema: OptionsBarSchema;   // 02 §5.2 — declarative, drives the options bar
  readonly cursorPolicy: CursorPolicy; // §1.10

  activate(ctx: ToolContext): void;                 // must be cheap; allocate lazily
  deactivate(reason: 'toolChange' | 'docClose' | 'modeEnter' | 'shutdown'): void;

  onPointerDown(e: ToolPointerEvent): void;
  onPointerMove(e: ToolPointerEvent): void;   // carries the coalesced batch
  onPointerUp(e: ToolPointerEvent): void;
  onPointerCancel(): void;                    // capture loss, OS gesture steal, pen leave
  onModifierChange(m: Modifiers): void;       // fires without pointer motion
  onKeyDown(e: ToolKeyEvent): boolean;        // true = consumed
  onWheel(e: ToolWheelEvent): boolean;
  onDoubleClick(e: ToolPointerEvent): void;

  /** Once per animation frame. The ONLY place a tool may draw its overlay. < 2 ms. */
  onFrame(dtMs: number): void;

  onOptionChanged(id: OptionId, value: unknown): void;
  onDocumentChanged(kind: 'selection' | 'activeLayer' | 'canvas' | 'history'): void;
}
```

**Lifecycle invariants.**

1. `activate` is always paired with `deactivate`. There is no "current tool is null" state; the Move tool is the fallback.
2. `deactivate` may not throw and may not be asynchronous. A tool with an open transaction commits it (Photoshop's rule: switching tools commits a transform, a crop, and a type edit — see [02 §9.2](02-UI-UX-Specification.md)).
3. Between `onPointerDown` and `onPointerUp`/`onPointerCancel`, the tool holds pointer capture. Losing capture (window blur, OS gesture, pen out of range for > 500 ms) delivers `onPointerCancel`, which **must** roll back to the pre-`pointerdown` state — a cancelled stroke leaves no history entry.
4. A tool may allocate at most one open `HistorySession` at a time.

### 1.3 Tool activation and the temporary-tool stack

Modifier-held tools (Space → Hand, `Ctrl/⌘+Space` → Zoom In, `Alt` → Eyedropper while painting, `Ctrl/⌘` → Move while painting) do **not** call `activate`/`deactivate` on the underlying tool. They push onto a **temporary-tool stack**:

```
push(tempTool)  → underlying tool receives onPointerCancel if a drag is in flight
pop()           → underlying tool receives onModifierChange, resumes idle
```

A temporary tool may not be pushed while the underlying tool holds pointer capture, with one deliberate exception: **spacebar during a marquee drag repositions the marquee** rather than pushing the Hand tool ([02 §6.2](02-UI-UX-Specification.md), [R5 §8](../research/R5-photoshop-features-ui.md)). That exception is implemented by the marquee tool consuming the space keydown in `onKeyDown`, returning `true`, which suppresses the push. Any tool may claim a temporary-tool key this way; the framework provides the hook so the special case is not a special case in the dispatcher.

### 1.4 The input pipeline

Seven stages, from a raw DOM event to a tool event. Each stage is independently testable and independently replaceable; the whole pipeline is a pure function of `(rawEvents, viewMatrix, toolSettings, deviceProfile)`, which is what makes stroke replay in tests possible.

```mermaid
graph TB
    A["S0 · Capture<br/>pointerdown/move/up on the viewport<br/>setPointerCapture, touch-action:none"]
    B["S1 · Coalesced expansion<br/>getCoalescedEvents() → N samples<br/>(+ getPredictedEvents() for latency hiding)"]
    C["S2 · Coordinate transform<br/>Device → View → Doc<br/>through the inverse view matrix"]
    D["S3 · Dynamics extraction<br/>pressure · tilt→altitude/azimuth · twist<br/>velocity · direction · fade · random"]
    E["S4 · Stabilization<br/>EMA (default) or pulled-string<br/>emits a smoothed target path"]
    F["S5 · Snap & constraint<br/>Shift-constrain, snap targets, grid<br/>(only for tools that opt in)"]
    G["S6 · Tool event stream<br/>ToolPointerEvent { primary, samples[] }<br/>one dispatch per rAF, batch inside"]
    H["Tool state machine"]
    I["Core: batched op over tile sets"]

    A --> B --> C --> D --> E --> F --> G --> H --> I
    style G fill:#1f2937,color:#fff
    style I fill:#374151,color:#fff
```

#### S0 — Capture

The viewport sets `touch-action: none` / `user-select: none` and calls `setPointerCapture` on `pointerdown`. Only `isPrimary` pointers start an interaction; a second concurrent pointer goes to the gesture recognizer (pinch/rotate, [02 §13.2](02-UI-UX-Specification.md)), never to the tool. The 2D overlay context uses `desynchronized: true` for the low-latency present path ([R4 §8](../research/R4-electron-gpu-constraints.md)) — accepting tearing on an overlay that carries no document pixels. `pointerrawupdate` is **not** used: Chromium delivers the same samples via `getCoalescedEvents()` on the throttled `pointermove`, and it does not exist in WKWebView. One code path.

#### S1 — Coalesced expansion

```ts
const expand = (e: PointerEvent): RawSample[] => {
  const c = e.getCoalescedEvents?.() ?? [];
  return (c.length > 0 ? c : [e]).map(toRawSample);   // x/y, pressure, tiltX/Y, twist,
};                                                    // tangentialPressure, altitude/azimuth, t
```

`getCoalescedEvents()` is **non-negotiable for the brush engine** ([R4 §8](../research/R4-electron-gpu-constraints.md), [doc 01 §4.1](01-Feature-Inventory-and-Prioritization.md)): without it you get one sample per animation frame, which at 120 Hz rAF and 240 Hz tablet input discards half the stroke and produces visible polygonal corners on fast curves. It is available in Chromium and in Safari 18.2+ / WKWebView ([R6 §3.5](../research/R6-cross-platform-strategy.md)).

**Predicted events** (`getPredictedEvents()`) are used only by the brush and only for the *overlay* preview of the stroke tip, never for dab emission. The count is UA-defined. Predicted samples are drawn to the overlay with the real brush appearance and then discarded and replaced by the real samples on the next frame; because they never enter the accumulation buffer (§2.7), a mispredicted flick cannot corrupt the stroke. Phase 5, matching doc 01's rating.

**Non-brush tools consume only the last sample** — `samples` is populated lazily, gated on `wantsCoalesced`.

#### S2 — Coordinate transform

Three spaces, per [04 §2.1](04-Document-Model.md), plus the view rotation from [02 §6.3](02-UI-UX-Specification.md):

```
device = (clientX − rect.left, clientY − rect.top) × devicePixelRatio
view   = device / devicePixelRatio
doc    = R(−viewRotation) · (view / zoom) + panDoc          // R about the viewport centre
```

The forward matrix is `M = T(pan) · R(θ) · S(zoom)`; the tool receives `DocPoint` and never sees `zoom`. Three rules that are bugs when broken:

1. **Transform per sample, not per event.** A coalesced batch spans up to ~8 ms; if the view is being animated (inertial pan, smooth zoom) the matrix differs across the batch. Snapshot the matrix once at the start of the batch and use it for all samples in that batch — do *not* re-read it per sample, or a pan during a stroke shears the stroke.
2. **Never quantize to integers here.** Sub-pixel positions are load-bearing for the brush (§2.5) and for path anchors. Rounding happens at rasterization, never at input.
3. **`devicePixelRatio` may change mid-stroke** when a window is dragged between displays ([R4 §9](../research/R4-electron-gpu-constraints.md)). The matrix snapshot rule already handles this; the backing store resize is the viewport host's job.

#### S3 — Dynamics extraction

Produces a `Dynamics` record per sample. Full normalization rules and per-platform availability are in §6; the pipeline contract is:

```ts
interface Dynamics {
  pressure: number;        // 0..1 after calibration; NaN when unsupported (NOT 0.5)
  altitude: number;        // radians, 0 = flat on the surface, π/2 = vertical
  azimuth: number;         // radians, 0 = +X (doc space), CCW
  tiltMag: number;         // 0..1 = 1 − altitude/(π/2)
  twist: number;           // radians, 0 when unsupported
  wheel: number;           // −1..1 tangentialPressure; NaN on Windows Ink
  velocity: number;        // doc px/s, EMA-smoothed (τ = 30 ms)
  direction: number;       // radians, from smoothed velocity
  initialDirection: number;// latched at first sample with |Δp| > 2 doc px
  distance: number;        // arc length in doc px since stroke start
  dabIndex: number;        // filled by §2.2, used to seed the per-dab PRNG
}
```

`pressure` is `NaN` rather than `0.5` when the device does not report pressure. This is the single most important decision in this stage: Chromium reports `pressure === 0.5` both for "mouse button down" and for "pen at exactly half pressure" ([R4 §8](../research/R4-electron-gpu-constraints.md)), and a brush engine that cannot distinguish them either ignores real half-pressure or applies pressure dynamics to a mouse. Capability is detected from `pointerType === 'pen'` plus the Windows Ink probe (§6.3), and `NaN` propagates to sensors which then fall back to their `off` value.

#### S4 — Stabilization

See §2.4 for the algorithms and the lag budget. The pipeline contract is that stabilization emits a *target path* (a sequence of `DocPoint` with interpolated dynamics), not a filtered point stream, so that stroke catch-up (§2.4) can flush remaining path length without inventing new input.

Stabilization is **per-tool, off by default for every tool except Brush-family, Eraser, Clone, Heal, Blur/Sharpen/Smudge and Dodge/Burn/Sponge**, and is *never* applied to Lasso (which must track the pointer exactly), Move, or any handle drag.

#### S5 — Snap and constraint

Only tools that opt in. The tool supplies candidate points and the axis mask; the engine returns the snapped point plus which target won ([02 §6.4](02-UI-UX-Specification.md): 8 device px for guides/layer edges/document bounds, 4 device px for grid, priority Guides > Layer > Grid > Document Bounds > Slices, `Ctrl/⌘` suspends). Shift-constraint runs *before* snapping: constrain to the nearest 45° ray from the anchor, then snap along that ray.

#### S6 — Tool event stream

```ts
interface ToolPointerEvent {
  readonly primary: { doc: DocPoint; view: ViewPoint; device: DevicePoint; dyn: Dynamics };
  readonly samples: readonly { doc: DocPoint; dyn: Dynamics }[];  // full coalesced batch, in order
  readonly modifiers: Modifiers;    // shift, alt, ctrlMeta, space, capsLock
  readonly buttons: number;
  readonly pointerType: 'mouse' | 'pen' | 'touch';
  readonly tMs: number;             // primary sample timestamp
}
```

One `ToolPointerEvent` is dispatched per DOM `pointermove` (which Chromium already aligns to rAF). Everything the tool sends to the core from that event is one batched message. This is where Spine Rule 3 is enforced mechanically: the core API for a stroke accepts `appendStrokeSegment(strokeId, samples[])`, never `paintDab(x, y)`.

#### The iPad path

Per [02 §13.4](02-UI-UX-Specification.md) and [R6 §3.8](../research/R6-cross-platform-strategy.md), a WKWebView shell exposes the same `PointerEvent` surface as Safari 18.2+, with these differences that S1 and S3 must handle:

| Concern | Handling |
|---|---|
| Pressure | `PointerEvent.pressure` is populated from `Touch.force` for Apple Pencil. Finger touches report 0 force; treat `pointerType === 'touch'` with `pressure === 0` as "no pressure", i.e. `NaN`. |
| Pen vs finger | `pointerType === 'pen'` maps from `touchType === 'stylus'`. A pen event is **always** the tool and never pans ([02 §13.2](02-UI-UX-Specification.md)); finger drags go to the gesture recognizer. |
| Tilt | `altitudeAngle` / `azimuthAngle` arrive directly, Safari 18.2+. Where only `tiltX`/`tiltY` exist (desktop), S3 converts (§6.2). Prefer the direct fields when present — the conversion is lossy near vertical. |
| Sample rate | 240 Hz on Pro hardware, dropping to 120 Hz in Low Power Mode ([R6 §3.5](../research/R6-cross-platform-strategy.md)). Never assume a fixed Δt. |
| Latency floor | The PencilKit-class ~9 ms path is not available to web content ([R6 §3.8](../research/R6-cross-platform-strategy.md)). §2.12's budget states the honest target. |
| Barrel roll / squeeze | **[UNVERIFIED]** — no confirmed web API. No sensor may depend on it. |

### 1.5 Tool state machines as a pattern

Every tool with a drag interaction implements the same five-state skeleton. Tools add states; they do not remove these.

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Hover: pointermove with no buttons
    Hover --> Idle: pointerleave
    Hover --> Armed: pointerdown
    Idle --> Armed: pointerdown
    Armed --> Hover: pointerup before threshold — a click
    Armed --> Dragging: drag threshold exceeded (4 device px)
    Dragging --> Dragging: pointermove / onModifierChange
    Dragging --> Committing: pointerup
    Dragging --> Cancelled: Esc · pointercancel · capture loss
    Committing --> Idle: Command pushed, HistorySession closed
    Cancelled --> Idle: rollback, no history entry
    Armed --> Cancelled: Esc
```

| Element | Contract |
|---|---|
| `dragThreshold` | **4 device px**, constant in device px so it does not change with zoom. Tools that must respond to a zero-distance drag (Brush, which paints a single dab on click) set it to 0 and treat `Armed` as `Dragging`. |
| `Hover` | The only state permitted to do hit-testing work every frame. It must be O(log n) or cached; a linear scan over 5 000 path anchors at 120 Hz is a stutter. |
| `Cancelled` | **Must** leave the document byte-identical to the pre-`Armed` state. Verified in tests by hashing the tile store before and after. |
| `Committing` | Synchronous from the tool's perspective. It closes the `HistorySession` (§1.7) and hands the core a batched op. Long work (a Poisson solve, a flood fill on a 100 MP canvas) is a cancellable core job; the tool returns to `Idle` and shows progress. |
| Re-entrancy | A tool may not enter `Armed` while in `Dragging`. The framework asserts this. |

Per-tool machines in §3 and §4 are given as deltas against this skeleton, and only where non-trivial.

### 1.6 Shared modifier conventions

Because these are shared, they are specified once here and referenced, not repeated per tool. Windows `Ctrl` → macOS `⌘`; Windows `Alt` → macOS `⌥` ([02 §10](02-UI-UX-Specification.md)).

| Modifier | Meaning | Applies to |
|---|---|---|
| `Shift` (pressed **before** pointerdown) | **Add to selection** | All selection tools |
| `Shift` (held **during** drag) | **Constrain**: square/circle, 45° axis lock, 15° rotation snap, straight-line stroke from the last dab | Marquee, Lasso (segment), all painting tools, transform, shape tools, Line, Ruler |
| `Alt` (before pointerdown) | **Subtract from selection**; or **set source** (Clone, Heal); or **sample colour** (any painting tool → temporary Eyedropper) | Selection tools, Clone, Heal, painting tools |
| `Alt` (during drag) | **From centre** (marquee, shapes, transform scale); or **duplicate** (Move, path, guide flip) | Marquee, shapes, transform, Move, Pen |
| `Shift+Alt` (before pointerdown) | **Intersect with selection** | All selection tools |
| `Ctrl/⌘` (before pointerdown) | **Exclude / XOR** with selection — a Photopea feature Photoshop lacks ([R5 §6.1](../research/R5-photoshop-features-ui.md)), adopted as a deliberate improvement | All selection tools |
| `Ctrl/⌘` (held) | **Temporary Move tool** from any painting/shape tool; **suspend snapping** during a Move drag; **skew** during transform | Painting tools, Move, transform |
| `Space` (held) | **Temporary Hand**. Exception: during a marquee drag it repositions the marquee (§1.3). | Global |
| `Ctrl/⌘+Space` · `Alt+Space` | Temporary Zoom In · Zoom Out. `Ctrl+Space` collides with Spotlight on macOS — detected and hinted once ([02 §6.2](02-UI-UX-Specification.md)). | Global |
| `Caps Lock` | Toggle brush-tip cursor ↔ precise crosshair ([02 §8.1](02-UI-UX-Specification.md)). Read via `getModifierState('CapsLock')` on any event. | All tools with both cursors |
| `Esc` | Cancel the in-flight interaction; if idle, deselect / discard the in-progress path | Global |
| `[` · `]` · `Shift+[` · `Shift+]` | Brush size − / + · hardness − / + | All brush-driven tools |

**One deliberate divergence needs flagging.** Assigning `Ctrl/⌘`-before-pointerdown to **Exclude** takes a modifier that Photoshop uses for "move the selected pixels" with a marquee active. [02 §5.2](02-UI-UX-Specification.md) introduces Exclude as a Psyclone addition but assigns it no modifier, so this is a proposal, not a restatement: Exclude is reachable from the options-bar toggle group regardless, and pixel-moving remains on the Move tool (`V`) and on `Ctrl/⌘` from *painting* tools. If user testing shows the muscle memory is stronger than the feature, drop the modifier and keep the button.

**Modifier changes with no pointer motion must be observed.** `onModifierChange` fires from a document-level `keydown`/`keyup` listener while a drag is in flight, so pressing `Alt` mid-marquee switches to from-centre without requiring a jiggle. Photoshop does this and its absence is immediately noticeable.

**Selection combine modifiers are latched at `pointerdown`.** Releasing `Shift` mid-drag must not switch Add to New; but pressing `Shift` mid-drag *does* engage the constrain meaning. The two meanings of `Shift` are disambiguated purely by *when* it was pressed, which is exactly Photoshop's rule and is why the marquee's Shift feels different from the transform's.

### 1.7 Committing to history

Per [`03-Architecture-Overview.md`](03-Architecture-Overview.md) §9, history is a command log with copy-on-write tile snapshots (ADR-007), so an undo step costs only the tiles actually touched ([R1 §3.3](../research/R1-photopea-gimp-krita.md)).

**One continuous interaction = one `Command`.** A stroke of 4 000 dabs across 180 tiles is one entry, not 4 000 and not 180. The mechanism is a `HistorySession`:

```ts
interface HistorySession {
  open(label: string, kind: CommandKind): SessionToken;           // marks the memento point
  touch(store: TileStoreId, tiles: readonly TileCoord[]): void;   // COW originals, once per tile
  commit(token: SessionToken, payload: CommandPayload): void;     // pushes exactly one Command
  abort(token: SessionToken): void;                               // rolls back, pushes nothing
}
```

Rules:

1. **Open late, commit early.** The session opens at the first *mutation*, not at `pointerdown`, so a click that turns out to be a no-op (a brush stroke on a fully-masked-out region) produces no history entry.
2. **Tile originals are registered once.** The second write to a tile within one session does not snapshot again — this is Krita's `KisMementoManager` contract ([R1 §3.3](../research/R1-photopea-gimp-krita.md)) and it is what makes a 10 000-dab stroke cost the same as a 100-dab stroke over the same area.
3. **The command must be replayable from its payload**, because Actions recording is a design constraint on every command, not a later feature ([doc 01 §10](01-Feature-Inventory-and-Prioritization.md)). For a brush stroke the payload is the *input path plus the brush parameters*, not the pixel diff — which also makes a stroke ~10 KB instead of ~10 MB, and makes "change the brush colour of the last stroke" expressible (the `Edit > Fade` question, [OQ-01-03](01-Feature-Inventory-and-Prioritization.md)).
4. **Undo coalescing beyond one interaction** is per [02 §11.10](02-UI-UX-Specification.md): keyboard-driven repeats (arrow-key nudges, `[`/`]` size changes applied to a live stroke) coalesce after 800 ms of inactivity.
5. **Cancelled interactions push nothing.** Not an empty entry, not a no-op entry.

### 1.8 Live preview vs committed mutation — the preview layer

Every tool that mutates pixels shows its result before it commits. There are exactly three preview mechanisms, and choosing the wrong one is how editors get "the preview looked different from the result".

| Mechanism | Where it lives | Exactness | Used by |
|---|---|---|---|
| **Overlay** | 2D overlay canvas above the composite, in device space, cleared each frame ([02 §7.3](02-UI-UX-Specification.md)) | Not a preview of pixels at all — it draws *geometry*: marching ants, handles, the crop shield, the brush ring, the clone source overlay, path anchors | Every tool |
| **Preview buffer** | A `FixedBuffer` or a sparse tile set attached to the *target layer*, composited **inside** that layer's own render, before the layer's opacity, mask and effects | **Bit-exact** with the committed result | Brush family, Eraser, Clone, Heal, Gradient, Bucket, Dodge/Burn/Sponge |
| **Transform proxy** | The layer rendered through a transform matrix at viewport resolution, from the *original* source pixels | Approximate during the drag (one resample per frame at view resolution), exact on commit (one resample from source, [02 §9.1](02-UI-UX-Specification.md)) | Move, Transform, Crop, Transform Selection |

The **preview buffer** is the important one, and its placement is the whole trick. It is not a sibling layer. The compositor's per-layer render is:

```
layerContent = tiles(layer)                     // committed pixels
if (layer has an active preview buffer)
    layerContent = applyPreview(layerContent, previewBuffer)   // §2.7's single composite
… then mask, fillOpacity, blendIf, effects, opacity, blend into the group  (04 §7.3)
```

Because `applyPreview` is *the same function* that the commit runs, and because it runs at the same point in the pipeline, preview and committed result are identical — no popping at `pointerup`, no "the mask made my stroke look different once I let go". Krita's Instant Preview has a documented popping artifact precisely because it renders the stroke at a different level of detail ([R1 §3.5](../research/R1-photopea-gimp-krita.md)); we avoid it by never previewing at a different fidelity, and instead by bounding the dirty region (§2.12).

On commit, the preview buffer is flattened into the layer's tiles through the same call and detached. On abort, it is dropped.

### 1.9 `FixedBuffer` — the sanctioned flat buffer

Spine A3 / ADR-015 sanction a flat, contiguous, transient buffer alongside tiled persistent storage, and require both this document and [`04-Document-Model.md`](04-Document-Model.md) to spec it.

**Division of labour:** [`04` §5.9](04-Document-Model.md) is the **type-definition home** — the struct, the texel set, and where a `FixedBuffer` may and may not appear in the document model. This section is the **behavioural home** — it owns invariants **FB1–FB5** and the list of call sites, and where the two are read together, this section governs behaviour. The struct is repeated below for readability; `04` §5.9 is normative for its shape, this section is normative for how it behaves.

```rust
/// Flat, contiguous, bounded, short-lived. NEVER retained across frames.
/// Krita's KisFixedPaintDevice (R1 §3.6). Sanctioned by Spine A3 / ADR-015.
pub struct FixedBuffer<T: Texel> {
    pub origin: (i32, i32),   // doc-space position of pixel (0,0). INTEGER — sub-pixel
                              // offsets are baked into the content, never into the origin.
    pub width:  u16,
    pub height: u16,
    pub stride: u16,          // in texels, padded to a multiple of 8 for tail-free SIMD
    data: Box<[T]>,
}
// Texel: u8 (masks, coverage) · u16 (the stroke accumulator — §2.7, mandatory) · Rgba8 · Rgba16
```

Constraints, enforced by construction:

| # | Constraint | Rationale |
|---|---|---|
| FB1 | `width * height * size_of::<T>() ≤ 16 MiB` desktop, `≤ 4 MiB` iPad | Bounded, per Spine A3. A 2048×2048 RGBA8 dab is 16 MiB; brushes larger than that fall back to tiled accumulation (§2.12). |
| FB2 | Allocated from a **per-worker pool** with size-class recycling | Krita's `KisTileDataPooler` argument ([R1 §3.1](../research/R1-photopea-gimp-krita.md)) applies identically. Allocating a 4 MiB buffer per dab is the naive killer. |
| FB3 | Never referenced by a `TileStore`, never refcounted, never COW | It is scratch. If it needs to survive, it is blitted into tiles. |
| FB4 | Never crosses the wasm/JS boundary | Spine Rule 3. It exists inside one core call. |
| FB5 | `stride` padded to 8 texels | Lets SIMD loops run without a scalar tail, which is worth ~15% on dab compositing **[INFERRED]**. |

Uses: brush dab masks (§2.5), the stroke accumulation buffer when the stroke is small (§2.7), filter working buffers, healing-brush solve domains (§4.4), smudge/mixer reservoirs (§2.10, §4.9), clone source sampling (§4.5), and selection scratch during Modify ops (§3.10).

### 1.10 What a tool may mutate, and cursor policy

`ToolCapabilities` (§1.2) is checked by the host before every `Command` is accepted; a Zoom tool that emits a pixel mutation is rejected at the boundary, not caught in review. The capability set also drives UI: a tool with `requiresRasterTarget` shows the "this layer is not editable" cursor and a status hint when the active layer is a Smart Object, type layer, or locked layer, rather than silently doing nothing (Photopea's failure mode, [R5 §6.4](../research/R5-photoshop-features-ui.md)).

```ts
type CursorPolicy =
  | { kind: 'css'; standard: string; precise: 'crosshair'; hotspot: [number, number] }
  | { kind: 'brushRing' }                    // overlay-drawn, size/roundness/angle-aware (02 §8.2)
  | { kind: 'dynamic'; resolve(ctx, hit): CursorSpec };   // Pen, transform handles, crop corners
```

Sizes above 32×32 logical px must be overlay-drawn, not CSS ([02 §8.1](02-UI-UX-Specification.md)). The brush ring reflects the **pressure-modulated** current size, not the nominal size ([doc 01 §4.1](01-Feature-Inventory-and-Prioritization.md)) — which means the cursor is a consumer of §2.9's dynamics evaluation, evaluated once per frame in `onFrame` at the current hover point.

---

## 2. The brush engine

This is the second-hardest subsystem in the product after the compositor. It is a subsystem, not a tool: Brush, Pencil, Colour Replacement, Mixer, Eraser, Background Eraser, Clone Stamp, Pattern Stamp, History Brush, Art History Brush, Spot Healing, Healing, Blur, Sharpen, Smudge, Dodge, Burn, Sponge, Quick Selection and the Refine Edge Brush are all clients of it. Twenty tools; one engine.

The architectural model is Krita's, per [R1 §5](../research/R1-photopea-gimp-krita.md) verdict 4: `paintAt(info) → SpacingInformation`, a persistent distance state carried across input events, a dab cache with a user-facing precision dial, and flat `FixedBuffer` dabs.

```mermaid
graph TB
    IN["Tool event stream (§1.4 S6)<br/>samples[] with Dynamics"]
    SM["§2.4 Stabilizer<br/>EMA / pulled-string → target path"]
    SP["§2.3 Spline<br/>centripetal Catmull-Rom<br/>+ arc-length reparameterization"]
    DD["§2.2 Dab decomposition<br/>walk arc length, emit at spacing<br/>carries DistanceInfo across events"]
    AB["§2.13 Airbrush timer<br/>emits dabs while stationary"]
    DY["§2.9 Dynamics evaluation<br/>sensors → curves → dab params"]
    DC{"§2.6 Dab cache<br/>hit?"}
    GEN["§2.5 Dab mask generation<br/>procedural falloff or sampled tip<br/>→ FixedBuffer&lt;u8&gt;"]
    ACC["§2.7 Accumulate into stroke buffer<br/>S ← S + f·m·(1−S)   (u16!)<br/>+ per-pixel colour when needed"]
    PV["§1.8 Preview buffer<br/>composited inside the layer's render"]
    CM["§2.7 Single composite at stroke end<br/>L ← blend(L, C, opacity·S)"]
    SEQ["Sequential per-dab path<br/>Smudge · Mixer · Bg Eraser · Blur/Sharpen<br/>(reads the canvas it writes)"]

    IN --> SM --> SP --> DD
    AB --> DD
    DD --> DY --> DC
    DC -- "miss" --> GEN --> ACC
    DC -- "hit" --> ACC
    DY --> SEQ
    ACC --> PV
    ACC --> CM
    style ACC fill:#1f2937,color:#fff
    style CM fill:#1f2937,color:#fff
    style SEQ fill:#4b1d1d,color:#fff
```

### 2.1 The engine's contract

```rust
pub struct DistanceInfo {
    pub residual: f64,       // arc length still owed until the next dab — CARRIED ACROSS EVENTS
    pub last_pos: DocPoint,
    pub last_dyn: Dynamics,
    pub total: f64,          // stroke arc length so far; drives the `distance` and `fade` sensors
    pub dab_index: u64,      // monotonic; seeds the per-dab PRNG so a stroke is reproducible
}

pub trait PaintOp {
    fn paint_at(&mut self, i: &DabInfo, dst: &mut StrokeBuffer) -> Spacing; // → spacing to the NEXT dab
    fn spacing_at(&self, i: &DabInfo) -> Spacing;          // walk the path / size the dirty rect
    fn timing_at(&self, i: &DabInfo) -> Option<Duration>;  // airbrush; None = not an airbrush
    fn is_sequential(&self) -> bool { false }              // reads the layer it writes → §2.7 slow path
}
```

`residual` carried across events is the single most important field: without it, spacing restarts at every `pointermove`, which clumps dabs at event boundaries and produces a stroke that is visibly darker at 120 Hz intervals. This is Krita's `KisDistanceInformation` ([R1 §3.6](../research/R1-photopea-gimp-krita.md)) and it is the first thing to test.

### 2.2 Stroke → dab decomposition

A stroke is a continuous path; a dab is a discrete stamp. Decomposition converts one to the other.

**Spacing** is expressed as a percentage of the dab's *current* diameter (Photoshop: 1 %–1000 %, default 25 % for most tips):

```
step(d) = max( spacing_pct/100 · D(d) ,  step_min )
```

where `D(d)` is the diameter at that dab after dynamics (§2.9) — so a pressure-tapered stroke automatically tightens its spacing as the tip narrows, which is what makes tapers look smooth. `step_min = 0.5` doc px prevents an infinite dab count as `D → 0`; the `Minimum Diameter` control (§2.9) is the user-facing version of the same guard.

**The walk.** Given the arc-length-parameterized curve `C(s)` for `s ∈ [0, L]` produced by §2.3, and `residual` carried in from the previous event:

```
s = -residual            // negative: we still owe part of a step from last time
while true:
    s_next = s + step(evaluate_dynamics_at(s))
    if s_next > L: break
    emit_dab(at = C(s_next), dyn = lerp_dynamics(s_next))
    s = s_next
residual = L - s
```

Note the step is recomputed *per dab* from that dab's own dynamics, so the walk is not a uniform subdivision. Note also that `emit_dab` is called with the position on the **arc-length-parameterized** curve, which is the entire reason §2.3 bothers with reparameterization.

**Sub-pixel dab placement.** `C(s_next)` is a fractional `DocPoint` and is used as such. The dab's integer origin is `floor(p − D/2)` and the fractional part `(p − D/2) − floor(...)` is passed to §2.5 as the sub-pixel offset. Rounding dab positions to integers is the classic "why does my slow diagonal stroke look like a staircase" bug: at 25 % spacing on a 8 px brush the step is 2 px, and integer rounding quantizes the stroke's centreline to a 1 px lattice, producing a visible 2-px-period wobble.

**Why naive per-event dabs fail.** Stamping one dab per `pointermove` gives dab density proportional to `1 / stroke_speed`:

| Stroke speed | Samples/s | Dabs at naive per-event | Dab pitch | Result |
|---|---|---|---|---|
| 2 000 doc px/s | 240 | 240 | 8.3 px | **Gaps** — an 8 px brush at 25 % spacing wants a 2 px pitch |
| 100 doc px/s | 240 | 240 | 0.4 px | **Clumps** — 5× more paint than intended at flow < 100 % |
| 0 (held still) | 240 | 240 | 0 px | The stroke burns a hole; every editor that ships this has a bug report about it |

Distance-based emission makes dab density independent of speed, which is the correct default. Speed *may* still modulate a stroke, but only through an explicit `velocity` sensor (§2.9), never as an emergent artifact.

**Interaction with the accumulation buffer.** Because §2.7 composites the stroke exactly once at stroke opacity, clumping does not cause darkening *within* one stroke even if the spacing walk is imperfect. This is a genuine robustness property: the accumulation model turns a class of visible bugs into a class of invisible inefficiencies.

### 2.3 Interpolation

Input samples are a polyline. Painting along a polyline puts a visible corner at every sample, which at 240 Hz is invisible on a slow stroke and glaring on a fast one (where samples are 8+ px apart). We interpolate.

**Choice: centripetal Catmull-Rom.** It interpolates its control points exactly (unlike a B-spline, so the stroke passes through the pen positions), is local (four points, so it is computable in a streaming fashion with a 3-sample lag), is C¹, and — critically — the centripetal parameterization (α = 0.5) provably produces no cusps and no self-intersections within a segment, unlike the uniform (α = 0) form, which loops when three samples are nearly coincident. Nearly-coincident samples happen constantly: a pen resting at the start of a stroke emits dozens of them.

Given four consecutive samples `P₀ P₁ P₂ P₃`, the knot sequence is

```
t₀ = 0
t_{i+1} = t_i + |P_{i+1} − P_i|^α ,   α = 0.5      (centripetal; α=1 chordal, α=0 uniform)
```

The curve on `[t₁, t₂]` is the Barry–Goldman pyramid:

```
A₁ = (t₁−t)/(t₁−t₀)·P₀ + (t−t₀)/(t₁−t₀)·P₁
A₂ = (t₂−t)/(t₂−t₁)·P₁ + (t−t₁)/(t₂−t₁)·P₂
A₃ = (t₃−t)/(t₃−t₂)·P₂ + (t−t₂)/(t₃−t₂)·P₃
B₁ = (t₂−t)/(t₂−t₀)·A₁ + (t−t₀)/(t₂−t₀)·A₂
B₂ = (t₃−t)/(t₃−t₁)·A₂ + (t−t₁)/(t₃−t₁)·A₃
C(t) = (t₂−t)/(t₂−t₁)·B₁ + (t−t₁)/(t₂−t₁)·B₂
```

In practice we convert each segment to a cubic Bézier once and evaluate that, because Bézier evaluation is 3 lerps and the arc-length machinery below is written against Béziers anyway. With `d₁ = t₁−t₀`, `d₂ = t₂−t₁`, `d₃ = t₃−t₂`:

```
T₁ = (P₁−P₀)/d₁ − (P₂−P₀)/(d₁+d₂) + (P₂−P₁)/d₂
T₂ = (P₂−P₁)/d₂ − (P₃−P₁)/(d₂+d₃) + (P₃−P₂)/d₃

B₀ = P₁ ,  B₁ = P₁ + (d₂/3)·T₁ ,  B₂ = P₂ − (d₂/3)·T₂ ,  B₃ = P₂
```

Endpoints: at the stroke start there is no `P₀`, so reflect — `P₀ = 2P₁ − P₂` — which makes the first segment a quadratic through `P₁P₂P₃`. Same at the end. Reflecting is correct here and *not* correct for the Curvature Pen (§4.11), which uses a zero-tangent end condition instead; the difference is that a stroke should leave its first point in the direction of its second, while a drawn curve should not overshoot.

**Arc-length parameterization.** `C(t)` is not unit-speed: equal steps in `t` are unequal steps in distance, by up to 3–4× within one segment on a sharp turn. Painting at uniform `t` therefore clumps dabs on the outside of curves and spreads them on the inside — the exact artifact §2.2 exists to prevent. So we need `s ↦ t` such that arc length is uniform.

Per Bézier segment:

1. **Total length** by 5-point Gauss–Legendre quadrature of `|C′(t)|` on `[0,1]`, with nodes `x_i = {0, ±0.5384693, ±0.9061798}` (shifted to `[0,1]` as `t_i = (x_i+1)/2`) and weights `w_i = {0.5688889, 0.4786287, 0.4786287, 0.2369269, 0.2369269}` scaled by ½. A cubic's speed is a degree-4 polynomial under the square root; 5-point GL is exact to ~1e-6 of the length for the curvature ranges a hand-drawn stroke produces. **[INFERRED]** on the error bound; verified empirically in tests against 4096-step Riemann summation.
2. **Inversion** `t(s)`: build a 16-entry monotone LUT of `(t_k, s_k)` at `t_k = k/15` using the same quadrature on sub-intervals, then for a query `s`, binary-search the LUT and refine with 2 Newton steps: `t ← t − (arclen(t) − s)/|C′(t)|`. Two Newton steps from a 16-entry LUT bracket converge to < 0.01 px for any segment shorter than ~200 px. Longer segments (a fast flick) are subdivided at `t = 0.5` first.

The LUT is built once per segment and reused for every dab in that segment, so the amortized cost is ~20 flops per dab. This is not the hot path; §2.5 and §2.7 are.

**Streaming.** Because Catmull-Rom needs `P₃`, the engine is always one sample behind the pointer. That is 4–8 ms at 120–240 Hz and is *below* the stabilization lag budget (§2.4), so it is not separately visible. The final sample is flushed on `pointerup` with a reflected `P₃`.

### 2.4 Stabilization / smoothing

Users judge brush quality largely by this ([doc 01 §4.1](01-Feature-Inventory-and-Prioritization.md)). It is also the single easiest place to make a brush feel broken, because every stabilizer trades accuracy for smoothness by introducing lag, and lag on a pen is felt at thresholds an order of magnitude below where it is felt on a mouse.

**The three approaches.**

| | Algorithm | State | Lag | Character | Fails at |
|---|---|---|---|---|---|
| **A. Pulled string / rope** | The brush is anchored to the cursor by a string of length `L`. If `\|c − b\| > L`, then `b ← c + L·(b − c)/\|b − c\|`; otherwise `b` does not move. | 1 point | **Distance-based**: exactly `L` doc px behind, which is `L/v` seconds — vanishing when you stop | Extremely clean long arcs; the brush literally cannot wobble inside the dead zone. Photoshop's "Pulled String Mode". | Small deliberate marks: nothing happens until you have moved `L` px, which users read as "the brush is broken". Corners are cut by up to `L`. |
| **B. Weighted moving average** | `b_n = Σ w_i·p_{n−i} / Σ w_i` over the last `N` samples | `N` points | **Time-based**: ≈ `(N−1)/2` samples ≈ `(N−1)/(2·f_in)` s | Good high-frequency rejection; symmetric response | Frame-rate dependent: the same `N` is 4 ms at 240 Hz and 33 ms at 60 Hz, so the brush changes character between a tablet and a mouse. Needs a ring buffer per stroke. |
| **C. Exponential (one-pole IIR)** | `b_n = b_{n−1} + a·(p_n − b_{n−1})`, `a ∈ (0,1]` | 1 point | **Time-based**: time constant `τ = −Δt/ln(1−a)`; 63 % of a step in `τ`, 95 % in `3τ` | Never fully catches up (asymptotic), so corners are rounded rather than cut; O(1) state; degrades to identity at `a = 1` | Naively frame-rate dependent — but this is fixable exactly, unlike B. |

**Recommendation: C, frame-rate compensated, with A available as an explicit mode.**

Reasons: (i) O(1) state means the stabilizer is trivially correct under coalesced batches of varying length, where a moving average needs careful bookkeeping; (ii) its lag is *bounded and predictable*, which is what makes a lag budget enforceable; (iii) it has no dead zone, so small marks work; (iv) the frame-rate dependence has a closed-form fix and B's does not. Pulled String ships as a named mode because Photoshop has it and some artists strongly prefer it — it is 6 lines of code, so refusing it would be spite rather than engineering.

**The algorithm.**

```
// Smoothing ∈ [0,100] from the options bar.
// τ is the time constant in seconds; 0 smoothing = no filtering.
tau(S) = S_MAX_TAU * (S/100)^2            // S_MAX_TAU = 0.040 s; quadratic so the
                                          // low end of the slider is usable

// Per sample, with the ACTUAL elapsed time since the previous sample:
a = 1 − exp(−dt / tau)                    // frame-rate exact; dt from the sample timestamp
b += a * (p − b)

// Dynamics are smoothed with the same a, so pressure tapers track the position:
dyn.pressure += a * (p.pressure − dyn.pressure)     // etc. for tilt; NOT for velocity,
                                                    // which is already EMA-smoothed in S3
```

`a = 1 − exp(−dt/τ)` is the exact discretization of a first-order low-pass at an arbitrary sample interval, so the stroke has the same shape at 60, 120 and 240 Hz. Using a fixed `a` instead is the standard bug and it is why some editors' smoothing feels different on different hardware.

**Stroke catch-up.** With any stabilizer, `b` lags `p`, so when the user stops, the stroke ends short of the cursor. Three controls, matching Photoshop:

- **Stroke Catch-up** (default on): while the pointer is stationary, the stabilizer keeps iterating at the input rate and the dab walk keeps consuming the shrinking `|p − b|` until `< 0.25` doc px. The stroke visibly "catches up" over ~3τ.
- **Catch-up on Stroke End** (default on): on `pointerup`, the remaining path from `b` to `p` is emitted in one flush before the stroke is committed. Without this, every stroke ends short, which is immediately visible on hatching.
- **Adjust for Zoom** (default on): `τ` is scaled by `1/zoom` so smoothing feels the same in screen space at 25 % and at 400 %. Without it, smoothing at 800 % is uselessly strong.

**Lag budget.** Stabilization adds *perceived* lag, and that is not free even when the user asked for it. The budget:

| Setting | Added positional lag | Total pointer-to-photon target |
|---|---|---|
| Smoothing 0 | 0 ms | **≤ 25 ms desktop / ≤ 40 ms iPad** |
| Smoothing 50 | τ = 10 ms → ~10 ms to 63 % | ≤ 35 ms / ≤ 50 ms |
| Smoothing 100 | τ = 40 ms → ~40 ms to 63 %, 120 ms to 95 % | ≤ 65 ms / ≤ 80 ms |

The iPad numbers are worse and cannot be fixed in web content: the PencilKit-class ~9 ms path is unavailable ([R6 §3.8](../research/R6-cross-platform-strategy.md)), so a WKWebView shell will feel measurably laggier than Procreate. Product positioning must not promise otherwise ([02 §13.4](02-UI-UX-Specification.md), P7).

**The leash UI.** When `|p − b| > 6` device px, the overlay draws a thin line from the brush ring to the cursor. This is not decoration: it is the affordance that converts "the brush is broken" into "the brush is being smoothed", and doc 01 flags its absence as the failure mode. Off at Smoothing 0 (the leash is always sub-threshold there anyway).

### 2.5 Dab rendering

A dab is an 8-bit **mask** in a `FixedBuffer<u8>` — not a coloured bitmap. Colour is applied at accumulation time (§2.7). Keeping the mask colourless is what lets the dab cache work at all: with Colour Dynamics on, every dab has a different colour but the same mask.

#### Procedural round brush

Parameters: diameter `D` (doc px), hardness `h ∈ [0,1]`, roundness `r ∈ (0,1]`, angle `θ`, sub-pixel offset `(ox, oy) ∈ [0,1)²`.

For a mask pixel at integer `(i, j)`, take the pixel centre `(i + 0.5 − ox, j + 0.5 − oy)` relative to the dab centre, rotate into the tip frame, and normalize:

```
x' =  (x·cosθ + y·sinθ) / (D/2)
y' = (−x·sinθ + y·cosθ) / (D/2 · r)
ρ  = sqrt(x'² + y'²)                    // 1 at the rim
```

The falloff. Photoshop's exact hardness curve is not published, so this is specified as our definition and marked **[INFERRED]** as a Photoshop match:

```
h_eff = min(h, 1 − 2/D)                 // guarantee a ≥ 1-px falloff band → free AA
if ρ ≤ h_eff:      α = 1
else if ρ ≥ 1:     α = 0
else:
    u = (ρ − h_eff) / (1 − h_eff)       // 0 at the core edge, 1 at the rim
    α = 1 − u²·(3 − 2u)                 // smoothstep: C¹ at both ends, no ringing
```

Three properties that matter:

- **`h_eff` is the anti-aliasing.** At `h = 1` the band would collapse to zero width and the edge would alias; clamping to `1 − 2/D` leaves exactly a one-pixel ramp, which is a correct area-coverage approximation for a circle at that scale and is why a 100 %-hardness Photoshop brush is still smooth-edged. The **Pencil** is the aliased tool, and it overrides this with `α = (ρ ≤ 1) ? 1 : 0` evaluated at pixel centres with `ox = oy = 0`.
- **Smoothstep, not linear.** A linear falloff (`α = 1 − u`) has a first-derivative discontinuity at the core edge which reads as a visible ring in a large soft brush at low flow. Smoothstep removes it. A Gaussian would be smoother still but has no finite support, so it needs a truncation radius and then reintroduces an edge; smoothstep is the right compromise and is what most engines converge on.
- **Roundness scales `y'`, it does not scale `D`.** The dab's bounding box is still `D × D` (rotated), so the buffer size is `ceil(D) + 2` square regardless of roundness; only the coverage changes. Simpler pooling (FB2), one size class.

#### Sampled / image-stamp tips

A sampled tip is an 8-bit greyscale image (from `Edit > Define Brush Preset`, from an imported `.abr`, or from a captured selection). Rendering:

1. Resample the source to `D × D·r` with **Mitchell–Netravali (B=1/3, C=1/3)** when downscaling and **Catmull-Rom** when upscaling — Mitchell is the better antialiaser, Catmull-Rom the sharper interpolator, and brush tips are almost always downscaled.
2. Rotate by `θ` about the centre with the same kernel, in one combined affine resample (never two passes — two resamples of an 8-bit mask lose ~2 levels of precision and soften the tip visibly).
3. Apply the sub-pixel offset in the *same* affine, so there is exactly one resample from source to final.
4. Multiply by hardness as a rim falloff only if `h < 1`, using the distance transform of the tip's own alpha rather than a circle — otherwise hardness on a splatter brush produces a circular vignette, which is wrong. **[INFERRED]**; Photoshop disables Hardness for sampled tips entirely, which is the alternative and is simpler. We follow Photoshop: **Hardness is disabled for sampled tips**, and the distance-transform variant is deferred as a possible extension.

#### Sub-pixel positioning

Two mechanisms, chosen by size:

- **`D ≤ 64` doc px: exact.** The sub-pixel offset is baked into the falloff evaluation above (the `− ox` term). Cost is one extra subtract per pixel; a 64² dab is 4 096 pixels, ~15 flops each, ~60 k flops — under 30 µs on one core. Exact positioning at small sizes is where it matters most, because a half-pixel error on a 6 px brush is 8 % of the diameter.
- **`D > 64`: cached with quantized offsets.** The offset is bucketed to an `n × n` grid (see the precision dial below), the cached mask is used directly at the bucketed offset, and the residual (< 1/2n px) is discarded. At `D = 200` and `n = 4`, the residual is 0.125 px = 0.06 % of the diameter — imperceptible.
- **Bilinear-offsetting a cached mask is rejected.** It is the obvious third option and it is worse than both: it costs 4 taps per pixel *and* it lowers the peak alpha of a hard-edged tip (a 1-px-wide feature bilinear-shifted by 0.5 px loses 50 % of its peak), so hard brushes get softer as a function of sub-pixel position, which reads as flicker along a stroke.

### 2.6 Dab caching

Krita reports **"up to 2 times faster"** benchmarks and **"artists report up to 20 % speed gain while painting"**, at the cost of tolerating sub-pixel differences, and exposes the tradeoff as **levels of precision graded 1 to 5** ([R1 §3.6](../research/R1-photopea-gimp-krita.md), [`kis_dab_cache.h`](https://invent.kde.org/graphics/krita/-/blob/master/plugins/paintops/libpaintop/kis_dab_cache.h)). We copy the mechanism *and* the dial ([doc 01 §4.1](01-Feature-Inventory-and-Prioritization.md); whether the dial is user-facing is [OQ-01-12](01-Feature-Inventory-and-Prioritization.md), answered in §8 below).

**Key.** A packed 128-bit struct, hashed with FNV-1a:

```rust
struct DabKey {
    tip_id:     u32,   // procedural-round = 0, else the sampled tip's content hash
    size_q:     u16,   // diameter, quantized (see dial)
    hardness_q: u8,
    roundness_q:u8,
    angle_q:    u16,   // 0..65535 over 2π, quantized
    subpx:      u8,    // (oy_bucket << 4) | ox_bucket
    flags:      u8,    // flipX, flipY, isPencil, isSampled
    _pad:       u16,
}
```

**Value.** `Arc<FixedBuffer<u8>>` — the mask only. Never the coloured dab, never the composited result.

**Precision dial** (1 = fastest, 5 = exact):

| Level | Sub-pixel buckets | Size quantization | Angle quantization | Hardness/roundness |
|---|---|---|---|---|
| 1 | 1 (integer only) | 1.0 px | 15° | 1/16 |
| 2 | 2×2 | 0.5 px | 5° | 1/32 |
| 3 *(default)* | 4×4 | 0.25 px | 2° | 1/64 |
| 4 | 8×8 | 0.1 px | 1° | 1/128 |
| 5 | exact | exact | exact | exact — **cache bypassed for procedural tips** |

At level 5 procedural tips are generated per dab (they are cheap at `D ≤ 64` and the cache would thrash anyway with continuous pressure), while sampled tips still cache, because resampling a 512² source per dab is not cheap at any level.

**Two-tier lookup.** A 16-entry direct-mapped "hot" array in front of an LRU hash map. In a stroke with no dynamics — which is most strokes made with the Eraser, the Pencil, and any mouse user — 100 % of lookups hit the hot array and never touch the map or its lock.

**Size and eviction.** Byte-budgeted LRU: **64 MiB desktop, 16 MiB iPad** (proportional to Spine C3's 1 GB / 400 MB tile budgets). Eviction is strict LRU by byte cost. Additional rules:

- A dab larger than **1/8 of the budget** is never cached — it would evict everything else for one entry. Large brushes take the generate-every-time path, which §2.12 shows is affordable because large brushes emit few dabs per second.
- On stroke end, entries not touched during the last two strokes are dropped. This bounds the cache under brush-cycling workflows without a background sweeper.
- On document close, the whole cache for that document's worker is dropped.
- The cache is **per worker**, not shared, so there is no lock. Krita solves the same problem with `syncResourcesToSeqNo` and per-thread `DabRenderingResources` ([R1 §3.6](../research/R1-photopea-gimp-krita.md)); a per-worker cache is the same idea with less machinery, at the cost of duplicate entries across workers. Since a single stroke runs on one worker, duplication is bounded by the worker count.

### 2.7 Compositing dabs into the layer — the accumulation buffer

**This is the single thing naive brush implementations get wrong, and it is worth being precise about.**

#### The bug

The obvious implementation composites each dab onto the layer independently:

```
for each dab:  L ← srcOver(L, colour, α = flow · mask)      // WRONG
```

With spacing at 25 % of diameter, a point near the stroke's centreline is covered by roughly `1/0.25 = 4` dabs along the axis, and more where the stroke curves back on itself or where the user slowed down. Independent compositing accumulates:

```
α_after_n = 1 − (1 − f)^n
```

| Flow | n = 1 | n = 4 | n = 8 | n = 20 |
|---|---|---|---|---|
| 100 % | 1.00 | 1.00 | 1.00 | 1.00 |
| 50 % | 0.50 | 0.94 | 1.00 | 1.00 |
| 10 % | 0.10 | 0.34 | 0.57 | 0.88 |

So at Flow 10 % a single pass of the brush lays down 34 % coverage, not 10 %. Worse, the *variation* is the visible artifact:

- Painting slowly lays more dabs per unit length, so the stroke is darker where you hesitated.
- Crossing your own stroke within one drag doubles up, producing a hard seam at the crossing.
- Overlapping the start of the stroke where you paused produces a dark blob.
- The **Opacity** setting becomes meaningless, because the user asked for a 30 % stroke and got 100 % wherever they moved slowly.

None of this is fixable by tuning. It is structural.

#### The fix

Accumulate stroke **coverage** in a separate buffer, then composite the whole stroke exactly once.

```
1. Allocate S — a single-channel coverage accumulator over the stroke's dirty region,
   initialised to 0.  (u16 — see below, this is mandatory.)

2. Per dab, with mask m ∈ [0,1] and flow f ∈ (0,1]:

        S ← S + f · m · (1 − S)                    (source-over in coverage space)

   Repeated dabs approach 1 asymptotically and never exceed it.
   Closed form for n identical fully-overlapping dabs:   S_n = 1 − (1 − f)^n .

3. Once, at stroke end (and per dirty tile, incrementally, for the preview §1.8):

        L ← blend_mode( L, colour, α = opacity · S )
```

Now `opacity` is a hard ceiling for the whole stroke, exactly as in Photoshop. Crossing your own stroke does not darken past `opacity`. Slowing down does not darken. Flow controls how fast coverage builds *toward* the ceiling, which is exactly what the two controls are supposed to mean (§2.8).

#### `S` must be at least 16-bit

At 8-bit, the per-dab increment `f·m·(1−S)` rounds to zero whenever it is below 1/255. With flow at 3 % and a soft brush whose mask is 0.2 at the point in question, the increment is 0.006 — below the quantum. `S` never leaves 0 and **the stroke does not paint at all**. This is not a quality optimization; it is a correctness requirement. `S` is `u16` fixed-point (0 = 0.0, 65535 = 1.0), which gives a quantum of 1.5e-5 and lets flow go to 0.1 % without stalling. Memory: 2 bytes/px over the dirty region.

#### The general form: per-pixel colour

Clone Stamp, Pattern Stamp, History Brush, the gradient-in-brush case and Colour Dynamics all need the *colour* to vary within the stroke, so a single-channel `S` is not enough. The generalization keeps exactly the same structure:

```
δ  = f · m · (1 − S)                        // this dab's marginal contribution
RGB ← (RGB · S + C_dab · δ) / (S + δ)       // coverage-weighted running mean, straight alpha
S   ← S + δ
```

`RGB` is stored premultiplied by `S` internally so the divide is avoided in the inner loop:

```
RGBpm ← RGBpm + C_dab · δ
S     ← S + δ
// at composite time:  colour = RGBpm / S
```

This is one buffer layout — `(R,G,B,S)` in u16 — that covers constant-colour brushes (fast path: skip the RGB channels entirely, `S` alone), per-pixel-colour brushes, and colour-dynamics brushes. The constant-colour fast path is worth keeping because it is 4× less memory traffic and it covers the majority of strokes.

#### Storage of `S`

- **Small strokes** (dirty region ≤ FB1's ceiling): one `FixedBuffer<u16>` or `FixedBuffer<Rgba16>`.
- **Large strokes**: a sparse tile set at `TILE_SIZE`, allocated lazily per touched tile, in the same tile store machinery as layers ([04 §5](04-Document-Model.md)) but never registered with history. This is where a long stroke across a 100 MP canvas stays bounded: an all-canvas stroke buffer at u16×4 on a 6000×4000 document would be 192 MiB, which the tile-sparse form reduces to only the tiles actually painted.
- The dirty region is grown incrementally as dabs are emitted, and the growth is tile-aligned so the preview's incremental composite has a clean unit of work.

#### Why not just clamp per dab?

An alternative fix is to clamp the *layer's* alpha to `opacity` after each dab. It fails for three reasons: (i) it is wrong when the layer already had content at that alpha; (ii) it does not work at all for non-Normal blend modes, where the result is not monotone in alpha; (iii) it makes the result depend on what was underneath, so the same stroke over different content gives different coverage. The separate accumulator has none of these problems, which is why Photoshop, Krita and GIMP all use a version of it.

#### Blend modes

Because the composite happens once, non-idempotent blend modes (Multiply, Overlay, …) behave correctly for free: Multiply at α = 0.5 once is not the same as twice, and with the accumulator it *is* once. With per-dab compositing, painting with Multiply at flow 50 % darkens without bound within a single stroke, which is a bug users report as "multiply brush is broken".

#### The sequential exception

Some ops must read the layer they write, per dab, in order:

| Tool | Why it is sequential |
|---|---|
| Smudge (§4.9) | The reservoir picks up what the previous dab deposited |
| Mixer Brush (§2.10) | Same, with a colour-mixing model on top |
| Background Eraser (§4.7) | Per-pixel tolerance decisions against live alpha |
| Blur / Sharpen (§4.9) | Repeated passes compound; that is the tool's whole behaviour |
| Colour Replacement (§4.6) | Reads the target colour it is replacing |

These set `is_sequential() = true`, bypass the accumulator, and composite per dab. The consequences are real and must be stated: they cannot be parallelized across dabs, they cannot use §2.12's batching, their preview cannot be a simple colourize of `S`, and **they exhibit the flow-accumulation behaviour described as "the bug" above** — which for these tools is correct, because a smudge that did not compound would not smudge. The engine does not pretend otherwise; it routes them to a different path.

### 2.8 Flow vs Opacity vs Build-up (airbrush)

Three controls that are constantly confused, including in Photoshop's own documentation.

| Control | What it does | Where it applies in §2.7 | Ceiling |
|---|---|---|---|
| **Opacity** `o` | The maximum coverage a **single stroke** can deposit | The one-time composite: `α = o · S` | Hard. Release and re-stroke to exceed it. |
| **Flow** `f` | The coverage deposited **per dab**, i.e. the rate of approach to the ceiling | Per dab: `S ← S + f·m·(1−S)` | Asymptotic to 1 within the stroke, then scaled by `o` |
| **Airbrush / Build-up** | Whether dabs are emitted **by time** as well as by distance | §2.13's timer adds dabs while stationary | None of its own — still bounded by `o` |

The exact semantics:

```
Non-airbrush:  dabs emitted ⟺ the brush moved ≥ step (§2.2)
Airbrush:      dabs emitted by distance AND by a timer while the pointer is down
Both:          final coverage for the stroke = o · (1 − Π_i (1 − f·m_i))
```

Consequences worth spelling out because they are the observable behaviours users check:

- **Opacity 100, Flow 20**: one pass ≈ 20 % where dabs do not overlap, building to ~100 % over a few passes within the same drag. Airbrush-like layering without airbrush.
- **Opacity 20, Flow 100**: one pass = 20 %, flat, everywhere, regardless of how many times you cross yourself in that drag. This is the "even wash" configuration and it only works because of §2.7.
- **Opacity 20, Flow 20**: the stroke builds toward 20 % and stops there.
- **Airbrush on, held still**: coverage builds toward `o`, then stops. It does *not* run away to 100 %. (Krita's "build-up" mode means something different — it *does* accumulate past opacity. We implement Photoshop's semantics and note the terminology collision.)

Airbrush emission rate: **60 dabs/s while stationary**, fixed, with Flow controlling per-dab alpha as always. Photoshop's actual rate is not published; a fixed rate with flow-controlled alpha reproduces the observable behaviour and has one fewer magic number. **[INFERRED]**

The **Pencil** has no Flow and no Airbrush ([R5 §1](../research/R5-photoshop-features-ui.md)): it is `f = 1`, `h_eff` aliased, and Opacity still applies through the accumulator.

### 2.9 Dynamics

Every Photoshop Brush Settings control maps to one **parameter** driven by one **sensor** through one **response curve**. Building this as a single abstraction — Krita calls it a sensor; we keep the name — is why the thirteen Brush Settings sections are not thirteen implementations.

```ts
type SensorSource =
  | 'off'          // constant 1                    | 'fade'      // 1→0 over fadeSteps DABS
  | 'pressure'     // NaN → falls back to 'off'     | 'penTilt'   // tiltMag
  | 'tiltDirection'// azimuth mapped 0..1 over 2π   | 'rotation'  // twist
  | 'stylusWheel'  // UNAVAILABLE on Windows Ink §6.3| 'velocity' // |v| / vMax
  | 'initialDirection' | 'direction' | 'distance' | 'random';

interface Sensor  { source: SensorSource; invert: boolean;
                    curve: ResponseCurve;   // monotone cubic Hermite, 2–16 pts → 256-entry LUT
                    fadeSteps?: number }    // in DABS, not pixels — a real gotcha
interface Binding { base: number;           // the options-bar / panel value
                    minFraction: number;    // "Minimum Diameter", "Minimum Roundness", …
                    sensor: Sensor;
                    jitter: number }        // 0..1, symmetric, applied after the sensor
```

Evaluation, once per dab, for every bound parameter:

```
s      = sensorValue()                                  // 0..1, NaN → 1 if source unsupported
c      = curve.lut[ round(255 · (invert ? 1−s : s)) ] / 255
scaled = base · ( minFraction + (1 − minFraction) · c )
value  = scaled · ( 1 + jitter · (2·rand01(strokeSeed, dabIndex, paramId) − 1) )
```

The PRNG is **xoshiro128++ seeded from `(strokeSeed, dabIndex, paramId)`**, not a global RNG. This makes a stroke bit-reproducible, which is required for undo/redo to give the same pixels and for Actions replay to be deterministic. A global RNG here is a subtle bug that only shows up in the history panel.

**Response curve UI.** The same widget and the same evaluator as Curves ([04 §8.1](04-Document-Model.md)): monotone cubic Hermite (Fritsch–Carlson tangent limiting) through 2–16 control points, baked to a 256-entry `u8` LUT when the curve changes. One implementation, two consumers.

#### The thirteen sections

| Section | Parameters and their bindings | Notes |
|---|---|---|
| **Brush Tip Shape** | `size` (px), `hardness`, `roundness`, `angle`, `spacing`, `flipX`, `flipY` | Not dynamic; these are the base values every binding scales. Live stroke preview strip in the panel. |
| **Shape Dynamics** | Size (sensor + `minDiameter` + jitter), Angle (sensor + jitter; `+ direction` and `+ initialDirection` are the two that make ribbon brushes work), Roundness (sensor + `minRoundness` + jitter), Flip X/Y jitter | The control-source enum is shared by every section below. |
| **Scattering** | `scatter` (0–1000 %), `bothAxes` bool, `count` (1–16), `countJitter` | Per dab, offset by `d ⊥ direction` (and `∥` too when Both Axes) with `d = scatter/100 · D · (2·rand−1)`. `count` dabs are emitted at one path position, each with independent scatter and independent per-dab jitters. All `count` dabs write into the **same** `S`, so they do not double-darken. |
| **Texture** | pattern, `scale`, `brightness`, `contrast`, `invert`, `textureEachTip`, blend `mode`, `depth`, `minDepth`, `depthJitter` | Sample the pattern in **document space** (not dab space) so the texture stays registered as the stroke moves — this is the whole point. `m ← blend(m, texture(p), mode) · depth + m · (1 − depth)`. `textureEachTip` off = the texture modulates the *stroke*, applied at composite time to `S`; on = it modulates each dab's mask, which is more expensive and looks grainier. |
| **Dual Brush** | second tip + its own `size/spacing/scatter/count`, and a blend `mode` | The secondary dab's mask is combined with the primary's: `m = blend(m₁, m₂, mode)` where `m₂` is generated at the secondary tip's spacing along the same path. Both go through the same cache with different keys. |
| **Colour Dynamics** | foreground/background jitter, hue/saturation/brightness jitter, purity, **Apply Per Tip** | Per-dab colour → forces §2.7's general (RGB+S) form. `Apply Per Tip` off = evaluate once per *stroke*, which is a genuinely different behaviour and not a detail ([doc 01 §4.1](01-Feature-Inventory-and-Prioritization.md)). Jitter in HSB, converted to the document's working space before accumulation. |
| **Transfer** | Opacity (sensor + min + jitter), Flow (sensor + min + jitter), Wetness, Mix | Opacity here modulates *`o`* per dab — which is not expressible in the single-composite model. Resolution: a per-dab opacity multiplier is folded into `f` (`f' = f · o_dab / o_stroke`), which is exact when `o_dab ≤ o_stroke` and clamped otherwise. **[INFERRED]** that this matches Photoshop; the alternative (segmenting the stroke into constant-opacity runs and compositing each) is exact but produces seams at run boundaries and is rejected. |
| **Brush Pose** | `tiltX`, `tiltY`, `rotation`, `pressure` overrides + "Override" toggles | Substitutes fixed values into `Dynamics` before sensor evaluation. Cheap, and it is the accessibility story for users without a tablet. |
| **Noise** | on/off | Adds per-pixel noise to the dab's *soft edge only*: `m ← m · (1 − k·n(x,y)·(1 − m))` — weighting by `(1−m)` confines it to the falloff band, which is what "adds noise to the soft edges" means. `n` from the blue-noise tile (§4.8). |
| **Wet Edges** | on/off | Concentrates coverage at the stroke rim: applied to `S` at composite time, `S' = S·(1−w) + w·(1 − S)·k` — a simple rim-detect via `S − blur(S)`. Cheap and approximate; a real watercolour needs a fluid model and is out of scope. |
| **Build-up (Airbrush)** | on/off | §2.8, §2.13. |
| **Smoothing** | 0–100, Pulled String Mode, Stroke Catch-up, Catch-up on Stroke End, Adjust for Zoom | §2.4. |
| **Protect Texture** | on/off | Forces all textured brushes to share one pattern and scale — a *global* preference that overrides each preset's texture. Trivial; a lookup indirection. |

Two cross-cutting rules: **(a)** all `count` dabs from Scattering, all symmetry images (§2.11), and both Dual Brush tips accumulate into one `S`, so overlaps never double-darken; **(b)** any section whose sensor resolves to an unsupported source (Stylus Wheel on Windows Ink) is greyed out in the panel with an explanatory tooltip, never silently returning a constant (§6.3).

### 2.10 Wet and mixing brushes

The Mixer Brush is a second, stateful paint model on top of the dab engine ([doc 01 §4.2](01-Feature-Inventory-and-Prioritization.md): Diff 4, MoSCoW C, Phase 6). Photopea has nothing equivalent ([R5 §6.2](../research/R5-photoshop-features-ui.md)).

**State.** A **reservoir** `R` — a `FixedBuffer<Rgba16>` the size of the largest dab, not a single colour. A single-colour reservoir cannot smear a gradient, which is the thing the tool is for.

**Controls.** Wet `w` (how much canvas colour the brush picks up), Load `l` (how much paint is in the brush at stroke start), Mix `x` (the ratio of canvas to reservoir in what is deposited), Flow `f` (deposit rate). Photoshop ships preset combos ("Dry", "Moist", "Wet, Light Mix", …) which are just named `(w,l,x,f)` tuples.

**Per dab, sequentially:**

```
A       = layer content under the dab, aligned to the dab's grid          // FixedBuffer<Rgba16>
C_dep   = lerp(R, A, x)                                                   // Mix: canvas share of deposit
L       ← srcOver(L, C_dep, α = f · m · w)                                // deposit
R       ← lerp(R, A, w · pickupRate)                                      // recharge from canvas
```

with `pickupRate` a fixed 0.5 **[INFERRED]**. At stroke start: **Auto-Load** sets `R ← lerp(R, foreground, l)`; **Auto-Clean** sets `R ← foreground` (or empty, for "Clean" presets). `Sample All Layers` makes `A` come from the composite while writes still go to the active layer.

**Honest difficulty verdict.** The maths above is a weekend. The cost is everywhere else:

1. It is **sequential** (§2.7), so it forfeits the accumulator, the stroke-level composite, dab batching, and any hope of parallelizing a stroke across workers.
2. It reads the layer per dab, so the read must see the writes of the previous dab — meaning no double-buffering and no deferred flush. On a tiled store this is a read-modify-write of the touched tiles per dab, and at 200 dabs/s on a 300 px brush that is ~18 M pixel round-trips per second through COW-checked tile access.
3. Its preview cannot be "colourize `S`"; it must be an actual per-dab render into the preview buffer, which is the full cost again.
4. The reservoir makes the stroke **path-order dependent**, so a stroke cannot be replayed backwards, and `Edit > Fade`-style re-parameterization is impossible.

Verdict: Diff 4 is right, Phase 6 is right, and it should be built *after* Smudge (§4.9), which is the same machinery with a simpler colour model and therefore the correct place to prove the sequential path.

### 2.11 Symmetry / mirror painting

Photoshop offers Vertical, Horizontal, Dual Axis, Diagonal, Wavy, Circle, Spiral, Parallel Lines, Radial and Mandala ([R5 §1](../research/R5-photoshop-features-ui.md)). Implementation rule, from [doc 01 §4.1](01-Feature-Inventory-and-Prioritization.md): **transform the dab positions, not the canvas.**

For a symmetry with `k` images defined by affine matrices `M₁ … M_k` (with `M₁ = I`), each emitted dab at `p` with angle `θ` produces `k` dabs:

```
p_j = M_j · p
θ_j = θ + rot(M_j)
flipX_j = flipX XOR (det(M_j) < 0)      // mirrored images must mirror the tip too
```

| Mode | Matrices |
|---|---|
| Vertical / Horizontal | `{I, reflect about the axis}` |
| Dual Axis | `{I, reflect_x, reflect_y, rot180}` |
| Diagonal | `{I, reflect about a 45° line through the origin}` |
| Radial (N) | `M_j = T(c)·R(2πj/N)·T(−c)`, `j = 0..N−1` |
| Mandala (N) | Radial(N) ∪ Radial(N)·reflect — 2N images |
| Parallel Lines (n, spacing d) | `M_j = T(j·d·n̂)` |
| Wavy / Circle / Spiral | Non-affine: the symmetry is a *path* the stroke is repeated along, with the dab position mapped through the path's local frame. Deferred to Phase 3+ with the affine modes shipping first. |

All `k` dabs write into the **same** `S` buffer. This falls out of §2.7 and it is what makes the axis of symmetry clean: two mirrored strokes meeting at the axis produce coverage `max`-like rather than doubling, so there is no bright seam. Per-dab compositing shows that seam and there is no clean way to remove it.

The symmetry origin and axes are a per-document, per-view overlay object with draggable handles, persisted in the document (they are creative state, not preferences).

### 2.12 Performance

**The scenario:** 240 Hz pen input, 4K canvas (3840 × 2160), Windows desktop, one document.

**Dab rate.** Dab emission is distance-based, so the rate is `v / step` where `step = spacing · D`:

| Brush | Spacing | Step | Stroke speed | Dabs/s | Mask px/dab | **Mask px/s** |
|---|---|---|---|---|---|---|
| 8 px hard | 25 % | 2 px | 2 000 px/s | 1 000 | 64 | 0.06 M |
| 40 px soft | 25 % | 10 px | 2 000 px/s | 200 | 1 600 | 0.32 M |
| 300 px soft | 10 % | 30 px | 2 000 px/s | 67 | 90 000 | 6.0 M |
| 1 000 px soft | 1 % | 10 px | 2 000 px/s | 200 | 1 000 000 | **200 M** |
| 1 000 px soft | 25 % | 250 px | 2 000 px/s | 8 | 1 000 000 | 8 M |

The pathological row is a 1 000 px brush at 1 % spacing. Note that dab *count* falls as brushes grow (bigger step), so the product is bounded far better than intuition suggests — but 200 Mpx/s of mask generation plus 200 Mpx/s of accumulation is the number to design against.

**Costs, per pixel** (wasm SIMD128, u16 lanes, 8 px/vector) **[INFERRED — must be measured; these are the Phase 2 benchmark's targets, not measurements]**:

| Operation | Cost |
|---|---|
| Procedural mask generation (rotate, normalize, `sqrt`, smoothstep) | ~14 cycles/px scalar, ~3 cycles/px SIMD → **~1.0 Gpx/s/core** |
| Accumulate `S ← S + f·m·(1−S)` (u16, 3 mul + 1 sub + 1 add, saturating) | ~0.6 cycles/px SIMD, memory-bound at ~**2.5 Gpx/s/core** for an L2-resident buffer |
| Accumulate with RGB (4 channels) | ~**0.9 Gpx/s/core** |
| Final composite `L ← blend(L, C, o·S)` over the dirty region, Normal | ~**1.5 Gpx/s/core**, once per stroke |

So the pathological stroke needs 200 M/1.0 G = **20 % of a core** for mask generation and 200 M/2.5 G = **8 %** for accumulation — *if the mask is not cached*. With the cache (§2.6) mask generation collapses to near zero for a constant-parameter stroke, and the 1 MiB mask is exactly at the "never cache" ceiling, so the honest number for the worst case is the uncached one. **~30 % of one worker core in the worst realistic case** is an acceptable budget.

**Per-frame budget** (at 120 Hz rAF, 8.3 ms):

| Stage | Budget |
|---|---|
| Input pipeline S0–S6 (§1.4) | 0.5 ms |
| Spline + dab walk (§2.2, §2.3) | 0.3 ms |
| Mask generation + accumulation (§2.5, §2.7) | **4.0 ms** |
| Preview composite of the newly-dirty region (§1.8) | 2.0 ms |
| Overlay draw (brush ring, leash) | 0.5 ms |
| Slack | 1.0 ms |

Enforcement: the dab walk is chunked. If a frame's dab batch exceeds the 4 ms budget, the remainder is deferred to the next frame with `residual` preserved — the stroke lags but never drops dabs and never changes shape. This is GIMP's `GimpChunkIterator` idea applied to the brush ([R1 §5](../research/R1-photopea-gimp-krita.md) cross-cutting recommendation 3).

#### GPU vs CPU dab compositing — the recommendation

**Recommendation: CPU for dab generation and accumulation; GPU for display, for the preview composite, and for the final stroke composite.**

Reasoning, in order of weight:

1. **The authoritative pixels are CPU-side.** The tile store is the document ([04 §5](04-Document-Model.md)); the GPU holds a derived, evictable copy. A GPU-resident stroke buffer must be read back to become authoritative, and **WebGPU readback is asynchronous only** — Figma hit exactly this and built "a dynamic fallback system" ([R1 §4](../research/R1-photopea-gimp-krita.md)). An async readback per stroke commit is survivable; one in the undo path is not.
2. **Spine C7 requires a WebGL2 fallback for every compute path.** No compute shaders in WebGL2, so a GPU dab path needs a fragment-shader implementation *plus* the CPU path anyway for blocklisted drivers and Linux — two implementations of the hardest inner loop in the product, for a workload that is 30 % of a core.
3. **The work is small and the round-trip is not.** 4 ms of CPU per frame against per-dispatch overhead in tens of microseconds plus a mask upload; at 1 000 dabs/s the dispatch overhead alone rivals the work.
4. **Krita, the fastest brush engine in the survey, is CPU-only for dabs**, using the GPU for canvas display and Instant Preview only ([R1 §3.8](../research/R1-photopea-gimp-krita.md)). A strong prior.

**What does go to the GPU:** the preview composite and the final stroke composite are plain per-tile blend passes over `S` — exactly what the compositor already does for every layer, with no new shader and no readback (the result is re-uploaded from the CPU tiles on commit anyway).

**The escalation path, if measurement disagrees:** move *mask generation only* to the GPU with a persistent staging texture and keep accumulation on the CPU, since mask generation is the compute-bound half and the mask is write-only from the GPU's perspective. Recorded as OQ-06-04.

### 2.13 The airbrush timer

Build-up requires a dab source that is not the pointer ([doc 01 §4.1](01-Feature-Inventory-and-Prioritization.md): "the brush engine cannot be purely event-driven. Design for it early."). The engine therefore has two dab sources feeding one walk:

```
on frame (rAF), while the pointer is down and airbrush is on:
    if (pointer has not moved since the last frame)
        n = floor( elapsed_ms · rate / 1000 )      // rate = 60 dabs/s
        emit n dabs at the current position, each advancing dab_index
```

Rules: the timer is driven by `onFrame`, not by `setInterval`, so it is throttled with the rest of the app and cannot run away in a background window ([R4 §8](../research/R4-electron-gpu-constraints.md) on `backgroundThrottling`). Timer dabs advance `dabIndex` so the per-dab PRNG and the `fade` sensor keep progressing — an airbrush held still with Fade bound to size will taper, which is correct. The timer stops at `pointerup` and does not run during `Cancelled`.

---

## 3. The selection system

### 3.1 Representation

**Canonical form: an 8-bit coverage mask, tiled per [04 §5](04-Document-Model.md), plus an optional source path.**

```ts
interface Selection {
  readonly mask: TileStoreId;            // 1-channel u8. 0 = unselected, 255 = fully selected.
                                         // Sparse: an absent tile reads 0 (04 §5.2).
  readonly bounds: DocRect;              // tile-aligned extent (04 §2.4 "layer bounds" semantics)
  readonly tightBounds: DocRect | null;  // exact bbox of coverage > 0; null = empty. Cached.
  readonly sourcePath?: PathData;        // present when the selection came from geometry
  readonly sourcePathValid: boolean;     // false the moment any raster op writes to `mask`
}
```

**Justification.**

- **Not a 1-bit bitmask.** Photoshop's selections are genuinely fractional: feather, Colour Range and anti-aliasing all produce partial coverage, and the marching ants at the 50 % contour are a *lie about a fractional mask* ([R5 §8](../research/R5-photoshop-features-ui.md), [doc 01 §3](01-Feature-Inventory-and-Prioritization.md)). A bitmask cannot express any of it.
- **Not a path.** A path cannot express a magic wand, Colour Range, a painted Quick Mask, or a matted hair edge. Path-only selection is the Excalidraw/tldraw model and it does not survive contact with photography ([R1 §5](../research/R1-photopea-gimp-krita.md) verdict 5).
- **8-bit, not 16.** PSD stores selections as 8-bit alpha channels, so 8-bit round-trips losslessly and 16-bit would be a superset PSD cannot carry. The cost is quantization in very large feathers (a 250 px feather has ~1 level per pixel); mitigated by doing Modify ops' *internal* arithmetic at u16 and rounding once (§3.10), exactly as §2.7 does.
- **Tiled, in the same store as everything else.** Reusing the tile engine means COW, tile-granular undo, mipmaps, LRU eviction and scratch paging come for free, and feather/grow/contract become ordinary filters rather than a parallel code path ([R1 §5](../research/R1-photopea-gimp-krita.md)).
- **The optional path is not redundant.** It buys three things a mask cannot: (i) lossless `Transform Selection` (§3.13) — re-rasterize instead of resampling; (ii) exact `Make Work Path` instead of contour-tracing an approximation; (iii) seam-free boolean combination of two geometric selections (§3.3). It is invalidated by any raster write and never resurrected.

**In-progress vs committed — where the boundary is.** Settled 2026-08-06 by **ADR-034**, which resolved [OQ-04-09](04-Document-Model.md) and [OQ-03-15](03-Architecture-Overview.md): the concept splits, and this section owns the seam.

| | In-progress (live) selection | Committed selection |
|---|---|---|
| **What it is** | The marquee rect being dragged, the lasso polyline mid-draw, the Magnetic Lasso's un-anchored backtrack, the Quick Selection stroke before release, the Colour Range dialog's live preview, the Select-and-Mask workspace's working mask before OK | The `Selection` above — `mask`, `bounds`, `tightBounds`, `sourcePath` |
| **Where it lives** | **Session state** (`03` §7), in the tool's own machine (§1.5) and its preview buffer / `FixedBuffer` (§1.9). Never in `Document`, never in the undo log | **`Document.selection`** (`04` §3.2) — document data: tiled, COW, undoable, saved to `.psy` and to PSD as an alpha channel |
| **Rendered by** | The overlay (imperative 2D, `02` §7) — geometry only, no document mutation | The compositor and the marching-ants generator, from the committed mask |

**Commit happens at exactly one point per tool, and it is the only point at which anything crosses into the document:**

| Tool | Commit trigger |
|---|---|
| Rectangular / Elliptical / Single Row / Column (§3.4) | `pointerup` — including the Fixed Size click |
| Lasso (§3.5) | `pointerup` (path auto-closed) |
| Polygonal Lasso (§3.5) | Double-click, `Enter`, or click on the first vertex |
| Magnetic Lasso (§3.5) | Close (double-click / `Enter` / first-vertex click). **Anchors placed mid-draw are not commits** — they are live-wire state |
| Magic Wand (§3.6) | `pointerup` on the seed click |
| Quick Selection (§3.7) | `pointerup` at the end of the stroke, not per `pointermove` |
| Colour Range (§3.8) / Select and Mask (§3.12) | Dialog / workspace **OK** |
| Object Selection, Select Subject, Select Sky (§3.9) | Model result accepted |
| Modify ops (§3.10), booleans (§3.3), Transform Selection (§3.13) | Their own commit — `Enter` for Transform Selection, immediately for menu-driven Modify |
| Quick Mask (§3.11) | Exiting Quick Mask mode |

**What crosses.** Exactly one `Selection` value: the rasterized coverage mask, already feathered and already combined with the previous selection under the latched combine mode (§1.6, §3.3), plus `sourcePath` when the selection came from geometry. It arrives as **one** command producing **one** history entry (§1.7, `03` §9.3) — never one per `pointermove`. Everything the tool accumulated to get there is dropped.

**`Esc` before commit** discards the in-progress state and leaves `Document.selection` untouched, which is only possible because the two are separate; there is nothing to undo because nothing was committed.

### 3.2 Bounds, emptiness, and the four global commands

`Document.selection: Selection | null`. **`null` ≠ empty**, and conflating them is a bug users notice immediately:

| State | Meaning | Effect on a filter / fill / brush |
|---|---|---|
| `null` (no selection) | The whole layer is the target | Operates on the entire layer |
| `tightBounds !== null` | A real selection | Clipped to coverage, weighted by coverage |
| `tightBounds === null` (empty) | **Not reachable.** Any op that would produce an all-zero mask collapses it to `null` and reports *"No pixels are selected"* in the status bar | — |

Photoshop's equivalent warning is *"No pixels are more than 50 % selected"* when the mask exists but is everywhere below 0.5 — that is a *different* condition (the selection is real but the ants cannot be drawn) and gets its own non-modal notice, not a collapse.

| Command | Shortcut | Behaviour |
|---|---|---|
| Select All | `Ctrl/⌘+A` | `mask = 255` over the canvas rect; `sourcePath` = the canvas rectangle. Bounded by the **canvas**, not by layer bounds. |
| Deselect | `Ctrl/⌘+D` | `selection ← null`, previous stored in `lastSelection`. |
| Reselect | `Shift+Ctrl/⌘+D` | Restore `lastSelection`. Free: COW means the discarded mask's tiles were never copied. |
| Inverse | `Shift+Ctrl/⌘+I` | `m ← 255 − m` **over the canvas rect only**. Outside the canvas the result is 0, not 255. Getting this wrong makes Inverse select the infinite plane. |

Arrow keys with a selection tool active move the **marquee**, not the pixels: 1 px, 10 px with `Shift`. This is `sourcePath`-preserving when a path exists (a translation), and a mask translation otherwise. Users rely on the distinction ([doc 01 §3](01-Feature-Inventory-and-Prioritization.md)).

### 3.3 Boolean operations with anti-aliased coverage

Five modes: **New, Add, Subtract, Intersect, Exclude**. Exclude is Photopea's addition, which Photoshop lacks, and is adopted as a cheap genuine improvement ([R5 §6.1](../research/R5-photoshop-features-ui.md)).

The operands are fractional, so "min/max" is a choice that needs defending, not a default. We use the **Zadeh fuzzy operators**:

```
New:        r = b
Add:        r = max(a, b)
Subtract:   r = min(a, 1 − b)
Intersect:  r = min(a, b)
Exclude:    r = |a − b|
```

**Why not the probabilistic operators** (`a+b−ab`, `a·b`)? Because they are not idempotent, and idempotence is the property users actually depend on: adding the same selection twice must not change it, and intersecting a selection with itself must not soften its edge. With probabilistic union, `a = b = 0.5` gives 0.75 — so re-adding a selection creeps its soft edge outward every time, and a user who taps Add twice gets a different result than one who taps it once.

**What min/max gets wrong, stated plainly.** Two abutting anti-aliased shapes that share an edge — the left half and the right half of a circle — should union to a seamless circle: at a pixel on the shared edge each covers 0.5 of the pixel *in disjoint sub-areas*, so the true union coverage is 1.0, and `max` gives 0.5. The result is a faint 1-px seam.

**The mitigation, and what the `sourcePath` is for.** When both operands carry a valid `sourcePath`, the combination is performed on the **geometry** — the paths are booleaned and the *result* is rasterized once — so the seam cannot occur. Marquee-on-marquee, path-on-marquee and shape-on-path combinations therefore take the exact route; only combinations involving a raster-origin selection (wand, colour range, painted quick mask) fall back to the fuzzy operators, and for those the operands' edges are genuinely independent so the seam is not a meaningful error.

Subtract's form is `min(a, 1−b)` for consistency with the family (`A \ B = A ∩ ¬B`). The alternatives `a·(1−b)` and `max(0, a−b)` all agree when `b ∈ {0,1}` and differ only where both operands are fractional at the same pixel. Which one Photoshop uses is **[UNVERIFIED]**; resolution path is a golden-image test with two overlapping 20 px-feathered ellipses (OQ-06-05).

Bounds after a boolean: `Add` unions, `Intersect` intersects, `Subtract` keeps `a.bounds` and re-tightens, `Exclude` unions. `tightBounds` is recomputed lazily.

### 3.4 Marquee tools

| Tool | Shortcut | Coverage rule |
|---|---|---|
| Rectangular | `M` | Binary. **Anti-alias is disabled** (matching Photoshop, [R5 §1](../research/R5-photoshop-features-ui.md)): each edge is rounded to the nearest integer document coordinate and coverage is 0 or 255. |
| Elliptical | `Shift+M` | Analytic area coverage, anti-alias enabled by default. |
| Single Row / Column | — | Exactly 1 px, no AA, no modifiers, click-only (no drag). |

**Ellipse rasterization.** For each pixel row `j`, take 16 sub-scanlines `y_k = j + (k+0.5)/16`. For each, solve the ellipse boundary in closed form:

```
x_{0,1} = cx ∓ a·sqrt( 1 − ((y_k − cy)/b)² )        (empty if |y_k − cy| > b)
```

and add that sub-scanline's exact horizontal coverage into the row's accumulator — full pixels get `1/16`, the two partial end pixels get their exact fractional overlap. Maximum error is bounded by the vertical sampling at `1/32` of a pixel and it is exact in `x`, which is the axis where a near-horizontal ellipse edge has the most sub-pixel structure. Cost is `O(height × 16)` boundary solves, not `O(area × 256)` supersamples.

**Modifiers and state machine deltas** (against §1.5):

- `Shift` during drag: constrain to square/circle, anchored so the *drag origin corner* stays fixed.
- `Alt` during drag: draw from centre. Combines with `Shift`.
- `Space` during drag: reposition — the rect's size is frozen and its origin follows the pointer delta. Released, drawing resumes from the new origin. This is why §1.3 has the spacebar exception.
- **Style: Normal / Fixed Ratio / Fixed Size.** Fixed Ratio constrains `h = w/ratio` from the drag; Fixed Size ignores the drag extent entirely and places a fixed W×H rect whose corner follows the pointer, committing on `pointerup`.
- **Feather at creation:** the rasterized shape is fed straight to §3.10's feather before combination. Feathering *before* the boolean is what Photoshop does and it matters: feather-then-add and add-then-feather differ at the junction.
- Combine mode is latched at `pointerdown` (§1.6).

### 3.5 Lasso, Polygonal Lasso, Magnetic Lasso

**Lasso** `L`: accumulate the raw (unstabilized — §1.4 S4 excludes it) pointer path; on `pointerup`, close it with a straight segment to the start and rasterize with the same scanline coverage routine as the ellipse, using the **nonzero** fill rule. `Alt`-drag mid-lasso temporarily switches to Polygonal (click-to-place); releasing `Alt` returns to freehand — this is Photoshop's behaviour and it is what makes the Lasso usable for mixed organic/straight boundaries.

**Polygonal Lasso**: click places a vertex; `Shift` constrains the new segment to 45°; `Backspace`/`Delete` removes the last vertex; double-click, `Enter`, or a click on the first vertex closes; `Esc` cancels.

**Magnetic Lasso** — the interesting one. Options: **Width** `W` (1–256 px, the search corridor half-width), **Contrast** `K` (1–100 %, the edge threshold), **Frequency** `F` (0–100, automatic anchor density), and a pen-pressure toggle that maps pressure inversely to `W`.

It is a live-wire / Intelligent Scissors tracker (Mortensen & Barrett). The algorithm:

1. **Edge map**, computed once per stroke over the sampled source (composite or active layer), at a 1/2-resolution proxy when the canvas exceeds 8 MP:

   ```
   G(p)    = max over channels of |∇I_c(p)|        (Scharr 3×3; better rotational symmetry than Sobel)
   G'(p)   = G(p) / max(G over the corridor)        (local normalization; recomputed per anchor)
   G''(p)  = G'(p) < K/100 ? 0 : G'(p)              (Contrast: below-threshold edges do not attract)
   ```

2. **Local cost** at pixel `p`, entering from neighbour `q`:

   ```
   C(q→p) = w_E·(1 − G''(p))
          + w_D·(1 − |n̂(p) · d̂(q,p)|)              (gradient-direction term: prefer travelling
                                                     ALONG an edge, not across it)
          + w_L·|p − q|                              (length term: 1 or √2)
          + w_R·dist(p, corridor axis)/W             (corridor term: prefer the direct route)

   defaults:  w_E = 0.43, w_D = 0.43, w_L = 0.14, w_R = 0.20     [INFERRED — tuned by feel;
                                                                  the first three are Mortensen–Barrett's]
   ```

   `n̂(p)` is the unit gradient normal rotated 90° (i.e. the edge tangent); `d̂` the unit step direction.

3. **Search**: Dijkstra from the last committed anchor `A` over the 8-connected pixel graph restricted to the corridor (the `W`-radius band around the polyline `A → pointer`). The cost-to-`A` field is **independent of the pointer**, so it is computed once per anchor and each `pointermove` is an `O(path length)` backtrack from the pointer through the predecessor field — not a re-search. That is the live-wire trick and it is what makes the tool interactive; a naive per-move Dijkstra is 30–100 ms on a 4K image and feels broken.

4. **Anchor placement.** Automatic when the backtracked path length since `A` exceeds `L_F = clamp(400/(F+1), 4, 400)` doc px **[INFERRED]** — higher Frequency, shorter spacing — *and* the first `L_F` px of the path have been stable across 3 consecutive moves (so an anchor is never committed onto a path the user is still steering). Manual anchor on click. `Backspace`/`Delete` removes the last anchor and re-roots the Dijkstra at its predecessor. Double-click / `Enter` closes; `Esc` cancels.

5. **Cost control.** The corridor is bounded (`W ≤ 256`), so each re-root is `O(W · pathlen)` and runs in a worker; if a re-root exceeds 8 ms the tool falls back to a straight segment for that anchor and retries, rather than stalling. Difficulty 3, Phase 3, matching doc 01 — and doc 01's note stands: *"the parameter semantics are undocumented and must be tuned by feel."*

### 3.6 Magic Wand

Options: **Tolerance** `T` (0–255), **Anti-alias**, **Contiguous**, **Sample All Layers**, **Sample Size** (shared with the Eyedropper, §4.3).

**Tolerance metric.** Photoshop's tolerance is a per-channel distance, not a perceptual one ([doc 01 §3](01-Feature-Inventory-and-Prioritization.md)). We define:

```
d(I, S) = max over the document's colour channels of |I_c − S_c|          (Chebyshev / L∞, 8-bit units)
match ⟺ d ≤ T
```

Alpha is **not** a channel in the metric; a fully transparent pixel never matches a coloured seed and vice versa (a separate `d_α ≤ T` term, ANDed). In Lab and CMYK documents the metric is over that mode's channels, scaled to 0–255, not converted to RGB. **[INFERRED]** on the exact Photoshop match; resolution path is a golden test against a synthetic per-channel ramp (OQ-06-06).

**Seed colour** is the average over the Sample Size box (Point, 3×3, 5×5, 11×11, 31×31, 51×51, 101×101).

**Contiguous** = 4-connected flood fill from the seed. 4-connectivity, not 8: 8-connectivity leaks through single-pixel diagonal gaps, which on JPEG artefacts is constant. **[INFERRED]** that Photoshop uses 4. **Off** = threshold the whole canvas, which is the `Select > Similar` operation with a click seed.

**Flood fill over a tiled store.** A span-based (Smith) scanline fill with an explicit work queue of `(tile, entry spans)`, so tiles are visited at most a few times and the whole canvas is never materialized. It runs as a cancellable core job with progress; a tolerance-255 click on a photograph touches every tile and must not freeze the UI.

**Anti-aliasing the result edge.** The match test is binary, so AA must be produced geometrically, and only at the boundary:

1. Run the binary fill.
2. Dilate the result by 1 px to get a **boundary band** (typically 0.1 % of the canvas).
3. Within the band only, evaluate the match test at 4×4 sub-samples per pixel (sampling the source with bilinear interpolation) and average.

`O(boundary)`, not `O(area)`, and it produces a genuine sub-pixel coverage estimate rather than a blur of the binary edge.

**Sample All Layers** samples the composited stack; the resulting selection is document-level regardless.

### 3.7 Quick Selection

**The honest algorithm class:** interactive foreground/background segmentation seeded by a brush — graph cut, geodesic distance, or region growing on a gradient map. Photoshop's is not published. Doc 01 rates it Diff 4 / S / Phase 3 and notes *"the interactive constraint is what makes it Diff 4"*, which is exactly right: any of these algorithms is a week; making it respond within 50 ms of every brush move on a 4K image is the work.

**Phased plan.**

| Phase | Approach | Detail |
|---|---|---|
| **v1 — Phase 3** | **Smart flood fill** (geodesic region growing on a barrier map) | Precompute `B = 1 + λ·G` where `G` is the normalized Scharr gradient magnitude (λ ≈ 12). The brush footprint seeds a multi-source Dijkstra / Image Foresting Transform over `B`; a pixel joins the selection when its geodesic cost from any seed is below a threshold derived from the brush size. Edges are high-cost, so growth stops at them. Add/Subtract re-run with the seed set unioned/removed, incrementally (the IFT supports differential updates, so a brush move is `O(affected region)`). Runs at 4K in a worker in ~10–30 ms per move on the boundary band. |
| **v2 — Phase 5+** | **Graph cut on superpixels** | SLIC superpixels (~2 000 for a 4K image), foreground/background colour GMMs (5 components each) fit to the brushed seeds, pairwise term `exp(−β‖I_p − I_q‖²)/dist(p,q)` with `β = (2·⟨‖I_p−I_q‖²⟩)⁻¹`, solved with Boykov–Kolmogorov max-flow. On 2 000 nodes this is sub-millisecond, so it is genuinely interactive; on raw 8 M pixels it is not, which is why the superpixel step is not optional. Superpixel boundaries then get the v1 pixel-level refinement in a 3-px band. |
| **Enhance Edge** | Run §3.12's matting on the result's boundary band | Same code path as Refine Edge. |

Both versions are pure CPU, satisfying Spine C7 without a fallback.

### 3.8 Colour Range

Produces a genuinely fractional mask — a good early proof that the 8-bit selection model works ([doc 01 §3](01-Feature-Inventory-and-Prioritization.md)). Diff 3 / M / Phase 3.

```
Given sampled colours  {S₁ … S_n}  (eyedropper +/− adds and removes),
     Fuzziness F ∈ [0, 200],
     optional Localized Colour Clusters with Range R ∈ [0, 100] (% of canvas diagonal):

d(p)      = min over i of  max over channels |I_c(p) − S_{i,c}|      // same metric as §3.6
cov_c(p)  = clamp( 1 − d(p) / (F · 255/200), 0, 1 )                  // linear ramp; F=200 ⇒ everything

if localized:
    r(p)     = min over i of  |p − pos(S_i)|                          // distance to the nearest sample
    cov_s(p) = clamp( 1 − r(p) / (R/100 · diag), 0, 1 )
    cov(p)   = cov_c(p) · cov_s(p)
else
    cov(p)   = cov_c(p)

mask = round(255 · (invert ? 1 − cov : cov))
```

The linear ramp is **[INFERRED]** — Adobe's fuzziness response is not published, but Colour Range visibly produces smooth gradients rather than a hard threshold, so the response is continuous, and a linear ramp is the simplest continuous function that reproduces the observed endpoints.

**Presets.** `Reds / Yellows / Greens / Cyans / Blues / Magentas` are 60°-wide hue windows with cosine rolloff, gated on `saturation > 0.1`. `Highlights / Midtones / Shadows` reuse **exactly the same weighting functions as Dodge/Burn's Range control** (§4.10) — one definition, two consumers, because two definitions of "midtones" in one product is a bug waiting to be filed. `Out of Gamut` requires colour management and ships with it. **Skin Tones** uses the classical chroma-plane box in `YCbCr` — `77 ≤ Cb ≤ 127 ∧ 133 ≤ Cr ≤ 173` **[INFERRED]**, softened by Fuzziness as a distance to the box — and *without* the "Detect Faces" checkbox, which needs a face detector and is deferred with the rest of §3.9.

**Preview modes:** None / Grayscale / Black Matte / White Matte / Quick Mask, plus Selection-vs-Image in the dialog's thumbnail. `Shift`-click adds a sample, `Alt`-click removes one.

### 3.9 Object Selection, Select Subject, Select Sky

These need models. Being precise about what, how big, and under what licence — per [doc 01 §11](01-Feature-Inventory-and-Prioritization.md)'s ground rules, and noting that **the research corpus contains no evaluation of ONNX Runtime Web or WebNN**, so every runtime claim here is `[INFERRED]` and must be benchmarked before it is planned against.

| Feature | Model class | Indicative size | Licence posture | Verdict |
|---|---|---|---|---|
| **Object Selection** | Promptable instance segmentation (SAM-class), point/box-prompted | SAM ViT-B ≈ 375 MB fp32 / ~94 MB int8; MobileSAM ≈ 40 MB fp32 / ~10 MB int8 | SAM and MobileSAM weights are Apache-2.0 **[INFERRED — requires a formal licence audit before shipping; weight licences change independently of code licences]** | The **latency** requirement is the hard part, not the model. A hover-triggered segmentation needs the image encoder run once (~1–3 s) and cached, then the mask decoder per hover (~10 ms). That split is what makes it possible at all. |
| **Select Subject** | Salient-object detection (U²-Net class) or SAM with an automatic prompt | U²-Net ≈ 176 MB; U²-Netp ≈ 4.7 MB | Apache-2.0 **[INFERRED]** | Technically feasible with a permissively licensed off-the-shelf model. The blockers are weight licensing, installer size and the iPad memory budget — not the maths. |
| **Select Sky** | Small semantic segmentation — **or a classical heuristic** | 0 MB for the classical version | n/a | **The classical version is a week and worth doing; the model version is not worth the distribution cost.** |

**Runtime.** The plausible path is ONNX Runtime Web with a WebGPU execution provider, which would run in Electron and in a WKWebView shell for the same reason our compositor does; WebNN has narrower availability. Neither is verified for this project. What *is* verified: WebGPU compute is available on Chromium desktop and Safari 26+/WKWebView ([R6 §3.5](../research/R6-cross-platform-strategy.md)), so the substrate exists.

**The iPad problem is arithmetic, not opinion.** Spine C3 caps the iPad working set at ~400 MB. A 100 MB model is a quarter of that budget and it competes *directly* with the tile cache, so on iPad a model-backed selection would evict the document being edited.

**The distribution problem.** Shipping weights means a much larger installer, a licence audit per model *and* per training dataset, a promise to keep serving them, and an update channel — a permanent operational burden on a feature that is not the wedge.

**Phased degradation path** (Phase 6 for everything model-backed, MoSCoW W, Diff 5 — matching doc 01):

1. **v0 (Phases 1–5):** the features do not exist and the UI does **not** show a disabled button for them (P3: never surface a control that cannot work). Object Selection's toolbar slot holds Quick Selection and Magic Wand only.
2. **v1 (Phase 6):** **Select Sky, classical.** Seed from the top 40 % of the frame; score pixels on `(low local texture) ∧ (hue in the blue-cyan-to-grey band OR near-white with high luminance) ∧ (vertical luminance gradient consistency)`; take the largest connected component; refine with §3.7 v2's graph cut and §3.12's matting on the boundary. Works on the ~80 % of images that have an unoccluded sky; fails honestly (reports "no sky detected") on the rest.
3. **v2 (Phase 6+):** **optional model download**, user-initiated, not bundled — which resolves installer size and lets us ship without shipping weights, but does **not** resolve the licence audit or the iPad memory ceiling.
4. **Never:** Sky Replacement (segmentation + matting + colour harmonization + a per-image-licensed sky library — *"not feasible as a solo project at acceptable quality"*), Neural Filters, Generative Fill.

### 3.10 Modify operations

All operate on the mask; all preserve `sourcePath` only for `Transform` (§3.13). Internal arithmetic is u16, rounded to u8 once at the end.

**Expand / Contract by N px.** A naive N-iteration 3×3 dilation produces a diamond (chamfer distance), not a disc, and the difference is obvious at N > 5. Use the exact Euclidean distance transform:

```
1. Binarize at 0.5 → B.
2. φ = signed EDT of B (negative inside), via Felzenszwalb–Huttenlocher:
   two separable 1-D lower-envelope passes, O(n) per axis, exact Euclidean, N-independent cost.
3. Expand:   φ' = φ − N          Contract: φ' = φ + N
4. Re-rasterize with 1-px AA:  cov = clamp(0.5 − φ', 0, 1)
```

Cost is independent of `N`, which matters because Photoshop allows N up to 500. **Honest note:** step 1 binarizes, so Expand/Contract *hardens* a previously feathered edge. Photoshop does the same **[INFERRED]**; golden test is the resolution path. The `Apply effect at canvas bounds` checkbox controls whether the canvas edge counts as a selection boundary (off = the selection is treated as continuing past the edge, so contracting a full-canvas selection does not pull in from the edges).

**Border N** — a band of width `N` centred on the edge, from the same `φ`:

```
cov = clamp( N/2 − |φ| + 0.5, 0, 1 )
```

Photoshop's Border is softer than a hard band (it ramps to zero at both rims); the hard-band form above is ours, and the soft variant is `cov = smoothstep(N/2, 0, |φ|)`. We ship the hard band because it composes predictably with the boolean ops. **[INFERRED]** delta noted.

**Smooth R** — Photoshop's documented behaviour is a majority filter: a pixel is selected if more than half the pixels within radius `R` are selected. The `O(n)` formulation with the same result:

```
cov' = step( 0.5 , G_{σ=R/2} * B )
```

A Gaussian-blur-then-threshold is exactly curvature flow, which provably rounds convex and concave corners at a radius proportional to `R` and removes isolated specks smaller than the kernel — which is what the tool is for. Then a 1-px AA pass from the new `φ`.

**Feather R** — a Gaussian blur on the coverage mask, **without binarizing**:

```
cov' = G_{σ} * cov ,    σ = R/2        [INFERRED — Adobe's radius→σ mapping is not published;
                                        R/2 matches reading "radius" as 2σ, i.e. ~95% of the kernel]
```

Implementation: a true separable Gaussian with a `⌈6σ⌉+1` kernel for `R ≤ 20`; three successive box blurs (Kovesi's integer box radii) for `R > 20`, which approximates a Gaussian to within ~3 % at `O(n)` independent of radius. u16 intermediate: blurring an 8-bit mask at R = 200 bands visibly, for exactly the reason §2.7's accumulator must be u16.

**Feather is not anti-aliasing.** They are routinely confused and they are different in kind:

| | Anti-aliasing | Feather |
|---|---|---|
| What it estimates | The **sub-pixel area coverage** of a geometrically exact edge | A deliberate **spatial blur** of the coverage function |
| Extent | ~1 px, fixed | `2R` px, user-chosen |
| Statement about | Geometry — "the true edge passes 30 % through this pixel" | Intent — "I want this transition to be soft" |
| Removing it | Produces a staircase | Produces a hard (but still AA'd) edge |

They compose: a feathered selection is anti-aliased *and* blurred. At `R ≥ 3` the difference between `AA→feather` and `alias→feather` is invisible; at `R ≤ 1` it is not, which is why the anti-alias checkbox still matters on a feathered marquee.

**Grow / Similar** re-run §3.6's match with the current wand Tolerance, seeded from every pixel already selected — Grow contiguously, Similar globally.

### 3.11 Quick Mask and channel storage

**Quick Mask (`Q`)** is nearly free under this model and disproportionately loved ([doc 01 §3](01-Feature-Inventory-and-Prioritization.md)). Entering the mode does not convert anything: it (a) makes `selection.mask` the active paint target for every painting tool, and (b) renders it as an overlay in the configured colour/opacity/polarity. Leaving recomputes `tightBounds`, invalidates `sourcePath`, and collapses to `null` if empty. Double-clicking the toolbar button opens Quick Mask Options (colour, opacity, and whether the colour indicates masked or selected areas).

Because the mask is an ordinary tile store, painting it uses the ordinary brush engine — including §2.7's accumulator, so painting a Quick Mask at 30 % opacity behaves exactly like painting a layer at 30 % opacity, which is what users expect and what a bespoke selection-painting path would get wrong.

**Save / Load Selection.** `Select > Save Selection…` stores the mask as a named alpha channel ([04 §3.4](04-Document-Model.md)); `Load Selection…` restores it with a combine mode. Alpha channels must survive PSD round-trip — they are a common client-file feature. `Ctrl/⌘`-clicking a layer thumbnail loads its transparency as a selection, with `Ctrl+Shift` / `Ctrl+Alt` / `Ctrl+Alt+Shift` for add/subtract/intersect; users have deep muscle memory for this and it is identical in Photopea.

### 3.12 Select and Mask / Refine Edge

Diff 4 / S / Phase 4, with Refine Edge Brush rated *"the single highest-value selection feature for retouchers"* ([doc 01 §3](01-Feature-Inventory-and-Prioritization.md)). Whether we ship Photoshop's brush set or Photopea's trimap painter is [OQ-01-08](01-Feature-Inventory-and-Prioritization.md) and is **not** re-decided here; the algorithms below serve either UI.

**The trimap.** From the current selection's `φ` (§3.10):

```
known FG  = { φ < −R }
known BG  = { φ >  R }
unknown   = { |φ| ≤ R }          ← the band the matting solve runs on
```

`R` is the **Radius** slider. **Smart Radius** makes it spatially varying:

```
R(p) = R · (1 + k · complexity(p)),   complexity = local circular variance of gradient orientation
                                                    in a 9×9 window, 0 = straight edge, 1 = hair
```

**[INFERRED]** — narrow on straight edges, wide in hair. The Refine Edge Brush paints directly into the unknown band, and the FG/BG brushes paint known labels.

**The matting solve.** Estimate `α` in the unknown band, given `I = αF + (1−α)B`.

| Method | Cost | Quality | Use |
|---|---|---|---|
| **Guided filter** (He et al.) | `O(n)`, ~5 ms for a 1 M-px band | Good on soft edges, visibly worse on fine hair | **Live preview**, at viewport resolution |
| **Closed-form matting** (Levin et al.) — solve `(L + λD)α = λD·α_known`, `L` = the matting Laplacian built from local 3×3 colour covariances | Sparse SPD system over the band; preconditioned CG, ~100–300 iterations | The reference result | **On OK**, restricted to the band, cancellable, with progress |

Honest verdict: the closed-form solve on a 4K hair selection is **seconds, not milliseconds**, and there is no way around that at this quality level. The UI must say so — a progress bar and a cancel button, not a spinner.

**Global refinements**, applied to `α` after the solve:

```
Smooth s      : α ← step(0.5, G_{σ=s/2} * α)        blended back at strength s/100   (§3.10)
Feather f     : α ← G_{σ=f/2} * α                                                     (§3.10)
Contrast c    : α ← clamp( (α − 0.5)·(1 + c/100·4) + 0.5 , 0, 1 )
Shift Edge e  : α ← re-rasterize from φ(α) offset by  e/100 · R                       (§3.10)
```

**Decontaminate Colours.** With `α` known, solve for the true foreground colour: sample `k` nearby known-FG and known-BG pixels, and choose the `(F, B)` pair minimizing `‖I − (αF + (1−α)B)‖² + w·(‖F − F̄_near‖² + ‖B − B̄_near‖²)`; output `F` with alpha `α`. This is Robust/Bayesian matting's sampling step. **It forces the output mode**: as Photopea documents, saving to a mask or selection keeps only transparency and discards the recovered colour ([R5 §6.4](../research/R5-photoshop-features-ui.md)) — so when Decontaminate is on, the Output To menu offers only the four layer/document outputs.

**Output To:** Selection · Layer Mask · New Layer · New Layer with Layer Mask · New Document · New Document with Layer Mask.

### 3.13 Transform Selection

Transforms the **mask**, never the pixels. Same handles, modifiers and commit/cancel semantics as Free Transform ([02 §9.1](02-UI-UX-Specification.md)); differences:

| Aspect | Transform Selection | Free Transform |
|---|---|---|
| Target | `Document.selection` only | Layer pixels / smart-object rendering |
| History | One entry, class `SelectionChanged` — no layer is touched | One entry per transformed layer |
| Resampling | **None**, when `sourcePathValid`: the path is transformed and re-rasterized, so a rectangle stays crisp through any number of transforms | Always one resample at commit, from the original source |
| Resampling (raster-origin) | Bicubic on the u8 mask; **the transform matrix is accumulated and applied once at commit**, so repeated nudges do not compound softening | Same rule ([02 §9.1](02-UI-UX-Specification.md)) |
| Live feedback | Marching ants update every frame from the transformed geometry (cheap when a path exists, from a low-res proxy mask otherwise) | Transform proxy (§1.8) |

Diff 2 / S / Phase 3, matching doc 01: it reuses the transform machinery on a single-channel target.

---

## 4. Per-tool specifications

Template per tool: **Purpose · Options · State machine · Algorithm · Edge cases · Deltas · Diff/Phase.** Options-bar entries are `OptionControl` kinds from [02 §5.2](02-UI-UX-Specification.md). State machines are given only where they differ non-trivially from §1.5. Diff/MoSCoW/Phase are reconciled in §7.

### 4.1 Move · Artboard

**Purpose.** Move layers, selection contents, guides, and artboards.

**Options.** `checkbox` Auto-Select + `dropdown` (Layer | Group) · `checkbox` Show Transform Controls · `alignmentCluster` (align + distribute) with an Align To dropdown (Selection | Canvas | Key Layer) · Artboard: `dropdown` size preset, `scrubbyNumber` W/H.

**State machine.** Adds `HoverHandle` and delegates to the Transform machine ([02 §9.1](02-UI-UX-Specification.md)) when Show Transform Controls is on and the pointer is over a handle. `Alt`-drag branches to `DraggingDuplicate` at the drag threshold, showing a `＋` badge ([02 §11.3](02-UI-UX-Specification.md)).

**Algorithm.**
- **Auto-Select** hit test: pick the topmost layer whose *composited* alpha at the click exceeds 0.02 — not its bounds rect, which would select an empty transparent region of a large layer. Group mode walks up to the outermost non-pass-through ancestor. Held `Ctrl/⌘` inverts Auto-Select's state momentarily.
- Drag translates by `Δdoc`, consulting the snap engine with the moving layer's 8 bbox points + centre as candidates ([02 §6.4](02-UI-UX-Specification.md); `Ctrl/⌘` suspends). Smart guides render from the same query result.
- **Nudge:** arrow = 1 doc px, `Shift`+arrow = 10. Coalesced into one history entry after 800 ms idle ([02 §11.10](02-UI-UX-Specification.md)).
- **Move between documents:** drag a layer onto another document's tab to spring-load (600 ms), then onto the canvas to drop at the pointer ([02 §11.5](02-UI-UX-Specification.md)). Implemented as `DuplicateLayerToDocument` + `TranslateLayer`, one history entry in *each* document. Colour-space mismatch converts on drop with a non-modal notice.
- **Moving selection contents** (a Move drag with an active selection, on a raster layer) cuts the selected pixels, leaving transparency (or background colour on a Background layer), and floats them — one `MoveSelectedPixels` command.
- Because storage is tiled and sparse ([04 §5.2](04-Document-Model.md)), moving a layer half off-canvas retains all pixels; nothing is clipped.

**Edge cases.** Locked layers (position lock) refuse with a cursor + status hint. Multi-layer moves translate all of them and one history entry. Dragging a guide requires the Move tool or a `Ctrl/⌘`-held override.

**Deltas.** Photoshop's 3D mode is removed (discontinued from v22.5). Artboards are Phase 6 (doc 01) so the Artboard sub-tool is absent until then, and its toolbar slot holds Move alone — not a disabled entry.

### 4.2 Crop · Perspective Crop · Slice · Slice Select

**Purpose.** Change the canvas rectangle (Crop), rectify a quad (Perspective Crop), define export regions (Slice).

**Options (Crop).** `dropdown` ratio preset + `scrubbyNumber` W/H/Resolution · `button` Straighten · `dropdown` Overlay (Rule of Thirds | Grid | Diagonal | Triangle | Golden Ratio | Golden Spiral) · `popoverGroup` gear (Use Classic Mode, Auto Center Preview, Show Cropped Area, Enable Crop Shield + colour/opacity) · `checkbox` **Delete Cropped Pixels** (**off by default**) · `checkbox` Content-Aware.

**State machine.** A tool mode, not a modal state ([02 §9.2](02-UI-UX-Specification.md)): entering `C` and dragging arms the crop; `Enter`/double-click-inside/✓ commits; `Esc`/⊘ cancels; a tool change commits.

```mermaid
stateDiagram-v2
    [*] --> NoBox
    NoBox --> Drawing: pointerdown and drag on canvas
    NoBox --> Armed: C pressed — the box starts as the canvas
    Drawing --> Armed: pointerup
    Armed --> MovingBox: drag inside
    Armed --> ResizingBox: drag one of the 8 handles
    Armed --> RotatingCanvas: drag outside the box
    Armed --> Straightening: Straighten button then drag a reference line
    Straightening --> Armed: pointerup sets rotation to minus the drawn angle
    MovingBox --> Armed: pointerup
    ResizingBox --> Armed: pointerup
    RotatingCanvas --> Armed: pointerup
    Armed --> Committed: Enter · dbl-click · ✓ · tool change
    Armed --> Cancelled: Esc · ⊘
```

**Algorithm.** The crop is `(rect, rotation)` in document space. On commit: the canvas rect becomes `rect` (rotated content is resampled once, from the original pixels, with the preference's interpolation method). **Delete Cropped Pixels off** = only `Document.canvas` changes and every layer keeps its out-of-canvas tiles — free under [04 §2.4](04-Document-Model.md), and the reason doc 01 notes *"the document model must support content beyond canvas bounds from day one."* **On** = each layer's tiles outside the new canvas are dropped, one history entry, irreversible only in the sense that undo restores them from the COW snapshot.

Expanding the crop beyond the original canvas exposes empty area, filled with transparency, the background colour, or — with **Content-Aware** — inpainting. That last is blocked on classical Content-Aware Fill (doc 01 §11, Phase 6, Diff 4/W); until then the checkbox does not exist.

**Perspective Crop:** four draggable corners define a quad; solve the 3×3 homography `H` mapping the quad to the output rect (8 unknowns from 4 point correspondences, a linear system — the same solver as the Perspective transform, built once), then inverse-map with bicubic sampling.

**Slice / Slice Select:** rectangular export regions with per-slice options, "Slices From Guides", promote-to-user-slice, divide, and stacking order. Doc 01 rates slices Diff 3 / **W** / Phase 6 — *"a web-workflow relic"* — so the toolbar slot holds Crop and Perspective Crop only until then.

**Edge cases.** A crop rect of zero area is refused. Ratio presets with a resolution field resample; without one they only change the rect. Rotating the crop past ±45° should not flip W/H semantics — the box is always axis-aligned in *its own* frame.

### 4.3 Eyedropper · Colour Sampler · Ruler · Note · Count

| Tool | Options | Behaviour |
|---|---|---|
| **Eyedropper** `I` | `dropdown` Sample Size (Point · 3×3 · 5×5 · 11×11 · 31×31 · 51×51 · 101×101 Average) · `dropdown` Sample (All Layers · Current Layer · Current & Below · All Layers no Adjustments · Current & Below no Adjustments) · `checkbox` Show Sampling Ring | The sample is the **unweighted box mean over the sample-size square, in the document's working space** — averaged *before* any display transform, so a 101×101 sample on a P3 document is not the average of what the sRGB monitor showed. `Alt`-click sets the **background** colour. Drag samples continuously; the ring shows current-vs-new (02 §8.2). `Alt` while any painting tool is active pushes a temporary Eyedropper (§1.3). |
| **Colour Sampler** | Sample Size · `button` Clear All | Up to **10** persistent markers, numbered, read out in the Info panel; drag to reposition; `Alt`-click to remove. Stored per document. |
| **Ruler** | readouts X/Y, W/H, A, L1/L2 · `checkbox` Use Measurement Scale · `button` Straighten Layer · `button` Clear | A two-point (or `Alt`-extended three-point protractor) measurement. **Straighten Layer** rotates the active layer by `−A` and is a plain layer transform. |
| **Note** | Author, Colour, Clear All | A document annotation ([04 §3.4](04-Document-Model.md)). PSD stores annotations; **preserve them on round-trip even before the tool ships** (doc 01: Phase 6 for the tool, but the data must survive from Phase 1). |
| **Count** | Count group, Colour, Marker Size, Label Size, Clear | Manual numbered markers. Diff 2 / W / Phase 6 — a scientific-imaging niche, absent from Photopea. |

**Sample-from-screen** (sampling outside the app window) has no web API and would need `desktopCapturer` plus a screen-recording permission prompt on macOS. Not shipped; the "sample anywhere" gesture is confined to the app window and this is stated in the tooltip rather than silently failing.

### 4.4 The healing family

The interesting part is the gradient-domain solve. All four healing tools share it.

#### The Poisson / Laplacian solve

Goal: transplant the **texture** of a source region into a destination while adopting the destination's **colour and lighting** at the boundary. Let `Ω` be the healed region, `∂Ω` its boundary, `g` the source image, `f*` the destination. Solve for `f` inside `Ω`:

```
min_f  ∫∫_Ω ‖∇f − ∇g‖²          subject to    f|∂Ω = f*|∂Ω
```

The Euler–Lagrange equation is the Poisson equation with Dirichlet boundary conditions (Pérez et al., *Poisson Image Editing*, SIGGRAPH 2003):

```
Δf = Δg   in Ω ,        f|∂Ω = f*|∂Ω
```

Discretized on the 4-connected pixel grid, for each `p ∈ Ω`:

```
|N_p|·f_p − Σ_{q ∈ N_p ∩ Ω} f_q  =  Σ_{q ∈ N_p ∩ ∂Ω} f*_q  +  Σ_{q ∈ N_p} (g_p − g_q)
```

— a sparse, symmetric positive-definite system `A f = b` per channel, with `A` the 5-point Laplacian restricted to `Ω`.

**The membrane shortcut, which is what makes this a brush and not a dialog.** Write `f = g + h`. Substituting gives `Δh = 0` in `Ω` with `h|∂Ω = (f* − g)|∂Ω`. So only a **Laplace** equation for the boundary-mismatch correction `h` needs solving — and `h` is *harmonic*, hence smooth, hence resolvable at reduced resolution:

```
1. b(x) = f*(x) − g(x)  on ∂Ω                       (per channel)
2. downsample Ω and b by 4×
3. solve Δh = 0, h|∂Ω = b, by 3–5 multigrid V-cycles (or a cached direct Cholesky
   factorization for the handful of common disc-shaped Ω, keyed by radius)
4. upsample h bicubically to full resolution
5. f = g + h ,  composited into the layer through the brush mask m
```

That is ~1 ms for a 200 px dab on one core **[INFERRED]**, which is what makes continuous healing-brush strokes possible. Solving the full Poisson system per dab at full resolution is ~50× more and is why naive implementations feel like a filter rather than a brush.

**Edge cases.** `Ω` touching the layer edge: switch that side to a Neumann condition `∂h/∂n = 0`. `Ω` containing transparent pixels: solve on premultiplied colour and un-premultiply, or refuse when `Ω` is more than 50 % transparent (healing into nothing produces garbage). Source region partially outside the layer: clamp the sample and reduce `Ω` accordingly. Non-Normal blend Mode: the solve produces `f`, the *Mode* then blends `f` into the layer through `m`.

| Tool | Options | Algorithm |
|---|---|---|
| **Spot Healing** `J` | brush picker · Mode · **Type: Proximity Match / Create Texture / Content-Aware** · Sample All Layers · Diffusion | **Proximity Match:** `g` is synthesized by harmonic extension of the annulus around `Ω` inward (one Laplace solve with the annulus as Dirichlet data), then the same membrane correction. Classical, ~2× the cost of Healing Brush. **Create Texture:** synthesize `g` by patch-sampling the annulus (a small non-parametric texture synthesis, 8×8 patches), then blend. **Content-Aware:** PatchMatch inpainting — doc 01 §11, Phase 6. Photopea reports 1–5 s and *"in extreme cases up to 10 s"* for its equivalent; set expectations accordingly. **Diffusion** (1–7) controls how far the boundary condition is smoothed before the solve — implemented as a Gaussian on `b` with `σ = diffusion/2`. |
| **Healing Brush** | brush · Mode · **Source: Sampled/Pattern** · **Aligned** · Sample · Diffusion | `Alt`-click sets the source anchor; offset semantics identical to Clone Stamp (§4.5). `g` = the offset source; the solve above per dab. **Sequential** (§2.7) — each dab's boundary condition reads the result of the previous one. |
| **Patch** | **Patch: Normal / Content-Aware** · Source/Destination · Transparent · Use Pattern · (Structure 1–7, Colour 0–10 when Content-Aware) · Diffusion | `Ω` = an arbitrary selection (drawn with the tool's own lasso, or the existing selection). Drag it onto the source region; one solve over the whole `Ω` at commit, so this is a dialog-class operation, not a per-dab one. Normal mode = Healing Brush over a selection. |
| **Content-Aware Move** | **Mode: Move / Extend** · Structure · Colour · Sample All Layers · Transform On Drop | Move the selection, then inpaint the vacated origin. Blocked on Content-Aware Fill. Diff 4 / W / Phase 6. |
| **Red Eye** | Pupil Size · Darken Amount | `redness = (R − max(G,B))/255`; take the connected component of `redness > 0.4` nearest the click whose area is within Pupil Size; replace with `v = 0.299R + 0.587G + 0.114B` scaled by `(1 − darken)`, written to all three channels; feather the component edge by 1.5 px. **Genuinely a day's work; disproportionate goodwill** (doc 01). Diff 1 / C / Phase 3. |

**Honest difficulty.** Healing Brush is Diff 4 and doc 01 is right that *"a bad implementation is immediately obvious"* — the failure mode is a visible seam ring, which happens when the boundary condition is sampled from the wrong side of a hard edge. Mitigation: reject a dab whose boundary variance exceeds a threshold and fall back to a plain clone for that dab, with a status hint.

### 4.5 Clone Stamp · Pattern Stamp

**Purpose.** Paint pixels copied from elsewhere.

**Options.** brush picker · Mode · Opacity · Flow · Airbrush · **Aligned** · `dropdown` Sample (Current Layer | Current & Below | All Layers) · `panelToggle` Clone Source. Pattern Stamp swaps the source for a `patternPicker` and adds **Impressionist**.

**Algorithm.**
- `Alt`-click sets `sourceAnchor` (in the sampled space, which may be another layer or another document).
- At the first dab of a stroke at `p₀`: `Δ = p₀ − sourceAnchor`. **Aligned on** → `Δ` persists across strokes, so successive strokes continue the same copy. **Aligned off** → `Δ` is recomputed at every stroke start from the same anchor, so every stroke re-copies from the anchor.
- The sampled coordinate for a dab at `p` is `s = M⁻¹(p)` with `M = T(Δ) · T(c) · R(θ) · S(sx, sy) · T(−c)` from the Clone Source panel's per-source transform. When `M` is a pure integer translation the sample is a memcpy; otherwise bicubic.
- Sampling reads into a `FixedBuffer<Rgba>` the size of the dab — never the whole canvas — compositing the sampled layer scope on the fly for Current & Below / All Layers.
- The stroke uses §2.7's **general (RGB + S) form**, so clone strokes get correct Opacity/Flow behaviour identically to a solid-colour brush. This is one of the payoffs of generalizing the accumulator.

**Clone Source panel.** Five slots, each `{ docId, layerScope, anchor, offset, scale%, rotation°, flipH, flipV }`, plus a live **overlay**: the source drawn under the cursor at a chosen Opacity, optionally **Clipped** to the brush footprint, **Auto Hide** while painting, **Invert**ed. Drawn on the 2D overlay ([02 §7.3](02-UI-UX-Specification.md)). Doc 01: *"the overlay is what makes clone stamping precise; without it the tool is half a tool."* Diff 3 / C / Phase 4.

**Edge cases.** Source outside any layer content → the dab samples transparent and is skipped (not painted as a transparent hole). A source document closed mid-session invalidates that slot with a status message rather than crashing. Cloning onto the *same* layer being sampled with `Δ` smaller than the brush radius produces the classic smear-feedback; Photoshop allows it and so do we, sampling from the pre-stroke snapshot when Aligned is on so the result is stable.

**Pattern Stamp** tiles the pattern from the **document origin** (not the stroke origin), so repeated strokes register. Impressionist mode jitters the sample coordinate along the stroke normal by ±size/2 and is a 20-line variation. Diff 1 / C / Phase 6.

### 4.6 Brush · Pencil · Colour Replacement · Mixer · History Brush

| Tool | Notes beyond §2 |
|---|---|
| **Brush** `B` | The reference client of §2. Options: `brushPresetPicker` · `panelToggle` Brush Settings · `dropdown` Mode · Opacity · Flow · `checkbox` Airbrush · Smoothing + gear · Angle · Symmetry · pressure-for-size and pressure-for-opacity toggles. |
| **Pencil** | `f = 1`, aliased mask (§2.5), no Flow, no Airbrush. **Auto Erase**: if the stroke's *first* dab lands on a pixel within 1/255 of the foreground colour, the entire stroke paints the **background** colour. Latched at stroke start, never mid-stroke. |
| **Colour Replacement** | Mode (Hue/Saturation/Colour/Luminosity) · Sampling (Continuous/Once/Background Swatch) · Limits (Discontiguous/Contiguous/Find Edges) · Tolerance · Anti-alias. Per pixel: compute the match weight `w = clamp(1 − d(I, S)/T, 0, 1)` (§3.6's metric), then `I ← blend_mode(I, foreground)` lerped by `w · m · flow`. **Sequential** (§2.7). |
| **Mixer Brush** | §2.10. Diff 4 / C / Phase 6. |
| **History Brush** `Y` | Paints from a chosen history state or snapshot: the colour source is that state's tiles, read directly. **This is nearly free under COW** — a history state is already a set of immutable tiles ([R1 §3.3](../research/R1-photopea-gimp-krita.md)) — and it is a place where our architecture beats Photopea's, which has no History Brush at all. Invalidated when the chosen state's canvas size differs from the current one. Diff 3 / C / Phase 3. |
| **Art History Brush** | Style / Area / Tolerance, stylized strokes derived from a history state. *A 1999 aesthetic.* Diff 2 / W / Phase 6. |

### 4.7 The eraser family

| Tool | Algorithm |
|---|---|
| **Eraser** `E` | The full §2 stroke, composited as **destination-out** at `α = o·S`. On a Background layer (no transparency) it composites the **background colour** instead. Mode: Brush (§2.5 falloff) / Pencil (aliased) / **Block** — a fixed **16 device px** square that does not scale with zoom, which is a genuine oddity worth preserving because it is the only pixel-exact eraser at high zoom. **Erase to History** (`Alt` held) sources from the selected history state (§4.6). |
| **Background Eraser** | Per dab, per pixel: sample `S_c` per the Sampling mode (Continuous = re-sample at each dab centre · Once = at the first dab · Background Swatch = the swatch). Then `d = ‖I_p − S_c‖_∞`, `t = T/100·255`, `erase = clamp(1 − d/t, 0, 1)`. **Protect Foreground Colour**: `if ‖I_p − fg‖_∞ ≤ t then erase = 0`. **Limits**: *Discontiguous* applies everywhere in the footprint; *Contiguous* restricts to the 4-connected component of the dab centre that passes the test; *Find Edges* is Contiguous plus `erase ·= (1 − clamp(‖∇I_p‖/g_max, 0, 1))`, preserving sharpness at edges **[INFERRED]**. Finally `α_p ← α_p·(1 − m_p·erase)`. **Sequential** (§2.7). Diff 3 / C / Phase 3. |
| **Magic Eraser** | §3.6's wand (Tolerance, Anti-alias, Contiguous, Sample All Layers) → `α ← α·(1 − o·mask)`, one history entry. Promotes a Background layer to a normal layer first, matching Photoshop. Diff 1 / C / Phase 3. |

### 4.8 Gradient · Paint Bucket

**Options (Gradient).** `gradientPicker` (+ Edit… → the gradient editor dialog) · `toggleGroup` Linear | Radial | Angle | Reflected | Diamond · Mode · Opacity · `checkbox` Reverse · `checkbox` **Dither** · `checkbox` Transparency · `dropdown` Method (Perceptual | Linear | Classic).

**The five types.** With `P₀` = drag start, `P₁` = drag end, `d = P₁ − P₀`, `L = ‖d‖`, `û = d/L`, `û⊥ = (−û_y, û_x)`, and `v = p − P₀`:

```
Linear     t = (v · û) / L
Radial     t = ‖v‖ / L
Angle      t = frac( ( atan2(−v_y, v_x) − atan2(−d_y, d_x) ) / 2π )       // y-down ⇒ negate y
Reflected  t = |v · û| / L
Diamond    t = ( |v · û| + |v · û⊥| ) / L
```

then `t ← reverse ? 1−t : t`, clamped to `[0,1]` for every type except Angle, which wraps.

**Stop evaluation with midpoints.** Between stops `i` and `i+1` at positions `p_i, p_{i+1}` with a midpoint `m ∈ (0,1)` (default 0.5):

```
u  = (t − p_i)/(p_{i+1} − p_i)
e  = log(0.5)/log(m)
c  = lerp(C_i, C_{i+1}, u^e)
```

This is the PSD midpoint semantic exactly ([04 §8.2](04-Document-Model.md)); opacity stops are a parallel list with the same formula.

**Interpolation space (Method).** *Classic* interpolates in the document's working space, gamma-encoded — legacy behaviour and what PSD round-trip requires (Spine C8 / ADR-009). *Linear* converts stops to linear light, lerps, converts back. *Perceptual* interpolates in **Oklab** **[INFERRED — Adobe does not publish which space; Oklab is the defensible modern choice and is what CSS `color-mix` uses]**. In all three the *result* is written in the document's working space; only the interpolation differs. The method is a PSD descriptor key, so it is stored and re-emitted.

**Dithering.** An 8-bit ramp bands whenever it spans fewer than 256 levels across more than 256 px, which is most gradients. Spec:

```
b₁ = blueNoise64[x & 63][y & 63] / 256          // void-and-cluster tile, 4 KiB, precomputed
b₂ = blueNoise64[(x + 37) & 63][(y + 17) & 63] / 256
n  = b₁ + b₂ − 1                                // triangular PDF on [−1, 1)
out8 = clamp( floor( c_float · 255 + 0.5 + n · 0.5 ), 0, 255 )
```

Two deliberate choices. **TPDF, not uniform**: a triangular dither fully decorrelates the quantization error from the signal, so the noise floor is flat and no banding survives; a uniform (RPDF) dither leaves a signal-dependent residue. **Blue noise, not white**: at ±0.5 LSB, white noise is visible as grain in a large flat ramp while blue noise's energy sits above the eye's peak sensitivity and is not. Photoshop's dither appears to be white noise **[INFERRED]**; this is a deliberate, documented improvement. Dither is applied **once, at the final quantization to the document's bit depth** — a 16-bit document does not need it, and dithering twice (in the gradient and again at export) doubles the noise.

**Noise gradients** are a generator, not a stop list: given Roughness `r`, a colour model (RGB | HSB | Lab) with per-channel min/max, a seed, and the flags *Restrict Colours* (clamp to in-gamut) and *Add Transparency*, sample a per-channel random sequence at `N ∝ (100 − r)` control points and smooth-interpolate. **[INFERRED]** — Adobe's exact generator is not published; the parameterization is.

**On-canvas editing** (v25+) shows draggable stops and a midpoint diamond on the drag line — a *tool mode*, not a modal state; commits on tool change or `Enter`, cancels on `Esc`. Photoshop v25 also creates a **gradient fill layer** by default; we match that, because non-destructive-by-default is P1.

**Paint Bucket.** Fill: Foreground | Pattern · Mode · Opacity · Tolerance · Anti-alias · Contiguous · All Layers. The match test, connectivity, tiled span fill and boundary-band anti-aliasing are **exactly §3.6's**, reused — one flood-fill implementation, two tools. Then `L ← blend(L, fill, o · mask)`. A pattern fill tiles from the document origin so it is stable if the region moves. Edge cases: locked transparency restricts to existing `α`; a region touching the layer edge extends to the *layer* bounds, not the canvas; All Layers samples the composite but writes only the active layer.

### 4.9 Blur · Sharpen · Smudge

All three are brush-driven local filters and all three are **sequential** (§2.7) — repeated passes compound, which is the point.

```
Blur      L_p ← lerp( L_p , (G_{σ=1} * L)_p , strength · m_p )
Sharpen   L_p ← L_p + strength · m_p · ( L_p − (G_{σ=1} * L)_p )              // unsharp mask
          Protect Detail:  strength ·= ( 1 − clamp( (‖∇L_p‖ − g₀)/(g₁ − g₀), 0, 1 ) )
Smudge    A = layer content under the dab (FixedBuffer<Rgba16>)
          L ← srcOver( L , R , α = s · m )                                    // deposit reservoir
          R ← lerp( R , A , 1 − s )                                          // recharge from canvas
```

with `s = Strength/100`, `σ` fixed at 1 doc px so Strength is the only knob, and `g₀, g₁` the Protect Detail thresholds. Smudge's `R` is a `FixedBuffer<Rgba16>` the size of the largest dab, initialized at stroke start from the canvas — or from the **foreground colour** when **Finger Painting** is on. At `s = 1` the reservoir never recharges, producing an infinite smear; at `s = 0` nothing happens.

Sample All Layers reads `A` (and the blur/sharpen source) from the composite while writes go to the active layer. Smudge is the correct place to *prove* the sequential path, before the Mixer Brush (§2.10) depends on it. Diff: Blur 1, Sharpen 1, Smudge 2, all Phase 2.

### 4.10 Dodge · Burn · Sponge

Photoshop's Range weighting curves are undocumented ([doc 01 §4.2](01-Feature-Inventory-and-Prioritization.md)); these are ours, marked **[INFERRED]**, and they are also the *single* definition of "shadows/midtones/highlights" in the product — §3.8's Colour Range presets call the same functions.

```
l = luminance(I) ∈ [0,1]                        // document's luminance, Rec.709 coefficients for RGB
σ = 0.30

w_shadows(l)    = exp( −l²        / (2σ²) )
w_midtones(l)   = exp( −(l − 0.5)²/ (2σ²) )
w_highlights(l) = exp( −(1 − l)²  / (2σ²) )
```

These are independent windows, not a partition: each peaks at 1 at its own end and overlaps its neighbours smoothly, which matches the observable behaviour that dodging "midtones" still slightly affects a bright pixel.

```
Δ = (exposure/100) · w_range(l) · m · k                 // k = per-dab scale so passes compound

Dodge:  c' = c + Δ·(1 − c)          // asymptotes at 1; never clips
Burn:   c' = c − Δ·c                // asymptotes at 0; never clips
```

The multiplicative forms are what make dodge/burn feel photographic rather than like an additive brightness brush, and they cannot blow out.

**Protect Tones on** (default): apply the transform to luminance only, then re-apply the original chroma by ratio, which preserves hue:

```
l'    = dodge/burn applied to l
scale = l' / max(l, ε)
c'    = clamp( c · scale , 0, 1 )
```

**Off**: apply per channel independently, which shifts hue toward the dominant channel — the pre-CS5 behaviour, and precisely why the checkbox exists.

**Sponge.**

```
l  = luminance(I) ;  sat = (max(c) − min(c)) / max(max(c), ε)

Desaturate:  c' = lerp( c , l , flow · m )
Saturate:    c' = lerp( c , l + (c − l)·(1 + k) , flow · m ) ,  k = flow
Vibrance on: k ← k · (1 − sat)        // already-saturated pixels move less
             and k ← k · 0.5 inside the skin-tone chroma box (§3.8)         [INFERRED]
```

Diff: Dodge 2, Burn 1, Sponge 1; all M/S at Phase 2.

### 4.11 The pen family

**Purpose.** Construct and edit Bézier paths — which block vector masks, shape layers, type-on-path and path-driven strokes.

**Options.** `toggleGroup` Path | Shape | Pixels · fill/stroke pickers (Shape mode) · path-operation `toggleGroup` · alignment · arrange · `checkbox` **Auto Add/Delete** · gear → `checkbox` **Rubber Band**.

**State machine (Pen).**

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Placing: pointerdown places a new anchor
    Placing --> DraggingHandle: drag threshold exceeded
    Placing --> Open: pointerup — corner anchor
    DraggingHandle --> Open: pointerup — smooth anchor, symmetric handles
    DraggingHandle --> DraggingHandle: Alt held — break the pair, drag out-handle only
    DraggingHandle --> DraggingHandle: Space held — reposition the anchor itself
    Open --> Placing: pointerdown elsewhere
    Open --> Closed: pointerdown on the first anchor
    Open --> Joined: pointerdown on another open path endpoint
    Open --> Idle: Enter leaves it open · Esc discards the last segment
    Closed --> Idle
```

Cursor states are enumerated in [02 §8.4](02-UI-UX-Specification.md). **Auto Add/Delete** hit tests: over a segment (within 4 device px of the adaptively flattened polyline) → `＋`; over an anchor (within 6 device px) → `−`. **Rubber Band** previews the next segment from the last anchor's `out` handle to a mirrored handle at the cursor.

**Curvature Pen.** The user places anchors only; handles are derived so the curve interpolates every point. That is exactly **§2.3's centripetal Catmull-Rom → Bézier conversion**, reused verbatim — including the tangent formula — with two changes: (i) the end condition is a *zero-length* tangent rather than a reflected point, so the curve does not overshoot the last anchor; (ii) double-clicking an anchor toggles it to a corner by zeroing its tangent and recomputing its two neighbours. Because Catmull-Rom is local, dragging one anchor changes only the two adjacent segments — which is the observable behaviour of Adobe's tool and confirms it is C¹-local rather than a globally-fitted C² spline. Doc 01: *"far more approachable than the classic Pen"*, Diff 2 / S / Phase 3.

**Freeform Pen.** Sample the drag path, then fit with **Schneider's algorithm** (Graphics Gems): fit one cubic by least squares under chord-length parameterization, reparameterize with 2–4 Newton–Raphson iterations, and if the maximum error exceeds the tolerance, split at the worst point and recurse. The **Curve Fit** option (0.5–10 px) *is* that tolerance. The **Magnetic** checkbox routes the input through §3.5's live-wire first, then fits.

**Path stroking and filling.**
- *Fill Path…* rasterizes with the nonzero or even-odd rule (PSD path records carry it) using §3.4's analytic scanline coverage, with feather and anti-alias options.
- *Stroke Path with a tool* walks the flattened path emitting dabs through §2 with the chosen tool; **Simulate Pressure** binds normalized arc length to the `fade` sensor so the stroke tapers at both ends.
- *Make Selection…* → §3, with feather/AA and a combine mode.
- *Make Work Path…* (tolerance 0.5–10) traces the 0.5 contour with marching squares, simplifies with Douglas–Peucker at the tolerance, then Schneider-fits.

**Add / Delete / Convert Anchor** are separate toolbar entries doing what Auto Add/Delete does explicitly. Convert Point toggles smooth ↔ corner and drags handles independently.

### 4.12 The type family — an honest scope statement

**Type is the single deepest feature in the product** ([doc 01 §7](01-Feature-Inventory-and-Prioritization.md)), and the PSD side makes it worse: text is stored as `EngineData`, an undocumented Adobe-internal serialization, plus a `Rendered` sub-tree that **no open-source tool can regenerate** ([R2 §4, §6.1](../research/R2-psd-format-agpsd.md)).

**The pipeline that ships (Phase 3):**

```
runs → BiDi resolution (UAX #9) → itemize by script + font
     → shape each run (rustybuzz / harfrust)
     → font fallback per unresolved cluster
     → measure → line-break opportunities (UAX #14) → composer → justify → align
     → position glyphs → rasterize outlines → layer
```

- **Shaping.** `rustybuzz` passes 2 221 / 2 252 HarfBuzz tests at 1.5–2× slower; `harfrust` is within 25 % of HarfBuzz ([R6 §4.3](../research/R6-cross-platform-strategy.md)). Known gaps: rare Arabic ligature constructions, variable-font axis interpolation, Indic coverage. Photopea wrote its own (`Typr.js`) *and* also ships HarfBuzz WASM, which is the honest signal about how hard this is.
- **Font fallback — nobody gives you this.** *"Neither `fontdb` nor `cosmic-text` handles fallbacks automatically when a specific character is missing"* ([R6 §4.3](../research/R6-cross-platform-strategy.md)). Algorithm: for each cluster that shapes to `.notdef`, walk a per-script fallback chain (user chain → OS chain via DirectWrite/CoreText/fontconfig → a bundled last-resort font), re-shape that cluster in the fallback, and record the substitution on the run so the UI can show it. **The originally requested family name is preserved verbatim** for PSD export — substituting silently is the wrong answer and the round-trip contract forbids it.
- **Kerning.** *Metrics* = the font's GPOS `kern`, free from the shaper. *Optical* is a genuinely separate algorithm — estimate per-glyph side-bearing area profiles from the rasterized outline and equalize perceived inter-glyph area — and is ~2–4 weeks of its own.
- **Tracking** adds `track/1000` em to each advance. **Leading** is baseline-to-baseline; *Auto* = 120 % of the largest size on the line.
- **Composers.** Single-line (greedy) ships in Phase 3. The every-line composer is Knuth–Plass with badness/penalty minimization over the whole paragraph and is Phase 4+.
- **Point vs paragraph.** Point = an anchor plus an unbounded line box, no wrapping. Paragraph = a box with wrapping and overset indication. Conversion between them is a documented command.
- **Warp** deforms the *rendered outlines*, never the layout — line breaking is computed unwarped and the glyph outlines are then pushed through the same 4×4 mesh as [02 §9.1](02-UI-UX-Specification.md).
- **Type on a path** places each glyph origin at arc length `s` along the path, rotated by the path tangent, offset by baseline shift — **reusing §2.3's arc-length parameterization**.
- **Type masks** rasterize the laid-out outlines to a coverage mask and hand it to §3. Diff 1 once type rasterizes at all.

**Deferred, plainly:**

| Deferred | Phase | Why |
|---|---|---|
| Every-line (Knuth–Plass) composer | 4+ | Real algorithm; greedy is acceptable for v1 |
| OpenType alternates, Glyphs panel | 4 | Feature tags pass through to the shaper; the *browser* is the work |
| `EngineData` read | 4 | A bespoke token syntax with its own escaping rules; required to display client text at all |
| `EngineData` write + `invalidateTextLayers` | 4 | Write metadata, mark the layer stale, let Photoshop redraw. **Regenerating `Rendered` is a trap; no open-source tool does it.** |
| Vertical type | 6 | `ag-psd` warns that writing vertical orientation *"may end up creating broken PSD file that will crash Photoshop on opening"* — do not write it until verified |
| Character / Paragraph Styles panels | 6 | Absent from Photopea too; `ag-psd` explicitly does not support predefined styles |
| Find & Replace Text | 6 | Genuinely useful for template work |
| Check Spelling, Match Font | — | Out of scope |

**IME is not deferred.** Full composition support (`compositionstart/update/end`, a live pre-edit run rendered inline) ships with the first text layer in Phase 3, because a text tool that cannot type Japanese is not a text tool in the markets that matter.

### 4.13 Path Selection · Direct Selection

| Tool | Behaviour |
|---|---|
| **Path Selection** `A` (black arrow) | Click selects a whole subpath — hit test = point-in-fill for closed subpaths, within-4-device-px-of-stroke for open ones. Drag moves it; `Alt`-drag duplicates; rubber-band (drag on empty canvas) selects every subpath *intersecting* the band. Options: `dropdown` Select (Active Layer | All Layers) · fill/stroke · path operations (Combine · Subtract · Intersect · Exclude · **Merge Components**) · align · arrange · `checkbox` Constrain Path Dragging. Merge Components actually executes the boolean and flattens the result, discarding re-editability. |
| **Direct Selection** (white arrow) | Click selects an anchor (6 device px) or a handle (5 device px, handles win ties). Drag moves it. Handles move as a linked pair when `PathPoint.linked` ([04 §3.7](04-Document-Model.md)) unless `Alt` is held. Rubber-band selects anchors within the band. `Shift` adds to the anchor selection. Arrows nudge 1 px / 10 px with `Shift`. `Alt`-click an anchor toggles smooth ↔ corner. Alignment operates on the selected anchors. |

Both consult the snap engine. Constrain Path Dragging locks to the pixel grid and to 45° rays.

### 4.14 Shape tools

**Options.** `toggleGroup` Path | Shape | Pixels · Fill · Stroke (colour/gradient/pattern, width, and a popover with **Caps** butt/round/square, **Corners** miter/round/bevel, **Dashes** array + offset, align inside/centre/outside) · W/H · path ops · align · arrange · per-shape parameters · `checkbox` Align Edges.

**Live shape properties.** A shape layer stores the **generator** (`kind` + parameters) *and* the derived `PathData` ([04 §8.3](04-Document-Model.md)). Editing a parameter regenerates the path. Editing the path directly with Direct Selection **breaks the live shape** — the generator is dropped and the layer becomes a plain vector shape. Photoshop does this too; we warn once, non-modally, and make it a single undoable step. *This is the difference between a shape tool and a shape layer* (doc 01).

| Shape | Parameters |
|---|---|
| Rectangle | x, y, w, h + **four independent corner radii** with a link toggle; each radius clamped to `min(w,h)/2`. Corners are **circular arcs** (a superellipse looks better but would not round-trip through PSD). |
| Ellipse | Bounding box; `Shift` = circle, `Alt` = from centre. |
| Triangle (v22+) | Bounding box + corner radius. |
| Polygon | Sides 3–100 · gear: Radius, Smooth Corners, **Star**, Indent Sides By 1–99 %, Smooth Indents. |
| Line | Weight · gear: Arrowheads (Start/End, Width %, Length %, Concavity −50…+50). Drawn as a filled shape, not a stroke. |
| Custom Shape | `shapePicker` from a library (`.CSH` import) · Defined Proportions / Defined Size / From Centre. |

**Stroke rendering.** Offsetting a cubic Bézier has no exact Bézier solution, so: flatten adaptively to ≤ 0.1 px error, offset the polyline, resolve self-intersections, and re-fit only if a vector output is required. Inside/outside alignment is the offset path booleaned against the fill. Miter limit defaults to 10. Dashes are specified in stroke-width multiples with a phase offset. **This is where the geometric edge cases live**; doc 01's advice — *"use a well-tested algorithm rather than writing one"* — governs, and the same applies to the path boolean engine (a Vatti/Bentley–Ottmann-class clipper on the flattened operands, keeping the *unflattened* operands plus the operation so the result stays re-editable, which is also how PSD stores it).

**Align Edges** snaps the shape's outer edges to whole device pixels **at rasterization time**, leaving the stored geometry fractional — so toggling it is lossless.

**Pixels mode** rasterizes immediately into the active raster layer using the current blend mode, opacity and anti-alias setting, and produces no vector data at all.

### 4.15 Hand · Rotate View · Zoom

These are the only tools with `mutatesView: true` and `mutatesPixels: false`; **no view change is ever a history entry**. Behaviour is specified in [02 §6.1–6.3](02-UI-UX-Specification.md); the tool-level additions:

| Tool | Detail |
|---|---|
| **Hand** `H` | Drag pans by `−Δ_device / zoom` rotated into document space. Options: Scroll All Windows · 100 % · Fit Screen · Fill Screen. Middle-button drag pans regardless of active tool; `Space` pushes a temporary Hand (§1.3). Inertial flick is **off on desktop, on for touch** (a 250 ms exponential decay, suppressed under reduced motion). |
| **Birds-eye view** | Hold `H` **and press-drag**: instantly zoom to fit, draw a view rectangle sized for the previous zoom, and on release zoom back in centred on the rectangle's release position. Disambiguated from a plain `H` tap by the 4 device px drag threshold ([02 §6.2](02-UI-UX-Specification.md), marked [INFERRED] there). |
| **Rotate View** `R` | Drag rotates the **view only**, per view, not per document, so two views of one document may differ. `Shift` snaps to 15°; `Esc` during the drag cancels. Options: angle dial + field · **Reset View** · Rotate All Windows. Overlay geometry is transformed by the view matrix; stroke widths and dash patterns are not ([02 §7.3](02-UI-UX-Specification.md)). |
| **Zoom** `Z` | Click = one step up the ladder, `Alt` inverts while held. **Scrubby Zoom** (default on): horizontal drag zooms continuously, `zoom ← zoom · exp(k·Δx_device)` with `k = 0.005`, anchored at the drag origin, so a 200 px drag is ≈ 2.7× **[INFERRED k]**. Scrubby Zoom **off**: a marquee drag zooms to fit the dragged rect. Options: +/− toggle · Resize Windows to Fit · Zoom All Windows · Scrubby Zoom · 100 % · Fit Screen · Fill Screen. |

**Frame** `K` (Diff 3 / W / Phase 6, absent from Photopea entirely) draws a rectangular or elliptical placeholder whose content is a Smart Object auto-masked to the frame. Until Phase 6 the slot does not exist in the toolbar.

---

## 5. Tool presets and customization

### 5.1 The preset model

```ts
interface ToolPreset {
  readonly id: Brand<string, 'ToolPresetId'>;
  readonly toolId: ToolId;
  readonly name: string;
  readonly values: Readonly<Record<OptionId, unknown>>;  // EXACTLY the ids in the tool's
      // OptionsBarSchema.presetCaptures (02 §5.2) — nothing else. A preset can never carry
      // state the user did not see in the options bar.
  readonly brushTip?: BrushTipRef;      // brush-family presets also capture the tip …
  readonly capturesColour: boolean;     // … and optionally the foreground colour
  readonly foreground?: ColorValue;
}
```

`presetCaptures` being declared *in the schema* is the load-bearing part: it makes "what does this preset store?" answerable by reading data, keeps presets forward-compatible when a tool gains an option (unlisted new options simply are not captured), and gives the command palette and the scripting API the same list for free.

**Surfaces.** The **tool preset picker** is always index 0 of the options bar ([02 §5.2](02-UI-UX-Specification.md)), showing the current tool icon + `▾`; its popover lists presets with a **Current Tool Only** checkbox and `＋ New Preset from Current`. The **Tool Presets panel** is the same list, dockable. Diff 2 / S / Phase 3 (doc 01 §9).

**Serialization.** `.psytoolpreset`, JSON, one preset or a set. Photoshop `.tpl` import is **not** planned (undocumented binary, low value); `.abr` brush-tip import **is** (Phase 4), since `ag-psd` ships an ABR reader which removes most of the cost — and we ship the decoder, never Adobe's brush content.

### 5.2 Per-tool defaults persistence

`toolState[toolId] → Record<OptionId, unknown>`, written debounced at 500 ms on any option change, restored on `activate`. This is what makes the options bar "retain per-tool state across sessions" ([R5 §8](../research/R5-photoshop-features-ui.md)). **Reset Tool** clears one entry; **Reset All Tools** clears all; both are on the options-bar tool icon's context menu. Values are validated against the schema's ranges on load, and an out-of-range or unknown key is dropped with a log line rather than failing the load — preferences must never be able to brick a tool.

### 5.3 The Edit Toolbar dialog

UI is [02 §5.1](02-UI-UX-Specification.md)'s. The data:

```ts
interface ToolbarLayout {
  readonly layoutVersion: number;                              // bumped when Psyclone adds tools
  readonly slots: readonly { groupKey: string; members: readonly ToolId[] }[];
  readonly extras: readonly ToolId[];                          // "Extra Tools" — hidden from the rail
}
```

**The merge rule on upgrade is the whole point.** Photoshop stores toolbar customization in preferences, which is why tools *"disappear" after updates* ([R5 §8](../research/R5-photoshop-features-ui.md)). Ours: when `layoutVersion` is behind, every tool introduced since the user's version is inserted at its **canonical slot** and flagged "new" for one session; nothing is ever silently hidden. Tools moved to Extras remain reachable via their group shortcut and the command palette, so "hidden" never means "unreachable" (P3). Diff 2 / C / Phase 3.

---

## 6. Cross-cutting: pressure, tilt, velocity

One consolidated section, because eight tools and thirteen dynamics sections consume the same three signals and every one of them needs the same honesty about availability.

### 6.1 Sources

| Signal | Desktop Chromium | iPad WKWebView | Reliability |
|---|---|---|---|
| `pressure` | 0..1; **`0.5` when unsupported and the pointer is active, `0` otherwise** | From `Touch.force`; finger touches report 0 | Ambiguous by design — see §6.3 |
| `tiltX` / `tiltY` | ±90°, both platforms via the pointer stack | Present | Good |
| `altitudeAngle` / `azimuthAngle` | Present | **Safari 18.2+**, baseline Dec 2024 | Prefer these when present; the tilt→altitude conversion is lossy near vertical |
| `twist` | Present (Windows Ink supports rotation) | **[UNVERIFIED]** | Rarely populated by hardware |
| `tangentialPressure` (pen wheel) | **Not available on Windows** — Ink does not carry it ([R4 §9](../research/R4-electron-gpu-constraints.md)) | Not available | Must be surfaced as unavailable, never as 0.5 |
| Coalesced samples | `getCoalescedEvents()` | Safari 18.2+ | **Mandatory** for the brush engine |
| Predicted samples | `getPredictedEvents()`, Baseline Dec 2024; count is UA-defined | Safari 18.2+ | Latency hiding only; always reconciled |
| Hardware timestamps | **Not available on Windows Ink** — `event.timeStamp` is packet *reception* time and jitters | Reasonable | Velocity is the casualty; see §6.4 |

### 6.2 Normalization

```
pressure:   p' = clamp( (p_raw − p_min) / (p_max − p_min) , 0, 1 )      // per-device calibration,
                                                                        // Preferences > Tools
tilt:       given tiltX, tiltY (radians):
              altitude = atan2( 1 , hypot(tan tiltX, tan tiltY) )        // π/2 = vertical
              azimuth  = atan2( tan tiltY , tan tiltX )
            tiltMag  = 1 − altitude/(π/2)                                 // 0 = vertical, 1 = flat
            (when altitudeAngle/azimuthAngle are present, use them directly and skip the above)

velocity:   v_inst = |Δp| / max(Δt, Δt_nominal)                          // doc px/s
            v      = v + a·(v_inst − v) ,  a = 1 − exp(−Δt/0.030)         // EMA, τ = 30 ms
            v_norm = clamp( v / v_max , 0, 1 )                            // v_max default 2000 doc px/s

direction:  θ = atan2(v_y, v_x) from the SMOOTHED velocity, not from the raw delta
initialDir: latched at the first sample with |Δp| > 2 doc px, held for the stroke
fade:       f = clamp( 1 − dabIndex / fadeSteps , 0, 1 )                  // in DABS, not pixels
distance:   arc length since stroke start, normalized against distanceMax
random:     xoshiro128++ seeded from (strokeSeed, dabIndex, paramId)      // reproducible
```

Two traps worth naming. **Fade is counted in dabs, not pixels** — so the same Fade setting tapers over a different physical distance when spacing or size changes, which is Photoshop's behaviour and surprises everyone once. **`Δt` may be zero**: Windows Ink can deliver consecutive samples with identical timestamps, and dividing by it produces `Inf` velocity and a spike in any velocity-bound parameter. `Δt_nominal` (the median inter-sample interval over the last 32 samples) is the guard.

### 6.3 Per-platform reality, stated plainly

**Windows: Chromium consumes Windows Ink and does not implement WinTab.** There is no browser-level workaround ([R4 §9](../research/R4-electron-gpu-constraints.md)). What that costs, per Wacom's own documentation: no tangential pressure, no upper barrel button, no pen serial numbers, no cursor-type detection, and **no hardware-synced timestamps**.

Consequence one, and it is the **#1 support ticket for every web-based drawing tool**: users must tick the *Windows Ink* checkbox on the Mapping tab of the Wacom driver, and if it is off the app gets **no pressure at all**. Photopea has a long tail of issues about exactly this. The mitigation is a *detector*, not a FAQ entry:

```
On the first pen-down of a session:
  if pointerType === 'pen' and every sample over the first 200 ms reports pressure === 0.5 exactly:
      → set Dynamics.pressure = NaN for the device
      → raise a one-time, dismissable, actionable dialog naming the exact driver checkbox
      → grey out every pressure-bound control in Brush Settings with an explanatory tooltip
```

Doc 01 rates this Diff 1 / M / Phase 2 and doc 01 §4.1 is explicit: build it **before** the brush engine. It is one of the cheapest reputation-defending features in the product.

Consequence two: **velocity and time-based smoothing are compromised on Windows.** `event.timeStamp` is reception time and jitters under load. `getCoalescedEvents()` does carry per-sample timestamps, which helps, but they are still reception-side. Practical rule: velocity-bound dynamics are usable; velocity-bound *effects with visible thresholds* (a hard cutoff at some speed) are not, and the response curve UI should discourage them by defaulting to smooth curves.

Consequence three: if tangential pressure, the upper barrel button, or true hardware timestamps ever become must-haves, the only route is **a native addon implementing WinTab** fed in over IPC — a substantial project, and a common source of the "broken strokes" complaints in Adobe's own WinTab path. Not planned.

**macOS and Linux** do not have the Ink/WinTab problem; pressure and tilt flow through the standard pointer stack. **[UNVERIFIED]** how reliably pressure works under Wayland with `libinput`/`tablet-v2` for all vendors — test GNOME and KDE separately.

**iPad**: §1.4's table. The one thing that cannot be fixed is the latency floor: the PencilKit-class ~9 ms path is not available to web content, so a WKWebView shell will feel measurably laggier than Procreate ([R6 §3.8](../research/R6-cross-platform-strategy.md)).

**Mouse and trackpad** report `pressure === 0.5` while a button is down. `pointerType === 'mouse'` therefore forces `pressure = NaN`, and every pressure sensor falls back to its `off` value — which is why **Brush Pose** (§2.9) matters: it is how a mouse user gets tapered strokes at all.

### 6.4 The response-curve UI

One widget, two consumers. A monotone cubic Hermite curve (Fritsch–Carlson tangent limiting, matching [04 §8.1](04-Document-Model.md)'s Curves) through 2–16 control points, baked to a 256-entry `u8` LUT whenever it changes. The editor shows a **live input indicator** — a dot travelling along the curve at the current sensor value while the pointer is on the canvas — which is the single feature that makes pressure curves tunable rather than guessed at. Presets: Linear, Soft (ease-in), Hard (ease-out), S-curve, and a per-device saved curve.

---

## 7. Difficulty and phase summary

Diff 1–5 (5 = hardest), MoSCoW scoped to a first professional MVP, Phase per [`09-Implementation-Roadmap.md`](09-Implementation-Roadmap.md). **Every row is copied from [`01-Feature-Inventory-and-Prioritization.md`](01-Feature-Inventory-and-Prioritization.md)** except the four marked ⚠, which are rows doc 01 does not carry; those are proposals for doc 01 to absorb.

| Tool / subsystem | Doc 01 source | Diff | MoSCoW | Phase |
|---|---|---|---|---|
| **Tool framework, input pipeline, state machines** ⚠ | *(new — implied by §9 "Options bar" 3/M/2)* | 3 | M | 1 |
| Coalesced input sampling | §4.1 | 2 | M | 2 |
| Predicted input | §4.1 | 2 | C | 5 |
| Windows Ink driver detection | §4.1 | 1 | M | 2 |
| Pressure / tilt / rotation input | §4.1 | 3 | M | 2 |
| Velocity input | §4.1 | 1 | C | 3 |
| **Brush engine core** (§2.1–2.3, 2.7, 2.8) | §4.1 | 4 | M | 2 |
| Flat dab buffer (`FixedBuffer`, §1.9) | §4.1 | 2 | M | 2 |
| Dab cache + precision dial (§2.6) | §4.1 | 3 | S | 5 |
| Brush Tip Shape | §4.1 | 2 | M | 2 |
| Shape Dynamics | §4.1 | 3 | M | 2 |
| Scattering · Colour Dynamics · Transfer | §4.1 | 2 | S | 3 |
| Texture · Dual Brush | §4.1 | 3 | C | 3 |
| Brush Pose · Noise · Protect Texture | §4.1 | 1 | C | 3 |
| Wet Edges | §4.1 | 2 | C | 3 |
| Build-up / airbrush (§2.8, §2.13) | §4.1 | 2 | S | 3 |
| Smoothing / stabilization (§2.4) | §4.1 | 3 | M | 2 |
| Symmetry (§2.11) | §4.1 | 2 | C | 3 |
| Brush presets + `.ABR` import | §4.1 | 3 | S | 4 |
| Painting cursors | §4.1 | 2 | S | 2 |
| **Selection as an 8-bit mask** (§3.1) | §3 | 3 | M | 1 |
| Marching ants | §3 | 3 | M | 2 |
| Rectangular Marquee | §3 | 2 | M | 2 |
| Elliptical Marquee | §3 | 1 | M | 2 |
| Single Row / Column Marquee | §3 | 1 | C | 2 |
| Marquee Style (Normal/Fixed Ratio/Fixed Size) | §3 | 1 | S | 2 |
| Combine modes (+ Exclude) | §3 | 2 | M | 2 |
| Feather at creation · Anti-alias toggle | §3 | 1 | M | 2 |
| Lasso · Polygonal Lasso | §3 | 1 | M | 2 |
| Magnetic Lasso (§3.5) | §3 | 3 | S | 3 |
| Magic Wand (§3.6) | §3 | 2 | M | 2 |
| Quick Selection (§3.7) | §3 | 4 | S | 3 |
| Colour Range (§3.8) | §3 | 3 | M | 3 |
| Object Selection · Select Subject | §3, §11 | 5 | W | 6 |
| Select Sky | §3, §11 | 4 | W | 6 |
| Modify: Expand · Contract · Feather | §3 | 1 | M | 2 |
| Modify: Border · Grow · Similar | §3 | 1 | S | 3 |
| Modify: Smooth | §3 | 2 | S | 3 |
| Transform Selection (§3.13) | §3 | 2 | S | 3 |
| Quick Mask (§3.11) | §3 | 2 | M | 2 |
| Save / Load Selection to channel | §3 | 2 | M | 2 |
| Select and Mask workspace (§3.12) | §3 | 4 | S | 4 |
| Refine Edge Brush / matting (§3.12) | §3 | 4 | S | 4 |
| Decontaminate Colours (§3.12) | §3 | 3 | C | 4 |
| **Move tool** ⚠ | *(new — doc 01 has no Move row)* | 2 | M | 1 |
| Align / Distribute | §2.3 | 2 | S | 3 |
| Artboards (Artboard sub-tool) | §1 | 4 | C | 6 |
| Crop tool (§4.2) | §1 | 3 | M | 2 |
| Crop overlays | §1 | 1 | C | 3 |
| Perspective Crop | §1 | 3 | C | 3 |
| Content-Aware Crop fill | §1 | 4 | W | 6 |
| Slice / Slice Select | §1 | 3 | W | 6 |
| Frame tool | §1 | 3 | W | 6 |
| Eyedropper (§4.3) | §4.2 | 2 | M | 2 |
| Colour Sampler · Ruler | §4.2 | 1 | C | 3 |
| Note tool | §4.2 | 1 | C | 6 |
| Count tool | §4.2 | 2 | W | 6 |
| Spot Healing Brush (§4.4) | §4.2 | 4 | M | 3 |
| Healing Brush (Poisson, §4.4) | §4.2 | 4 | M | 3 |
| Patch | §4.2 | 3 | S | 3 |
| Content-Aware Move | §4.2 | 4 | W | 6 |
| Red Eye | §4.2 | 1 | C | 3 |
| Clone Stamp (§4.5) | §4.2 | 3 | M | 2 |
| Clone Source panel | §4.2 | 3 | C | 4 |
| Pattern Stamp | §4.2 | 1 | C | 6 |
| Brush tool | §4.2 | 2 | M | 2 |
| Pencil tool | §4.2 | 1 | S | 2 |
| Colour Replacement | §4.2 | 2 | C | 3 |
| Mixer Brush (§2.10) | §4.2 | 4 | C | 6 |
| History Brush | §4.2 | 3 | C | 3 |
| Art History Brush | §4.2 | 2 | W | 6 |
| Eraser | §4.2 | 1 | M | 2 |
| Erase to History | §4.2 | 1 | C | 3 |
| Background Eraser (§4.7) | §4.2 | 3 | C | 3 |
| Magic Eraser | §4.2 | 1 | C | 3 |
| Gradient — Linear (§4.8) | §4.2 | 2 | M | 2 |
| Gradient — Radial / Angle / Reflected / Diamond | §4.2 | 1 | M | 2 |
| Gradient dithering (§4.8) | §4.2 | 1 | M | 2 |
| Gradient interpolation method | §4.2 | 2 | S | 3 |
| Gradient editor (incl. noise gradients) | §4.2 | 3 | M | 2 |
| On-canvas gradient editing | §4.2 | 2 | C | 3 |
| Paint Bucket | §4.2 | 2 | M | 2 |
| Blur tool · Sharpen tool | §4.2 | 1 | S | 2 |
| Smudge tool (§4.9) | §4.2 | 2 | S | 2 |
| Dodge tool (§4.10) | §4.2 | 2 | M | 2 |
| Burn tool · Sponge tool | §4.2 | 1 | M / S | 2 |
| Pen tool (§4.11) | §7 | 3 | M | 3 |
| Freeform Pen | §7 | 2 | C | 3 |
| Curvature Pen | §7 | 2 | S | 3 |
| Add / Delete / Convert Anchor | §7 | 2 | M | 3 |
| Path Selection / Direct Selection (§4.13) | §7 | 2 | M | 3 |
| Shape layers: Rect / Ellipse / Line / Polygon / Custom (§4.14) | §7 | 3 | S | 3 |
| Live shape properties | §7 | 2 | S | 3 |
| Boolean path operations | §7 | 3 | S | 3 |
| Stroke options (caps/joins/dashes/align) | §7 | 3 | S | 3 |
| Path ↔ selection conversion | §7 | 2 | M | 3 |
| Point type · Paragraph type (§4.12) | §7 | 4 / 3 | S | 3 |
| Type on a path · Warp Text | §7 | 3 / 2 | C / S | 3 |
| Type mask tools | §7 | 1 | C | 3 |
| Text shaping (`rustybuzz`) | §7 | 4 | S | 3 |
| Font fallback | §7 | 3 | M | 3 |
| Vertical type | §7 | 2 | C | 6 |
| Hand / Zoom / Rotate View (§4.15) | §9 "Zoom / pan / rotate view" | 3 | M | 1 |
| Tool presets (§5.1) | §9 | 2 | S | 3 |
| Toolbar customization (§5.3) | §9 | 2 | C | 3 |

**Deliberate divergences from doc 01**, all four flagged ⚠ above:

1. **Move tool** — doc 01 §4 has rows for Align/Distribute and for transforms but **no row for the Move tool itself**. Proposed: Diff 2 / M / **Phase 1**, because a document you cannot move a layer in is not testable, and it is a prerequisite for the Phase 1 tile/compositor work.
2. **Tool framework + input pipeline** — doc 01 covers its *pieces* (options bar 3/M/2, coalesced input 2/M/2, painting cursors 2/S/2) but not the framework itself. Proposed: Diff 3 / M / **Phase 1**, ahead of the brush engine, because every tool depends on it and retrofitting a state-machine contract onto eight built tools is a rewrite.
3. **Hand / Zoom / Rotate View at Phase 1** — doc 01 §9 rates "Zoom / pan / rotate view" 3/M/**1**, which this table adopts. Note that doc 01 §4.2's *painting* tools sit at Phase 2, so navigation genuinely precedes painting; that ordering is intentional, not an error.
4. **Selection-as-mask at Phase 1** — doc 01 §3 says Phase 1 for the representation and Phase 2 for every tool that produces one. Adopted verbatim; called out because it reads like an inconsistency and is not: the *data structure* lands with the document model, the *tools* land a phase later.

No difficulty score in this table differs from doc 01's. Where doc 01 gives a range across a family (e.g. Burn 1 / Sponge 1 with different MoSCoW), the row carries both.

---

## 8. Open questions

| ID | Question | Why it is open | Resolution path | Decide by |
|---|---|---|---|---|
| **OQ-06-01** | Is the smoothstep hardness falloff (§2.5) a close enough match to Photoshop's soft round brush? | Adobe's hardness curve is unpublished; §2.5 is `[INFERRED]`. | Golden-image test: paint one dab at hardness 0/25/50/75/100 in Photoshop at D = 200, extract the alpha profile along a radius, fit against smoothstep / linear / Gaussian / cubic. Cheap and decisive. | Phase 2 |
| **OQ-06-02** | Does Photoshop's Opacity really cap a *whole stroke* under Airbrush, or does an airbrush held still exceed it? | §2.8 asserts a hard cap for both cases; Krita's "build-up" mode explicitly does not cap, and the terminology collision suggests some products do the other thing. The entire accumulator design (§2.7) rests on the cap. | Empirical: Airbrush on, Opacity 20, Flow 100, hold still for 10 s on white, sample the result. | **Phase 2 — blocking**, it is the accumulator's core assumption |
| **OQ-06-03** | Is the dab-cache precision dial user-facing (Krita ships 1–5) or fixed at level 3? | [OQ-01-12](01-Feature-Inventory-and-Prioritization.md) asks the same. Krita reports 2× benchmark / ~20 % felt gains, which argues for exposing it; a hidden dial is one fewer support surface. | §2.6 currently specifies the dial with a default of 3. Recommend: **ship it hidden at 3 in Phase 2, expose in Preferences > Performance in Phase 5** once there is telemetry on whether anyone would move it. Closes OQ-01-12. | Phase 5 |
| **OQ-06-04** | Does mask generation for very large brushes need to move to the GPU? | §2.12 concludes CPU for everything, on a `[INFERRED]` throughput model, not measurements. The 1 000 px / 1 % spacing case is ~20 % of a core *uncached*, and that case is also the one the cache refuses. | Benchmark the §2.12 table on the Phase 2 build across Windows/macOS/Linux and iPad. Escalation is mask-generation-only on the GPU with a persistent staging texture; accumulation stays on CPU regardless. | Phase 3 |
| **OQ-06-05** | Which subtract formula does Photoshop use on fractional coverage — `min(a, 1−b)`, `a·(1−b)`, or `max(0, a−b)`? | §3.3 picks the Zadeh form for family consistency; the three agree when `b ∈ {0,1}` and differ only where both operands are fractional. `[UNVERIFIED]`. | Golden test: two 20 px-feathered ellipses, 50 % overlap, subtract; read the coverage along the overlap centreline. | Phase 2 |
| **OQ-06-06** | Is the Magic Wand's tolerance metric really L∞ per channel, and is the flood fill 4- or 8-connected? | §3.6 is `[INFERRED]` on both, and doc 01 §3 flags the metric as parity-relevant. | Two golden tests: a synthetic per-channel ramp for the metric; a diagonal single-pixel chain for connectivity. | Phase 2 |
| **OQ-06-07** | What is Photoshop's Feather radius → Gaussian σ mapping? | §3.10 assumes `σ = R/2` `[INFERRED]`. Every Modify op and Select-and-Mask's Feather inherit the answer. | Feather a hard-edged square by R = 10/50/200, extract the edge profile, fit σ. | Phase 2 |
| **OQ-06-08** | Does the Transfer section's per-dab Opacity fold into Flow exactly (§2.9), or must the stroke be segmented into constant-opacity runs? | The fold is exact only when `o_dab ≤ o_stroke`; §2.9 clamps otherwise. Segmentation is exact but seams at run boundaries. | Compare a pressure-bound-Opacity stroke against Photoshop at three pressure profiles. If the fold is visibly wrong, the fallback is per-run segmentation with cross-faded run boundaries. | Phase 3 |
| **OQ-06-09** | Do we ship Photoshop's Select and Mask brush set or Photopea's trimap painter? | [OQ-01-08](01-Feature-Inventory-and-Prioritization.md), restated here because §3.12's algorithms serve either UI and the choice is purely UX. The trimap is simpler and arguably clearer; it diverges from every user's muscle memory. | UX decision, not an engineering one. §3.12's matting solve is unaffected either way, so the decision can be deferred to the start of Phase 4 without blocking anything. | Phase 4 |
| **OQ-06-10** | Is ONNX Runtime Web + WebGPU actually viable for §3.9's model-backed selection, and are the candidate weights redistributable? | Doc 01 §11 states plainly that the research corpus contains **no** evaluation of ONNX Runtime Web or WebNN, and this document's licence claims (SAM/MobileSAM/U²-Net as Apache-2.0) are `[INFERRED]` and unaudited. | Two independent tracks: (a) a runtime spike benchmarking MobileSAM int8 on Chromium desktop and WKWebView, measuring encoder latency, decoder latency and peak memory against Spine C3's 400 MB iPad ceiling; (b) a formal licence audit of weights *and* training data. Neither may be skipped. | Phase 5, before any Phase 6 commitment |
| **OQ-06-11** | Does the `sourcePath` fast path for boolean combination (§3.3) cover enough cases to justify carrying the field? | It is what removes the anti-aliasing seam on marquee-on-marquee unions, but it is invalidated by any raster write and by feather-at-creation. If most real combinations involve a wand or a feather, the field is dead weight. | Instrument the Phase 2 build: count boolean ops where both operands have a valid path. If < 20 %, drop the field and accept the seam (documenting it), which also simplifies Transform Selection. | Phase 3 |
| **OQ-06-12** | Does Expand/Contract on a *feathered* selection harden the edge in Photoshop, as §3.10's binarize-then-EDT implies? | `[INFERRED]`. A non-binarizing formulation (offsetting the level set of the fractional mask) is possible but ill-defined where coverage is flat. | Golden test: feather 20, expand 10, read the edge profile. If Photoshop preserves the feather, switch to level-set offsetting with the 0.5 iso-contour and a coverage-preserving remap. | Phase 3 |

---

## 9. Conformance note

Every algorithm, difficulty and phase in this document is subordinate to [`_SPINE.md`](_SPINE.md). Two Spine amendments are load-bearing here and are implemented rather than merely cited: **A3/ADR-015** (`FixedBuffer` — §1.9 owns its behavioural invariants FB1–FB5, [`04` §5.9](04-Document-Model.md) owns the type definition; together they answered [OQ-01-01](01-Feature-Inventory-and-Prioritization.md) in the affirmative, and doc 01 has closed it), and **C7** (§2.12's CPU conclusion, which removes the need for a separate WebGL2 painting path entirely).

Where this document diverges from a research source it says so inline. Where an algorithm is a genuine research problem — Select Subject (§3.9), Content-Aware Fill (§4.4), Refine Edge matting (§3.12), Quick Selection (§3.7) — it says so plainly and gives a phased degradation path with a working classical fallback, rather than a plan that assumes the hard part will work out.
