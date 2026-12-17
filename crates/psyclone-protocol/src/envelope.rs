//! The command envelope, the query set and the change-notification format.
//!
//! Spec: [`03-Architecture-Overview.md` §6.3] (envelope), [`§6.4`] (notifications).
//!
//! **Phase 0 scope** (`09` §4 P0-03; `09` §5 day 3): one command, one query, one
//! notification — but the *envelope* is the real shape, because the envelope is what
//! the whole architecture is betting on (Spine Rule 3: coarse, batched, serializable;
//! design it as a network hop). `03` §6.3's remaining `Command` variants land with the
//! subsystems that implement them, in Phase 1 and later.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::error::PsyError;
use crate::geometry::DocRect;

#[inline]
fn default_true() -> bool {
    true
}

#[inline]
fn default_one_u8() -> u8 {
    1
}

#[inline]
fn default_extra_channel_solidity() -> u8 {
    100
}

#[inline]
fn default_extra_channel_a() -> u8 {
    255
}

/// Transaction semantics for a batch (`03` §6.3).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
#[ts(export_to = "generated/")]
pub enum TransactionMode {
    /// All-or-nothing; one revision bump. **The default** (`03` §6.3).
    #[default]
    Atomic,
    /// In-flight interaction (a stroke): per-batch revision, no invariant check until
    /// `EndStroke`.
    Streaming,
}

/// What the batch should do to the history log (`03` §6.3).
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(tag = "kind", rename_all = "lowercase")]
#[ts(export_to = "generated/")]
pub enum HistoryIntent {
    /// Preview, viewport, cache warm — nothing is recorded.
    None,
    /// One new `HistoryEntry`.
    Entry {
        /// User-visible label, e.g. "Set Layer Opacity".
        label: String,
    },
    /// Merge into the open entry carrying this key (`03` §9.3 coalescing).
    Coalesce {
        /// User-visible label.
        label: String,
        /// Coalescing key. Batches sharing it merge.
        key: String,
    },
    /// Extend the entry this batch continues.
    Amend,
}

/// The command union.
///
/// Phase 0 carries exactly one variant. `03` §6.3 lists the full Phase 1+ set
/// (`AddLayer`, `SetLayerBlend`, `BeginStroke`, …); they are **deliberately absent**
/// rather than stubbed, because a union whose variants all `todo!()` gives the UI a
/// compiling API that lies about what the core can do.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, TS)]
#[serde(tag = "op")]
#[non_exhaustive]
#[ts(export_to = "generated/")]
pub enum Command {
    /// Round-trip probe. Exists so `bench/boundary-roundtrip` (`09` §4 Phase 0 exit
    /// criterion 4, "< 2 ms p99") has something to measure, and so day 3's vertical
    /// slice has a command that is not a query.
    Ping {
        /// Echoed back in the ack's `elapsed_ms` sibling; lets the client correlate.
        nonce: u32,
    },

    // ---- Phase 1 document commands (`03` §6.3) — lower via P1-37 `apply` ----
    /// Insert a layer node. `spec` is still the LayerSpec JSON placeholder (OQ-03-16).
    AddLayer {
        /// New identity — minted by the client, never by arena position (ADR-029).
        id: crate::id::LayerId,
        /// Parent ULID, or root when `None`.
        parent: Option<crate::id::LayerId>,
        /// Fractional index among siblings (already jittered; recorded for redo).
        frac: crate::order::FracIndex,
        /// Opaque node body until OQ-03-16 lands a typed LayerSpec.
        spec: crate::patch::LayerSpec,
    },
    /// Remove one or more layers by ULID.
    RemoveLayers {
        /// Layers to remove.
        layers: Vec<crate::id::LayerId>,
    },
    /// Atomic reparent/reorder — one `LayerPosition` per move (ADR-030).
    ReorderLayers {
        /// Ordered reparent/reorder steps.
        moves: Vec<LayerMove>,
    },
    /// Set a subset of blend params. Unset fields leave the layer unchanged.
    SetLayerBlend {
        /// Target layer.
        layer: crate::id::LayerId,
        /// Opacity 0..=255 when present.
        opacity: Option<u8>,
        /// Fill opacity 0..=255 when present.
        fill_opacity: Option<u8>,
        /// PSD 4CC blend mode key when present (4 ASCII bytes as a string).
        blend_mode: Option<String>,
        /// Clipping flag when present.
        clipping: Option<bool>,
    },
    /// Rename one layer.
    SetLayerName {
        /// Target layer.
        layer: crate::id::LayerId,
        /// New display name.
        name: String,
    },
    /// Show or hide one or more layers.
    SetLayerVisible {
        /// Targets.
        layers: Vec<crate::id::LayerId>,
        /// Visibility flag applied to every target.
        visible: bool,
    },

    // ---- Phase 2 stroke path (`03` §6.3, P2-19 / P2-24) ----
    /// Open a streaming stroke on one layer. Must be paired with [`Command::EndStroke`].
    /// Intermediate batches use `TransactionMode::Streaming` + `HistoryIntent::None`;
    /// `EndStroke` commits history.
    BeginStroke {
        /// Target pixel layer.
        layer: crate::id::LayerId,
        /// Brush parameters for this stroke (recorded for redo).
        brush: BrushSpec,
        /// Deterministic seed for dynamics/jitter (`06` §2.9). Never wall-clock.
        #[ts(type = "number")]
        seed: u64,
    },
    /// Pointer samples for the open stroke. Interleaved
    /// `x, y, pressure, tiltX, tiltY, t` as f32s (6 floats per sample).
    /// Coarse batch: never one command per pixel (Spine Rule 3).
    StrokeSamples {
        /// Flat sample stream; length must be a multiple of 6.
        samples: Vec<f32>,
    },
    /// Close the open stroke; commits history when the batch so requests.
    EndStroke,

