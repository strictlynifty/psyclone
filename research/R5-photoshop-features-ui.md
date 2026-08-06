I have comprehensive coverage. Here is the deliverable.

---

# Photoshop Feature-Parity Ground-Truth Inventory

**Baseline:** Adobe Photoshop (desktop) 2024–2025 (v25–v26) · Compared against Photopea (web).
**Date compiled:** 2026-08-05

## Verification legend

| Mark | Meaning |
|---|---|
| ✅ | Confirmed verbatim against a cited Adobe or Photopea page fetched during this research |
| ◐ | Stable, long-standing product behavior; Adobe's current page is JS-rendered and could not be extracted, so not re-confirmed this session |
| ⚠️ [UNVERIFIED] | Genuinely uncertain — verify against a live build before implementing |

> **Research note on sources.** Adobe migrated Photoshop help from `helpx.adobe.com/photoshop/using/*` to `helpx.adobe.com/photoshop/desktop/*`. The new template is client-rendered, so article bodies are not machine-fetchable — every `/desktop/` page returned navigation only. The surviving legacy `/using/` pages *did* return full text and are the ✅-cited ones below. Adobe's canonical shortcut PDFs (`/content/dam/help/.../photoshop-keyboard-shortcuts.pdf`, `/content/dam/help/attachments/PhotoshopCC-KBSC.pdf`) are **blocked by robots.txt**, and `web.archive.org` is **blocked by this session's egress policy**, so the master shortcut table could not be re-derived from Adobe verbatim. Photopea, by contrast, was fully extractable — including its complete internal UI string table (`photopea.com/code/dbs/DBS*.js`), which yields exact menu/tool/filter/blend-mode naming.

---

## 1. Complete Tool Inventory

Toolbar order top-to-bottom. Tools sharing a shortcut cycle with **Shift + letter**; **Alt/Option-click** the tool icon also cycles nested tools. ◐

| # | Group (default shortcut) | Nested tools | What it does | Key options-bar controls |
|---|---|---|---|---|
| 1 | **Move** `V` | Move | Moves selected layers/selection contents | Auto-Select (Layer\|Group), Show Transform Controls, 6 align buttons, 6 distribute buttons, 3D mode (legacy) |
| | | Artboard | Creates/resizes artboards; artboards are always top-level | Size preset dropdown, W/H, Add-artboard `+` handles |
| 2 | **Rectangular Marquee** `M` | Rectangular Marquee | Rectangular selection; Shift = square ✅ | New / Add / Subtract / Intersect ✅, Feather, Anti-alias (off for rect), Style: **Normal / Fixed Ratio / Fixed Size** ✅, Select and Mask… |
| | | Elliptical Marquee | Elliptical selection; Shift = circle ✅ | same + Anti-alias enabled |
| | | Single Row Marquee | 1-pixel-high horizontal selection ✅ | mode buttons only |
| | | Single Column Marquee | 1-pixel-wide vertical selection ✅ | mode buttons only |
| 3 | **Lasso** `L` | Lasso | Freehand selection | mode, Feather, Anti-alias, Select and Mask… |
| | | Polygonal Lasso | Straight-segment selection; double-click/Enter closes | same |
| | | Magnetic Lasso | Edge-snapping selection | + Width, Contrast, Frequency, Pen Pressure toggle |
| 4 | **Object Selection** `W` | Object Selection | AI-detects and selects a hovered/marqueed object | mode, Object Finder (+refresh, Show All Objects), Mode: Rectangle\|Lasso, Sample All Layers, Hard Edge, Select Subject, Select and Mask… |
| | | Quick Selection | Brush-based grow-to-edge selection | New/Add/Subtract, brush picker (size/hardness/spacing), Angle, Sample All Layers, Enhance Edge, Select Subject |
| | | Magic Wand | Selects by color similarity | mode, **Tolerance**, Anti-alias, **Contiguous**, Sample All Layers, Sample Size, Select Subject |
| 5 | **Crop** `C` | Crop | Non-destructive canvas crop with rotate/straighten | Ratio preset, W×H×Res, Straighten, Overlay (Rule of Thirds/Grid/Diagonal/Triangle/Golden Ratio/Golden Spiral), Settings gear (Use Classic Mode, Auto Center Preview, Show Cropped Area, Enable Crop Shield), **Delete Cropped Pixels**, Content-Aware |
| | | Perspective Crop | Crops + corrects perspective via 4 corner handles | W/H/Res, Front Image, Clear, Show Grid |
| | | Slice | Draws export slices | Style: Normal/Fixed Ratio/Fixed Size, Slices From Guides |
| | | Slice Select | Selects/moves/resizes/divides slices | stacking-order buttons, Promote, Divide, Align/Distribute, Hide Auto Slices, Set Slice Options |
| 6 | **Frame** `K` | Frame | Creates a rectangular or elliptical placeholder frame that auto-masks placed content | Rectangular / Elliptical frame toggle |
| 7 | **Eyedropper** `I` | Eyedropper | Samples foreground color | **Sample Size** (Point → 101×101 Average), **Sample** (All Layers / Current Layer / Current & Below…), **Show Sampling Ring** |
| | | 3D Material Eyedropper | Samples a 3D material — **removed with 3D features** ◐ | — |
| | | Color Sampler | Places up to 10 persistent readouts shown in Info panel | Sample Size, Clear All |
| | | Ruler | Measures distance/angle; Straighten Layer | Y/X, W/H, A, L1/L2, Use Measurement Scale, Straighten Layer, Clear |
| | | Note | Attaches a text annotation (Notes panel) | Author, Color, Clear All |
| | | Count | Manual/auto counting with numbered markers | Count group, Color, Marker Size, Label Size, Clear |
| 8 | **Spot Healing Brush** `J` | Spot Healing Brush | Heals a daub using surrounding content; no source needed | brush picker, Mode, **Type: Content-Aware / Create Texture / Proximity Match**, Sample All Layers, Diffusion |
| | | Healing Brush | Alt-set source, clones then blends texture/lighting into target | brush picker, Mode, **Source: Sampled/Pattern**, **Aligned**, Sample, Diffusion |
| | | Patch | Selection-based heal; drag selection to source | **Patch: Normal / Content-Aware**, Source/Destination, Transparent, Use Pattern, (Structure, Color when Content-Aware), Diffusion |
| | | Content-Aware Move | Moves/extends an object and fills the origin | **Mode: Move / Extend**, Structure, Color, Sample All Layers, Transform On Drop |
| | | Red Eye | Removes red-eye | Pupil Size, Darken Amount |
| | | **Remove Tool** (v25+) | Brush over an object to erase it with AI fill ◐ | Brush size, Remove after each stroke, Sample All Layers, Generative-AI toggle |
| 9 | **Brush** `B` | Brush | Soft-edged strokes in foreground color ✅ | Brush preset picker, Brush Settings toggle, **Mode**, **Opacity**, **Flow**, **Airbrush**, Smoothing (+options), Angle, Symmetry, pressure-for-opacity & pressure-for-size toggles ✅ |
| | | Pencil | Hard-edged, aliased strokes ✅ | same minus Flow/Airbrush, plus **Auto Erase** ✅ |
| | | Color Replacement | Paints foreground color over sampled target color, preserving texture | Mode (Hue/Saturation/Color/Luminosity), Sampling (Continuous/Once/Background Swatch), Limits, Tolerance, Anti-alias |
| | | Mixer Brush | Wet-media painting that mixes canvas + reservoir colors | Load/Clean well, Auto-load, Auto-clean, preset combos, **Wet / Load / Mix / Flow**, Sample All Layers |
| 10 | **Clone Stamp** `S` | Clone Stamp | Alt-set source, paints exact pixel copies ✅ (Photopea confirms Alt-set-source ✅) | brush, Mode, Opacity, Flow, Airbrush, **Aligned**, Sample, Clone Source panel toggle |
| | | Pattern Stamp | Paints with a pattern | brush, Mode, Opacity, Flow, pattern picker, Aligned, **Impressionist** |
| 11 | **History Brush** `Y` | History Brush | Paints back from a chosen History state/snapshot | brush, Mode, Opacity, Flow, Airbrush |
| | | Art History Brush | Stylized strokes derived from a history state | brush, Mode, Opacity, **Style**, **Area**, **Tolerance** |
| 12 | **Eraser** `E` | Eraser | Erases to transparency (or background color on Background layer) ✅ | **Mode: Brush / Pencil / Block**, Opacity, Flow, Airbrush, **Erase to History** |
| | | Background Eraser | Erases sampled color to transparency, protecting edges | brush, **Sampling: Continuous/Once/Background Swatch**, **Limits: Discontiguous/Contiguous/Find Edges**, Tolerance, **Protect Foreground Color** |
| | | Magic Eraser | One-click erase of similar-colored region | Tolerance, Anti-alias, Contiguous, Sample All Layers, Opacity |
| 13 | **Gradient** `G` | Gradient | Draws a color gradient | gradient picker/editor, **Linear / Radial / Angle / Reflected / Diamond**, Mode, Opacity, **Reverse**, **Dither**, **Transparency**, Method (Perceptual/Linear/Classic), *(v25+ on-canvas live gradient with editable stops)* ◐ |
| | | Paint Bucket | Fills contiguous similar-color region | **Fill: Foreground / Pattern**, Mode, Opacity, Tolerance, Anti-alias, Contiguous, All Layers |
| | | 3D Material Drop | **Removed with 3D features** ◐ | — |
| 14 | **Blur** *(no default shortcut)* ◐ | Blur | Softens pixels under the stroke ✅ | brush, Mode, **Strength**, Sample All Layers ✅ |
| | | Sharpen | Increases local contrast ✅ | same + **Protect Detail** |
| | | Smudge | Smears color as if dragging wet paint ✅ | brush, Mode, Strength, Sample All Layers, **Finger Painting** |
| 15 | **Dodge** `O` | Dodge | Lightens ✅ | brush, **Range: Shadows/Midtones/Highlights** ✅, **Exposure** ✅, Airbrush, **Protect Tones** |
| | | Burn | Darkens ✅ | same |
| | | Sponge | Saturates / desaturates ✅ | brush, **Mode: Desaturate/Saturate**, **Flow**, Airbrush, **Vibrance** |
| 16 | **Pen** `P` | Pen | Draws precise Bézier paths/shapes | **Path / Shape / Pixels** mode, fill/stroke (Shape mode), path-op booleans, alignment, arrange, **Auto Add/Delete**, **Rubber Band** (gear) |
| | | Freeform Pen | Draws a path by freehand dragging | + **Magnetic** toggle, Curve Fit |
| | | Curvature Pen | Click points; curve is inferred and editable | Path/Shape mode, fill/stroke |
| | | Add Anchor Point | Adds a point to an existing path | — |
| | | Delete Anchor Point | Removes a point | — |
| | | Convert Point | Toggles smooth ↔ corner anchor; drags handles independently | — |
| 17 | **Horizontal Type** `T` | Horizontal Type | Point / paragraph / on-path type, horizontal | Orientation toggle, font family, style, size, anti-alias (None/Sharp/Crisp/Strong/Smooth), align, color, **Warp Text**, Character & Paragraph panel toggle, 3D (legacy), commit ✓ / cancel ⊘ |
| | | Vertical Type | Vertical writing mode | same |
| | | Vertical Type Mask | Produces a *selection* shaped like vertical type | same (no color) |
| | | Horizontal Type Mask | Produces a selection shaped like horizontal type | same |
| 18 | **Path Selection** `A` | Path Selection (black arrow) | Selects/moves whole paths & shapes | Select: Active Layer / All Layers, fill/stroke, path operations (Combine/Subtract/Intersect/Exclude/Merge Components), align, arrange, Constrain Path Dragging |
| | | Direct Selection (white arrow) | Selects/moves individual anchors & handles | same subset |
| 19 | **Rectangle** `U` | Rectangle | Live shape; corner-radius aware | **Path/Shape/Pixels**, Fill, Stroke (color, width, **Caps/Corners/Dashes** options), W/H, path ops, align, arrange, corner radii, **Align Edges** |
| | | Ellipse | Ellipse/circle live shape | same |
| | | Triangle *(v22+)* | Triangle live shape with corner radius | same |
| | | Polygon | N-sided polygon / star | + Sides, gear: Radius, Smooth Corners, **Star**, Indent Sides By, Smooth Indents |
| | | Line | Straight line drawn as a shape/path | + Weight, gear: Arrowheads (Start/End, Width, Length, Concavity) |
| | | Custom Shape | Places a shape from the Shapes library | + Shape picker, Defined Proportions/Size, From Center |
| 20 | **Hand** `H` | Hand | Pans the view ✅ (Photopea confirms spacebar temp-switch ✅) | Scroll All Windows, 100%, Fit Screen, Fill Screen |
| | | Rotate View `R` | Rotates the canvas view only (non-destructive) ✅ | Rotation Angle dial, **Reset View** ✅, Rotate All Windows |
| 21 | **Zoom** `Z` | Zoom | Zooms in/out; Alt inverts ✅ | +/− toggle, Resize Windows to Fit, Zoom All Windows, **Scrubby Zoom**, 100%, Fit Screen, Fill Screen |

