# Psyclone — Feature Inventory and Prioritization

> **Status:** Draft 1. Conforms to [`_SPINE.md`](_SPINE.md). Where this document and the Spine disagree, the Spine wins.
> **Owns:** every feature, its difficulty, its MoSCoW rating, its phase. **Does not own:** implementation detail (see `03`–`08`), product rationale (see [`00-Vision-and-Scope.md`](00-Vision-and-Scope.md)).
> **Baseline for "Photoshop behavior":** Adobe Photoshop desktop 2024–2025 (v25–v26), per [`R5`](../research/R5-photoshop-features-ui.md).
> **Last updated:** 2026-08-05

---

## Scoring legend

Every table in this document uses the same seven columns and the same scales.

### Diff — implementation difficulty, 1–5

Calibrated against the Spine's honesty clause (§7): one developer with AI assistance, where AI multiplies boilerplate productivity substantially and architecture/debugging productivity only modestly.

| Diff | Means | Person-time budget |
|---|---|---|
| **1** | A day. Wiring, a dialog, a menu item over existing core capability. | ~1 day |
| **2** | A week. One self-contained algorithm or one panel with state. | ~5 days |
| **3** | A month. A subsystem, or an algorithm with a correctness bar and a test corpus. | ~20 days |
| **4** | A quarter. A subsystem with cross-cutting effects on the document model, the compositor, or the file format. | ~60 days |
| **5** | Multi-quarter or a research project. Requires an unknown to be resolved before an estimate is even possible. | ~130 days |

**Diff is not weighted by risk.** A Diff-3 with a known algorithm and a Diff-3 with an unverified Photoshop behavior cost the same on paper and do not in practice; the Notes column carries that warning.

### MoSCoW — scoped to a **first professional MVP**, not to eventual parity

| Mark | Means |
|---|---|
| **M** | Must. A professional cannot do paid client work without it. Absence is disqualifying. |
| **S** | Should. Expected by professionals; its absence is a daily irritation but has a workaround. |
| **C** | Could. Genuine value, no workflow blocked. |
| **W** | Won't — for now. Deliberately deferred or excluded. Not a promise that it never ships (except where [`00` §5.3](00-Vision-and-Scope.md) says it is out). |

### Phase — matching the roadmap in `09-Implementation-Roadmap.md`

| # | Phase | Theme |
|---|---|---|
| **0** | Foundations | Build, shells, IPC boundary, CI, artefacts |
| **1** | Core Engine | Tiles, COW, compositor, blend modes, history, PSD read |
| **2** | Editing MVP | Tools, selections, transform, brush, basic adjustments, PSD write |
| **3** | Pro Features | Layer styles, smart objects/filters, type, vector, full adjustment set |
| **4** | Fidelity | Round-trip contract, corpus gate, opaque preservation, colour correctness |
| **5** | Performance / iPad | Scratch, mipmaps, budgets, touch UI, iPadOS shell |
| **6** | Ecosystem | Actions, scripting, CLI, extra formats, long-tail filters |

### Ref — the best open-source implementation to study

`Photopea` = observed behavior, cited to its docs. `GIMP` = file + function. `Krita` = class or header. `ag-psd` = the PSD library adopted per ADR-008. `R1`–`R6` = this project's research documents, which carry the primary citations.

### Marks used in cells

`[INFERRED]` = not established by the research; my judgement, verify before building. `[UNVERIFIED]` = the research itself flagged this as uncertain. A cell with neither is grounded in a cited source in `R1`–`R6`.

---

## 1. Document Model