    // ---- Document open / pixel ingest (P1-29 / P1-32 depth) ----
    /// Replace the paint workspace with a new blank canvas (drops open stroke).
    ResetPaintWorkspace {
        /// Canvas width (document pixels).
        width: i32,
        /// Canvas height (document pixels).
        height: i32,
    },
    /// Write a straight RGBA8 rectangle into a layer's tile store (ADR-031).
    /// `rgba_b64` is standard base64 of `width * height * 4` bytes.
    /// Coarse: one layer region per command, never per-pixel (Spine Rule 3).
    /// Callers must keep each command under the host budget (64 MiB decoded);
    /// large layers are chunked by the shell into multiple loads.
    LoadLayerPixels {
        /// Target layer identity.
        layer: crate::id::LayerId,
        /// Destination origin in document space.
        x: i32,
        /// Destination origin in document space.
        y: i32,
        /// Source width.
        width: i32,
        /// Source height.
        height: i32,
        /// Base64-encoded straight RGBA8.
        rgba_b64: String,
        /// When true, composite with source-over (skip a=0; blend partial alpha).
        /// Default false = replace (open/decode path). Type/path stroke use true.
        #[serde(default)]
        source_over: bool,
    },
    /// Ensure a pixel store exists for `layer` in the paint workspace (P2-07 depth).
    /// Used by New / + Layer so brush targets a real tile store, not only a mirror row.
    EnsurePaintLayer {
        /// Layer identity (same ULID mapping as strokes).
        layer: crate::id::LayerId,
        /// When true, fill canvas-sized white (typical Background).
        fill_white: bool,
    },
    /// Drop a layer's tile store from the paint workspace (does not touch DocTree).
    RemovePaintLayer {
        /// Layer to drop.
        layer: crate::id::LayerId,
    },
    /// Set a paint layer's display name so it is saved in the `.psy` manifest.
    /// Metadata only: does not touch the DocTree and does not add an undo step.
    SetPaintLayerName {
        /// Layer identity (same ULID mapping as strokes).
        layer: crate::id::LayerId,
        /// New display name; empty clears it.
        name: String,
    },
    /// Translate a paint layer's pixels by `(dx, dy)` document pixels (**P1-25 / Move**).
    /// Content that leaves the canvas is clipped; empty space is transparent.
    TranslatePaintLayer {
        /// Layer to move.
        layer: crate::id::LayerId,
        /// Horizontal shift in document pixels (positive = right).
        dx: i32,
        /// Vertical shift in document pixels (positive = down).
        dy: i32,
    },
    /// Toggle Invert display LUT on flatten (P2-09 CPU path; GPU WGSL exists separately).
    SetDisplayInvert {
        /// When true, flatten applies a full Invert LUT.
        enabled: bool,
    },
    /// Set a display-time LUT kind on flatten (**P3-19** depth; still CPU path).
    ///
    /// `kind`: `"none"` | `"invert"` | `"posterize"` | `"threshold"`.
    /// `param`: posterize levels (2–256) or threshold 0–255; ignored for none/invert.
    SetDisplayLut {
        /// LUT preset name.
        kind: String,
        /// Kind-specific parameter (levels or threshold).
        param: u8,
    },
    /// Attach a paint-host layer style preset (**P3-07** depth) applied on flatten.
    ///
    /// `effect`: `"none"` | `"dropShadow"` | `"innerShadow"` | `"outerGlow"` |
    /// `"innerGlow"` | `"stroke"` | `"colorOverlay"` | `"gradientOverlay"` | `"satin"` |
    /// `"bevelEmboss"` (P3-08 Smooth only) | `"patternOverlay"`.
    /// Optional `distance` / `size` / `opacity` override default preset params.
    /// When `merge` is true, the effect is **added** to the existing stack (multi-effect).
    SetPaintLayerStyle {
        /// Target layer.
        layer: crate::id::LayerId,
        /// Style preset name.
        effect: String,
        /// Master enable for the preset.
        enabled: bool,
        /// When true, keep existing effects and add this one (**P3-07** multi-effect).
        #[serde(default)]
        merge: bool,
        /// Shadow/glow distance in document px (optional).
        #[serde(default)]
        distance: Option<f32>,
        /// Blur / stroke size in document px (optional).
        #[serde(default)]
        size: Option<f32>,
        /// Effect opacity 0..=255 (optional).
        #[serde(default)]
        opacity: Option<u8>,
        /// Optional red channel tint 0..=255.
        #[serde(default)]
        color_r: Option<u8>,
        /// Optional green channel tint 0..=255.
        #[serde(default)]
        color_g: Option<u8>,
        /// Optional blue channel tint 0..=255.
        #[serde(default)]
        color_b: Option<u8>,
        /// Pattern Overlay: paint-host pattern id (from DefinePaintPattern).
        #[serde(default)]
        pattern_id: Option<String>,
        /// Shadow/glow spread percent 0..100 (drop outer).
        #[serde(default)]
        spread: Option<f32>,
        /// Inner shadow/glow choke percent 0..100.
        #[serde(default)]
        choke: Option<f32>,
        /// Noise percent 0..100 on shadow/glow.
        #[serde(default)]
        noise: Option<f32>,
        /// Per-effect lighting angle degrees (when not using global light).
        #[serde(default)]
        angle_deg: Option<f32>,
        /// When false, use `angle_deg` instead of document global light.
        #[serde(default)]
        use_global_light: Option<bool>,
    },
    /// Set document global light for styles (**P3-07**, PSD IR 1037).
    SetGlobalLight {
        /// Lighting angle degrees 0..360 (Photoshop convention).
        angle_deg: f32,
        /// Altitude degrees 0..90.
        altitude_deg: f32,
    },
    /// Destructive filter apply on one paint layer (**P2-13 / P3-20**).
    ///
    /// `filter`: gaussianBlur | boxBlur | motionBlur | median | emboss | findEdges |
    /// solarize | maximum | minimum | offset | mosaic | clouds | reduceNoise |
    /// addNoise | unsharpMask | highPass.
    ApplyPaintFilter {
        /// Target layer.
        layer: crate::id::LayerId,
        /// Kernel name.
        filter: String,
        /// Kernel-specific parameter (radius / amount seed).
        param: f32,
        /// Optional JSON object for multi-parameter kernels (e.g. Color Lookup `.cube` text).
        /// Backward-compatible: older clients omit this field.
        #[serde(default)]
        extra_json: Option<String>,
    },
    /// Fill paint layer (respects selection mask when present).
    FillPaintLayer {
        /// Target layer.
        layer: crate::id::LayerId,
        /// R 0..=255.
        r: u8,
        /// G 0..=255.
        g: u8,
        /// B 0..=255.
        b: u8,
        /// A 0..=255.
        a: u8,
    },
    /// Hard rectangular selection mask on the paint host.
    SetSelectionRect {
        /// Left.
        x: i32,
        /// Top.
        y: i32,
        /// Width (≥1, or 0 clears).
        width: i32,
        /// Height.
        height: i32,
        /// Combine mode: new|add|subtract|intersect|exclude (`06` §3.3).
        #[serde(default)]
        mode: String,
    },
    /// Clear paint-host selection mask.
    ClearSelection,
    /// Magic wand: seed-fill selection from a layer (**P2-15**).
    MagicWandSelect {
        /// Sample layer.
        layer: crate::id::LayerId,
        /// Seed x.
        x: i32,
        /// Seed y.
        y: i32,
        /// Tolerance 0..=255.
        tolerance: u8,
        /// When true, 4-connected flood; when false, global colour match.
        contiguous: bool,
        /// Combine mode: new|add|subtract|intersect|exclude (`06` §3.3).
        #[serde(default)]
        mode: String,
        /// When true, match against the visible composite (Sample All Layers).
        #[serde(default)]
        sample_all_layers: bool,
        /// When true, soften binary edge (`06` §3.6 Anti-alias approx).
        #[serde(default)]
        anti_alias: bool,
        /// Sample size for seed colour average: 1|3|5|11|31 (`06` §3.6 / Eyedropper).
        #[serde(default = "default_one_u8")]
        sample_size: u8,
    },
    /// Merge upper layer into the layer below (**P2-07**).
    MergePaintDown {
        /// Upper layer to merge down.
        upper: crate::id::LayerId,
    },
    /// Flatten all visible paint layers into `dest` (**P2-07**).
    FlattenPaintVisible {
        /// Destination layer id (kept after flatten).
        dest: crate::id::LayerId,
    },
    /// Undo last paint mutation (wasm host snapshot stack).
    UndoPaint,
    /// Redo paint mutation.
    RedoPaint,
    /// Cap paint-host undo stack depth (prefs `historyStates`; byte budget still applies).
    SetPaintUndoMax {
        /// Max entries kept (clamped 5..=1000).
        max: u32,
    },
    /// Convert paint-host tile stores between 8 / 16 / 32 bits (**P5-09**).
    /// `bits` must be 8, 16, or 32 (F32 interactive host stores 0..=1 LE floats).
    ConvertPaintBitDepth {
        /// Target bits per channel.
        bits: u32,
    },
    /// Elliptical selection mask.
    SetSelectionEllipse {
        /// Left of bounding box.
        x: i32,
        /// Top of bounding box.
        y: i32,
        /// Width.
        width: i32,
        /// Height.
        height: i32,
        /// Combine mode: new|add|subtract|intersect|exclude.
        #[serde(default)]
        mode: String,
    },
    /// Polygonal selection: flat `[x0,y0,x1,y1,…]` (≥3 points).
    SetSelectionPolygon {
        /// Coordinate pairs.
        coords: Vec<i32>,
        /// Combine mode: new|add|subtract|intersect|exclude.
        #[serde(default)]
        mode: String,
    },
    /// Modify selection: invert|expand|contract|feather|smooth|grow|border.
    ModifySelection {
        /// Operation name (`invert`, `expand`, …).
        mode: String,
        /// Radius / strength.
        param: f32,
        /// Expand/Contract: treat canvas edge as selection boundary (`06` §3.10).
        /// Default true — full-canvas contract pulls in from edges.
        #[serde(default = "default_true")]
        at_canvas_bounds: bool,
    },
    /// Load layer alpha as selection.
    SelectLayerTransparency {
        /// Layer to sample.
        layer: crate::id::LayerId,
    },
    /// Colour Range selection from a layer (`06` §3.8).
    ColourRangeSelect {
        /// Sample layer.
        layer: crate::id::LayerId,
        /// Primary sample R (ignored when `preset` is set).
        r: u8,
        /// Primary sample G.
        g: u8,
        /// Primary sample B.
        b: u8,
        /// Fuzziness F ∈ [0, 200] (RGB ramp / hue expand).
        fuzziness: f32,
        /// Extra RGB samples packed as triples (multi-sample min distance).
        #[serde(default)]
        extra_rgb: Vec<u8>,
        /// Invert coverage after match.
        #[serde(default)]
        invert: bool,
        /// Preset key: reds/yellows/…/shadows/midtones/highlights/skin (empty = samples).
        #[serde(default)]
        preset: String,
        /// Sample positions for localized clusters: packed `[x0,y0,x1,y1,…]` doc space.
        #[serde(default)]
        sample_xy: Vec<f32>,
        /// Localized Colour Clusters range R ∈ [0, 100] (% of canvas diagonal; 0 = off).
        #[serde(default)]
        localized_range: f32,
    },
    /// Quick Selection brush dab on a layer (**P3-21**).
    QuickSelect {
        /// Sample layer.
        layer: crate::id::LayerId,
        /// Seed x.
        x: i32,
        /// Seed y.
        y: i32,
        /// Colour fuzziness.
        fuzziness: f32,
        /// Brush radius.
        radius: i32,
        /// Combine: add (grow, default) | subtract | new.
        #[serde(default)]
        mode: String,
        /// When true, expand using the visible composite colours.
        #[serde(default)]
        sample_all_layers: bool,
    },
    /// Two-stop gradient fill on a layer (**P2-25**).
    ApplyGradientPaint {
        /// Target layer.
        layer: crate::id::LayerId,
        /// Start x.
        x0: f32,
        /// Start y.
        y0: f32,
        /// End x.
        x1: f32,
        /// End y.
        y1: f32,
        /// Colour 0 RGBA.
        c0: [u8; 4],
        /// Colour 1 RGBA.
        c1: [u8; 4],
        /// When true, radial from (x0,y0).
        radial: bool,
    },
    /// Flip canvas.
    FlipPaintWorkspace {
        /// Flip X.
        horizontal: bool,
        /// Flip Y.
        vertical: bool,
    },
    /// Rotate canvas 90° CW × `quarters`.
    RotatePaintWorkspace {
        /// 1..=3.
        quarters: i32,
    },
    /// Resize canvas (**P2-28**).
    ResizePaintWorkspace {
        /// New width.
        width: i32,
        /// New height.
        height: i32,
        /// nearest|bilinear|bicubic.
        mode: String,
    },
    /// Dodge or burn under selection (**P2-24** depth).
    DodgeBurnPaint {
        /// Target layer.
        layer: crate::id::LayerId,
        /// When true, burn; else dodge.
        burn: bool,
        /// Strength 0..=1.
        amount: f32,
    },
    /// Clone stamp dab: copy circular patch from source onto dest (**P2-24** / **P3**).
    CloneStampDab {
        /// Target layer.
        layer: crate::id::LayerId,
        /// Destination centre x.
        dx: f32,
        /// Destination centre y.
        dy: f32,
        /// Source centre x.
        sx: f32,
        /// Source centre y.
        sy: f32,
        /// Brush radius document px.
        radius: f32,
        /// Hardness 0..=1.
        hardness: f32,
        /// Flow 0..=1.
        flow: f32,
        /// Sample source from visible composite (write still active layer).
        #[serde(default)]
        sample_all_layers: bool,
    },
    /// Spot healing dab — proximity-match or create-texture at a centre (**P3-22**).
    SpotHealDab {
        /// Target layer.
        layer: crate::id::LayerId,
        /// Centre x (document space).
        x: f32,
        /// Centre y (document space).
        y: f32,
        /// Brush radius document px.
        radius: f32,
        /// When true, use Create Texture (annulus 8×8 patches); else Proximity Match.
        #[serde(default)]
        create_texture: bool,
        /// Diffusion 1..=7; 0 = default 5 (`06` §4.4 σ = diffusion/2 on BC).
        #[serde(default)]
        diffusion: u8,
    },
    /// Healing brush dab — seamless clone from source with mean-color match (**P3-22**).
    HealDab {
        /// Target layer.
        layer: crate::id::LayerId,
        /// Destination centre x.
        dx: f32,
        /// Destination centre y.
        dy: f32,
        /// Source centre x.
        sx: f32,
        /// Source centre y.
        sy: f32,
        /// Brush radius document px.
        radius: f32,
        /// Sample source from visible composite (write still active layer).
        #[serde(default)]
        sample_all_layers: bool,
        /// Diffusion 1..=7; 0 = default 5.
        #[serde(default)]
        diffusion: u8,
        /// When true, sample `g` from a defined paint pattern (Source: Pattern).
        #[serde(default)]
        use_pattern: bool,
        /// Pattern id when `use_pattern` (from DefinePaintPattern).
        #[serde(default)]
        pattern_id: String,
    },
    /// Red-eye correction dab (**P3-22**).
    RedEyeDab {
        /// Target layer.
        layer: crate::id::LayerId,
        /// Centre x.
        x: f32,
        /// Centre y.
        y: f32,
        /// Radius.
        radius: f32,
        /// Strength 0..=1.
        strength: f32,
    },
    /// Patch Normal: fill selection from offset source region (**P3-22**).
    PatchSelection {
        /// Target layer.
        layer: crate::id::LayerId,
        /// Source offset X relative to selection origin.
        off_x: i32,
        /// Source offset Y relative to selection origin.
        off_y: i32,
        /// Edge feather in px.
        feather: i32,
        /// When true, mean-bias heal blend (seamless); else hard copy + feather.
        #[serde(default)]
        heal: bool,
        /// Sample source from visible composite.
        #[serde(default)]
        sample_all_layers: bool,
        /// When true, selection is the *source* and `(off_x,off_y)` is the
        /// destination origin relative to the selection (PS Destination mode).
        #[serde(default)]
        destination: bool,
        /// Diffusion 1..=7; 0 = default 5 (widens heal edge band).
        #[serde(default)]
        diffusion: u8,
        /// When true, skip writing where source alpha is 0 (Transparent).
        #[serde(default)]
        transparent: bool,
        /// When true, fill selection from a defined paint pattern (Use Pattern).
        #[serde(default)]
        use_pattern: bool,
        /// Pattern id when `use_pattern`.
        #[serde(default)]
        pattern_id: String,
    },
    /// Snapshot live tiles as smart-object source body (**P3-09**).
    SnapshotSmartSource {
        /// Layer to snapshot.
        layer: crate::id::LayerId,
    },
    /// Restore live tiles from smart-object source (**P3-09**).
    RestoreSmartSource {
        /// Layer to restore.
        layer: crate::id::LayerId,
    },
    /// Drop smart-object source body (Rasterize) (**P3-09**).
    ClearSmartSource {
        /// Layer.
        layer: crate::id::LayerId,
    },
    /// Restore source then re-apply smart filter list in order (**P3-10**).
    ReevalSmartFilters {
        /// Layer with a retained source.
        layer: crate::id::LayerId,
        /// Filter names (same tokens as ApplyPaintFilter).
        filters: Vec<String>,
        /// Parallel params (missing → 1.0).
        params: Vec<f32>,
    },
    /// Capture selection as the shared smart-filter mask (**P3-10**).
    SetSmartFilterMaskFromSelection {
        /// Smart-object layer.
        layer: crate::id::LayerId,
    },
    /// Clear the shared smart-filter mask.
    ClearSmartFilterMask {
        /// Layer.
        layer: crate::id::LayerId,
    },
    /// Set smart-object placement (source body unchanged) (**P3-09**).
    SetSmartPlacement {
        /// Layer with SO source.
        layer: crate::id::LayerId,
        /// Dest box x.
        x: i32,
        /// Dest box y.
        y: i32,
        /// Dest width.
        width: i32,
        /// Dest height.
        height: i32,
        /// Rotation degrees clockwise.
        rotation_deg: f32,
    },
    /// Background Eraser dab — erase colour similar to centre sample (**P3-21**).
    BackgroundEraserDab {
        /// Target layer.
        layer: crate::id::LayerId,
        /// Centre x.
        x: f32,
        /// Centre y.
        y: f32,
        /// Radius.
        radius: f32,
        /// RGB distance tolerance.
        tolerance: f32,
    },
    /// Smudge segment between two points (**P2-24**).
    SmudgeSegment {
        /// Target layer.
        layer: crate::id::LayerId,
        /// Start x.
        x0: f32,
        /// Start y.
        y0: f32,
        /// End x.
        x1: f32,
        /// End y.
        y1: f32,
        /// Radius.
        radius: f32,
        /// Strength 0..=1.
        strength: f32,
    },
    /// Flood-fill (paint bucket) on one layer at document (x,y).
    FloodFillPaint {
        /// Target layer.
        layer: crate::id::LayerId,
        /// Seed x.
        x: i32,
        /// Seed y.
        y: i32,
        /// Fill colour R.
        r: u8,
        /// Fill colour G.
        g: u8,
        /// Fill colour B.
        b: u8,
        /// Fill colour A.
        a: u8,
        /// Max channel delta 0..=255 for seed match.
        tolerance: u8,
        /// When true (default), 4-connected flood only; false = all similar pixels.
        #[serde(default = "default_true")]
        contiguous: bool,
        /// When true, match seed colour on the visible composite; write still targets `layer`.
        #[serde(default)]
        sample_all_layers: bool,
        /// Sample size for seed colour average: 1|3|5|11|31.
        #[serde(default = "default_one_u8")]
        sample_size: u8,
    },
    /// Duplicate a paint layer's tiles into a new LayerId (client-minted).
    DuplicatePaintLayer {
        /// Source layer.
        source: crate::id::LayerId,
        /// Destination layer id (new ULID from client).
        dest: crate::id::LayerId,
    },
    /// Crop the paint workspace to a document-space rect (**P2-29** depth).
    ///
    /// All layers are re-sampled to the crop ROI; canvas size becomes `(width, height)`.
    CropPaintWorkspace {
        /// Left edge in document pixels.
        x: i32,
        /// Top edge in document pixels.
        y: i32,
        /// Crop width (must be ≥ 1).
        width: i32,
        /// Crop height (must be ≥ 1).
        height: i32,
    },
    /// Move a paint layer one step in stack order (`toward_top` = higher z).
    ReorderPaintLayer {
        /// Layer to move.
        layer: crate::id::LayerId,
        /// When true, swap toward top of stack; false toward bottom.
        toward_top: bool,
    },
    /// Replace the paint workspace from a `.psy` zip (base64) — **P2-33** import.
    ImportPsy {
        /// Base64 of STORE-only `.psy` bytes.
        psy_b64: String,
    },
    /// Convert current selection → work path (**P3-14**).
    SelectionToWorkPath,
    /// Rasterize work path into selection mask (**P3-14**).
    WorkPathToSelection {
        /// Soft edge radius (0 = hard).
        soft: f32,
    },
    /// Replace work path with a document-space rectangle (**P3-14**).
    SetWorkPathRect {
        /// Left.
        x: f32,
        /// Top.
        y: f32,
        /// Width.
        width: f32,
        /// Height.
        height: f32,
    },
    /// Replace work path with a closed polyline of document-space points (**P3-12/14**).
    /// Flat `[x0,y0,x1,y1,…]` (≥3 points).
    SetWorkPathPolyline {
        /// Coordinate pairs.
        coords: Vec<f32>,
        /// Close the subpath.
        closed: bool,
    },
    /// Boolean the current work path with another polyline (**P3-11**).
    ///
    /// `op`: `"combine"` | `"subtract"` | `"intersect"` | `"exclude"`.
    /// Result replaces the work path.
    WorkPathBoolean {
        /// Other path flat coords `[x0,y0,…]`.
        other_coords: Vec<f32>,
        /// Whether `other` is closed.
        other_closed: bool,
        /// Boolean operation: combine | subtract | intersect | exclude.
        boolean_op: String,
    },
    /// Resample a paint layer into a destination rect (scale + position + rotation).
    /// Free Transform commit (**P2-27**). Source is the layer's full-canvas flat;
    /// content is taken from the tight alpha AABB and mapped into the dest box,
    /// then rotated around the box centre by `rotation_deg`.
    TransformPaintLayer {
        /// Layer to transform.
        layer: crate::id::LayerId,
        /// Destination origin x (unrotated box top-left).
        x: i32,
        /// Destination origin y.
        y: i32,
        /// Destination width (≥ 1).
        width: i32,
        /// Destination height (≥ 1).
        height: i32,
        /// Rotation degrees clockwise around the box centre (default 0).
        #[serde(default)]
        rotation_deg: f32,
    },
    /// Copy paint-host selection into a user layer mask (**PSD channel −2**).
    /// No selection → reveal-all (255) mask.
    SelectionToLayerMask {
        /// Target paint layer.
        layer: crate::id::LayerId,
    },
    /// Selection from one layer channel plane (**P3-24**).
    ///
    /// `channel`: 0=R, 1=G, 2=B, 3=A, 4=Rec.709 luminance. Plane bytes become A8 mask.
    SelectLayerChannel {
        /// Source paint layer.
        layer: crate::id::LayerId,
        /// Channel index 0..4 (4 = luminance).
        channel: u8,
        /// When true, invert coverage after load.
        #[serde(default)]
        invert: bool,
    },
    /// Create or update a document-level alpha/spot channel plane (**P3-24**).
    UpsertExtraChannel {
        /// Stable channel id (UI row id).
        id: String,
        /// Display name.
        name: String,
        /// `"alpha"` | `"spot"`.
        kind: String,
        /// Spot solidity 0..=100.
        #[serde(default = "default_extra_channel_solidity")]
        solidity: u8,
        /// Spot colour R (0..=255).
        #[serde(default)]
        color_r: u8,
        /// Spot colour G (0..=255).
        #[serde(default)]
        color_g: u8,
        /// Spot colour B (0..=255).
        #[serde(default)]
        color_b: u8,
        /// Spot colour A (0..=255).
        #[serde(default = "default_extra_channel_a")]
        color_a: u8,
    },
    /// Delete a document-level extra channel.
    DeleteExtraChannel {
        /// Channel id.
        id: String,
    },
    /// Copy selection mask into an extra channel (Save Selection).
    SelectionToExtraChannel {
        /// Channel id.
        id: String,
        /// Display name.
        name: String,
        /// `"alpha"` | `"spot"`.
        kind: String,
    },
    /// Load extra channel plane as selection.
    ExtraChannelToSelection {
        /// Channel id.
        id: String,
        /// Invert coverage.
        #[serde(default)]
        invert: bool,
    },
    /// Set spot solidity 0..=100.
    SetExtraChannelSolidity {
        /// Channel id.
        id: String,
        /// Solidity percent.
        solidity: u8,
    },
    /// Soft dab on extra channel plane (paint into alpha/spot).
    PaintExtraChannelDab {
        /// Channel id.
        id: String,
        /// Centre x.
        x: f32,
        /// Centre y.
        y: f32,
        /// Radius in document px.
        radius: f32,
        /// Target value 0..=255 (high = paint in, low = erase).
        value: u8,
    },
    /// Load full-canvas A8 into an existing extra channel (**P3-24** PSD open).
    LoadExtraChannelA8 {
        /// Channel id.
        id: String,
        /// Standard base64 of width×height A8.
        a8_b64: String,
    },
    /// Define a paint-host pattern tile from base64 RGBA8 (**P3-30**).
    DefinePaintPattern {
        /// Pattern id (stable key).
        pattern_id: String,
        /// Display name.
        name: String,
        /// Tile width.
        width: u32,
        /// Tile height.
        height: u32,
        /// Standard base64 of `width*height*4` straight RGBA8.
        rgba_b64: String,
    },
    /// Fill a layer rect by tiling a defined pattern (**P3-30**).
    FillPaintPattern {
        /// Target layer.
        layer: crate::id::LayerId,
        /// Pattern id from DefinePaintPattern.
        pattern_id: String,
        /// Rect origin x.
        x: i32,
        /// Rect origin y.
        y: i32,
        /// Rect width.
        width: i32,
        /// Rect height.
        height: i32,
    },
    /// Edit ▸ Fade last filter/fill (**amount** 0..=100, 100 = keep post-op).
    FadeLastOp {
        /// Fade amount percent.
        amount: f32,
    },
    /// Rasterize current work path onto a layer user mask and retain the path
    /// as the vector-mask source (**P3-14**).
    WorkPathToLayerMask {
        /// Target paint layer.
        layer: crate::id::LayerId,
        /// Soft edge radius (0 = hard fill).
        soft: f32,
    },
    /// Re-rasterize a retained vector-mask path into the user mask A8 (**P3-14**).
    RerasterizeVectorMask {
        /// Target paint layer.
        layer: crate::id::LayerId,
        /// Soft edge radius.
        soft: f32,
    },
    /// Remove user layer mask.
    ClearLayerMask {
        /// Target paint layer.
        layer: crate::id::LayerId,
    },
    /// Load full-canvas A8 user mask (base64, length = width×height).
    LoadLayerMask {
        /// Target paint layer.
        layer: crate::id::LayerId,
        /// Standard base64 of A8 bytes.
        a8_b64: String,
    },
    /// Create/replace user mask filled with 255 (Reveal All).
    RevealAllLayerMask {
        /// Target paint layer.
        layer: crate::id::LayerId,
    },
    /// Create/replace user mask filled with 0 (Hide All).
    HideAllLayerMask {
        /// Target paint layer.
        layer: crate::id::LayerId,
    },
    /// Bake user mask into layer alpha and remove the mask.
    ApplyLayerMask {
        /// Target paint layer.
        layer: crate::id::LayerId,
    },
    /// Soft circular dab on the user mask (creates reveal-all if missing).
    PaintLayerMaskDab {
        /// Target paint layer.
        layer: crate::id::LayerId,
        /// Centre x (document pixels).
        x: f32,
        /// Centre y.
        y: f32,
        /// Radius in document pixels.
        radius: f32,
        /// Target A8 value (0 hide, 255 reveal).
        value: u8,
        /// Hardness 0..=1.
        hardness: f32,
        /// Flow 0..=1.
        flow: f32,
    },
    /// Set user-mask density (0..=255) and/or feather px.
    SetLayerMaskParams {
        /// Target paint layer.
        layer: crate::id::LayerId,
        /// Density 0..=255; omit to leave unchanged.
        density: Option<u8>,
        /// Feather in document pixels; omit to leave unchanged.
        feather: Option<f32>,
    },
    /// Restore paint-host layer style from `psyS` JSON snapshot.
    ImportLayerStyle {
        /// Target paint layer.
        layer: crate::id::LayerId,
        /// Serde JSON of `LayerStyle`.
        json: String,
    },
}