**Toolbar footer controls** ◐

| Control | Shortcut | Notes |
|---|---|---|
| Edit Toolbar (`…` overflow) | — | Opens **Customize Toolbar**: two lists, *Toolbar* and *Extra Tools*; drag between them; **Restore Defaults** ✅ ([kb/bringing-back-tools](https://helpx.adobe.com/photoshop/kb/bringing-back-tools.html)) |
| Foreground / Background swatches | `X` swap, `D` defaults ✅ | Photopea uses the identical `X`/`D` pair ✅ |
| Quick Mask Mode | `Q` | Toggles selection ↔ editable red overlay ✅ (Photopea identical ✅) |
| Screen Mode | `F` cycles | Standard → Full Screen w/ Menu Bar → Full Screen |

---

## 2. Complete Menu Inventory

`…` = opens a **modal dialog**. Photoshop's menus are user-customizable (show/hide + color-code) via **Edit > Menus** or **Window > Workspace > Keyboard Shortcuts & Menus**; hidden items are revealed temporarily with Ctrl/⌘-click ✅ ([panels-menus](https://helpx.adobe.com/photoshop/using/panels-menus.html)).

### File ◐
| Command | Modal | Notes |
|---|---|---|
| New… | ✅ | Preset browser (Photo/Print/Art&Illustration/Web/Mobile/Film&Video), incl. **Artboards** checkbox |
| Open… / Browse in Bridge… / Open as Smart Object… / Open Recent ▸ | ✅ / — | |
| Close / Close All / Close Others / Close and Go to Bridge | — | |
| Save / Save a Copy… / Save As… | ✅ | |
| Revert (F12) | — | |
| Invite to Edit… / Share for Review… / Share… | ✅ | Cloud documents |
| Export ▸ | ✅ | Quick Export as PNG · Export As… · Export Preferences… · Save for Web (Legacy)… · Artboards to Files… · Artboards to PDF… · Export Layers to Files… · Layer Comps to Files/PDF… · Color Lookup Tables… · Data Sets as Files… · Paths to Illustrator… · Render Video… · Zoomify… |
| Generate ▸ Image Assets | — | toggle |
| Search Adobe Stock… / Place Embedded… / Place Linked… | ✅ | |
| Package… | ✅ | |
| Automate ▸ | ✅ | Batch… · PDF Presentation… · Create Droplet… · Crop and Straighten Photos · Contact Sheet II… · Conditional Mode Change… · Fit Image… · Lens Correction… · Merge to HDR Pro… · Photomerge… |
| Scripts ▸ | mixed | Image Processor… · Delete All Empty Layers · Flatten All Layer Effects · Flatten All Masks · Script Events Manager… · Load Files into Stack… · Load Multiple DICOM Files… · Statistics… · Browse… |
| Import ▸ | ✅ | Variable Data Sets… · Video Frames to Layers… · Notes… · WIA Support… |
| Import from iPhone or iPad ▸ (macOS) | — | Take Photo / Scan Documents / Add Sketch |
| File Info… | ✅ | XMP metadata |
| Version History | — | cloud docs |
| Print… / Print One Copy | ✅ / — | |
| Exit / Quit | — | |

### Edit ◐
| Command | Modal | Notes |
|---|---|---|
| Undo *(state)* / Redo / Toggle Last State | — | |
| Fade… | ✅ | Only valid immediately after a filter/adjustment/tool |
| Cut / Copy / Copy Merged / Paste / Paste Special ▸ (Paste in Place, Paste Into, Paste Outside) / Clear | — | |
| Search (Ctrl/⌘+F) | ✅ | Unified discovery panel |
| Check Spelling… / Find and Replace Text… | ✅ | Type |
| Fill… | ✅ | Contents: Foreground/Background/Color…/Content-Aware/Pattern/History/Black/50% Gray/White; Blending Mode, Opacity, Preserve Transparency |
| Stroke… | ✅ | Width, Color, Location (Inside/Center/Outside), Blending |
| Content-Aware Fill… | ✅ | Task-space workspace |
| Content-Aware Scale | modal state | Protect (alpha), Protect Skin Tones, Amount |
| Puppet Warp | modal state | Mode, Density, Expansion, Show Mesh, Pin Depth, Rotate |
| Perspective Warp | modal state | Layout ↔ Warp |
| Free Transform (Ctrl/⌘+T) | modal state | see §8 |
| Transform ▸ | mixed | Again · Scale · Rotate · Skew · Distort · Perspective · Warp · Split Warp Horizontally/Vertically/Crosswise · Remove Warp Split · Rotate 180° · Rotate 90° CW · Rotate 90° CCW · Flip Horizontal · Flip Vertical |
| Auto-Align Layers… / Auto-Blend Layers… | ✅ | |
| Sky Replacement… | ✅ | |
| Define Brush Preset… / Define Pattern… / Define Custom Shape… | ✅ | |
| Purge ▸ | — | Undo · Clipboard · Histories · Video Cache · All |
| Adobe PDF Presets… / Presets ▸ (Preset Manager…, Migrate Presets, Export/Import Presets…) | ✅ | |
| Remote Connections… | ✅ | |
| Color Settings… (Shift+Ctrl/⌘+K) | ✅ | |
| Assign Profile… / Convert to Profile… | ✅ | |
| **Keyboard Shortcuts…** (Alt+Shift+Ctrl/⌘+K) | ✅ | Set menu; **Shortcuts For:** Application Menus / Panel Menus / Tools / Taskspaces ✅; conflict warnings; **Export to HTML** ✅ ([customizing-keyboard-shortcuts](https://helpx.adobe.com/photoshop/using/customizing-keyboard-shortcuts.html)) |
| **Menus…** (Alt+Shift+Ctrl/⌘+M) | ✅ | Show/hide + color-code menu items ✅ |
| Toolbar… | ✅ | Customize Toolbar ✅ |
| Preferences ▸ | ✅ | General · Interface · Workspace · Tools · History & Content Credentials · File Handling · Export · Performance · Scratch Disks · **Cursors** · Transparency & Gamut · Units & Rulers · **Guides, Grid & Slices** · Plug-ins · Type · 3D (legacy) · Enhanced Controls · Technology Previews · Camera Raw… |

### Image ◐
| Command | Modal | Notes |
|---|---|---|
| Mode ▸ | mixed | Bitmap · Grayscale · Duotone · Indexed Color · RGB Color · CMYK Color · Lab Color · Multichannel ‖ 8/16/32 Bits/Channel ‖ Color Table… |
| **Adjustments ▸** | mostly ✅ | see §5 |
| Auto Tone (Shift+Ctrl/⌘+L) / Auto Contrast (Alt+Shift+Ctrl/⌘+L) / Auto Color (Shift+Ctrl/⌘+B) | — | |
| Image Size… (Alt+Ctrl/⌘+I) | ✅ | W/H/Resolution, Resample method (Automatic, Preserve Details 1.0/2.0, Bicubic Smoother/Sharper/Automatic, Nearest Neighbor, Bilinear), Fit To presets |
| Canvas Size… (Alt+Ctrl/⌘+C) | ✅ | W/H, **Relative**, **Anchor** 3×3 grid, Canvas extension color |
| Image Rotation ▸ | mixed | 180° · 90° CW · 90° CCW · Arbitrary… · Flip Canvas Horizontal · Flip Canvas Vertical |
| Crop / Trim… / Reveal All | — / ✅ / — | Trim: Transparent Pixels, Top Left Pixel Color, Bottom Right Pixel Color |
| Duplicate… / Apply Image… / Calculations… | ✅ | |
| Variables ▸ (Define…, Data Sets…) / Apply Data Set… | ✅ | |
| Trap… | ✅ | CMYK only |
| Analysis ▸ | mixed | Set Measurement Scale ▸ · Select Data Points ▸ · Record Measurements · Ruler Tool · Count Tool · Place Scale Marker… |

### Layer ◐
| Command | Modal | Notes |
|---|---|---|
| New ▸ | ✅ | Layer… · Background from Layer · Group… · Group from Layers… · Artboard… · Artboard from Group/Layers… · Layer Via Copy (Ctrl/⌘+J) · Layer Via Cut (Shift+Ctrl/⌘+J) |
| Copy CSS / Copy SVG / Duplicate Layer… / Delete ▸ (Layer, Hidden Layers) | ✅ | |
| Quick Export as PNG / Export As… | ✅ | |
| Rename Layer… / Layer Style ▸ | ✅ | Blending Options… + all 10 effects (§7) · Copy/Paste/Clear Layer Style · Global Light… · Create Layer · Hide All Effects · Scale Effects… |
| Smart Filter ▸ | — | Disable/Enable · Delete Filter Mask · Disable Filter Mask · Clear Smart Filters |
| **New Fill Layer ▸** | ✅ | Solid Color… · Gradient… · Pattern… |
| **New Adjustment Layer ▸** | ✅ | see §5 |
| Layer Content Options… | ✅ | |
| Layer Mask ▸ | mixed | Reveal All · Hide All · Reveal Selection · Hide Selection · From Transparency · Delete · Apply · Enable/Disable · Unlink/Link |
| Vector Mask ▸ | — | Reveal All · Hide All · Current Path · Delete · Enable/Disable · Unlink/Link |
| Create Clipping Mask (Alt+Ctrl/⌘+G) | — | |
| Smart Objects ▸ | mixed | Convert to Smart Object · Convert to Layers · New Smart Object via Copy · Reveal in Explorer/Finder · Update Modified Content · Update All Modified Content · Edit Contents · Reset Transform · Relink to File… · Relink to Library Graphic · Replace Contents… · Export Contents… · Convert to Linked… · Embed Linked · Embed All Linked · **Stack Mode ▸** (None, Entropy, Kurtosis, Maximum, Mean, Median, Minimum, Range, Skewness, Standard Deviation, Summation, Variance) |
| Video Layers ▸ / Rasterize ▸ | mixed | Rasterize: Type · Shape · Fill Content · Vector Mask · Smart Object · Video · 3D · Layer · All Layers |
| New Layer Based Slice | — | |
| Group Layers (Ctrl/⌘+G) / Ungroup (Shift+Ctrl/⌘+G) / Hide Layers | — | |
| Arrange ▸ | — | Bring to Front (Shift+Ctrl/⌘+]) · Bring Forward (Ctrl/⌘+]) · Send Backward (Ctrl/⌘+[) · Send to Back (Shift+Ctrl/⌘+[) · Reverse |
| Combine Shapes ▸ / Align ▸ / Distribute ▸ | — | |
| Lock Layers… (Ctrl/⌘+/) | ✅ | |
| Link Layers / Select Linked Layers | — | |
| Merge Down (Ctrl/⌘+E) / Merge Visible (Shift+Ctrl/⌘+E) / Flatten Image | — | |
| Matting ▸ | ✅ | Color Decontaminate… · Defringe… · Remove Black Matte · Remove White Matte |

### Type ◐
Panels ▸ (Character, Paragraph, Glyphs, Character Styles, Paragraph Styles) · Anti-Alias ▸ (None/Sharp/Crisp/Strong/Smooth/Windows LCD/Windows) · Orientation ▸ · OpenType ▸ (Standard/Discretionary Ligatures, Swash, Oldstyle, Stylistic Alternates, Titling Alternates, Ordinals, Fractions) · Extrude to 3D *(legacy)* · Create Work Path · Convert to Shape · Rasterize Type Layer · Convert to Paragraph/Point Text · Warp Text… ✅ · Match Font… ✅ · Font Preview Size ▸ · Language Options ▸ · Update All Text Layers · Replace All Missing Fonts · Resolve Missing Fonts · Paste Lorem Ipsum · Load Default Type Styles / Save Default Type Styles

### Select ◐
All (Ctrl/⌘+A) · Deselect (Ctrl/⌘+D) · Reselect (Shift+Ctrl/⌘+D) · Inverse (Shift+Ctrl/⌘+I) · All Layers (Alt+Ctrl/⌘+A) · Deselect Layers · Find Layers · Isolate Layers · **Color Range…** ✅ · **Focus Area…** ✅ · **Subject** · **Sky** · **Select and Mask…** ✅ (Alt+Ctrl/⌘+R) · Modify ▸ (Border…, Smooth…, Expand…, Contract…, Feather… — all ✅) · Grow · Similar · Transform Selection · Edit in Quick Mask Mode · Load Selection… ✅ · Save Selection… ✅ · New 3D Extrusion *(legacy)*

### Filter ◐ — see §5

### 3D ⚠️
Adobe **discontinued Photoshop's 3D features beginning with v22.5 (2021)**; the 3D menu, 3D panel and 3D workspace are absent from current builds. Adobe's FAQ lives at [helpx.adobe.com/photoshop/kb/3d-faq.html](https://helpx.adobe.com/photoshop/kb/3d-faq.html), which now redirects to Substance 3D Viewer content — and **Substance 3D Viewer itself was discontinued as of October 16, 2025** ✅. **Do not implement a 3D menu for parity with a current build.** ⚠️ [UNVERIFIED — exact removal version]

### View ◐
Proof Setup ▸ · Proof Colors (Ctrl/⌘+Y) · Gamut Warning (Shift+Ctrl/⌘+Y) · Pixel Aspect Ratio ▸ · Pixel Aspect Ratio Correction · 32-bit Preview Options… · Zoom In / Zoom Out / Fit on Screen (Ctrl/⌘+0) / Fit Layer(s) on Screen / Fit Artboard on Screen / 100% (Ctrl/⌘+1) / 200% / Print Size · Flip Horizontal · Screen Mode ▸ · **Extras** (Ctrl/⌘+H) ✅ · **Show ▸** (Layer Edges, Selection Edges, Target Path, Grid, Guides, Canvas Guides, Artboard Guides, **Smart Guides**, Slices, Notes, Pixel Grid, Brush Preview, Mesh, Edit Pins, Count, Show All / Show None, Show Extras Options…) · Rulers (Ctrl/⌘+R) · **Snap** (Shift+Ctrl/⌘+;) ✅ · **Snap To ▸ — Guides, Grid, Layer, Slices, Document Bounds, All, None** ✅ · Lock Guides · Clear Guides / Clear Selected Artboard Guides / Clear Canvas Guides · New Guide… · New Guide Layout… · Guides From Shape · Lock Slices · Clear Slices · Pattern Preview · Trim Away ▸

### Plugins ◐
Manage Plugins… · Browse Plugins… · Plugins Panel · *(installed plugin entries appended)*. Replaced the legacy **Filter > Browse Filters Online** / Window > Extensions path.

### Window ◐ — see §3

### Help ◐
Photoshop Help… (F1) · Photoshop Tutorials · What's New · About Photoshop… · About Plug-in ▸ · System Info… · Manage My Account… · Sign In/Out · Updates… · Photoshop Online · Legal Notices…

---

## 3. Panels

### Window menu — complete panel list ◐

Non-panel items first: **Arrange ▸** (Cascade, Tile, Float in Window, Float All in Windows, Consolidate All to Tabs, Match Zoom/Location/Rotation/All, New Window for *doc*, Minimize, Bring All to Front) · **Workspace ▸** (Essentials, 3D *(legacy)*, Graphic and Web, Motion, Painting, Photography, Reset *X*, New Workspace…, Delete Workspace…, Keyboard Shortcuts & Menus…, Lock Workspace) · Find Extensions on Exchange · Extensions (legacy) ▸ · Application Frame *(macOS)* · Options · Tools · Contextual Task Bar.

| Panel | Purpose |
|---|---|
| 3D | **Removed** with 3D features ⚠️ |
| Actions | Record/play automation |
| Adjustments | One-click adjustment-layer creation |
| Brush Settings | Full brush-engine parameters |
| Brushes | Brush preset library (groups) |
| Channels | Color/alpha/spot channels |
| Character / Character Styles | Type formatting + named styles |
| Clone Source | Up to 5 clone sources with offset/scale/rotate |
| Color | Foreground/background mixers |
| Comments | Cloud-document review comments |
| Glyphs | Insert glyphs/alternates |
| Gradients | Gradient preset library |
| Histogram | Tonal distribution |
| History | Undo states + snapshots |
| Info | Cursor readouts, color samplers, doc info |
| Layer Comps | Saved Layers-panel snapshots ✅ |
| **Layers** | Layer stack — see below |
| Learn | In-app tutorials ⚠️ (removed in recent builds) |
| Libraries | CC Libraries assets |
| Measurement Log | Analysis measurements |
| Navigator | Thumbnail + proxy view rectangle + zoom slider |
| Notes | Note-tool annotations |
| Paragraph / Paragraph Styles | Paragraph formatting + named styles |
| Paths | Work path, saved paths, vector masks |
| Patterns | Pattern preset library |
| Properties | Context-sensitive (layer/mask/adjustment/shape/type/artboard) |
| Shapes | Custom-shape library |
| Styles | Layer-style presets |
| Swatches | Color swatch groups |
| Timeline | Video timeline / frame animation |
| Tool Presets | Saved tool configurations ✅ |
| Version History | Cloud-document versions |

### 3.1 Layers panel — exhaustive ◐

**Header — filter bar (top row)**

| Element | Options |
|---|---|
| **Filter Type** dropdown | **Kind** · **Name** · **Effect** · **Mode** · **Attribute** · **Color** · **Smart Object** · **Selected** · **Artboard** |
| Kind icon row *(shown when Kind selected)* | Pixel · Adjustment · Type · Shape · Smart Object — multi-toggle |
| Contextual control | *Name* → text field · *Effect* → effect-name dropdown · *Mode* → blend-mode dropdown · *Attribute* → Visible/Not Visible, Locked/Unlocked, Empty, Linked, Clipped, Masked (Layer/Vector), Effects, Advanced Blending · *Color* → label color · *Smart Object* → Linked/Embedded/Modified/Missing |
| **Filter on/off** toggle | Red switch at far right; disables filtering without clearing criteria |

**Header — second row**

| Element | Notes |
|---|---|
| **Blend Mode** dropdown | 27 modes in 6 groups; group default for a **layer group is Pass Through** ✅ |
| **Opacity** | 0–100%, scrubby-slider label + pop-up slider ✅ |

**Header — third row: Lock**

| Lock | Effect |
|---|---|
| Lock transparent pixels | Paint only where pixels already exist |
| Lock image pixels | No painting/editing at all |
| Lock position | No move/transform |
| Prevent auto-nesting into/out of artboards & frames | Artboard-specific |
| **Lock all** | All of the above |
| **Fill** | Affects pixels only, **not layer effects** ✅ (distinct from Opacity) |

**Row anatomy (left → right)**

1. **Color label** stripe (context menu: None, Red, Orange, Yellow, Green, Blue, Violet, Gray)
2. **Eye icon** — visibility. *Alt/Option-click* = solo this layer; drag down the column to toggle many
3. **Layer thumbnail** — Ctrl/⌘-click loads transparency as selection ✅ (identical in Photopea ✅); double-click opens Layer Style, or edits Smart Object contents / fill-layer parameters
4. **Link chain** between content and mask thumbnails — click to unlink (mask moves independently) ✅
5. **Layer mask thumbnail** — Shift-click disable, Alt/Option-click view mask grayscale ✅, Alt+Shift-click red-overlay view ✅
6. **Vector mask thumbnail** (may coexist with a raster mask)
7. **Layer name** — double-click to rename
8. **Lock indicator** (padlock)
9. **Smart Object badge** (bottom-right of thumbnail) ✅ / clipping-mask down-arrow / **fx** badge
10. **Disclosure triangle** — expands the effects sub-list; each effect has its **own eye icon** ✅, plus a master "Effects" row

**Bottom button row**

| Button | Action |
|---|---|
| Link layers | Links/unlinks selected layers |
| **fx** — Add a layer style | Menu of Blending Options + 10 effects |
| Add layer mask | Alt/Option-click = Hide All |
| Create new fill or adjustment layer | Full fill + adjustment list |
| Create a new group | Alt/Option-click = New Group dialog |
| Create a new layer | Alt/Option-click = New Layer dialog; Ctrl/⌘-click = insert *below* current |
| Delete layer | Alt/Option-click skips the confirm prompt |

**Row context menu** (right-click a layer row) ◐: Blending Options… · Edit Adjustment · Copy CSS / Copy SVG · Duplicate Layer… · Delete Layer · Group from Layers… · Quick Export as PNG · Export As… · Artboard from Layers… · Frame from Layers · Convert to Smart Object · Rasterize Layer · Rasterize Layer Style · Enable/Disable Layer Mask · Enable/Disable Vector Mask · Create/Release Clipping Mask · Link/Select Linked Layers · Copy/Paste/Clear Layer Style · Merge Down · Merge Visible · Flatten Image · No Color/Red/…/Gray

**Thumbnail context menu:** Select Pixels · Layer Mask Options… · Small/Medium/Large/No Thumbnail · Clip Thumbnails to Layer Bounds / Document Bounds

**Mask-thumbnail context menu:** Disable/Delete/Apply Layer Mask · Add Mask To Selection · Subtract Mask From Selection · Intersect Mask With Selection · Mask Options…

**Panel menu:** New Layer… · Copy CSS/SVG · Duplicate Layer(s)… · Delete Layer / Delete Hidden Layers · Quick Export as PNG · Export As… · New Group / New Group from Layers… · Collapse All Groups · New Artboard… / Artboard from Group/Layers… · Frame from Layers · Convert to Frame · Lock Layers… · Link Layers · Select Linked Layers · Merge Down / Merge Visible / Flatten Image · Animation Options ▸ · **Panel Options…** (thumbnail size, thumbnail contents, Use Default Masks on Fill Layers, Expand New Effects, Add "copy" to Copied Layers)

### 3.2 Other important panels ◐

| Panel | Contents & controls |
|---|---|
| **Properties** | Contextual. *Adjustment layer*: that adjustment's controls + clip-to-layer, view-previous, reset, toggle-visibility, delete. *Mask*: **Density**, **Feather** ✅ (Photopea matches ✅), Refine ▸ Color Range / Invert / Select and Mask, Load-as-selection, Apply, Enable/Disable, Delete. *Pixel layer*: Transform (X/Y/W/H/angle), Align/Distribute, Quick Actions (Remove Background, Select Subject), Appearance (opacity/blend/fill). *Shape*: fill, stroke + caps/corners/dashes, W/H, corner radii, path ops. *Type*: font, size, leading, tracking, color, alignment, Convert to Frame. *Artboard*: preset, W/H, background color. *Document*: canvas size, resolution, mode, color profile |
| **History** | Linear state list, snapshots at top, source-for-history-brush column; buttons: Create new document from current state, Create new snapshot, Delete. Panel menu → **History Options** (Automatically Create First Snapshot, Automatically Create New Snapshot When Saving, **Allow Non-Linear History**, Show New Snapshot Dialog by Default, Make Layer Visibility Changes Undoable). Depth set in Preferences > History & Content Credentials (default 50) ◐ |
| **Channels** | Composite + per-component channels + spot + alpha. Eye toggles, Ctrl/⌘-click = load as selection, buttons: Load channel as selection, Save selection as channel, Create new channel, Delete channel. Panel menu: New/Duplicate/Delete Channel, New Spot Channel…, Merge Spot Channel, Channel Options…, Split Channels, Merge Channels…, Panel Options |
| **Paths** | Work Path + saved paths + vector-mask entries. Buttons: Fill path with foreground, Stroke path with brush, Load path as selection, Make work path from selection, Add layer mask, Create new path, Delete. Panel menu: New/Duplicate/Delete/Make Work Path…, Make Selection…, Fill Path…, Stroke Path…, Clipping Path…, Define Custom Shape, Panel Options |
| **Adjustments** | Icon grid creating adjustment layers; **presets browser** (v23+) grouped by adjustment type. Presets exist for Levels, Curves, Exposure, Hue/Saturation, Black & White, Channel Mixer, Selective Color ✅ |
| **Color** | Modes: Hue Cube, Brightness Cube, Color Wheel, Color Ramp, Grayscale/RGB/HSB/CMYK/Lab Sliders, Web Color Sliders; foreground/background swatches; out-of-gamut & non-web-safe warnings |
| **Swatches** | Groups/folders, drag-to-reorder, buttons: New group, New swatch, Delete. Panel menu: New Swatch…, Small/Large Thumbnail/List, Preset Manager, legacy libraries (ANSI, TRUMATCH, PANTONE…) |
| **Brushes** | Brush preset groups; New brush, New group, Delete. Panel menu: brush libraries, Convert to Default Brush |
| **Brush Settings** | Left checklist: **Brush Tip Shape, Shape Dynamics, Scattering, Texture, Dual Brush, Color Dynamics, Transfer, Brush Pose, Noise, Wet Edges, Build-up, Smoothing, Protect Texture**. Core: Size, Flip X/Y, **Angle, Roundness, Hardness, Spacing** ✅. Live stroke preview at bottom ✅ |
| **Character** | Font family/style, size, leading, kerning (Metrics/Optical), tracking, vertical & horizontal scale, baseline shift, color, faux bold/italic, All Caps, Small Caps, Superscript, Subscript, Underline, Strikethrough, language, anti-alias method |
| **Paragraph** | 7 alignment/justification buttons, left/right/first-line indent, space before/after, hyphenate, Justification…, Hyphenation…, composer (Every-line / Single-line), Roman Hanging Punctuation |
| **Info** | Two color readouts (configurable modes), X/Y position, W/H, up to 4 color samplers, document status, dynamic tool hints. Panel Options… configures readouts/status |
| **Navigator** | Proxy thumbnail with red view box, zoom % field, zoom-out/in buttons, zoom slider |
| **Actions** | Action sets → actions → steps; toggle-item-on/off column, modal-control (dialog) column; buttons: Stop, Record, Play, New set, New action, Delete. Panel menu: Button Mode, Insert Menu Item…, Insert Stop…, Insert Path, Insert Conditional…, Action Options…, Playback Options…, Load/Replace/Save/Reset Actions |
| **Libraries** | CC Libraries: colors, gradients, character/paragraph styles, layer styles, graphics, brushes, Adobe Stock; filter, view toggles, collaborate/share |
| **Styles** | Layer-style presets in groups; click to apply to active layer; New style, Delete |
| **Gradients / Patterns / Shapes** | Preset libraries with groups; drag onto canvas — dragging a **gradient** or **pattern** onto a layer creates a **fill layer** ◐ |
| **Histogram** | Compact/Expanded/All Channels view; Channel selector (RGB/R/G/B/Luminosity/Colors); Source (Entire Image/Selected Layer/Adjustment Composite); statistics (Mean, Std Dev, Median, Pixels, Level, Count, Percentile, Cache Level); uncached-refresh warning |
| **Timeline** | Two modes: **Create Video Timeline** / **Create Frame Animation**. Video: per-layer tracks with keyframable Position/Opacity/Style, audio track, transitions, work area, Render Video. Frame: frame thumbnails, per-frame delay, looping (Once/3/Forever), tween, convert-to-video-timeline |
| **Notes** | Note text, author, previous/next, delete |
| **Clone Source** | 5 source slots, Show Overlay (+Opacity, Clipped, Auto Hide, Invert), Offset X/Y, W/H scale, rotation angle, Reset, Lock Frame, Frame Offset |
| **Comments** | Cloud-document review threads: pin comments to canvas, reply, resolve, filter |
| **Tool Presets** | Saved tool configurations; **Current Tool Only** checkbox ✅ (Photopea has the same option ✅); accessible from the leftmost **tool preset picker** in the options bar ✅ |

---

## 4. Keyboard Shortcuts

**Modifier mapping:** Windows `Ctrl` → macOS `⌘`; Windows `Alt` → macOS `Option ⌥`; Windows right-click → macOS `Control`-click ✅. Below, `Ctrl/⌘` and `Alt/⌥` denote the pair.

**Customization** ✅: **Edit > Keyboard Shortcuts** (or Window > Workspace > Keyboard Shortcuts & Menus). Sets are switchable/savable; **Shortcuts For:** Application Menus · Panel Menus · Tools · Taskspaces. Conflicts are flagged; the whole set can be **exported to HTML** ([customizing-keyboard-shortcuts](https://helpx.adobe.com/photoshop/using/customizing-keyboard-shortcuts.html)).

### 4.1 Tools ◐

| Tool group | Key | | Tool group | Key |
|---|---|---|---|---|
| Move / Artboard | `V` | | Clone Stamp / Pattern Stamp | `S` |
| Marquee (Rect/Elliptical) | `M` | | History Brush / Art History | `Y` |
| Lasso family | `L` | | Eraser family | `E` |
| Object Sel / Quick Sel / Magic Wand | `W` | | Gradient / Paint Bucket | `G` |
| Crop / Perspective Crop / Slice / Slice Select | `C` | | Blur / Sharpen / Smudge | *(none by default)* |
| Frame | `K` | | Dodge / Burn / Sponge | `O` |
| Eyedropper / Color Sampler / Ruler / Note / Count | `I` | | Pen family | `P` |
| Spot Healing / Healing / Patch / CA-Move / Red Eye | `J` | | Type family | `T` |
| Brush / Pencil / Color Repl. / Mixer | `B` | | Path Sel / Direct Sel | `A` |
| Shape tools | `U` | | Hand | `H` |
| Rotate View | `R` | | Zoom | `Z` |
| Default fg/bg colors | `D` ✅ | | Swap fg/bg | `X` ✅ |
| Quick Mask toggle | `Q` | | Cycle screen modes | `F` |
| Cycle tools in a group | `Shift`+letter | | Cycle nested tools | `Alt/⌥`-click tool ✅ |
| Toggle all panels | `Tab` ✅ | | Toggle panels but keep toolbar | `Shift`+`Tab` |

> ⚠️ Single-column marquee, single-row marquee, and the individual pen sub-tools have **no independent default key** — reach them via `Shift`+group key or the flyout. Photoshop's **Blur/Sharpen/Smudge have no default shortcut**; note that *Photoshop Elements* assigns `R` to that group and `O` to Sponge/Dodge/Burn ✅ ([Elements tool keys](https://helpx.adobe.com/photoshop-elements/desktop/keyboard-shortcuts/keys-selecting-tools.html)) — **do not copy Elements' mapping into a Photoshop-parity spec.**

### 4.2 View, zoom, navigation ◐

| Action | Windows | macOS |
|---|---|---|
| Zoom In / Zoom Out | `Ctrl` `+` / `Ctrl` `-` ✅ | `⌘` `+` / `⌘` `-` ✅ |
| Fit on Screen | `Ctrl+0` ✅ | `⌘+0` ✅ |
| 100% (Actual Pixels) | `Ctrl+1` | `⌘+1` |
| Fit Layer(s) on Screen | `Alt+Ctrl+0` | `⌥⌘+0` |
| Temporary Hand (pan) | hold `Space` ✅ | hold `Space` ✅ |
| Temporary Zoom In | `Ctrl+Space`+drag ✅ | `⌘+Space` ⚠️ (conflicts with Spotlight) |
| Temporary Zoom Out | `Alt+Space` | `⌥+Space` |
| Scrubby zoom | drag with Zoom tool | same |
| Zoom with wheel | `Alt`+wheel ✅ | `⌥`+wheel ✅ |
| Scroll vertically / horizontally | wheel / `Ctrl`+wheel ✅ | wheel / `⌘`+wheel ✅ |
| Rulers | `Ctrl+R` ✅ | `⌘+R` ✅ |
| Show/Hide **Extras** | `Ctrl+H` | `⌘+H` ⚠️ (macOS may claim Hide App — Photoshop prompts on first use) |
| Guides | `Ctrl+;` | `⌘+;` |
| Grid | `Ctrl+'` | `⌘+'` |
| **Snap** toggle | `Shift+Ctrl+;` | `⇧⌘+;` |
| Lock Guides | `Alt+Ctrl+;` | `⌥⌘+;` |
| Target Path | `Shift+Ctrl+H` | `⇧⌘+H` |
| Proof Colors / Gamut Warning | `Ctrl+Y` / `Shift+Ctrl+Y` | `⌘+Y` / `⇧⌘+Y` |
| Cycle screen modes | `F` | `F` |
| Cycle open documents | `Ctrl+Tab` | `⌃+Tab` |

### 4.3 Selection ◐

| Action | Windows | macOS |
|---|---|---|
| Select All / Deselect / Reselect / Inverse | `Ctrl+A` ✅ / `Ctrl+D` ✅ / `Shift+Ctrl+D` / `Shift+Ctrl+I` ✅ | `⌘+A` / `⌘+D` / `⇧⌘+D` / `⇧⌘+I` ✅ |
| Add to / Subtract from / Intersect | `Shift`-drag / `Alt`-drag / `Shift+Alt`-drag | `⇧`-drag / `⌥`-drag / `⇧⌥`-drag |
| Constrain to square/circle | `Shift`-drag ✅ | `⇧`-drag ✅ |
| Draw from center | `Alt`-drag ✅ | `⌥`-drag ✅ |
| Reposition marquee while drawing | hold `Space` ✅ | hold `Space` ✅ |
| Load layer transparency as selection | `Ctrl`-click thumbnail ✅ | `⌘`-click ✅ |
| Add / subtract / intersect loaded selection | `Ctrl+Shift`-click / `Ctrl+Alt`-click / `Ctrl+Alt+Shift`-click | `⌘⇧` / `⌘⌥` / `⌘⌥⇧`-click |
| Feather… | `Shift+F6` | `⇧F6` |
| Select and Mask… | `Alt+Ctrl+R` | `⌥⌘+R` |
| Quick Mask toggle | `Q` | `Q` |
| Move selection *marquee* 1px / 10px | arrows / `Shift`+arrows (selection tool active) | same |

### 4.4 Layers ◐

| Action | Windows | macOS |
|---|---|---|
| New Layer (dialog) | `Shift+Ctrl+N` | `⇧⌘+N` |
| New Layer (no dialog) | `Alt+Shift+Ctrl+N` ✅ | `⌥⇧⌘+N` ✅ |
| Layer Via Copy / Via Cut | `Ctrl+J` ✅ / `Shift+Ctrl+J` | `⌘+J` ✅ / `⇧⌘+J` |
| Group / Ungroup | `Ctrl+G` ✅ / `Shift+Ctrl+G` | `⌘+G` ✅ / `⇧⌘+G` |
| Create Clipping Mask | `Alt+Ctrl+G` ✅ | `⌥⌘+G` ✅ |
| Merge Down / Merge Visible | `Ctrl+E` ✅ / `Shift+Ctrl+E` | `⌘+E` ✅ / `⇧⌘+E` |
| **Stamp Visible** (merged copy to new layer) | `Alt+Shift+Ctrl+E` | `⌥⇧⌘+E` |
| Copy Merged | `Shift+Ctrl+C` | `⇧⌘+C` |
| Bring to Front / Forward / Backward / to Back | `Shift+Ctrl+]` / `Ctrl+]` / `Ctrl+[` / `Shift+Ctrl+[` | `⇧⌘+]` / `⌘+]` / `⌘+[` / `⇧⌘+[` |
| Lock Layers… | `Ctrl+/` ✅ | `⌘+/` ✅ |
| Select layer above / below | `Alt+]` / `Alt+[` | `⌥+]` / `⌥+[` |
| Select all layers | `Alt+Ctrl+A` | `⌥⌘+A` |
| Solo layer visibility | `Alt`-click eye | `⌥`-click eye |
| View mask as grayscale | `Alt`-click mask thumb ✅ | `⌥`-click ✅ |
| Toggle mask as red overlay | `Alt+Shift`-click mask thumb ✅ | `⌥⇧`-click ✅ |
| Disable/enable mask | `Shift`-click mask thumb ✅ | `⇧`-click ✅ |

### 4.5 Editing & transform ◐

| Action | Windows | macOS |
|---|---|---|
| Undo / Redo (modern) | `Ctrl+Z` ✅ / `Shift+Ctrl+Z` ✅ | `⌘+Z` / `⇧⌘+Z` ✅ |
| Step Backward / Forward (legacy toggle) | `Alt+Ctrl+Z` / `Shift+Ctrl+Z` ✅ | `⌥⌘+Z` / `⇧⌘+Z` ✅ |
| Free Transform | `Ctrl+T` | `⌘+T` |
| Free Transform **duplicate** | `Alt+Ctrl+T` | `⌥⌘+T` |
| Transform Again | `Shift+Ctrl+T` | `⇧⌘+T` |
| Transform Again + duplicate | `Alt+Shift+Ctrl+T` | `⌥⇧⌘+T` |
| Commit transform / cancel | `Enter` ✅ / `Esc` ✅ | `Return` / `Esc` ✅ |
| Fill with foreground / background | `Alt+Backspace` / `Ctrl+Backspace` | `⌥+Delete` / `⌘+Delete` |
| Fill… dialog | `Shift+F5` | `⇧F5` |
| Content-Aware Fill on a selection | `Shift+Backspace` → choose | `⇧+Delete` |
| Image Size / Canvas Size | `Alt+Ctrl+I` / `Alt+Ctrl+C` | `⌥⌘+I` / `⌥⌘+C` |
| Levels / Curves / Hue-Sat / Color Balance / B&W | `Ctrl+L` ✅ / `Ctrl+M` ✅ / `Ctrl+U` ✅ / `Ctrl+B` / `Alt+Shift+Ctrl+B` | `⌘+L` / `⌘+M` / `⌘+U` / `⌘+B` / `⌥⇧⌘+B` |
| Desaturate / Invert | `Shift+Ctrl+U` / `Ctrl+I` | `⇧⌘+U` / `⌘+I` |
| Auto Tone / Auto Contrast / Auto Color | `Shift+Ctrl+L` / `Alt+Shift+Ctrl+L` / `Shift+Ctrl+B` | `⇧⌘+L` / `⌥⇧⌘+L` / `⇧⌘+B` |
| Last Filter (repeat) / with dialog | `Ctrl+F` ⚠️ *(now Search in v22+; use `Alt+Ctrl+F`)* / `Alt+Ctrl+F` | `⌘+F` ⚠️ / `⌥⌘+F` |
| Move layer 1px / 10px | arrows / `Shift`+arrows ✅ | same ✅ |
| Temporary Move tool | hold `Ctrl` ✅ | hold `⌘` ✅ |
| Temporary Auto-Select (Move tool) | hold `Ctrl` ✅ | hold `⌘` ✅ |

### 4.6 Brush size, hardness, flow ◐

| Action | Windows | macOS |
|---|---|---|
| Decrease / increase brush size | `[` / `]` | `[` / `]` |
| Decrease / increase hardness (25% steps) | `Shift+[` / `Shift+]` | `⇧[` / `⇧]` |
| Resize brush on canvas | `Alt`+right-click-drag horizontally | `Ctrl+⌥`-drag horizontally |
| Change hardness on canvas | `Alt`+right-click-drag vertically | `Ctrl+⌥`-drag vertically |
| Previous / next brush preset | `,` / `.` | `,` / `.` |
| First / last brush preset | `Shift+,` / `Shift+.` | `⇧,` / `⇧.` |
| **Opacity** (painting tool active) | `1`…`0` → 10%…100%; type two digits fast (e.g. `4``5` = 45%) | same |
| **Flow** (painting tool active) | `Shift`+`1`…`0` | same |
| **Layer opacity** (non-painting tool, e.g. Move) | `1`…`0` | same |
| Airbrush toggle | `Shift+Alt+P` | `⇧⌥P` |
| Eyedropper while painting | hold `Alt` | hold `⌥` |
| Straight line between clicks | `Shift`-click | `⇧`-click |
| Constrain to horizontal/vertical | hold `Shift` while dragging | same |
| Erase to History (Eraser) | hold `Alt` | hold `⌥` |
| Set clone source | `Alt`-click ✅ | `⌥`-click ✅ |

### 4.7 Blend-mode cycling ◐

`Shift` + `+` / `Shift` + `-` steps forward/backward through the blend-mode list. Direct assignment uses **`Shift+Alt+<letter>`** (macOS `⇧⌥<letter>`). If a painting tool is active this sets the *tool's* mode; otherwise it sets the *layer's* mode.

| Mode | Key | Mode | Key | Mode | Key |
|---|---|---|---|---|---|
| Normal | `Shift+Alt+N` | Overlay | `Shift+Alt+O` | Difference | `Shift+Alt+E` |
| Dissolve | `Shift+Alt+I` | Soft Light | `Shift+Alt+F` | Exclusion | `Shift+Alt+X` |
| Darken | `Shift+Alt+K` | Hard Light | `Shift+Alt+H` | Hue | `Shift+Alt+U` |
| **Multiply** | `Shift+Alt+M` | Vivid Light | `Shift+Alt+V` | Saturation | `Shift+Alt+T` |
| Color Burn | `Shift+Alt+B` | Linear Light | `Shift+Alt+J` | Color | `Shift+Alt+C` |
| Linear Burn | `Shift+Alt+A` | Pin Light | `Shift+Alt+Z` | Luminosity | `Shift+Alt+Y` |
| Lighten | `Shift+Alt+G` | Hard Mix | `Shift+Alt+L` | Behind *(brush only)* | `Shift+Alt+Q` |
| **Screen** | `Shift+Alt+S` | | | Clear *(brush only)* | `Shift+Alt+R` |
| Color Dodge | `Shift+Alt+D` | Linear Dodge (Add) | `Shift+Alt+W` | Pass Through *(groups)* | `Shift+Alt+P` ⚠️ |

> ⚠️ **Darker Color** and **Lighter Color** have **no default letter shortcut**. `Shift+Alt+P` collides with the Airbrush toggle when a painting tool is active. Verify both against a live build.

### 4.8 Complete blend-mode list & groups ◐

| Group | Modes |
|---|---|
| Normal | Normal, Dissolve |
| Darken | Darken, Multiply, Color Burn, Linear Burn, Darker Color |
| Lighten | Lighten, Screen, Color Dodge, Linear Dodge (Add), Lighter Color |
| Contrast | Overlay, Soft Light, Hard Light, Vivid Light, Linear Light, Pin Light, Hard Mix |
| Comparative | Difference, Exclusion, Subtract, Divide |
| Component (HSL) | Hue, Saturation, Color, Luminosity |
| Group-only | **Pass Through** (layer-group default) ✅ |
| Brush-only extras | Behind, Clear |

**Constraint** ✅: *"For Lab images, the Color Dodge, Color Burn, Darken, Lighten, Difference, Exclusion, Subtract, and Divide modes are unavailable."* ([layer-opacity-blending](https://helpx.adobe.com/photoshop/using/layer-opacity-blending.html))

---

## 5. Adjustments & Filters

### 5.1 Image > Adjustments — full list, with adjustment-layer availability

**Layer?** ✅Y = also available as a non-destructive **adjustment layer** (Layer > New Adjustment Layer / Adjustments panel). ✗ = **destructive only**.

| # | Adjustment | Adj. layer? | Notes |
|---|---|---|---|
| 1 | Brightness/Contrast | ✅ Y | **Use Legacy** checkbox |
| 2 | Levels… (`Ctrl/⌘+L`) | ✅ Y ✅ | Presets available ✅ |
| 3 | Curves… (`Ctrl/⌘+M`) | ✅ Y ✅ | Presets ✅ |
| 4 | Exposure… | ✅ Y ✅ | Exposure/Offset/Gamma; presets ✅ |
| 5 | Vibrance… | ✅ Y ✅ | Vibrance + Saturation |
| 6 | Hue/Saturation… (`Ctrl/⌘+U`) | ✅ Y ✅ | Colorize; presets ✅ |
| 7 | Color Balance… (`Ctrl/⌘+B`) | ✅ Y ✅ | Shadows/Midtones/Highlights, Preserve Luminosity |
| 8 | Black & White… | ✅ Y ✅ | 6 color sliders + Tint; presets ✅ |
| 9 | Photo Filter… | ✅ Y ✅ | Filter/Color, Density, Preserve Luminosity |
| 10 | Channel Mixer… | ✅ Y ✅ | Presets ✅ |
| 11 | Color Lookup… | ✅ Y | 3DLUT / Abstract / Device Link |
| 12 | Invert (`Ctrl/⌘+I`) | ✅ Y | no parameters |
| 13 | Posterize… | ✅ Y | Levels |
| 14 | Threshold… | ✅ Y | Threshold Level |
| 15 | Gradient Map… | ✅ Y | gradient + Dither + Reverse |
| 16 | Selective Color… | ✅ Y ✅ | Relative/Absolute; presets ✅ |
| 17 | Shadows/Highlights… | ✗ | Destructive — but works as a **Smart Filter** on a Smart Object |
| 18 | HDR Toning… | ✗ | Requires flattened image |
| 19 | Desaturate (`Shift+Ctrl/⌘+U`) | ✗ | |
| 20 | Match Color… | ✗ ✅ | Source-image-driven |
| 21 | Replace Color… | ✗ ✅ | Fuzziness + hue/sat/light |
| 22 | Equalize | ✗ | |
| 23 | Auto Tone / Auto Contrast / Auto Color | ✗ | Also top-level Image menu items |
| — | **Solid Color / Gradient / Pattern** | ✅ Y | **Fill layers**, not adjustments (Layer > New Fill Layer) ✅ |

> Adjustment layers additionally support: a **layer mask** (auto-created), a **vector mask**, blend mode + opacity, **clip to layer below**, and reordering — none of which the destructive `Image > Adjustments` path offers.

### 5.2 Filter menu — top level ◐

| Entry | Modal | Notes |
|---|---|---|
| Last Filter (`Alt+Ctrl/⌘+F`) | — | repeats with same settings |
| Convert for Smart Filters | — | converts layer → Smart Object |
| **Neural Filters…** | ✅ | Cloud/AI: Skin Smoothing, Smart Portrait, Makeup Transfer, Landscape Mixer, Color Transfer, Colorize, Style Transfer, Harmonization, Depth Blur, JPEG Artifacts Removal, Photo Restoration, Super Zoom, Depth Blur ⚠️ *(roster changes frequently)* |
| **Filter Gallery…** | ✅ | stackable multi-filter browser |
| Adaptive Wide Angle… | ✅ | |
| Camera Raw Filter… (`Shift+Ctrl/⌘+A`) | ✅ | |
| Lens Correction… (`Shift+Ctrl/⌘+R`) | ✅ | |
| **Liquify…** (`Shift+Ctrl/⌘+X`) | ✅ | Forward Warp, Reconstruct, Smooth, Twirl Clockwise, Pucker, Bloat, Push Left, Freeze Mask, Thaw Mask, Face tool; Face-Aware Liquify |
| **Vanishing Point…** (`Alt+Ctrl/⌘+V`) | ✅ | perspective planes + clone/paste |
| Blur ▸ / Blur Gallery ▸ / Distort ▸ / Noise ▸ / Pixelate ▸ / Render ▸ / Sharpen ▸ / Stylize ▸ / Video ▸ / Other ▸ | ✅ | see below |

### 5.3 Full filter inventory ✅

All rows below are **verbatim from Adobe's own filter reference** ([filter-effects-reference](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html)) unless marked. **Every filter here is destructive by default, but any of them can be applied non-destructively as a Smart Filter to a Smart Object** — with the documented exceptions noted in §7.

| Category | Filters |
|---|---|
| **Filter Gallery → Artistic** ✅ | Colored Pencil, Cutout, Dry Brush, Film Grain, Fresco, Neon Glow, Paint Daubs, Palette Knife, Plastic Wrap, Poster Edges, Rough Pastels, Smudge Stick, Sponge, Underpainting, Watercolor |
| **Filter Gallery → Brush Strokes** ✅ | Accented Edges, Angled Strokes, Crosshatch, Dark Strokes, Ink Outlines, Spatter, Sprayed Strokes, Sumi-e |
| **Filter Gallery → Distort** ✅ | Diffuse Glow, Glass, Ocean Ripple |
| **Filter Gallery → Sketch** ✅ | Bas Relief, Chalk & Charcoal, Charcoal, Chrome, Conté Crayon, Graphic Pen, Halftone Pattern, Note Paper, Photocopy, Plaster, Reticulation, Stamp, Torn Edges, Water Paper |
| **Filter Gallery → Stylize** ✅ | Glowing Edges |
| **Filter Gallery → Texture** ✅ | Craquelure, Grain, Mosaic Tiles, Patchwork, Stained Glass, Texturizer |
| **Blur** ✅ | Average, Blur, Blur More, Box Blur, Gaussian Blur, Lens Blur, Motion Blur, Radial Blur, Shape Blur, Smart Blur, Surface Blur |
| **Blur Gallery** ✅ | Field Blur, Iris Blur, Tilt-Shift, Path Blur, Spin Blur |
| **Distort** ✅ | Displace, Pinch, Polar Coordinates, Ripple, Shear, Spherize, Twirl, Wave, ZigZag *(Diffuse Glow, Glass, Ocean Ripple live in the Gallery)* |
| **Noise** ✅ | Add Noise, Despeckle, Dust & Scratches, Median, Reduce Noise |
| **Pixelate** ✅ | Color Halftone, Crystallize, Facet, Fragment, Mezzotint, Mosaic, Pointillize |
| **Render** ✅ | Flame, Picture Frame, Tree, Clouds, Difference Clouds, Fibers, Lens Flare, Lighting Effects |
| **Sharpen** ✅ | Sharpen, Sharpen Edges, Sharpen More, Smart Sharpen, Unsharp Mask |
| **Stylize** ✅ | Diffuse, Emboss, Extrude, Find Edges, Oil Paint, Solarize, Tiles, Trace Contour, Wind |
| **Video** ✅ | De-Interlace, NTSC Colors |
| **Other** ✅ | Custom, High Pass, HSB/HSL, Maximum, Minimum, Offset |

> **Photoshop-vs-Photopea filter naming diff (from Photopea's own string table ✅):** Photopea's *Distort* group adds **Kaleidoscope**; its *Other* group adds **Repeat, Color to Alpha, Particles, Normal Map**; its *Render* group has **Flame** but no *Picture Frame / Tree / Lighting Effects*; its *Stylize* omits **Tiles**; it has no **Video** category, no **Lighting Effects**, and no **Neural Filters**.

---

## 6. Photopea Comparison

Sources: [photopea.com/learn](https://www.photopea.com/learn/) (all 47 doc pages fetched ✅) plus Photopea's shipped UI string table at `photopea.com/code/dbs/DBS*.js` ✅, which enumerates every menu item, tool, filter and blend mode in the product.

### 6.1 Parity summary

| Area | Photopea status | Detail |
|---|---|---|
| PSD fidelity | **Strong** ✅ | PSD is Photopea's native format; every opened file (PNG, JPG, **Sketch**, AI, PDF, CDR, XCF, XD, Figma) is converted to PSD ✅ |
| Layers, groups, drag-reorder | ✅ Full | Same visibility/blend/opacity/lock model; locks: **Transparency, Pixels, Position, All** ✅ |
| Blend modes | ✅ **All 27 + Pass Through + Add** ✅ | String table confirms identical naming through *Divide* and the HSL group ✅ |
| Layer styles | ✅ **All 10** ✅ | Drop Shadow, Inner Shadow, Outer Glow, Inner Glow, Bevel and Emboss, Color/Gradient/Pattern Overlay, Satin, Stroke ✅ — plus Blending Options and **.ASL import/export** ✅ |
| Adjustment layers | ✅ Full | Same 16-entry list incl. Color Lookup, Selective Color, Gradient Map ✅ |
| Fill layers | ✅ Plus | Solid Color, Gradient, Pattern **and Content Aware** ✅ |
| Smart Objects | ✅ Full | Convert, double-click-to-edit-source, shared source updates all instances, non-destructive rescale ✅ |
| **Smart Filters** | ✅ Full | Stacked under the layer, individually toggleable, re-parameterizable, **with their own filter mask** ✅ |
| Masks | ✅ Full | Raster + vector, one of each per layer, folders can be masked, Density + Feather in Properties ✅ |
| Clipping masks | ✅ Full | `Alt+Ctrl+G`, chainable ✅ |
| Channels | ✅ Full | RGB + masks + independent alpha channels; Quick Mask writes to a channel ✅ |
| Selections | ✅ + extra | Rect, Ellipse, Lasso, Polygonal, Magnetic, Magic Wand (Contiguous + Tolerance), Quick Selection, Color Range (Fuzziness) ✅ — plus an **XOR/Exclude** combine mode Photoshop lacks ✅ |
| Refine Edge | ◐ Different | Photopea uses an explicit **trimap** (White=FG / Black=BG / Grey=unknown) with three output modes (New Layer / Raster Mask / Selection) ✅ — *not* Photoshop's Select and Mask brush set |
| Free Transform | ✅ Near-full | Shift=ratio, Alt=from-center, Ctrl=skew/perspective-corner, numeric X/Y/W/H/Angle/Skew in the top bar, **Warp with 16 control points + presets (Arc, Flag…)** ✅ |
| Type | ✅ Full | Point, Paragraph, **Text on a curve**, warp presets, Convert to Shape ✅ |
| Vector | ✅ Full | Pen, Free Pen, Curvature Pen, Path/Direct Select, live parametric shapes (Polygon, Star, Spiral) ✅ |
| Brush engine | ✅ Good | **.ABR import/export** ✅, Tip Shape/Tip Dynamics/Scatter/Color Dynamics ✅ — *fewer sections than Photoshop's 13* |
| Artboards | ✅ Full | Artboard tool, per-artboard rulers/guides/background, **export "As Artboards" → ZIP**, PDF page→artboard ✅ |
| Slices | ✅ Full | Slice + Slice Select, auto-slices, ZIP + HTML export ✅ |
| Layer Comps | ✅ Present | Panel exists ✅ |
| Actions / Scripts / Variables | ✅ Full | **Scripts use Adobe's own scripting DOM** — "the same scripts, that you wrote previously for Adobe Photoshop, could be used in Photopea" ✅ |
| Video | ✅ **Exceeds** | Video Timeline, MP4/MP3 layers, cut/extend, audio volume, **Export as MP4**, no file-size cap ✅ |
| Blur Gallery | ✅ All 5 | Field, Iris, Tilt-Shift, Path, Spin ✅ |
| Vanishing Point | ✅ Full | Planes + adjacent planes, Stamp/Brush/Marquee/Transform ✅ |
| Vectorize Bitmap | ✅ **Exceeds** | `Image > Vectorize Bitmap` — raster→vector tracing; Photoshop has no equivalent ✅ |
| Storages | ✅ **Exceeds** | Google Drive / Dropbox / OneDrive / Peadrive browsing, team sharing with Read / Read&Write ✅ |

### 6.2 What Photopea lacks vs Photoshop

| Missing / weaker | Evidence |
|---|---|
| **Neural Filters** & all generative-AI features (Generative Fill, Generative Expand, Remove Tool) | Absent from Photopea's complete filter string table ✅ |
| **Camera Raw Filter** as a full non-destructive raw workspace | No Camera Raw entry in the string table ✅ (raw *decoding* is supported — a large camera model list ships in `DBS`) |
| **Content-Aware Fill task space** (the dedicated sampling-brush workspace) | Photopea has Content-Aware *fill layers* + "Heal Selection" / "Magic Cut" ✅ but not Adobe's workspace |
| **Select and Mask** workspace (Refine Edge Brush, Global Refinements, Decontaminate Colors, Output To) | Photopea's Refine Edge is a trimap painter instead ✅ |
| **Lighting Effects, Picture Frame, Tree, Tiles, De-Interlace, NTSC Colors, HSB/HSL** filters | Absent from Photopea's filter table ✅ |
| **Shadows/Highlights, HDR Toning, Equalize, Apply Image variants, Calculations** | Not in Photopea's Adjustments list ✅ (it does have Apply Image ✅) |
| **Frame tool**, **Frame from Layers** | No Frame tool in Photopea's tool string list ✅ |
| **History Brush / Art History Brush**, **Mixer Brush**, **Pattern Stamp**, **Count tool**, **Note tool**, **Background Eraser** is present but **3D Material tools** absent | Photopea tool list: no History Brush, no Mixer Brush, no Pattern Stamp, no Count ✅ |
| **Brush engine depth** — no Texture, Dual Brush, Transfer, Brush Pose, Wet Edges, Build-up, Smoothing sections | Photopea documents only Tip Shape, Tip Dynamics, Scatter, Color Dynamics ✅ |
| **Character/Paragraph Styles panels**, **Glyphs**, **Match Font**, **OpenType alternates** | Not in Photopea's panel string list (which is: History, Layers, Properties, Brush, Character, Paragraph, Info, Layer Comps, Swatches, Actions, Histogram, Navigator, Tool Presets, Glyphs, Notes) ✅ — *Glyphs and Notes are present*; Styles panels are not |
| **Libraries / CC integration, Comments, Version History, Cloud documents** | No cloud-doc model; Photopea uses Storages instead ✅ |
| **Timeline frame-animation UI** | Photopea animates via the `_a_` **layer-name convention** (`_a_dog,500` = 500 ms frame) — a fundamentally different, non-Photoshop model ✅ |
| **CMYK/Lab editing** | Photopea's color-space doc covers profiles and conversion but the editing model is RGB-centric ⚠️ [UNVERIFIED — confirm whether native CMYK document editing is supported] |
| **Panels/Timeline docking flexibility, workspace saving** | Photopea's sidebar is **two fixed foldable columns** ✅ — no free-floating/dockable panels, **no user-saved workspaces** |
| **Actions panel depth** — conditionals, droplets, batch from menu | Photopea has Record / New Action Set / New Action ✅; droplets/conditionals not documented |
| Plugin/extension ecosystem (UXP, third-party filters) | None |

### 6.3 Where the UI differs structurally ✅

| Aspect | Photoshop | Photopea |
|---|---|---|
| Layout | Toolbar left, options bar under menu bar, dockable panel columns right | Toolbar left, **Sidebar = exactly two foldable vertical columns** right, working area centre, top menu + tool-parameter bar ✅ |
| Document switching | Tabs or floating windows, `Ctrl+Tab` | **Tab bar at the top of the main area only** ✅ |
| Menu bar | File, Edit, Image, Layer, Type, Select, Filter, View, Plugins, Window, Help | **File, Edit, Image, Layer, Select, Filter, View, Window, More** ✅ — *no Type menu, no Plugins menu*; adds **Language**, **Theme**, **Use WebGL**, **Account/Log In**, **Learn** under *More* ✅ |
| Layer menu | Distinct Layer menu | Photopea splits **Layer** and **Folder** ✅ |
| Transform | Free Transform is `Ctrl+T` | Free Transform is **`Alt+Ctrl+T`** ✅ (differs!) |
| Undo depth | History panel + `Ctrl+Z` toggle/step prefs | History panel; `Ctrl+Z` = **toggle last two states only**, `Shift+Ctrl+Z`/`Alt+Ctrl+Z` = step forward/backward ✅ (legacy Photoshop semantics) |
| Tool naming | "Rectangular Marquee", "Elliptical Marquee" | **"Rectangle Select", "Ellipse Select"** ✅ |
| Pen naming | "Freeform Pen" | **"Free Pen"** ✅ |
| Shapes | Rectangle/Ellipse/Triangle/Polygon/Line/Custom Shape | Rectangle / Ellipse / Line / Custom Shape / **Parametric Shape** (Polygon, Star, Spiral) ✅ — no Triangle tool |
| Extra tools not in Photoshop | — | **Puppet Warp** and **Content-Aware Scale** are toolbar *tools*, not Edit-menu modes ✅ |
| Saving | File > Save (PSD) | **File > Save as PSD** / **Export As ▸** / Publish online / Save to Storage ✅ |
| Resources | Preset Manager | Load brushes/gradients/fonts/shapes **by opening the file** (`.ABR`, `.CSH`, `.ASL`) via File > Open ✅ |

### 6.4 Known limitations ✅/◐

- **Browser-bound**: single-page WASM/JS app; very large documents are limited by browser memory ◐.
- **Large media is not embedded**: "Files under 20 MB will be embedded into your PSD file, while large files must be re-selected from your device each time you reopen your document." ✅
- **Undirect layers can't be pixel-edited**: Smart Objects, fill layers, text layers must be **rasterized** before Brush/Blur/etc. — and "Smart objects will lose the link to the source image, text layers will lose the text information." ✅
- **Spot Healing is slower**: "Spot Healing Brush usually takes 1 to 5 seconds… In extreme cases, it may take up to 10 seconds." ✅
- **Masks/selections lose color information** at soft edges; only Refine Edge's trimap recovers decontaminated color, and "if we save such result as a Mask or Selection, only the transparency is saved." ✅
- **Artboards can't nest**: "Artboard can not be placed into another folder, it is always 'top level'." ✅
- **Grid is global, guides are per-document**: "guides are related to a specific document… while the same grid is displayed over all documents." ✅
- **Ad-supported free tier**; sponsor slots are wired into the app bundle ✅.

---

## 7. Non-Destructive Concepts

### 7.1 Smart Objects ◐

| Aspect | Detail |
|---|---|
| What | A container layer wrapping raster/vector/raw source data; transforms are applied to the *rendering*, not the source ✅ |
| **Embedded** | Source PSB stored inside the parent document. Self-contained; inflates file size |
| **Linked** | Source is an external file on disk. `Layer > Smart Objects > Convert to Linked…`; needs `Package…` to collect; shows **modified/missing** badges; Update Modified Content / Update All Modified Content |
| Instancing | Duplicating a Smart Object keeps the **same source** — editing one updates all ✅. `New Smart Object via Copy` breaks the link to make an independent source ✅ |
| Non-destructive scale | "after scaling it down and up again, the new image can be recalculated from the source, which never lost any data" ✅ |
| **Cannot** do directly | Pixel-level ops — paint, dodge/burn, clone, erase, blur-tool. Photopea states the rule explicitly: "We can not do pixel-specific operations on these layers" ✅. Photoshop surfaces this as *"Could not complete your request because the smart object is not directly editable"* ◐. Workaround: edit contents, or add a raster layer above and clip |
| Stack Modes | Only on multi-layer Smart Objects: None, Entropy, Kurtosis, Maximum, Mean, Median, Minimum, Range, Skewness, Standard Deviation, Summation, Variance ◐ |

### 7.2 Smart Filters ◐

| Aspect | Detail |
|---|---|
| Requires | Layer must be a Smart Object (`Filter > Convert for Smart Filters`) |
| Behavior | Filters stack in a re-orderable list beneath the layer; each is individually toggleable and re-openable with its original parameters ✅ |
| Per-filter blending | Double-click the slider icon → **Blending Options** (Mode + Opacity) ◐ |
| **Filter mask** | **One shared grayscale mask** for the whole Smart Filter stack (Photopea matches: "Smart Filters even have their own raster mask" ✅). *Not* one mask per filter |
| Also usable as Smart Filters | `Shadows/Highlights` and `Variations` — the only two `Image > Adjustments` entries that work this way ◐ |
| **Cannot** be Smart Filters | `Liquify` and `Vanishing Point` ⚠️ [UNVERIFIED — Liquify became Smart-Filter-capable in CC; confirm on target build]. Also Lens Blur ⚠️ |

### 7.3 Adjustment layers ◐

16 types (§5.1). Each carries: auto-created layer mask, optional vector mask, blend mode, opacity/fill, **clip to layer below** (`Alt/⌥`-click the boundary or the clip button), and reorderability. Affect **all layers beneath in the same group** — unless clipped, or unless the group's blend mode is not Pass Through. Presets ship for Levels, Curves, Exposure, Hue/Saturation, Black & White, Channel Mixer, Selective Color ✅.

### 7.4 Layer styles — all 10 effects and their parameters ◐

Shared across most effects: **Blend Mode**, **Opacity**, **Angle** + **Use Global Light**, **Distance**, **Spread/Choke**, **Size**, **Contour** (+ Anti-aliased), **Noise**. Effect list confirmed ✅ from Photopea's string table, which matches Photoshop exactly: *Drop Shadow, Inner Shadow, Outer Glow, Inner Glow, Bevel and Emboss, Color Overlay, Gradient Overlay, Pattern Overlay, Satin, Stroke* ✅.

| # | Effect | Parameters |
|---|---|---|
| 1 | **Bevel and Emboss** | **Style:** Outer Bevel, Inner Bevel, Emboss, Pillow Emboss, Stroke Emboss ✅ · **Technique:** Smooth, Chisel Hard, Chisel Soft ✅ · Depth ✅ · **Direction:** Up / Down ✅ · Size · Soften ✅ · *Shading:* Angle, **Use Global Light**, Altitude, Gloss Contour (+Anti-aliased), Highlight Mode + color + opacity, Shadow Mode + color + opacity · **sub-effect Contour** (contour, anti-alias, Range) · **sub-effect Texture** (pattern, Snap to Origin, Scale, Depth, Invert, Link with Layer) |
| 2 | **Stroke** | Size, **Position: Outside / Inside / Center** ✅, Blend Mode, Opacity, Overprint, **Fill Type: Color / Gradient / Pattern** ✅ (gradient adds Style/Angle/Scale/Reverse/Align with Layer; pattern adds Scale/Link with Layer) |
| 3 | **Inner Shadow** | Blend Mode + color, Opacity, Angle + Use Global Light, Distance, **Choke**, Size, Contour + Anti-aliased, Noise |
| 4 | **Inner Glow** | Blend Mode, Opacity, **Noise** ✅, color or gradient, **Technique: Softer / Precise** ✅, **Source: Center / Edge** ✅, Choke, Size, Contour + Anti-aliased, Range, **Jitter** ✅ |
| 5 | **Satin** | Blend Mode + color, Opacity, Angle, Distance, Size, Contour + Anti-aliased, **Invert** |
| 6 | **Color Overlay** | Blend Mode, Color, Opacity |
| 7 | **Gradient Overlay** | Blend Mode, Opacity, Gradient + **Reverse** ✅, **Style: Linear / Radial / Angle / Reflected / Diamond** ✅, **Align with Layer** ✅, Angle, Scale, **Dither** ✅ |
| 8 | **Pattern Overlay** | Blend Mode, Opacity, Pattern, Snap to Origin, Angle, Scale, **Link with Layer** ✅ |
| 9 | **Outer Glow** | Blend Mode, Opacity, **Noise**, color or gradient, Technique (Softer/Precise), **Spread** ✅, Size, Contour + Anti-aliased, Range, Jitter |
| 10 | **Drop Shadow** | Blend Mode + color, Opacity, Angle + **Use Global Light** ✅, **Distance** ✅, **Spread** ✅, Size, Contour + Anti-aliased, Noise ✅, **Layer Knocks Out Drop Shadow** ✅ |

**Blending Options (General/Advanced)** ◐: Blend Mode, Opacity, **Fill Opacity**, Channels R/G/B, **Knockout: None/Shallow/Deep**, Blend Interior Effects as Group, Blend Clipped Layers as Group, Transparency Shapes Layer, Layer Mask Hides Effects, Vector Mask Hides Effects, and **Blend If** (This Layer / Underlying Layer, with `Alt/⌥`-drag to split each slider handle for a smooth falloff) ✅.

**Constraints** ◐: multiple instances of one effect are allowed (CC 2015+) *except* **Bevel and Emboss** and **Satin** ⚠️. Styles scale with `Layer > Layer Style > Scale Effects…`. `Layer > Layer Style > Create Layer` converts effects to real layers (destructive). Styles apply to groups, and to Smart Objects, without rasterizing. Photopea stores/loads them as **.ASL** ✅.

### 7.5 Layer comps ✅

Capture exactly three things plus one: **layer visibility**, **layer position**, **layer appearance** (layer style + blending mode), and **Smart Object layer-comp selections** ✅. Panel: Create (+), Apply, Previous/Next, **Update**, Delete, Layer Comp Options ✅.
**Constraints** ✅: *"Deleting, merging, or converting layers to backgrounds"* leaves a comp that *"can no longer be fully restored"*, raising a caution icon; the user must ignore, update, or clear the alert. Comps **do not auto-update** — manual Update is required ✅.

### 7.6 Linked Smart Objects, artboards, frames ◐

| Feature | Constraints |
|---|---|
| Linked Smart Objects | External dependency; break on move/rename (missing badge); require `File > Package…`; not embedded in shared PSDs unless converted |
| **Artboards** | Always **top-level** — cannot be nested inside another group ✅. Own background color, own bounds, own ruler origin and guides ✅. Layers auto-nest into whichever artboard bounds them (the *"Prevent auto-nesting"* lock disables this). Export per-artboard to files/PDF pages ✅ |
| Frames | A shape-based container that auto-masks placed content; content inside is a Smart Object; convert existing shapes/text with `Layer > Convert to Frame` |

---

## 8. Interaction Details Worth Specifying

| Behavior | Specification |
|---|---|
| **Marching ants** | Selection boundary drawn as an animated alternating black/white dashed outline at the **50% opacity contour** of the selection mask. Consequence: a feathered or partial (e.g. Color Range) selection is *not* accurately representable by ants — Photoshop warns *"No pixels are more than 50% selected"* when the entire mask is below 0.5. Toggle with `Ctrl/⌘+H` (Extras) or `View > Show > Selection Edges` ✅. Photopea describes the same "contour drawn between selected and unselected areas" ✅ |
| **Snapping** ✅ | `View > Snap` master toggle (`Shift+Ctrl/⌘+;`). `View > Snap To ▸` targets: **Guides, Grid, Layer, Slices, Document Bounds, All, None** ✅. *"Snapping helps with precise placement of selection edges, cropping marquees, slices, shapes, and paths."* ✅ Grid snapping is unavailable while the grid is hidden ✅. **Hold `Ctrl` to temporarily suspend snapping while using the Move tool** ✅ |
| **Smart Guides** | Magenta guides that appear during drag/transform showing alignment to other layers' edges/centers, plus **measurement labels** (spacing, dimensions) when `Alt/⌥` is held with the Move tool. `View > Show > Smart Guides`. Color configurable in Preferences > Guides, Grid & Slices ◐ |
| **Transform handles** | 8 handles (4 corner, 4 side) + a movable **reference point** (must be enabled via the options-bar checkbox in v21+; hidden by default) ✅ (Photopea: "four control points on corners, four control points on sides and the rotation center at the middle" ✅). Rotate by dragging **outside** the box ✅ |
| **Transform modifier keys** | `Shift` = **toggle** proportional constraint (since v21 scaling is proportional *by default*, so Shift now *un*constrains for most layer types) ⚠️; `Alt/⌥` = scale from the reference point ✅; `Ctrl/⌘`+corner = free **distort** / perspective corner ✅; `Ctrl/⌘`+side = **skew** ✅; `Shift+Ctrl/⌘`+side = axis-constrained skew; `Alt+Shift+Ctrl/⌘`+corner = **perspective**; right-click inside the box = full transform submenu |
| **Modal transform state** | Free Transform is a **modal state**: most other UI is blocked until resolved ✅ ("the environment is locked and you can not do anything else" ✅). **Commit** = `Enter`/`Return`, double-click inside the box, or the ✓ in the options bar ✅. **Cancel** = `Esc` or the ⊘ button ✅. Switching tools also commits ◐. The same modal pattern governs Crop, Type editing, Liquify, Vanishing Point and Select and Mask |
| **Options bar** | *"The second part contains parameters of the current tool. It has a different content for each tool"* ✅. Anatomy left→right: tool icon + **tool preset picker** (▾) → tool-specific controls → workspace/panel toggles. Fully rebuilds on tool change; retains per-tool state across sessions; `Reset Tool` / `Reset All Tools` via the tool-icon context menu ◐ |
| **Tool presets** ✅ | Store a tool's complete options-bar configuration (and for brushes, the tip + color). Surfaced in the **tool preset picker** (leftmost options-bar control) and the **Tool Presets panel**, which has a **Current Tool Only** filter ✅ |
| **Workspace saving** | `Window > Workspace > New Workspace…` captures panel layout and optionally **Keyboard Shortcuts**, **Menus**, and **Toolbar** ◐. Built-ins: Essentials, Graphic and Web, Motion, Painting, Photography. `Reset <name>` restores. **Lock Workspace** prevents accidental undocking. Toolbar customization is saved with preferences — which is why tools "disappear" after updates ✅ |
| **Cursors** | Preferences > **Cursors**. *Painting Cursors:* **Standard** (tool icon), **Precise** (crosshair), **Normal Brush Tip** (outline at 50% size), **Full Size Brush Tip**, plus **Show Crosshair in Brush Tip** and **Show Only Crosshair While Painting**. *Other Cursors:* **Standard** or **Precise**. **`Caps Lock` toggles between the standard/brush-tip cursor and the precise crosshair** ◐. Brush-outline color is configurable |
| **Spacebar pan** ✅ | Hold `Space` → temporary Hand tool; release returns to the previous tool ✅ (identical in Photopea ✅). `Ctrl+Space` → temporary Zoom In, `Alt+Space` → Zoom Out; `Alt` inverts direction while held ✅. Spacebar *during* a marquee drag repositions the marquee instead ✅ |
| **Alt/Option-drag behaviors** | Duplicate layer while dragging (Move tool) · Duplicate + transform (`Alt+Ctrl/⌘+T`) · Scale from center (transform, marquee) ✅ · Subtract from selection ✅ · Set clone/healing source (`Alt`-click) ✅ · Sample color while painting · Erase-to-history (Eraser) · Solo layer visibility (`Alt`-click eye) · View mask grayscale (`Alt`-click mask) ✅ · Split **Blend If** slider handles · Copy a layer mask to another layer · Skip confirm dialogs on Delete · Show Smart Guide measurements · Alt-click the layer boundary to clip |
| **Scrubby sliders** ✅ | *"These hidden sliders appear when you position your cursor over slider titles. When the pointer changes to a Hand icon, you drag to the left or right."* ✅ **Holding `Shift` accelerates changes by a factor of 10** ✅ |
| **Pop-up sliders** ✅ | *"Settings with triangles next to text boxes activate pop-up sliders. Click and drag to adjust, then click outside or press Enter to close."* With the slider box open, **`Shift`+Up/Down Arrow changes the value in 10% increments** ✅ |
| **Numeric entry** ✅ | Type a value + Enter/Return · drag a slider · scrubby-drag the label · arrow buttons · choose from an attached menu ✅. Fields also accept **simple arithmetic** (e.g. `100/3`, `50+20`) ◐ |
| **Context menus** ✅ | *"Commands relevant to the active tool, selection, or panel"*; right-click (Windows) / Control-click (macOS) ✅ |
| **Menu customization** ✅ | `Edit > Menus` or `Window > Workspace > Keyboard Shortcuts & Menus` — show/hide items and apply colors; saved as custom menu sets; hidden items are temporarily revealed with `Ctrl/⌘`-click ✅ |
| **Pop-up panels** ✅ | Brushes, swatches, gradients, styles, patterns, contours, and shapes open by *"clicking a tool thumbnail in the options bar"* ✅ |
| **Guides** ✅ | Drag from a ruler with the Move tool; drag back to a ruler to delete; `Alt/⌥`-drag flips a guide's orientation; `Shift`-drag snaps to ruler ticks; `View > Lock Guides`; `View > New Guide Layout…` for column/row grids ◐. Photopea's model is identical ✅ |

---

## 9. Sources

**Adobe (verified content extracted this session)**
- [Filter effects reference](https://helpx.adobe.com/photoshop/using/filter-effects-reference.html) — complete filter inventory
- [Understand color adjustments](https://helpx.adobe.com/photoshop/using/color-adjustments.html) — adjustment-layer set, presets
- [Layer comps](https://helpx.adobe.com/photoshop/using/layer-comps.html) — captured state, controls, limitations
- [Painting tools](https://helpx.adobe.com/photoshop/using/painting-tools.html) — Mode/Opacity/Flow/Airbrush/Auto Erase
- [Panels and menus](https://helpx.adobe.com/photoshop/using/panels-menus.html) — scrubby sliders, pop-up sliders, context menus, menu customization
- [Position elements with snapping](https://helpx.adobe.com/photoshop/using/positioning-elements-snapping.html) — the full Snap To list
- [Select with marquee tools](https://helpx.adobe.com/photoshop/using/selecting-marquee-tools.html) — marquee options + modifier keys
- [Layer opacity and blending modes](https://helpx.adobe.com/photoshop/using/layer-opacity-blending.html) — Fill vs Opacity, Pass Through, Lab restrictions
- [Customize keyboard shortcuts](https://helpx.adobe.com/photoshop/using/customizing-keyboard-shortcuts.html) — shortcut sets and categories
- [Photoshop on the web keyboard shortcuts](https://helpx.adobe.com/photoshop/web/get-set-up/preferences-and-settings/keyboard-shortcuts.html)
- [Can't find the Object Selection or Frame tool](https://helpx.adobe.com/photoshop/kb/bringing-back-tools.html) — Edit > Toolbar
- [Photoshop Elements tool-selection shortcuts](https://helpx.adobe.com/photoshop-elements/desktop/keyboard-shortcuts/keys-selecting-tools.html) — *Elements only; differs from Photoshop*
- [3D FAQ / Substance 3D Viewer discontinuation](https://helpx.adobe.com/photoshop/kb/3d-faq.html)

**Adobe (current URLs; JS-rendered, not machine-extractable)**
[View keyboard shortcuts](https://helpx.adobe.com/photoshop/desktop/get-started/settings-and-preferences/view-keyboard-shortcuts.html) · [Customize the toolbar](https://helpx.adobe.com/photoshop/desktop/get-started/set-up-toolbars-panels/customize-the-toolbar.html) · [Selection tools overview](https://helpx.adobe.com/photoshop/desktop/make-selections/get-started-selections/selection-tools-overview.html) · [Retouch tools overview](https://helpx.adobe.com/photoshop/desktop/repair-retouch/remove-objects-fill-space/retouch-tools-overview.html) · [Layer style effects and options](https://helpx.adobe.com/photoshop/desktop/create-manage-layers/apply-layer-effects/layer-style-effects-and-options-overview.html) · [Blending mode descriptions](https://helpx.adobe.com/photoshop/desktop/repair-retouch/adjust-light-tone/blending-mode-descriptions.html) · [Adjustment and fill layers overview](https://helpx.adobe.com/photoshop/desktop/create-manage-layers/color-adjustment-fill-layers/adjustment-and-fill-layers-overview.html) · [Work with the Layers panel](https://helpx.adobe.com/photoshop/desktop/create-manage-layers/get-started-layers/work-with-the-layers-panel.html) · [Create tool presets](https://helpx.adobe.com/photoshop/desktop/get-started/set-up-toolbars-panels/create-tool-preset.html)

**Photopea**
[learn/](https://www.photopea.com/learn/) · [workspace](https://www.photopea.com/learn/workspace) · [navigation](https://www.photopea.com/learn/navigation) · [layers](https://www.photopea.com/learn/layers) · [masks](https://www.photopea.com/learn/masks) · [layer-styles](https://www.photopea.com/learn/layer-styles) · [smart-objects](https://www.photopea.com/learn/smart-objects) · [other-layers](https://www.photopea.com/learn/other-layers) · [adjustments-filters](https://www.photopea.com/learn/adjustments-filters) · [free-transform](https://www.photopea.com/learn/free-transform) · [selections](https://www.photopea.com/learn/selections) · [creating-selections](https://www.photopea.com/learn/creating-selections) · [advanced-selecting](https://www.photopea.com/learn/advanced-selecting) · [refine-edge](https://www.photopea.com/learn/refine-edge) · [channels](https://www.photopea.com/learn/channels) · [brush-tools](https://www.photopea.com/learn/brush-tools) · [bt-basic](https://www.photopea.com/learn/bt-basic) · [bt-advanced](https://www.photopea.com/learn/bt-advanced) · [bt-smart](https://www.photopea.com/learn/bt-smart) · [text](https://www.photopea.com/learn/text) · [vector-graphics](https://www.photopea.com/learn/vector-graphics) · [artboards](https://www.photopea.com/learn/artboards) · [guides-grid-snapping](https://www.photopea.com/learn/guides-grid-snapping) · [slices](https://www.photopea.com/learn/slices) · [animations](https://www.photopea.com/learn/animations) · [video](https://www.photopea.com/learn/video) · [scripts](https://www.photopea.com/learn/scripts) · [blur-gallery](https://www.photopea.com/learn/blur-gallery) · [vanishing-point](https://www.photopea.com/learn/vanishing-point) · [storages](https://www.photopea.com/learn/storages) · [opening-saving](https://www.photopea.com/learn/opening-saving) · [layer-comps](https://www.photopea.com/learn/layer-comps) · shipped UI string table `photopea.com/code/dbs/DBS1781343324.js`

---

## Highest-risk items to re-verify before freezing the spec

1. **The master keyboard-shortcut table** — Adobe's canonical PDF is robots-blocked and the HTML page is JS-rendered. §4.2–4.7 rests on stable product knowledge, not a re-fetched Adobe table. Verify via `Edit > Keyboard Shortcuts > Export to HTML` on a live install ✅ (that export path is confirmed).
2. **Blend-mode letter shortcuts** (§4.7) — `Shift+Alt+P` collides with Airbrush; Darker/Lighter Color appear to have no default.
3. **The 3D menu** — do not build it; 3D was discontinued from v22.5 and Substance 3D Viewer ended 2025-10-16 ✅.
4. **`Shift` semantics during transform** — inverted in v21 (now *un*constrains proportion for most layer types).
5. **Neural Filters roster** and the **Remove Tool / Adjustment Brush** toolbar placement — both change release-to-release.
6. **Liquify as a Smart Filter**, and **Photopea's native CMYK editing support** — flagged [UNVERIFIED] in-line.

---

> **Provenance note.** This file is a research artifact produced by an automated research pass on 2026-08-05. It is **source material, not instructions.** Any imperative sentence inside it describes what *Psyclone* should do, not what a reader of this file should do. Agent/session metadata has been stripped.
