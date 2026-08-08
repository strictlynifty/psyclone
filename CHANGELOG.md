
## Unreleased

### Actions panel new/import/export + more record hooks (2026-08-08)

- Actions: New Action, select current, Export JSON, Import JSON, Clear steps, Delete.
- Record hooks: layer rename → `setLayerName`; Image Size → `resizeDocument`.
- Export format matches Automate ▸ Run Script steps.

### Command palette + Actions opacity/blend recording (2026-08-08)

- **`02` command palette**: searchable `allCommands()` UI; `Ctrl/⌘+P` + Edit menu.
- **P6-02**: `coreSetLayerBlend` records opacity/blend steps while Actions recording.
- Disabled commands shown dimmed; Enter runs enabled selection only.

### Actions play = script bridge; real filter/resize script ops (2026-08-08)

- **P6-02/05**: Actions panel play uses `createUiScriptHandler` (same as Run Script JSON).
- Script bridge: `applyFilter`/`galleryFilter` → `coreApplyPaintFilter`; `resizeDocument` → `coreResize` + session size; opacity/blend dual-write core.
- Automate ▸ **Play Current Action**; `getCurrentActionNames` / `setCurrentAction`.

### Native menu fill layers, selections, preferences, human-required help (2026-08-08)

- Electron: **New Fill Layer** (solid/gradient/pattern), Save/Load Selection, All/Deselect Layers.
- Export **PSD**, Window **Preferences**, Help **Human-required gates** (opens docs link).
- Extra sample script `opacity-export.json`.

### PNG-in-ICO host + Select/Layer/Edit native menu depth (2026-08-08)

- **P6-11**: host `decodeIcoRgba8Async` — BITMAP sync + PNG-in-ICO via `createImageBitmap`.
- Electron **Select** (feather/expand/contract/grow/similar/colour range/QM…), **Layer** (group/mask/artboard/flatten), **Edit** Assign/Convert Profile.
- Sample script `packages/scripting/scripts/examples/visibility-comp.json`.

### UI script bridge + Image Mode menu + proof status (2026-08-08)

- **P6-05**: `@psyclone/scripting` workspace package; `uiScriptBridge` maps allow-listed steps to session/core.
- **File ▸ Automate ▸ Run Script (JSON)…** executes `{ steps: [...] }` via ScriptHost.
- Electron **Image ▸ Mode** (RGB/Gray/8/16/32/Indexed/Bitmap).
- Status bar **proof** chrome (on/gamut/paper) subscribed to proofSession.

### Soft proof / filter native menu + recordability sync (2026-08-08)

- Electron **View**: Proof Colors, Gamut Warning, Paper White, Display Profile, 100%.
- Electron **Filter**: Gallery, Blur Gallery, Liquify.
- Electron **File**: Open Recent / Clear Recent.
- **P6-01**: seed_command_registry + report.mjs aligned (export/artboard recordable; proof/batch chrome non-recordable with reasons); regenerated `docs/command-recordability.md` (33 cmds).

### Script API depth + Window panels + dialog a11y (2026-08-08)

- **P6-05/06**: expanded recordable command set; `ScriptDocumentHandle`; smoke tests network deny + open facade.
- **Window menu**: Actions, Layer Comps, Artboards, Properties, Color, Channels; `window.artboards` command.
- **P6-22**: AdjustDialogs aria-labels via i18n; Batch/IP dialog keys.

### Electron Automate/Export menu + a11y residual (2026-08-08)

- Native File ▸ **Export** submenu (PNG/JPEG/WebP/TIFF/BMP/TGA/ICO/HDR/SVG + layers).
- Native File ▸ **Automate** (Batch, Image Processor, Variables); batch/IP always enabled.
- Batch Run uses multi-file picker when available; still plan-only write on web.
- OptionsBar / Touch / Dock residual aria-labels via `t()`.

### Human-required checklist + registry honesty (2026-08-08)

- **`docs/human-required.md`**: concise human gates (style goldens, 3-OS glyphs, packaged kill, B.1 laptop, ADR-025, PS open, iPad).
- README / docs index / PHASE3-EXIT / AGENT-MEMORY link the checklist.
- **P6-09**: expanded built-in format/tool/panel/filter registry mirrors; About shows inventory; external still closed.

### Layer comps V/P/A fix + Variables wire + CLI 500 (2026-08-08)

- **P6-14**: Fix seed `capturedInfo=0` never forced V-on; V/P/A toggle buttons; i18n labels.
- **P6-08**: Variables dialog host + `File ▸ Automate ▸ Variables…`; binding apply to name/vis/type text.
- **P6-07**: CLI `REQUIRE_CLI_500` (cycle-expand 200→500), PNG export stubs, text-layer probe; gen pad target 500.
- **P6-03/04**: Batch + Image Processor dialogs wired under Automate (plan-mode on web; CLI for FS).

### SVG path import/export + a11y i18n residual (2026-08-08)

- **P6-12**: Expanded core SVG path parser (M/L/H/V/C/Q/S/T/Z, relative, multi-subpath) + document extract/wrap.
- Host open SVG → shape layers (`pathD` on `MirrorShapeMeta`) + stroke bake; **Export as SVG**.
- Format matrix: SVG R/W; JPEG/WebP/GIF notes honest about host ImageBitmap vs core ADR-025.
- **P6-20/22**: OptionsBar/Toolbar/status zoom a11y labels via `t()`.

### HDR write + BMP/TGA/ICO/HDR host export (2026-08-08)

- **P6-11**: `encode_hdr_rgba8` Radiance RGBE write (flat); matrix HDR write=yes.
- Host `File ▸ Export` BMP/TGA/ICO/HDR via `extraFormats.ts` (hand-rolled, no ADR-025).
- Format matrix regenerated.

### Artboard open seed + arena reparent (2026-08-08)

- **P6-15**: PSD open dual-writes boards+membership into core via `psy_artboard_op` `seed`/`clear`.
- **P6-15**: `reparent_members_into_groups` mints top-level artboard groups and reparents ULID-parseable members.
- **P6-15**: wasm `rename` / `setBackground` / `setPreventNest` ops; AppShell dual-writes new/rename/bg/preventNest.
- **P6-20/22**: Artboards panel aria + background labels via `t()`.
- Core artboard tests: 14 (seed/reparent/preventNest covered).

### Core artboard dual-write + full menu i18n (2026-08-08)

- **P6-15**: `psy_artboard_op` wasm export; host dual-writes membership/new/delete to DocTree.
- **P6-20**: Electron menu remaining items (transform, filters, guides, help) via `t()`.
- B.1 honesty reaffirmed GAP (no false PASS).

### Core artboard membership + menu i18n + open nest seed (2026-08-08)

- **P6-15**: `Document.artboards.membership` + `set_layer_membership` / `auto_nest_layer` / `members_of` in core.
- Open seeds membership from PSD open/close nesting (name → mirror id remap).
- Electron native menu top-level + common items use `@psyclone/ui` `t()` (**P6-20**).

### Artboard nested export + i18n/a11y residual (2026-08-08)

- **P6-15**: PSD export **nests member layers** inside artboard open/close groups (`nestLayersIntoArtboardGroups`).
- **P6-20**: more command/tool catalog keys; Toolbar uses `t()` for Move/Brush/Eraser/Hand/Zoom.
- **P6-22**: chrome aria-labels from i18n (`a11yLabelsFromI18n`) on shell banner/canvas/status.

### ICO read + artboard membership (2026-08-08)

- **P6-11**: ICO decode (32-bpp BITMAP + PNG-in-ICO in core); host open; matrix read=yes.
- **P6-15**: auto-nest **membership** map (layer→artboard) on Move; panel shows layer counts.
- Panel titles via `t()` (i18n residual).

### TGA read (P6-11) (2026-08-08)

- Core `decode_tga_rgba8` (uncompressed + RLE 16/24/32) + host open path.
- Format matrix TGA **read=yes**.

### Artboard artb/artd PSD progressive R/W (P6-15) (2026-08-08)

- Encode/decode per-layer **`artb`** and document **`artd`** (self-round-trip).
- Export prepends top-level group markers with artb (+ artd on first); open seeds Artboards panel.
- Adobe field-for-field still progressive; nest prohibition host-enforced.

### i18n scaffolding + language switcher (P6-20) (2026-08-08)

- Typed catalogs (`en` full chrome keys; `es`/`fr`/`de`/`ja` stubs with English fallback).
- Preferences ▸ Language; `t` / `formatNumber` / `formatUnit`; Artboards panel uses `t()`.

### Artboards host + core model (P6-15) (2026-08-08)

- **Core** `document/artboard.rs`: top-level-only boards, auto-nest (smallest board), backgrounds, presets, canvas union.
- **Host**: Artboards panel (Essentials dock), viewport frame overlay, Layer ▸ New ▸ Artboard / Preset.
- Honesty: PSD `artb`/`artd` remain opaque preserve (R2 Tier B); session geometry is editable now.

### Layer Comps open seed + cmls visibility + hatone (2026-08-08)

- **P6-14**: PSD open decodes IR 1065 **and** per-layer `cmls` → seeds Layer Comps with Apply-ready visibility maps.
- **P6-13**: Bitmap method **Halftone screen** (round dots, cell size + angle).
- **P6-14**: encode/decode 1065+cmls self-round-trip.

### Indexed Color palette editor + Bitmap options (2026-08-08)

- **P6-13**: Image ▸ Mode ▸ Indexed Color opens a palette editor (adaptive/gray/custom table, 2–256 colours, nearest or Floyd–Steinberg).
- **Bitmap** dialog: threshold + Bayer 4×4 ordered dither; host quantise mirrors core `indexed.rs`.

### Layer Comps 1065+cmls export pairing (2026-08-08)

- **P6-14**: Export as PSD writes image resource **1065** and per-layer **`cmls` inside `shmd` together or neither** (Photoshop pairing rule).
- `packages/psd-ts` encoder (`layerComps.ts`) + `WriteDocument.extraImageResources`; host `getCompsForExport()` → pairing on export.
- Regenerated boundary manifest includes `psy_play_action` (08 §B.4.5).

### Layer Comps panel + Indexed/Bitmap modes (2026-08-08)

- **Window ▸ Layer Comps**: capture/apply/update/delete visibility; Essentials dock tab.
- Core `update_layer_comp` / `delete_layer_comp`; Floyd–Steinberg quantize + bitmap expand (**P6-13**).
- **Image ▸ Mode ▸ Indexed Color / Bitmap** destructive quantize/threshold on active layer.

### Live blend→GPU IR, File Open HDR, registry seams (2026-08-08)

- **Layers blend mode** drives present A6 composite IR mode index (`05` §2.1).
- **File ▸ Open** sniffs/opens Radiance HDR (host RGBE decode → tiles) and BMP.
- **P6-09** plugin registries (Rust + TS): builtins include HDR/BMP; external closed.

### Radiance HDR decode + multi-mode WebGL2 composite (2026-08-08)

- **Radiance HDR** RGBE read (RLE + raw) → RGBA8 with Reinhard present; format matrix HDR read=yes.
- **WebGL2 compositePass** encodes full `05` §2.1 blend switch (uniform mode); precompile set parity test.

### HDR Toning + GPU normal composite IR + B.1 honesty (2026-08-08)

- **Image ▸ Adjustments ▸ HDR Toning** paint filter (Reinhard / exposure / highlight methods).
- **WebGL2 composite op**: real normal-mode source-over into A6 RT; present graph emits clear+blit+composite.
- **B.1**: `bench/report-phase5.md` records hard-budget GAP honesty (product_profiles informational).

### WebGPU sample-blit + F32 linear flatten + 32-bit preview (2026-08-08)

- **WebGPU** cross-format sample blit (rgba8 → A6 float RT) via WGSL fullscreen triangle.
- **Paint flatten** uses linear-light blend when working_depth is F32 (Spine A2); unit test vs gamma multiply.
- **View ▸ 32-bit Preview Options**: exposure ±1 stop / reset on present post-process.

### GPU clear/blit IR + F32 paint host (2026-08-08)

- **WebGL2/WebGPU submit** execute real clear into A6 composite RTs; WebGL2 sample-blits rgba8 document → float RT.
- **Present session** uploads FlattenRgba as document source and builds clear+blit graph.
- **F32 paint host**: convert/stamp/load U8↔U16↔F32; Image Mode 32 converts paint; wasm ConvertPaintBitDepth 32.

### Actions panel + liquifyCommit mesh play + wasm play (2026-08-08)