/// Brush parameters carried on [`Command::BeginStroke`] (`03` §6.3, `06` §2).
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "generated/")]
pub struct BrushSpec {
    /// Diameter in document pixels.
    pub diameter_px: f32,
    /// Hardness 0..=1 (`06` §2.5).
    pub hardness: f32,
    /// Spacing as a fraction of diameter (e.g. 0.25).
    pub spacing: f32,
    /// Flow 0..=1 applied per dab.
    pub flow: f32,
    /// Straight sRGB colour + alpha (0..=255).
    pub color: [u8; 4],
    /// When true, dabs reduce alpha (eraser) instead of painting.
    #[serde(default)]
    pub erase: bool,
}

impl Default for BrushSpec {
    fn default() -> Self {
        Self {
            diameter_px: 24.0,
            hardness: 0.6,
            spacing: 0.25,
            flow: 0.85,
            color: [0, 0, 0, 255],
            erase: false,
        }
    }
}

/// One reparent/reorder step (`03` §6.3 `ReorderLayers`).
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "generated/")]
pub struct LayerMove {
    /// Layer to move.
    pub layer: crate::id::LayerId,
    /// New `(parent, frac)` written as one value.
    pub position: crate::order::LayerPosition,
}

/// One transactional unit of work (`03` §6.3).
///
/// `CoreClient` maintains one open batch per document and flushes on the earliest of:
/// the next `requestAnimationFrame`, an explicit `flush()`, 256 commands, or a 4 ms
/// timer. See `packages/core-bindings/src/CoreClient.ts`.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "generated/")]
pub struct CommandBatch {
    /// Client-assigned id, echoed in the ack.
    pub batch_id: String,
    /// Target document.
    pub document_id: String,
    /// Optimistic concurrency. `None` = don't care.
    // `Option<u64>` must stay nullable; `number` alone would erase the "don't care"
    // case that 03 §6.3 defines as `null`.
    #[ts(type = "number | null")]
    pub base_revision: Option<u64>,
    /// Atomic (default) or streaming.
    pub transaction: TransactionMode,
    /// What to record in history.
    pub history: HistoryIntent,
    /// Applied in order. Non-empty.
    pub commands: Vec<Command>,
    /// Soft deadline; the scheduler may shed non-essential work to meet it.
    pub deadline_ms: Option<f64>,
    /// Monotonic per-document sequence, assigned by `CoreClient`. **A gap in `seq` is a
    /// fatal protocol error, not a recoverable one** (`03` §6.3).
    #[ts(type = "number")]
    pub seq: u64,
}