| Feature | Photoshop behavior (1 sentence, precise) | Diff | MoSCoW | Phase | Ref | Notes |
|---|---|---|---|---|---|---|
| New document | `File > New…` opens a preset browser (Photo/Print/Art & Illustration/Web/Mobile/Film & Video) with width, height, resolution, colour mode, bit depth, background contents and an Artboards checkbox. | 2 | M | 1 | [R5 §2](../research/R5-photoshop-features-ui.md) | Preset library is data, not code; ship a small honest set rather than Adobe's. |
| Open | `File > Open…` dispatches on file signature, not extension, and converts non-native formats into an editable document. | 2 | M | 1 | ag-psd `readPsd` | Signature sniffing is required: PSD and PSB share the `8BPS` signature and differ only in the version field. |
| Open Recent | Persisted MRU list, cleared from a submenu. | 1 | S | 2 | [R4 §7](../research/R4-electron-gpu-constraints.md) | Electron `app.addRecentDocument` gives OS-level integration free. |
| Save (native) | `Ctrl/⌘+S` writes the document in its current format, in place, preserving all editable state. | 3 | M | 2 | — | Native `.psy`; see OQ-01-02 on whether it is a PSD superset. |
| Save As | Format-selecting save with per-format option dialogs and a "save a copy" distinction. | 2 | M | 2 | [Photopea](https://www.photopea.com/learn/opening-saving) | Photopea splits this into `Save as PSD` and `Export As ▸` — a cleaner model worth copying. |
| Save a Copy | Writes a flattened/alternate-format copy without changing the document's own path or dirty state. | 1 | S | 2 | — | |
| Revert | `F12` discards all changes and re-reads the file from disk, as a single undoable step. | 1 | S | 2 | — | Must be one history entry, not a history clear. |
| Close / Close All / Close Others | Per-document close with a dirty-state prompt. | 1 | M | 2 | — | |
| Duplicate document | `Image > Duplicate…` creates a new in-memory document, optionally merged. | 2 | C | 3 | Krita [`kis_paint_device.h`](https://invent.kde.org/graphics/krita/-/blob/master/libs/image/kis_paint_device.h) | O(1) with COW tiles: duplication shares tiles until written. |
| Multiple documents | Multiple open documents as tabs, with `Ctrl+Tab` cycling and tear-off to a floating window. | 3 | M | 2 | Spine ADR-005 | One document = one renderer process; tabs are `WebContentsView`s. Memory cost is per-tab and real. |
| Canvas Size | `Alt+Ctrl/⌘+C` resizes the canvas without resampling, using a 3×3 anchor grid, a Relative checkbox, and a canvas-extension colour. | 2 | M | 2 | [R5 §2](../research/R5-photoshop-features-ui.md) | Cheap on a tiled model — it is an origin shift plus a bounds change, not a pixel copy. |
| Image Size | `Alt+Ctrl/⌘+I` resamples the whole document to new pixel dimensions or a new resolution, with a chained W/H/Resolution relationship. | 3 | M | 2 | [R5 §2](../research/R5-photoshop-features-ui.md) | Must resample every layer, every mask, and every vector/type layer's rasterization independently. |
| Resample: Nearest Neighbour | Point sampling; preserves hard edges, used for pixel art and masks. | 1 | M | 2 | — | Also the correct default for indexed and 1-bit data. |
| Resample: Bilinear | Weighted average of the 4 nearest texels. | 1 | M | 2 | — | |
| Resample: Bicubic | Cubic convolution over 4×4 texels; Photoshop's general-purpose default. | 2 | M | 2 | — | Match Photoshop's `a = -0.5` Catmull-Rom-like kernel; verify against reference output. `[INFERRED]` on the exact coefficient. |
| Resample: Bicubic Smoother | Bicubic tuned for enlargement (softer kernel, less ringing). | 2 | S | 3 | — | Photoshop does not document its kernels; derive from reference images. `[INFERRED]` |
| Resample: Bicubic Sharper | Bicubic tuned for reduction, with a post-sharpen. | 2 | S | 3 | — | `[INFERRED]` on the sharpening amount. |
| Resample: Preserve Details 2.0 | Edge-aware upscaling with a noise-reduction slider. | 4 | W | 6 | — | Adobe's is ML-assisted in recent versions; a classical edge-directed approximation is the honest substitute. `[INFERRED]` |
| Resample: Automatic | Chooses Bicubic Smoother for enlargement, Bicubic Sharper for reduction. | 1 | S | 3 | — | Trivial once the two exist. |
| Crop tool | Non-destructive canvas crop with straighten, overlay guides, ratio presets, and a **Delete Cropped Pixels** toggle. | 3 | M | 2 | [R5 §1](../research/R5-photoshop-features-ui.md) | "Non-destructive" here means pixels outside the canvas survive if the toggle is off — the document model must support content beyond canvas bounds from day one. |
| Crop overlays | Rule of Thirds, Grid, Diagonal, Triangle, Golden Ratio, Golden Spiral. | 1 | C | 3 | [R5 §1](../research/R5-photoshop-features-ui.md) | Pure UI drawing. |
| Perspective Crop | Crops and applies a perspective correction from 4 dragged corners. | 3 | C | 3 | — | Needs the same homography solver as Perspective transform; build once. |
| Content-Aware Crop fill | Fills newly exposed areas on rotate/straighten via content-aware fill. | 4 | W | 6 | — | Blocked on inpainting; see §11. |
| `Image > Crop` | Crops to the current selection's bounding box. | 1 | M | 2 | — | |
| Trim | `Image > Trim…` removes uniform borders based on Transparent Pixels, Top-Left Pixel Colour, or Bottom-Right Pixel Colour, per selectable edge. | 2 | S | 3 | [R5 §2](../research/R5-photoshop-features-ui.md) | |
| Reveal All | Expands the canvas to include all off-canvas layer content. | 1 | S | 3 | — | Free once layers can exceed canvas bounds. |
| Image Rotation 180 / 90 CW / 90 CCW | Rotates the entire document, all layers, losslessly. | 2 | M | 2 | [R5 §2](../research/R5-photoshop-features-ui.md) | 90° multiples are tile transposes — no resampling, must stay exact. |
| Image Rotation Arbitrary | Rotates the document by an arbitrary angle, expanding the canvas and resampling. | 2 | S | 3 | — | |
| Flip Canvas Horizontal / Vertical | Mirrors the whole document. | 1 | M | 2 | — | |
| Artboards | Always-top-level containers with their own bounds, background colour, ruler origin and guides; layers auto-nest into the artboard whose bounds contain them. | 4 | C | 6 | [R5 §7.6](../research/R5-photoshop-features-ui.md), [Photopea](https://www.photopea.com/learn/artboards) | Photopea confirms the non-nesting rule. Touches the document model, the layer tree, export, and PSD I/O — hence Diff 4 despite looking like a UI feature. |
| Guides | Dragged from a ruler with the Move tool; drag back to delete; `Alt`-drag flips orientation; per-document. | 2 | M | 2 | [R5 §8](../research/R5-photoshop-features-ui.md) | Photopea: guides are per-document, the grid is global. |
| New Guide / New Guide Layout | Numeric guide placement and column/row/gutter layouts. | 2 | S | 3 | [R5 §2](../research/R5-photoshop-features-ui.md) | |
| Guides From Shape | Generates guides from the selected layer's or shape's bounds. | 1 | C | 3 | — | |
| Lock Guides | Prevents accidental guide dragging. | 1 | S | 3 | — | |
| Grid | A global (not per-document) configurable grid with subdivisions. | 1 | S | 2 | [Photopea](https://www.photopea.com/learn/guides-grid-snapping) | |
| Rulers | `Ctrl/⌘+R`; unit-configurable, with a draggable origin. | 2 | M | 2 | [R5 §4.2](../research/R5-photoshop-features-ui.md) | |
| Snapping | `View > Snap` master toggle plus targets: **Guides, Grid, Layer, Slices, Document Bounds, All, None**; grid snapping is unavailable while the grid is hidden; holding `Ctrl` suspends snapping during a Move. | 3 | M | 2 | [Adobe](https://helpx.adobe.com/photoshop/using/positioning-elements-snapping.html) | A snapping *engine* with per-target priority, not per-tool ad-hoc code. Underestimating this is a classic mistake. |
| Smart Guides | Magenta alignment guides during drag/transform, with spacing/dimension labels when `Alt` is held. | 3 | S | 3 | [R5 §8](../research/R5-photoshop-features-ui.md) | Needs a live spatial index of layer bounds. |
| Document colour mode | `Image > Mode ▸`: Bitmap, Grayscale, Duotone, Indexed, RGB, CMYK, Lab, Multichannel. | 4 | S | 6 | [R5 §2](../research/R5-photoshop-features-ui.md) | v1 is RGB + Grayscale only per Spine §3. CMYK read-only until v3; note `ag-psd` *throws* on CMYK today (the decode branch exists but is unreachable — [R2 §5.3](../research/R2-psd-format-agpsd.md)). |
| Bit depth 8 / 16 / 32 | `Image > Mode ▸ 8/16/32 Bits/Channel` converts the whole document's precision. | 4 | S | 5 | Spine §3 | 8-bit v1, 16-bit v2, 32-bit v3. High-bit-depth PSD layer data lives in `Lr16`/`Lr32` tagged blocks, not the normal layer slot ([R2 §7.3](../research/R2-psd-format-agpsd.md)). |
| Resolution / DPI | A metadata value in pixels-per-inch/cm that drives print size, type point size and effect scaling — never pixel data. | 1 | M | 1 | — | Must be in the model from day one; retrofitting DPI into type metrics is painful. |
| Metadata (XMP / File Info) | `File > File Info…` edits XMP: title, author, copyright, description, camera data. | 2 | S | 4 | [R2 §1.3](../research/R2-psd-format-agpsd.md) | For the round-trip contract, unmodelled metadata must be **preserved verbatim**, which is cheaper than modelling it. |
| Place Embedded | Places an external file as an embedded smart object with a transform in progress. | 3 | S | 3 | [R5 §7.1](../research/R5-photoshop-features-ui.md) | Blocked on smart objects. |
| Place Linked | Places an external file as a *linked* smart object that shows modified/missing badges and needs `File > Package…`. | 3 | C | 4 | [R5 §7.1](../research/R5-photoshop-features-ui.md) | Adds a filesystem-watching dependency and a "missing link" UX. |
| Frames (Frame tool) | A rectangular/elliptical container that auto-masks placed content as a smart object. | 3 | W | 6 | [R5 §7.6](../research/R5-photoshop-features-ui.md) | Photopea has no Frame tool at all; low expectation, low priority. |
| Slices | Draws export regions; slices from guides; per-slice export options. | 3 | W | 6 | [Photopea](https://www.photopea.com/learn/slices) | A web-workflow relic. Export-As with per-layer/artboard output covers the modern need. |
| Pattern Preview | Tiles the canvas live to design seamless patterns. | 2 | C | 6 | — | Cheap and delightful once the viewport is tile-aware. |
| Print | OS print dialog with scale, position, and colour-management options. | 3 | C | 6 | [R4 §5](../research/R4-electron-gpu-constraints.md) | Print colour management is a second full colour path; do not treat as a checkbox. |

---

## 2. Layers and Compositing

**This section is the critical path.** The compositor blocks nearly every other subsystem (see the dependency graph, §D).

### 2.1 Layer types

| Feature | Photoshop behavior (1 sentence, precise) | Diff | MoSCoW | Phase | Ref | Notes |
|---|---|---|---|---|---|---|
| Pixel layer | An arbitrarily positioned raster surface whose bounds are independent of, and may exceed, the canvas. | 3 | M | 1 | Krita [`kis_paint_device.h`](https://invent.kde.org/graphics/krita/-/blob/master/libs/image/kis_paint_device.h) | Krita's infinite-canvas-with-default-pixel model; `extent()` vs `exactBounds()` vs `nonDefaultPixelArea()` is the right API triple. |
| Background layer | A special opaque, locked, bottom-most layer that cannot have transparency until converted. | 1 | M | 1 | ag-psd | PSD encodes it by convention; getting it wrong shifts the whole layer index. |
| Layer group | A folder that composites its children, defaulting to **Pass Through**, with its own opacity, mask and blend mode. | 4 | M | 1 | [R3 §4.5](../research/R3-blend-modes-compositing.md) | Pass-through cannot be evaluated as a sub-render — children need live access to the accumulating backdrop. This single fact shapes the render graph. |
| Adjustment layer | A parameterized, non-destructive colour operation affecting all layers beneath it in the same group, carrying an auto-created mask, blend mode, opacity and clip-to-below. | 4 | M | 2 | [Adobe](https://helpx.adobe.com/photoshop/using/color-adjustments.html) | 16 types; see §5.1. The *layer type* is Diff 4; each individual adjustment is scored separately. |
| Fill layer: Solid Colour | A layer whose content is a single colour, with a mask. | 1 | M | 2 | [R5 §5.1](../research/R5-photoshop-features-ui.md) | |
| Fill layer: Gradient | A layer whose content is a live, re-editable gradient. | 2 | M | 2 | [R5 §5.1](../research/R5-photoshop-features-ui.md) | Dragging a gradient preset onto a layer creates one of these. |
| Fill layer: Pattern | A layer whose content is a tiled, re-editable pattern with scale and origin. | 2 | S | 3 | [R5 §5.1](../research/R5-photoshop-features-ui.md) | |
| Shape layer | A vector path plus fill and stroke, rendered at document resolution and re-editable. | 4 | S | 3 | [Photopea](https://www.photopea.com/learn/vector-graphics) | |
| Type layer | A text run with character/paragraph attributes, rasterized on demand and re-editable. | 5 | S | 3 | [R2 §4](../research/R2-psd-format-agpsd.md) | Diff 5 because PSD `EngineData` plus shaping plus fallback plus the `Rendered` sub-tree is a research project, not a feature. |
| Smart object (embedded) | A container wrapping source data whose transforms apply to the *rendering*, not the source, so scaling down then up recovers full detail. | 4 | S | 3 | [Photopea](https://www.photopea.com/learn/smart-objects) | Duplicating shares the source; `New Smart Object via Copy` breaks the link. |
| Smart object (linked) | The same, but the source is an external file with modified/missing tracking. | 3 | C | 4 | [R5 §7.1](../research/R5-photoshop-features-ui.md) | |
| Smart object stack modes | Multi-layer smart objects can render as Mean, Median, Maximum, Minimum, Range, Skewness, Std Dev, Summation, Variance, Entropy, Kurtosis. | 2 | W | 6 | [R5 §7.1](../research/R5-photoshop-features-ui.md) | Cheap once smart objects exist; astro/noise-reduction niche. |
| Artboard layer | A top-level-only container; see §1. | 4 | C | 6 | [R5 §7.6](../research/R5-photoshop-features-ui.md) | |
| Video / timeline layer | Frame-based or video-source layers on a timeline. | 5 | W | — | Spine §0 | **Out of scope permanently.** Photopea exceeds Photoshop here; we do not compete. |
| 3D layer | Discontinued from Photoshop beginning with v22.5 (2021); the 3D menu, panel and workspace are absent from current builds. | — | W | — | [Adobe](https://helpx.adobe.com/photoshop/kb/3d-faq.html) | **Never build.** Parity with a deleted feature. Exact removal version `[UNVERIFIED]` per [R5 §2](../research/R5-photoshop-features-ui.md). |

### 2.2 Blend modes — all 27, with PSD 4CC keys

All keys verified in [R3 §1](../research/R3-blend-modes-compositing.md); they are the canonical wire values per Spine §6. Note the two four-character keys that end in a space: `mul ` and `div `.

| Feature | Photoshop behavior (1 sentence, precise) | Diff | MoSCoW | Phase | Ref | Notes |
|---|---|---|---|---|---|---|
| Normal `norm` | `B = Cs`; the source replaces the backdrop, modulated by alpha. | 1 | M | 1 | [R3 §1.1](../research/R3-blend-modes-compositing.md) | |
| Dissolve `diss` | Not a blend function — a stochastic per-pixel threshold on alpha producing a dithered result. | 2 | S | 3 | [R3 §1.7](../research/R3-blend-modes-compositing.md) | The RNG must be deterministic per pixel position or undo/redo and re-render will differ. No open-source tool reproduces Photoshop's exact noise. |
| Darken `dark` | `B = min(Cb, Cs)` per channel. | 1 | M | 1 | [R3 §1.2](../research/R3-blend-modes-compositing.md) | |
| Multiply `mul ` | `B = Cb · Cs`. | 1 | M | 1 | [R3 §1.2](../research/R3-blend-modes-compositing.md) | The trailing space in the key is real and is a classic bug source. |
| Colour Burn `idiv` | Inverse-divide burn; darkens the backdrop by increasing contrast, with a documented division-by-zero case. | 2 | M | 1 | [R3 §1.8](../research/R3-blend-modes-compositing.md) | Key name is `idiv`, not what you would guess. Edge cases at 0 and 1 must match exactly. |
| Linear Burn `lbrn` | `B = clamp01(Cb + Cs − 1)`. | 1 | M | 1 | [R3 §1.2](../research/R3-blend-modes-compositing.md) | |
| Darker Colour `dkCl` | Non-separable: picks whichever of the two *colours* has the lower luminance, whole-pixel. | 2 | M | 1 | [R3 §1.10](../research/R3-blend-modes-compositing.md) | Cannot be evaluated per channel. Has no default keyboard shortcut. |
| Lighten `lite` | `B = max(Cb, Cs)`. | 1 | M | 1 | [R3 §1.3](../research/R3-blend-modes-compositing.md) | |
| Screen `scrn` | `B = Cb + Cs − Cb·Cs`. | 1 | M | 1 | [R3 §1.3](../research/R3-blend-modes-compositing.md) | |
| Colour Dodge `div ` | Divide-based dodge; brightens by decreasing contrast, with a documented saturation case. | 2 | M | 1 | [R3 §1.8](../research/R3-blend-modes-compositing.md) | Trailing space in the key. |
| Linear Dodge (Add) `lddg` | `B = clamp01(Cb + Cs)`. | 1 | M | 1 | [R3 §1.3](../research/R3-blend-modes-compositing.md) | |
| Lighter Colour `lgCl` | Non-separable counterpart of Darker Colour. | 2 | M | 1 | [R3 §1.10](../research/R3-blend-modes-compositing.md) | |
| Overlay `over` | `B(Cb,Cs) = HardLight(Cs, Cb)` — the argument swap is the definition. | 1 | M | 1 | [R3 §1.4](../research/R3-blend-modes-compositing.md) | |
| Soft Light `sLit` | A gentler contrast curve with a piecewise definition around `Cb = 0.25`. | 2 | M | 1 | [R3 §1.9](../research/R3-blend-modes-compositing.md) | Photoshop's is *not* the W3C formula in every implementation lineage; verify against reference output. |
| Hard Light `hLit` | `Cs ≤ 0.5 → Multiply(Cb, 2Cs)`, else `Screen(Cb, 2Cs−1)`. | 1 | M | 1 | [R3 §1.4](../research/R3-blend-modes-compositing.md) | |
| Vivid Light `vLit` | `Cs ≤ 0.5 → ColorBurn(Cb, 2Cs)`, else `ColorDodge(Cb, 2Cs−1)`. | 2 | M | 1 | [R3 §1.4](../research/R3-blend-modes-compositing.md) | Inherits both burn and dodge edge cases. |
| Linear Light `lLit` | `B = clamp01(Cb + 2Cs − 1)`. | 1 | M | 1 | [R3 §1.4](../research/R3-blend-modes-compositing.md) | |
| Pin Light `pLit` | `Cs ≤ 0.5 → min(Cb, 2Cs)`, else `max(Cb, 2Cs−1)`. | 1 | M | 1 | [R3 §1.4](../research/R3-blend-modes-compositing.md) | |
| Hard Mix `hMix` | `B = (Cb + Cs ≥ 1) ? 1 : 0` per channel — a binary posterize. | 1 | M | 1 | [R3 §1.4](../research/R3-blend-modes-compositing.md) | |
| Difference `diff` | `B = abs(Cb − Cs)` per channel. | 1 | M | 1 | [R3 §1.5](../research/R3-blend-modes-compositing.md) | The absolute-value bars are dropped by naive PDF-spec text extraction — a documented trap. |
| Exclusion `smud` | `B = Cb + Cs − 2·Cb·Cs`. | 1 | M | 1 | [R3 §1.5](../research/R3-blend-modes-compositing.md) | Key is `smud`, which is not a typo. |
| Subtract `fsub` | `B = clamp01(Cb − Cs)`. | 1 | M | 1 | [R3 §1.5](../research/R3-blend-modes-compositing.md) | |
| Divide `fdiv` | `B = Cb / Cs` with a defined zero case. | 2 | M | 1 | [R3 §1.11](../research/R3-blend-modes-compositing.md) | |
| Hue `hue ` | `SetLum(SetSat(Cs, Sat(Cb)), Lum(Cb))` — non-separable. | 2 | M | 1 | [R3 §1.6](../research/R3-blend-modes-compositing.md) | The `SetLum`/`SetSat`/`ClipColor` helpers are shared by all four HSL modes; write them once. |
| Saturation `sat ` | `SetLum(SetSat(Cb, Sat(Cs)), Lum(Cb))`. | 1 | M | 1 | [R3 §1.6](../research/R3-blend-modes-compositing.md) | |
| Colour `colr` | `SetLum(Cs, Lum(Cb))`. | 1 | M | 1 | [R3 §1.6](../research/R3-blend-modes-compositing.md) | |
| Luminosity `lum ` | `SetLum(Cb, Lum(Cs))`. | 1 | M | 1 | [R3 §1.6](../research/R3-blend-modes-compositing.md) | |
| Pass Through `pass` | Group-only; the group's children composite directly against the page backdrop rather than an isolated buffer. | 4 | M | 1 | [R3 §4.5](../research/R3-blend-modes-compositing.md) | Not a blend function — a flattening annotation. Group opacity or a group mask on a pass-through group is self-contradictory and Photoshop resolves it per-child. Photoshop bug `15474990` reports pass-through breaking under Gamma 1.00 blending: worth a regression test. |
| Behind `bhnd` (brush-only) | Paints only into transparent areas of the target layer. | 1 | S | 3 | [R5 §4.8](../research/R5-photoshop-features-ui.md) | Tool mode, never a layer mode. |
| Clear `clr ` (brush-only) | Erases to transparency using the brush shape. | 1 | S | 3 | [R5 §4.8](../research/R5-photoshop-features-ui.md) | `[INFERRED]` on the exact 4CC. |
| Lab mode restriction | For Lab documents, Colour Dodge, Colour Burn, Darken, Lighten, Difference, Exclusion, Subtract and Divide are unavailable. | 1 | C | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/layer-opacity-blending.html) | Only matters once Lab exists; the mode list must be document-mode-aware. |
| Blend-mode cycling | `Shift + +/−` steps the list; `Shift+Alt+<letter>` assigns directly, targeting the *tool* if a painting tool is active, else the *layer*. | 1 | S | 3 | [R5 §4.7](../research/R5-photoshop-features-ui.md) | `Shift+Alt+P` collides with the Airbrush toggle; Darker/Lighter Colour have no letter. Verify on a live build before freezing. `[UNVERIFIED]` |

### 2.3 Layer compositing controls

| Feature | Photoshop behavior (1 sentence, precise) | Diff | MoSCoW | Phase | Ref | Notes |
|---|---|---|---|---|---|---|
| Opacity | 0–100 %, scaling the layer's contribution *including* its layer effects. | 1 | M | 1 | [Adobe](https://helpx.adobe.com/photoshop/using/layer-opacity-blending.html) | |
| Fill opacity | 0–100 %, scaling the layer's own pixels but **not** its layer effects. | 2 | M | 1 | [Adobe](https://helpx.adobe.com/photoshop/using/layer-opacity-blending.html) | Two separate uniforms in the composite shader from the start; retrofitting is invasive. Fill-0 + a Stroke effect is a standard idiom. |
| Layer mask | An 8-bit grayscale channel that multiplies the layer's alpha, independently movable via a link toggle. | 3 | M | 1 | Krita — selection-as-paint-device | Model masks as ordinary 8-bit paint devices so they tile, COW and undo for free ([R1 §5](../research/R1-photopea-gimp-krita.md)). |
| Layer mask density / feather | Properties-panel Density and Feather apply non-destructively on top of the mask channel. | 2 | S | 3 | [Photopea](https://www.photopea.com/learn/masks) | Stored in PSD mask parameters; must round-trip. |
| Vector mask | A path-defined mask that can coexist with a raster mask on the same layer. | 3 | S | 3 | [Photopea](https://www.photopea.com/learn/masks) | Blocked on the path engine. |
| Clipping mask | A run of consecutive layers clipped to the base layer's alpha, composited onto the base's fill, then composited into the page using the *base's* blend mode. | 3 | M | 1 | [R3 §5](../research/R3-blend-modes-compositing.md) | Step 3 is the non-obvious one and the usual source of wrong renders. |
| Blend Clipped Layers as Group `clbl` | Default **on**: base + clipped run flatten into an isolated group whose mode/opacity/shape come from the base. Off: clipped layers composite against the page directly. | 2 | S | 4 | [R3 §4.5](../research/R3-blend-modes-compositing.md) | 1 byte in the PSD; a whole branch in the render graph. |
| Blend Interior Effects as Group `infx` | Default **off**: interior effects blend with their own modes onto the fill. On: fill + interior effects flatten first, then the layer's mode applies. | 2 | C | 4 | [R3 §4.5](../research/R3-blend-modes-compositing.md) | |
| Transparency Shapes Layer `tsly` | Default **on** (1): the layer's alpha determines effect *shape*. Off: alpha acts as opacity, so effects extend to full layer bounds. | 2 | C | 4 | [R3 §4.5](../research/R3-blend-modes-compositing.md) | The PDF shape-vs-opacity distinction, verbatim from the PSD spec. |
| Layer Mask Hides Effects `lmgm` | Off: the mask shapes the layer *before* effects generate. On: the mask cross-fades the composited layer+effects at the end. | 2 | C | 4 | [R3 §4.5](../research/R3-blend-modes-compositing.md) | For files lacking the key, the mask *link status* supplies the behavior — a real back-compat rule. |
| Vector Mask Hides Effects `vmgm` | As above, for the vector mask. | 1 | C | 4 | [R3 §4.5](../research/R3-blend-modes-compositing.md) | |
| Knockout `knko` | None / Shallow / Deep: with Fill < 100 %, the layer's shape punches through to the enclosing group (Shallow) or to the document background (Deep). | 3 | C | 4 | [R3 §4.5](../research/R3-blend-modes-compositing.md) | Requires the model to carry **shape separately from alpha** — per the PDF spec, knockout is the main reason that separation exists. Decide in Phase 1 or pay later. |
| Blend If | Per-channel This-Layer / Underlying-Layer sliders, each handle `Alt`-splittable into a smooth falloff ramp. | 3 | S | 3 | [R5 §7.4](../research/R5-photoshop-features-ui.md) | Stored in Layer Blending Ranges. Implement in-shader as Photopea does ([R1 §5](../research/R1-photopea-gimp-krita.md)). |
| Isolated groups | Any group blend mode other than Pass Through implicitly isolates the group. | 2 | M | 1 | [R3 §4.5](../research/R3-blend-modes-compositing.md) | Explains why switching a group from Pass Through to "Normal" visibly changes the render. |
| Layer visibility | Per-layer eye toggle; `Alt`-click solos; dragging down the column toggles many. | 1 | M | 1 | [R5 §3.1](../research/R5-photoshop-features-ui.md) | Whether visibility changes are undoable is a History Option in Photoshop. |
| Layer linking | Links selected layers so transforms apply together. | 2 | S | 3 | [R5 §3.1](../research/R5-photoshop-features-ui.md) | |
| Lock: transparent pixels | Painting affects only already-opaque pixels. | 1 | M | 2 | [R5 §3.1](../research/R5-photoshop-features-ui.md) | Photopea has the same four locks. |
| Lock: image pixels | Blocks all pixel editing on the layer. | 1 | M | 2 | [R5 §3.1](../research/R5-photoshop-features-ui.md) | |
| Lock: position | Blocks move and transform. | 1 | M | 2 | [R5 §3.1](../research/R5-photoshop-features-ui.md) | |
| Lock: prevent auto-nesting | Stops a layer auto-nesting into artboards/frames. | 1 | C | 6 | [R5 §3.1](../research/R5-photoshop-features-ui.md) | Only meaningful with artboards. |
| Lock all | All of the above at once. | 1 | M | 2 | [R5 §3.1](../research/R5-photoshop-features-ui.md) | Stored as `lspf`. |
| Colour labels | 7 colours + none, shown as a row stripe and filterable. | 1 | S | 2 | [R5 §3.1](../research/R5-photoshop-features-ui.md) | PSD `lclr`. Cheap, and heavy users depend on it. |
| Layers-panel filter bar | Filter by Kind, Name, Effect, Mode, Attribute, Colour, Smart Object, Selected, Artboard, with a master on/off switch. | 3 | S | 3 | [R5 §3.1](../research/R5-photoshop-features-ui.md) | Nine filter modes, each with its own contextual control. Underestimated at a glance. |
| Layer search / Find Layers / Isolate Layers | Select menu entries that filter the stack to matching layers. | 2 | C | 3 | [R5 §2](../research/R5-photoshop-features-ui.md) | |
| Merge Down | `Ctrl/⌘+E` rasterizes the current layer onto the one below, applying blend, opacity, mask and effects. | 2 | M | 2 | [R5 §4.4](../research/R5-photoshop-features-ui.md) | Correctness here is a direct test of the compositor. |
| Merge Visible | `Shift+Ctrl/⌘+E` merges all visible layers into one. | 1 | M | 2 | [R5 §4.4](../research/R5-photoshop-features-ui.md) | |
| Stamp Visible | `Alt+Shift+Ctrl/⌘+E` places a merged copy of visible layers on a *new* layer, leaving the originals. | 1 | S | 2 | [R5 §4.4](../research/R5-photoshop-features-ui.md) | |
| Flatten Image | Merges everything and discards transparency into the background. | 1 | M | 2 | — | |
| Rasterize: Type / Shape / Fill / Vector Mask / Smart Object / Layer / All | Converts a live layer type into pixels, discarding its parametric data. | 2 | M | 3 | [R5 §2](../research/R5-photoshop-features-ui.md) | Photopea warns explicitly that smart objects lose their source link and type layers lose their text — copy that warning. |
| Rasterize Layer Style | Bakes effects into the layer's pixels. | 1 | S | 3 | [R5 §3.1](../research/R5-photoshop-features-ui.md) | |
| Layer Style > Create Layer | Converts each effect into a real, separate layer. | 2 | C | 4 | [R5 §7.4](../research/R5-photoshop-features-ui.md) | Destructive, and the layer arrangement it produces is itself a fidelity test. |
| Arrange (front/forward/backward/back/reverse) | Reorders selected layers within their parent. | 1 | M | 2 | [R5 §2](../research/R5-photoshop-features-ui.md) | |
| Align / Distribute | 6 align and 6 distribute operations relative to selection, canvas or key layer. | 2 | S | 3 | [R5 §1](../research/R5-photoshop-features-ui.md) | |
| Layer via Copy / via Cut | `Ctrl/⌘+J` / `Shift+Ctrl/⌘+J` promotes the current selection into a new layer. | 1 | M | 2 | [R5 §4.4](../research/R5-photoshop-features-ui.md) | |
| Group / Ungroup layers | `Ctrl/⌘+G` / `Shift+Ctrl/⌘+G`. | 1 | M | 1 | [R5 §4.4](../research/R5-photoshop-features-ui.md) | |
| Delete hidden layers | Bulk cleanup command. | 1 | C | 3 | [R5 §2](../research/R5-photoshop-features-ui.md) | |
| Matting (Defringe, Remove Black/White Matte, Colour Decontaminate) | Removes halo pixels left by a selection cut. | 2 | C | 4 | [R5 §2](../research/R5-photoshop-features-ui.md) | Shares code with Select-and-Mask's decontamination. |

### 2.4 Layer styles — all 10 effects

Shared parameters across most effects: **Blend Mode, Opacity, Angle + Use Global Light, Distance, Spread/Choke, Size, Contour (+ Anti-aliased), Noise** ([R5 §7.4](../research/R5-photoshop-features-ui.md)). Photopea implements all 10 and imports/exports `.ASL`.

| Feature | Photoshop behavior (1 sentence, precise) | Diff | MoSCoW | Phase | Ref | Notes |
|---|---|---|---|---|---|---|
| Layer-style engine | A per-layer effect stack that renders around and through the layer, honours Fill vs Opacity, applies to groups and smart objects without rasterizing, and is copy/paste-able between layers. | 4 | M | 3 | [R5 §7.4](../research/R5-photoshop-features-ui.md) | The *engine* is Diff 4; the individual effects below are scored on top of it. |
| Drop Shadow | Offset, blurred, contoured silhouette behind the layer, with **Layer Knocks Out Drop Shadow** and Global Light. | 2 | M | 3 | [R5 §7.4](../research/R5-photoshop-features-ui.md) | Spread + Size is a threshold-then-blur, not just a blur. |
| Inner Shadow | Offset, blurred shadow inside the layer's silhouette; uses Choke rather than Spread. | 2 | M | 3 | [R5 §7.4](../research/R5-photoshop-features-ui.md) | |
| Outer Glow | Colour or gradient glow outside the silhouette, with Technique Softer/Precise, Spread, Range, Jitter and Noise. | 2 | M | 3 | [R5 §7.4](../research/R5-photoshop-features-ui.md) | "Precise" is a distance-transform, "Softer" is a blur — genuinely two algorithms. |
| Inner Glow | As Outer Glow but inside, with **Source: Centre / Edge**. | 2 | M | 3 | [R5 §7.4](../research/R5-photoshop-features-ui.md) | |
| Bevel and Emboss | Style (Outer/Inner Bevel, Emboss, Pillow Emboss, Stroke Emboss) × Technique (Smooth, Chisel Hard, Chisel Soft) with Depth, Direction, Size, Soften, Altitude, Gloss Contour, and separate Highlight/Shadow modes. | 4 | S | 3 | [R5 §7.4](../research/R5-photoshop-features-ui.md) | The single hardest effect: 5 styles × 3 techniques is 15 distinct height-field constructions plus two sub-effects (Contour, Texture). |
| — sub-effect: Contour | Applies a contour curve with Range to the bevel's shading. | 1 | C | 3 | [R5 §7.4](../research/R5-photoshop-features-ui.md) | |
| — sub-effect: Texture | Modulates the bevel with a pattern (Scale, Depth, Invert, Snap to Origin, Link with Layer). | 2 | C | 3 | [R5 §7.4](../research/R5-photoshop-features-ui.md) | |
| Satin | An inverted, offset, contoured copy of the silhouette blended into the layer for a sheen. | 2 | C | 3 | [R5 §7.4](../research/R5-photoshop-features-ui.md) | Poorly documented; derive from reference renders. `[INFERRED]` on exact construction. |
| Colour Overlay | Fills the silhouette with a colour at a blend mode and opacity. | 1 | M | 3 | [R5 §7.4](../research/R5-photoshop-features-ui.md) | |
| Gradient Overlay | Fills with a gradient: Style (Linear/Radial/Angle/Reflected/Diamond), Angle, Scale, Reverse, Dither, Align with Layer. | 2 | M | 3 | [R5 §7.4](../research/R5-photoshop-features-ui.md) | |
| Pattern Overlay | Fills with a tiled pattern: Scale, Angle, Snap to Origin, Link with Layer. | 2 | S | 3 | [R5 §7.4](../research/R5-photoshop-features-ui.md) | Blocked on the pattern store; `ag-psd` does **not** read zip-compressed patterns, which is what Photoshop actually writes ([R2 §6.1](../research/R2-psd-format-agpsd.md)). |
| Stroke | Outlines the silhouette at Size, Position (Outside/Inside/Centre), with Fill Type Colour/Gradient/Pattern and Overprint. | 2 | M | 3 | [R5 §7.4](../research/R5-photoshop-features-ui.md) | Inside/Centre positions need a signed distance field to look right at large sizes. |
| Multiple instances of one effect | CC 2015+ allows repeats of most effects, **except Bevel and Emboss and Satin**. | 2 | S | 4 | [R5 §7.4](../research/R5-photoshop-features-ui.md) | `[UNVERIFIED]` — confirm the exception list on a live build. |
| Global Light | One document-wide light angle/altitude that all effects opting in will follow. | 1 | M | 3 | [R5 §7.4](../research/R5-photoshop-features-ui.md) | Document-level state, not layer-level. |
| Scale Effects | Scales all of a layer's effect parameters by a percentage. | 1 | C | 4 | [R5 §7.4](../research/R5-photoshop-features-ui.md) | |
| Copy / Paste / Clear Layer Style | Transfers the whole effect stack between layers. | 1 | S | 3 | [R5 §3.1](../research/R5-photoshop-features-ui.md) | |
| Styles panel + `.ASL` import | Named style presets, loadable from Photoshop `.asl` files. | 2 | C | 6 | [Photopea](https://www.photopea.com/learn/layer-styles) | Photopea loads `.ASL` by simply opening the file — a good UX to copy. Ship the *decoder*, never Adobe's style content ([`00` §8](00-Vision-and-Scope.md)). |
| Per-effect visibility toggle | Each effect has its own eye icon under an expandable "Effects" row. | 1 | S | 3 | [R5 §3.1](../research/R5-photoshop-features-ui.md) | |

### 2.5 Smart filters, comps and non-destructive plumbing

| Feature | Photoshop behavior (1 sentence, precise) | Diff | MoSCoW | Phase | Ref | Notes |
|---|---|---|---|---|---|---|
| Convert for Smart Filters | Converts a layer to a smart object so filters apply non-destructively. | 1 | S | 3 | [R5 §7.2](../research/R5-photoshop-features-ui.md) | |
| Smart filter stack | Filters stack in a reorderable list beneath the layer, individually toggleable and re-openable with their original parameters. | 4 | S | 3 | [Photopea](https://www.photopea.com/learn/bt-smart) | Study GIMP 3.x's per-drawable `filter_stack` where each filter carries its own cache ([`gimpdrawable-filters.c`](https://gitlab.gnome.org/GNOME/gimp/-/blob/master/app/core/gimpdrawable-filters.c)). Heed the community warning that naive NDE is "inherently sluggish" past ~12 chained filters. |
| Smart filter mask | **One** shared grayscale mask for the entire smart-filter stack — not one per filter. | 2 | S | 3 | [R5 §7.2](../research/R5-photoshop-features-ui.md) | Photopea matches this. Getting the cardinality wrong is a fidelity bug. |
| Per-filter blending options | Double-clicking a filter's slider icon gives that filter its own Mode + Opacity. | 1 | C | 4 | [R5 §7.2](../research/R5-photoshop-features-ui.md) | |
| Filters that cannot be smart filters | Liquify and Vanishing Point (and possibly Lens Blur) cannot be applied as smart filters. | 1 | C | 6 | [R5 §7.2](../research/R5-photoshop-features-ui.md) | `[UNVERIFIED]` — Liquify became smart-filter-capable at some CC version; confirm on target build. |
| Adjustments usable as smart filters | Shadows/Highlights and Variations are the only `Image > Adjustments` entries that work as smart filters. | 1 | C | 6 | [R5 §7.2](../research/R5-photoshop-features-ui.md) | |
| Layer comps | Captures exactly layer **visibility**, **position**, **appearance** (style + blend mode), plus smart-object comp selections; never auto-updates. | 3 | C | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/layer-comps.html) | Two-part PSD storage: image resource 1065 **and** per-layer `cmls` inside `shmd`. Write one without the other and Photoshop shows comps that do nothing ([R2 §7.5](../research/R2-psd-format-agpsd.md)). |
| Layer comp invalidation | Deleting, merging or converting layers leaves a comp that cannot be fully restored, raising a caution icon the user must resolve. | 1 | C | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/layer-comps.html) | |
| History (command log) | A linear list of undoable states with configurable depth (default 50), snapshots, and an optional non-linear mode. | 4 | M | 1 | Krita [`kis_memento_manager.h`](https://invent.kde.org/graphics/krita/-/blob/master/libs/image/tiles3/kis_memento_manager.h) | Per ADR-007 and R1's verdict: **undo *is* the COW mechanism**. An undo step costs exactly the tiles touched, and readers get a free consistent snapshot. Do not build a parallel snapshot stack. |
| History snapshots | Named states pinned at the top of the History panel, surviving beyond the depth limit. | 2 | C | 3 | [R5 §3.2](../research/R5-photoshop-features-ui.md) | Free with COW; the cost is bookkeeping, not pixels. |
| Non-linear history | An option allowing branches rather than truncation on new actions. | 3 | W | 6 | [R5 §3.2](../research/R5-photoshop-features-ui.md) | Photoshop ships it off by default; near-zero user demand, real complexity. |
| Fade | `Edit > Fade…` retroactively adjusts the opacity/blend mode of the last filter, adjustment or tool operation. | 2 | C | 4 | [R5 §2](../research/R5-photoshop-features-ui.md) | Requires the last operation to remain re-runnable — a real constraint on the command log design. Decide early (OQ-01-03). |

---

## 3. Selection System

**Model decision up front:** a selection is an 8-bit mask paint device, exactly as in Krita ([R1 §5](../research/R1-photopea-gimp-krita.md)). It therefore tiles, copy-on-writes and undoes for free, and feather/grow/contract/refine become ordinary filters rather than a parallel code path. Everything in this section assumes that.

| Feature | Photoshop behavior (1 sentence, precise) | Diff | MoSCoW | Phase | Ref | Notes |
|---|---|---|---|---|---|---|
| Selection as an 8-bit mask | Selections carry partial coverage, so a feathered or Colour Range selection is genuinely fractional, not binary. | 3 | M | 1 | Krita `KisSelection` | The whole tool set depends on this being right. Photopea notes that saving such a result as a mask keeps only transparency, losing colour information. |
| Marching ants | The boundary is drawn as an animated dashed outline at the **50 % opacity contour** of the mask; Photoshop warns "No pixels are more than 50 % selected" when the whole mask is below 0.5. | 3 | M | 2 | [R5 §8](../research/R5-photoshop-features-ui.md) | Marching ants are a *lie* about a fractional mask, and every editor tells the same lie. Contour extraction on a tiled mask at interactive rates is the hard part. |
| Rectangular Marquee `M` | Rectangular selection; `Shift` constrains to a square, `Alt` draws from centre, `Space` repositions while drawing. | 2 | M | 2 | [Adobe](https://helpx.adobe.com/photoshop/using/selecting-marquee-tools.html) | |
| Elliptical Marquee | Elliptical selection with anti-aliasing enabled. | 1 | M | 2 | [Adobe](https://helpx.adobe.com/photoshop/using/selecting-marquee-tools.html) | |
| Single Row Marquee | A 1-pixel-high horizontal selection. | 1 | C | 2 | [Adobe](https://helpx.adobe.com/photoshop/using/selecting-marquee-tools.html) | No independent default shortcut. |
| Single Column Marquee | A 1-pixel-wide vertical selection. | 1 | C | 2 | [Adobe](https://helpx.adobe.com/photoshop/using/selecting-marquee-tools.html) | |
| Marquee Style: Normal / Fixed Ratio / Fixed Size | Constrains the drag to a free, ratio-locked or exact-pixel rectangle. | 1 | S | 2 | [Adobe](https://helpx.adobe.com/photoshop/using/selecting-marquee-tools.html) | |
| Combine modes: New / Add / Subtract / Intersect | Options-bar buttons plus `Shift` / `Alt` / `Shift+Alt` modifiers. | 2 | M | 2 | [Adobe](https://helpx.adobe.com/photoshop/using/selecting-marquee-tools.html) | Photopea additionally offers an **XOR/Exclude** mode Photoshop lacks — a cheap, genuine improvement. |
| Feather (at creation) | An options-bar radius applied as the selection is made. | 1 | M | 2 | [R5 §1](../research/R5-photoshop-features-ui.md) | |
| Anti-alias toggle | Softens the selection edge by one pixel of partial coverage; off for rectangular marquee. | 1 | M | 2 | [R5 §1](../research/R5-photoshop-features-ui.md) | |
| Lasso `L` | Freehand selection closed on mouse-up. | 1 | M | 2 | [R5 §1](../research/R5-photoshop-features-ui.md) | |
| Polygonal Lasso | Straight-segment selection closed by double-click or Enter. | 1 | M | 2 | [R5 §1](../research/R5-photoshop-features-ui.md) | |
| Magnetic Lasso | Edge-snapping freehand selection with Width, Contrast, Frequency and a pen-pressure toggle. | 3 | S | 3 | [R5 §1](../research/R5-photoshop-features-ui.md) | A live cost-minimizing edge tracker; the parameter semantics are undocumented and must be tuned by feel. |
| Magic Wand `W` | Selects contiguous or global pixels within **Tolerance** of the clicked colour, with **Contiguous**, **Sample All Layers** and **Sample Size**. | 2 | M | 2 | [Photopea](https://www.photopea.com/learn/creating-selections) | Tolerance is a per-channel distance in Photoshop, not a perceptual one; matching the exact metric matters for parity. `[INFERRED]` |
| Quick Selection | Brush-based region growing that snaps to edges, with Enhance Edge and Sample All Layers. | 4 | S | 3 | [R5 §1](../research/R5-photoshop-features-ui.md) | Graph-cut or a geodesic-distance solver over a live-updating seed set; the interactive constraint is what makes it Diff 4. |
| Object Selection | Detects and selects a hovered or marquee-bounded object automatically. | 5 | W | 6 | [R5 §1](../research/R5-photoshop-features-ui.md) | Requires a segmentation model — see §11. |
| Select Subject | One-click selection of the image's main subject. | 5 | W | 6 | [R5 §2](../research/R5-photoshop-features-ui.md) | See §11; Photopea has no equivalent. |
| Select Sky | One-click sky selection. | 5 | W | 6 | [R5 §2](../research/R5-photoshop-features-ui.md) | See §11. |
| Colour Range | Selects by sampled colour(s) with **Fuzziness**, Localized Colour Clusters, and preset ranges (Reds, Highlights, Skin Tones, Out of Gamut). | 3 | M | 3 | [Photopea](https://www.photopea.com/learn/advanced-selecting) | Produces a genuinely fractional mask — a good early proof that the 8-bit selection model works. |
| Focus Area | Selects in-focus regions by local contrast analysis. | 3 | C | 6 | [R5 §2](../research/R5-photoshop-features-ui.md) | Classical (no model needed); a Laplacian-variance map plus a graph cut. |
| Grow | Expands the selection to adjacent pixels within tolerance. | 1 | S | 3 | [R5 §2](../research/R5-photoshop-features-ui.md) | |
| Similar | Selects all similar pixels document-wide, ignoring contiguity. | 1 | S | 3 | [R5 §2](../research/R5-photoshop-features-ui.md) | |
| Modify > Border | Converts the selection into a band of the given width around its edge. | 1 | S | 3 | [Adobe](https://helpx.adobe.com/photoshop/using/color-adjustments.html) | |
| Modify > Smooth | Rounds off corners and removes stray pixels at a given radius. | 2 | S | 3 | [R5 §2](../research/R5-photoshop-features-ui.md) | Morphological open+close, then threshold. |
| Modify > Expand | Dilates the selection by N pixels. | 1 | M | 2 | [R5 §2](../research/R5-photoshop-features-ui.md) | |
| Modify > Contract | Erodes the selection by N pixels. | 1 | M | 2 | [R5 §2](../research/R5-photoshop-features-ui.md) | |
| Modify > Feather | `Shift+F6`; blurs the mask by a radius, producing fractional coverage. | 1 | M | 2 | [R5 §2](../research/R5-photoshop-features-ui.md) | Trivial once the mask is a paint device — a Gaussian on an 8-bit channel. |
| Transform Selection | Applies a free transform to the selection mask without moving pixels. | 2 | S | 3 | [R5 §2](../research/R5-photoshop-features-ui.md) | Reuses the transform machinery on a single-channel target. |
| Inverse / All / Deselect / Reselect | `Shift+Ctrl/⌘+I` / `Ctrl/⌘+A` / `Ctrl/⌘+D` / `Shift+Ctrl/⌘+D`. | 1 | M | 2 | [R5 §4.3](../research/R5-photoshop-features-ui.md) | Reselect requires keeping the last discarded mask alive — cheap with COW. |
| Load layer transparency as selection | `Ctrl/⌘`-click a layer thumbnail; `Ctrl+Shift` adds, `Ctrl+Alt` subtracts, `Ctrl+Alt+Shift` intersects. | 1 | M | 2 | [R5 §4.3](../research/R5-photoshop-features-ui.md) | Identical in Photopea; users have deep muscle memory for it. |
| Quick Mask `Q` | Toggles the selection into an editable red overlay that can be painted with any tool, writing back to a channel. | 2 | M | 2 | [Photopea](https://www.photopea.com/learn/channels) | Nearly free with the mask-as-paint-device model, and disproportionately loved. |
| Quick Mask options | Configurable overlay colour, opacity, and whether the colour indicates masked or selected areas. | 1 | C | 3 | [R5 §3.2](../research/R5-photoshop-features-ui.md) | |
| Save Selection to channel | Stores the mask as a named alpha channel in the document. | 2 | M | 2 | [R5 §2](../research/R5-photoshop-features-ui.md) | Alpha channels must survive PSD round-trip; they are a common client-file feature. |
| Load Selection from channel | Restores a saved mask, with add/subtract/intersect against the current selection. | 1 | M | 2 | [R5 §2](../research/R5-photoshop-features-ui.md) | |
| Select and Mask workspace | A modal task space with Refine Edge Brush, Global Refinements (Smooth/Feather/Contrast/Shift Edge), Decontaminate Colours, and Output To. | 4 | S | 4 | [R5 §6.2](../research/R5-photoshop-features-ui.md) | Photopea deliberately does something different — a **trimap painter** (White = FG, Black = BG, Grey = unknown) with three output modes. The trimap is easier to implement and arguably clearer; matching Adobe's brush set is optional. |
| Refine Edge Brush / matting | Recovers soft edges (hair) by estimating fractional coverage in a boundary band. | 4 | S | 4 | [Photopea](https://www.photopea.com/learn/refine-edge) | Closed-form matting or a guided filter. This is the single highest-value selection feature for retouchers. |
| Decontaminate Colours | Replaces edge pixel colour with an estimate free of the old background. | 3 | C | 4 | [R5 §6.2](../research/R5-photoshop-features-ui.md) | Photopea notes that if the result is saved as a mask or selection, only transparency survives — decontamination requires a *new layer* output. |
| Select All Layers / Deselect Layers | Layer-level selection commands in the Select menu. | 1 | S | 2 | [R5 §2](../research/R5-photoshop-features-ui.md) | |
| Move selection marquee by keyboard | Arrow keys move the marquee 1 px, `Shift`+arrow 10 px, when a selection tool is active. | 1 | S | 2 | [R5 §4.3](../research/R5-photoshop-features-ui.md) | Note it moves the *marquee*, not the pixels — a distinction users rely on. |

---

## 4. Painting and Retouch

### 4.1 Brush engine

Photoshop's Brush Settings panel has **13** sections; Photopea documents only 4 (Tip Shape, Tip Dynamics, Scatter, Colour Dynamics), which is the largest single capability gap in Photopea's tool set ([R5 §6.2](../research/R5-photoshop-features-ui.md)). Each section below is scored separately because each is genuinely separable work.

| Feature | Photoshop behavior (1 sentence, precise) | Diff | MoSCoW | Phase | Ref | Notes |
|---|---|---|---|---|---|---|
| Brush engine core | Strokes are emitted as discrete dabs at a spacing interval along the input path, with distance state carried across input events so spacing is continuous. | 4 | M | 2 | Krita [`kis_paintop.h`](https://invent.kde.org/graphics/krita/-/blob/master/libs/image/brushengine/kis_paintop.h) | `paintAt(info) → SpacingInformation` plus a persistent `KisDistanceInformation` is the correct shape. Get this wrong and every brush feels broken. |
| Dab cache | — (internal) | 3 | S | 5 | Krita [`kis_dab_cache.h`](https://invent.kde.org/graphics/krita/-/blob/master/plugins/paintops/libpaintop/kis_dab_cache.h) | Krita reports "up to 2 times faster" benchmarks and "up to 20 % speed gain while painting", at the cost of subpixel precision — exposed as a **precision dial 1–5**. Copy the dial, not just the cache. |
| Flat dab buffer | — (internal) | 2 | M | 2 | Krita `KisFixedPaintDevice` | A deliberate *non-tiled*, contiguous buffer type for small hot rectangles. This is a considered exception to Spine C1 — see §OQ-01-01. |
| Brush Tip Shape | Size, Flip X/Y, Angle, Roundness, Hardness, Spacing, with a live stroke preview. | 2 | M | 2 | [R5 §3.2](../research/R5-photoshop-features-ui.md) | |
| Shape Dynamics | Jitter and control (Off/Fade/Pen Pressure/Pen Tilt/Stylus Wheel/Rotation) for Size, Angle, Roundness, plus Minimum Diameter/Roundness and Flip Jitter. | 3 | M | 2 | [R5 §3.2](../research/R5-photoshop-features-ui.md) | The control-source enum is shared by every dynamics section; build it once as a "sensor" abstraction (Krita's term). |
| Scattering | Scatters dabs perpendicular to the stroke, with Both Axes, Count and Count Jitter. | 2 | S | 3 | [R5 §3.2](../research/R5-photoshop-features-ui.md) | Photopea has this. |
| Texture | Modulates the dab with a pattern: Scale, Brightness, Contrast, Invert, Texture Each Tip, Mode, Depth, Depth Jitter. | 3 | C | 3 | [R5 §3.2](../research/R5-photoshop-features-ui.md) | Absent from Photopea. |
| Dual Brush | Combines a second tip with the primary using a blend mode, its own size/spacing/scatter/count. | 3 | C | 3 | [R5 §3.2](../research/R5-photoshop-features-ui.md) | Absent from Photopea. |
| Colour Dynamics | Jitters foreground/background, hue, saturation, brightness and purity per dab or per stroke. | 2 | S | 3 | [R5 §3.2](../research/R5-photoshop-features-ui.md) | The per-dab vs per-stroke toggle is a real behavioural difference, not a detail. |
| Transfer | Jitter/control for Opacity, Flow, Wetness and Mix. | 2 | S | 3 | [R5 §3.2](../research/R5-photoshop-features-ui.md) | Absent from Photopea. |
| Brush Pose | Overrides tilt/rotation/pressure with fixed values, optionally overriding the stylus. | 1 | C | 3 | [R5 §3.2](../research/R5-photoshop-features-ui.md) | Absent from Photopea. Cheap, and the accessibility story for users without a tablet. |
| Noise | Adds noise to the dab's soft edges. | 1 | C | 3 | [R5 §3.2](../research/R5-photoshop-features-ui.md) | |
| Wet Edges | Concentrates pigment at the stroke edge for a watercolour look. | 2 | C | 3 | [R5 §3.2](../research/R5-photoshop-features-ui.md) | |
| Build-up (airbrush) | Paint accumulates while the cursor is stationary, at a rate set by Flow. | 2 | S | 3 | [Adobe](https://helpx.adobe.com/photoshop/using/painting-tools.html) | Needs a timer-driven dab source, i.e. the brush engine cannot be purely event-driven. Design for it early. |
| Smoothing | Stroke smoothing 0–100 % with Pulled String Mode, Stroke Catch-up, Catch-up on Stroke End, Adjust for Zoom. | 3 | M | 2 | [R5 §3.2](../research/R5-photoshop-features-ui.md) | Users judge brush quality largely by this. The lag it introduces must be visible (the "leash" UI) or it feels broken. |
| Protect Texture | Forces all textured brushes to share one pattern and scale. | 1 | C | 3 | [R5 §3.2](../research/R5-photoshop-features-ui.md) | |
| Brush presets + `.ABR` import | A preset library with groups; Photoshop `.abr` files load brush tips and settings. | 3 | S | 4 | [Photopea](https://www.photopea.com/learn/brush-tools) | Photopea supports `.ABR` import *and export*; `ag-psd` ships an ABR reader, which removes most of the cost. Ship the decoder, never Adobe's brush content. |
| Define Brush Preset | `Edit > Define Brush Preset…` turns the current selection into a brush tip. | 1 | S | 3 | [R5 §2](../research/R5-photoshop-features-ui.md) | |
| Pressure / tilt / rotation input | Pen pressure, tiltX/tiltY, twist and tangential pressure drive any dynamics sensor. | 3 | M | 2 | [MDN](https://developer.mozilla.org/en-US/docs/Web/API/PointerEvent/getPredictedEvents) | `pressure === 0.5` is ambiguous — it means "no pressure support" *or* "half pressure". Detect capability via `pointerType === 'pen'`. On Windows, Chromium uses Windows Ink, so **tangential pressure and the upper barrel button are unavailable** ([Wacom](https://developer-support.wacom.com/hc/en-us/articles/12844630619415-Windows-Ink)). |
| Coalesced input sampling | — (internal) | 2 | M | 2 | [MDN](https://developer.mozilla.org/en-US/docs/Web/API/PointerEvent/getPredictedEvents) | `getCoalescedEvents()` is how you get the full ~200 Hz tablet rate instead of one point per frame. Non-negotiable for a brush engine. |
| Predicted input | — (internal) | 2 | C | 5 | [MDN](https://developer.mozilla.org/en-US/docs/Web/API/PointerEvent/getPredictedEvents) | `getPredictedEvents()` hides latency by drawing ahead; the count is UA-defined. Also available in Safari 18.2+ on iPad. |
| Windows Ink driver detection | — (not a Photoshop feature) | 1 | M | 2 | [R4 §9](../research/R4-electron-gpu-constraints.md) | If `pointerType === 'pen'` and every sample reports exactly 0.5, tell the user which Wacom driver checkbox to tick. This is the #1 support ticket for every web-based drawing tool. |
| Velocity input | Stroke speed drives size/opacity via the Fade and speed sensors. | 1 | C | 3 | [R5 §3.2](../research/R5-photoshop-features-ui.md) | Needs reliable timestamps, which Windows Ink does not give at hardware precision. |
| Symmetry | Vertical, horizontal, dual-axis, diagonal, wavy, circle, spiral, parallel lines, radial and mandala paint symmetry. | 2 | C | 3 | [R5 §1](../research/R5-photoshop-features-ui.md) | Transform the dab positions, not the canvas. |
| Painting cursors | Standard / Precise / Normal Brush Tip (outline at 50 % size) / Full Size Brush Tip, plus crosshair options; `Caps Lock` toggles. | 2 | S | 2 | [R5 §8](../research/R5-photoshop-features-ui.md) | The brush outline must track size *and* current pressure-modulated size to feel right. |

### 4.2 Painting and erasing tools

| Feature | Photoshop behavior (1 sentence, precise) | Diff | MoSCoW | Phase | Ref | Notes |
|---|---|---|---|---|---|---|
| Brush tool `B` | Soft-edged strokes in the foreground colour with Mode, Opacity, Flow, Airbrush, Smoothing and Angle. | 2 | M | 2 | [Adobe](https://helpx.adobe.com/photoshop/using/painting-tools.html) | Opacity caps the stroke; Flow accumulates within it. Both are needed or strokes look wrong. |
| Pencil tool | Hard-edged aliased strokes, with **Auto Erase** (paints background colour when starting on foreground-coloured pixels). | 1 | S | 2 | [Adobe](https://helpx.adobe.com/photoshop/using/painting-tools.html) | |
| Colour Replacement tool | Paints the foreground colour over a sampled target colour while preserving texture, with Mode Hue/Saturation/Colour/Luminosity, Sampling, Limits and Tolerance. | 2 | C | 3 | [R5 §1](../research/R5-photoshop-features-ui.md) | |
| Mixer Brush | Wet-media painting mixing canvas colour with a reservoir, with Wet / Load / Mix / Flow and auto-load/clean. | 4 | C | 6 | [R5 §1](../research/R5-photoshop-features-ui.md) | Absent from Photopea. A second, stateful paint model on top of the dab engine. |
| Eraser `E` | Erases to transparency, or to the background colour on a Background layer, with Mode Brush/Pencil/Block. | 1 | M | 2 | [R5 §1](../research/R5-photoshop-features-ui.md) | |
| Erase to History | Holding `Alt` with the Eraser restores from the selected history state. | 1 | C | 3 | [R5 §1](../research/R5-photoshop-features-ui.md) | Blocked on the history-brush source mechanism. |
| Background Eraser | Erases the sampled colour to transparency while protecting edges, with Sampling (Continuous/Once/Background Swatch), Limits (Discontiguous/Contiguous/Find Edges), Tolerance and Protect Foreground Colour. | 3 | C | 3 | [R5 §1](../research/R5-photoshop-features-ui.md) | Present in Photopea. |
| Magic Eraser | One-click erase of a similar-coloured region. | 1 | C | 3 | [R5 §1](../research/R5-photoshop-features-ui.md) | Magic Wand + delete, packaged. |
| Clone Stamp `S` | `Alt`-set a source point, then paint exact pixel copies, with **Aligned** and cross-layer/cross-document sampling. | 3 | M | 2 | [Photopea](https://www.photopea.com/learn/brush-tools) | Photopea confirms identical `Alt`-set-source behavior; the muscle memory is universal. |
| Clone Source panel | Up to 5 sources with offset, scale, rotation, and a live overlay (Opacity, Clipped, Auto Hide, Invert). | 3 | C | 4 | [R5 §3.2](../research/R5-photoshop-features-ui.md) | The overlay is what makes clone stamping precise; without it the tool is half a tool. |
| Pattern Stamp | Paints with a pattern, Aligned, with an Impressionist option. | 1 | C | 6 | [R5 §1](../research/R5-photoshop-features-ui.md) | Absent from Photopea. |
| Healing Brush | `Alt`-set source, then clone *and* blend the source's texture into the target's lighting and colour. | 4 | M | 3 | [R5 §1](../research/R5-photoshop-features-ui.md) | Gradient-domain (Poisson) blending. This is the tool retouchers actually live in; a bad implementation is immediately obvious. |
| Spot Healing Brush `J` | Heals a daub with no source, using **Content-Aware / Create Texture / Proximity Match**. | 4 | M | 3 | [Photopea](https://www.photopea.com/learn/brush-tools) | Proximity Match is achievable classically. Content-Aware is a patch-synthesis problem (see §11). Photopea reports 1–5 s, "in extreme cases up to 10 s" — set expectations accordingly. |
| Patch tool | Drag a selection onto a source region to heal it, in Normal or Content-Aware mode with Structure and Colour. | 3 | S | 3 | [R5 §1](../research/R5-photoshop-features-ui.md) | Normal mode is Healing Brush over a selection; Content-Aware mode is §11 work. |
| Content-Aware Move | Moves or extends an object and fills the vacated origin. | 4 | W | 6 | [R5 §1](../research/R5-photoshop-features-ui.md) | Blocked on inpainting. |
| Red Eye | Removes red-eye with Pupil Size and Darken Amount. | 1 | C | 3 | [R5 §1](../research/R5-photoshop-features-ui.md) | Genuinely a day's work; disproportionate goodwill. |
| Blur tool | Softens pixels under the stroke, with Strength and Sample All Layers. | 1 | S | 2 | [R5 §1](../research/R5-photoshop-features-ui.md) | |
| Sharpen tool | Increases local contrast under the stroke, with Protect Detail. | 1 | S | 2 | [R5 §1](../research/R5-photoshop-features-ui.md) | |
| Smudge tool | Smears colour as if dragging wet paint, with Finger Painting. | 2 | S | 2 | [R5 §1](../research/R5-photoshop-features-ui.md) | Stateful: carries a colour reservoir across dabs. |
| Dodge tool `O` | Lightens, with **Range: Shadows/Midtones/Highlights**, Exposure and Protect Tones. | 2 | M | 2 | [R5 §1](../research/R5-photoshop-features-ui.md) | The Range weighting curves are undocumented; derive from reference. `[INFERRED]` |
| Burn tool | Darkens, same options. | 1 | M | 2 | [R5 §1](../research/R5-photoshop-features-ui.md) | |
| Sponge tool | Saturates or desaturates, with Flow and Vibrance. | 1 | S | 2 | [R5 §1](../research/R5-photoshop-features-ui.md) | |
| History Brush `Y` | Paints back from a chosen history state or snapshot. | 3 | C | 3 | [R5 §1](../research/R5-photoshop-features-ui.md) | Absent from Photopea. Requires a history state to remain *readable as pixels*, which COW tiles give almost free — a place where our architecture beats Photopea's. |
| Art History Brush | Stylized strokes derived from a history state, with Style, Area and Tolerance. | 2 | W | 6 | [R5 §1](../research/R5-photoshop-features-ui.md) | Absent from Photopea. A 1999 aesthetic. |
| Gradient tool `G` — Linear | Interpolates between colour stops along a dragged axis. | 2 | M | 2 | [R5 §1](../research/R5-photoshop-features-ui.md) | |
| Gradient — Radial | Interpolates outward from the drag origin. | 1 | M | 2 | [R5 §1](../research/R5-photoshop-features-ui.md) | |
| Gradient — Angle | Sweeps the gradient around the origin. | 1 | M | 2 | [R5 §1](../research/R5-photoshop-features-ui.md) | |
| Gradient — Reflected | Mirrors a linear gradient about the origin. | 1 | M | 2 | [R5 §1](../research/R5-photoshop-features-ui.md) | |
| Gradient — Diamond | Interpolates along a rotated square distance metric. | 1 | M | 2 | [R5 §1](../research/R5-photoshop-features-ui.md) | |
| Gradient dithering | Adds noise to break up banding in smooth ramps. | 1 | M | 2 | [R5 §1](../research/R5-photoshop-features-ui.md) | Figma explicitly lists dithered gradients as a renderer feature; banding in an 8-bit gradient is very visible. |
| Gradient interpolation method | Perceptual / Linear / Classic controls the interpolation space. | 2 | S | 3 | [R5 §1](../research/R5-photoshop-features-ui.md) | Interacts directly with the gamma-space blending rule (Spine C8); document which space each method uses. |
| Gradient editor | Edits colour and opacity stops, midpoints, and saves presets; noise gradients with roughness and colour-model constraints. | 3 | M | 2 | [R5 §1](../research/R5-photoshop-features-ui.md) | Noise gradients are a separate generator, not a stop list. |
| On-canvas gradient editing | v25+ shows live editable stops on the canvas widget. | 2 | C | 3 | [R5 §1](../research/R5-photoshop-features-ui.md) | |
| Paint Bucket | Fills a contiguous similar-coloured region with the foreground colour or a pattern, with Tolerance, Anti-alias, Contiguous, All Layers. | 2 | M | 2 | [R5 §1](../research/R5-photoshop-features-ui.md) | Scanline flood fill over a tiled device; the anti-aliased edge is the fiddly part. |
| Fill dialog | `Shift+F5`: Foreground/Background/Colour/Content-Aware/Pattern/History/Black/50 % Gray/White, with Mode, Opacity and Preserve Transparency. | 2 | M | 2 | [R5 §2](../research/R5-photoshop-features-ui.md) | `Alt+Backspace` / `Ctrl+Backspace` fill shortcuts are heavily used. |
| Stroke dialog | Strokes a selection at a Width with Location Inside/Centre/Outside. | 1 | S | 2 | [R5 §2](../research/R5-photoshop-features-ui.md) | |
| Define Pattern | Turns the current selection into a reusable pattern. | 1 | S | 3 | [R5 §2](../research/R5-photoshop-features-ui.md) | |
| Eyedropper `I` | Samples the foreground colour with **Sample Size** (Point → 101×101 Average), a layer-scope selector, and a sampling ring. | 2 | M | 2 | [R5 §1](../research/R5-photoshop-features-ui.md) | `Alt` while painting is the sampling shortcut every user knows. |
| Colour Sampler | Places up to 10 persistent readouts shown in the Info panel. | 1 | C | 3 | [R5 §1](../research/R5-photoshop-features-ui.md) | Essential for colour-critical retouching; cheap. |
| Ruler tool | Measures distance and angle; Straighten Layer. | 1 | C | 3 | [R5 §1](../research/R5-photoshop-features-ui.md) | |
| Note tool | Attaches text annotations shown in a Notes panel. | 1 | C | 6 | [R5 §1](../research/R5-photoshop-features-ui.md) | PSD stores annotations; preserve them even if not editable. |
| Count tool | Manual and automatic counting with numbered markers. | 2 | W | 6 | [R5 §1](../research/R5-photoshop-features-ui.md) | Scientific-imaging niche; absent from Photopea. |

### 4.3 Transform and geometry

| Feature | Photoshop behavior (1 sentence, precise) | Diff | MoSCoW | Phase | Ref | Notes |
|---|---|---|---|---|---|---|
| Free Transform | `Ctrl/⌘+T` enters a **modal state** in which most other UI is blocked until committed with `Enter` or cancelled with `Esc`; switching tools also commits. | 4 | M | 2 | [Photopea](https://www.photopea.com/learn/free-transform) | The modal-state pattern also governs Crop, type editing, Liquify, Vanishing Point and Select and Mask — build it once as a framework, not per tool. |
| Transform handles | 8 handles plus a movable reference point (hidden by default since v21); rotate by dragging outside the box. | 2 | M | 2 | [R5 §8](../research/R5-photoshop-features-ui.md) | |
| Transform modifiers | `Shift` **toggles** proportional constraint (inverted in v21 — scaling is proportional by default); `Alt` scales from the reference point; `Ctrl`+corner distorts; `Ctrl`+side skews; `Alt+Shift+Ctrl`+corner gives perspective. | 2 | M | 2 | [R5 §8](../research/R5-photoshop-features-ui.md) | The `Shift` inversion is a real trap for anyone porting muscle memory. `[UNVERIFIED]` — re-confirm on a live build. |
| Numeric transform | X/Y/W/H/angle/skew fields in the options bar, accepting arithmetic. | 1 | M | 2 | [Photopea](https://www.photopea.com/learn/free-transform) | |
| Scale / Rotate / Skew / Distort / Perspective | Individual Transform submenu entries constraining Free Transform to one operation. | 1 | M | 2 | [R5 §2](../research/R5-photoshop-features-ui.md) | |
| Rotate 180 / 90 CW / 90 CCW / Flip H / Flip V | Discrete layer transforms. | 1 | M | 2 | [R5 §2](../research/R5-photoshop-features-ui.md) | |
| Warp | A mesh warp with a 16-control-point default grid and presets (Arc, Flag, Fisheye…), plus split-warp lines. | 3 | S | 3 | [Photopea](https://www.photopea.com/learn/free-transform) | Photopea has the 16-point grid and the presets; matching that is the realistic bar. |
| Transform Again | `Shift+Ctrl/⌘+T` repeats the last transform; with `Alt`, on a duplicate. | 1 | S | 3 | [R5 §4.5](../research/R5-photoshop-features-ui.md) | |
| Transform interpolation | Nearest/Bilinear/Bicubic choice applied to the resample during transform. | 1 | S | 3 | — | Shares the resampler from §1. |
| Content-Aware Scale | Scales while protecting salient content and optionally skin tones. | 3 | C | 6 | [R5 §2](../research/R5-photoshop-features-ui.md) | Seam carving — classical, no model required. Photopea exposes it as a *toolbar tool*. |
| Puppet Warp | Mesh deformation driven by user-placed pins, with Density, Expansion and Pin Depth. | 4 | C | 6 | [R5 §2](../research/R5-photoshop-features-ui.md) | As-rigid-as-possible mesh deformation. Photopea has it as a toolbar tool. |
| Perspective Warp | Draws quads over architectural planes and warps between Layout and Warp modes. | 4 | W | 6 | [R5 §2](../research/R5-photoshop-features-ui.md) | Absent from Photopea. |
| Auto-Align Layers | Aligns layers by feature matching, with projection options. | 4 | W | 6 | [R5 §2](../research/R5-photoshop-features-ui.md) | Feature detection + RANSAC homography. Real work, narrow audience. |
| Auto-Blend Layers | Blends aligned layers by seam finding and colour matching (panorama / focus stacking). | 4 | W | 6 | [R5 §2](../research/R5-photoshop-features-ui.md) | |

---

## 5. Adjustments and Filters

**Feasibility marking used in the Notes column:**
`GPU` = expressible as a fragment/compute shader with a WebGL2 fallback (Spine C7). `CPU` = requires random access, iteration or a data structure that rules out a fragment shader; runs in a Rust worker. `RESEARCH` = needs a model, a solver or an unresolved algorithm; see §11.

### 5.1 Image > Adjustments — every entry

**Layer?** column folded into Notes: ✅ = also available as a non-destructive adjustment layer; ✗ = destructive only. Verified against [Adobe](https://helpx.adobe.com/photoshop/using/color-adjustments.html) and [R5 §5.1](../research/R5-photoshop-features-ui.md).

| Feature | Photoshop behavior (1 sentence, precise) | Diff | MoSCoW | Phase | Ref | Notes |
|---|---|---|---|---|---|---|
| Brightness/Contrast | Linear brightness and contrast shift with a **Use Legacy** checkbox selecting the pre-CS3 clipping behavior. | 1 | M | 2 | [Adobe](https://helpx.adobe.com/photoshop/using/color-adjustments.html) | ✅ layer. **GPU**. Legacy mode is a different formula, not a flag on the same one. |
| Levels | `Ctrl/⌘+L`; per-channel input black/gamma/white and output black/white, with a histogram and eyedroppers. | 2 | M | 2 | [Adobe](https://helpx.adobe.com/photoshop/using/color-adjustments.html) | ✅ layer, has presets. **GPU** via a 256-entry LUT. |
| Curves | `Ctrl/⌘+M`; arbitrary tone curve per channel with on-image adjustment and a histogram backdrop. | 3 | M | 2 | [Adobe](https://helpx.adobe.com/photoshop/using/color-adjustments.html) | ✅ layer, presets. **GPU** via LUT. The *curve editor widget* is most of the cost, not the maths. |
| Exposure | Exposure, Offset and Gamma controls intended for HDR-referred data. | 1 | M | 2 | [Adobe](https://helpx.adobe.com/photoshop/using/color-adjustments.html) | ✅ layer, presets. **GPU**. |
| Vibrance | Saturation boost weighted to protect already-saturated colours and skin tones, plus a plain Saturation slider. | 2 | M | 2 | [Adobe](https://helpx.adobe.com/photoshop/using/color-adjustments.html) | ✅ layer. **GPU**. The skin-tone protection curve is undocumented. `[INFERRED]` |
| Hue/Saturation | `Ctrl/⌘+U`; master and per-colour-range hue/saturation/lightness with an editable range picker and **Colorize**. | 3 | M | 2 | [Adobe](https://helpx.adobe.com/photoshop/using/color-adjustments.html) | ✅ layer, presets. **GPU**. The six editable colour ranges with falloff handles are the real work. |
| Colour Balance | `Ctrl/⌘+B`; cyan-red / magenta-green / yellow-blue shifts per tonal range, with Preserve Luminosity. | 1 | M | 2 | [Adobe](https://helpx.adobe.com/photoshop/using/color-adjustments.html) | ✅ layer. **GPU**. |
| Black & White | Six colour-channel sliders controlling greyscale conversion, plus a Tint. | 1 | M | 2 | [Adobe](https://helpx.adobe.com/photoshop/using/color-adjustments.html) | ✅ layer, presets. **GPU**. |
| Photo Filter | Applies a warming/cooling filter colour at a Density, with Preserve Luminosity. | 1 | S | 2 | [Adobe](https://helpx.adobe.com/photoshop/using/color-adjustments.html) | ✅ layer. **GPU**. |
| Channel Mixer | Builds each output channel from a weighted sum of input channels, with Constant and Monochrome. | 1 | S | 3 | [Adobe](https://helpx.adobe.com/photoshop/using/color-adjustments.html) | ✅ layer, presets. **GPU**. |
| Colour Lookup | Applies a 3D LUT (3DLUT / Abstract / Device Link profiles). | 2 | S | 3 | [Adobe](https://helpx.adobe.com/photoshop/using/color-adjustments.html) | ✅ layer. **GPU** — a 3D texture sample. Needs `.cube`/`.3dl` parsing. |
| Invert | `Ctrl/⌘+I`; inverts each channel. No parameters. | 1 | M | 2 | [Adobe](https://helpx.adobe.com/photoshop/using/color-adjustments.html) | ✅ layer. **GPU**. |
| Posterize | Quantizes each channel to N levels. | 1 | S | 3 | [Adobe](https://helpx.adobe.com/photoshop/using/color-adjustments.html) | ✅ layer. **GPU**. |
| Threshold | Binarizes by luminance at a level. | 1 | S | 3 | [Adobe](https://helpx.adobe.com/photoshop/using/color-adjustments.html) | ✅ layer. **GPU**. |
| Gradient Map | Maps luminance through a gradient, with Dither and Reverse. | 1 | S | 3 | [Adobe](https://helpx.adobe.com/photoshop/using/color-adjustments.html) | ✅ layer. **GPU**. |
| Selective Colour | Adjusts CMYK components within each of nine colour ranges, in Relative or Absolute mode. | 2 | S | 3 | [Adobe](https://helpx.adobe.com/photoshop/using/color-adjustments.html) | ✅ layer, presets. **GPU**. Retouchers use this constantly; do not treat as obscure. |
| Shadows/Highlights | Recovers shadow and highlight detail with Amount, Tone, Radius, plus Colour and Midtone controls. | 3 | S | 3 | [R5 §5.1](../research/R5-photoshop-features-ui.md) | ✗ destructive — but works as a **smart filter**. **GPU** (local-contrast, needs a blurred luminance mask). |
| HDR Toning | Tone-maps a 32-bit image down to 8/16-bit; requires a flattened image. | 3 | W | 6 | [R5 §5.1](../research/R5-photoshop-features-ui.md) | ✗. **GPU**. Blocked on 32-bit support. |
| Desaturate | `Shift+Ctrl/⌘+U`; sets saturation to zero. | 1 | S | 2 | [R5 §5.1](../research/R5-photoshop-features-ui.md) | ✗. **GPU**. |
| Match Colour | Matches the colour statistics of one image or layer to another. | 3 | W | 6 | [R5 §5.1](../research/R5-photoshop-features-ui.md) | ✗. **CPU** (needs global statistics). |
| Replace Colour | Selects by fuzziness then shifts hue/saturation/lightness within the selection. | 2 | C | 3 | [R5 §5.1](../research/R5-photoshop-features-ui.md) | ✗. **GPU** for the apply, **CPU** for the mask. Colour Range + Hue/Sat, packaged. |
| Equalize | Redistributes luminance values so the histogram is flat. | 1 | C | 3 | [R5 §5.1](../research/R5-photoshop-features-ui.md) | ✗. **CPU** (histogram pass) then **GPU** LUT. |
| Auto Tone | `Shift+Ctrl/⌘+L`; per-channel automatic black/white point. | 1 | S | 3 | [R5 §5.1](../research/R5-photoshop-features-ui.md) | ✗. **CPU** analysis + **GPU** apply. |
| Auto Contrast | `Alt+Shift+Ctrl/⌘+L`; composite-channel automatic contrast, preserving colour cast. | 1 | S | 3 | [R5 §5.1](../research/R5-photoshop-features-ui.md) | ✗. |
| Auto Colour | `Shift+Ctrl/⌘+B`; neutralizes midtones and clips shadows/highlights. | 1 | S | 3 | [R5 §5.1](../research/R5-photoshop-features-ui.md) | ✗. |
| Apply Image | Blends a source layer/channel into the active layer with a mode, opacity and optional mask. | 2 | C | 4 | [R5 §2](../research/R5-photoshop-features-ui.md) | Photopea has this. A power-user channel tool; cheap once the compositor exists. |
| Calculations | Blends two source channels into a new channel, selection or document. | 2 | C | 6 | [R5 §2](../research/R5-photoshop-features-ui.md) | Absent from Photopea. |
| Adjustment presets browser | The Adjustments panel offers preset thumbnails grouped by adjustment type (Levels, Curves, Exposure, Hue/Sat, B&W, Channel Mixer, Selective Colour). | 2 | C | 3 | [Adobe](https://helpx.adobe.com/photoshop/using/color-adjustments.html) | Data, not code, once the adjustments exist. |

### 5.2 Filter menu — top level and workspaces

| Feature | Photoshop behavior (1 sentence, precise) | Diff | MoSCoW | Phase | Ref | Notes |
|---|---|---|---|---|---|---|
| Last Filter | `Alt+Ctrl/⌘+F` repeats the previous filter with the same settings. | 1 | S | 3 | [R5 §5.2](../research/R5-photoshop-features-ui.md) | `Ctrl+F` alone is Search since v22 — do not bind it. |
| Filter framework | Every filter is destructive by default but becomes non-destructive when applied to a smart object. | 3 | M | 2 | [R5 §5.3](../research/R5-photoshop-features-ui.md) | One parameterized, serializable, previewable filter interface; a ROI-limited preview pipe as in darktable's darkroom pipe. Build once. |
| Filter preview (ROI) | Filters preview live in the dialog and on canvas before commit. | 3 | M | 2 | [darktable](https://docs.darktable.org/usermanual/development/en/darkroom/pixelpipe/the-pixelpipe-and-module-order/) | Only the visible region is computed. This is what keeps a filter stack interactive. |
| Filter Gallery | A stackable browser applying multiple artistic filters in sequence with a live preview. | 3 | C | 6 | [R5 §5.2](../research/R5-photoshop-features-ui.md) | Photopea has no gallery host; the individual filters are what matter. |
| Liquify | `Shift+Ctrl/⌘+X`; a modal warp workspace with Forward Warp, Reconstruct, Smooth, Twirl, Pucker, Bloat, Push Left, Freeze/Thaw masks and a Face tool. | 4 | S | 6 | [R5 §5.2](../research/R5-photoshop-features-ui.md) | **GPU**. Photopea has Liquify. The Face tool needs landmark detection — see §11. Portrait retouchers consider base Liquify non-optional, hence S not C. |
| Vanishing Point | `Alt+Ctrl/⌘+V`; define perspective planes, then clone/paste/transform in perspective. | 4 | C | 6 | [Photopea](https://www.photopea.com/learn/vanishing-point) | Photopea implements planes plus adjacent planes and perspective-aware Stamp/Brush/Marquee. |
| Adaptive Wide Angle | Corrects wide-angle and fisheye distortion using lens profiles and user-drawn constraint lines. | 4 | W | 6 | [R5 §5.2](../research/R5-photoshop-features-ui.md) | Needs a lens-profile database. |
| Lens Correction | `Shift+Ctrl/⌘+R`; corrects distortion, chromatic aberration and vignetting, automatically or manually. | 3 | C | 6 | [R5 §5.2](../research/R5-photoshop-features-ui.md) | **GPU**. Manual mode is achievable; auto mode needs the lens database. |
| Camera Raw Filter | `Shift+Ctrl/⌘+A`; the full Camera Raw processing UI applied as a filter. | 5 | W | — | [R5 §6.2](../research/R5-photoshop-features-ui.md) | **Out of scope** per [`00` §5.3](00-Vision-and-Scope.md). Photopea has no Camera Raw entry either. |
| Neural Filters | A cloud/AI filter roster (Skin Smoothing, Colorize, Super Zoom, Style Transfer, Depth Blur…). | 5 | W | — | [R5 §5.2](../research/R5-photoshop-features-ui.md) | **RESEARCH**, and out of scope for v1. Roster changes release-to-release. See §11. |
| Convert for Smart Filters | Converts the layer to a smart object so subsequent filters stack non-destructively. | 1 | S | 3 | [R5 §5.2](../research/R5-photoshop-features-ui.md) | |

### 5.3 Filter > Blur

| Feature | Photoshop behavior (1 sentence, precise) | Diff | MoSCoW | Phase | Ref | Notes |
|---|---|---|---|---|---|---|
| Gaussian Blur | Blurs by a Gaussian kernel of a given radius. | 2 | M | 2 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**, separable, two passes. The single most-used filter; also the backbone of shadows, glows and Shadows/Highlights. |
| Box Blur | Averages pixels within a square radius. | 1 | S | 3 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. Also the fast approximation path for large Gaussian radii. |
| Motion Blur | Blurs along an angle at a distance. | 1 | S | 3 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. |
| Radial Blur | Blurs in Spin or Zoom mode about a centre, at three quality levels. | 2 | S | 3 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. |
| Blur / Blur More | Fixed-strength convolution blurs with no dialog. | 1 | C | 3 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. |
| Average | Fills the selection with the average colour of its pixels. | 1 | C | 3 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **CPU** reduce, then fill. |
| Surface Blur | Blurs while preserving edges above a threshold. | 2 | S | 3 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU** (bilateral). Widely used for skin retouching. |
| Smart Blur | Blurs within a radius/threshold with Normal, Edge Only and Overlay Edge modes. | 2 | C | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. |
| Shape Blur | Blurs using an arbitrary custom-shape kernel. | 2 | C | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**, but non-separable — cost grows with kernel area. |
| Lens Blur | Simulates depth-of-field with a bokeh iris shape, blade curvature, specular highlights and an optional depth map. | 4 | C | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. Correct highlight bloom requires working in linear light even though compositing is gamma-encoded (Spine C8) — an explicit, documented exception. |

### 5.4 Filter > Blur Gallery

Photopea implements all five ([R5 §6.1](../research/R5-photoshop-features-ui.md)), so these are a known-achievable target rather than an unknown.

| Feature | Photoshop behavior (1 sentence, precise) | Diff | MoSCoW | Phase | Ref | Notes |
|---|---|---|---|---|---|---|
| Field Blur | Multiple on-canvas pins each defining a local blur amount, interpolated across the image. | 3 | C | 6 | [Photopea](https://www.photopea.com/learn/blur-gallery) | **GPU** + a scattered-data interpolation pass. |
| Iris Blur | An elliptical in-focus region with a feathered falloff to a blurred surround. | 3 | C | 6 | [Photopea](https://www.photopea.com/learn/blur-gallery) | **GPU**. |
| Tilt-Shift | Two parallel focus lines with linear falloff, plus distortion. | 2 | C | 6 | [Photopea](https://www.photopea.com/learn/blur-gallery) | **GPU**. |
| Path Blur | Blurs along user-drawn paths with speed and taper controls. | 3 | C | 6 | [Photopea](https://www.photopea.com/learn/blur-gallery) | **GPU**. |
| Spin Blur | Rotational blur about one or more on-canvas centres. | 2 | C | 6 | [Photopea](https://www.photopea.com/learn/blur-gallery) | **GPU**. |
| Blur Gallery workspace | A shared modal task space hosting all five with pins, an effects panel (Bokeh, Light Bokeh, Light Range), Noise and Motion Effects. | 3 | C | 6 | [R5 §5.2](../research/R5-photoshop-features-ui.md) | The workspace, not the individual blurs, is the real cost. |

### 5.5 Filter > Distort

| Feature | Photoshop behavior (1 sentence, precise) | Diff | MoSCoW | Phase | Ref | Notes |
|---|---|---|---|---|---|---|
| Displace | Warps by the pixel values of a chosen displacement map file. | 2 | C | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. |
| Pinch | Squeezes or bulges toward the selection centre. | 1 | C | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. |
| Polar Coordinates | Converts between rectangular and polar coordinates. | 1 | C | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. |
| Ripple | Applies a wavy displacement at a size and amount. | 1 | C | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. |
| Shear | Distorts along a user-drawn curve. | 2 | C | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU** + a curve widget. |
| Spherize | Wraps the selection onto a spherical surface. | 1 | C | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. |
| Twirl | Rotates pixels more sharply toward the centre. | 1 | C | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. |
| Wave | Displaces by generator waves with type, wavelength, amplitude and scale. | 2 | C | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. |
| ZigZag | Radially displaces in pond-ripple, out-from-centre or around-centre styles. | 1 | C | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. |
| Kaleidoscope *(Photopea extra)* | Mirrors a wedge of the image radially. Not a Photoshop filter. | 1 | C | 6 | [R5 §5.3](../research/R5-photoshop-features-ui.md) | **GPU**. Photopea adds this; cheap and popular. |

### 5.6 Filter > Noise

| Feature | Photoshop behavior (1 sentence, precise) | Diff | MoSCoW | Phase | Ref | Notes |
|---|---|---|---|---|---|---|
| Add Noise | Adds Uniform or Gaussian noise, optionally Monochromatic. | 1 | M | 2 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. Must be deterministic per-pixel for reproducible renders. |
| Reduce Noise | Reduces luminance and colour noise with Strength, Preserve Details, Sharpen Details and per-channel controls. | 3 | S | 3 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU** (non-local means or a guided filter). See §11 for the ML alternative. |
| Dust & Scratches | Removes small defects by median filtering within a radius above a threshold. | 2 | S | 3 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU** for small radii; **CPU** above ~7 px. |
| Median | Replaces each pixel with the median of its neighbourhood. | 2 | S | 3 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | Sorting networks on GPU for small radii; histogram method on CPU for large. |
| Despeckle | Blurs everything except edges, with no dialog. | 1 | C | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. |

### 5.7 Filter > Pixelate

| Feature | Photoshop behavior (1 sentence, precise) | Diff | MoSCoW | Phase | Ref | Notes |
|---|---|---|---|---|---|---|
| Mosaic | Averages pixels into square cells of a given size. | 1 | S | 3 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. The redaction workhorse; ships early for that reason alone. |
| Crystallize | Clumps pixels into polygonal cells. | 2 | C | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU** (Voronoi). |
| Colour Halftone | Simulates an enlarged halftone screen per channel, with radius and per-channel screen angles. | 2 | C | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. |
| Facet | Clumps similar-coloured pixels into flat blocks. | 1 | C | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. |
| Fragment | Creates four offset copies, averaged. | 1 | C | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. |
| Mezzotint | Converts to a random pattern of dots, lines or strokes. | 2 | C | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. |
| Pointillize | Randomizes pixels into dots over the background colour. | 2 | C | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. |

### 5.8 Filter > Render

| Feature | Photoshop behavior (1 sentence, precise) | Diff | MoSCoW | Phase | Ref | Notes |
|---|---|---|---|---|---|---|
| Clouds | Generates a fractal-noise cloud pattern between foreground and background colours. | 1 | S | 3 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. Deterministic seeding required. |
| Difference Clouds | As Clouds, but blended with the existing pixels in Difference mode. | 1 | C | 3 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. |
| Fibers | Generates a woven-fibre texture with Variance and Strength. | 1 | C | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. |
| Lens Flare | Composites a lens-flare with a draggable centre, brightness and four lens types. | 2 | C | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. |
| Lighting Effects | Simulates up to 16 light sources over a texture channel, with light type, colour, gloss, material and ambience. | 4 | W | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. Absent from Photopea. Large surface, small audience. |
| Flame | Draws flame shapes along a path with many parameters. | 3 | W | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | Photopea has Flame. |
| Picture Frame | Generates a decorative frame around the image. | 2 | W | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | Absent from Photopea. |
| Tree | Generates a parametric tree. | 3 | W | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | Absent from Photopea. |

### 5.9 Filter > Sharpen

| Feature | Photoshop behavior (1 sentence, precise) | Diff | MoSCoW | Phase | Ref | Notes |
|---|---|---|---|---|---|---|
| Unsharp Mask | Sharpens by Amount, Radius and Threshold against a blurred copy. | 1 | M | 2 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. The professional default; must be exact. |
| Smart Sharpen | Sharpens with Amount, Radius, Reduce Noise, a removal mode (Gaussian/Lens/Motion Blur) and separate shadow/highlight fade controls. | 3 | S | 3 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. Deconvolution-flavoured; the shadow/highlight tabs are a second UI. |
| Sharpen / Sharpen More | Fixed-strength sharpening with no dialog. | 1 | C | 3 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. |
| Sharpen Edges | Sharpens only where significant colour change occurs. | 1 | C | 3 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. |

### 5.10 Filter > Stylize

| Feature | Photoshop behavior (1 sentence, precise) | Diff | MoSCoW | Phase | Ref | Notes |
|---|---|---|---|---|---|---|
| Find Edges | Outlines edges against a white background. | 1 | S | 3 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. |
| Emboss | Converts to grey with raised edges, by Angle, Height and Amount. | 1 | S | 3 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. |
| Diffuse | Shuffles pixels in Normal, Darken Only, Lighten Only or Anisotropic modes. | 1 | C | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. |
| Solarize | Blends the image with its negative. | 1 | C | 3 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. |
| Trace Contour | Outlines transitions at a brightness level per channel. | 1 | C | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. |
| Wind | Adds directional streaks in Wind, Blast or Stagger modes. | 1 | C | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. |
| Extrude | Renders the image as 3D blocks or pyramids. | 2 | C | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **CPU**. |
| Tiles | Breaks the image into offset tiles. | 1 | C | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. Absent from Photopea. |
| Oil Paint | Stylizes with brush-stroke Stylization, Cleanliness, Scale, Bristle Detail and lighting. | 3 | C | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU** (structure-tensor based). |

### 5.11 Filter > Other, Video, and the Filter Gallery set

| Feature | Photoshop behavior (1 sentence, precise) | Diff | MoSCoW | Phase | Ref | Notes |
|---|---|---|---|---|---|---|
| High Pass | Keeps detail above a radius, suppressing low-frequency tone. | 1 | M | 2 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. Frequency-separation retouching depends on it. |
| Custom | Applies a user-entered convolution kernel with scale and offset. | 1 | C | 3 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. |
| Maximum | Dilates by radius, with Squareness/Roundness preserve. | 1 | S | 3 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. Used for mask choking; shares code with Modify > Expand. |
| Minimum | Erodes by radius. | 1 | S | 3 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. |
| Offset | Shifts content by X/Y with Wrap Around, Repeat Edge or Set to Background. | 1 | S | 3 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. Wrap Around is how seamless textures are made. |
| HSB/HSL | Converts RGB channel data to HSB or HSL representation and back. | 1 | C | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. Absent from Photopea. |
| De-Interlace | Removes odd or even video field lines. | 1 | W | — | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | Absent from Photopea. Video-adjacent; out of scope. |
| NTSC Colours | Clamps colours to the NTSC broadcast gamut. | 1 | W | — | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | Out of scope. |
| Gallery > Artistic (15 filters) | Colored Pencil, Cutout, Dry Brush, Film Grain, Fresco, Neon Glow, Paint Daubs, Palette Knife, Plastic Wrap, Poster Edges, Rough Pastels, Smudge Stick, Sponge, Underpainting, Watercolor. | 4 | C | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**, mostly. Diff 4 for the *set*; each is roughly a day once the framework exists. Photopea ships equivalents. |
| Gallery > Brush Strokes (8 filters) | Accented Edges, Angled Strokes, Crosshatch, Dark Strokes, Ink Outlines, Spatter, Sprayed Strokes, Sumi-e. | 3 | C | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. |
| Gallery > Distort (3 filters) | Diffuse Glow, Glass, Ocean Ripple. | 2 | C | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. |
| Gallery > Sketch (14 filters) | Bas Relief, Chalk & Charcoal, Charcoal, Chrome, Conté Crayon, Graphic Pen, Halftone Pattern, Note Paper, Photocopy, Plaster, Reticulation, Stamp, Torn Edges, Water Paper. | 3 | C | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. All depend on the current foreground/background colours. |
| Gallery > Stylize (1 filter) | Glowing Edges. | 1 | C | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. |
| Gallery > Texture (6 filters) | Craquelure, Grain, Mosaic Tiles, Patchwork, Stained Glass, Texturizer. | 3 | C | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) | **GPU**. |

---

## 6. Colour Management

**The load-bearing constraint** ([R4 §5](../research/R4-electron-gpu-constraints.md)): Chromium reads the OS display ICC profile but approximates it as a parametric matrix + transfer function, and its own `IsColorSpaceAccurate()` signal is not exposed to JS. LUT-based profiles from hardware calibrators are therefore **not** applied faithfully. On macOS, ColorSync applies a final conversion to our pixels regardless. Consequence: we own the whole transform chain or we have no colour management at all.

| Feature | Photoshop behavior (1 sentence, precise) | Diff | MoSCoW | Phase | Ref | Notes |
|---|---|---|---|---|---|---|
| Working spaces | `Edit > Colour Settings…` sets RGB/CMYK/Gray/Spot working spaces and colour-management policies for mismatched and missing profiles. | 3 | S | 4 | [R5 §2](../research/R5-photoshop-features-ui.md) | v1 ships sRGB + Display P3 per Spine §3; the *policy* machinery matters more than the space count. |
| Embedded ICC profile read | Reads the document's embedded profile and honours it, or prompts on mismatch. | 2 | M | 2 | [R2 §7.2](../research/R2-psd-format-agpsd.md) | PSD image resource **1039** holds raw ICC bytes; **1041** marks an intentionally untagged document. `ag-psd` stores 1039 opaquely and re-emits it unchanged — correct, and the minimum bar. |
| Embedded ICC profile write | Embeds the working profile on save for every format that supports it. | 2 | M | 2 | [R2 §7.2](../research/R2-psd-format-agpsd.md) | An untagged export is a silent colour bug for the recipient. |
| Assign Profile | Reinterprets existing pixel values under a different profile, changing appearance without changing numbers. | 2 | M | 3 | [R5 §2](../research/R5-photoshop-features-ui.md) | The assign/convert distinction is *the* colour-management concept users get wrong; the dialog must explain it. |
| Convert to Profile | Transforms pixel values into a new space, preserving appearance, with engine, intent and BPC options. | 3 | M | 3 | [R5 §2](../research/R5-photoshop-features-ui.md) | `lcms2` bindings natively; **verify the wasm32 build early — this is a known integration risk, not a solved problem** ([R6 §6](../research/R6-cross-platform-strategy.md)). `qcms` is the pure-Rust fallback but is deliberately minimal. |
| Rendering intents | Perceptual / Saturation / Relative Colorimetric / Absolute Colorimetric. | 1 | S | 4 | [R5 §2](../research/R5-photoshop-features-ui.md) | Free once a CMM is wired in; meaningless without one. |
| Black point compensation | Maps source black to destination black to avoid crushed shadows. | 1 | S | 4 | — | A `lcms2` flag. |
| Soft proofing | `View > Proof Setup ▸` + `Ctrl/⌘+Y` previews the document as rendered on a target device profile. | 3 | C | 6 | [R5 §2](../research/R5-photoshop-features-ui.md) | Honest caveat: on Chromium this is only accurate if we apply the display profile ourselves as a 3D LUT in the final pass. Otherwise we are proofing a lie. |
| Gamut warning | `Shift+Ctrl/⌘+Y` flags out-of-gamut pixels for the proof profile. | 2 | C | 6 | [R5 §2](../research/R5-photoshop-features-ui.md) | **GPU**. |
| Display P3 / wide gamut output | Renders into a wide-gamut display space when the panel supports it. | 3 | S | 4 | [R4 §5](../research/R4-electron-gpu-constraints.md) | Canvas 2D accepts only `srgb` and `display-p3`; WebGPU takes `colorSpace` + `rgba16float`. Adobe shipped Photoshop Web on a Display P3 canvas. |
| Display ICC profile access | Photoshop reads the calibrated display profile directly from the OS. | 3 | S | 5 | [R4 §5](../research/R4-electron-gpu-constraints.md) | **There is no Electron API for this.** Requires a native addon: ColorSync on macOS, `GetICMProfile`/WCS on Windows, colord or the `_ICC_PROFILE` X11 atom on Linux — and that atom **does not exist on Wayland**. |
| 16-bit per channel pipeline | Full editing at 16 bits, halving banding in heavy grading. | 4 | S | 5 | Spine §3 | Model is U16; the GPU composite target steps up to RGBA32F for 16-bit documents (A6 / ADR-026) — RGBA16F would truncate to ~11 bits at every group boundary. PSD stores high-bit layer data in the `Lr16` tagged block. |
| 32-bit float / HDR | 32-bit float documents with HDR tone-mapping and 32-bit Preview Options. | 4 | C | 6 | [R2 §7.3](../research/R2-psd-format-agpsd.md) | PSD 32-bit is big-endian float32, typically **linear** — display needs an explicit gamma step. |
| CMYK documents | Full CMYK editing, separations and Trap. | 5 | W | 6 | [R2 §7.4](../research/R2-psd-format-agpsd.md) | **Read-only until v3 per Spine §3.** PSD CMYK values are stored **inverted** (0 = full ink). `ag-psd` throws on CMYK — the decode branch exists but is unreachable behind a header check, so even read support needs a patch. |
| Lab documents | Lab colour mode, with the documented blend-mode restrictions. | 4 | W | 6 | [R2 §7.4](../research/R2-psd-format-agpsd.md) | Stored as L (0–100 scaled) plus signed a/b biased by +128 at 8-bit. |
| Indexed colour | Palette-based mode with a colour table editor. | 2 | C | 6 | [R2 §7.4](../research/R2-psd-format-agpsd.md) | 768-byte planar palette in the colour-mode data section. `ag-psd` reads it since v24. Needed for GIF export quality. |
| Duotone | 1–4 ink monotone/duotone/tritone/quadtone with per-ink curves. | 3 | W | 6 | [R2 §7.4](../research/R2-psd-format-agpsd.md) | The Duotone specification block is **undocumented by Adobe** — preserve it verbatim or destroy it. Preservation is in scope for the round-trip contract even though editing is not. |
| Bitmap (1-bit) mode | 1-bit output with halftone screen, diffusion dither and pattern options. | 2 | C | 6 | [R5 §2](../research/R5-photoshop-features-ui.md) | |
| Grayscale mode | Single-channel documents with a Gray working space. | 2 | S | 4 | [R5 §2](../research/R5-photoshop-features-ui.md) | Cheaper than it looks if the pixel model is format-agnostic (Krita's `m_pixelSize`-only tile data). |
| Channels panel | Composite, per-component, spot and alpha channels with load/save-as-selection, new/duplicate/delete and Split/Merge Channels. | 3 | M | 3 | [Photopea](https://www.photopea.com/learn/channels) | Photopea has full channel support including independent alpha channels. |
| Spot channels | Named spot-colour channels with solidity, printed as separate plates. | 3 | C | 6 | [R5 §3.2](../research/R5-photoshop-features-ui.md) | Print workflow; must at minimum round-trip. |
| Histogram panel | Compact/Expanded/All-Channels views with channel and source selectors and statistics, plus an uncached-refresh warning. | 2 | S | 3 | [R5 §3.2](../research/R5-photoshop-features-ui.md) | Compute from the mip pyramid for a fast approximation, exactly as Photoshop's "cache level" implies. |
| Info panel readouts | Two configurable colour readouts, position, dimensions and up to 4 sampler values. | 2 | S | 3 | [R5 §3.2](../research/R5-photoshop-features-ui.md) | |
| Colour picker | HSB/RGB/Lab/CMYK/hex entry with out-of-gamut and non-web-safe warnings, plus swatch libraries. | 3 | M | 2 | [R5 §3.2](../research/R5-photoshop-features-ui.md) | Users judge an editor's colour competence by this dialog within 10 seconds. |
| Swatches panel + `.ASE` | Grouped swatches, drag-reorder, and Adobe Swatch Exchange import. | 2 | S | 3 | [R2 §5.2](../research/R2-psd-format-agpsd.md) | `ag-psd` contains an ASE parser already. |
| Blending gamma correctness | Photoshop blends in the document's gamma-encoded working space by default; the *Blend RGB Colours Using Gamma 1.00* option changes results. | 3 | M | 1 | Spine C8 / ADR-009 | Non-negotiable for PSD fidelity. The browser must never be allowed to silently linearize. Note the reported Photoshop bug `15474990` where Gamma 1.00 breaks pass-through groups. |

---

## 7. Text and Vector

**The honest framing:** type is the single deepest feature in the product. PSD stores text as `EngineData`, an undocumented Adobe-internal serialization, plus a `Rendered` sub-tree that **no open-source tool can regenerate** — any text edit invalidates it ([R2 §4, §6.1](../research/R2-psd-format-agpsd.md)). The viable strategy is `invalidateTextLayers`: write correct descriptor metadata, mark the layer stale, and let Photoshop redraw on open.

| Feature | Photoshop behavior (1 sentence, precise) | Diff | MoSCoW | Phase | Ref | Notes |
|---|---|---|---|---|---|---|
| Point type | Click and type; the line extends indefinitely and does not wrap. | 4 | S | 3 | [Photopea](https://www.photopea.com/learn/text) | Requires shaping, layout, caret model, selection model and IME. Diff 4 is for the *first* working text layer. |
| Paragraph type | Drag a box; text wraps, reflows on resize, and supports overset. | 3 | S | 3 | [Photopea](https://www.photopea.com/learn/text) | |
| Type on a path | Text flows along a path with baseline offset and flip controls. | 3 | C | 3 | [Photopea](https://www.photopea.com/learn/text) | Photopea has "text on a curve". |
| Vertical type | Vertical writing mode for CJK. | 2 | C | 6 | [R5 §1](../research/R5-photoshop-features-ui.md) | `ag-psd` warns that writing vertical orientation "may end up creating broken PSD file that will crash Photoshop on opening" — do not write it until verified. |
| Type mask tools | Produce a *selection* shaped like the type rather than a type layer. | 1 | C | 3 | [R5 §1](../research/R5-photoshop-features-ui.md) | Trivial once type rasterizes to a mask. |
| Text shaping | Correct glyph selection, ligatures, kerning and complex-script shaping. | 4 | S | 3 | [R6 §4.3](../research/R6-cross-platform-strategy.md) | `rustybuzz` passes 2,221/2,252 HarfBuzz tests at 1.5–2× slower; `harfrust` is within 25 % of HarfBuzz. Known gaps: rare Arabic ligature constructions, variable-font axis interpolation, Indic coverage. Photopea wrote its own (`Typr.js`) plus HarfBuzz WASM. |
| Font fallback | Substitutes a font containing the missing glyph, automatically and per-run. | 3 | M | 3 | [R6 §4.3](../research/R6-cross-platform-strategy.md) | **"Neither `fontdb` nor `cosmic-text` handles fallbacks automatically when a specific character is missing"** — you write this yourself. Without it, any document with an emoji or a CJK glyph shows tofu. |
| Font enumeration | Lists installed system fonts with previews at configurable sizes. | 2 | M | 3 | — | Needs a native path on each OS; slow if done naively at startup. |
| Missing-font handling | Flags missing fonts, offers replacement, and can resolve via Adobe Fonts. | 2 | S | 4 | [R5 §2](../research/R5-photoshop-features-ui.md) | Critical for the client-PSD use case: client files routinely reference fonts you do not have. Substituting silently is the wrong answer; the round-trip contract requires preserving the original font *name*. |
| Character panel | Family, style, size, leading, kerning (Metrics/Optical), tracking, vertical/horizontal scale, baseline shift, colour, faux bold/italic, caps, super/subscript, underline, strikethrough, language, anti-alias method. | 3 | S | 3 | [R5 §3.2](../research/R5-photoshop-features-ui.md) | Optical kerning is a genuinely separate algorithm from metric kerning. |
| Paragraph panel | 7 alignment/justification buttons, indents, space before/after, hyphenation, justification settings, single-line vs every-line composer. | 3 | C | 3 | [R5 §3.2](../research/R5-photoshop-features-ui.md) | The every-line (Knuth-Plass style) composer is a real algorithm; single-line is not. |
| Anti-alias method | None / Sharp / Crisp / Strong / Smooth (plus Windows LCD variants). | 2 | S | 3 | [R5 §1](../research/R5-photoshop-features-ui.md) | Five named modes that must round-trip even if the rendering differs slightly. |
| OpenType features | Standard and Discretionary Ligatures, Swash, Oldstyle, Stylistic Alternates, Titling Alternates, Ordinals, Fractions. | 2 | C | 4 | [R5 §2](../research/R5-photoshop-features-ui.md) | Feature tags passed through to the shaper. Absent from Photopea. |
| Glyphs panel | Browse and insert glyphs and alternates from the current font. | 2 | C | 4 | [R5 §3](../research/R5-photoshop-features-ui.md) | Photopea has this. |
| Character / Paragraph Styles | Named, reusable text styles applied to runs and paragraphs. | 3 | C | 6 | [R5 §6.2](../research/R5-photoshop-features-ui.md) | Absent from Photopea. `ag-psd` explicitly does not support predefined styles. |
| Warp Text | Applies a named warp (Arc, Arch, Flag, Wave, Fish, Rise, Bulge…) with Bend and distortion, non-destructively. | 2 | S | 3 | [Photopea](https://www.photopea.com/learn/text) | Photopea has warp presets. |
| Convert to Shape / Create Work Path | Converts type outlines into a shape layer or a path. | 2 | S | 3 | [R5 §2](../research/R5-photoshop-features-ui.md) | |
| Convert Point ↔ Paragraph text | Switches between the two type models. | 1 | C | 3 | [R5 §2](../research/R5-photoshop-features-ui.md) | |
| Find and Replace Text / Check Spelling | Text search-and-replace and spell checking across type layers. | 2 | C | 6 | [R5 §2](../research/R5-photoshop-features-ui.md) | Find-and-replace is genuinely useful for template work (Dan's persona); spell check is not. |
| Match Font | Identifies a font from an image region. | 5 | W | — | [R5 §2](../research/R5-photoshop-features-ui.md) | Needs a model and a font index. Out of scope. |
| `EngineData` read | — (PSD internal) | 4 | M | 4 | [R2 §4](../research/R2-psd-format-agpsd.md) | Required to display client text correctly. A bespoke token syntax with its own escaping rules. |
| `EngineData` write + invalidate | — (PSD internal) | 3 | M | 4 | [R2 §6.1](../research/R2-psd-format-agpsd.md) | Write metadata, mark the layer stale, let Photoshop redraw. Attempting to regenerate `Rendered` is a trap; no open-source tool does it. |
| Pen tool `P` | Draws Bézier paths with Auto Add/Delete and an optional Rubber Band preview, in Path / Shape / Pixels mode. | 3 | M | 3 | [Photopea](https://www.photopea.com/learn/vector-graphics) | The path engine blocks vector masks, shape layers and type-on-path. |
| Freeform Pen | Draws a path by freehand dragging, with a Magnetic option and Curve Fit. | 2 | C | 3 | [R5 §1](../research/R5-photoshop-features-ui.md) | Photopea calls it "Free Pen". |
| Curvature Pen | Click points; the curve is inferred and remains editable. | 2 | S | 3 | [Photopea](https://www.photopea.com/learn/vector-graphics) | Far more approachable than the classic Pen; Photopea has it. |
| Add / Delete / Convert Anchor Point | Path-editing sub-tools including smooth ↔ corner conversion with independent handles. | 2 | M | 3 | [R5 §1](../research/R5-photoshop-features-ui.md) | |
| Path Selection / Direct Selection | Select and move whole paths, or individual anchors and handles. | 2 | M | 3 | [R5 §1](../research/R5-photoshop-features-ui.md) | |
| Shape layers: Rectangle / Ellipse / Line / Polygon / Custom | Live parametric shapes with fill, stroke and re-editable properties. | 3 | S | 3 | [Photopea](https://www.photopea.com/learn/vector-graphics) | Photopea has live parametric Polygon, Star and Spiral but **no Triangle tool**. |
| Live shape properties | Post-creation editing of corner radii, sides, star indent, and shape-specific parameters. | 2 | S | 3 | [R5 §1](../research/R5-photoshop-features-ui.md) | The difference between a shape *tool* and a shape *layer*. |
| Boolean path operations | Combine, Subtract, Intersect, Exclude and Merge Components on overlapping paths. | 3 | S | 3 | [R5 §1](../research/R5-photoshop-features-ui.md) | A robust path boolean engine is a classic source of geometric edge cases; use a well-tested algorithm rather than writing one. |
| Stroke options | Width, colour/gradient/pattern, Caps, Corners, Dashes, and align inside/centre/outside. | 3 | S | 3 | [R5 §1](../research/R5-photoshop-features-ui.md) | Dashed and aligned strokes need path offsetting, which is harder than filling. |
| Paths panel | Work Path plus saved paths and vector-mask entries, with fill-path, stroke-path, load-as-selection, make-work-path and clipping-path operations. | 2 | S | 3 | [Photopea](https://www.photopea.com/learn/vector-graphics) | |
| Path ↔ selection conversion | Make Selection… (with feather and anti-alias) and Make Work Path… (with tolerance). | 2 | M | 3 | [R5 §3.2](../research/R5-photoshop-features-ui.md) | Selection → path needs contour tracing plus curve fitting. |
| Clipping path (print) | Marks a path as the document's clipping path for placement in a page-layout application. | 1 | C | 6 | [R5 §3.2](../research/R5-photoshop-features-ui.md) | Must round-trip; print workflows still use it. |
| Align Edges / pixel snapping | Snaps vector edges to the pixel grid for crisp rendering. | 1 | S | 3 | [R5 §1](../research/R5-photoshop-features-ui.md) | |

---

## 8. File Formats

**Round-trip fidelity tiers**, used in the Notes column:
**T0** = read-only. **T1** = write, appearance-preserving only (flattened). **T2** = write with structure (layers, names, order, blend, opacity). **T3** = write with structure **plus verbatim preservation of everything unmodelled** — the [`00` §4](00-Vision-and-Scope.md) wedge. **T4** = near-lossless. Tier definitions follow [R2 §6.3](../research/R2-psd-format-agpsd.md), which estimates T3 at 3–4 months and T4 at 9–18 months "and you will still not be lossless."

| Feature | Photoshop behavior (1 sentence, precise) | Diff | MoSCoW | Phase | Ref | Notes |
|---|---|---|---|---|---|---|
| PSD read — composite | Reads the flattened composite from the image data section. | 2 | M | 1 | [R2 §6.3](../research/R2-psd-format-agpsd.md) | **T0.** Check image resource 1057 `hasRealMergedData`; if absent, the composite is not trustworthy. A fallback preview only — never ship this and call it PSD support. |
| PSD read — layer tree | Reads layer records, all four channel compression codecs, channel IDs including −1/−2/−3, masks, groups and blend metadata. | 4 | M | 1 | ag-psd `readPsd` | **T0.** Group structure comes from `lsct`/`lsdk` sentinels; getting the ordering wrong scrambles the tree. Layer bounds may exceed and may be negative relative to document bounds — never size a buffer from document dimensions (a documented DoS vector). |
| PSD read — descriptors | Parses Adobe's descriptor format, used for effects, adjustments, smart objects and vector data. | 3 | M | 2 | [R2 §3](../research/R2-psd-format-agpsd.md) | Reading is the easy half. The key-or-classID encoding is the one thing to get exactly right. |
| PSD read — layer styles `lfx2` | Reads all 10 effects with their full parameter sets. | 3 | M | 3 | [R2 §2.1](../research/R2-psd-format-agpsd.md) | |
| PSD read — adjustment layers | Reads all 16 adjustment types' parameters. | 3 | M | 2 | [R2 §2.2](../research/R2-psd-format-agpsd.md) | |
| PSD read — smart objects | Reads `SoLd` placement plus `lnk2` linked/embedded payloads. | 4 | S | 3 | [R2 §2.1](../research/R2-psd-format-agpsd.md) | Embedded payloads are whole PSBs inside the file. |
| PSD read — vector data | Reads `vmsk`/`vsms`, `vstk`, `vscg`, `vogk` path and shape data. | 3 | S | 3 | [R2 §2.1](../research/R2-psd-format-agpsd.md) | |
| PSD read — 16/32-bit | High-bit-depth layer data lives in `Lr16`/`Lr32` tagged blocks with ZIP-with-prediction. | 3 | S | 5 | [R2 §7.3](../research/R2-psd-format-agpsd.md) | `ag-psd` supports these since v20 — the README claiming otherwise is stale. The 32-bit predictor also byte-shuffles planes by significance. |
| PSD write — structural | Writes a valid PSD whose layers, order, names, blend modes, opacity, masks and groups open correctly in Photoshop. | 4 | M | 2 | ag-psd `writePsd` | **T2.** The descriptor *writer* is the expensive half — budget a third of the effort on it alone. |
| PSD write — opaque preservation | — (not a Photoshop feature; this is our wedge) | 4 | M | 4 | [R2 §6.3](../research/R2-psd-format-agpsd.md) | **T3.** Every unknown tagged block, unknown image resource, descriptor `_classID`/`_name`, the Duotone blob and `EngineData` are retained byte-exact and re-emitted in original order. Without this the product degrades every time Adobe ships a release. |
| PSD write — composite regeneration | Photoshop writes a correct flattened composite alongside the layers. | 4 | S | 4 | [R2 §6.1](../research/R2-psd-format-agpsd.md) | **No open-source library recomposites with Photoshop's exact blend math** (Dissolve is stochastic). Our compositor is the asset that makes this possible — it is the one place we can beat `ag-psd` outright. Otherwise set `hasRealMergedData = false`. |
| PSB (Large Document Format) | Same `8BPS` signature with version 2; 8-byte section/channel lengths, uint32 RLE counts, `vmsk` written as `vsms`, up to 300 000 px. | 2 | S | 4 | [R2 §7.1](../research/R2-psd-format-agpsd.md) | Thread a single `large: boolean` through reader and writer — "maybe 2 % of a codebase" for double the addressable file set. `ag-psd` already supports it despite its README. |
| `.psy` native format | — (our format) | 3 | M | 2 | — | Must store what PSD cannot: tile layout, mip levels, our filter stack, and the preserved PSD blob for files that came from PSD. See OQ-01-02. |
| PNG read/write | Lossless RGBA with optional interlacing; 8 and 16-bit. | 2 | M | 1 | [UPNG.js](https://github.com/photopea/UPNG.js) | Photopea wrote its own PNG engine and moved quantization from k-means to k-d trees. Rust `png` crate is fine. |
| APNG | Animated PNG. | 1 | C | 6 | [UPNG.js](https://github.com/photopea/UPNG.js) | Export only. |
| JPEG read/write | Lossy DCT with a quality setting, chroma subsampling and progressive option. | 2 | M | 1 | [R6 §4.3](../research/R6-cross-platform-strategy.md) | Pure-Rust `jpeg-decoder`/`zune-jpeg` are fine; use `turbojpeg` bindings on desktop if profiling demands it. |
| TIFF read/write | Multi-layer, multi-page, LZW/ZIP/JPEG compression, 8/16/32-bit, CMYK. | 3 | S | 3 | — | Photoshop writes layered TIFFs; clients send them. `[INFERRED]` on the layer-block encoding, which is Adobe-private. |
| WebP read/write | Lossy and lossless with alpha and animation. | 2 | S | 3 | — | |
| AVIF read/write | AV1-based still image, HDR-capable. | 2 | C | 6 | — | Encode is slow; a background-job UX is required. `[INFERRED]` |
| GIF read/write | Indexed, animated, with transparency. | 2 | S | 3 | [UPNG.js](https://github.com/photopea/UPNG.js) | Quantization quality is the whole game; reuse the Indexed-mode palette code. |
| BMP read/write | Uncompressed Windows bitmap. | 1 | C | 3 | — | Trivial, occasionally required by old pipelines. |
| TGA read/write | Targa, with RLE and alpha. | 1 | C | 6 | — | Game-art pipelines still use it. |
| ICO write | Multi-resolution Windows icon. | 1 | C | 6 | — | |
| HEIC read | Apple's HEIF container. | 3 | C | 6 | — | Patent-encumbered decoders; check licensing before shipping. `[INFERRED]` |
| RAW read | Camera raw decoding to a flat layer, via a raw decoder library. | 3 | C | 6 | — | The research does not evaluate raw decoders, so the library, its licence terms and its wasm32 buildability are all open. `[INFERRED]` **Decoding only, not a develop module** ([`00` §5.3](00-Vision-and-Scope.md)). Photopea supports raw *decoding* with a large camera-model list. `[INFERRED]` on the exact library choice. |
| SVG import | Rasterizes or converts vector artwork into shape layers. | 3 | C | 6 | [R6 §4.3](../research/R6-cross-platform-strategy.md) | `resvg` is mature and widely deployed. Import as shapes, not as a flat raster, or the feature is pointless. |
| SVG export | Exports shape and type layers as vector. | 2 | C | 6 | — | Photoshop's own `Copy SVG` is per-layer. |
| PDF import | Rasterizes pages, or opens a page as a document; multi-page → artboards. | 4 | C | 6 | [Photopea](https://www.photopea.com/learn/artboards) | Photopea maps PDF pages to artboards. A full PDF interpreter is a large dependency. |
| PDF export | Writes a PDF, optionally preserving vector and text. | 3 | C | 6 | — | Print deliverable; PDF's transparency model maps cleanly onto ours ([R3 §4](../research/R3-blend-modes-compositing.md)) — except pass-through groups, which have **no PDF representation** and must be flagged as a lossy conversion. |
| EXR read/write | OpenEXR scene-linear float, multi-channel. | 3 | C | 6 | — | Blocked on 32-bit float documents. `[INFERRED]` |
| HDR (Radiance) read | `.hdr` RGBE images. | 1 | C | 6 | — | |
| ICC profile files | Load and embed `.icc`/`.icm` profiles. | 1 | S | 4 | [R2 §7.2](../research/R2-psd-format-agpsd.md) | |
| `.ABR` brushes | Photoshop brush presets. | 2 | S | 4 | [R2 §5.2](../research/R2-psd-format-agpsd.md) | `ag-psd` exports an ABR reader. Photopea imports *and exports*. |
| `.ASL` styles | Photoshop layer-style presets. | 2 | C | 6 | [Photopea](https://www.photopea.com/learn/layer-styles) | |
| `.CSH` shapes / `.ASE` swatches / `.GRD` gradients / `.ATN` actions | Photoshop asset formats users already own. | 3 | C | 6 | [R2 §5.2](../research/R2-psd-format-agpsd.md) | `ag-psd` has CSH and ASE readers. `.ATN` needs the action model first. **Decoders only — ship none of Adobe's content** ([`00` §8](00-Vision-and-Scope.md)). |
| Drag-and-drop / file associations | OS-level open-with, drag onto the dock/taskbar, and recent documents. | 2 | M | 2 | [R4 §7](../research/R4-electron-gpu-constraints.md) | Owning the `.psd` file association is a support burden as well as a feature; make it opt-in. |

---

## 9. UI / UX

| Feature | Photoshop behavior (1 sentence, precise) | Diff | MoSCoW | Phase | Ref | Notes |
|---|---|---|---|---|---|---|
| Panel docking | Panels dock into columns, collapse to icons, group into tabs, and tear off into floating windows. | 4 | M | 2 | [R5 §8](../research/R5-photoshop-features-ui.md) | Photopea deliberately does **not** do this — its sidebar is two fixed foldable columns with no user-saved workspaces. That is a legitimate simplification and a genuine differentiator if we do the full thing. |
| Workspaces | Named panel layouts, optionally capturing keyboard shortcuts, menus and the toolbar; built-ins plus user-saved; Reset and Lock Workspace. | 3 | S | 3 | [R5 §8](../research/R5-photoshop-features-ui.md) | Toolbar customization saved with preferences is why tools "disappear" after updates — do not repeat that bug. |
| Options bar | A per-tool parameter bar that fully rebuilds on tool change and retains per-tool state across sessions. | 3 | M | 2 | [Photopea](https://www.photopea.com/learn/workspace) | Anatomy: tool icon + tool-preset picker → tool controls → panel toggles. Reset Tool / Reset All Tools via the tool-icon context menu. |
| Tool presets | Store a tool's complete options-bar configuration (and for brushes, tip + colour), surfaced in a picker and a panel with **Current Tool Only**. | 2 | S | 3 | [R5 §8](../research/R5-photoshop-features-ui.md) | Photopea has the same Current-Tool-Only option. |
| Toolbar customization | `Edit > Toolbar…` moves tools between Toolbar and Extra Tools lists, with Restore Defaults. | 2 | C | 3 | [Adobe](https://helpx.adobe.com/photoshop/kb/bringing-back-tools.html) | |
| Keyboard shortcut customization | `Edit > Keyboard Shortcuts…` with switchable sets, categories (Application Menus / Panel Menus / Tools / Task spaces), conflict warnings and HTML export. | 3 | S | 3 | [Adobe](https://helpx.adobe.com/photoshop/using/customizing-keyboard-shortcuts.html) | Conflict detection is the part that takes the time. |
| Default shortcut set | The full Photoshop default keymap, including tool letters and modal modifiers. | 3 | M | 2 | [R5 §4](../research/R5-photoshop-features-ui.md) | **Warning:** Adobe's canonical shortcut PDF is robots-blocked and the HTML is JS-rendered, so [R5 §4](../research/R5-photoshop-features-ui.md) rests on stable product knowledge, not a re-fetched table. Verify via `Edit > Keyboard Shortcuts > Export to HTML` on a live install before freezing. `[UNVERIFIED]` |
| Menu customization | `Edit > Menus…` shows/hides and colour-codes menu items; hidden items reveal with `Ctrl/⌘`-click. | 2 | C | 6 | [Adobe](https://helpx.adobe.com/photoshop/using/panels-menus.html) | |
| Native menu bar | A real OS menu bar with correct platform conventions. | 2 | M | 0 | [R4 §2](../research/R4-electron-gpu-constraints.md) | Electron gives this; it is one of the reasons Electron was chosen (Flutter has `PlatformMenuBar` on macOS only). |
| Contextual menus | Right-click menus relevant to the active tool, selection or panel. | 2 | M | 2 | [Adobe](https://helpx.adobe.com/photoshop/using/panels-menus.html) | |
| Scrubby sliders | Dragging a numeric field's *label* changes the value; `Shift` accelerates by 10×. | 1 | M | 2 | [Adobe](https://helpx.adobe.com/photoshop/using/panels-menus.html) | Small, invisible, and instantly noticed when missing. |
| Pop-up sliders | Fields with a triangle open a pop-up slider; `Shift`+arrow steps by 10 %. | 1 | S | 2 | [Adobe](https://helpx.adobe.com/photoshop/using/panels-menus.html) | |
| Numeric entry with arithmetic | Fields accept typed values, arrows, drags and **simple arithmetic** such as `100/3`. | 1 | S | 2 | [R5 §8](../research/R5-photoshop-features-ui.md) | |
| Pop-up preset panels | Brushes, swatches, gradients, styles, patterns, contours and shapes open from an options-bar thumbnail. | 2 | S | 3 | [Adobe](https://helpx.adobe.com/photoshop/using/panels-menus.html) | |
| Screen modes | `F` cycles Standard → Full Screen with Menu Bar → Full Screen. | 1 | S | 2 | [R5 §1](../research/R5-photoshop-features-ui.md) | |
| Panel visibility toggles | `Tab` hides all panels; `Shift+Tab` hides all but the toolbar. | 1 | S | 2 | [R5 §4.1](../research/R5-photoshop-features-ui.md) | |
| Navigator panel | A proxy thumbnail with a view rectangle and a zoom slider. | 1 | C | 3 | [R5 §3.2](../research/R5-photoshop-features-ui.md) | Cheap once the mip pyramid exists. |
| Zoom / pan / rotate view | Scrubby zoom, `Space` pan, `Alt`+wheel zoom, `R` rotate view with a reset, all non-destructive. | 3 | M | 1 | [R5 §4.2](../research/R5-photoshop-features-ui.md) | Do **not** implement canvas zoom via Electron's `zoomFactor` — it interacts badly with `devicePixelRatio` maths. |
| HiDPI / multi-monitor | Renders crisply at fractional and integer scale factors, adapting when a window moves between displays. | 3 | M | 2 | [R4 §9](../research/R4-electron-gpu-constraints.md) | The canvas backing store **must** be resized on `display-metrics-changed` or the document goes soft. Linux fractional scaling under Wayland is the roughest edge; test GNOME and KDE separately. |
| Themes | Interface brightness is selected in Preferences > Interface. | 1 | S | 2 | [R5 §2](../research/R5-photoshop-features-ui.md) | Photopea offers a theme switcher under its *More* menu. Number of Photoshop brightness levels `[INFERRED]`. |
| Localization | Full UI translation with locale-aware number and unit formatting. | 3 | C | 6 | [R5 §6.3](../research/R5-photoshop-features-ui.md) | Photopea ships a language switcher; it is part of why it has global reach. Externalize every string from day one even if only English ships. |
| Accessibility | Keyboard operation of menus and dialogs, sufficient contrast, and screen-reader labelling of controls. | 4 | S | 3 | — | Keyboard-complete operation is achievable; a screen-reader-navigable *canvas* is a research project. See OQ-00-10. |
| Touch / tablet UI | Larger hit targets, gesture navigation and a restructured panel layout for direct manipulation. | 4 | C | 5 | [R6 §2.6](../research/R6-cross-platform-strategy.md) | The generalizable lesson from every Qt port: the code moves, the interaction model does not. **This redesign is the real iPad cost, not the port.** |
| Preferences | General, Interface, Workspace, Tools, History, File Handling, Export, Performance, **Scratch Disks**, Cursors, Transparency & Gamut, Units & Rulers, Guides/Grid/Slices, Plug-ins, Type. | 3 | M | 2 | [R5 §2](../research/R5-photoshop-features-ui.md) | Preferences are a subsystem (validation, migration, per-machine vs per-user) and are consistently underestimated. |
| Scratch disk configuration | Choose and order the volumes used for the scratch store, with free-space display. | 2 | M | 5 | Spine C4 | OPFS in browser/iPad contexts, real filesystem via Node in Electron — same trait, two impls. |
| Memory / cache budget setting | A user-set percentage of RAM plus cache levels and tile size. | 2 | M | 5 | Spine C3 | Default ~1 GB desktop / ~400 MB iPad. Expose it; users with 128 GB workstations will want it raised. |
| GPU settings + fallback | Toggle GPU acceleration and report the detected renderer. | 2 | M | 2 | Spine C7 | Must degrade to WebGL2 on Linux Chromium and blocklisted drivers, and report *which* backend is live. |
| Progress and cancellation | Long operations show progress and can be cancelled. | 2 | M | 2 | Krita [`kis_stroke_strategy.h`](https://invent.kde.org/graphics/krita/-/blob/master/libs/image/kis_stroke_strategy.h) | Krita's stroke strategy has explicit cancel and suspend/resume job kinds. Build cancellation into the job contract, not on top of it. |
| Crash recovery | Recovers unsaved documents after an unexpected termination. | 3 | S | 5 | [R6 §3.7](../research/R6-cross-platform-strategy.md) | On iPad the content process **will** be killed; recovery is not optional there. |
| Contextual task bar | A floating, context-sensitive action bar near the selection. | 2 | C | 6 | [R5 §3](../research/R5-photoshop-features-ui.md) | Recent Photoshop addition; divisive among professionals. |

---

## 10. Automation

| Feature | Photoshop behavior (1 sentence, precise) | Diff | MoSCoW | Phase | Ref | Notes |
|---|---|---|---|---|---|---|
| Actions: record | Records a sequence of operations with their parameters into a named action within a set. | 4 | C | 6 | [R5 §3.2](../research/R5-photoshop-features-ui.md) | Recordability is a **design constraint on every command in the app**, not a feature bolted on later. If the command log is designed for it in Phase 1, this is Diff 3; if not, it is a refactor. |
| Actions: play | Replays an action against the current document, with a per-step toggle and a modal-dialog column. | 2 | C | 6 | [R5 §3.2](../research/R5-photoshop-features-ui.md) | |
| Actions: insert menu item / stop / path / conditional | Inserts non-recordable commands, user prompts, paths, and conditional branches into an action. | 3 | W | 6 | [R5 §3.2](../research/R5-photoshop-features-ui.md) | Photopea has Record/New Action but no documented conditionals or droplets. |
| Batch | Runs an action over a folder of files with source/destination and file-naming rules. | 3 | C | 6 | [R5 §2](../research/R5-photoshop-features-ui.md) | The feature Dan's persona actually needs. |
| Droplets | Exports an action as a drag-and-drop executable. | 2 | W | 6 | [R5 §2](../research/R5-photoshop-features-ui.md) | Platform-specific executable generation; a security and code-signing problem in 2026. |
| Image Processor | Converts and resizes a folder of images to JPEG/PSD/TIFF with an optional action. | 2 | C | 6 | [R5 §2](../research/R5-photoshop-features-ui.md) | Batch's simpler sibling; ship it first. |
| Scripting API | Photoshop exposes ExtendScript (legacy JS), VBScript/AppleScript, and modern UXP. | 4 | C | 6 | [Photopea](https://www.photopea.com/learn/scripts) | **Recommendation: a sandboxed TypeScript/JS API, not ExtendScript.** ExtendScript is an ES3-era dialect with a dead toolchain; UXP is Adobe-proprietary. A typed API in the language the UI is already written in gives us type definitions, editor completion and no second runtime. **Counter-argument to weigh honestly:** Photopea deliberately implements *Adobe's own scripting DOM* so that "the same scripts, that you wrote previously for Adobe Photoshop, could be used in Photopea" — a real compatibility advantage we would be giving up. Resolve as OQ-01-06. |
| Script sandbox | — (not a Photoshop feature) | 3 | C | 6 | [R6 §3.1](../research/R6-cross-platform-strategy.md) | No filesystem or network access without an explicit user-granted capability. Also note App Store guideline 2.5.2 forbids downloading code that changes app functionality — scripts must be user content, not a plugin channel, on iPadOS. |
| Variables / data-driven graphics | Defines text and pixel-replacement variables bound to a data set, applied per record. | 3 | C | 6 | [R5 §2](../research/R5-photoshop-features-ui.md) | Directly serves the template-operator persona. Photopea has Variables. |
| CLI / headless mode | Photoshop has no true headless CLI. | 3 | C | 6 | — | A genuine differentiator: `psyclone --script x.ts --input '*.psd'` in CI. Requires the core to run without a GPU context — a real architectural constraint to honour early. `[INFERRED]` |
| Export As / Quick Export | Multi-format, multi-scale export with per-layer and per-artboard output. | 3 | M | 2 | [R5 §2](../research/R5-photoshop-features-ui.md) | The most-used "automation" feature by a wide margin. |
| Export layers to files | Writes each layer or group as a separate file. | 2 | S | 3 | [R5 §2](../research/R5-photoshop-features-ui.md) | |
| Plugin API | UXP plugins with panels and menu entries. | 5 | W | — | Spine §0 | **Out of scope permanently.** The sandboxed script API covers the real need without a marketplace, a review process or an API compatibility promise. |

---

## 11. Advanced / AI

**Ground rules for this section.** Every entry states what it *actually requires*: a model (architecture + trained weights), a dataset (if we must train), and an inference runtime. Nothing here is hand-waved. Note that the research corpus (`R1`–`R6`) contains **no** evaluation of ONNX Runtime Web or WebNN, so every runtime claim below is marked `[INFERRED]` and must be benchmarked before it is planned against.

**Runtime reality check `[INFERRED]`:** the plausible path is ONNX Runtime Web with a WebGPU execution provider, which would run in both Electron and a WKWebView shell for the same reason our compositor does. WebNN is a newer browser API with narrower availability. Neither has been verified for this project. What *is* verified: WebGPU compute shaders are available on Chromium desktop and on Safari 26+/WKWebView ([R6 §3.5](../research/R6-cross-platform-strategy.md)), so the compute substrate exists; and the iPad memory ceiling (~1 GB working set, 4 GB wasm32 address space) means a model's weights compete directly with the tile cache. A 100 MB model is a quarter of the iPad budget.

**The distribution problem nobody mentions.** Shipping model weights means: a much larger installer, a licence audit for every model and dataset, a promise to keep serving weights, and an update channel. For a solo developer, this is a permanent operational burden attached to a feature that is not the wedge.

| Feature | Photoshop behavior (1 sentence, precise) | Diff | MoSCoW | Phase | Ref | Notes |
|---|---|---|---|---|---|---|
| Content-Aware Fill | Fills a selection by synthesizing plausible content from a user-adjustable sampling region, in a dedicated task space. | 5 | W | 6 | [R5 §6.2](../research/R5-photoshop-features-ui.md) | **Requires:** no model — classical PatchMatch-style synthesis is well documented and Photopea ships "Heal Selection"/"Magic Cut" and Content-Aware *fill layers* without any ML. **Verdict: feasible, and the highest-value entry in this section.** Budget a quarter; expect the interactive sampling-region UI to cost as much as the algorithm. |
| Content-Aware Move / Extend | Moves an object and fills the origin. | 4 | W | 6 | [R5 §1](../research/R5-photoshop-features-ui.md) | **Requires:** the above, plus seam-aware compositing. **Verdict: feasible once inpainting exists.** |
| Select Subject | One click selects the image's main subject. | 5 | W | 6 | [R5 §2](../research/R5-photoshop-features-ui.md) | **Requires:** a salient-object-detection or promptable segmentation model (tens to hundreds of MB), an inference runtime, and a licence permitting commercial redistribution of the weights. **Verdict: technically feasible with an off-the-shelf permissively licensed model; the blockers are weight licensing, installer size and the iPad memory budget — not the maths.** `[INFERRED]` |
| Select Sky | One click selects the sky region. | 4 | W | 6 | [R5 §2](../research/R5-photoshop-features-ui.md) | **Requires:** a small semantic-segmentation model, or — honestly — a classical colour/gradient/position heuristic that works on 80 % of images. **Verdict: the classical version is a week and worth doing; the model version is not worth the distribution cost.** `[INFERRED]` |
| Object Selection | Detects and selects a hovered object. | 5 | W | 6 | [R5 §1](../research/R5-photoshop-features-ui.md) | **Requires:** the same promptable segmentation model as Select Subject, plus interactive-rate inference on a hover. **Verdict: the latency requirement is the hard part, not the model.** `[INFERRED]` |
| Sky Replacement | Detects the sky, replaces it, and harmonizes foreground lighting and edges. | 5 | W | — | [R5 §2](../research/R5-photoshop-features-ui.md) | **Requires:** segmentation + a matting model + colour harmonization + a shipped sky library (each image separately licensed). **Verdict: not feasible as a solo project at acceptable quality. Do not attempt.** |
| Neural Filters | A roster of cloud/AI filters (Skin Smoothing, Colorize, Style Transfer, Super Zoom, Depth Blur, Photo Restoration…). | 5 | W | — | [R5 §5.2](../research/R5-photoshop-features-ui.md) | **Requires:** one model per filter, most of which Adobe runs *server-side*. **Verdict: not feasible, and not desirable — a server contradicts [`00` §5.3](00-Vision-and-Scope.md)'s no-cloud position.** Photopea has none of these and is not obviously harmed by it. |
| Generative Fill / Expand | Synthesizes new content from a text prompt. | 5 | W | — | [R5 §6.2](../research/R5-photoshop-features-ui.md) | **Requires:** a diffusion model of several GB, a GPU inference stack, and either weight redistribution rights or a hosted service with per-generation cost. **Verdict: out of scope, permanently, for v1 per [`00` §5.3](00-Vision-and-Scope.md).** If it is ever revisited it should be as an *optional, user-supplied local endpoint*, never a bundled model. |
| Super Resolution / Preserve Details 2.0 | Upscales beyond the source resolution with plausible detail. | 4 | W | 6 | [R5 §2](../research/R5-photoshop-features-ui.md) | **Requires:** a small super-resolution CNN (a few MB — genuinely small) plus a runtime. **Verdict: the most tractable ML feature here.** A classical edge-directed upscaler covers most of the benefit at zero distribution cost and should be built first. `[INFERRED]` |
| AI denoise | Removes sensor noise while preserving detail, better than classical filters. | 4 | W | 6 | — | **Requires:** a denoising CNN plus a runtime. **Verdict: classical non-local-means or a guided filter (§5.6 Reduce Noise) delivers most of the value; ML is a refinement, not a prerequisite.** `[INFERRED]` |
| Face-Aware Liquify | Detects facial landmarks and exposes per-feature warp sliders. | 4 | W | 6 | [R5 §5.2](../research/R5-photoshop-features-ui.md) | **Requires:** a facial-landmark model (small, widely available) on top of base Liquify. **Verdict: feasible, but the licence and privacy posture of any face model must be reviewed before it ships.** `[INFERRED]` |
| Remove Tool | Brush over an object and it is erased with a generative fill. | 5 | W | 6 | [R5 §1](../research/R5-photoshop-features-ui.md) | **Verdict:** a UI shell over Content-Aware Fill. Build the fill first; the tool is then a week. |
| Depth estimation | Underlies Depth Blur and Neural Filters' relighting. | 5 | W | — | — | **Requires:** a monocular depth model. **Verdict: not needed for anything in scope.** `[INFERRED]` |

**Overall verdict for a solo developer.** Exactly one item in this section is worth building in the roadmap's lifetime: **classical Content-Aware Fill**, because it needs no model, no dataset, no runtime and no licence review, and because it unblocks four other features. Everything requiring shipped weights should be deferred until there is evidence that users are choosing a competitor over its absence — and the evidence so far points the other way: Photopea has none of it and serves ~10 million visits a month ([Failory](https://www.failory.com/interview/photopea)).

---

## § MVP definition — the exact cut line

Everything below is marked **M**. This is the complete filtered list, machine-extracted from the tables above so it cannot drift out of sync with them.

| Feature | Group | Diff | Phase |
|---|---|---|---|
| New document | Document Model | 2 | 1 |
| Open | Document Model | 2 | 1 |
| Save (native) | Document Model | 3 | 2 |
| Save As | Document Model | 2 | 2 |
| Close / Close All / Close Others | Document Model | 1 | 2 |
| Multiple documents | Document Model | 3 | 2 |
| Canvas Size | Document Model | 2 | 2 |
| Image Size | Document Model | 3 | 2 |
| Resample: Nearest Neighbour | Document Model | 1 | 2 |
| Resample: Bilinear | Document Model | 1 | 2 |
| Resample: Bicubic | Document Model | 2 | 2 |
| Crop tool | Document Model | 3 | 2 |
| `Image > Crop` | Document Model | 1 | 2 |
| Image Rotation 180 / 90 CW / 90 CCW | Document Model | 2 | 2 |
| Flip Canvas Horizontal / Vertical | Document Model | 1 | 2 |
| Guides | Document Model | 2 | 2 |
| Rulers | Document Model | 2 | 2 |
| Snapping | Document Model | 3 | 2 |
| Resolution / DPI | Document Model | 1 | 1 |
| Pixel layer | Layers and Compositing | 3 | 1 |
| Background layer | Layers and Compositing | 1 | 1 |
| Layer group | Layers and Compositing | 4 | 1 |
| Adjustment layer | Layers and Compositing | 4 | 2 |
| Fill layer: Solid Colour | Layers and Compositing | 1 | 2 |
| Fill layer: Gradient | Layers and Compositing | 2 | 2 |
| Normal `norm` | Layers and Compositing | 1 | 1 |
| Darken `dark` | Layers and Compositing | 1 | 1 |
| Multiply `mul ` | Layers and Compositing | 1 | 1 |
| Colour Burn `idiv` | Layers and Compositing | 2 | 1 |
| Linear Burn `lbrn` | Layers and Compositing | 1 | 1 |
| Darker Colour `dkCl` | Layers and Compositing | 2 | 1 |
| Lighten `lite` | Layers and Compositing | 1 | 1 |
| Screen `scrn` | Layers and Compositing | 1 | 1 |
| Colour Dodge `div ` | Layers and Compositing | 2 | 1 |
| Linear Dodge (Add) `lddg` | Layers and Compositing | 1 | 1 |
| Lighter Colour `lgCl` | Layers and Compositing | 2 | 1 |
| Overlay `over` | Layers and Compositing | 1 | 1 |
| Soft Light `sLit` | Layers and Compositing | 2 | 1 |
| Hard Light `hLit` | Layers and Compositing | 1 | 1 |
| Vivid Light `vLit` | Layers and Compositing | 2 | 1 |
| Linear Light `lLit` | Layers and Compositing | 1 | 1 |
| Pin Light `pLit` | Layers and Compositing | 1 | 1 |
| Hard Mix `hMix` | Layers and Compositing | 1 | 1 |
| Difference `diff` | Layers and Compositing | 1 | 1 |
| Exclusion `smud` | Layers and Compositing | 1 | 1 |
| Subtract `fsub` | Layers and Compositing | 1 | 1 |
| Divide `fdiv` | Layers and Compositing | 2 | 1 |
| Hue `hue ` | Layers and Compositing | 2 | 1 |
| Saturation `sat ` | Layers and Compositing | 1 | 1 |
| Colour `colr` | Layers and Compositing | 1 | 1 |
| Luminosity `lum ` | Layers and Compositing | 1 | 1 |
| Pass Through `pass` | Layers and Compositing | 4 | 1 |
| Opacity | Layers and Compositing | 1 | 1 |
| Fill opacity | Layers and Compositing | 2 | 1 |
| Layer mask | Layers and Compositing | 3 | 1 |
| Clipping mask | Layers and Compositing | 3 | 1 |
| Isolated groups | Layers and Compositing | 2 | 1 |
| Layer visibility | Layers and Compositing | 1 | 1 |
| Lock: transparent pixels | Layers and Compositing | 1 | 2 |
| Lock: image pixels | Layers and Compositing | 1 | 2 |
| Lock: position | Layers and Compositing | 1 | 2 |
| Lock all | Layers and Compositing | 1 | 2 |
| Merge Down | Layers and Compositing | 2 | 2 |
| Merge Visible | Layers and Compositing | 1 | 2 |
| Flatten Image | Layers and Compositing | 1 | 2 |
| Rasterize: Type / Shape / Fill / Vector Mask / Smart Object / Layer / All | Layers and Compositing | 2 | 3 |
| Arrange (front/forward/backward/back/reverse) | Layers and Compositing | 1 | 2 |
| Layer via Copy / via Cut | Layers and Compositing | 1 | 2 |
| Group / Ungroup layers | Layers and Compositing | 1 | 1 |
| Layer-style engine | Layers and Compositing | 4 | 3 |
| Drop Shadow | Layers and Compositing | 2 | 3 |
| Inner Shadow | Layers and Compositing | 2 | 3 |
| Outer Glow | Layers and Compositing | 2 | 3 |
| Inner Glow | Layers and Compositing | 2 | 3 |
| Colour Overlay | Layers and Compositing | 1 | 3 |
| Gradient Overlay | Layers and Compositing | 2 | 3 |
| Stroke | Layers and Compositing | 2 | 3 |
| Global Light | Layers and Compositing | 1 | 3 |
| History (command log) | Layers and Compositing | 4 | 1 |
| Selection as an 8-bit mask | Selection System | 3 | 1 |
| Marching ants | Selection System | 3 | 2 |
| Rectangular Marquee `M` | Selection System | 2 | 2 |
| Elliptical Marquee | Selection System | 1 | 2 |
| Combine modes: New / Add / Subtract / Intersect | Selection System | 2 | 2 |
| Feather (at creation) | Selection System | 1 | 2 |
| Anti-alias toggle | Selection System | 1 | 2 |
| Lasso `L` | Selection System | 1 | 2 |
| Polygonal Lasso | Selection System | 1 | 2 |
| Magic Wand `W` | Selection System | 2 | 2 |
| Colour Range | Selection System | 3 | 3 |
| Modify > Expand | Selection System | 1 | 2 |
| Modify > Contract | Selection System | 1 | 2 |
| Modify > Feather | Selection System | 1 | 2 |
| Inverse / All / Deselect / Reselect | Selection System | 1 | 2 |
| Load layer transparency as selection | Selection System | 1 | 2 |
| Quick Mask `Q` | Selection System | 2 | 2 |
| Save Selection to channel | Selection System | 2 | 2 |
| Load Selection from channel | Selection System | 1 | 2 |
| Brush engine core | Painting and Retouch | 4 | 2 |
| Flat dab buffer | Painting and Retouch | 2 | 2 |
| Brush Tip Shape | Painting and Retouch | 2 | 2 |
| Shape Dynamics | Painting and Retouch | 3 | 2 |
| Smoothing | Painting and Retouch | 3 | 2 |
| Pressure / tilt / rotation input | Painting and Retouch | 3 | 2 |
| Coalesced input sampling | Painting and Retouch | 2 | 2 |
| Windows Ink driver detection | Painting and Retouch | 1 | 2 |
| Brush tool `B` | Painting and Retouch | 2 | 2 |
| Eraser `E` | Painting and Retouch | 1 | 2 |
| Clone Stamp `S` | Painting and Retouch | 3 | 2 |
| Healing Brush | Painting and Retouch | 4 | 3 |
| Spot Healing Brush `J` | Painting and Retouch | 4 | 3 |
| Dodge tool `O` | Painting and Retouch | 2 | 2 |
| Burn tool | Painting and Retouch | 1 | 2 |
| Gradient tool `G` — Linear | Painting and Retouch | 2 | 2 |
| Gradient — Radial | Painting and Retouch | 1 | 2 |
| Gradient — Angle | Painting and Retouch | 1 | 2 |
| Gradient — Reflected | Painting and Retouch | 1 | 2 |
| Gradient — Diamond | Painting and Retouch | 1 | 2 |
| Gradient dithering | Painting and Retouch | 1 | 2 |
| Gradient editor | Painting and Retouch | 3 | 2 |
| Paint Bucket | Painting and Retouch | 2 | 2 |
| Fill dialog | Painting and Retouch | 2 | 2 |
| Eyedropper `I` | Painting and Retouch | 2 | 2 |
| Free Transform | Painting and Retouch | 4 | 2 |
| Transform handles | Painting and Retouch | 2 | 2 |
| Transform modifiers | Painting and Retouch | 2 | 2 |
| Numeric transform | Painting and Retouch | 1 | 2 |
| Scale / Rotate / Skew / Distort / Perspective | Painting and Retouch | 1 | 2 |
| Rotate 180 / 90 CW / 90 CCW / Flip H / Flip V | Painting and Retouch | 1 | 2 |
| Brightness/Contrast | Adjustments and Filters | 1 | 2 |
| Levels | Adjustments and Filters | 2 | 2 |
| Curves | Adjustments and Filters | 3 | 2 |
| Exposure | Adjustments and Filters | 1 | 2 |
| Vibrance | Adjustments and Filters | 2 | 2 |
| Hue/Saturation | Adjustments and Filters | 3 | 2 |
| Colour Balance | Adjustments and Filters | 1 | 2 |
| Black & White | Adjustments and Filters | 1 | 2 |
| Invert | Adjustments and Filters | 1 | 2 |
| Filter framework | Adjustments and Filters | 3 | 2 |
| Filter preview (ROI) | Adjustments and Filters | 3 | 2 |
| Gaussian Blur | Adjustments and Filters | 2 | 2 |
| Add Noise | Adjustments and Filters | 1 | 2 |
| Unsharp Mask | Adjustments and Filters | 1 | 2 |
| High Pass | Adjustments and Filters | 1 | 2 |
| Embedded ICC profile read | Colour Management | 2 | 2 |
| Embedded ICC profile write | Colour Management | 2 | 2 |
| Assign Profile | Colour Management | 2 | 3 |
| Convert to Profile | Colour Management | 3 | 3 |
| Channels panel | Colour Management | 3 | 3 |
| Colour picker | Colour Management | 3 | 2 |
| Blending gamma correctness | Colour Management | 3 | 1 |
| Font fallback | Text and Vector | 3 | 3 |
| Font enumeration | Text and Vector | 2 | 3 |
| `EngineData` read | Text and Vector | 4 | 4 |
| `EngineData` write + invalidate | Text and Vector | 3 | 4 |
| Pen tool `P` | Text and Vector | 3 | 3 |
| Add / Delete / Convert Anchor Point | Text and Vector | 2 | 3 |
| Path Selection / Direct Selection | Text and Vector | 2 | 3 |
| Path ↔ selection conversion | Text and Vector | 2 | 3 |
| PSD read — composite | File Formats | 2 | 1 |
| PSD read — layer tree | File Formats | 4 | 1 |
| PSD read — descriptors | File Formats | 3 | 2 |
| PSD read — layer styles `lfx2` | File Formats | 3 | 3 |
| PSD read — adjustment layers | File Formats | 3 | 2 |
| PSD write — structural | File Formats | 4 | 2 |
| PSD write — opaque preservation | File Formats | 4 | 4 |
| `.psy` native format | File Formats | 3 | 2 |
| PNG read/write | File Formats | 2 | 1 |
| JPEG read/write | File Formats | 2 | 1 |
| Drag-and-drop / file associations | File Formats | 2 | 2 |
| Panel docking | UI / UX | 4 | 2 |
| Options bar | UI / UX | 3 | 2 |
| Default shortcut set | UI / UX | 3 | 2 |
| Native menu bar | UI / UX | 2 | 0 |
| Contextual menus | UI / UX | 2 | 2 |
| Scrubby sliders | UI / UX | 1 | 2 |
| Zoom / pan / rotate view | UI / UX | 3 | 1 |
| HiDPI / multi-monitor | UI / UX | 3 | 2 |
| Preferences | UI / UX | 3 | 2 |
| Scratch disk configuration | UI / UX | 2 | 5 |
| Memory / cache budget setting | UI / UX | 2 | 5 |
| GPU settings + fallback | UI / UX | 2 | 2 |
| Progress and cancellation | UI / UX | 2 | 2 |
| Export As / Quick Export | Automation | 3 | 2 |

**Totals: 184 Must-have features · Diff sum = 363 points · naive person-day conversion = 1965 days ≈ 94 person-months ≈ 7.8 years.**

### What that sum actually implies — read this before quoting a date

**The naive number is wrong, and knowing *why* it is wrong is the point of computing it.**

Summing a per-feature difficulty scale over 184 features gives 1,965 person-days — roughly 7.8 years of solo full-time work. That is longer than [Photopea took to become excellent](https://www.failory.com/interview/photopea) (~5 years), which the Spine's honesty clause fixes as our upper calibration. So the number is not a schedule; it is a diagnostic.

It over-counts for one specific, structural reason: **the Diff scale prices each feature as if it were built standalone, and roughly 40 % of the M list is marginal work on shared infrastructure.** The 27 blend modes are one shader with 27 branches, not 27 features. The five gradient types are one generator. The four lock types are one bit-field. Nearest/Bilinear/Bicubic are one resampler with three kernels. Once the compositor exists, Merge Down is an afternoon.

The honest estimate is therefore bottom-up by subsystem, not by feature:

| Subsystem | Covers | Person-months (low–high) |
|---|---|---|
| Foundations & packaging | Build, CI, Electron shell, IPC boundary, signing, installers | 1.5 – 2.5 |
| Tile store, COW, history | Spine C1/C5/C6, ADR-006, ADR-007 | 2.0 – 3.0 |
| Compositor | 27 blend modes, groups, pass-through, clipping, masks, blend-if | 2.5 – 4.0 |
| GPU backend | WebGPU primary + WebGL2 fallback + shader pipeline (ADR-004) | 2.0 – 3.0 |
| Document model & geometry | Canvas/image size, resampling, rotation, crop, guides, snapping | 1.0 – 1.5 |
| Viewport | Zoom/pan/rotate, mip pyramid, HiDPI, dirty-rect scheduling | 1.0 – 1.5 |
| Selection system | Mask model, all MVP selection tools, Modify, Quick Mask, channels | 2.0 – 2.5 |
| Brush engine + paint/retouch | Dab engine, dynamics, smoothing, pressure, clone, dodge/burn, gradient, bucket | 2.5 – 3.5 |
| Transform framework | Modal-state framework, Free Transform, warp | 1.0 – 1.5 |
| Adjustments + filter framework | ROI preview pipe, MVP adjustment set, MVP filters | 1.5 – 2.0 |
| Layer-style engine + 10 effects | Including Bevel and Emboss's 15 style×technique combinations | 2.0 – 3.0 |
| Smart objects + smart filters | Container layer, instancing, filter stack, shared filter mask | 1.0 – 1.5 |
| Type | Shaping, layout, caret/selection, font fallback, `EngineData` | 2.5 – 3.5 |
| Vector / path engine | Pen, anchors, booleans, shape layers, stroke options | 1.5 – 2.0 |
| PSD read | Layer tree, descriptors, styles, adjustments, smart objects, vector | 2.0 – 3.0 |
| PSD write + opaque preservation | The wedge, plus the 200-file corpus gate | 2.5 – 3.5 |
| Other codecs + `.psy` | PNG, JPEG, TIFF, WebP, GIF, native format | 1.0 – 1.5 |
| Colour management | ICC read/write, assign/convert, P3, native profile access | 1.5 – 2.0 |
| UI shell | Panels, docking, options bar, menus, shortcuts, preferences, dialogs | 3.0 – 4.0 |
| Export pipeline | Export As, per-layer/artboard output, format options | 0.5 – 1.0 |
| **Total** | | **≈ 35 – 50 person-months** |

**The blunt statement.** The M list as written is a **3-to-4-year solo project**. That is at or past the Photopea calibration, which means **the M list is a target, not a plan**. Note also that [R6 §5](../research/R6-cross-platform-strategy.md)'s "7–10 months to desktop MVP" figure is not in conflict with this: R6 defines MVP as *"load/save PSD+PNG+JPEG, 10+ layers with blend modes, brush with pressure, selections, 8 adjustment layers, transform, undo at 4000×4000"* — which is roughly the first six rows of the table above and none of layer styles, smart filters, type, vector, colour management or the round-trip contract.

### MVP-0 — the subset that actually ships first

To reach something defensible in **14–18 months** rather than 40, the following M items are demoted to **S** for the first shippable release. Each demotion is chosen so that the wedge ([`00` §4](00-Vision-and-Scope.md)) survives intact — because *preserving* a feature is far cheaper than *authoring* it, and the wedge only requires preservation.

| Demoted for MVP-0 | From | To | Rationale | Saves |
|---|---|---|---|---|
| Type layer **authoring** | M | S | Type layers are read, rendered, moved, hidden and **round-tripped**; they are not editable. This is exactly the tier `ag-psd` reaches and it satisfies the wedge. | ~2.5 mo |
| Vector/shape **authoring** (Pen, booleans, live shapes) | M | S | Paths and shape layers are rendered and preserved; the Pen tool arrives in Phase 3. Vector masks still work because they only need rendering. | ~2.0 mo |
| Assign / Convert Profile | M | S | MVP-0 reads, honours and re-embeds profiles; it does not transform between them. Colour is *correct*, just not *convertible*. | ~1.0 mo |
| Healing Brush, Spot Healing | M | S | Clone Stamp covers the workflow, badly but sufficiently, for one release. | ~1.5 mo |
| Panel docking / floating | M | S | Ship Photopea's model first — fixed foldable columns, no user workspaces — and add docking in Phase 3. | ~1.5 mo |
| Channels panel | M | S | Save/Load Selection still works; the panel UI is deferred. | ~0.5 mo |
| Bevel and Emboss | S *(already)* | C | The single most expensive layer style. Preserved on round-trip, rendered approximately, editable later. | ~1.0 mo |

**MVP-0 is therefore:** open and save PSD/PSB with full structural fidelity and opaque preservation · the complete compositor · masks, clipping, groups, blend-if · the selection system · a real brush engine with pressure · transform · the core adjustments as layers · 9 of 10 layer styles · smart objects and smart filters · PNG/JPEG/TIFF/WebP/GIF · colour-*correct* but not colour-*converting* · a fixed two-column panel layout. Type and vector are preserved but not authored, and the release notes say so plainly.

---

## § Deliberate omissions

Features consciously not built. Distinct from "W — won't for now": these are not expected to be revisited, and reversing one needs an ADR.

| Omitted | Reason |
|---|---|
| **Video, timeline, frame animation, Render Video** | Spine §0 non-goal. It doubles the document model (a time axis touches every layer, every cache, every undo entry) to compete in a category where Photopea already exceeds Photoshop. |
| **3D, materials, extrusion, the 3D panel** | Adobe removed 3D at v22.5 and discontinued Substance 3D Viewer on 2025-10-16 ([Adobe](https://helpx.adobe.com/photoshop/kb/3d-faq.html)). Building it is parity with a deleted feature. |
| **Cloud documents, Comments, Version History, Invite to Edit, Share for Review** | Requires a server, an identity system and a recurring cost. Photopea's entire hosting bill is ~$50/year ([Failory](https://www.failory.com/interview/photopea)) — we are copying that, deliberately. |
| **Libraries / asset-sync integration** | Same reason, plus it is an ecosystem lock-in mechanism we have no interest in reproducing. |
| **Generative Fill, Generative Expand, Neural Filters, Sky Replacement** | See §11. Each needs shipped model weights, a licence audit and an update channel; several need a server. The evidence that users will not defect over their absence is Photopea's ~10 M visits/month with none of them. |
| **Camera Raw as a develop module** | A product inside a product. RAW *decoding* to a flat layer is in scope for Phase 6; parametric raw development is not. |
| **Plugin marketplace, UXP-compatible plugin API** | Spine §0 non-goal. A marketplace is a review process, a signing chain, an API compatibility promise and a security surface, for one developer. The sandboxed script API covers the real need. |
| **Droplets** | Generating platform executables from user data in 2026 means code-signing each one or shipping something every OS treats as malware. |
| **Match Font** | Needs a model plus a licensed font index. |
| **Adobe scripting-DOM compatibility** | Tempting, because Photopea proves the value. Rejected because it means implementing a second, undocumented object model shaped by 25 years of Adobe history, and it constrains our own API forever. Revisit only via OQ-01-06. |
| **De-Interlace, NTSC Colours** | Broadcast-video relics. |
| **Art History Brush, Count tool, Pattern Stamp, Picture Frame, Tree, Lighting Effects** | All absent from Photopea, none requested by any persona in [`00` §2](00-Vision-and-Scope.md), each carries real UI surface. |
| **Non-linear history** | Photoshop ships it off by default. Real complexity in the history model for near-zero demand. |
| **Phone form factor** | Spine §0 non-goal. A different product wearing the same name. |

---

## § Dependency graph

The claim this diagram exists to make: **the compositor blocks nearly everything.** Almost no user-visible feature can be finished before it is correct, which is why it is Phase 1 and why it gets a golden-image test corpus before anything is built on top of it.

```mermaid
graph TB
    TILE["Tile store + COW<br/>(C1, C5, ADR-006)"]
    GPU["GPU backend<br/>WebGPU / WebGL2<br/>(ADR-004)"]
    COMP["<b>COMPOSITOR</b><br/>blend modes, groups,<br/>clipping, masks<br/>(C8, ADR-009)"]
    HIST["History<br/>(ADR-007)"]
    VIEW["Viewport + mips<br/>(C2)"]
    SEL["Selection system<br/>(masks as paint devices)"]
    BRUSH["Brush engine"]
    XFORM["Transform framework<br/>(modal states)"]
    ADJ["Adjustments +<br/>filter framework"]
    STYLE["Layer styles"]
    SO["Smart objects +<br/>smart filters"]
    PATH["Path / vector engine"]
    TYPE["Type engine<br/>shaping + fallback"]
    COLOR["Colour management<br/>ICC / CMM"]
    PSDR["PSD read"]
    PSDW["PSD write +<br/>opaque preservation"]
    SCRATCH["Scratch store<br/>OPFS / FS (C4)"]
    UI["UI shell<br/>panels, options bar"]
    AUTO["Actions + scripting"]
    EXPORT["Export pipeline"]

    TILE --> COMP
    GPU --> COMP
    TILE --> HIST
    TILE --> SCRATCH
    COMP --> VIEW
    COMP --> SEL
    COMP --> ADJ
    COMP --> STYLE
    COMP --> SO
    COMP --> PSDW
    COMP --> EXPORT
    HIST --> BRUSH
    TILE --> BRUSH
    SEL --> BRUSH
    SEL --> XFORM
    COMP --> XFORM
    ADJ --> SO
    STYLE --> SO
    PATH --> TYPE
    PATH --> SEL
    COMP --> PATH
    COLOR --> COMP
    PSDR --> COMP
    PSDR --> PSDW
    TYPE --> PSDW
    STYLE --> PSDW
    SO --> PSDW
    COLOR --> EXPORT
    VIEW --> UI
    UI --> AUTO
    XFORM --> AUTO
    ADJ --> AUTO
    EXPORT --> AUTO

    style COMP fill:#7f1d1d,color:#fff,stroke-width:3px
    style TILE fill:#1f2937,color:#fff
    style GPU fill:#1f2937,color:#fff
    style PSDW fill:#374151,color:#fff
```

**Reading the graph.**

1. **The compositor has 8 direct dependents** and is transitively upstream of every deliverable except the raw file parser. Nothing that renders can be *verified* before it is correct, so an incorrect compositor produces months of work that all has to be re-checked. Its golden-image corpus is therefore a Phase 1 deliverable, not a Phase 4 one.
2. **Colour management points *into* the compositor**, not out of it. The gamma-space blending rule (Spine C8) is a compositor property, so deferring colour management does not defer the decision — it only defers finding out it was wrong.
3. **PSD read feeds both the compositor and PSD write.** Read is not a leaf feature; it is the source of the test corpus that validates everything else.
4. **The path engine blocks type**, because type on a path, type-to-shape conversion and vector masks all go through it — which is why demoting vector authoring in MVP-0 also caps what type can do.
5. **Actions/scripting sit at the bottom of the graph** and depend on almost everything, which is the real argument for Phase 6 — and simultaneously the argument for designing every command to be recordable in Phase 1, because retrofitting recordability is a refactor of every command in the app.
6. **The scratch store is only reachable through the tile store.** If any code path allocates a whole layer outside the tile store, that path silently opts out of the iPad memory budget. This should be enforced by API shape, not by discipline.

---

## § Open questions

| ID | Question | Owner | Decide by |
|---|---|---|---|
| OQ-01-01 | **Resolved 2026-08-06 — yes, sanctioned.** ~~Is a second, explicitly-bounded flat buffer type a sanctioned exception to Spine C1, or must brush dabs also be tiled?~~ Spine **A3 / ADR-015** rules that C1 governs *persistent layer storage* only, and explicitly sanctions `FixedBuffer` — flat, contiguous, bounded, never retained across frames — for brush dabs, filter working buffers and selection scratch. The type is defined in [`04` §5.9](04-Document-Model.md); its invariants FB1–FB5 live in [`06` §1.9](06-Tools-Specification.md). | Engineering | Closed |
| OQ-01-02 | Is `.psy` a PSD superset (maximum interop, inherits PSD's warts, cheap round-trip) or an independent tiled container (better performance, a second converter to maintain forever)? Mirrors OQ-00-05. | Engineering | Phase 1 |
| OQ-01-03 | Does `Edit > Fade` ship? It requires the last operation to remain re-runnable with new blend parameters, which is a real constraint on the command-log design and must be decided *before* the command log is written, not after. | Engineering | Phase 1 |
| OQ-01-04 | Knockout (`knko`) requires carrying **shape separately from alpha** through the entire compositor ([R3 §4.4](../research/R3-blend-modes-compositing.md)). Do we pay that cost in Phase 1 for a feature rated C, or accept that knockout can never be added later without a compositor rewrite? | Engineering | Phase 1 |
| OQ-01-05 | Dissolve's noise is stochastic and no open-source tool reproduces Photoshop's exact pattern. Do we (a) ship a deterministic approximation and document the difference, (b) refuse to render Dissolve and warn, or (c) rasterize the layer on open? | Engineering | Phase 2 |
| OQ-01-06 | Scripting: our own sandboxed TypeScript API, or Photopea's approach of implementing Adobe's scripting DOM for drop-in compatibility with users' existing `.jsx` scripts? The compatibility win is real and directly serves the template-operator persona. | Product / Engineering | Phase 5 |
| OQ-01-07 | Which adjustments ship as **layers** in MVP-0 versus destructive commands only? Adjustment *layers* are what make the product non-destructive; adjustment *commands* are a tenth of the work. | Product | Phase 2 |
| OQ-01-08 | Do we implement Photoshop's Select-and-Mask brush set, or Photopea's trimap painter ([Photopea](https://www.photopea.com/learn/refine-edge))? The trimap is simpler, arguably clearer, and diverges from every user's muscle memory. | UX | Phase 3 |
| OQ-01-09 | `ag-psd` cannot recomposite after edits, and no open-source library matches Photoshop's blend math for the merged image. Do we write our own composite into the PSD (using our compositor — a real advantage) or set `hasRealMergedData = false` and let Photoshop rebuild it? The first risks a visible mismatch in other tools; the second risks blank thumbnails in file browsers. | Engineering | Phase 4 |
| OQ-01-10 | Do we patch `ag-psd` to enable its unreachable CMYK decode branch ([R2 §5.3](../research/R2-psd-format-agpsd.md)) to satisfy the Spine's "CMYK read-only until v3", or vendor a fork? Patching upstream is better citizenship; a fork is faster and we control it. | Engineering | Phase 4 |
| OQ-01-11 | The default keyboard-shortcut set rests on stable product knowledge, not a re-fetched Adobe table (Adobe's PDF is robots-blocked, the HTML is JS-rendered). Who verifies it against `Edit > Keyboard Shortcuts > Export to HTML` on a live install, and when? | Engineering | Phase 2 |
| OQ-01-12 | Brush dab caching trades subpixel precision for speed and Krita exposes the tradeoff as a user-facing precision dial 1–5. Do we expose it, or pick one point on the curve and hide it? | UX | Phase 5 |
| OQ-01-13 | Filter architecture: a per-layer *stack* (GIMP 3.x's model, 95 % of the power) or a general node graph? [R1 §5](../research/R1-photopea-gimp-krita.md) recommends the stack and explicitly warns against a user-arranged DAG. Confirm and close. | Engineering | Phase 3 |
| OQ-01-14 | Do we ship a classical Content-Aware Fill (§11 says it is the one feasible advanced feature, no model required) in Phase 6, or leave the gap and stay honest about it? | Product | Phase 5 |
| OQ-01-15 | TIFF layer blocks are Adobe-private. Do we write layered TIFF at all, or write flat TIFF and direct users to PSD for layered interchange? | Engineering | Phase 3 |

---

## § Conformance note

Every phase, difficulty and MoSCoW rating in this document is subordinate to [`_SPINE.md`](_SPINE.md). Where a research document recommends something the Spine forbids — most notably tile size and blending colour space — the Spine governs and the divergence is recorded in `08-Performance-and-Tech-Decisions.md` rather than silently resolved here.