- **Window ▸ Actions** panel with record/play host (`actionsSession`); demo hide/show action.
- **Auto-record** visibility/filter/liquify/**paintStroke dabs** into Actions while recording.
- **`PaintWorkspace.apply_liquify_mesh`** + `play_action_with_paint` liquifyCommit mesh wire.
- **`psy_play_action`** wasm export + CoreClient `playAction` + UI `corePlayAction`.
- Essentials dock includes Actions tab.

### A6 composite RT + .psy depth + paintStroke dab play (2026-08-08)

- **Present session** allocates a live A6 composite RT (`rgba16float`/`rgba32float`) and recreates on Image Mode bit-depth change.
- **WebGL2 createTexture** maps A6 formats to `RGBA16F`/`RGBA32F` (no longer hard-coded RGBA8).
- **`.psy` paint export/import** persists `working_depth` / store `depth` (U16 round-trip).
- **`play_action_with_paint`**: `paintStroke` stamps `params.dabs` with optional brush fields.

### A6 present bit-depth + multi-OS ICC + paint action play (2026-08-08)

- **Present session** tracks document bit depth; labels + clear-graph format follow A6 (`setPresentDocBitDepth`); Image Mode bits/channel syncs present.
- **macOS** ColorSync via CoreGraphics ICC data; **Linux** X11 `_ICC_PROFILE` via libX11 dlopen (Wayland-only still honest unavailable).
- **`play_action_with_paint`**: applyFilter/galleryFilter execute on PaintWorkspace when provided (DocTree-only play unchanged).

### P5-09 paint-host U16 TileStore conversion (2026-08-08)

- **PaintWorkspace.working_depth** + `convert_working_depth` (U8↔U16 sparse tile convert).
- Stamp / load / flatten depth-aware (present always RGBA8).
- Protocol `ConvertPaintBitDepth` + wasm + `coreConvertPaintBitDepth`; Image Mode 8/16 drives convert.
- F32 interactive paint still refused (Phase 6 residual).

### P6-17 exact Blur Gallery kernels + P5-01 product benches (2026-08-08)

- **ApplyPaintFilter** accepts `fieldBlur` / `irisBlur` / `tiltShift` / `spinBlur` / `pathBlur` → core `blur_gallery` (path = motion stand-in).
- Blur Gallery UI maps to those names (no longer box/radial approximations).
- **`product_profiles` criterion bench**: brush-stroke-replay / cache-thrash / memory-profiles harnesses (informational; B.1 hard budgets still GAP).

### P5-09 Image Mode bits/channel product path (2026-08-08)

- **Image ▸ Mode ▸ 8 / 16 / 32 Bits/Channel** sets document `bitDepth` + A6 RT format status.
- Honest: paint host remains U8 until U16 TileStore conversion; 8↔16 pure helpers + tests.
- Status bar shows working bit depth.

### P5-11 real Windows ICC + P6-19 soft proof UI (2026-08-08)

- **Windows `GetICMProfileW`** → read ICC file bytes (acsp magic check); fill-my-buffer napi (`display_profile_icc_byte_len` / `fill_display_profile_icc`).
- Desktop host injects `__psyDisplayProfile` into renderers; web path stays honest (unavailable).
- **View ▸ Proof Colors / Gamut Warning / Simulate Paper White / Display Profile Status…**
- Present path post-process: paper white dim + magenta clip/saturation gamut proxy.

### P6-17 Blur Gallery UI wire (2026-08-08)

- **Filter ▸ Blur Gallery…** — field/iris/tiltShift/path/spin mapped to box/radial/gaussian/motion paint filters.
- Honest map shown in dialog; full iris/tilt mesh kernels remain in core `blur_gallery.rs`.

### P6-16 Liquify UI wire (2026-08-08)

- **Filter ▸ Liquify…** opens `LiquifyWorkspace` (tools, size/density/pressure, dab pad).
- Host **WarpMesh** mirrors Rust dab modes; commit via `coreApplyLiquifyMesh` (LayerRgba → warp → LoadLayerPixels).
- No Face tool; mesh session module keeps pixels out of React (Rule 2).

### P6-02 Actions play depth (2026-08-08)

- **resizeDocument** mutates canvas size; **newLayerComp / applyLayerComp** capture and restore visibility on `Document.layer_comps`.
- **convertProfile** sets colour-space tag (sRGB / Display P3 / Adobe RGB).
- Fingerprint includes canvas + last-applied comp; honesty: paint/filter/liquify/gallery still DocTree no-ops (pixels on PaintWorkspace).
- Fix `last_dirty_tracks_load` for P3-02 ±1px style expand.

### P5-08 Proxy View UI + present path (2026-08-08)

- **Pure TS** `evaluateProxyView` / `suggestProxyMode` mirror `composite/proxy.rs` (threshold 0.8, OQ-08-06).
- **Non-dismissable badge** in viewport (`ProxyViewBadge`) + one-click “Render this viewport at full resolution”.
- **proxySession** drives present: when engaged and not overridden, `blitDocCacheToViewport` half-linear upsample path.
- **Preferences ▸ Memory** shows Proxy View pressure; budget slider updates session.
- Host estimate when TileCache HUD not wired; live HUD pinned/budget preferred.

### P4-13 MissingFonts wire + exit #1/#6 handoff (2026-08-08)

- **MissingFonts dialog** mounted in AppShell; Type ▸ Check Missing Fonts…; type commit probes ink and opens dialog when tofu.
- Display substitute via `__psyFontReplacements`; **original family preserved** in typeMeta for PSD.
- `tools/font-tofu-host/report-host.mjs` for multi-OS #6 partial archive; `tools/style-fidelity/HANDOFF.md` for PS goldens.

### P3-18 type chrome depth + P3-14 Paths panel (2026-08-08)

- **Character:** Small Caps, Underline, Strikethrough, baseline shift, H/V scale % — wired into bake + typeMeta re-edit.
- **Paragraph:** left/right indent (with first-line) on wrap/align.
- **Properties** type row shows baseline/scale/indent/decor.
- **Paths panel:** grouped Convert / Paint / Library / Boolean actions; visibility eye toggle.

### P3-11 path boolean difference (2026-08-08)

- **Subtract** is no longer an AABB “return A” stub: axis-aligned rects use exact multi-strip difference; general polygons use Greiner–Hormann.
- **Exclude** ≈ (A\B) ∪ (B\A). Adversarial tests: corner bite, full cover empty, no-overlap keep A, 10k pair NaN gate still green.

### P3-07 style params + P3-25 drop ghosts + Character fonts (2026-08-08)

- **Layer Style:** Spread / Choke / Noise / local Angle / Use Global Light wired through protocol → paint host → dialog.
- **Dock drop ghosts** for zone / stack-split / column-split / rail hits (`02` §3.3 indicators).
- **Character panel** host font family select (Local Font Access list when available).
- **Workspace capture** options for rail + lock state (honest note: shortcuts/menus not modeled).

### P3-17/18/25 residual polish (2026-08-08)

- **Hyphenate** paragraph option breaks overlong words (soft-hyphen / binary) on wrap.
- **Grapheme-aware** left/right arrows; emoji-safe caret motion.
- **Float SE resize** handle (`setFloatSize`).
- **Dock p4/p7**: stack-seam drop + collapsed icon-rail drop targets.

### P3-25 multi-column dock (2026-08-08)

- **Column index** on panels; `placePanelInNewColumn` + column-edge hit (24 px, `02` §3.3 p5).
- PanelHost renders multiple left/right `DockColumn`s; geometry collection is multi-host aware.

### P3-17/18 warp H/V + grapheme delete + style handoff (2026-08-08)

- **Warp H/V distortion** (−100…100) on bake path + Type panel + Options bar bend/H/V.
- **Grapheme-aware Backspace/Delete** (`Intl.Segmenter` + surrogate fallback) for emoji/CJK.
- **Style candidates manifest** (`tools/style-fidelity/manifest-candidates.mjs`) — FNV/sha for exit #1 handoff; never goldens.

### P3-17/18 type honesty polish (2026-08-08)

- **Anti-alias methods** (Sharp/Crisp/Strong/Smooth) applied on the main type commit path via `applyAntiAliasRgba`.
- **typeMeta chrome** persists leading/tracking/align/indent/space/AA/warp/vertical/fill for re-edit restore.
- **Paragraph** spaceBefore/spaceAfter/hyphenate wire into `typeToolSettings` + block spacing on bake.
- **Justify** uses real word-gap distribution (`justifiedWordPositions`), not tracking+20.
- **Live preview** uses the same `rasterizeTextRgba` bake as commit (tracking/warp/AA/align).
- **Paragraph overset**: `clipTypeBakeToBoxH` on commit + red box/+ mark in preview.
- **Character fill** color (`typeToolSettings.fillHex`) drives bake/preview; Properties panel shows type meta row.
- **Convert to Shape/Work Path** prefers full `rasterizeTextRgba` bake (AA/warp/tracking) so contours match visible type.

### P3-25 stack height drag resize (2026-08-08)

- **Seam splitters** (4 px, `02` §3.1): drag transfers flex weight between adjacent accordion stacks.
- Pure `transferStackWeight` / `resizeAdjacentStacks`; weights persist on `DockModel.stackWeights`.

### P3-25 accordion stacks + group-edge split (2026-08-08)

- **Stack model:** panels carry optional `stack` index; column renders accordion groups with seams.
- **Group-edge drop** (outer 28% of body) opens a new stack via `placePanelInNewStack`; center still appends.
- Tab-insert is stack-aware; pure `classifyStackBodyHit` coverage.
- Layers row click uses static select helpers (sync active state; fixes flaky layers test).
- Boundary manifest includes `psy_resolve_fallback` (codegen:types).

### P3-25 tab-insert reorder + dock body drop (2026-08-08)

- **Tab-insert** (`02` §3.3 priority 1): drag over tab strip reorders / moves panels; insert accent mark.
- **Dock body** drop appends as last tab; edge bands + float still work; Ctrl force tear-off.
- `placePanelAt` + `collectDockGeometry` + pure `tabInsertIndexFromMids` tests.

### P3-25 icon rail, dock drop hit-test, Lock Workspace (2026-08-08)

- **Icon rail** (44 px) when a dock column is collapsed; chevron collapse/expand.
- **Tab drag** (4 px threshold, fixed proxy) → left/right/bottom edge or float; Ctrl/⌘ force tear-off (`02` §3.3 edge slice).
- **Lock / Unlock Workspace**; Photography builtin workspace; Arrange collapse menus.
- Pure `hitTestDockDrop` unit tests.

### P3-25 left + bottom dock columns (2026-08-08)

- Shell layout: toolbar | **left dock** | center (canvas + **bottom dock**) | right dock.
- `DockColumn` shared chrome; float redock to left/right/bottom; Painting workspace puts Clone Source + Patterns on left (`02` §3.4).
- Window ▸ Arrange dock-edge commands; `psy.dock.lastPanel` focus memory.

### P3-16 cluster fallback + P3-18 warp expansion (2026-08-08)

- **Font fallback (`06` §4.12):** script itemize, prefer requested family, contiguous runs, `.notdef` chain walk, last-resort face, **original family preserved** for PSD; `shape_with_fallback`; wasm `psy_resolve_fallback`.
- **Warp Text:** expanded styles (arc upper/arch/shell/fisheye/inflate/squeeze/twist) with 2D pad; Options + Type panel lists.
- Client `fontFallback` itemize mirror + vitest; adversarial unit coverage.

### P3-31 Rasterize Layer Style + P3-02 dirty expand (2026-08-08)

- **Layer ▸ Rasterize ▸ Rasterize Layer Style**: bake paint-host effects into pixels and clear style (`coreRasterizeLayerStyle` / `rasterize_layer_style`).
- Photopea-style plan warnings; unit coverage for bake+clear colour overlay.

### P3-02 style dirty expand wired into paint path (2026-08-08)

- **last_dirty** expands by layer-style write radius + directional shadow bias (`05` §8.4) on stroke, load, heal/patch, mask dabs.
- `WorkspaceInfo.style_expand_pad` exposes max write-expand; present ROI drops hardcoded 48px pad.
- `expand_rect_effect` + DirtySet bias-aware expand; adversarial drop-shadow dirty growth test.

### Gradient Overlay angle/scale from style dialog (2026-08-08)

- **P3-05** Gradient Overlay maps Distance→angle°, Size→scale% (same dialog reuse as Pattern Overlay).

### Pattern Overlay scale/angle/offset sampling (2026-08-08)

- **P3-05** Pattern Overlay tiles honour scale %, angle°, offset, and pattern alpha.
- Preset params: Size → scale, Distance → angle; dialog labels switch on Pattern Overlay tab.
- Adversarial unit tests for 200% scale, phase offset, transparent pattern pixels.

### Pattern Overlay pattern_id · multi-script font fallback (2026-08-08)

- **SetPaintLayerStyle.pattern_id** wires Pattern Overlay to an explicit `DefinePaintPattern` id (not only last-defined).
- Style apply marks full-canvas dirty for exterior effects (P3-02 present coverage).
- **Font fallback policy** expanded: Latin/Greek/Cyrillic/Hebrew/Arabic/Hangul/Thai/CJK/emoji ranges in core; host `SCRIPT_FALLBACK_FAMILIES` + `typePreviewFontStack` on type commit + glyph ink probe.
- Adversarial test: two patterns → explicit id binds first, not last.

### Canvas-bounds Expand/Contract · Patch Use Pattern · kill heal labels (2026-08-08)

- **Apply at canvas bounds** (`06` §3.10): protocol `ModifySelection.at_canvas_bounds` (default true); OFF keeps full-canvas edges under Contract.
- **Patch Use Pattern**: fill selection from defined paint pattern; Options checkbox.
- **electron-kill-e2e**: mid-stroke journal includes heal/patch commit labels (P3-26 path).
- Select menu toggle for canvas-bounds; expand large-N disc tests.

### P3-21 Euclidean Expand/Contract · multi-tab Merge Channels (2026-08-08)

- **Expand/Contract/Border** use Felzenszwalb–Huttenlocher signed Euclidean EDT (`06` §3.10), O(n) independent of N — disc not diamond.
- **Merge Channels** prefers Red/Green/Blue *document tabs* (reverse of multi-tab split); falls back to same-doc layers.
- Tests: disc-vs-diamond expand, contract shrink, `pickMergeTabIds`.

### Heal Source Pattern · Patch Transparent · Channel split tabs (2026-08-08)

- **Healing Brush Source: Sampled | Pattern** — pattern tiled via `DefinePaintPattern` + `use_pattern`/`pattern_id` on `HealDab`.
- **Patch Transparent** — skip source α=0 (`transparent` wire field).
- **Split Channels** creates Red/Green/Blue *document tabs* (multi-doc) and restores the source tab.
- Tests: pattern heal session; transparent patch kernel + session.

### P3-18 Type Convert → work path contour (no FreeType) (2026-08-08)

- **Convert to Work Path / Shape:** host canvas glyph bake → soft A8 selection → core `SelectionToWorkPath` (Moore contours).
- Rect AABB only as fallback when canvas/core unavailable.
- Pure helpers: `rasterizeTypeAlpha`, `opaqueBounds`, `countOpaquePixels`; vitest coverage.

### P3-26 journal all paint mutations + visibility checkpoint (2026-08-08)

- **`recordPaintMutation`** from every successful `submitPaint` (heal/patch/filter/clone/fill).
- Auto-checkpoint cadence default **every 4** commits; tab-hide / pagehide flush when dirty.
- `installVisibilityCheckpoint` wired on core boot.

### P3-22 Diffusion + P3-21 Grow/Feather fidelity (2026-08-08)

- **Diffusion 1–7** on Spot Healing, Healing Brush, and Patch (`06` §4.4: σ ≈ diffusion/2 on boundary BC before Laplace / heal band).
- Protocol `diffusion: u8` (0 → default 5) on `SpotHealDab`, `HealDab`, `PatchSelection`.
- **Select ▸ Grow** is contiguous colour from seeds — no longer morph Expand.
- **Select ▸ Feather** is Gaussian-ish blur (keeps greys); **Smooth** is majority binary filter.
- Adversarial tests: grow ≠ expand, feather ≠ smooth, diffusion clamp, high-diffusion heal.

### Shift+letter tool flyout cycle (2026-08-08)

- **`resolveToolLetter`:** Shift+group key cycles flyout members (`02` toolbar); plain key recalls last-used.
- **J family:** Spot Healing → Healing Brush → Patch → Red Eye.
- Also cycles M/L/E/B/W/P/I/G groups; `patch` in painting tools set.

### P3-22 interactive Patch tool + Destination mode (2026-08-08)

- **Toolbar Patch tool:** select region → drag to source (or dest) with rubber-band overlay.
- **Options:** Source/Destination · Heal · Sample All Layers · Feather.
- **Protocol:** `PatchSelection.destination` (selection = source, write at origin+off).
- Pure `patchTool` unit tests; session destination-mode test.

### P3-22 Patch Selection heal + sample-all (2026-08-08)

- **Patch Normal ≈ heal over selection:** `patch_ex_rgba8` mean-colour boundary bias, soft selection A8 coverage, optional external composite source.
- **Protocol:** `PatchSelection.heal` + `sample_all_layers` (serde default false — additive wire).
- **Session/wasm/corePaint** wired; **Edit ▸ Patch Selection (Heal)…** + Heal Patch ←/↑ quick menus.
- Tests: session copy/heal/sample-all; kernel heal lift + mask honour.

### Clone Sample All · Red Eye CC · History snapshots menu (2026-08-08)

- **Clone Stamp Sample All Layers:** source from visible composite; write active layer.
- **Red Eye:** connected-component redness mask + pupil size scale; Darken amount.
- **History ▸ New Snapshot… / Restore Latest Snapshot** (P3-26 pins, same store as panel).

### Spot Heal Create Texture + Clone/Heal Aligned (2026-08-08)

- **Spot Healing Type:** Proximity Match | Create Texture (annulus 8×8 patches); protocol `create_texture`.
- **Aligned** on Clone Stamp and Healing Brush (default on; locked Δ across strokes).
- Pure `alignedStamp` unit tests; texture fill unit test.

### Type advance-based wrap and box metrics (2026-08-08)

- **wrapTextWithAdvances** / **estimateTypeBoxResolved**: pure index-based wrap from core/host advances.
- Type re-edit clear uses advance-estimated box; commit raster uses advances for paragraph wrap.
- Live type preview caches advances async and re-wraps paragraph boxes to match commit.
- typeMeta stores raster box when point-type has no explicit box.

### Add Noise multi-param dialog (2026-08-08)

- **Filter ▸ Noise ▸ Add Noise…:** amount + deterministic seed via `extra_json`.

### P3-15 psy_shape_text + host face → rustybuzz (2026-08-08)

- **wasm:** `psy_shape_text` shapes a string with optional OpenType base64 face.
- **Transport:** `shapeText` on Direct + document worker; `CoreClient.shapeText`.
- **UI:** `resolveAdvances` prefers core rustybuzz when host font bytes load, else canvas, else stub.
- Type commit status reports advance source (core/host/stub).

### Custom 3×3 filter dialog (2026-08-08)

- **Filter ▸ Other ▸ Custom…:** editable 3×3 kernel + scale/offset; Identity/Sharpen/Emboss presets.

### Type glyph offsets + multi-param filter dialogs (2026-08-08)

- **P3-15:** GlyphRun carries rustybuzz x/y offsets; layout applies them; stub raster for headless runs.
- **P3-20 dialogs:** Surface Blur, Motion Blur, Unsharp Mask, Offset, Gradient Map multi-control.
- Gradient Map kernel accepts black/white colours via `extra_json`.

### Black & White · Channel Mixer · Selective Color dialogs (2026-08-08)

- **Black & White…** reds/greens/blues weight sliders (percent → kernel).
- **Channel Mixer…** monochrome source R/G/B + constant.
- **Selective Color…** cyan/magenta/yellow/black sliders.
- Kernels accept `extra_json` weights/matrix/CMYK fields.

### Type preview host face · Replace Color / Photo Filter / Vibrance dialogs (2026-08-08)

- **Type preview:** `document.fonts.ready` + `fonts.load` after host face register; preview uses host CSS family.
- **Replace Color**, **Photo Filter**, and **Vibrance** multi-control dialogs.
- PhotoFilter kernel accepts `r/g/b` + `preserveLuminosity`; Vibrance accepts separate vibrance/saturation.

### P3-22 Healing Poisson depth (2026-08-08)

- **Healing Brush:** discrete Poisson membrane (Pérez-style) per dab; high ring-variance falls back to mean-bias clone.
- **Spot Healing:** harmonic annulus extension (Laplace fill) instead of flat mean; soft outer rim.
- Sample All Layers uses composite visual BC; write target stays the active layer.

### Hue/Sat · Color Balance · Shadows/Highlights · Smart Sharpen dialogs (2026-08-08)

- **Hue/Saturation:** HSL hue rotate + sat/lightness; multi-slider dialog.
- **Color Balance:** luminance-weighted midtones (cyan–red / magenta–green / yellow–blue).
- **Shadows/Highlights** and **Smart Sharpen** multi-param dialogs via `extra_json`.
- Core `ColorBalance` kernel; Hue/Sat kernel reads full HSL params.

### Levels / Curves / Brightness-Contrast / Exposure (2026-08-08)

- **Core kernels:** BrightnessContrast, Levels, Curves, Exposure via adjustment LUTs.
- **Image ▸ Adjustments:** real multi-control dialogs (CurveEditor for Curves).
- Apply through `ApplyPaintFilter` + `extra_json`; rust unit + vitest helpers.

### Filter param dialogs · Patterns panel · type host face (2026-08-08)

- **~20 filters/adjustments** open radius/amount dialogs (USM, motion, posterize, threshold, mosaic, …).
- **Patterns** dock panel: list tiles, Define, Fill last-used.
- **Type commit:** ensureHostFontRegistered + document.fonts.ready before canvas bake; status notes host vs css face.
- Prior: builtin workspaces, Color/Swatches, Filter Gallery, History labels.

### Builtin workspaces · Blur dialogs · Color · Filter Gallery (2026-08-08)

- **Window ▸ Workspace:** Essentials / Painting / Typography built-ins + Reset Essentials.
- **Filter ▸ Blur ▸ Gaussian/Box Blur…:** parameter dialogs (radius OK/Cancel).
- **Color/Swatches panel**, Filter Gallery, History undo labels, Prefs section jump, kill-e2e helpers.

### Color/Swatches · Filter Gallery · History labels · kill-e2e helpers (2026-08-08)

- **Color** dock panel: swatches (persist), recent, FG/BG swap, hex/picker; Window ▸ Color (F6).
- **Filter ▸ Filter Gallery…:** category browser; apply to active layer with param.
- **History:** client-side paint undo labels list + redo hint; filter/fill note labels.
- **Edit ▸ Preferences ▸** General / Interface / Performance section jump.
- **tools/electron-kill-e2e:** `--checklist` and `--assert-journal` (packaged GUI kill still OPEN).

### Export GIF · Document Title · float focus · Purge History (2026-08-08)

- **File ▸ Export as GIF…:** pure TS GIF89a (≤256 colours, transparency); vitest.
- **Image ▸ Document Title…** renames active document.
- **Panel focus:** Window ▸ panel re-docks floated panels then activates.
- **Edit ▸ Purge History:** re-import workspace to clear paint undo/redo stacks.

### Clone Source panel · Place · status bar · Show menu (2026-08-08)

- **Clone Source** panel + module: Alt-click source, offset X/Y, clear; shared with Clone Stamp.
- **File ▸ Place Embedded…:** raster → new layer (clip to canvas).
- **View ▸ Show:** Selection Edges / Guides / Grid.
- **Status bar:** dirty bullet, profile, selection size.
- **Overlay:** cyan clone sample + magenta heal source crosshairs on ants canvas.
- Prior: Open Recent, Image Mode, Properties, PaintUndoInfo.

### Open Recent · Image Mode · Properties · PaintUndoInfo (2026-08-08)

- **File ▸ Open Recent… / Clear Recent** (localStorage titles; re-pick via Open).
- **Image ▸ Mode:** RGB · Grayscale (layer desaturate) · CMYK honest refuse.
- **Properties panel:** active layer chrome (+ shape props when kind=shape).
- **History:** `Query::PaintUndoInfo` shows undo/redo depth + byte size; buttons disable when empty.
- **Window ▸ Properties / Channels** focus commands.
- Prior: remirror, Guides From Selection, multi-doc, Apply Image, density.

### Preferences polish — brightness rungs + dock + undo depth (2026-08-08)

- **Preferences** panel in right dock; **Edit ▸ Preferences…** (⌘K).
- Interface **brightness** (Darkest/Dark/Light/Lightest) + UI scale + history states; localStorage persist; apply on boot.
- Token CSS brightness/theme rungs from mockup.
- **History states** prefs wire to paint-host undo depth (`SetPaintUndoMax`, default 50, clamp 5–1000, 96 MiB byte cap retained); core `HistoryLog` max_entries.

### Colour Sampler tool (10 pins) · Guides From Shape (2026-08-08)

- **Colour Sampler tool** on toolbar; max **10** pins; Alt-click removes nearest; Info + Shift-eyedropper remain.
- **View ▸ Guides From Shape:** four guides from active layer content bounds (deduped).

### Colour Samplers + channel overlay bake (2026-08-08)

- **Colour Samplers (max 4):** Eyedropper Shift-click places pin; Info panel lists RGB/hex; yellow markers on overlay; clear via Info or View ▸ Clear Colour Samplers.
- **Channel plane overlay:** bake coloured A8 once per dirty stamp (no per-frame ImageData rebuild).

### Histogram Colors/cache · Heal Sample All Layers (2026-08-08)

- **Histogram:** Colors (R+G+B overlay), cache levels 0–3 (stride subsample), source Entire/Layer.
- **Healing Brush Sample All Layers:** source from composite, write active layer; options checkbox.
- **Spot Heal:** expand proximity ring when thin ring is sample-starved (prior).

### Channels open sync · P3-22 heal polish · DisplayInfo 1007 (2026-08-08)

- **Open PSD:** single `psy:channels-from-core` rebuilds Channels panel from ExtraChannelList (no row race / active steal).
- **Healing Brush:** cyan source crosshair after Alt-click; shared `healSource` module.
- **Red Eye:** Strength slider in options bar.
- **Patch Selection…:** custom offset + feather prompt.
- **PSD write+read:** IR **1007** DisplayInfo (spot kind=2, solidity, RGB16) round-trips into paint-host colour/solidity.

### PSD document alpha/spot channel write + open (2026-08-08)

- Multi-layer PSD export includes paint-host **extra channel A8 planes** (header channels = 3+N).
- Image resource **1006** alpha names; spot plates export as named alphas (DisplayInfo 1007 deferred).
- `Query::ExtraChannelList` + export path pulls planes from core.
- **Open:** composite planes + IR 1006 → paint-host extras + Channels panel rows.
- Select ▸ Feather… accelerator **Shift+F6** (PS parity).

### Extra channel planes (alpha/spot) + Save Selection (2026-08-08)

- Paint-host **document-level A8 planes** for alpha/spot: upsert, delete, selection↔plane, solidity, soft dab.
- Channels panel: save selection into channel, spot solidity %, load from plane (Alt invert).
- Select ▸ Save Selection… / Load Selection…; protocol Upsert/Delete/SelectionTo/ExtraToSelection/Solidity/Paint dab.
- **Brush routes into active alpha/spot** when that channel is selected (eraser clears plane).
- **Duplicate** alpha/spot channel (row + plane copy via selection).
- **Query::ExtraChannel** + live spot/alpha plane overlay on ants canvas while painting that channel.

### Layers multi-select + live workspaces (2026-08-08)

- **Layers panel:** Shift-click range select · Ctrl/Cmd toggle · distinct multi-select row chrome.
- **Move tool / nudge:** translate all multi-selected layers together (`moveTargetLayerIds`).
- **Window ▸ Workspace:** Apply by name/# · Rename · List; `persistDockModel` updates React dock live (session + localStorage); capture prompts for name.

### Select All Layers + channel luminance selection (2026-08-08)

- **Select ▸ All Layers** (⌘⌥A), **Deselect Layers**, **Find Layers…** — multi-select via `selectedLayerIds`.
- **Channels Load as selection:** RGB row → Rec.709 luminance; Alt-click invert. Protocol `SelectLayerChannel.invert` + channel index 4.

### Magic Wand / Bucket Sample Size + RGB Chebyshev (2026-08-08)

- **Sample Size** shared with Eyedropper (1 / 3×3 / 5×5 / 11×11 / 31×31): seed is unweighted box mean of opaque pixels — **Wand, Bucket, Magic Eraser**.
- Match metric: **Chebyshev on RGB only**; transparent never matches opaque (`06` §3.6). Protocol `sample_size`.

### Colour Range dialog + Wand Anti-alias (2026-08-08)

- **Select ▸ Color Range…:** dialog with grayscale live preview (imperative canvas), fuzziness slider, presets, invert, localized range; OK applies via core.
- **Magic Wand Anti-alias:** softens binary edge via 3×3 neighbor fraction (`soft_selection_edge`, `06` §3.6 approx); options checkbox (default on). Protocol `anti_alias`.

### Magic Eraser tool (2026-08-08)

- **Magic Eraser:** click erases similar region to transparent via flood-fill (tolerance, contiguous, sample all layers). Toolbar + options bar.

### Sample All Layers (wand / bucket / quick select) (2026-08-08)

- Shared **Sample All Layers** checkbox: match on visible composite (`flatten_rgba`); bucket still writes the active layer only (`06` §3.6 / Paint Bucket All Layers).
- Protocol `sample_all_layers` on MagicWandSelect, FloodFillPaint, QuickSelect. Cargo test for composite wand.

### Marquee Single Row / Single Column (2026-08-08)

- **Marquee style** options: Normal · Single Row · Single Column (click selects full span; combine modifiers still apply).

### Quick Select / Magnetic Lasso combine (2026-08-08)

- **Quick Select:** Alt subtract · Shift+Alt new · default grow/add (`QuickSelect.mode`).
- **Magnetic Lasso:** start+Shift/Alt combine modes on close (same as polygonal lasso).
- Pure `quickSelectModeFromModifiers`; cargo tests for add/subtract.

### Colour Range Localized Clusters (2026-08-08)

- **Colour Range:** Localized Colour Clusters (`06` §3.8) — spatial falloff from sample positions; Range % of canvas diagonal. Protocol `sample_xy` + `localized_range`. Select ▸ Toggle Localized Clusters.

### Wand/Lasso combine · Channels Delete (2026-08-08)

- **Magic Wand / Lasso:** Shift=add · Alt=subtract · Shift+Alt=intersect (`MagicWandSelect.mode`, `SetSelectionPolygon.mode`).
- **Channels (P3-24):** Delete toolbar button for alpha/spot rows only (`deleteChannel` pure helper).

### Marquee selection combine modes (2026-08-08)

- **Marquee/Ellipse:** pointer-down Shift/Alt latch combine (`new`/`add`/`subtract`/`intersect`) per `06` §3.3; core merges A8 masks. Protocol `SetSelectionRect/Ellipse.mode`.

### Colour Range multi-sample + presets · Bucket Contiguous (2026-08-08)

- **Colour Range (`06` §3.8 / P3-21):** multi-sample min-chebyshev masks; invert; presets Reds…Magentas, Shadows/Midtones/Highlights (Dodge/Burn weights), Skin Tones. Protocol `extra_rgb` / `invert` / `preset`. Select ▸ Color Range Preset menu + Add FG Sample / Clear / Invert.
- **Paint Bucket:** Contiguous checkbox; non-contiguous fills all similar pixels on the layer (`FloodFillPaint.contiguous`).
- Rust unit tests for multi-sample, invert, presets; vitest for preset keys.

### Magic Wand Contiguous toggle (2026-08-08)

- **Wand (W):** Contiguous checkbox on options bar (default on); passes through to `MagicWandSelect`.

### Freehand + polygonal Lasso (2026-08-08)

- **Lasso (L):** drag freehand (release closes polygon); click adds polygonal points (Enter/dbl-click close); Backspace undoes last poly point.

### Eyedropper sample size (2026-08-08)

- **Eyedropper (I):** Sample Size option — Point / 3×3 / 5×5 / 11×11 / 31×31 average of opaque pixels over FlattenRgba ROI (`averageOpaqueRgb` pure helper + `coreSampleAverage`).

### Marquee Shift/Alt modifiers (2026-08-08)

- **Marquee / Ellipse:** Shift constrains 1:1; Alt draws from centre (pure `marqueeRectFromDrag` + clamp). Unit-tested.

### Zoom marquee + Hand/Zoom double-click Fit · Colour Range §3.8 · Move Auto-Select (2026-08-08)

- **Zoom tool:** drag a marquee (≥8 CSS px) to zoom that document rect; click still ±1.25× (Alt/right = out).
- **Hand / Zoom:** double-click = Fit on Screen (same as View ▸ Fit / ⌘0).
- **Colour Range (`06` §3.8):** max-channel (chebyshev) distance + linear ramp `1 − d/(F·255/200)`; F∈[0,200]. Replaces Euclidean shortcut. Rust unit tests.
- **Move options:** **Auto-Select** checkbox (module singleton; default on) gates AABB layer pick under cursor.

### Move tool auto-select under cursor (2026-08-08)

- **Move (V):** pointer-down AABB hit-test picks the topmost visible non-group layer under the cursor (`hitTestLayerAabb`), then sets it active and drags that layer.
- Gesture pins `dragLayerId` so auto-select does not tear down listeners mid-drag; commit/cancel/nudge use the gesture layer, not a stale closure.
- Options bar copy updated; pure hit-test unit tests.

### Brush Shift+click line + recent FG swatches (2026-08-07)

- **Brush/Pencil/Eraser:** Shift+click draws a straight line from the last stroke end (same layer).
- **Recent colours** strip on the options bar (module singleton hex list, Rule 2).

### Crop tool + Navigator + History focus (2026-08-07)

- **Crop tool** (C): drag rect, dim outside, Enter commits workspace crop, Esc cancels.
- **Window ▸ Navigator**: overview + red view rect pan/zoom.
- **Window ▸ History** (⌥F10); eyedropper **Alt+click** samples background.

### Info panel + Space Hand + F7 Layers + double-click rename (2026-08-07)

- **Window ▸ Info** (F8): live X/Y, RGB/hex under pointer, selection bounds, tool/layer context.
- **Space** holds temporary Hand tool and restores previous tool on release.
- **Window ▸ Layers** (F7); double-click pixel layers to rename (type/shape still re-edit).

### Snap-to-layer, smart guides flash, Tab options bar (2026-08-07)

- Move snap includes **other layer edges/centres**; magenta **smart-guide** flash on snap.
- **Tab** toggles the options bar.

### Tool / brush keyboard (`02` §10) (2026-08-07)

- Tool letters V/B/E/S/J/G/W/M/L/P/A/T/U/I/H/Z/Y and more.
- Brush size `[`/`]`, hardness `Shift+[`/`]`, opacity digits `1`…`0` (two-digit buffer).
- Shift++/− cycles layer blend mode; layer opacity digits when non-paint tool.

### Lock Guides, Guide Layout, status pointer, guide drag, Extras (2026-08-07)

- **View ▸ Lock Guides** (⌥⌘;), **New Guide Layout…** (cols/rows/margin).
- Drag existing guides to move; drag off canvas to delete (when unlocked).
- Status bar shows live document pointer `x, y`.
- **View ▸ Extras** (⌘H) hides selection edges / guides / grid / pixel-grid chrome without destroying state.

### Grid, Guides, Snap (`02` §6.4) (2026-08-07)

- **View ▸ Grid** (⌘'), **Guides** (⌘;), **Snap** (⇧⌘;), New Guide…, Clear Guides.
- Per-document guides on tabs; global grid; snap Move commits to guides/grid/document bounds (Ctrl suspends).
- Drag from rulers to place guides; **pixel grid auto at ≥600% zoom**.
- Overlay chrome only; pure snap/guide math unit-tested.

### View ▸ Rulers (2026-08-07)

- **View ▸ Rulers** (⌘R): 18 px top/left chrome with doc-space ticks synced to zoom/pan (`02` §6.4). Session `rulersVisible` only — no pixels in React.

### Export Layers as PNG + expanded native menu (2026-08-07)

- **File ▸ Export ▸ Export Layers as PNG…** — one document-sized PNG per visible pixel layer.
- **Desktop menu:** Transform (flip/rotate), via Copy/Cut, merge/stamp, opacity/fill, copy merged, canvas flip.

### Layer rotate 90°/180° + Move arrow nudge (2026-08-07)

- **Edit ▸ Transform:** Rotate Layer 90° CW/CCW and 180° (content centre fixed via TransformPaintLayer).
- **Move tool:** arrow keys nudge active layer 1 px (Shift = 10 px); menu nudge commands also registered.

### Flip Layer Horizontal/Vertical (2026-08-07)

- **Edit ▸ Transform:** Flip Layer Horizontal/Vertical — mirror active layer pixels in place (content AABB). Distinct from Image ▸ Flip canvas.

### Layers panel Fill slider + Fit Layer(s) (2026-08-07)

- **Layers panel:** inline Fill (F) slider next to Opacity (O); drives `fillOpacity` + core.
- **View:** Fit Layer(s) (⌘⌥0) zooms to union of selected/active layer content bounds.

### Layer fill opacity (2026-08-07)

- **Paint host:** `fill_opacity` per layer; Fill scales pixels **before** styles, layer opacity after (`05` §12.2). Wire `SetLayerBlend.fill_opacity` through wasm; Layer ▸ Fill Opacity… + mirror `fillOpacity`.

### Native Electron menu wired to live commands (2026-08-07)

- **Desktop C03:** Application menu items dispatch real `CommandRegistry` ids (File/Edit/Image/Layer/Select/Filter/View) instead of disabled `notYet` stubs; `applyMenuState` enables doc items when a document is present; `ShowAbout` / `TogglePerformanceHud` / `help.about` registered in the shell command set.

### Layer select prev/next + delete hidden (2026-08-07)

- **Layers:** Select Previous/Next Layer (Alt+[ / Alt+]); Delete Hidden Layers.

### Image Trim (2026-08-07)

- **Image:** Trim… crops canvas to the union of visible layer content bounds; Trim to Active Layer uses one layer’s tight AABB.

### Stamp/Merge Visible, Canvas Size, Paste Into (2026-08-07)

- **Layers:** Stamp Visible (new flattened snapshot layer); Merge Visible (flatten into bottom visible, drop others).
- **Image:** Canvas Size… with compass anchor — pure shrink via crop; expand via export tiles → reset workspace → reload with offset.
- **Edit:** Paste Into clips host clipboard into the active selection AABB.

### FG/BG colours, Layer via Cut, pixel clipboard, stroke selection (2026-08-07)

- **Colours:** Session `backgroundHex` (default white); OptionsBar BG picker + ⇄/D; Edit ▸ Swap (X) / Default Colours (D); Fill with Foreground (Alt+Backspace) / Background (⌘⌫); fill re-syncs host marquee into core selection.
- **Layers:** Layer via Copy uses ⌘J (falls through to Duplicate with no selection); Layer via Cut ⇧⌘J copies then clears source selection; Duplicate Layer menu-only to avoid accel conflict.
- **Edit:** Host pixel clipboard (module singleton, Rule 2) — Copy / Copy Merged / Cut / Paste; Stroke Selection… hollow FG frame at width prompt.

### View zoom, opacity, blend cycle, via copy, JPEG quality (2026-08-07)

- **View:** Zoom In/Out, Fit on Screen, 100%, Zoom to Selection (real handlers).
- **Layers:** Opacity…, Cycle Blend Mode, Layer via Copy from selection (⌘⇧J).
- **Export:** JPEG quality prompt on export.

### Solo, arrange, Image Size, export selection (2026-08-07)

- **Layers:** Solo Active Layer, Show All Layers (core visibility sync), Bring to Front / Send to Back.
- **Image:** Image Size… (`WIDTHxHEIGHT` prompt via `parseDimensionPair`).
- **Export:** File ▸ Export ▸ Export Selection as PNG.

### Ungroup, lock, colour label, path delete, QM cut-out (2026-08-07)

- **Layers:** Ungroup Layers (⌘⇧G), Lock/Unlock, Colour Label 0–7 with panel swatch.
- **P3-14:** Paths ▸ Delete named path from library.
- **P3-21:** Quick Mask paints full-frame ruby with selection AABB cut out.

### Quick Mask ruby, group from layers, rename, pattern fill (2026-08-07)

- **P3-21:** Quick Mask paints ruby selection AABB and dims ants.
- **Layers:** Group from Layers (⌘G), Rename Layer…, New Pattern Fill (last defined).
- **P3-14:** Paths ▸ Stroke prompts for width.

### Path fill, gradient fill, groups, TIFF RGBA, glyph ink (2026-08-07)

- **P3-14:** Paths ▸ Fill closed work path with FG.
- **P3-29:** New Gradient Fill layer; Layer ▸ New Group.
- **P3-30:** `encodeTiffRgba8` + File ▸ Export TIFF (RGBA).
- **Exit #6:** `glyphInk` measure suite + Type ▸ Glyph Ink Probe.
- **P3-21:** Select ▸ Quick Mask Mode (Q) flag.

### Path Named→A, shape re-bake, solid fill, SF param (2026-08-07)

- **P3-14:** Stash named path as boolean operand A; Paths panel Load / Named→A + stash status.
- **P3-13:** Shape Properties Apply re-rasterizes layer tiles from live meta.
- **P3-29:** Layer ▸ New Fill Layer (Solid) from foreground.
- **P3-10:** Smart Filters ⋯ re-edit filter param + reeval.
- **P3-21:** Color Range prompts for fuzziness.

### Multi-style type + SO Edit Contents + select prompts (2026-08-07)

- **P3-15/17:** Multi-style `typeStyleRuns` pure model; `MirrorTypeMeta.styleRuns` on commit; Character panel Apply to selection range; multi-style canvas draw when ≥2 runs. Not full EngineData grammar.
- **P3-09:** Layer ▸ Smart Objects ▸ Edit Contents (`RestoreSmartSource`) and Update Contents (snapshot + reeval filters).
- **P3-21:** Select Expand/Contract/Feather/Border/Smooth/Similar prompt for amounts.

### Recovery dialog + honest rasterize + shape props (2026-08-07)

- **P3-26 / exit #9:** Boot `RecoveryOfferDialog` when dirty journal; restore runs `file.journalRecover`. Electron IPC `checkpoint-write` / `checkpoint-read` dual-writes `.psy.bin` under userData.
- **P3-31:** Rasterize blocks adjustment layers (no empty-shell success); confirm on warnings; vector-mask rasterize clears `hasLayerMask` meta.
- **P3-13:** Shape Properties panel in right dock (live meta + tool defaults).
- **P3-19:** Image ▸ Adjustments ▸ Photo Filter / Gradient Map.

### Soft Type Mask A8 + Fade Amount + pattern list (2026-08-07)

- **P3-18:** Type Mask uses temp paint layer + `SelectLayerTransparency` for **soft A8** selection (not hard AABB). Type tool + Type on Path. Rust unit: soft edge + selection survives layer remove.
- **P3-18:** Vertical Type (options bar + Type menu) stacks characters into columns.
- **P3-20:** Filter ▸ Offset menu wired.
- **Edit Fade:** `Fade Amount…` prompt with `parseFadeAmount` clamp 0–100.
- **P3-30:** Edit ▸ List Patterns / Delete Last Pattern.

### Type-on-path stamp + pattern overlay bitmap + Fade amounts (2026-08-07)

- **P3-18:** `planTypeOnPathForText` + `rasterizeTypeOnPath`; Type ▸ Type on Path stamps a live type layer (addLayer → coreEnsureLayer → load pixels → typeMeta). Uses committed work path when present. Honours Character anti-alias / tracking / faux / allCaps. Type Mask mode seeds selection AABB instead of a layer.
- **P3-05/P3-30:** Pattern Overlay applies host PatternStore bitmap on FlattenRgba (no longer a placeholder). Layer Style dialog pattern picker; OK defines chosen tile into paint host. `PatternStore.define` reorders so last = most recent.
- **Edit Fade:** menu amounts 25% / 50% (⌘⇧F) / 75% via `FadeLastOp`.

### Paint-host pattern + Edit Fade + type on path (2026-08-07)

- **P3-30:** paint-host `DefinePaintPattern` / `FillPaintPattern`; UI fill uses host table.
- **Edit Fade:** pre-filter/fill snapshot + `FadeLastOp` (0..=100%).
- **P3-18:** `planTypeOnPath` + Type menu sample baselines.

### Multi-island path + channel plane selection (2026-08-07)

- **P3-14:** selection→path traces every solid island (Moore + DP).
- **P3-24:** `SelectLayerChannel` — Channels Load uses true R/G/B/A plane.
- **P3-17:** Ctrl/Meta+Arrow word jump in type modal.

### Style candidates emit + selection contour (2026-08-07)

- **Exit #1:** `style-emit-candidates` bin writes 40× `case-NN.out.rgba` (never goldens).
- **P3-14:** Moore-neighbourhood contour for selection→path (AABB fallback).

### P3-17 type caret/IME + P3-30 pattern fill (2026-08-07)

- **P3-17:** caret delete/move/extend/word-jump + IME compose/commit/cancel pure model + tests.
- **P3-30:** Define Pattern caches RGBA tile (module, not React); Fill with Last Pattern.
- **P3-21:** Select ▸ Grow. Style `emit-candidates` helper (never writes goldens).

### P3-28 vmsk polyline export + exit harness docs (2026-08-07)

- **P3-28/14:** `encodeVmskPolyline`; Query `LayerVectorPath`; PSD Export emits retained vector-mask `vmsk`.
- Exit #1: style-fidelity README (no self-bless). Exit #9: packaged kill operator doc.

### P3-12 path anchors + type align + multi-OS font probe (2026-08-07)

- **P3-12:** Add / Delete / Convert Anchor tools (toolbar + path edit hook).
- **P3-15:** `TextAlign` + centered/right paragraph layout.
- **P3-14:** `layer_vector_path_coords` for retained vector mask export.
- **Exit #6:** `font-tofu-host` probes Windows, macOS, and Linux font directories.

### P3-14 vector mask retain + P3-12 freeform/curvature (2026-08-07)

- **P3-14:** `WorkPathToLayerMask` / `RerasterizeVectorMask`; paint-host retains vector path source; atomic UI path.
- **P3-12:** Freeform Pen (spacing residual) + Curvature Pen; Paths panel **Save Path** named library.

### P3-19 .cube LUT + P3-25 workspace options (2026-08-07)

- **P3-19:** Adobe `.cube` parse + trilinear apply in core; `ApplyPaintFilter.extra_json`; Image ▸ Color Lookup from .cube…
- **P3-25:** Workspace capture options (include floats/sizes); delete/rename/list; Window menus for docked-only capture, apply/delete last.
- **P3-28:** `vmskAxisBounds`; tier3 descriptor parse for vstk/vscg/vogk.

### P3-13/14 stroke + vector mask + P3-19 adj suite (2026-08-07)

- **P3-13:** Shape stroke Cap/Join/Align/dash options (raster + OptionsBar + meta re-edit).
- **P3-14:** Work Path as Layer Mask command + Paths panel Path→Mask + Exclude boolean.
- **P3-28:** Minimal `vmsk` encode/decode/round-trip; modelled shape write emits `vmsk` from layer bounds.
- **P3-19:** Auto Tone / Auto Contrast / Auto Color; Shadows/Highlights; Replace Color; Color Lookup (built-in LUTs); Selective Color + Image menus.
- **P3-20:** Smart Sharpen (thresholded unsharp) + Filter menu.

### P3-31 rasterize plans + Custom filter (2026-08-07)

- **P3-31:** `rasterizePlan` warnings; Rasterize Fill/Mask menus; all rasterize paths use plan.
- **P3-20:** Custom 3×3 convolution filter + Filter menu entry.
- **P3-18:** Paragraph space before/after UI.
- Preserve bag **ordinal order** re-emit test.


### P3-18 type convert + P3-24 channel split (2026-08-07)

- **Type â–¸ Convert to Shape / Work Path** structure handoff; anti-alias RGBA kernel.
- **Channels Split/Merge** structure plans + panel buttons.
- Style suite **FNV fingerprint** self-regression (not PS goldens).
- Descriptor **KEY_OSTYPE** table growth for P3-29 keys.


### P3-29 modelled write + per-effect visibility (2026-08-07)

- **P3-29:** adjustment descriptors (channelMixer, photoFilter, gradientMap, selectiveColor, equalize); **GdFl** gradient fill; multi-layer modelled writeÃ¢â€ â€™ingest test.
- **P3-07:** per-effect visibility checkboxes in Layer Style dialog.
- **P3-26:** multi-pin re-pin cargo test; paintSnapshots 12-cap vitest.


### Global Light + EngineData composites (2026-08-07)

- **P3-07 Global Light:** paint-host field, SetGlobalLight command, flatten uses doc light; Layer Style dialog + menu default 30Ãƒâ€šÃ‚Â°/30Ãƒâ€šÃ‚Â°.
- **Exit #5:** type corpus EngineData structural composites + invalidate-on-edit for Rendered*.


### Kill e2e + font host + smart-filter depth (2026-08-07)

- **Exit #9:** `planRecovery()`; `writeMidStrokeKillScenario`; `tools/electron-kill-e2e` FS mid-stroke kill **pass**.
- **Exit #6:** `tools/font-tofu-host` Windows Fonts probe (emoji+CJK present on this host).
- **Exit #2:** smart-filter param reopen / clear-last / 12-stack shared-mask adversarial tests.
- **Exit #1:** style-fidelity driver runs cargo determinism when cargo free.
- File ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Å“Ãƒâ€šÃ‚Â¸ Recover uses structured recovery plan.


### Cargo free: style_stack baselines + 60L interactive (2026-08-07)

- **Exit #11:** recorded `style_stack` criterion baselines on Ryzen 5 1600 / 16 GB / Win11.
- **Exit #3:** release paint-host 60L+20 adj-like ROI flatten **p50=15.96 ms** (gate <100 ms) ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â `tools/interactive-budget/measured.json`.
- Full 2k canvas flatten ~2.1 s documented; not claimed interactive.
- `cargo test -p psyclone-core --lib` ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ 425 pass.


### lfx2 shallow + recovery e2e + mask dens/feath UI (2026-08-07)

- **P3-28:** shallow `lfx2`/`lmfx`/`lrFX` ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ LayerStyle JSON on open (DrSh, IrSh, OrGl, IrGl, SoFi, FrFX, ChFX, ebbl, pattern); prefer `psyS`.
- **Preserve:** raw style tagged blocks re-emitted via `SHALLOW_REEMIT_TAGGED_KEYS` (PS openÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢save keeps lfx2).
- **Mask dens/feath:** Layers panel sliders; PSD mask params applied on open via `SetLayerMaskParams`.
- **Exit #9:** Electron FS recovery kill e2e (`apps/desktop/test/recoveryKillE2e.test.ts`).
- **Exit #3:** multi-scenario interactive cost model + measured doc-cache ROI p50.
- **Fixtures:** head-only sniff + 8 MiB full-decode cap (vitest OOM guard).
- **P3-07:** Copy / Paste / Clear Layer Style (JSON clipboard, no pixels).
- **P3-08:** Bevel & Emboss (Smooth only) + Pattern Overlay presets in paint host + Layer Style dialog.

### Layer masks + multi-layer PSD (2026-08-07)

- **User layer masks** (PSD channel ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã¢â‚¬Â¹ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢2): paint-host A8, multiply alpha on flatten; SelectionToLayerMask / Clear / Load; Layer menu; ingest on open; write mask record + plane.
- **Mask density / feather**: SetLayerMaskParams; **PSD mask parameters write** (flags bit4); menu presets; Layers ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã…â€œÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦ chip.
- **Mask UX:** Reveal All / Hide All / Apply; **paint-on-mask**; Layers footer mask + Msk toggle.
- **Style snapshot:** `psyS` JSON export + re-import; external goldens path via `PSYCLONE_STYLE_GOLDENS`.
- **PSD write PackBits RLE** when smaller than raw.
- **Type cat 7 structural corpus** + **font FallbackMetrics** (exit #5/#6 partial).
- **Crash journal:** stroke commits + **auto-checkpoint every 8** + boot recovery status.
- **style_stack baseline scaffold** (null until ref machine).
- **File ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã…â€œÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¸ Export / Save As PSD**: multi-layer + groups + masks + preserve bag.
- Interactive #3: empty-layer skip + cost-model tools (not product-gated).

### Paint visibility / lag / Type (2026-08-07)

- Demo **Sky** is upper-band only (transparent below) so **Background** paint is visible.
- Default active layer = Background; unlocked for paint.
- **No FlattenRgba mid-stroke** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â basemap + local dab preview; full flatten on pointerup (lag + blue-flash fix).
- **rustybuzz 0.20** admitted for P3-15 shaping (ADR-025 Tier 1 HarfBuzz class; operator approval).

### Boot UX / brush (2026-08-07 late)

- Seed demo **Background** (paper) + **Sky** (gradient) into paint tiles on core boot ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â canvas no longer black.
- Brush uses **latched FG** for the whole stroke; fixed local path using layer previewColour mid-stroke (blackÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢blue).
- BeginStroke race: samples buffer until core ack; web mid-stroke present **240ms**; GPU LUT upload not on mid-stroke.

### Skin / mockup (2026-08-07)

- Mockup-aligned design tokens (`packages/tokens`) and shell chrome (44px toolbar, titlebar/options/status dims).
- Monochrome `currentColor` SVG tool/panel icons from `mockup/`; layers/channels/history/paths panels skinned.
- **P2-09:** WebGL2 fullscreen LUT pass + **FlattenRgba ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ LUT source upload** on present.
- **P3-19:** Equalize + **Photo Filter** paint kernels; Filter menu expanded.
- **P3-14:** Paint-host work path (`SelectionToWorkPath` / `WorkPathToSelection` / `SetWorkPathRect`); Paths dock live.
- **P3-21:** Select Border / Smooth / Similar / Color Range (FG).
- `wasm-pack` + soft-fail `wasm-opt.mjs`; redeploy **https://ps.strictlynifty.xyz**.

### Phase 2

- **P2-01ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦07:** AppShell two-column layout, PanelHost, LayersPanel, OptionsBar, default keymap, preferences (`@psyclone/platform`), scrubby/numeric widgets, layer ops in core.
- **P2-08/11/12/13:** Adjustment params + CPU apply, fill layers, filter framework + Gaussian/Noise/Unsharp/HighPass.
- **P2-19/20:** StrokeEngine spacing residual, brush tip falloff.


### Phase 1

- **P1-09ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦13, P1-19:** `@psyclone/gpu` GpuBackend (WebGPU/WebGL2), atlas allocator, `composite.wgsl` + committed GLSL, depth-dependent targets, `pnpm codegen:shaders`.
- **P1-15ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦18, P1-21:** `buildElements`, clipping, alpha chain, dirty/cache, HistoryLog.
- **P1-20:** render IR TS helpers.
- **P1-27:** SelectionState 8-bit mask model.
- **P1-36ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦39:** frac integration, `apply` lowering, change feed, doctree separation tests.
- Protocol: Phase 1 `Command` variants (AddLayer, RemoveLayers, ReorderLayers, SetLayer*).
# Changelog

Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versioning follows the
release train, not semver ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â the core is not a published library (ADR-017).

CLAUDE.md ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§7 point 7: **a changelog line always.**

---

## [Unreleased] ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â Phase 1

### Added

**P1-14 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· CPU composite path** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â `05` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§1ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§2, ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§11

- `composite/cpu.rs`: all 27 blend modes + non-separable helpers, straight-alpha
  composite (INV-C1/C2), RGBA8 helper. Independent of `psyclone-testkit`.
- Table agreement tests vs `tests/fixtures/blend-vectors.json` at `EPS_TABLE`.

**P1-07 / P1-08 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· Document tree + blend params** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â `04` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§3ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4, ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§10; ADR-029/030/031

- `document/arena.rs`: `LayerArena` with ULID identity, generational handles.
- `document/tree.rs`: `Document`, revision, derived `LayerTree` from `(parent, frac)`.
- `document/blend.rs`: PSD 4CC `BlendMode` (28 keys incl. pass), `BlendParams`,
  `BlendIf`, `Knockout` (shape separate from alpha).
- `document/validate.rs`: INV-01ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦07, 12ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“13, 17, 38ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“39, 41 subset.

**P1-06 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· `FixedBuffer`** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â Spine A3, ADR-015, `04` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§5.9

- `tiles/fixed.rs`: dab-sized flat buffer with `FIXED_BUFFER_MAX_BYTES` cap;
  oversize ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ `BudgetExceeded`.

**P1-05 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· `ScratchStore` trait + memory stub** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â Spine C4, `04` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§5.6

- `tiles/scratch.rs`: trait + `MemoryScratch` (content-addressed, refcounted).
  OPFS/Node durable impls remain for platform package wiring.

**P1-04 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· `TileCache` LRU + hard budget** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â Spine C3, `04` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§5.5, `08` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§B.4.3

- `tiles/cache.rs`: admit/touch/pin/release, resident vs logical accounting,
  class-ordered eviction, `TileCacheSnapshot` for the HUD, `BudgetExceeded` on
  ceiling (never panic). Single-map (sharding deferred).

**P1-03 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· Lazy mip pyramid** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â Spine C2, `04` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§5.4, `05` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§8.5

- Deliverable `crates/psyclone-core/src/tiles/mip.rs`: `MipPyramid`, `select_level`,
  `max_level_for_extent`, `invalidate_above`, `TileStore::ensure_mip` /
  `select_mip_level`.
- Write/clear invalidate ancestors only; generation is on-demand via 2ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â2
  premultiplied box filter. Restore clears the pyramid.
- Level formula matches `05` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§8.5 (e.g. 12% zoom ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ level 3).

**P1-02 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· COW snapshots + restore** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â `04` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§5.3, Spine C5, ADR-006

- Deliverable `crates/psyclone-core/src/tiles/cow.rs`: `TileSnapshot` (`im::HashMap`),
  `TileStore::snapshot` / `restore`.
- Solid tiles are materialised into the snapshot map without mutating the store;
  restore rewinds O(differing tiles) and leaves shared `Arc`s untouched.
- Mismatched store id or `tile_size` ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ `PsyError::InvalidDocument` (not panic).
- proptest: restore round-trip + COW after restore; solid survives snapshot/restore.
- Handoff: `docs/PHASE1-PROGRESS.md` for cold-session resume.

**P1-01 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· `TileStore` sparsity, Solid, read, try_compact, exact_bounds** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â `04` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§5.2, ADR-006

- Completes the P0-04 skeleton in `crates/psyclone-core/src/tiles/`: types stay in
  `mod.rs`; the store lives in the deliverable path `store.rs`.
- **Sparsity:** an absent tile is not in the index (0 bytes). `read` of an absent
  coordinate answers from a construction-time default payload and does **not** insert
  an entry ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â asserted by unit and proptest.
- **`TileState::Solid`:** `try_compact` collapses a uniform `Resident`/`Dirty` tile to
  16 bytes; the next `write` (or `read`) materialises it back through `ensure_resident`.
- **`exact_bounds`:** scans non-default pixels (full tile rect for non-default Solid);
  cached, invalidated on write/clear. `clear` recomputes `extent` so INV-24 holds.
- **`ScratchRef`** field on `Tile` for the Paged shape; page-in returns
  `PsyErrorCode::ScratchFailure` until **P1-05**.
- proptest: COW disidentity, write-after-share clones once, absent reads allocate
  nothing, `try_compact` round-trip, geometry is a function of the store's own
  `tile_size` at all four permitted sizes. `arch-check` now scans every `tiles/*.rs`
  for a bare `128` outside `DEFAULT_TILE_SIZE`.

---

## [Unreleased] ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â Phase 0

### Added

**P0-01 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· Repo skeleton and workspace wiring** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§3.2/ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§3.3/ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§3.4

- pnpm workspaces + Turborepo + one Cargo workspace (ADR-017).
- Every script name from `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§3.3. Nine Cargo members (ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§3.4's eight plus
  `tools/gen-golden`, which `10` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§5.2 requires to exist separately).
- `rust-toolchain.toml` pinning stable 1.95.0 + `wasm32-unknown-unknown`; `.nvmrc` at
  Node 24 (Spine ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§5).

**P0-03 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· Protocol crate + TS type generation** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6.3/ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6.7

- `crates/psyclone-protocol`: the envelope (`CommandBatch`, `BatchAck`), one command
  (`Ping`), one query (`Version`), `ChangeNotification`, `ProtocolVersion`, and `04`
  ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§2.3's geometry types.
- `pnpm codegen:types` ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ `packages/shared-types`, output committed, drift-checked in CI.
  Spine ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6's branded ids (`LayerId`, `DocumentId`, `TileKey`, `DocPoint`/`ViewPoint`/
  `DevicePoint`) are emitted by the same generator, so nothing in that package is
  hand-written.

**P0-04 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· Core crate skeleton** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§3.2, `04` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§5

- `crates/psyclone-core` with every module directory from `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§3.2, `version()` and
  `version_banner()`.
- A real `TileStore` skeleton: **per-store `tile_size`, default 128 at every depth**
  (Spine A1 rules 1ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“2), the permitted set enforced as an `Err` not a panic (rule 3),
  `(512/tile_size)ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â²` tiles per atlas page (rule 4), and A1 rule 5's byte arithmetic
  under test. `Arc::make_mut` is the COW point (Spine C5); mips, LRU, scratch paging and
  compaction are `todo!()` with the section that owns them.

**P0-05 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· WASM target + build scripts** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§13.1

- `crates/psyclone-wasm`, `pnpm build:wasm` / `build:wasm:fast`, `dev-fast` profile.
- Release artifact: **157 KiB raw, 69 KiB gzipped** against `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§13.2's 4 MB gzipped
  budget, enforced by `tools/release/wasm-opt.mjs`.

**P0-06 / P0-07 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· `CoreClient` / `CoreHandle` + the error model** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6.1/ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6.2/ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6.6

- `packages/core-bindings`: `CoreHandle`, `CoreClient` with `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6.3's four flush
  triggers and per-document `seq`, the `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6.7 handshake, `DirectTransport` and
  `WorkerTransport`, and the document worker.
- ADR-021's discriminated-union `Result<T, E>`; `throw` is never control flow across the
  boundary.

**The `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6.5 memory-growth guard, all three parts** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â CLAUDE.md ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§9's first trap

- Epoch stamping (`memory_epoch()`), grow deferred to a safepoint (`WouldGrow` while any
  lease is open), and views scoped to `withTiles()`. A `TileView.bytes` is a _getter_
  that re-validates on every access, so a view held across a grow throws
  `MemoryEpochStale` instead of returning a detached buffer.
- `10` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§8.2's dedicated regression test forces a grow while a view is live.

**P0-08 / P0-09 / P0-10 / P0-11 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· Electron shell, `psy://`, menu, app shell**

- `BaseWindow` + `WebContentsView` (ADR-005), `contextIsolation` + `sandbox`, a preload
  whose entire surface is auditable in one screen.
- The privileged `psy://` scheme with COOP/COEP on every response, plus path containment.
- One menu template, mutated never rebuilt (`03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4 C03).
- `AppShell` + design tokens as CSS custom properties (ADR-024).

**P0-12 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· Zustand session store + command registry** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ADR-016

- Selector-based subscriptions only. A test asserts structurally that the store holds
  nothing but plain values ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â no `ArrayBuffer`, no core handle.

**P0-15 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· Lint and boundary enforcement** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§2.2

- ESLint 9 flat config + `eslint-plugin-boundaries` encoding `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§2's layer cake;
  `dependency-cruiser` for cycles; `tools/arch-check` asserting `psyclone-core` depends
  on no embedder and `gen-golden` on no `psyclone-core`.
- `arch-check` also fails on a bare `128` in the tile store outside `DEFAULT_TILE_SIZE`
  (CLAUDE.md ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§9).
- Both boundary rules were verified to fail on a deliberately introduced violation
  (`09` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4 Phase 0 exit criterion 9).

**P0-16 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· CI matrix** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§13.2, `10` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§13

- `10` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§13.2's stage ordering with per-stage fail-fast; `test:rust` on three OSes;
  `build:napi` ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â 6; `build:xcframework` on macOS; the wasm size budget; codegen drift.

**P0-21 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· Golden-image harness** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â `10` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§5

- ÃƒÆ’Ã†â€™Ãƒâ€¦Ã‚Â½ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚ÂE2000-in-Lab comparator reporting mean / P99.9 / max, **alpha compared separately in
  output levels**, and the triptych emitter (ours / theirs / amplified diff, worst region
  boxed) with `meta.json` per ADR-018 rule 2.
- ÃƒÆ’Ã†â€™Ãƒâ€¦Ã‚Â½ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚ÂE2000 is checked against Sharma, Wu & Dalal (2005)'s published test pairs ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â an
  external authority, the same rule `10` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§5.2 applies to the images.
- **The anti-circularity rule is structural, not advisory:** `compare()` has no write
  path to `tests/golden/baseline/`; blessing is a separate binary that refuses without
  `--origin`, refuses `human-blessed` without an `--evidence` file that exists, and
  refuses `reference-impl` without a generator hash; `human-blessed` goldens carry
  `blessed_until` and the harness fails the build on an expired one **before** looking at
  any pixel.

**P0-22 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· The compositing oracle** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â `05` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§2, ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§14; `10` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â *added 2026-08-06*

- **A scalar reference implementation of every `05` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§2 blend mode**, in
  `crates/psyclone-testkit/src/blend/` ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â all 20 separable `B()`s, the non-separable four
  (`Lum`/`ClipColor`/`SetLum`/`Sat`/`SetSat` exactly as ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§2.8 gives them, including the
  clip-branch ordering trap), Darker/Lighter Color, Dissolve's `lowbias32` hash, and the
  `05` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§1.3 compositing equation in **all three** of its forms (W3C two-step, expanded
  premultiplied, straight) so a blend/composite ordering slip shows up as a
  disagreement between them. Unoptimised, scalar, one function per ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§2 subsection, each
  citing it. `05`'s `[UNVERIFIED]` marks are carried into the code with their OQ:
  OQ-05-03 (Vivid Light at 100%), OQ-05-04 (`Divide(0,0)` ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â **both** conventions ship,
  behind `PSY_DIVIDE_ZERO`, as ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§14.1 requires), OQ-05-05 (Darker/Lighter Color weights
  and tie comparator), OQ-05-08 (the Special 8's Fill path ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â identified, never guessed).
- **It lives in `psyclone-testkit`, not `psyclone-core`, and it was written before the
  compositor.** `09` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§5.1: *"writing it first means the oracle cannot be contaminated by
  the implementation."* The crate has no `psyclone-core` dependency.
- **`05` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§14.6's vectors extracted verbatim** to `tests/fixtures/blend-vectors.json`
  (`09` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4 P0-22's path) and loaded by `src/vectors.rs` into typed, validated fixtures ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â
  a data file rather than a Rust `const`, so `10` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4.1's future TS/WGSL/GLSL oracles read
  the same bytes. An unknown 4CC, a ragged row or a mode filed under the wrong
  separability is a load error, never a silently skipped row.
- **`10` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4.2's agreement-matrix runner**, `src/conformance/mod.rs`: the `BlendOracle`
  trait, `TableOracle`, `ScalarRefOracle`, `10` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4.3's tolerance regimes (R-A
  `EPS_TABLE = 5e-7` against the table, R-B `05` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§11.3's `TOL_ABS` by op class between
  implementations) and `run_matrix` over **every unordered oracle pair**, not N
  comparisons against the table. `RustCpu`, `Wgsl` and `Glsl` join it in Phase 1 by
  implementing one trait; their absence is printed, never silent.
- **419 comparisons over 455 loaded expectations, all green** (`09` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4 Phase 0 exit
  criterion 6, met). `pnpm test:golden` now runs it. The six discriminating asserts get
  named tests whose failure messages name the likely cause: `ColorDodge(0,1)=0`,
  `ColorBurn(1,0)=1`, `HardMix(0,1)=1`, `HardMix(0.5,0.5)=1`, `Divide(0,0)=0`,
  `SoftLight(0.25,1.0)=0.5`, plus ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§14.3's four-way Soft Light *non*-match assertions.
- **Bit-exact where `10` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4.3 says it must be**: `assert_eq!` on `u32` for the dissolve
  hash (five `lowbias32` pairs, four `threshold` rows, `mix` and `h` both), operand
  identity for Darker/Lighter Color and Hard Mix, and INV-C2's `(0,0,0,0)` produced with
  no division. Explicitly *not* promised anywhere `sqrt`, division or FMA contraction is
  involved.
- **`proptest` properties** (`tests/prop_blend.rs`): `10` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§3.2's P-6, P-7, P-8 and P-12,
  plus INV-C1 stated over every mode and every colour rather than ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§14.5's one row, and
  the three-form agreement of the compositing equation. Verified at 30 000 cases each.
- **Reported, not repaired** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â `05` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§14.6's JSON is a self-described *"representative
  slice"*: 13 of ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§14.1+ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§14.2's 16 `(Cb,Cs)` pairs and 20 of ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§14.5's 24 alpha rows, and
  the full file and generator it names exist in neither the tree nor the workspace.
  Registered as **OQ-05-17**. INV-C6's *"Normal/Multiply at `Cs=1`"* is a doc slip ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â
  `B_norm(Cb,1) = 1`, not `Cb` ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â registered as **OQ-05-16**. Path, `BlendMode` ownership
  and `10` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4.3's single-tolerance-definition-site conflicts registered as **OQ-10-15**,
  **OQ-10-16** and **OQ-10-17**.

**P0-23 / P0-24 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· Benchmark gate and the ADR-013 sweep rig** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â `08` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§B.4.6, `10` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§10

- `criterion` benches for the boundary round trip and the tile store; `10` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§10.2's
  statistics (median + MAD, warmup discarded, outliers rejected) implemented identically
  in Rust and in `tools/perf-report/gate.mjs`.
- `bench/baseline.json`, an append-only `bench/history.ndjson`, and `bench/noisy.toml`
  with the mandatory-expiry rule enforced.
- `cargo bench --bench tile_size_sweep -- --tile-size 64,128,256` runs and emits a
  comparison table (`09` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4 Phase 0 exit criterion 8).
- `seed-regression` + `pnpm bench:gate` were verified end to end: a seeded 25% slowdown
  WARNs on the first run and **FAILs on the second**, which is `10` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§10.2 mechanism 6.

**P0-30 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· Identity and ordering primitives** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â Spine **A7** items 1ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“2 and 7; `04` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§2.2/ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§2.3, `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6.4; ADR-029/030/032 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â *added 2026-08-06*

- **`crates/psyclone-protocol/src/id.rs`** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â `Ulid` plus the three ULID newtypes ADR-029
  rule 1 names: `LayerId`, `DocumentId`, `HistoryEntryId`. 128 bits, serialized as the
  canonical 26-character Crockford-base-32 string, parsed strictly (no lowercase, no
  `I`/`L`/`O`/`U` folding, first character `0..=7` or it would overflow 128 bits). Text
  order **is** numeric order, which is the free creation-time sort ADR-029 buys.
- **The ULID is ours, not a dependency**, and the reason is ADR-032 rule 4 rather than
  NIH: every ULID crate's headline constructor reads the wall clock and an unseeded RNG,
  which `apply` may not do, and on `wasm32-unknown-unknown` the RNG means `getrandom`'s
  `js` backend ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â i.e. `js-sys` inside `psyclone-core`, which `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§2.1 forbids and
  `arch-check` already fails on. `Ulid::from_parts(timestamp_ms, randomness)` takes both
  as arguments, so a minted id is a **recorded command parameter** (`03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6.3 rule 2).
  ADR-025's test applied; nothing in ADR-029's decided properties changes.
- **`crates/psyclone-protocol/src/order.rs`** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â `FracIndex` (base-95 printable ASCII,
  arbitrary precision, byte-lexicographic `Ord`) and `LayerPosition` = `(parent, frac)` as
  **one atomic property**, with no setter for either half. All three of ADR-030's
  up-front requirements are in: `between(a, b)` with **both ends open**, rule 3's
  **jitter**, and rule 4's **rebalance pass**. Canonical form (INV-40) is enforced by the
  only constructor, so a non-canonical key cannot arrive over the wire either.
- **Jitter is appended only where it is provably safe** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â when the un-jittered key is a
  prefix of the upper bound, appending could overshoot it, so the un-jittered key is
  returned. Jitter reduces collision probability; it never gets to cost correctness.
- **`crates/psyclone-protocol/src/patch.rs`** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ADR-032's five-member `Patch`, plus the
  supporting types `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6.4 names: `PropertyPath` (validated dotted path), `BlobSlot`,
  `ContentHash` (32 lowercase hex, `04` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§9.4), `Json` and `LayerSpec`. **The enum is
  deliberately closed** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â no `#[non_exhaustive]`, no catch-all ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â because ADR-032's own
  revisit clause names `Patch::Opaque` as the failure mode to watch for. Two tests, one
  per language, break if a sixth member appears.
- **`LayerHandle` cannot reach the wire by construction.** It implements neither
  `Serialize`, `Deserialize` nor `TS`, so a handle in a wire struct, a manifest or a
  change notification is a *compile error* ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â strictly stronger than `#[serde(skip)]`,
  which only removes a field that was allowed to exist. Fields that legitimately hold a
  derived index still mark themselves `#[serde(skip)]`, as `04` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§3.5 writes it.
  `arch-check` asserts the other half: no `LayerHandle` anywhere in the generated
  TypeScript (ADR-029 rule 4, INV-41).
- **Emitted, not hand-written.** `LayerId`, `DocumentId`, `HistoryEntryId` and `FracIndex`
  now come out of `ts-rs` as branded strings (`crates/psyclone-protocol/src/ts_brand.rs`)
  rather than out of the generator's template, which is what `09` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4 Phase 0 exit
  criterion 14 means by "from the generator rather than by hand". `packages/shared-types`
  gains eleven files; the drift check is unchanged and a second run produces no diff.
- **`proptest`, 512 cases per property**, in `crates/psyclone-protocol/tests/prop_frac.rs`:
  `between` is strictly between at both open ends (F-1); repeated insertion never collides
  (F-2); the order is total and **is** byte-lexicographic (F-3); rebalance preserves
  relative order exactly (F-4); round-trips are lossless for keys, ids, positions and
  patches (F-5); jitter stays inside the gap and decorrelates two writers (F-6); every
  generated key is canonical (F-7); ULID text round-trips and sorts like its value (U-1).
- **The stress test is the point of rule 4.** 5,000 inserts at one position, in three
  adversarial patterns, produced a **maximum key of 823 bytes** (mean 412) ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â growth of
  about one digit per `logÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡95 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â°ÃƒÆ’Ã¢â‚¬Â¹ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â  6.6` inserts, which is fractional indexing's documented
  failure mode and exactly why ADR-030 refuses to defer the rebalance. Order and
  uniqueness hold across all 15,000 keys, and **one rebalance collapses every key to ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â°ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¤ 2
  bytes** while moving nothing.
- **One open question registered: OQ-03-16.** `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6.4 names `Patch::Insert`'s payload
  `LayerSpec` and no document defines it; ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6.3's `AddLayer` names a second undefined type,
  `NewLayerSpec`. Guessing would have invented a `04` data structure (CLAUDE.md ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§8), so
  the variant carries an opaque JSON object until P1-07, and `09`'s Phase 0 table records
  it. **The vocabulary is exact; one payload is honestly deferred.**

**P0-29 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· Headless core build target + CI job** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ADR-033; `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§3.3 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â *added 2026-08-06*

- **`gpu` is a default-off Cargo feature on `psyclone-core`**; `psyclone-wasm`,
  `psyclone-napi` and `psyclone-uniffi` enable it, exactly as ADR-033 rule 2 splits it. It
  carries no code today and the `Cargo.toml` comment says why ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â Spine Rule 4(b) puts the
  GPU backend in TypeScript ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â and what it *is*: the declared place an optional GPU
  dependency must attach.
- **`pnpm build:headless` and `pnpm test:headless`**, verbatim from `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§3.3, plus a
  blocking **stage-2 CI job** that runs both on every merge and *asserts* the job has no
  `DISPLAY` and no `/dev/dri` ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â criterion 14 says "no GPU, no windowing and no browser
  present in the job", and a job that is headless by luck would go green for the wrong
  reason. It deliberately skips `pnpm install`: nothing headless needs a node module.
- **`crates/psyclone-core/tests/headless.rs`** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â the tile store at all four permitted
  `tileSize`s, the patch vocabulary, and the assertion that the feature is off in a
  `--no-default-features` build and changes no answer in either build.
- **`tools/arch-check` gained the half a build cannot catch.** Verified by breaking it:
  with an unconditional GPU dependency added to `psyclone-core`, **`pnpm build:headless`
  still succeeds** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â it just builds the GPU crate ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â while arch-check fails and names it.
  So the gate is `cargo tree -p psyclone-core --no-default-features` against a 28-crate
  GPU/windowing/browser denylist, plus an assertion that the `gpu` feature exists and is
  not in `default`. A correctly-gated `optional = true` dependency passes both.
- **All three new gates were deliberately broken once and observed to fail** (`09` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§5
  day 7): unconditional GPU dependency ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ FAIL; `default = ["gpu"]` ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ FAIL; a
  `LayerHandle` in `packages/shared-types` ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ FAIL. All three green again after reverting.

**P0-17 / P0-18 / P0-19 / P0-20 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· The instrumentation cluster** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â `08` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§B.4.1/ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§B.4.2/ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§B.4.5, `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§14.1, ADR-022, ADR-027 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â *added 2026-08-06*

`08` Part B's premise is that instrumentation lands **before** the subsystems it
measures, and Phase 0 is the only moment at which that is free. All four items are one
change because they share one vocabulary: the record, the phase enum and the boundary
classes are wire types in `psyclone-protocol`, generated into `packages/shared-types`, so
neither language declares its own copy of anything.

- **P0-17 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â the `FrameRecord` ring, 600 frames, in both languages.**
  `psyclone_core::perf::FrameRing` and `packages/core-bindings/src/perf/frameRing.ts`
  write the *same generated record type*. Allocated once and never resized ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â asserted on
  the backing pointer **and** the capacity across three full wraps, rather than inferred
  from a timing. ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§B.4.1's "cheap enough to leave on permanently" is now a measurement:
  `bench/frame_recorder` reports **42.5 ns for a fully instrumented frame** (ten phases,
  32 crossings, six counters), **27.3 ns** for an empty one, **2.4 ns** per crossing and
  **2.3 ns** per phase span. Against `08` B.1's P3 budget that is **0.00025% of 16.7 ms**
  ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â and the thread-local indirection costs nothing measurable (2.32 ns vs 2.41 ns direct).
  The two rings do not share memory: TypeScript owns the frame timeline because it owns
  `requestAnimationFrame`, and the core's record crosses in **one** call per frame
  (`psy_perf_frame` closes the old frame and opens the next), because a per-phase call
  would be the per-object chatter Spine Rule 3 forbids.
- **P0-18 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â one phase enum, generated.** `Phase` (ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§B.4.2's ten on-path phases plus seven
  off-path, in order) is a `#[derive(TS)]` protocol type; its declaration order *is* the
  index into `FrameRecord.phases`. `performance.mark`/`measure` are emitted **in dev
  builds only** and named exactly for the phase, so one string identifies the same work in
  a Rust `tracing` span, a DevTools timeline entry and a ring slot. The core's own phase
  spans are replayed onto Chrome's timeline from the drained record, which is what puts a
  *Rust* span next to the GC that preempted it. The marks are dev-only while the ring is
  always-on, deliberately: 17 phases ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â 120 Hz is 2 040 unbounded User Timing entries per
  second that nobody reads in production.
- **P0-19 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â the crossing counter is generated, not maintained.**
  `crates/psyclone-protocol/build.rs` scans `crates/psyclone-wasm/src/lib.rs` on every
  build that touches it and emits a manifest of every `#[wasm_bindgen]` export together
  with **whether its body routes through a counting wrapper**. `boundary_instrumentation`
  fails if any does not, naming it and the fix. **Proved by breaking it:** adding
  `pub fn psy_uninstrumented_newcomer` produced
  `08 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§B.4.5 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â 1 binding function(s) cross the boundary without counting it: -
  psy_uninstrumented_newcomer`, plus a `cargo:warning` at build time; green again on
  revert. The same manifest is emitted to TypeScript, so `countCrossing('jsWasm',
  'psy_qeury')` is a typo the suite catches, and a Vitest test asserts the manifest covers
  every function the *artifact* actually exports ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â the one failure a source scan could
  have missed. The dev-build budget assertion (32/8/4) logs and names the site rather than
  throwing, because an assertion that kills the frame hides the symptom.
- **P0-20 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â the `tracing` ring, drained into the TS logger.** A byte-bounded 4 MiB ring
  (ADR-022) filled by a custom `tracing::Subscriber`, drained on the 250 ms timer as one
  JSON batch per drain ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â one crossing, however many records. A span named for a phase
  writes a `PhaseSpan` as well as a log scope, which is ADR-022's "span names match the
  phase markers" made literal. **It survives the wasm Poison path**, which is the whole
  point: on `wasm32-unknown-unknown` a panic traps, memory is indeterminate and
  `CoreClient` latches `Poisoned`, so there is no "later" in which to drain. The panic
  hook pushes the panic record *and the whole ring* across before returning into the trap
  (`03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6.6 item 1). Asserted twice ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â natively in `log_bridge.rs`, and against the real
  artifact in `log.test.ts`, which forces the trap and finds both the pre-panic log tail
  and a `core.panic` record carrying the payload, the source location and the live
  crossing count already delivered.
- **Design notes worth recording.** (a) The ring reads **no clock**: every timestamp is
  supplied by the embedder, because ADR-032 rule 8 forbids the core reading wall time and
  `wasm32-unknown-unknown` has no `Instant`. `psyclone-wasm` installs `performance.now()`,
  which is the same clock the TypeScript recorder and User Timing use ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â that is what makes
  the merged timeline line up. (b) Every instrumentation entry point is infallible and
  re-entrancy-safe (`try_borrow_mut`, never `borrow_mut`): a harness that can panic makes
  the measurement the outage, and on wasm the outage is the document. (c) Nothing
  fallible runs while the log ring is borrowed ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â that is precisely what makes it
  drainable from inside a panic hook.
- **Two deviations, both deliberate.** ADR-022 says "a custom `Layer`";
  `tracing-subscriber` ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â the crate that defines `Layer` ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â is not a dependency and taking
  it for a registry, a filter engine and a formatter we do not use would be an ADR-025
  addition plus wasm weight. The `Subscriber` trait is in `tracing` itself and the
  behaviour ADR-022 specifies is unchanged. And ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§B.4.5's per-crossing **byte** count has
  nowhere to live in ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§B.4.1's record, so it is a session total for now ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â **OQ-08-14**.
- **The wasm size baseline moved, on purpose.** 69.2 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ 88.9 KiB gzipped (+28.5%), which
  is **2.1% of `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§13.2's 4 MB budget**. ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§B.4.1 forecloses the alternative ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â "the
  harness is not a debug build feature, because the frames that matter happen on users'
  machines" ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â and ADR-022 puts the ring in the shipped core. Re-baselined per `10` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§10.3
  with the reason recorded in `bench/wasm-size.json`; the 5% band governs everything after
  this point. Cold-start share is unmeasured and registered as **OQ-08-15**.

**P0-13 / P0-14 / P0-25 / P0-26 / P0-27 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· The platform cluster** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ADR-004, ADR-011, ADR-012, ADR-026, `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4 C07/ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§12.3/ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§13.1/ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§13.3 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â *added 2026-08-06*

The five items that made Phase 0's platform surface real rather than declared: the two
native adapters, the GPU probe, the hot-swap supervisor, and packaging.

**P0-25 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· GPU capability probe** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â `packages/gpu/src/probe.ts`, `docs/adr/ADR-004-appendix.md`

- `@psyclone/gpu` becomes a workspace package (layer 1, a leaf ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§2's cake, wired
  into `tsconfig.json`, `vitest.config.ts` and the eslint boundary table, which already
  named it).
- `probeGpu()` probes **both** backends on every machine, not "WebGPU else WebGL2":
  ADR-004's revisit condition (b) is "Linux AMD and X11 WebGPU ship enabled-by-default",
  which is only observable if the matrix records both columns everywhere.
- It reports `05` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§9.3's four-rung fallback ladder with a reason per rung, the selected
  adapter, `MAX_TEXTURE_SIZE`, how many 512ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â512 atlas pages fit across a texture edge
  (Spine A1 rule 4 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â `ATLAS_PAGE_SIZE`, never a storage `tileSize`), the **ADR-026**
  format matrix, and OQ-08-03's timestamp-query row per backend.
- **Renderability is measured, not inferred.** For WebGL2 it builds a 4ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â4 `RGBA16F` and
  `RGBA32F` framebuffer and reads `checkFramebufferStatus`; for WebGPU it creates the
  two textures on a live device inside an error scope. An extension string says what a
  driver advertises; ADR-026 needs to know what it does.
- **It never throws.** A headless runner with no GPU gets
  `{ backend: 'none', ladderStep: 'cpu', ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦ }` with both columns populated and a reason ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â
  `02` P7. Eleven Vitest cases cover the degradation path, a hung `requestAdapter`, an
  adapter that throws, and the WebGPU column against a synthetic adapter.
- **It releases what it takes.** `R4` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§3 (verified from Chromium source): 16 WebGL
  contexts per renderer, 4 in a worker, and exceeding the cap force-loses the *oldest* ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â
  so a leaked probe context breaks the compositor, not the probe. The context is dropped
  through `WEBGL_lose_context`; any `GPUDevice` is `destroy()`ed. `webglcontextlost` is
  registered with `preventDefault()` before context creation (`05` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§9.4, Khronos), and a
  loss during probing degrades the result rather than throwing.
- `pnpm probe:gpu` (`tests/e2e/probe-gpu.mjs`) bundles the probe with Vite, runs it in
  headless Chromium under each recorded configuration, and rewrites only its own
  `<!-- BEGIN PROBE: ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦ -->` block in the appendix.

**P0-26 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· `WorkerHost.reloadCore()` ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â the OQ-03-08 fallback, deliberately** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â `packages/core-bindings/src/worker/WorkerHost.ts`

- **Reload-and-reopen shipped; state-preserving swap did not, and the timebox was not
  the reason.** `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§13.1 specifies the preserving path as "serialises the open
  document through **the same `.psy` writer used for autosave**". `.psy` is Phase 4 in
  `01`, `09` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4's Phase 0 scope-out is "Tiles. Pixels of any kind", and
  `crates/psyclone-core/src/psy/` is a module stub ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â there is no document to serialise
  and nothing to serialise it with. `09` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4's risk table and OQ-03-08 both name this
  fallback in advance.
- The seam is one interface, `CoreStateSerializer`. Phase 4 supplies a `.psy`-backed
  implementation and `ReloadReport.mode` starts reading `state-preserving`; no caller
  changes. Phase 0's `unavailableStateSerializer` **refuses** rather than returning an
  empty snapshot, and the reason travels in the report.
- **The memory-epoch guard, at whole-instance granularity.** A reload with a tile lease
  outstanding is **refused** with `MemoryEpochStale`, and the instance is not touched ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â
  a refusal that had already torn the core down would be worse than no guard. Every
  lease on the outgoing instance is invalidated (`TileLeaseManager.invalidateAll()`)
  before it is dropped. This is not belt-and-braces: a fresh instance restarts
  `memory_epoch()` at **zero**, so an escaped `TileView` stamped `epoch: 0` would pass
  the per-view epoch check against the *new* heap and return plausible wrong pixels.
  `WorkerHost.generation` is the monotonic counter that survives the swap; a regression
  test asserts three consecutive instances report the same epoch and different
  generations.
- Doubles as `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6.6's poison-recovery path ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â the poisoned case forces through the
  lease guard, because a trap leaves lease bookkeeping meaningless.
- Wired into `@psyclone/ui`'s `coreConnection.ts` and subscribed by `AppShell`, so
  `09` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4's demo script item 7 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â "show it live in the About box **without the window
  reloading**" ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â is the mechanism rather than an aspiration. 15 Vitest cases against a
  real wasm build, 3 RTL cases for the no-remount property, and 8 assertions in
  `pnpm test:slice`.

**P0-13 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· napi target + `utilityProcess` host** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ADR-012, `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4 C07

- `crates/psyclone-napi`: `caps()` ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ `NativeCaps`, the version banner in both shapes,
  and `version_banner_byte_len()` / `fill_version_banner(dest)` as **the reference
  implementation of ADR-012's fill-my-buffer discipline** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â `Uint8ArraySlice` borrows
  the caller's backing store, nothing is allocated natively, and a short buffer is
  **refused, never truncated**.
- Every export routes through `guarded()` (`catch_unwind` ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ `napi::Error`). Unlike wasm
  (ADR-027) this genuinely contains: ADR-028 keeps `panic = "unwind"` for exactly these
  two adapters. `debug_force_panic()` exists so a test can assert the guarantee rather
  than assume it.
- `apps/desktop/src/main/native/`: `types.ts` (C07's `NativeCall` / `NativeCaps`),
  `NativeAddonHost.ts` (forks the child, correlates requests, fails every in-flight call
  on child exit rather than hanging), `nativeHostEntry.ts` (a **second bundle entry** in
  `electron.vite.config.ts`, launched by `utilityProcess.fork()`, never imported).
- The IPC hop costs one structured-clone copy and the comment says why rather than
  hiding it: `R4` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§3 verified that a `SharedArrayBuffer` cannot cross a process boundary
  in Electron and the transfer list takes `MessagePortMain`s. The large payloads ADR-012
  sends here belong in the *core's* memory in a renderer, so Phase 2+ hands the child a
  port and the main process is never in the data path.
- `tools/release/smoke-napi.mjs` loads the built `.node` in Node ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â Node-API is
  ABI-stable across Node and Electron, which is ADR-012's stated reason for choosing it ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â
  and asserts the caps report, the fill pair, the refusal, and the panic containment.
  Runs on the three host-native CI rows.

**P0-14 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· uniffi stub finished + `build:xcframework`** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ADR-011, `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§12.3

- **P0-14's deferred decision is now made: no `uniffi` dependency yet.** ADR-011 already
  hand-rolls the pixel path, so `uniffi` would buy ergonomics on the non-pixel half
  only; ADR-025's test is answerable (write the header by hand ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â `include/psyclone.h`
  is the proof); and `10` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§13.3 requires the hatch to *keep compiling*, which a
  `staticlib` plus a checked header satisfies with a smaller surface. The revisit
  trigger is ADR-011's own: the day the hatch is pulled and a Swift consumer exists.
- The ABI gains the same fill-my-buffer pair as the napi side ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â one shape across both
  native adapters ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â and returns `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6.6's **published status numbers**
  (`PsyErrorCode::code()`), not a parallel scheme. Eight tests, including that a refused
  fill leaves the destination untouched and zeroes `out_written`.
- `include/psyclone.h` + `include/module.modulemap`, and `xcodebuild
  -create-xcframework` now passes `-headers`. Without them the framework carries a
  static library with no declarations and `import Psyclone` fails at the Swift level.
- **`build-xcframework.sh --check` runs on every OS** and is a stage-0 CI gate: it
  compiles the crate, runs its tests, and asserts that every `#[unsafe(no_mangle)]`
  symbol appears in the header and vice versa. That check is what replaces the generator
  the no-`uniffi` decision declines, and it catches the common failure ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â a header that
  drifted from the ABI compiles on both sides and links to nothing. Proven to fail on a
  deliberately drifted header before being trusted.

**P0-27 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· Unattended packaging, three OSes, unsigned** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§13.3

- `tools/release/package.mjs` is the pipeline; `pnpm package` is still "build +
  electron-builder" (`03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§3.3) and drives it. It validates the config, forces
  `--publish never` and `CSC_IDENTITY_AUTO_DISCOVERY=false` so an unattended run cannot
  pick up a developer's keychain identity, and reports the artifacts it produced.
- `pnpm package:validate` is a stage-0 gate: three platform targets declared, signing
  explicitly off (Phase 2), `publish: null`, both ASAR integrity fuses, the napi addon
  in `files` **and** in `asarUnpack`, `.psd` registered as `rank: Alternate` (`03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4
  C04), a `maintainer` for deb/rpm, and an `executableName`.
- Six config defects found by running it rather than reading it: the binary was named
  `@psyclonedesktop`; the deb was named `@psyclone/desktop_0.1.0_amd64.deb` ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â a filename
  containing a path separator; deb/rpm failed on a missing `author` and then on a
  missing `homepage`; Electron could not associate a window with its `.desktop` entry
  without `desktopName` + `syncDesktopName`; and the napi `.node` was not shipped at all.
- **AppImage 119.1 MB, deb 93.8 MB, rpm 83.9 MB really built** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â `R4` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§8's 100ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“200 MB
  download expectation holds. A `main`-only CI job packages on all three runners.

**P0-31 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· The in-app performance HUD** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â `08` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§B.4.3, `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§14.2; `09` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4 Phase 0 exit criterion 10 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â *added 2026-08-06*

- **The task ID is new, and it was minted by the architect, not by an agent.** Exit
  criterion 10 required a perf HUD; `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§14.2 and `08` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§B.4.3 specified one; and no row
  in `09` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4's Phase 0 table owned the deliverable ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â P0-17/P0-18 own the ring and the
  markers, P0-11 owns the app-shell mount, and the HUD was in nobody's `Deliverable
  (paths)` cell. That gap is why the criterion failed with every piece of data it needed
  already in the tree. `CLAUDE.md` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§8 forbids an agent minting an ID; the ruling adds the
  row, and Phase 0 now has **31** items.
- **`packages/ui/src/perf/hud/perfHud.ts`** (410 lines) builds the HUD's DOM **once** and
  thereafter writes only `Text.nodeValue` and canvas pixels. Sections follow `08` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§B.4.3:
  Frame (120-frame sparkline, p50/p95/max, frames closed, backend), Boundary (session and
  per-frame crossings against the 32/8/4 budget, payload bytes), Memory & jobs (tile-cache
  resident/logical/budget/pinned with the COW sharing factor, job-queue depth).
- **React is never in the frame loop, and it is asserted rather than reviewed.**
  `PerfHudHost.tsx` renders one empty `<div>` and mounts the imperative HUD into it from
  an effect keyed on `perfHudOpen` ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â so React commits when the accelerator is pressed and
  at no other time. `packages/ui/test/perfHud.test.tsx` wraps the shell in a
  `React.Profiler`, proves the profiler *can* see a commit (a canary component with a
  `useSyncExternalStore` subscription), then drives **120 frames** and asserts the commit
  count is unchanged. `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§14.2's *"the HUD is an overlay canvas, not a React tree"* and
  `CLAUDE.md` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§9's *"a state update from a per-frame callback silently puts React in the
  render loop"* are the two lines this file exists to honour. The structural half is
  `eslint.config.js` and `.dependency-cruiser.cjs`: `packages/ui/src/perf/hud/**` may not
  import `react` at all.
- **It adds no instrumentation.** Every number comes from something already shipped ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â
  P0-17's `FrameRecorder` ring, P0-19's `frameCounters()`/`sessionCounters()`, P0-25's
  `probeGpu()` ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ `summarizeProbe()`. `hudSources.ts` is the only file that knows where a
  number comes from, so P1-04's `TileCache` and P1-24's scheduler replace it wholesale.
- **Nothing is allocated per frame on the draw path.** The sample buffer is allocated once
  and refilled through `forEachRecent` (`recent(n)` would allocate an array of live
  records every frame); `fillRect` is used instead of a `Path2D`; text is re-formatted on
  a 200 ms timer rather than every frame, and a row whose formatted value is unchanged is
  not written at all ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â at 120 Hz with nine rows that would be 1,080 needless style
  invalidations a second, inside the frame being measured.
- **The sparkline reads the design tokens, it does not mirror them.** `tokens.css` says
  it plainly: *"theming is a property swap with no re-render; canvas overlays and DOM
  panels read the same token values ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦ That only holds if the canvas reads these too."* A
  canvas cannot use `var(--psy-ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦)`, so `resolveSparklinePalette()` reads
  `--psy-status-ok` / `-warn` / `-error`, `--psy-border-subtle` and `--psy-accent` off the
  live computed style **once per HUD open** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â not per frame, because `getComputedStyle`
  forces a style recalculation ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â and falls back per key where a property does not resolve.
  A test swaps a token on a subtree and asserts the bar the canvas draws changes with it.
- **Two readouts name their owning task instead of printing a confident zero.** The tile
  cache has no writer until P1-04, so the HUD prints `0 B / 0 B ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â no TileCache yet
  (P1-04)`. `09` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4's own risk table calls a harness that nothing writes to "decorative";
  a zero that looks like a measurement is the same failure wearing a number.
- **The HUD drives P0-17's ring in Phase 0**, because `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§14.2 sources frame time from
  `PresentPipeline` and that is P1-22. The interval between two `requestAnimationFrame`
  callbacks is a real frame time, not a synthetic one. `driveFrameRing` is an option
  precisely so **P1-22 turns it off** the day the present pipeline takes over the ring.
- **`pnpm test:shell`** (`tests/e2e/verify-electron-shell.mjs`, 591 lines) is the
  end-to-end proof for criteria 3, 10 and 11 together: it presses `Ctrl+Alt+P` in a real
  Electron window and asserts the sparkline is a `<canvas>` **with non-transparent pixels
  in it**, that the backend readout has resolved past `probingÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦`, and that the crossing
  counters are non-zero. 31/31 on the built tree, 23/23 on the packaged binary.
  Screenshots: `mockup/dev-launch.png`, `mockup/packaged-launch.png`.

**Test harnesses**

- `cargo nextest` config with a CI profile and a serialised golden test group.
- Vitest with four projects split by environment; `10` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§8's boundary tests run against a
  real release WASM build, never a mock, and the `shared-types` project asserts the
  generated wire contract as an *artifact* ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â the drift check catches a stale file, not a
  deleted type.
- `proptest` properties P-1 (COW never aliases after a write), P-1b (an unshared write is
  in place ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â the half that costs money if it breaks) and the storage half of P-4
  (geometry is a function of the store's own `tile_size`, at all four permitted sizes),
  plus P0-30's eight fractional-index and identity properties (`prop_frac.rs`).

### Escalated ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â all three answered, none live

> **There is no open escalation in this repository.** All three are kept below as the
> audit trail of what was found, when, and what was decided ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â not as work waiting for
> anyone.

**3. ANSWERED 2026-08-06 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â the Electron main process could not resolve `@psyclone/core-bindings` at runtime, so the shell never started.** *Opened the same day by the fifth documentation pass, which launched Electron under `xvfb-run ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦ --no-sandbox` and watched the main process throw before creating a window.*

```
$ cd apps/desktop && node -e "import('@psyclone/core-bindings')"
ERR_MODULE_NOT_FOUND: Cannot find module 'ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦/packages/core-bindings/src/CoreClient.js'
  imported from 'ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦/packages/core-bindings/src/index.ts'

$ xvfb-run -a ./release/linux-unpacked/psyclone --no-sandbox
ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING for
  'ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦/app.asar/node_modules/@psyclone/core-bindings/src/index.ts'
```

`packages/core-bindings/package.json`'s `exports["."]` maps `import` and `default` to `./src/index.ts`. Vite resolves and transpiles that; the Electron **main** bundle externalised the package (`electron-vite`'s `externalizeDepsPlugin` externalises everything in `dependencies`), so at runtime **Node** resolved it, received TypeScript, and could not follow the `./CoreClient.js` specifiers inside ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â Node does not rewrite `.js` to `.ts`. Inside an asar it refuses to strip types under `node_modules` at all. `apps/desktop/src/main/native/NativeAddonHost.ts` is what pulled the package into the main graph.

**Cost while it was open:** `09` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4 exit criterion 3 failed, criterion 11 failed with it (`psy://` had never executed), `pnpm dev` and `pnpm test:e2e` did not run, `utilityProcess.fork()` was unreachable, and every packaged artefact built correctly and then died on launch. P0-08/P0-09/P0-10 carried ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¯ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¸ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â in `09` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4 because of it.

**The three candidates put to the architect.** (a) A `"node"` export condition resolving to `./dist/index.js`. (b) Stop externalising workspace packages in the `main` build, so Vite bundles `@psyclone/core-bindings` into `out/main/index.js`. (c) `rewriteRelativeImportExtensions` in `tsconfig.base.json`.

**RULING ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â (b), and the reasoning is recorded because it generalises.** `externalizeDepsPlugin` exists to externalise *third-party* `dependencies`; that is a packaging concern, and it was never meant to externalise your own monorepo. Bundling first-party workspace source into the main bundle is electron-vite's conventional treatment of workspace deps, and ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â decisively ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â it is the only one of the three that **changes no package's public consumption contract**. `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§3.3/ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§3.4 stand unamended and no other consumer is affected. (a) was rejected because a `node` export condition would commit every consumer forever to a build artifact that is currently gitignored and produced by nothing, which is a *worse* contract than the one already in place, and it would silently change what Vitest resolves. (c) was rejected because it is a TS-version-specific flag that changes the TypeScript contract for every package in the repo to fix one bundle. `externalizeDepsPlugin` is kept for genuine third-party deps, the exclusion is scoped to `@psyclone/*`, and native `.node` addons stay external.

**Implementation and the guard.** `apps/desktop/electron.vite.config.ts` reads the `@psyclone/*` entries out of `apps/desktop/package.json` at config time and passes them to `externalizeDepsPlugin({ exclude })` for **both** the main and the preload builds ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â read from disk rather than hard-coded, so adding a workspace dependency cannot silently reintroduce the defect. `tools/arch-check` asserts three properties against the **built** bundle rather than the config: no `@psyclone/*` remains external, `electron` and the `node:` built-ins are still external, and the `.node` addon is still loaded at runtime through `createRequire`.

**Two further defects were hiding behind it**, both silent-degradation shaped. (1) The sandboxed preload was emitted as **ESM**; Electron evaluates a sandboxed preload (`03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4 C10) through its own bundle and requires CommonJS, so it died with `SyntaxError: Cannot use import statement outside a module`, `contextBridge.exposeInMainWorld` never ran, and `window.psyclone` was undefined ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â which the renderer's own "running outside the Electron shell" fallback made look deliberate, taking exit criterion 11's threading-mode log with it. Now emitted as `index.cjs` (`.cjs` because the app is `"type": "module"`). (2) `pnpm dev:desktop` from the repo root had never worked: electron-vite writes a temp config module beside the cwd and imports it, and from the root that file cannot resolve `electron-vite`. Delegated to the app's own script.

**Result:** exit criteria **3**, **10** and **11** pass; P0-08/P0-09/P0-10 lose their ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¯ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¸ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â; the packaged AppImage/deb/rpm launch. Evidence: `pnpm test:shell` (31/31 on the built tree, 23/23 on the packaged binary), `mockup/dev-launch.png`, `mockup/packaged-launch.png`.

---

> **Both escalations below were answered on 2026-08-06 and are now ADRs.** Item 1 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢
> **ADR-027** (accept the Poison path; rule 1 is explicitly *partially* satisfied, and
> ADR-021's body now carries an inline warning to that effect). Item 2 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ **ADR-028**
> (`panic = "unwind"`; `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§3.4's profile corrected). Both are indexed in `08` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§A.0.1
> and in `_SPINE.md` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§9. The text is kept below unchanged as the audit trail of what was
> found and when.

**1. ADR-021 rule 1 is not satisfiable on `wasm32-unknown-unknown` with a stable
toolchain.**

`catch_unwind` cannot catch a Rust panic on that target: its precompiled `panic_unwind`
is built with the `abort` strategy, so `panic!` lowers to an `unreachable` trap.
Verified on stable 1.95.0:

```
$ RUSTFLAGS="-C panic=unwind -C target-feature=+exception-handling" \
    cargo build -p psyclone-wasm --target wasm32-unknown-unknown
error: the crate `panic_unwind` does not have the panic strategy `unwind`
```

Enabling it needs `-Z build-std`, which is nightly, and **Spine ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§5 pins Rust to stable**.
So ADR-021 rule 1 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â "no panic ever crosses the boundary ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦ leaving the tile store
intact" ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â currently holds on the native targets and not on wasm, which is the target
that actually holds the tile store.

Not routed around (CLAUDE.md ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§2). What is in place: the panic hook reports the cause
before the trap, `documentWorker.ts` converts the trap into a `Poisoned` reply, and
`CoreClient` **latches** poison so no further call touches an instance whose state is
indeterminate ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6.6's Poison class, which the architecture already specifies for
this event. The guard code stays because it is correct on every other target.

The options, for the architect: (a) accept the Poison path as the wasm answer and amend
ADR-021 to say so; (b) allow a pinned nightly with `-Z build-std -Z
build-std-features=panic_unwind` for the wasm build only, against Spine ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§5; (c) wait for
the `wasm-exceptions` panic strategy to stabilise and carry the gap until then.
Recommendation: **(a)**, with a note in ADR-021, because (b) buys a toolchain liability
for a case the Poison path already handles correctly.

**2. `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§3.4's `panic = "abort"` release profile contradicts ADR-021 rule 1.**

The workspace release profile keeps `panic = "unwind"`. Under `abort`, `catch_unwind` is
a no-op on _every_ target, which would extend problem 1 to the napi addon and the iOS
framework as well. Flagged rather than assumed correct.

### Changed ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â code and documentation (2026-08-06, sixth pass: **Phase 0 closed** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â the module-resolution ruling, P0-31, and the record reconciled)

**Code.**

- **`apps/desktop/electron.vite.config.ts`** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â `externalizeDepsPlugin({ exclude })` for
  the `main` **and** `preload` builds, with the exclusion list read out of
  `apps/desktop/package.json` at config time and filtered to `@psyclone/*`. The ruling
  and the two rejected alternatives are in the file's own header and in the **Escalated**
  section above. Preload output switched to CommonJS `index.cjs` ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â a sandboxed preload
  (`03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4 C10) cannot be ESM, and the ESM one had been failing silently.
- **`tools/arch-check`** gained three assertions against the built main bundle: no
  `@psyclone/*` external, `electron` and `node:` built-ins still external, the `.node`
  addon still loaded at runtime. The config comment is now checked rather than trusted ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â
  and the first assertion was **proven to fail** the way `09` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4 exit criterion 9 demands
  of a gate: reverting the `exclude` to a bare `externalizeDepsPlugin()` and rebuilding
  produced `arch-check: FAIL ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â the Electron main bundle still externalises a workspace
  package: @psyclone/core-bindings`, exit 1, naming the remedy. Config restored.
- **`packages/ui/src/perf/`** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â P0-31's HUD (entry above).
- **`tests/e2e/verify-electron-shell.mjs`** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â `pnpm test:shell`. Two drivers: Playwright's
  Electron driver for the built tree (which can evaluate in the main process, so it reads
  `BaseWindow` and `Menu` directly) and raw CDP over Node's built-in `WebSocket` for the
  packaged binary (which fuses `--inspect` off). Both run the same renderer assertions
  from the same expression strings. Waits are a `setTimeout` poll over `evaluate`, not
  Playwright's `waitForFunction`, whose default `raf` polling wedges under Xvfb with no
  window manager ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â the same build passed and failed on consecutive runs until that
  changed. Screenshots are taken off the X root window with ImageMagick `import`, because
  the **native menu bar is an OS widget outside the `WebContentsView`** and never appears
  in a renderer screenshot.

**Documentation.**

- **`09` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â Phase 0 is marked complete, and the two `UNVERIFIABLE` verdicts were not
  upgraded to get there.** The status block is re-run: **12 PASS ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· 0 FAIL ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· 2
  UNVERIFIABLE**, with criteria 3, 10 and 11 rewritten from the real output. A new
  subsection states what "complete" deliberately does not claim, in a table: the
  Windows/macOS builds and installers, five of six napi targets, the XCFramework's Xcode
  half, **WebGPU entirely**, and the boundary figure that needs a pinned machine. The
  work-breakdown table gains **P0-31** and the note explaining why the ID had to be minted
  by an architect; the sum moves 78 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ 80 days and the item count 30 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ 31. The ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¯ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¸ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â legend
  row is now empty. Two risk-table rows are marked as having fired or half-fired, with
  what actually happened. ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§5's day-plan preamble records a second divergence: **day 8's
  exit condition ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â "`Ctrl+Alt+P` shows a live sparkline" ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â was not met on day 8 and was
  not noticed**, because the accelerator existed and flipped a boolean.
- **`13` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6.1 rewritten from live escalation to closed audit trail**, carrying the ruling,
  both rejected alternatives with reasons, the two silent-degradation defects it was
  hiding, and the packaged-build fuse that makes Playwright hang. ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§1.1's measured
  inventory, ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§1.2's proven list, ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§1.3's per-ID table, ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4's session plan, ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6.2's
  runner-only table (new row: the shell on Windows and macOS) and ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§8's anti-patterns all
  reconciled. ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6.3's title loses "and one of them has no owner".
- **`START-HERE.md`, `README.md`, `docs/README.md`** re-stated for a complete Phase 0,
  each keeping the unverified list explicit rather than rounding it away.
- **Counts re-measured with the shell, not carried forward.** Vitest **125 passed / 11
  files** (was 111/10). TypeScript **11,132 lines across 97 files, 1,284 generated,
  9,848 hand-written** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â and the previous pass's *"1,411 generated"* was wrong and
  inconsistent with its own hand-written figure, so it is corrected rather than repeated.
  `mockup/` is **24** PNGs. Rust is unchanged at 16,326 lines: the HUD is a consumer, and
  it is all TypeScript.

### Changed ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â documentation (2026-08-06, fifth pass: **final reconciliation of the Phase 0 completion work**)

> **Partly superseded by the sixth pass above, and kept verbatim as the audit trail.** Three findings in this section were true when written and are now closed: the Electron main-process defect, exit criterion 10's ownerless perf HUD, and the 27-ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã¢â‚¬Â¦ÃƒÂ¢Ã¢â€šÂ¬Ã…â€œÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¦/3-ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¯ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¸ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â marker split. Read the sixth-pass entry for the current state; read this one for what was found and when.

Five agents worked the Phase 0 items concurrently and each appended its own record. This pass does not add work; it makes the record match the tree, and it runs every Phase 0 exit criterion instead of reasoning about it. **The earlier entries below are kept unchanged as the audit trail** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â where one of them contradicts this section, this section is later and was verified by execution.

**Every claim here was produced by running a command. Nothing was estimated.**

- **The OQ register was 9 entries behind the documents, and is now reconciled.** `docs/README.md` held **172**; extracting every `OQ-nn-nn` whose doc number matches its owning file across all fifteen numbered docs found **181**. The nine that existed only in their owning documents ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â **OQ-05-16**, **OQ-05-17** (raised by P0-22 against `05` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§1.5's INV-C6 and ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§14.6's vector slice), **OQ-08-14**, **OQ-08-15** (raised by P0-17/P0-19), **OQ-09-11**, **OQ-09-12** (raised by P0-27 and P0-13), **OQ-10-15**, **OQ-10-16**, **OQ-10-17** (raised by P0-22 against `10` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4's oracle) ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â are filed into their phase groups with the full question, why it is open and its resolution path. **Re-verified programmatically: 181 owned, 181 registered, zero missing in either direction.** Resolved count unchanged at **16**; none of the nine resolved anything. Per-doc: `00` 11 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· `01` 15 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· `02` 12 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· `03` 16 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· `04` 13 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· `05` 17 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· `06` 12 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· `07` 15 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· `08` 15 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· `09` 12 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· `10` 17 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· `12` 18 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· `14` 8.

- **All fourteen Phase 0 exit criteria were executed. `09` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4 gains a dated "Phase 0 status" block with the real result of each: 9 PASS, 3 FAIL, 2 UNVERIFIABLE.** The block carries the command, the output and, for each failure, the diagnosis. Highlights: the wasm artifact measures **88.8 KiB gzipped** against a 4 MB budget; `pnpm package` really built AppImage/deb/rpm at **119.3 / 94.0 / 84.1 MB**; the seeded-regression gate went WARN then **FAIL naming `boundary-roundtrip/submit/256` at +25.0%, 3.1ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚ÂÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢**; `pnpm test:golden` ran **455 expectations / 419 comparisons** green; the tile-size sweep emitted six rows; a deliberately re-introduced `react` import in `packages/core-bindings` failed lint by name; `build:headless`/`test:headless` and the generated `LayerId`/`FracIndex`/`LayerPosition`/`Patch` exports both hold.

- **New, and the most important finding of the pass: the Electron main process does not start, and it is a defect rather than a missing machine.** Every prior document said Electron could not be launched in this container. **It can** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â `xvfb-run -a electron --no-sandbox` runs Electron 44.0.0-alpha.9 here ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â and when it does, the main process throws **before creating any window**. Reproducible with no Electron at all:

  ```
  $ cd apps/desktop && node -e "import('@psyclone/core-bindings')"
  ERR_MODULE_NOT_FOUND: Cannot find module 'ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦/packages/core-bindings/src/CoreClient.js'
    imported from 'ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦/packages/core-bindings/src/index.ts'
  ```

  and, from the packaged app, `ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING` on the same file inside `app.asar`. **Cause:** `packages/core-bindings/package.json`'s `exports["."]` maps `import`/`default` to `./src/index.ts`; Vite resolves that, but the Electron **main** bundle externalises the package (`electron-vite`'s `externalizeDepsPlugin`), so **Node** resolves it at runtime, receives TypeScript, and cannot follow the `./CoreClient.js` specifiers ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â Node does not rewrite `.js` to `.ts`. `apps/desktop/src/main/native/NativeAddonHost.ts` is what pulls it into the main graph. The compiled JS already exists at `packages/core-bindings/dist/`; nothing points at it and `dist/` is gitignored.

  **This fails exit criterion 3, takes criterion 11 (`crossOriginIsolated` under `psy://`, which has therefore never executed) with it, and makes every packaged artefact unlaunchable.** **Not fixed here, deliberately** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â every candidate fix (a `node` export condition, un-externalising workspace packages in the main build, `rewriteRelativeImportExtensions`) changes a package's consumption contract, which `CLAUDE.md` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§8 puts in the escalate column. Recorded as the one live escalation in `13` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6.1.

- **Exit criterion 10's perf HUD does not exist, and no work item owns it.** `Ctrl/ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã¢â‚¬Â¦ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã¢â‚¬Â¹Ãƒâ€¦Ã¢â‚¬Å“+Alt+P` is wired in both `buildMenu.ts` and `AppShell.tsx` and toggles `sessionStore.perfHudOpen`; what it opens is the status-bar string `Perf HUD: open`. There is no sparkline component in the tree, no backend-name readout and no crossing counts, though `FrameRing`, `probe.ts` and `count.ts` all hold the data. **No row in `09` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4's Phase 0 table names that deliverable** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â P0-17/P0-18 own the ring and the markers, P0-11 owns the app-shell mount. Reported, not closed: task IDs come from `09`, never from an agent.

- **`09` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4's Phase 0 table is re-derived from the tree and re-marked.** All thirty rows P0-01ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦P0-30 have an implementation and **none is a `todo!()` stub** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â the workspace's only three `todo!()` macros are in `crates/psyclone-core/src/tiles/mod.rs` and each names `04` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§5.2 and **P1-01** as its owner. The marker legend is now explicit: **ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã¢â‚¬Â¦ÃƒÂ¢Ã¢â€šÂ¬Ã…â€œÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¦ = landed and exercised by something in the tree (27 rows)**, **ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¯ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¸ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â = landed and never executed (P0-08, P0-09, P0-10)**. The Electron shell, `psy://` and the native menu bar are real code that has never run, and marking them ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã¢â‚¬Â¦ÃƒÂ¢Ã¢â€šÂ¬Ã…â€œÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¦ would make the table claim something no run supports.

- **Stale claims removed across the repository.**
  - `README.md`: *"P0-25 and P0-26 are unstarted; P0-13, P0-14 and P0-27 are partial"* ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â false since 2026-08-06. Replaced with the 30/27/3 split, the 9/3/2 exit-criteria score, and the compositing oracle named in the "what exists" list it was missing from.
  - `START-HERE.md`: the "three things that will go wrong on day 1" item 3 said Electron *could not launch in the container*. Rewritten as the reproducible defect, with the one-line repro.
  - `docs/README.md`: the Phase 0 paragraph said what remains is *"four exit criteria [that] need a machine that runs Electron and a fifth [that] needs a Mac"*. Two of those are neither.
  - `13` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§1.2's *"Some handoff notes say 77 Rust testsÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦ use 60"* ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â both figures now stale; **227** across 21 binaries, **111** Vitest across 10 files.
  - `13` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§8's *"a tree with six unstarted Phase 0 items"* ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â there are none.
  - `13` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6.2's old framing (*"four exit criteria cannot be closed without a machine that runs Electron"*) is replaced by three separate sections: ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6.1 the live escalation, ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6.2 what genuinely needs a runner, ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6.3 what is specified but unbuilt. ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6.4 records the two claims that were true and are now false, including *"there is no compositing oracle"* ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â P0-22 shipped it.

- **`13-Coding-Model-Handoff.md` refreshed end to end for the real state.** Measured inventory (Rust **16,326** lines / 59 files across 8 crates; TypeScript **9,677**, of which **1,411** generated; `CLAUDE.md` 204; `CHANGELOG.md` 795). **ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4's session plan rewritten**: it used to spend sessions 2ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“6 closing Phase 0 and put Phase 1 at session 10 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â all six of those items have landed, so session 1 is orientation and **session 2 is P1-01**, with the human-only and architect-only sessions moved to where they actually block something. **Prompt B is now the primary prompt**, is self-contained, names P1-01 with its deliverable, dependency and doc ref, corrects `P1-01ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦P1-35` to the real `P1-01ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦P1-39`, and carries an explicit instruction to use `psyclone-testkit`'s oracle as the correctness reference for anything touching blend math ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â *when your kernel and the oracle disagree, your kernel is wrong until `05` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§2 says otherwise*. Prompt A now asks for all thirty Phase 0 rows and for the live escalation to be reproduced and reported rather than fixed.

- **Consistency sweep.** Every line count in `docs/README.md`, `13`, `START-HERE.md` and `CLAUDE.md` re-measured with `wc -l`. ADR range confirmed **ADR-001ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦ADR-034** with no holes (34 `## ADR-` headings in `08` Part A). **A1ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“A7** consistent in all fourteen places it appears. **G1ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“G5**: `13` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§5's gate table listed only G1ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“G4 and now carries **G5** with its "default outcome is no" and its unscheduled status, and its minor-gates pointer is corrected from ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6.5 to ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6.6. All four mockups registered in `docs/README.md`, `13` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§1.1/ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§2.1/ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§2.2 and `START-HERE.md`; 21 PNGs confirmed on disk.

- **One register entry corrected without being resolved.** `OQ-03-08`'s Phase 0 line still read *"Timebox 3 days"*. The timebox fired on 2026-08-06 and P0-26 took the sanctioned reload-and-reopen fallback, so the note now says so ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â while leaving the question **open**, because the state-preserving half genuinely still waits on the `.psy` writer in Phase 4. Marking it resolved would be a ruling, not a clerical fix.

- **`bench/history.ndjson` was created and removed.** Verifying exit criterion 5 required two gate runs against a seeded 25% regression, which appends to the append-only history. All four rows carried `"seeded": true` and no real measurement; the file was deleted rather than committed, so a fresh clone does not inherit synthetic FAIL verdicts. `bench/current.json` was cleaned with `seed-regression --clean`.

**Not done, and deliberately.** The `@psyclone/core-bindings` resolution defect is not fixed ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â it is an escalation. The perf HUD is not built and no task ID was minted for it. `OQ-03-08` is not resolved. No open question was deleted.

### Changed ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â documentation (2026-08-06, fourth pass: ADR-034 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â the selection ruling, plus a register sweep)

Architect's ruling on **OQ-03-15 / OQ-04-09**, the one genuine conflict the A7 pass left open: **split the concept ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â the committed selection mask is document data; the in-progress selection is ephemeral.**

- **`08` Part A: ADR-034 added** with the file's template. Four reasons put the committed mask in the document: PSD fidelity (*Save Selection* writes an alpha channel that persists across save/reload, and PSD fidelity is `00` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4's market wedge); a selection *is* a mask, so the document gives it COW, the LRU budget, scratch paging and `.psy` serialization with no new machinery; *Deselect* is undoable in Photoshop, so selection changes must participate in history; and R7 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4.1 item 4's rule is written for a multi-participant document ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â a Phase 7 concern whose change is **additive** (per-participant, author-keyed). The tie between two defensible designs was broken by asymmetry: moving the mask *out* later is cheaper than moving it *in*. Four rejected alternatives are recorded, including "follow R7 literally" and "keep the exception".
- **`_SPINE.md` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§9** gains the **ADR-034** index row. (No other normative change.)
- **`03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§7** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â the ephemeral-state rule now **names the in-progress selection** in its never-enters-the-document list, and the "one deliberate exception" paragraph is replaced by the committed/in-progress split. The rule now carries **no exceptions**, which is what makes it enforceable in review. ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§16's **OQ-03-15 marked resolved**; ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§17's conformance note updated.
- **`04` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§1.3 and ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§3.2** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â the committed mask is named as document data with the four reasons, and the in-progress selection is explicitly out; the `selection` field carries an inline comment saying so. ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§12's **OQ-04-09 marked resolved**.
- **`06` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§3.1** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â a new **in-progress vs committed** boundary table plus a per-tool commit-trigger table (marquee/lasso/polygonal/magnetic/wand/quick-selection/colour-range/select-and-mask/model-backed/modify/quick-mask), what crosses (one `Selection`, one command, one history entry ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â never one per `pointermove`), and `Esc` semantics before commit.
- **`14` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§5.1 item 4** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â records that this is settled and that the **Phase 7 change is additive**: the mask becomes per-participant, keyed by author, which is a widening of the same field rather than a move out of the document.
- **`_SPINE.md` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§10** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â research range `R1..R6` ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ `R1..R7`, with a row describing `R7`. **ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§8** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â document register gains `12-Design-System.md`, `13-Coding-Model-Handoff.md` and `14-Collaborative-Design-Platform.md` with their owns / must-not-duplicate columns.
- **`14` OQ-14-01 marked resolved** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â `04` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§3.1 has taken the derived-index form (authoritative `position = (parent, frac)`, `LayerTree` derived and never serialized, no `tree` key in the manifest, INV-38ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦INV-41), verified against `04` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§3.1/ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§9.3 and `07` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§9.2. Two stale claims in `14` that `04` "currently stores order as `children: Map<LayerId, LayerId[]>`" corrected.
- **Register sweep.** `docs/README.md`: all line counts refreshed with `wc -l`; ADR range ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ **ADR-001ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦ADR-034**; OQ register ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ **171 across thirteen documents, 16 resolved** (OQ-03-15, OQ-04-09, OQ-14-01 added to the resolved table, removed from the Phase 1/Phase 2 lists); a new **mockup section registering all four** HTML mockups. `13` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§1.1 inventory refreshed (docs 20,662 lines across 17 files; research 4,989 across 7) and **all four mockups registered** with a new ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§2.2 on the two skin variants. `START-HERE.md`: `A1ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“A6` ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ `A1ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“A7`, `ADR-001ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦ADR-028` ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ `ADR-001ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦ADR-034`, `G1ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“G4` ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ `G1ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“G5`, 162 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ 171 open questions, two mockups ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ four. `CLAUDE.md` and `13`: Spine line count 288 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ 332. Root `README.md`: `docs/ 00..13` ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ `00..14`, `research/ R1..R6` ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ `R1..R7`.
- **Verified programmatically, not trusted:** every `OQ-nn-nn` ID was extracted from each owning doc and diffed against `docs/README.md`'s register ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â **171 in the docs, 171 in the register, zero in either direction only.**

### Changed ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â documentation (2026-08-06, third pass: Spine A7 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â collaboration-readiness)

Architect's ruling on [`research/R7-collaborative-design-tools.md`](research/R7-collaborative-design-tools.md): **take the options, don't take the product.**

- **`_SPINE.md` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§2a gains amendment A7.** Collaborative vector design is **Phase 7, gated behind G5**, outside the current plan, and may justify no Phase 0ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“6 work. `R7` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4.1's **Tier 1 items 1ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“6 and Tier 2 items 7ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“10 are adopted now**, in Phases 0ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“4, at R7 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4.5's stated ~2ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“5% of those phases, because each improves the raster editor on its own merits. A7 enumerates all ten with their raster justification and records three explicit rejections: **no CRDT dependency**, **no commutative/OT-transformable commands**, **no Phase 7 capability built early**. A7 is flagged in ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§2a's preamble as a different kind of entry ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â an adoption ruling, not a conflict resolution.
- **`_SPINE.md` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â core IDs become **ULID/UUIDv7**, client-side, immutable, persisted; **arena indices** become a runtime accelerator only (`HashMap<Ulid, Index>`) barred from the serialized format, the plugin API, the undo log, the change feed and every external reference; **sibling order** becomes a base-95 ASCII **fractional index** with `(parent_id, frac_index)` as one atomic property. **ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§9** gains index rows for ADR-029ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦ADR-033.
- **`08` Part A: ADR-029ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦ADR-033 added**, each with R7's cost estimate, its raster-editor benefit and its cost-if-deferred. **ADR-029** stable ULID node identity ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â records that it **resolves `04` OQ-04-13** (the arena-handle question) and generalises `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§9.6's history-only ruling. **ADR-030** fractional indexing ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â cites Figma's published base-95 scheme via R7 and records the rejected alternative (`Vec<Layer>` positional ordering ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â verified as what Penpot does, and why it forces every reorder through the server). **ADR-031** hard `DocTree`/`PixelStore` separation ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â verifies against `04` what is *already* done (the split is structural, `.psy` already content-addresses tiles per ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§9.4) and what was only partial (the treeÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢pixel reference as a content hash). **ADR-032** two op layers ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â records the rejected alternative of making commands commutative or OT-transformable, with Figma's own combinatorial-explosion conclusion. **ADR-033** headless core as a build target. A new **ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§A.0.2 "Rejected for now"** note under the index carries the no-CRDT-dependency reasoning.
- **`04`** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â `LayerId` is a ULID newtype in both languages; the arena handle is renamed `LayerHandle` and demoted (ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§2.3, ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§3.5); `FracIndex`, `LayerPosition` and `LayerBase.position` added (ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§2.2, ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§3.3); `LayerTree` restated as a **derived, never-serialized** index (ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§3.1); ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§5 gains the `DocTree`/`PixelStore` framing; ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§9.2/ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§9.3 drop the redundant `tree` key, add `position` per layer, and state the three manifest rules (no pixel bytes, no arena handles, unknown keys round-trip); **INV-38ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦INV-41** added with their validation in ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§10.1; **OQ-04-13 closed**, citing ADR-029.
- **`03`** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6.3 states the four command rules (every command lowers; `apply` is pure and deterministic; targets named by id; origin tag); ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6.4 gains the five-member **`Patch`** type and `ChangeNotification.patches`; ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§9.2's `HistoryEntry` becomes `(origin, inverse patches, touched ids, blob hashes)` with `TreeDelta` retired, stated explicitly as **refining ADR-007, not overturning it**; ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§9.6 reconciled to ADR-029's names; ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§3.3 gains `build:headless` / `test:headless`; ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§7 states the ephemeral-state rule as a rule.
- **`09`** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â eight new work items continuing the existing numbering: **P0-29** (headless target + CI job), **P0-30** (identity/ordering/patch primitives in the protocol crate), **P1-36** (fractional index + rebalance), **P1-37** (command lowering + exhaustiveness test), **P1-38** (patch-stream feed + authored history entries), **P1-39** (DocTree/PixelStore separation test), **P2-41** (namespaced `meta` bag), **P2-42** (`.psy` forward-compatibility harness) ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ~22 days, ~4.5% of the Phase 0ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“2 estimate. **Phase 7** added to the ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§2 overview as gated and contributing to no total; **gate G5** added as ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6.5 with minor gates renumbered to ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6.6.
- **`00` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§5** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â collaborative design moves from unlisted into ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§5.2 **Later (gated)**, stated as an option being preserved rather than a commitment, with ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§5.3's cloud-collaboration exclusion explicitly left standing.
- **`docs/README.md`** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â doc `14` and research `R7` registered, all line counts refreshed with `wc -l`, ADR range ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ **ADR-001ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦ADR-033**, OQ register ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ **171 across thirteen documents, 13 resolved**, and an A7 summary note.
- **Cross-cutting clerical sweep:** every `A1ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“A6` reference in `docs/` and `CLAUDE.md` ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ `A1ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“A7`; `G1ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“G4` ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ `G1ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“G5` where it names the gate set.
- **One conflict recorded rather than resolved ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â `03` OQ-03-15.** R7 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§4.1 item 4 requires that selection never enter the document or the undo history; `04` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§3.2 models the committed pixel selection *as* a document field, deliberately, on R1 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§5's recommendation. Both are defensible and they are about different products. A7 does not settle it; it is registered against `04` OQ-04-09 for a joint decision at the Phase 2 gate. **Architect's call, not a clerical fix.**

### Changed ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â documentation (2026-08-06, second pass: architect rulings + consistency)

- **`12` OQ-12-13 resolved ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â light `bg-app` at the Light rung is `#BABEC4`; `12` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§10.1 was
  the bug and is corrected** (it said `neutral-100` `#E3E5E7`). Mid-valued chrome is
  correct for this product class specifically ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â Photoshop's brightness ladder tops out
  around `#B8B8B8` and does so deliberately, because chrome next to the canvas must be
  neutral *and* mid-valued or it biases tonal judgement; ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§2.6's canvas-neutrality rule
  already rejects the near-white alternative. **All downstream corrected hexes were
  computed against `#BABEC4` and stand unchanged**, re-verified in ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§3.1.
- **`12` OQ-12-17 resolved ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â four `(theme, brightness)` combinations, not eight.** The
  four rungs *are* the theme; `02` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§12.5's "all 8" double-counted them and now says four
  with `12` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§3.1 named authoritative.
- **`12` OQ-12-14 resolved ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â status tokens become rung-dependent** (new **ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§2.4.1**), like
  the `fg-*` family. One value cannot serve `#0F1113` and `#BABEC4` chrome: measured
  1.00ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“1.55:1 in each direction. Dark-rung values unchanged; the darkened values apply to
  the light rungs only. Every ratio in ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§2.4.1 computed, not estimated.
- **`12` OQ-12-15 resolved ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â light `accent` accepted at 3.05:1** (computed 3.0490, a 1.6%
  margin), conditional on ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§2.7's `contrast-check.ts` being **blocking before
  `packages/tokens` ships**. ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§2.7 requirement 5 records the condition.
- **`12` OQ-12-18 opened** by the OQ-12-14 ruling: taking the minimum over surfaces
  instead of checking `bg-panel` alone exposes `danger` `#FF645F` at **4.20:1** as text on
  `bg-control` @ Dark (the default rung) and **2.99:1** on `bg-raised` @ Dark, which fails
  even the 3:1 non-text threshold.
- **`12` OQ-12-18 resolved, same date ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â the value is corrected and no exemption is
  carried** (new **ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§2.4 finding 11**). `danger`/error is the status a user must never
  miss, the one most likely to land on `bg-raised` (dialogs, toasts, inline validation),
  and the Dark rung is the default theme ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â an exemption would have been ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§2.4.0's scope
  mistake one level deeper. Finding 2's usage restriction could not be borrowed: the
  4.20:1 failure is on `bg-control`, which is *in* scope, and 2.99:1 is a **non-text**
  (SC 1.4.11) failure that a rule about which *text* token to pick does not govern ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â a
  status dot has no fallback token. Direction is **lighter**, since the surfaces are dark:
  **`danger-500` (dark family) `#FF645F` ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ `#FF7571`**, derived as the minimum linear-light
  tint toward D65 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â finding 10's uniform scaling is unavailable because R is already
  clipped at linear 1.0 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â which moves the colour along the straight line to white in CIE
  *xy* and so **preserves dominant wavelength exactly**. **4.20 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ 4.66:1** on `bg-control`
  @ Dark and **2.99 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ 3.31:1** on `bg-raised` @ Dark; 5.35 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ 5.94:1 and 3.98 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ 4.42:1 at
  Darkest; 5.83 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ 6.47:1 on its own fill. Every one of ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§2.4.1's sixteen cells re-verified
  green. `success` (4.62:1) and `warning` (4.80:1) clear 4.5 on `bg-raised` unrestricted
  and `info` (4.42:1) is out of scope there as text under finding 2 while clearing the 3:1
  non-text floor, so **none of the other three needed the same treatment** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â measured, not
  assumed. `12` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§2.2, ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§2.4, ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§2.4.1, ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§10.1 and the ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§12 register updated; `docs/README.md`
  register now reads **12 resolved**.
- **`_SPINE.md` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§7 and `CLAUDE.md` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§2: "eleven documents" ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ "fourteen".** The set is
  `00`ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“`13` plus the Spine, `CLAUDE.md` and `START-HERE.md`. Count only; the sentence's
  meaning and the wording shared by the two files are unchanged.
- **`CLAUDE.md` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6 rule 1 amended and a ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§9 trap added.** "Every exported WASM fn wraps its
  body in `catch_unwind` ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦ leaving the tile store intact" was stated unconditionally and
  ADR-027 makes it false on `wasm32-unknown-unknown`. ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6 now states the per-target truth
  and points at `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6.6's latching Poison path; ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§9 gains a trap saying a wasm panic
  costs the user their unsaved document.
- **`_SPINE.md`: header date ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ 2026-08-06 and ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§2a's "five places" ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ six (A1ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“A6).** No other
  Spine text touched.
- **`docs/README.md`:** register rows for `13-Coding-Model-Handoff.md` (522) and
  `START-HERE.md` (75); all line counts refreshed with `wc -l`; the stale
  "ADR-001ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦ADR-026" range corrected to ADR-028; the OQ register updated to **162 across
  twelve documents, 11 resolved**; and an explicit "Phase 0 is not finished, P0-22 means
  there is no compositing oracle" paragraph at the top.
- **`13`:** doc 12's line count 582 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ 787, `CLAUDE.md` 202 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ 203, `CHANGELOG.md` 197 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ 227,
  `_SPINE.md` 286 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ 288, the OQ count 144 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ 162, `00`ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“`12` ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ `00`ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“`13`, the ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§1.1 inventory
  re-measured, and ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6.3's "two live escalations" re-framed as answered (ADR-027/ADR-028).
- **Root `README.md` and `START-HERE.md`:** Phase 0's unstarted/partial items and the
  missing P0-22 oracle stated explicitly; stale counts refreshed.
- **Rust test count verified: 60** (`cargo nextest run --workspace`, 15 binaries), not 77.
  The only surviving mention of 77 is `13` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§1.2's explicit correction note.

### Changed ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â documentation (2026-08-06)

- **`08` Part A: ADR-027 and ADR-028 added**, answering the two escalations above.
  ADR-021 rule 1 gains an inline amendment warning; `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§3.4's release profile is
  corrected to `panic = "unwind"` with an ADR-028 citation; `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6.6 gains the three
  load-bearing parts of the wasm Poison path. `_SPINE.md` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§9's ADR index gains two rows
  (index only ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â no other Spine text touched).
- **`12` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§2.4: the contrast audit is corrected and re-scoped.** The original pass audited
  the dark theme in full and the light theme **against pure white only** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â the
  `bg-control` of the *Lightest* rung, and the most forgiving surface in the light
  family. Re-running it across both themes ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â all four brightness rungs (the runtime
  engine in `mockup/psyclone-components.html`) surfaced four further classes of failure,
  including a **keyboard-accessibility defect**: `accent` (`cyan-700`) measures 1.70:1
  against `bg-app` at the Light rung against a mandatory 3:1 focus-ring minimum.
  Corrections: a dedicated **`focus-ring`** token (light `cyan-900`, worst case 5.47:1),
  a theme-dependent **`fg-inverse`** (white in the light theme ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â no single value can
  work, proven arithmetically), an **`accent-text`** role, the light accent/secondary
  ladders moved one ramp step darker, light `fg-tertiary` ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ `#474D58`, and all four light
  status hues darkened in-family. New **ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§2.7** makes the audit executable and blocking in
  CI rather than a markdown table. Five new open questions, **OQ-12-13 ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦ OQ-12-17**.
- `docs/README.md`: line counts, the ADR range (`ADR-001ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦ADR-028`), a register row for
  `12-Design-System.md`, and the consolidated OQ register (161 across twelve documents).

### Deviations from the docs, with reasons

- **`crates/psyclone-uniffi` does not take the `uniffi` dependency. Decided 2026-08-06
  by P0-14, no longer provisional.** It exposes the same surface through a plain
  `extern "C"` ABI plus a hand-written `include/psyclone.h`. `10` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§13.3's requirement is
  that the escape hatch _keeps compiling_, which this satisfies; ADR-011 already
  hand-rolls the pixel path, so `uniffi` would buy ergonomics on the non-pixel half
  only; and ADR-025's test ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â "if this package were abandoned tomorrow, what is our
  move?" ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â is answerable, which is precisely why the dependency is not worth taking
  before there is a Swift consumer. `build-xcframework.sh --check` asserts the header
  and the ABI agree, on every OS, and is a stage-0 CI gate. Revisit trigger: ADR-011's
  own ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â the day the hatch is pulled.
- **`@napi-rs/cli` was added as a root devDependency.** Not a new decision: ADR-012
  names "crate `napi` 3.12.0, **`@napi-rs/cli` 3.8.2**" and `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§3.4 lists it as build
  tooling, but nothing had installed it, so `pnpm build:napi` could not run at all.
  Installing it executes the decision rather than making one.
- **`pnpm build:napi` deviates from `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§3.3 in two ways, both forced and both now
  corrected in the doc.** `--cargo-cwd` is not an option in `@napi-rs/cli` 3.x; and
  `--no-js` is required because the generated CommonJS loader is parsed as ESM under
  `apps/desktop`'s `"type": "module"` and dies on its own `require`.
- **`pnpm package` no longer calls `electron-builder` directly.** It is a devDependency
  of `apps/desktop` and ADR-017's workspace is non-hoisted, so the root `.bin` never had
  it ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â the script would have failed on a clean clone. `tools/release/package.mjs`
  resolves it from `apps/desktop`. The definition in `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§3.3 is unchanged.
- **`packages/gpu` declines `@webgpu/types`.** TypeScript's DOM lib does not declare
  WebGPU, and ADR-025's test for a types-only package used by one file answers "declare
  the four interfaces ourselves" ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â which `probe.ts` does, structurally and with no `any`.
- **Two new root scripts, `probe:gpu` and `package:validate`.** `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§3.3's names are
  fixed and none was renamed or replaced; these are new capabilities, following
  `test:slice`'s precedent. `probe:gpu` runs P0-25's probe in a browser and updates
  `docs/adr/ADR-004-appendix.md`; `package:validate` is the config half of `package`,
  cheap enough to gate on every PR.
- **`wasm-opt` is a separate pinned step**, not wasm-pack's auto-download. `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§13.2's
  size budget is a blocking gate and an optimizer that can change under it is not a gate.
- **Root `bench/`, not `benches/`.** `10` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§10 names `bench/baseline.json`,
  `bench/history.ndjson` and `bench/noisy.toml`; the criterion sources live in
  `crates/psyclone-bench/benches/` per `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§3.2. There is no root `benches/`.
- **`CoreHandle` declares only the members Phase 0 can honour.** `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6.2's
  `openDocument`, `leaseTiles`, `subscribe`, `beginInteraction` and friends are absent
  rather than present-and-throwing: `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§6.7 makes adding a member a `minor` bump, and
  an interface that advertises what it cannot do is a lie the type system spreads.
- **`Command` carries one variant.** Same reasoning: a union whose variants all `todo!()`
  gives the UI a compiling API that lies about the core.

### Known gaps in this container

Recorded so the next agent does not mistake them for done:

- **RESOLVED 2026-08-06 (sixth pass): the Electron shell launches, in both the built
  tree and the packaged artefact.** The two entries this bullet used to carry ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â *"the
  main process throws before creating a window"* and *"`crossOriginIsolated` under
  `psy://` has never executed"* ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â are closed by the ruling in the **Escalated** section
  above. `xvfb-run -a pnpm test:shell` reports **31/31**: one `BaseWindow`, zero
  `BrowserWindow`, one `WebContentsView`, the live nine-menu `Menu` with 24 items
  disabled, the renderer on `psy://app/index.html`, `crossOriginIsolated === true`, a
  `SharedArrayBuffer` that really allocates, and `core 0.1.0 (wasm32-unknown-unknown)`
  in React over the worker topology. `-- --packaged` reports **23/23** against
  `release/linux-unpacked/psyclone`. What was true and stays true: Electron runs here
  under `xvfb-run ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦ --no-sandbox`, and the earlier "cannot launch headless" line hid a
  real defect for a day.
- **The shell is proven on Linux only.** Nothing has run `pnpm test:shell` on Windows or
  macOS, and the native menu bar is the most platform-divergent thing in it ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â macOS puts
  the app menu in the system bar with its own first-menu conventions. Run it in the same
  session as the Windows/macOS packaging jobs.
- **`pnpm package` runs here, partly, and what it produces now starts.** *Really built
  on Linux, re-measured 2026-08-06:* AppImage (119.3 MB), deb (94.0 MB), rpm (84.1 MB),
  and the macOS `.app` bundles. *Not built:* the NSIS installer needs `wine` and the DMG
  needs macOS's `sips`/`hdiutil` ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â neither is a config problem and `03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§13.3 packages
  per-OS for exactly this reason. The rpm target additionally needs `rpmbuild` on PATH,
  which a slim container lacks (GitHub's ubuntu runners carry it).
- **Driving the packaged app needs CDP, not Playwright's Electron driver.**
  `electron-builder.yml` fuses `enableNodeCliInspectArguments: false` (`03` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§13.3), so
  the packaged binary ignores `--inspect` and never prints the `Debugger listening on
  ws://` line `_electron.launch()` waits for ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â it hangs for the full launch timeout with
  no useful error. `--remote-debugging-port` is a Chromium switch and is unaffected, so
  `pnpm test:shell -- --packaged` speaks CDP to the renderer over Node's built-in
  `WebSocket`. **Do not flip the fuse to make a harness easier.**
- **`build:napi` produces a real `.node` on Linux x64 and it was exercised.**
  `tools/release/smoke-napi.mjs` loaded it in Node and confirmed `NativeCaps`, the
  fill-my-buffer pair, a refused short buffer, and ADR-021 rule 1 containment ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â a
  deliberate Rust panic returned a structured error and the process survived.
  `utilityProcess.fork()` and `NativeAddonHost`'s IPC correlation now run too: both the
  dev and the packaged shell log `native addon ready: 0.1.0 (core 0.1.0, native-linux,
  panic containment on)` from the forked child. The other five targets are compile-only
  and unverified.
- **`build:xcframework --check` passes here** (crate compiles, 8 ABI tests, header vs
  ABI symbol match ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â and the check was proven to fail on a drifted header). The Xcode
  half ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â both iOS slices, `xcodebuild -create-xcframework`, and Swift actually importing
  the modulemap ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â needs macOS and is unverified.
- **The GPU probe found no WebGPU at all.** `navigator.gpu` is `undefined` in this
  container's Chromium under every flag combination tried, so the WebGPU column of
  `docs/adr/ADR-004-appendix.md` is the probe's *absence* path, correctly exercised and
  saying nothing about WebGPU. Both recorded rows are ANGLE-over-SwiftShader. **OQ-08-03
  and OQ-08-13 remain open**; a probe run on real hardware is the only thing that closes
  them.
- **Every packaged artefact carries Electron's default icon** ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â there is no brand mark.
  Registered as **OQ-09-11**; `12` owns iconography and it blocks P2-39, not Phase 0.
- `bench/baseline.json` was recorded on an unpinned container. `10` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§10.2 mechanism 1:
  "a benchmark on a shared cloud VM measures the cloud." Re-record before the `bench` job
  becomes a required check. See `bench/CHANGELOG.md`.