/// The result of applying a batch (`03` §6.3).
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "generated/")]
pub struct BatchAck {
    /// Correlates with `CommandBatch::batch_id`.
    pub batch_id: String,
    /// False if the batch rolled back. The core never returns a partially-applied batch.
    pub ok: bool,
    /// Revision **after** the batch; unchanged on failure.
    #[ts(type = "number")]
    pub revision: u64,
    /// The history entry created, if any.
    pub entry_id: Option<String>,
    /// Set when `ok` is false.
    pub error: Option<PsyError>,
    /// Wall-clock ms inside the core. Feeds the perf HUD (`08` B.4.1).
    pub elapsed_ms: f64,
}

/// Queries never mutate and carry the revision they answered from (`03` §6.1).
///
/// Phase 0 carries the one query `09` §5 day 3 names.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, TS)]
#[serde(tag = "kind")]
#[non_exhaustive]
#[ts(export_to = "generated/")]
pub enum Query {
    /// The core's own version strings. This is the query the Phase 0 vertical slice
    /// rides on (`09` §4 Phase 0 exit criterion 3).
    Version,
    /// Flatten the active document's visible layers into a straight RGBA8 ROI
    /// (CPU present path for the shell / P2-24 wiring).
    FlattenRgba {
        /// Document space region.
        roi: DocRect,
    },
    /// Export the paint workspace as a `.psy` STORE zip (P2-33), base64-encoded.
    ExportPsy,
    /// Live paint workspace summary (layer order + canvas) for shell mirror sync.
    WorkspaceInfo,
    /// Downscaled straight RGBA8 thumbnail of one paint layer (**P2-02**).
    LayerThumb {
        /// Layer to sample.
        layer: crate::id::LayerId,
        /// Max edge length in pixels (e.g. 48).
        max_edge: u32,
    },
    /// Bounds of the paint-host selection mask (if any).
    SelectionBounds,
    /// Marching-ants contour segments for the selection mask (**P2-16**).
    SelectionContour,
    /// Tight AABB of non-zero alpha on a paint layer (**P2-27** Free Transform).
    LayerContentBounds {
        /// Layer to measure.
        layer: crate::id::LayerId,
    },
    /// Full-resolution straight RGBA8 of one paint layer (**P2-32 / multi-layer PSD export**).
    ///
    /// When `tight` is true, pixels cover only the non-zero alpha AABB (or empty).
    /// When false, pixels cover the full document canvas. Layer styles are baked;
    /// opacity is **not** (callers write opacity on the layer record).
    LayerRgba {
        /// Layer to export.
        layer: crate::id::LayerId,
        /// Crop to content bounds when true.
        tight: bool,
    },
    /// User layer mask A8 for PSD channel −2 export.
    LayerMask {
        /// Layer to sample.
        layer: crate::id::LayerId,
        /// Crop to non-255 content when true.
        tight: bool,
    },
    /// Paint-host layer style as JSON (for PSD `psyS` snapshot / re-open).
    LayerStyleJson {
        /// Layer to sample.
        layer: crate::id::LayerId,
    },
    /// Flattened polyline of retained vector-mask path (**P3-14 / P3-28** PSD `vmsk`).
    /// Empty `coords` when the layer has no retained vector path.
    LayerVectorPath {
        /// Layer to sample.
        layer: crate::id::LayerId,
    },
    /// Document-level alpha/spot channel plane A8 (**P3-24** overlay / export).
    ExtraChannel {
        /// Channel id (UI row id).
        id: String,
    },
    /// List all document-level extra channel ids (**P3-24** PSD export).
    ExtraChannelList,
    /// Paint-host undo/redo stack depths (wasm snapshot stack).
    PaintUndoInfo,
}

/// The answer to a [`Query`].
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, TS)]
#[serde(tag = "kind")]
#[non_exhaustive]
#[ts(export_to = "generated/")]
pub enum QueryResult {
    /// Answer to [`Query::Version`].
    Version {
        /// `psyclone-core`'s crate version, e.g. `0.1.0`.
        #[serde(rename = "coreVersion")]
        #[ts(rename = "coreVersion")]
        core_version: String,
        /// The compilation target the core was built for, e.g.
        /// `wasm32-unknown-unknown`. Phase 0 exit criterion 3's demo string is
        /// `core 0.1.0 (wasm32-unknown-unknown)`.
        target: String,
        /// The wire contract this build speaks (`03` §6.7).
        protocol: crate::version::ProtocolVersion,
    },
    /// Answer to [`Query::FlattenRgba`]. Pixels are base64-encoded straight RGBA8
    /// (Rule 2: React never holds this; only the imperative viewport path does).
    FlattenRgba {
        /// ROI width in document pixels.
        width: i32,
        /// ROI height in document pixels.
        height: i32,
        /// Document revision answered from.
        #[ts(type = "number")]
        revision: u64,
        /// Standard base64 of `width * height * 4` bytes.
        rgba_b64: String,
    },
    /// Answer to [`Query::ExportPsy`] (P2-33).
    ExportPsy {
        /// Base64 of the `.psy` ZIP bytes.
        psy_b64: String,
        /// Byte length of the decoded archive.
        #[ts(type = "number")]
        byte_len: u64,
    },
    /// Answer to [`Query::WorkspaceInfo`].
    WorkspaceInfo {
        /// Canvas width in document pixels.
        width: i32,
        /// Canvas height in document pixels.
        height: i32,
        /// Document revision of the paint host.
        #[ts(type = "number")]
        revision: u64,
        /// Layer ULIDs bottom-first (paint order).
        layer_ids: Vec<String>,
        /// Display invert LUT active (P2-09).
        invert: bool,
        /// Last paint dirty rect (stroke/load/filter), for ROI present.
        /// Already expanded by layer-style write radius when set from paint (**P3-02**).
        #[serde(default, skip_serializing_if = "Option::is_none")]
        dirty: Option<DocRect>,
        /// Max style write-expand across layers (document px) — present pad fallback.
        #[serde(default)]
        style_expand_pad: i32,
    },
    /// Answer to [`Query::LayerThumb`].
    LayerThumb {
        /// Thumbnail width.
        width: u32,
        /// Thumbnail height.
        height: u32,
        /// Base64 of `width * height * 4` straight RGBA8.
        rgba_b64: String,
    },
    /// Answer to [`Query::LayerRgba`].
    LayerRgba {
        /// Layer origin x in document pixels.
        left: i32,
        /// Layer origin y in document pixels.
        top: i32,
        /// Pixel buffer width.
        width: i32,
        /// Pixel buffer height.
        height: i32,
        /// Document revision answered from.
        #[ts(type = "number")]
        revision: u64,
        /// Layer opacity 0–255 (not baked into pixels).
        opacity: u8,
        /// PSD 4-char blend key (e.g. `"norm"`, `"mul "`).
        blend_mode: String,
        /// Whether the layer is visible.
        visible: bool,
        /// Whether the layer clips to the base below.
        clipping: bool,
        /// Standard base64 of `width * height * 4` straight RGBA8 (empty when width/height 0).
        rgba_b64: String,
    },
    /// Answer to [`Query::LayerMask`]. `has` is false when no user mask is attached.
    LayerMask {
        /// Whether a user mask exists.
        has: bool,
        /// Mask origin x.
        left: i32,
        /// Mask origin y.
        top: i32,
        /// Mask buffer width.
        width: i32,
        /// Mask buffer height.
        height: i32,
        /// Standard base64 of `width * height` A8 (empty when `has` is false).
        a8_b64: String,
        /// Density 0..=255 (255 = full strength).
        density: u8,
        /// Feather radius in document pixels.
        feather: f32,
    },
    /// Answer to [`Query::LayerStyleJson`] — paint-host style for export.
    LayerStyleJson {
        /// Whether a non-default style is attached.
        has: bool,
        /// Serde JSON of `LayerStyle` (empty string when `has` is false).
        json: String,
    },
    /// Answer to [`Query::LayerVectorPath`].
    LayerVectorPath {
        /// Whether a retained vector-mask path exists.
        has: bool,
        /// Flat `[x0,y0,…]` document-space polyline (≥3 points when `has`).
        coords: Vec<f32>,
    },
    /// Answer to [`Query::LayerContentBounds`].
    LayerContentBounds {
        /// Whether the layer has any opaque content.
        has: bool,
        /// Tight bounds when `has` is true.
        bounds: Option<DocRect>,
    },
    /// Answer to [`Query::SelectionBounds`].
    SelectionBounds {
        /// Whether a non-empty selection exists.
        has: bool,
        /// Bounds when `has` is true.
        bounds: Option<DocRect>,
    },
    /// Answer to [`Query::SelectionContour`].
    SelectionContour {
        /// Flat `[x0,y0,x1,y1,…]` in document pixels (capped).
        segments: Vec<f32>,
        /// True when no coverage ≥ 50% (`02` §7 warning).
        empty_warning: bool,
    },
    /// Answer to [`Query::ExtraChannel`].
    ExtraChannel {
        /// Whether the plane exists.
        has: bool,
        /// Display name.
        name: String,
        /// `"alpha"` | `"spot"` (not the serde tag — named `channel_kind`).
        channel_kind: String,
        /// Spot solidity 0..=100.
        solidity: u8,
        /// Spot colour R.
        color_r: u8,
        /// Spot colour G.
        color_g: u8,
        /// Spot colour B.
        color_b: u8,
        /// Canvas width.
        width: i32,
        /// Canvas height.
        height: i32,
        /// Standard base64 of `width*height` A8 (empty when `has` is false).
        a8_b64: String,
    },
    /// Answer to [`Query::ExtraChannelList`].
    ExtraChannelList {
        /// Parallel ids.
        ids: Vec<String>,
        /// Display names.
        names: Vec<String>,
        /// `"alpha"` | `"spot"` per entry.
        channel_kinds: Vec<String>,
        /// Spot solidity 0..=100 per entry.
        solidities: Vec<u8>,
        /// Spot colour R per entry.
        color_rs: Vec<u8>,
        /// Spot colour G per entry.
        color_gs: Vec<u8>,
        /// Spot colour B per entry.
        color_bs: Vec<u8>,
    },
    /// Answer to [`Query::PaintUndoInfo`].
    PaintUndoInfo {
        /// Entries on the undo stack.
        undo_depth: u32,
        /// Entries on the redo stack.
        redo_depth: u32,
        /// Max undo entries from prefs (`SetPaintUndoMax`).
        max_depth: u32,
        /// Approximate total undo payload bytes.
        #[ts(type = "number")]
        undo_bytes: u64,
    },
}

/// What actually changed, reported by the core — the UI never infers it (`03` §6.4).
///
/// Phase 0 has no tiles and no compositor, so every collection here is empty in
/// practice. The **shape** exists now because `03` §6.4's three rules (coalesced
/// tile-aligned dirt, `structure_changed` reported separately, one notification per
/// rAF) are properties of the transport, and retrofitting them later means rewriting
/// every consumer.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "generated/")]
pub struct ChangeNotification {
    /// Which document.
    pub document_id: String,
    /// Revision after the change.
    #[ts(type = "number")]
    pub revision: u64,
    /// The batch that caused it, or `None` for internal causes (mip build, cache wash).
    pub cause: Option<String>,
    /// True when the tree shape changed. Forces a mirror rebuild (`03` §7.2).
    pub structure_changed: bool,
    /// Layers whose *properties* changed.
    pub changed_layers: Vec<String>,
    /// Layers whose rendered output is no longer valid, **including transitively**.
    pub invalidated_layers: Vec<String>,
    /// Composite dirt in document space — what the viewport must repaint. Already
    /// coalesced and tile-aligned by the core.
    pub composite_dirty: Vec<DocRect>,
    /// Whether the selection changed.
    pub selection_changed: bool,
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;

    #[test]
    fn batch_round_trips_through_json() {
        let b = CommandBatch {
            batch_id: "b-1".into(),
            document_id: "d-1".into(),
            base_revision: Some(7),
            transaction: TransactionMode::Atomic,
            history: HistoryIntent::Entry {
                label: "Ping".into(),
            },
            commands: vec![Command::Ping { nonce: 42 }],
            deadline_ms: Some(8.0),
            seq: 1,
        };
        let s = serde_json::to_string(&b).expect("serialize");
        // Spine §6: commands are verb-noun; the tag on the wire is `op`, matching
        // 03 §6.3's TypeScript union exactly.
        assert!(s.contains(r#""op":"Ping""#), "unexpected wire shape: {s}");
        let back: CommandBatch = serde_json::from_str(&s).expect("deserialize");
        assert_eq!(b, back);
    }

    #[test]
    fn history_intent_is_a_discriminated_union_on_kind() {
        let s = serde_json::to_string(&HistoryIntent::Coalesce {
            label: "Brush".into(),
            key: "stroke-1".into(),
        })
        .expect("serialize");
        assert!(s.contains(r#""kind":"coalesce""#), "got {s}");
    }
}
