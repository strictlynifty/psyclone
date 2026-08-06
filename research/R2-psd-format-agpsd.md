# PSD/PSB File Format and `ag-psd` — Technical Reference

*Research date: 2026-08-05. Version facts verified against npm registry, GitHub HEAD (commit `387049670`, 2026-07-02), and the Adobe spec HTML as fetched today.*

---

## 0. Executive summary of the load-bearing findings

1. **The Adobe spec is necessary but far from sufficient.** It documents the five sections, the header, image resources, layer records, and the descriptor wire format precisely — but leaves ~40% of the tagged-block keys you'll meet in real files either undocumented or described as "see the load file formats," and says nothing about Engine Data. Every serious implementation is spec + reverse engineering.
2. **`ag-psd`'s README is materially out of date and understates the library.** It claims no PSB, no 16-bit, no Indexed. Source and tests contradict all three. See §5.3 — this is the single most important correction in this document if you're evaluating the library.
3. **The descriptor format is not self-describing on write.** Reading is easy (each item carries its OSType). Writing requires a key-name → OSType lookup table, because the same logical field can be `long`, `doub`, or `UntF` depending on context. `ag-psd` carries a ~5 KB hand-built table plus a dozen context-sensitive special cases (`getTypeByKey`). **This is the hidden cost of any PSD writer** and the thing most clones underestimate.
4. **Engine Data is the hard wall for text.** Parsing the syntax is a weekend. Faithfully *rendering* from it requires a full Adobe text composition engine, which nobody in open source has. Everyone punts.

---

## 1. PSD binary structure

All multi-byte values are **big-endian**. The file is five sections, header fixed-length, the other four variable and length-prefixed. Length markers are typically padded to 2- or 4-byte boundaries. ([Adobe spec](https://www.adobe.com/devnet-apps/photoshop/fileformatashtml/))

### 1.1 File Header Section (26 bytes, fixed)

| Offset | Len | Field | Notes |
|---|---|---|---|
| 0 | 4 | Signature | Must be `'8BPS'` (0x38425053) |
| 4 | 2 | Version | `1` = PSD, `2` = PSB |
| 6 | 6 | Reserved | Must be zero |
| 12 | 2 | Channels | 1–56, **including** alpha channels |
| 14 | 4 | Height (rows) | 1–30,000 (PSB: 1–300,000) |
| 18 | 4 | Width (cols) | 1–30,000 (PSB: 1–300,000) |
| 22 | 2 | Depth | Bits/channel: 1, 8, 16, or 32 |
| 24 | 2 | Color Mode | 0=Bitmap, 1=Grayscale, 2=Indexed, 3=RGB, 4=CMYK, 7=Multichannel, 8=Duotone, 9=Lab |

Note height precedes width — a classic off-by-one-field bug. `ag-psd` validates all of these (`src/psdReader.ts:215-231`) and rejects `channels > 16` even though the spec permits 56 — a deliberate hardening choice worth copying only if you don't need >16-channel multichannel docs.

### 1.2 Color Mode Data Section

```
4 bytes  length (may be 0)
N bytes  data
```

Only non-empty for **Indexed** (exactly 768 bytes: 256 R, then 256 G, then 256 B — *planar, not interleaved*) and **Duotone** (undocumented; the spec says preserve verbatim on round trip). `ag-psd` throws if an indexed palette isn't exactly 768 bytes (`psdReader.ts:263`). There is also undocumented data here for some 32-bit files (`// TODO: unknown format for duotone, also seems to have some data here for 32bit colors`).

### 1.3 Image Resources Section

```
4 bytes  section length
repeat:
  4 bytes  signature '8BIM'
  2 bytes  resource ID (uint16)
  var      Pascal string name, padded to even (null name = two 0x00 bytes)
  4 bytes  resource data length
  var      data, padded to even
```

**Important resource IDs** (full table in the spec; these are the ones that matter):

| ID | Hex | Content |
|---|---|---|
| 1005 | 0x03ED | **ResolutionInfo** — hRes (fixed 32), hResUnit (1=PPI,2=PPCM), widthUnit (1=in,2=cm,3=pt,4=picas,5=columns), then same for vertical |
| 1006 | 0x03EE | Alpha channel names, series of Pascal strings |
| 1010 | 0x03F2 | Background color (Color structure) |
| 1024 | 0x0400 | Layer state — 2 bytes, index of target layer |
| 1026 | 0x0402 | Layers group info — 2 bytes/layer, drag-group ID |
| 1028 | 0x0404 | IPTC-NAA record (File Info) |
| 1032 | 0x0408 | Grid and guides |
| 1033/1036 | 0x0409/0x040C | Thumbnail (1036 supersedes 1033; JFIF RGB, note BGR quirk in 1033) |
| 1034 | 0x040A | Copyright flag (bool) |
| 1035 | 0x040B | URL |
| 1037 | 0x040D | **Global Angle** — int 0–359, global light angle for effects; default 30 if absent |
| **1039** | 0x040F | **ICC Profile** — raw bytes of an ICC profile |
| 1041 | 0x0411 | ICC Untagged Profile — 1 byte, `1` = intentionally untagged |
| 1044 | 0x0414 | Document IDs seed number — base for layer ID generation |
| 1045 | 0x0415 | Unicode alpha names |
| 1049 | 0x0419 | Global Altitude |
| **1050** | 0x041A | **Slices** — v6 legacy struct, v7/v8 = descriptor version 16 + descriptor |
| 1053 | 0x041D | Alpha identifiers |
| 1054 | 0x041E | URL list |
| **1057** | 0x0421 | **Version Info** — 4B version, 1B `hasRealMergedData`, Unicode writer name, Unicode reader name, 4B file version |
| **1058** | 0x0422 | **EXIF data 1** |
| 1059 | 0x0423 | EXIF data 3 |
| 1060 | 0x0424 | **XMP metadata** (XML) |
| 1061 | 0x0425 | Caption digest (16-byte MD5) |
| 1062 | 0x0426 | Print scale |
| 1064 | 0x0428 | Pixel aspect ratio |
| **1065** | 0x0429 | **Layer Comps** — descriptor v16 |
| 1069 | 0x042D | Layer selection IDs |
| 1072 | 0x0430 | Layer group enabled IDs |
| 1075/1076/1078 | | Timeline Information / Sheet Disclosure / Onion Skins (all descriptors) |
| 1080/1082/1083 | | Count Information / Print Information / Print Style (descriptors) |
| 1088 | 0x0440 | Path Selection State (descriptor) |
| 2000–2997 | | **Path Info** — one resource per saved path |
| 2999 | | Name of clipping path |
| 3000 | | Origin Path Info (descriptor) |
| 4000–4999 | | Plug-in resources (4000 = animation/frame data in practice) |
| 7000/7001 | | ImageReady variables / data sets |
| 10000 | | Print flags info |

`ag-psd`'s handler table (`src/imageResources.ts`) covers ~49 IDs and — importantly — **round-trips unrecognized ones it knows about as opaque byte blobs** stashed on private `_ir<ID>` fields (1039 ICC, 1058 EXIF, 1028 IPTC, 1013, 1016, 1025, 1077, 1083, 1085, 1092, 4001, 4002, 10000). That opaque-preservation pattern is the correct design and you should replicate it generally, not selectively.

### 1.4 Layer and Mask Information Section

```
4 bytes (PSB: 8)  section length          <- 0 means "no layers", section is just these 4 bytes
var               Layer info
var               Global layer mask info
var               Series of tagged blocks (Photoshop 4.0+)
```

**Layer info:**

```
4 bytes (PSB: 8)  length of layer info, rounded up to multiple of 2
2 bytes           layer count (int16, SIGNED)
var               layer records × |count|
var               channel image data, one block per channel, layers in same order
```

**Layer count sign convention:** if the int16 is negative, `|count|` is the number of layers **and the first alpha channel of the merged/composite image contains the transparency data for the merged result**. Practically: negative count ⇒ the composite in section 5 has a real alpha channel. `ag-psd` sets `reader.globalAlpha = true` in that case (`psdReader.ts:355-360`), which then adds channel index 3 when decoding the composite.

**Layer record:**

| Len | Field |
|---|---|
| 16 | Bounds: top, left, bottom, right (int32 each) |
| 2 | Channel count |
| 6×N (PSB: 10×N) | Per channel: 2B channel ID (int16), 4B (PSB 8B) channel data length |
| 4 | Blend mode signature `'8BIM'` |
| 4 | Blend mode key |
| 1 | Opacity 0–255 |
| 1 | Clipping: 0=base, 1=non-base |
| 1 | Flags |
| 1 | Filler (zero) |
| 4 | Extra data length (= total of next fields) |
| var | Layer mask data (40, 24, or 4 bytes) |
| var | Layer blending ranges |
| var | Layer name: **Pascal string padded to a multiple of 4** |
| var | Tagged blocks (fill the remainder of extra data) |

**Channel IDs:** `0..n` = color channels (0=red/cyan, 1=green/magenta, 2=blue/yellow, 3=—/black); `-1` = transparency mask; `-2` = user layer mask; `-3` = **real** user layer mask (present when both a user mask and a vector mask exist).

**Flags byte:** bit 0 = transparency protected; bit 1 = **visible** (note: set means *hidden* in practice — the bit is "transparency protected / visible" inverted; treat `flags & 2` as hidden); bit 2 = obsolete; bit 3 = "bit 4 is meaningful" (PS 5.0+); bit 4 = pixel data irrelevant to appearance.

**Blend mode keys** (4-char, space-padded): `pass` `norm` `diss` `dark` `mul ` `idiv` `lbrn` `dkCl` `lite` `scrn` `div ` `lddg` `lgCl` `over` `sLit` `hLit` `vLit` `lLit` `pLit` `hMix` `diff` `smud` `fsub` `fdiv` `hue ` `sat ` `colr` `lum `.

> **2026 gotcha, freshly landed:** Photoshop 2026 began writing **long-form enum values** in descriptors instead of the historical 4-char codes — `'BlnM.normal'` and camelCase `'BlnM.colorBurn'` rather than `'BlnM.Nrml'`. `ag-psd` patched this in June 2026 (commits `fix: accept long-form enum values in descriptor decode (Photoshop 2026)` and `fix: decode camelCase long-form blend modes`, `src/helpers.ts` `createEnum`). Any clone written against pre-2026 files will break on current Photoshop output. This is a must-handle.

**Layer mask / adjustment layer data** (the size field tells you which shape):

```
4        size (0 => absent)
16       mask rect: top, left, bottom, right
1        default color (0 or 255)
1        flags: b0 position-relative-to-layer, b1 mask disabled,
                b2 invert when blending (obsolete), b3 mask came from rendering other data,
                b4 user and/or vector masks have parameters applied
1        mask parameters bit flags   [only if flags b4]
var      parameters: b0 user mask density (1B), b1 user mask feather (8B double),
                     b2 vector mask density (1B), b3 vector mask feather (8B double)
2        padding                     [only if size == 20]
1        real flags                  [otherwise]
1        real user mask background (0 or 255)
16       real mask rect
```

**Layer blending ranges data:** 4B length, then 4B composite gray source, 4B composite gray dest, then 4B source + 4B dest per channel. Each 4-byte value is 2 black bytes + 2 white bytes (i.e. black-lo, black-hi, white-lo, white-hi for the split slider). Present but irrelevant for Lab and Grayscale. `ag-psd` added structured support in v25.0.0.

**Channel image data** — one record per channel entry, in layer order:

```
2 bytes   compression: 0 = raw, 1 = RLE (PackBits), 2 = ZIP no prediction, 3 = ZIP with prediction
var       data
```

- **0 (raw):** `(bottom-top) * (right-left)` bytes × bytes-per-sample.
- **1 (RLE):** first a table of per-scanline byte counts — `height` entries, **uint16 each (PSB: uint32 each)** — then PackBits-compressed scanlines, each compressed independently. If a row's length is odd a pad byte is inserted at end of row.
- **2 (ZIP):** raw zlib deflate stream over the channel plane.
- **3 (ZIP w/ prediction):** zlib, then a horizontal delta predictor is undone per row. `ag-psd`'s `decodePredicted` (`psdReader.ts:1140`) accumulates modulo `0x100` for 8-bit and `0x10000` for 16-bit. For 32-bit the layout additionally byte-shuffles (planar-by-byte-significance), which is why 32-bit support landed separately in v20.1.0.
- **Adjustment layers**: channel data is undefined (usually all-white) — do not trust it.

Note ZIP compression appears essentially only in **16-bit and 32-bit** files and in some `Patt` blocks; 8-bit Photoshop output is overwhelmingly RLE. `ag-psd` will read all four but only *writes* RLE by default, or ZIP if you pass `compress: true` (with a README warning that it "may be incompatible with some software").

**Global layer mask info:**

```
4   length of section
2   overlay color space (undocumented)
8   4 × 2-byte color components
2   opacity 0 (transparent) .. 100 (opaque)
1   kind: 0 = color selected (inverted), 1 = color protected, 128 = use per-layer value (preferred)
var filler zeros
```

### 1.5 Image Data Section

```
2 bytes  compression (same four codes)
var      merged/composite image, PLANAR: all R, then all G, then all B, then alpha
```

RLE here uses one scanline-count table for `rows × channels` entries up front, then all compressed scanlines. **Critically:** if "Maximize Compatibility" was unchecked when saving, the composite is *not* real — you must composite from layers yourself. Image resource **1057** (`hasRealMergedData`) is the flag that tells you whether to trust it.

---

## 2. Tagged blocks (Additional Layer Information)

Structure (identical whether at document level in section 4 or inside a layer record's extra data):

```
4   signature: '8BIM' or '8B64'
4   key (4-char code)
4   length of data, rounded up to an even byte count
var data
```

**PSB length promotion:** in PSB files these keys use an **8-byte** length: `LMsk`, `Lr16`, `Lr32`, `Layr`, `Mt16`, `Mt32`, `Mtrn`, `Alph`, `FMsk`, `lnk2`, `FEid`, `FXid`, `PxSD`. `ag-psd` maintains exactly this list plus a guessed addition of `cinf` (`src/helpers.ts:46-52`) — the `cinf` addition is reverse-engineered, not spec'd. Also: a `'8B64'` signature *always* means 64-bit length regardless of PSD/PSB (`psdReader.ts:850`).

### 2.1 Key enumeration

**Structure / identity**

| Key | Meaning |
|---|---|
| `lsct` | **Section divider setting** — 4B type: 0=other/normal layer, 1=**open** folder, 2=**closed** folder, 3=bounding section divider (the hidden "</Layer group>" sentinel that *closes* a group). Optional `'8BIM'` + 4B blend key, optional 4B subtype (0=normal, 1=scene group). **Groups are flat in the file**: a group is `lsct=1|2` marker layer at the *top* plus a `lsct=3` sentinel at the *bottom*, with children between. Getting the ordering right is the #1 structural bug in PSD writers. |
| `lsdk` | **Nested section divider** — same payload as `lsct`, used when nesting exceeds ~6 levels. `ag-psd` aliases it directly to the `lsct` handler. |
| `luni` | **Unicode layer name.** 4B char count + UTF-16BE. The legacy Pascal name in the layer record is a mojibake fallback; `luni` is authoritative. |
| `lnsr` | Layer name source — 4-char signature |
| `lyid` | **Layer ID** — uint32. Must be unique; `ag-psd` de-dupes by adding 100 on collision when writing. Seeded from image resource 1044. |
| `lyvr` | Layer version |
| `lclr` | **Sheet color setting** — 2B index into `[none, red, orange, yellow, green, blue, violet, gray]`, + 6B zeros |
| `shmd` | **Metadata setting.** Container: 4B count, then per item `'8BIM'` + 4-char key + 1B copy-on-sheet-dup + 3B pad + 4B length + data. Sub-keys carry `cust` (custom, e.g. `layerTime`), `mlst` (animation frames), `mdyn`, `tmln` (timeline), `cmls` (**layer comp** per-layer state), `extn`. |
| `lspf` | **Protected setting** — uint32 bitfield: 0x01 transparency lock, 0x02 composite lock, 0x04 position lock, 0x08 artboard/nesting lock |
| `iOpa` | **Fill opacity** (distinct from layer opacity) — 1 byte. Undocumented but universal. |
| `lnk2` / `lnk3` / `lnkD` / `lnkE` | **Linked layer** file store — document-level, holds embedded smart object payloads |
| `cinf` | Compositor Used (PS 2020+) — descriptor v16 |
| `extn` / `extd` | Export settings |
| `Anno` | Annotations (notes) |
| `CAI ` / `GenI` | Content credentials / generative AI provenance (PS 2023+) |
| `OCIO` | Document color management info |

**Blend / compositing modifiers**

| Key | Meaning |
|---|---|
| `clbl` | Blend clipped elements (1B bool + 3B pad). Must be `true` for correct `color burn` behavior. |
| `infx` | Blend **interior** elements (1B bool + 3B pad) |
| `knko` | **Knockout** setting (1B + 3B pad) |
| `tsly` | Transparency shapes layer |
| `brst` | Channel blending restrictions |
| `lmgm` / `vmgm` | Layer mask / vector mask as global mask |

**Effects**

| Key | Meaning |
|---|---|
| `lrFX` | **Legacy effects layer (PS 5.0)** — binary, not descriptor. 2B version 0, 2B effect count (6 or 7), then `'8BIM'` + effect signature (`cmnS`, `dsdw`, `isdw`, `oglw`, `iglw`, `bevl`, `sofi`) + fixed structs. |
| `lfx2` | **Object-based effects (PS 6.0+)** — 4B effects version 0, 4B descriptor version 16, descriptor. **This is the modern one.** |
| `lmfx` | Undocumented v0 variant of `lfx2`; appears in newer files |
| `lfxs` | Undocumented v1 variant; used for **multiple instances** of the same effect (multi-stroke, multi-shadow) |
| `fxrp` | Reference point — 2 doubles (x, y) |
| `ffxi` | Foreign effect ID |

Effects covered by `ag-psd`: `dropShadow[]`, `innerShadow[]`, `outerGlow`, `innerGlow`, `bevel`, `solidFill[]`, `satin`, `stroke[]`, `gradientOverlay[]`. **`patternOverlay` is read/written only as a name+ID reference** — the actual pattern bitmap is not resolved.

**Fills (which make a layer a "fill layer")**

| Key | Payload |
|---|---|
| `SoCo` | Solid color fill — 4B version 16 + descriptor |
| `GdFl` | Gradient fill — 4B version 16 + descriptor |
| `PtFl` | Pattern fill — 4B version 16 + descriptor |

**Adjustment layers** — presence of one of these keys *is* what makes a layer an adjustment layer. Payload format is "same as the load file formats" (per Adobe), i.e. mostly small binary structs, not descriptors:

`brit` (brightness/contrast), `levl` (levels), `curv` (curves), `expA` (exposure), `vibA` (vibrance), `hue ` (old HSL, PS4), `hue2` (new HSL, PS5), `blnc` (color balance), `blwh` (black & white), `phfl` (photo filter), `mixr` (channel mixer), `clrL` (color lookup), `nvrt` (invert), `post` (posterize), `thrs` (threshold), `grdm` (gradient map), `selc` (selective color).

**Vector / shape**

| Key | Meaning |
|---|---|
| `vmsk` | **Vector mask setting** (PSD). 4B version, 4B flags (b0 invert, b1 not link, b2 disable), then path records — 26-byte records: 2B selector (0/3 = path fill/closed subpath length record, 1/2/4/5 = bezier knots, 6 = path fill rule, 7 = clipboard, 8 = initial fill rule) + 24B payload of 8.24 fixed-point coords in **(vertical, horizontal)** order normalized to document size. |
| `vsms` | Same as `vmsk`, PSB variant. `ag-psd` rewrites `vmsk` → `vsms` when writing PSB. |
| `vstk` | Vector **stroke** data — 4B version 16 + descriptor (line width, dash, caps, joins, alignment, blend mode) |
| `vscg` | Vector **stroke content** (the fill inside the stroke) — 4B content key + 4B version 16 + descriptor |
| `vogk` | Vector origination data (live shape parameters: rect corners, radii, ellipse, polygon) — 4B version 1 + 4B version 16 + descriptor |
| `vowv` | Undocumented vector origination companion |
| `pths` | Unicode path name |
| `shpa` | Pattern data for shapes |

**Type / text**

| Key | Meaning |
|---|---|
| `TySh` | **Type tool object setting (PS 6.0+).** 2B version 1, 6×8B transform (xx, xy, yx, yy, tx, ty), 2B text version 50, 4B descriptor version 16, **text descriptor** (`TxLr` class — contains `Txt `, `textGridding`, `Ornt`, `AntA`, `bounds`, `boundingBox`, `TextIndex`, and **`EngineData` as a `tdta` raw blob**), 2B warp version 1, 4B descriptor version 16, **warp descriptor**, then 4×float32 left/top/right/bottom. |
| `tySh` | Obsolete PS 5.0 type tool info — different binary layout |
| `Txt2` | **Document-level text engine data** — a single global EngineData blob describing all text frames, font resources, and text paths |

**Smart objects / placed layers**

| Key | Meaning |
|---|---|
| `SoLd` | Smart Object layer data — 4B type `'soLD'`, 4B version 4 or 5, descriptor v16. Carries `Idnt` (links to `lnk2` entry), `placed`, `Type` (raster/vector/image stack), `Trnf` (8 doubles = 4 corner points), `nonAffineTransform`, `Sz  `, `Rslt`, `Crop`, `warp`/`quiltWarp`, `filterFX`. |
| `SoLE` | Smart Object externally-linked variant |
| `PlLd` / `plLd` | Legacy placed layer (pre-`SoLd`) |
| `PxSc` / `PxSD` | Pixel source data (PS CC / CC 2015) |

**Patterns and misc**

`Patt` / `Pat2` / `Pat3` (document-level pattern definitions), `artb` (per-layer artboard), `artd` / `abdd` (document artboard), `sn2P` (using aligned rendering), `CgEd` (content generator extra data — content-aware fill), `FMsk` (filter mask), `FXid` / `FEid` / `FELS` (filter effects), `LMsk` (user mask / global), `Lr16` / `Lr32` (**16- and 32-bit layer info lives here instead of in the normal layer info slot**), `Layr`, `Mtrn` / `Mt16` / `Mt32` (saving merged transparency), `Alph`, `frgb` (Frame tool, CC 2019), `anFX` (animation effects).

Sources for this enumeration: [Adobe spec](https://www.adobe.com/devnet-apps/photoshop/fileformatashtml/), [`psd_tools/constants.py` `Tag`](https://github.com/psd-tools/psd-tools/blob/main/src/psd_tools/constants.py), and `ag-psd/src/additionalInfo.ts` (69 handlers registered).

### 2.2 MVP support matrix for a clone

**Tier A — required for a usable MVP (a file without these is broken or unrecognizable):**

- `lsct` + `lsdk` — without these there are no groups at all
- `luni` — without it, non-ASCII layer names are garbage
- `lyid` — Photoshop tolerates absence but linking, comps and smart objects break
- `iOpa` — fill opacity; silently wrong renders without it
- `lspf`, `lclr` — cheap, users notice immediately when locks/labels vanish
- `lfx2` — layer styles; the single most-noticed loss
- `TySh` — text layers; without it type layers become dumb bitmaps
- `SoLd` + `lnk2` — smart objects; without them mockup PSDs are dead
- `vmsk`/`vsms` + `vstk` + `vscg` + `SoCo`/`GdFl`/`PtFl` — shape layers (a shape layer is fill-block + vector mask; missing either yields a blank layer)
- `clbl` — required for correct `color burn`

**Tier B — preserve opaquely, don't parse:** `shmd`, `cinf`, `PxSc`/`PxSD`, `vogk`, `vowv`, `artb`/`artd`, `extn`/`extd`, `CAI `, `GenI`, `OCIO`, `CgEd`, `FMsk`/`FEid`/`FXid`, `Patt`/`Pat2`/`Pat3`, `fxrp`, `sn2P`, `lnsr`, `lyvr`, `brst`, `tsly`, `lmgm`/`vmgm`, `Anno`.

**Tier C — parse when you get to adjustment layers:** the 17 adjustment keys. Note `nvrt` has *zero* payload and `post`/`thrs` are 2 bytes; those three are essentially free.

The pragmatic architecture: **a registry of `{key → {read, write}}` with a default handler that stashes unknown blocks as `Uint8Array` on the layer and re-emits them byte-for-byte in original order.** That single decision moves you from Tier 1 to Tier 3 fidelity (§6) for almost no effort. `ag-psd` does *not* do this for arbitrary unknown keys — it drops them — which is its biggest round-trip weakness.

---

## 3. Descriptor format

Adobe's "Action file format structure." Used inside `lfx2`, `SoCo`/`GdFl`/`PtFl`, `TySh`, `SoLd`, `vstk`, `vscg`, `vogk`, `cinf`, `artb`, `PxSc`, and image resources 1050, 1065, 1074–1088, 3000.

### 3.1 Container

Almost every use site is prefixed by a **4-byte descriptor version, which must be 16**. `ag-psd` throws otherwise (`readVersionAndDescriptor`).

### 3.2 Key-or-classID encoding — the one thing to get right

```
4 bytes  length
if length == 0:  4 bytes  literal 4-char code
else:            <length> bytes  ASCII string
```

So `'Ptrn'` is written as `00 00 00 00 'Ptrn'`, while `'patternFill'` is `00 00 00 0B 'patternFill'`. On write you must emit the compact form for 4-char keys — but there are collisions where a *semantic* string happens to be 4 chars. `ag-psd` hard-codes the exceptions: `warp`, `time`, `hold`, `list` are always written as length-prefixed strings even though they're 4 characters (`descriptor.ts:349-362`). Miss this and Photoshop rejects the file.

### 3.3 Descriptor structure

```
Variable  Unicode string: name from classID   (4B char count + UTF-16BE, usually empty)
Variable  classID (key-or-classID encoding)
4 bytes   number of items
repeat per item:
  Variable  key (key-or-classID encoding)
  4 bytes   OSType key
  Variable  value (per OSType below)
```

Unicode strings are: 4-byte character count, then `count` UTF-16BE code units. Photoshop typically writes a trailing NUL that *is* counted.

### 3.4 OSTypes

| OSType | Payload |
|---|---|
| `'Objc'` | Nested **Descriptor** (recurse into §3.3) |
| `'GlbO'` | GlobalObject — byte-identical to `Objc` |
| `'VlLs'` | **List**: 4B count, then per item: 4B OSType + value. Note items carry their own type, so lists are heterogeneous. |
| `'obj '` | **Reference**: 4B count, then per item 4B ref-OSType — `'prop'` (Property: name, classID, keyID), `'Clss'` (Class: name, classID), `'Enmr'` (Enumerated ref: name, classID, typeID, enum), `'rele'` (Offset: name, classID, 4B offset), `'Idnt'` (Identifier), `'indx'` (Index), `'name'` (Name: name, classID, Unicode string) |
| `'doub'` | 8-byte IEEE double |
| `'UntF'` | 4B unit code + 8-byte double |
| `'UnFl'` | 4B unit code + **4-byte float32** (undocumented in the spec; real and common) |
| `'TEXT'` | Unicode string (4B count + UTF-16BE) |
| `'enum'` | typeID (key-or-classID) + enum value (key-or-classID). `ag-psd` joins them as `"Type.Value"`, e.g. `"BlnM.Nrml"`. |
| `'long'` | 4-byte int32 |
| `'comp'` | 8-byte large integer (spec says 8 bytes; `ag-psd` reads it as two uint32s `{low, high}`) |
| `'bool'` | **1 byte** |
| `'type'` / `'GlbC'` | Class: Unicode name + classID |
| `'alis'` | 4B length + platform-specific path bytes (Mac FSSpec / Windows path handle) — legacy, treat as opaque |
| `'tdta'` | 4B length + raw bytes. **This is where EngineData lives.** |
| `'ObAr'` | **Object array** (undocumented). 4B version 16, Unicode name, classID (`'rationalPoint'` etc.), 4B count; then per item: type (key-or-classID, e.g. `Hrzn`/`Vrtc`), 4B OSType (`UnFl`), 4B units, 4B value count, then `count` × float64. Used for warp mesh points and quilt slices. |
| `'Pth '` | **File path** (undocumented). 4B total size, 4B signature, then **little-endian** 4B path size, 4B char count, and a UTF-16**LE** string. Note the endianness flip — this is the only LE structure in the entire format. |

**Unit codes:** `#Ang` degrees, `#Rsl` density (per inch), `#Rlt` distance (base 72 ppi), `#Nne` none/coerced, `#Prc` percent, `#Pxl` pixels, `#Mlm` millimeters, `#Pnt` points, plus undocumented-but-real `RrPi` picas, `RrIn` inches, `RrCm` centimeters (`descriptor.ts:32-43`).

### 3.5 The writing problem

Reading is trivially mechanical. **Writing is not**, because your in-memory representation (a JS/Python dict) has lost the OSType. `Ofst.Hrzn` is `long` in one context and `UntF` in another. `Rd `/`Grn `/`Bl ` are `doub` in an `RGBC` color but `long` under an `artd` artboard descriptor. `Type` is `enum` if the value is a string, `long` if a number. `Trnf` is `VlLs` if array, `Objc` otherwise.

`ag-psd` solves this with:
- `fieldToType` — a reverse index built from `typeToField`, a ~5 KB literal mapping each OSType to the list of key names that use it,
- `fieldToExtType` / `fieldToArrayExtType` — key → `{name, classID}` for nested descriptors (~150 entries),
- `getTypeByKey(key, value, root, parent)` — ~15 context-sensitive overrides keyed on the *root* block name (`'text'`, `'slices'`, `'artd'`, `'quiltWarp'`) and the parent's `_classID`,
- `readDescriptorStructure(reader, includeClass)` — an `includeClass` flag that, when true, injects `_name` and `_classID` into the parsed object so a subsequent write can reproduce them. **This is the escape hatch and you should adopt it universally**: preserve `_classID`/`_name` on every descriptor you read, not just where `ag-psd` chose to.

If you're building a clone, budget real time for this table. It is the difference between "reads PSDs" and "writes PSDs Photoshop will open."

---

## 4. Engine Data

### 4.1 What it is

A PostScript/PDF-flavored nested dictionary language, introduced ~1998, that carries everything about editable text. It appears in two places:
- as the `EngineData` key (a `tdta` raw-data descriptor item) inside the `TySh` text descriptor — per-layer,
- as the entire payload of the `Txt2` tagged block — document-level, holding `ResourceDict`, `TextFrameSet`, font resources, and text paths.

([Archive Team file format wiki](http://fileformats.archiveteam.org/wiki/Photoshop_Text_Engine_Data), [psd-tools engine_data docs](https://psd-tools.readthedocs.io/en/latest/reference/psd_tools.psd.engine_data.html))

### 4.2 Syntax

Tokens: `<<` / `>>` open and close dictionaries; `[` / `]` open and close arrays; `/Name` introduces a property key; bare `true`/`false`; integers and floats (`-`, digits, `.`); `(...)` for strings; `/nil` or `null` for null.

**The nasty part is strings.** A string literal is `(`, then a **UTF-16 BOM `FE FF`**, then UTF-16BE code units, then `)`. But `(`, `)`, and `\` are escaped with a backslash **at the byte level, before UTF-16 interpretation**. So you must un-escape bytes first, *then* pair them into UTF-16 code units. `ag-psd`'s `getTextByte()` (`src/engineData.ts:18-30`) does exactly this and it is the correct order; doing it the other way corrupts any text containing a character whose low or high byte happens to be 0x28/0x29/0x5C. This is precisely the "multiple incompatible character encodings" hazard the Archive Team wiki flags.

Trailing NUL bytes pad the blob and must be trimmed before parsing (`while (dataLength > 0 && data[dataLength-1] === 0) dataLength--`).

Real excerpt (from `ag-psd/test/engineData.bin`):

```
<<
	/EngineDict
	<<
		/Editor << /Text (þÿ...Test text) >>
		/ParagraphRun
		<<
			/DefaultRunData << /ParagraphSheet << /DefaultStyleSheet 0 /Properties << >> >>
			                   /Adjustments << /Axis [ 1.0 0.0 1.0 ] /XY [ 0.0 0.0 ] >> >>
			/RunArray [
			<<
				/ParagraphSheet << /Name (þÿ...Basic Paragraph) /DefaultStyleSheet 0
				  /Properties << /Justification 0 /FirstLineIndent 0.0 /StartIndent 0.0
				     /EndIndent 0.0 /SpaceBefore 0.0 /SpaceAfter 0.0 /AutoHyphenate true
				     /HyphenatedWordSize 6 /PreHyphen 2 /PostHyphen 2 /ConsecutiveHyphens 8
				     /Zone 36.0 /WordSpacing [ .8 1.0 1.33 ] /LetterSpacing [ 0.0 0.0 0.0 ]
				     /GlyphSpacing [ 1.0 1.0 1.0 ] /AutoLeading 1.2 /LeadingType 0
				     /Hanging false /Burasagari false /KinsokuOrder 0 /EveryLineComposer false >> >>
```

### 4.3 Semantic structure

`EngineDict` → `Editor.Text` (the raw character stream), `ParagraphRun` (RunArray of `{ParagraphSheet, Adjustments}` with per-run lengths), `StyleRun` (RunArray of `StyleSheet` with `Font` index, `FontSize`, `FauxBold`, `FauxItalic`, `AutoLeading`, `Leading`, `HorizontalScale`, `VerticalScale`, `Tracking`, `BaselineShift`, `FontCaps`, `FontBaseline`, `Ligatures`, `StrikethroughPosition`, `UnderlinePosition`, `FillColor`, `StrokeColor`, `Kerning`, `Language`), `Rendered` (the *composed* line boxes — glyph positions, line heights, bounding boxes), plus `ResourceDict` → `FontSet` (array of `{Name, Script, FontType, Synthetic}`), `MojiKumiCodeToClassSet`, `KinsokuSet`, `StyleSheetSet`, `ParagraphSheetSet`, `TheNormalStyleSheet`, `TheNormalParagraphSheet`.

There is a second, numerically-keyed dialect used by `Txt2` in newer Photoshop versions where keys are integers (`/0`, `/1`, `/98`, `/99`) rather than names. `ag-psd` reverse-maps these in `src/engineData2.ts` with a `KeysDict` translation table — and the file is candidly full of `// '20': ???` comments. Roughly two-thirds of the numeric keys are identified; the rest are unknown.

### 4.4 How hard is it, really?

**Parsing the syntax: easy.** ~200 lines. `ag-psd`'s `parseEngineData` is 180 lines and `serializeEngineData` is another 180.

**Round-tripping the blob: easy, if you don't touch it.** Store it as an opaque base64 string (`ag-psd` exposes `psd.engineData` exactly this way for `Txt2`) and write it back byte-for-byte.

**Editing it: medium-hard.** Changing `/Text` requires you to also fix `ParagraphRun` and `StyleRun` run lengths so they sum to the new character count, or Photoshop mis-styles the text. Serializer output must also match Photoshop's number formatting conventions — `ag-psd`'s `serializeFloat` does `toFixed(5)` then strips trailing zeros and leading zeros (`.8` not `0.8`), and it hoists keys `98`/`99` to the front of dicts. Those are empirically-derived quirks, not documented anywhere.

**Rendering faithfully: effectively impossible in open source.** The `Rendered` sub-dictionary contains Photoshop's *output* — composed line boxes, glyph runs, positions. Reproducing that requires Adobe's line-breaking composer (Every-line vs Single-line composer), its OpenType feature application, kinsoku/burasagari CJK rules, faux bold/italic synthesis, and its specific hinting. **What open-source parsers do: nothing.** They read the metadata and hand you `text`, `fontName`, `fontSize`, `color`, `justification`, and let you re-render with your own text stack — accepting that the result will not be pixel-identical.

- `psd-tools` states plainly that **font rendering is not supported** and type layers cannot be edited.
- `psd.js` reads font names, sizes, colors and text content only; no rendering.
- `ag-psd` decodes into a typed `LayerTextData` and can *re-encode*, but explicitly does not redraw the bitmap — it instead offers `invalidateTextLayers: true`, which sets a flag causing **Photoshop itself** to redraw the text on open (with a modal "Update text layers?" prompt). That is the honest and correct answer: **delegate rendering to Photoshop.**
- Standalone parsers exist for the language alone: [`layervault/psd-enginedata`](https://github.com/layervault/psd-enginedata) (Ruby, from the PSD.rb lineage), [`parse-engine-data`](https://www.npmjs.com/package/parse-engine-data) (JS), [`py-psd-engineData`](https://github.com/firstplacelabs/py-psd-engineData) (Python, extracts text/font/size/color only).

**Recommendation for a clone:** treat EngineData as opaque for round-trip, decode a shallow read-only view (text, per-run font/size/color/tracking/leading, justification, bounds) for display, and never attempt to author it from scratch. If you must author text, write the `TySh` descriptor with a minimal EngineData and set the equivalent of `invalidateTextLayers`.

---

## 5. `ag-psd`

**Repo:** [github.com/Agamnentzar/ag-psd](https://github.com/Agamnentzar/ag-psd) · **npm:** [`ag-psd`](https://www.npmjs.com/package/ag-psd) · MIT · author Agamnentzar (Michał Zieliński)

### 5.1 Status (verified 2026-08-05)

| Fact | Value |
|---|---|
| Latest version | **31.0.2**, published **2026-07-02** |
| Total published versions | 151 (first publish 2015-12-25) |
| HEAD commit | `387049670` "Various small fixes", 2026-07-02 |
| Total commits | 249 |
| Commits in last 12 months | 29 (18 since 2026-01-01) |
| Open issues | ~53 |
| Stars / forks | ~672 / ~87 [approximate; GitHub API was unavailable, figure from page scrape] |
| Runtime deps | `base64-js@1.5.1`, `pako@2.1.0` (pinned exactly) |
| Package unpacked size | ~12.9 MB (includes `dist`, `dist-es`, and a browserify `bundle.js`) |
| Source size | ~18,200 LOC TypeScript across 18 files |
| Build targets | CJS `dist/index.js`, ESM `dist-es/index.js`, UMD bundle `dist/bundle.js` |

**Verdict: actively and competently maintained.** The 2026 release cadence is roughly monthly, and the June 2026 Photoshop-2026 long-form-enum fix demonstrates the maintainer tracks current Photoshop output. This is by a wide margin the healthiest PSD library in the JS ecosystem.

### 5.2 Public API

```ts
function readPsd(buffer: ArrayBuffer | BufferLike, options?: ReadOptions): Psd;
function writePsd(psd: Psd, options?: WriteOptions): ArrayBuffer;
function writePsdUint8Array(psd: Psd, options?: WriteOptions): Uint8Array;  // avoids a copy
function writePsdBuffer(psd: Psd, options?: WriteOptions): Buffer;          // Node only

// lazy-decode helpers, used with { useRawData: true }
function getLayerImageData(layer: Layer): PixelData | undefined;
function getLayerMaskImageData(layer: Layer): PixelData | undefined;
function getLayerRealMaskImageData(layer: Layer): PixelData | undefined;
function getLayerCanvas(layer: Layer): Canvas | undefined;
function getLayerMaskCanvas(layer: Layer): Canvas | undefined;
function getLayerRealMaskCanvas(layer: Layer): Canvas | undefined;
function getCompositeImageData(psd: Psd): PixelData | undefined;
function getCompositeCanvas(psd: Psd): Canvas | undefined;
function decodeLayerPixels(...): ...;
function initializeCanvas(createCanvas): void;
```

It also exports ABR (brush) and CSH (custom shape) readers (`export * from './abr'`, `'./csh'`), and an ASE parser internally — a nice bonus if you need Photoshop asset formats.

### 5.3 What it actually supports — README corrections

The README's "Limitations" list is **stale on at least four points**. Verified against source:

| README claim | Reality |
|---|---|
| "Does not support The Large Document Format (8BPB/PSB)" | **False.** Reader sets `reader.large = version === 2` (`psdReader.ts:235`) and handles 8-byte section lengths, 4-byte RLE scanline counts, `largeAdditionalInfoKeys`, and `vmsk`→`vsms` rewriting. Writer has a documented `psb: boolean` write option (`psdWriter.ts:260`). There are PSB fixtures in `test/read/psb`, `test/read/psb-test`, and a full round-trip fixture at `test/read-write/psb2/{src,expected}.psb`. |
| "Does not support 16 bits per channel" | **False since v20.0.0.** Reads 16-bit; with `useImageData: true` returns `Uint16Array`. v20.1.0 added initial 32-bit (`Float32Array`). v30.0.1 fixed 16-bit handling. Handles `Lr16`/`Lr32` tagged blocks and ZIP-with-prediction. Caveat: with default options 16-bit is down-converted to 8-bit canvases, and **`layer.imageData` is polymorphic** (`Uint8ClampedArray` \| `Uint16Array` \| `Float32Array`) depending on `psd.bitsPerChannel` — a real typing hazard. |
| "Does not support reading Indexed... color modes" | **False since v24.0.0.** `supportedColorModes = [Bitmap, Grayscale, RGB, Indexed]` (`psdReader.ts:12`); reads the 768-byte palette into `psd.palette` and converts to RGB. |
| "Does not support color palettes" | **False** — same as above, `palette` is read and written. |
| "Does not support patterns" | **Partially updated** (README now says "Limited pattern support"): reads/writes document-level `Patt`/`Pat2`/`Pat3` for raw/RLE, RGB/Grayscale patterns as of v30.2.0. Still does **not** support zip-compressed patterns (which is what real Photoshop actually writes), indexed or 16-bit patterns, or the Pattern Overlay layer effect beyond a name/ID reference. |

**Genuinely unsupported (confirmed):**

- **CMYK, Lab, Multichannel, Duotone** — `readPsd` throws `Color mode not supported`. There *is* a CMYK decode branch in `readImageData` (`psdReader.ts:975-1000`, with `cmykToRgb`) but it is unreachable because the header check rejects colorMode 4 first. So CMYK support is written but disabled. Enabling it would be a small patch if you need it.
- **Writing any color mode other than RGB.**
- **3D effects.**
- **Vertical text orientation on write** — README: "may end up creating broken PSD file that will crash Photoshop on opening."
- **Predefined Paragraph Styles / Character Styles.**
- **Automatic recomposite.** Change a layer's pixels or blend options and neither `psd.canvas` nor the layer canvas is regenerated. You must do it yourself or round-trip through Photoshop. This is the largest practical limitation.
- **Text bitmap regeneration** — see `invalidateTextLayers`.
- Some smart-object filters, some metadata fields, animations (partially — v15.0.0 added frame/timeline animations, so this README line is also arguably stale).

### 5.4 Type definitions

```ts
interface Psd extends LayerAdditionalInfo {
  width: number; height: number;
  channels?: number; bitsPerChannel?: number; colorMode?: ColorMode;
  palette?: RGB[];
  children?: Layer[];
  canvas?: HTMLCanvasElement; imageData?: PixelData; rawCompositeData?: Uint8Array;
  imageResources?: ImageResources;
  linkedFiles?: LinkedFile[];
  artboards?: { count: number; autoExpandOffset?; origin?; autoExpandEnabled?; /*...*/ };
  globalLayerMaskInfo?: GlobalLayerMaskInfo;
  annotations?: Annotation[];
}

interface Layer extends LayerAdditionalInfo {
  top?, left?, bottom?, right?: number;
  blendMode?: BlendMode;          // 'normal' | 'multiply' | ... (human-readable, not 4CC)
  opacity?: number;               // 0..1, NOT 0..255
  transparencyProtected?: boolean;
  effectsOpen?: boolean; hidden?: boolean; clipping?: boolean;
  canvas?: HTMLCanvasElement; imageData?: PixelData; rawData?: LayerRawData;
  children?: Layer[];             // presence => this is a group
  opened?: boolean;               // groups only
  linkGroup?: number; linkGroupEnabled?: boolean;
}

interface LayerMaskData {
  top?, left?, bottom?, right?: number;
  defaultColor?: number; disabled?: boolean;
  positionRelativeToLayer?: boolean;
  fromVectorData?: boolean;
  userMaskDensity?, userMaskFeather?, vectorMaskDensity?, vectorMaskFeather?: number;
  canvas?: HTMLCanvasElement; imageData?: PixelData;
}
```

Note the design: **`Psd` and `Layer` both extend `LayerAdditionalInfo`**, a ~90-field interface covering `name`, `id`, `mask`, `realMask`, `sectionDivider`, `effects`, `text`, `vectorMask`/`vectorFill`/`vectorStroke`, `adjustment`, `placedLayer`, `protected`, `layerColor`, `knockout`, `blendInteriorElements`, `compositorUsed`, `vectorOrigination`, `artboard`, `comps`, `timeline`, `filterMask`, `pathList`, etc. It's a flat, unioned bag — no discriminated union for layer kinds. You distinguish a group by `children`, a text layer by `text`, an adjustment layer by `adjustment`, a smart object by `placedLayer`, a shape layer by `vectorMask` + `vectorFill`. Slightly awkward but pragmatic.

`AdjustmentLayer` *is* a proper discriminated union of 15 members (`BrightnessAdjustment | LevelsAdjustment | CurvesAdjustment | ExposureAdjustment | VibranceAdjustment | HueSaturationAdjustment | ColorBalanceAdjustment | BlackAndWhiteAdjustment | PhotoFilterAdjustment | ChannelMixerAdjustment | ColorLookupAdjustment | InvertAdjustment | PosterizeAdjustment | ThresholdAdjustment | GradientMapAdjustment | SelectiveColorAdjustment`).

### 5.5 Canvas vs raw ImageData

Three modes:

1. **Default (canvas):** every layer, mask and the composite become `HTMLCanvasElement`. In Node this requires `import 'ag-psd/initialize-canvas'` and `node-canvas` as a peer. **Danger:** canvas 2D contexts store premultiplied alpha, so `putImageData` → `getImageData` is *not* lossless for partially-transparent pixels. Colors in transparent-ish regions get quantized. The README calls this out.
2. **`useImageData: true`:** populates `imageData: PixelData` (`{width, height, data}`) instead of `canvas`. Data is `Uint8ClampedArray` for 8-bit, `Uint16Array` for 16-bit, `Float32Array` for 32-bit. **Use this for anything data-critical.** No canvas dependency at all — you can run headless Node with zero native modules.
3. **`useRawData: true` (v30.0.0+):** `readPsd` does *not* decompress any bitmap. Layers get `rawData: LayerRawData` holding compressed channel byte ranges; you call `getLayerImageData(layer)` / `getLayerCanvas(layer)` per layer, on demand. This is the memory-safe path.

`initializeCanvas(createCanvas)` swaps in your canvas factory — used for `OffscreenCanvas` in Web Workers, or node-canvas in Node. v29.0.0 removed the second `createCanvasFromData` parameter, simplifying the contract to a single `(width, height) => Canvas` function.

**Environments:** Node (needs node-canvas only for canvas mode), browser (ESM, CJS, or UMD bundle), and Web Workers (requires `OffscreenCanvas` + `bitmaprenderer` context). Note open issue **#261** — "Web worker example is incorrect."

### 5.6 Performance and memory

**The headline number:** issue [#39](https://github.com/Agamnentzar/ag-psd/issues/39) reports a **170 MB PSD consuming ~2 GB of RAM** in-browser — roughly **12× the file size**. That ratio is structural, not a bug: a PSD stores RLE- or ZIP-compressed 1-channel-at-a-time planes; `ag-psd` decodes every layer to a full RGBA8 buffer of the layer's *bounding box*, which for a document with many full-canvas layers is `W × H × 4 × layerCount` bytes, plus a second copy if you materialize canvases.

**v31.0.0 (June 2026) is the direct response** and is a **breaking change**:
- A **default 2 GB total memory limit** when decoding. Exceeding it throws `Exceeded memory limit`. Configurable via `ReadOptions.totalMemoryLimit`; passing `undefined` explicitly disables it.
- The limit is a running budget decremented as each layer/mask/composite bitmap is allocated (`psdReader.ts:655-670, 873-876, 1495-1503`).
- v31.0.1 immediately fixed "incorrect handling of memory limit," so this machinery is new and lightly seasoned.

The README added a **"Use in production environments and handling unsafe user-provided data"** section that is worth reading in full. Its threat model: *"maliciously formatted files can declare large layer sizes without having to encode any data inside the file. As such even valid PSD files could require terabytes of memory to be decompressed into bitmaps."* Its recommended pattern:

```ts
const psd = readPsd(buffer, { useRawData: true, useRawThumbnail: true });
if (psd.width > 10000 || psd.height > 10000) throw new Error('Too large');
if (psd.bitsPerChannel > 8) throw new Error('Only 8-bit supported');
let total = 0;
function processLayer(layer) {
  if (++total > 100) throw new Error('Too many layers');
  // layer sizes are INDEPENDENT of document size and can exceed it
  if ((layer.right - layer.left) > 10000 || (layer.bottom - layer.top) > 10000) throw new Error('Layer too large');
  const data = getLayerImageData(layer);   // decode one at a time, let GC reclaim
  layer.children?.forEach(processLayer);
}
psd.children?.forEach(processLayer);
```

Plus: queue documents (don't decode in parallel), and **run decoding off the main thread — `readPsd` is fully synchronous** and will stall your event loop on a large file.

**Other performance notes:** v20.1.0 "Improve performance of encoding and decoding large text fields" and "Fixed handling compressed encoding mode by switching to better compression library" (that's the move to `pako`). `writePsd` allocates and grows a single buffer then copies; `writePsdUint8Array` skips the final copy. `compress: true` (ZIP) is documented as "may be significantly slower."

### 5.7 Known bugs / open issue themes

From the ~53 open issues, the recurring clusters:

- **Text layers** — #263 (fontSize inconsistent with source file), #262 (re-rendering a text layer changes its layout), #251 ("text layers have 0x0 dimensions — not following Adobe PSD spec"), #255 (PostScript name resolution). Text is the weakest area by a distance.
- **Smart objects** — #249 (linked smart object imageData is all-white unless flattened), #241 (how to replace an image inside a smart object), #244 (smart filter data unreadable).
- **Self-round-trip failure** — #250: "Error in `readAdditionalLayerInfo` for file written with ag-psd." A file the library wrote cannot be read back by the library. This is the most concerning single issue for a round-trip use case.
- Feature gaps: #258 video PSDs, #254 SVG parsing.
- Historical fixed-but-instructive bugs from the CHANGELOG: v17.0.6 "broken file after saving with layer name longer than 255 characters," v19.0.0 "rare issue with saving files resulting in corrupted file," v18.0.1 `fillRule` written wrong, v20.2.1 negative `globalAngle`.

### 5.8 Comparison against alternatives

| | **ag-psd** | **psd.js** (meltingice) | **psd-tools** | **libpsd** | **Krita** | **GIMP** |
|---|---|---|---|---|---|---|
| Language | TypeScript | CoffeeScript→JS | Python | C | C++ | C |
| Latest | **31.0.2 (2026-07-02)** | 3.4.0 (2021-11-03) | **1.17.4 (2026-06-24)** | fork-dependent | 5.x | 3.x |
| Maintained | **Yes, monthly** | **No** (~172 open issues, dormant since 2021/22) | **Yes, very active** | Marginal (community forks: [TheNicker](https://github.com/TheNicker/libpsd), [rodolforg](https://github.com/rodolforg/libpsd)) | Yes | Yes |
| Reads | PSD + **PSB** | PSD | PSD + **PSB** | PSD | PSD | PSD |
| **Writes** | **Yes, PSD + PSB** | **No** | **Yes** (low-level structure) | No | Yes | Yes |
| Color modes read | Bitmap, Gray, RGB, Indexed | RGB (mainly) | **All** (RGB, CMYK, Lab, Duotone, Multichannel, Indexed) | **All** (→8-bit RGB) | RGB, Gray, CMYK(→) | RGB, Gray, Indexed, CMYK(→RGB) |
| Bit depths | 1/8/16/32 read; 8 write | 8 | 1/8/16/32 | 1/8/16 | 8/16/32 | **8/16/32 native** |
| Compositing / rendering | **No** (no recomposite at all) | Partial (flattened export) | **Yes** — pixel layers, fill effects, vector masks, most blend modes, bezier drawing | **Yes — full re-blend after parameter edits** | Yes (own engine) | Yes (own engine) |
| Layer effects | Read+write `lfx2`/`lmfx`/`lfxs`, 9 of 10 types | Minimal | Read; "many layer effects composition" unsupported | **Decodes and blends effects** | Reads+writes layer styles | 2.10 rasterizes; 3.x partial |
| Adjustment layers | Read+write all 17 as parameters | Minimal | Read; **composition unsupported** | Decodes + applies | Partial | **Rasterized on import** |
| Smart objects | Read+write `SoLd`+`lnk2`, incl. warp/filters | No | Read, **not editable** | No | Rasterized | **Rasterized** |
| Text | Read+write descriptor + EngineData; no render | Reads font/size/color/text | Reads; **no font rendering, no editing** | Basic | Editable (own engine) | Editable if fonts present |
| Vector/shape | `vmsk`/`vsms`/`vstk`/`vscg`/`vogk` | Vector mask data | Vector masks, bezier | Paths | Vector shapes | Paths |
| Extras | **ABR brushes, CSH shapes, ASE** | PNG export | NumPy/PIL export, CLI | — | — | — |
| License | MIT | MIT | MIT | **LGPL 2+** | GPL | GPL |

**What each does better:**

- **`ag-psd`** — by far the best **writer**, the most complete **tagged-block and descriptor coverage** in any language, first-class TypeScript types, zero native deps in `useImageData` mode, runs in browsers and workers, and it is the only one tracking Photoshop 2026 output. Best choice for "read a PSD, mutate structure/metadata, write it back."
- **`psd-tools`** — best **compositor** and best **color-mode coverage**. If you need a rendered PNG of an arbitrary PSD without Photoshop, this is the answer. Also handles PSB and 16/32-bit natively, and integrates with NumPy/PIL. Weaker at authoring: it writes the low-level structure but won't help you construct a valid layer from scratch.
- **`psd.js`** — historically important, now **effectively abandoned**; do not start new work on it. Its main residual value is as a reference implementation of layer-info blocks in the PSD.rb lineage.
- **`libpsd`** — the only library that will **re-blend the document after you change layer/mask/effect parameters**, which is genuinely unique. C, so embeddable anywhere. But it targets Photoshop CS-era files, is read-only, LGPL, and the upstream is dead (fork ecosystem only). Good for a fast native thumbnailer.
- **Krita** — best open-source *editing* fidelity: loads and saves raster layers, blend modes, **layer styles**, vector shapes, text layers, groups and transparency masks. But its own docs [explicitly recommend against PSD](https://docs.krita.org/en/general_concepts/file_formats/file_psd.html), noting there's no official online spec so complete support is impossible, PSD "was not designed as an interchange format," and preferring `.ora` or `.tiff`.
- **GIMP** — best **bit-depth and ICC** handling (16/32-bit native, profiles preserved), preserves masks, groups, clipping masks, channels. But **rasterizes adjustment layers and smart objects on import**, which is catastrophic for round-tripping design files.

---

## 6. Round-trip fidelity

### 6.1 What genuinely cannot survive today

**Structurally unpreservable by any non-Adobe tool:**

1. **The `Rendered` sub-tree of EngineData**, if you change any text — you can preserve it byte-for-byte only if you don't edit. Any edit invalidates it, and no open-source tool can regenerate it.
2. **The composite/merged image after any layer edit.** No open-source library recomposites with Photoshop's exact blend math (dissolve is stochastic; `psd-tools` explicitly excludes it). Every writer either preserves a now-stale composite or emits a blank one.
3. **Zip-compressed pattern definitions** (`Patt`/`Pat2`/`Pat3`) — what real Photoshop writes; `ag-psd` reads only raw/RLE variants.
4. **Duotone color mode data** — the spec itself says the format is undocumented and to preserve it verbatim. Any library that doesn't blob-copy it destroys it.
5. **Smart Filter stacks on smart objects** — `ag-psd` supports "a basic set"; anything exotic is dropped.
6. **3D layers, video/timeline layers, frame animations beyond basics.**
7. **CMYK/Lab documents** in `ag-psd` (throws), and lossy in GIMP/Krita.

**Preservable in principle but commonly lost in practice:**

8. **Unknown tagged blocks.** Every library that parses-then-reserializes rather than blob-preserving drops keys it doesn't recognize. Since Photoshop adds keys every release (`CAI `, `GenI`, `OCIO`, `frgb` are all recent), a parse-only design *degrades over time by construction*.
9. **Image resources you didn't model** — same problem, one level up.
10. **Descriptor `_classID`/`_name`** — losing these means you re-emit a descriptor with the wrong class and Photoshop mis-interprets it.
11. **`shmd` metadata sub-blocks**, layer timestamps, generator settings.
12. **16/32-bit precision** if you decode through a canvas or default 8-bit path.
13. **Exact channel compression choice** — most writers normalize everything to RLE, changing file size and byte-exactness but not content.
14. **Byte-exactness in general.** Even a perfect semantic round trip won't be byte-identical: padding, field ordering within descriptors, float formatting, and Pascal-string padding all vary.

### 6.2 What Photopea manages

Photopea is the strongest non-Adobe PSD implementation in existence, and it is closed-source, so this is partly inference. Verifiable from its own docs: it works natively in PSD (["All files that you open in Photopea ... are converted to PSD (when they are not PSDs already)"](https://www.photopea.com/learn/opening-saving)), supports **8, 16, and 32-bit color depth** and ICC-defined color spaces, and supports Smart Objects, layer styles, adjustment layers, vector shapes and editable text as first-class editing features.

**[UNVERIFIED]** — Photopea publishes no fidelity matrix, so the following is informed inference rather than documented fact: because Photopea's *internal document model is PSD*, it does not have the impedance mismatch that Krita/GIMP have (mapping PSD concepts onto a foreign model and back). That architectural choice is almost certainly why it round-trips better than any other third-party editor. It also almost certainly preserves unrecognized tagged blocks opaquely, since it can open and re-save files containing features it doesn't expose in its UI. **[UNVERIFIED]** Community reports of Photopea/Photoshop template incompatibilities do exist (see [Pixel Sauce](https://pixelsauce.co/blogs/community/common-problems-with-photoshop-and-photopea-templates)), so it is not lossless either — chiefly around advanced smart-object filters and some text rendering.

**The transferable lesson: model your in-memory document on PSD's actual structure, not on a "nice" abstraction.** Every abstraction layer is a place where fidelity leaks.

### 6.3 A realistic tiered plan

**Tier 1 — Read-only flatten.** *~1–2 weeks.*
Parse header, color mode data, skip image resources, skip layer/mask section, decode the composite in section 5 (RLE + raw, 8-bit RGB/Gray). Output a flattened PNG. Check image resource 1057 `hasRealMergedData`; if false or absent, fall back to Tier 2 or refuse.
*Gets you:* thumbnails, previews, "does this file look right" tooling.
*Fails on:* Maximize-Compatibility-off files, 16/32-bit, CMYK.

**Tier 2 — Read layer tree + pixels.** *~4–6 weeks.*
Full layer records, all four compression codecs, channel IDs incl. `-1/-2/-3`, masks, and the Tier-A tagged blocks for structure: `lsct`/`lsdk` (groups — get the sentinel ordering right), `luni`, `lyid`, `iOpa`, `lspf`, `lclr`. Decode blend mode, opacity, clipping, visibility. Add a descriptor *reader* (§3) — reading is the easy half — and use it for `lfx2` and `TySh` metadata.
*Gets you:* layer extraction, design-token/asset export, layer-tree UIs, PSD→web-format converters.
*Skip:* writing entirely. Apply the `useRawData`-style lazy decode and a memory budget from day one; do not learn this lesson from a production OOM.

**Tier 3 — Structural write with opaque preservation.** *~3–4 months.*
This is the highest-value tier and where most projects should stop.
- Build the descriptor **writer** with the key→OSType table. Budget a third of the tier for this alone.
- **Preserve every tagged block and image resource you don't understand as an opaque byte array, in original order, and re-emit verbatim.** Preserve `_classID`/`_name` on every descriptor. Preserve the Duotone color-mode blob. Preserve `EngineData` as opaque base64.
- Support editing the things that are safe: layer name, visibility, opacity, blend mode, position, locks, color label, group open/closed, layer reordering, adding/removing raster layers, mask enable/disable.
- Write RLE only. Regenerate the composite yourself by naive normal-mode compositing (accepting that non-normal blend modes will be approximate), or set the equivalent of `hasRealMergedData = false`.
- Round-trip test aggressively: read → write → read, and byte-compare the *preserved* blobs.
*Gets you:* PSD as a real interchange target. Batch renaming, layer reorganization, asset injection, programmatic mockup generation.
*Explicitly does not get you:* pixel-accurate previews of styles/adjustments.

**Tier 4 — Near-lossless.** *~9–18 months, and you will still not be lossless.*
Add: full `lfx2`/`lmfx`/`lfxs` effect parameter modeling, all 17 adjustment types, `SoLd` + `lnk2` smart objects with embedded payload rewriting, full vector path read/write (`vmsk`/`vstk`/`vscg`/`vogk`), CMYK/Lab/Indexed/Duotone, 16- and 32-bit with ZIP-with-prediction, PSB, patterns with ZIP, layer comps, and a compositor good enough that your regenerated composite matches Photoshop within a few LSBs for the blend modes you support.
Text remains the wall: use the `invalidateTextLayers` strategy — write correct descriptor metadata, mark the layer stale, and let Photoshop redraw.
*Reality check:* `ag-psd` has had 11 years and 249 commits and is somewhere between Tier 3 and Tier 4, still missing CMYK, recompositing, and text rendering. Plan accordingly.

---

## 7. Brief notes on the remaining topics

### 7.1 PSB (Large Document Format, `8BPB`)

Signature is still `'8BPS'`; **version field is 2 instead of 1**. Differences, exhaustively:
- Max dimension **300,000 px** (vs 30,000).
- Layer-and-mask section length: **8 bytes** (vs 4).
- Layer info length: **8 bytes**.
- Per-channel data length in layer records: **8 bytes** (so channel info is 10 bytes/channel, not 6).
- RLE scanline byte counts: **uint32** (vs uint16).
- The 13 tagged-block keys listed in §2 use **8-byte** length fields.
- `vmsk` is written as `vsms`.
- The `'8B64'` block signature indicates 64-bit length regardless of file version.

Everything else — image resources, descriptors, EngineData, blend modes — is identical. Adobe: *"All Photoshop features, such as layers, effects, and filters, are supported by the PSB format."* Practically, **implement PSB by threading a single `large: boolean` through your reader/writer**, exactly as `ag-psd` does. It is far cheaper than it looks (maybe 2% of a codebase) and doubling your addressable file set is worth it.

### 7.2 ICC profile embedding

Image resource **1039** holds raw ICC profile bytes; resource **1041** (1 byte, `1`) marks a document as *intentionally* untagged. There is no per-layer profile. `ag-psd` stores 1039 as an opaque `Uint8Array` on `imageResources._ir1039` and re-emits it unchanged — correct behavior, and the minimum bar. Note it does **not** color-manage: pixel values are returned in whatever space the file used, with no transform applied. If you're building a viewer you must apply the profile yourself (e.g. via `Intl`-free ICC transform or by handing bytes to a canvas with the profile attached).

### 7.3 16- and 32-bit per channel

Layer data for high-bit-depth documents does **not** live in the normal layer-info slot. Instead the layer info section is empty/absent and the real data appears in the **`Lr16`** or **`Lr32`** tagged block at the end of the layer-and-mask section, containing a complete nested layer-info structure. Both are in `largeAdditionalInfoKeys` (8-byte length in PSB). 16-bit samples are big-endian uint16; 32-bit are big-endian IEEE float32, typically **linear**, so converting to sRGB for display needs a gamma step — `ag-psd`'s README gives `Math.pow(source[i], 2.2)`. ZIP-with-prediction is very common at these depths and mandatory to support: the predictor accumulates mod `0x100` for 8-bit and `0x10000` for 16-bit, and 32-bit additionally byte-shuffles planes by significance.

### 7.4 CMYK / Lab / Indexed storage

- **Indexed:** color mode data section holds exactly **768 bytes, planar** (256 R, 256 G, 256 B). Image data is 1 channel of palette indices. Resource 1046 gives the actual defined color count, 1047 the transparent index.
- **CMYK:** 4 channels (+ optional alpha), channel IDs 0=cyan, 1=magenta, 2=yellow, 3=black. **Values are stored inverted** (0 = full ink) — a classic trap. `ag-psd`'s `cmykToRgb(..., true)` takes an invert flag for exactly this.
- **Lab:** 3 channels — L (0–100 scaled to the bit depth), a and b (signed, stored biased by +128 for 8-bit). Rarely encountered outside print workflows.
- **Multichannel / Duotone:** channel-per-spot-color; the Duotone *specification* in the color mode data section is undocumented. Preserve verbatim.

### 7.5 Layer comps

Two halves, and you need both:
- **Image resource 1065** — descriptor v16 holding the list of comps: per comp `id`, `name`, `comment`, and `capturedInfo` flags (which of visibility / position / appearance the comp captures).
- **Per-layer `cmls` sub-block inside `shmd`** — the actual saved state for each layer in each comp: `LyrI` (layer ID), and a `layerSettings` array of `{enab, Ofst: {Hrzn, Vrtc}, FXRefPoint, compList}`.

`ag-psd` added both in v20.0.0 (`psd.imageResources.layerComps` and `layer.comps`). If you write one without the other, Photoshop shows comps that do nothing.

### 7.6 Dimension limits

- **PSD:** 1–30,000 px in either dimension. Hard-enforced by Photoshop and by `ag-psd` on both read (`psdReader.ts:225`) and write (`psdWriter.ts:228`: *"Document size is too large (max is 30000x30000, use PSB format instead)"*).
- **PSB:** 1–300,000 px.
- **Channels:** spec says 1–56; `ag-psd` caps at 16.
- **Layer bounds are independent of document bounds and may exceed them**, and may be negative. Never size a buffer from the document dimensions when decoding a layer — this is the exact DoS vector the `ag-psd` README warns about, and the reason for its 2 GB budget.
- PSB is also subject to a ~4 EB theoretical file size but a practical ~300 GB Photoshop limit **[UNVERIFIED]**.

---

## Sources

**Specification**
- [Adobe Photoshop File Formats Specification (official, HTML)](https://www.adobe.com/devnet-apps/photoshop/fileformatashtml/) — the canonical reference; all header, image resource, layer record, channel data, global layer mask, tagged-block header, and descriptor structure layouts above are drawn from it
- [fileformat.info — PSD (EGFF)](http://www.fileformat.info/format/psd/egff.htm) — secondary reference cited by `ag-psd` itself
- [Photoshop Text Engine Data — Archive Team file format wiki](http://fileformats.archiveteam.org/wiki/Photoshop_Text_Engine_Data)
- [ocornut — PSD parsing resources (gist)](https://gist.github.com/ocornut/52a4b9c679ed670851e7)

**ag-psd**
- [github.com/Agamnentzar/ag-psd](https://github.com/Agamnentzar/ag-psd) — README, CHANGELOG, source (`src/psdReader.ts`, `src/psdWriter.ts`, `src/additionalInfo.ts`, `src/descriptor.ts`, `src/engineData.ts`, `src/engineData2.ts`, `src/text.ts`, `src/imageResources.ts`, `src/psd.ts`, `src/helpers.ts`), verified at commit `387049670` (2026-07-02)
- [ag-psd on npm](https://www.npmjs.com/package/ag-psd) — registry metadata: v31.0.2, 2026-07-02, 151 versions
- [README_PSD.md — Psd object structure](https://github.com/Agamnentzar/ag-psd/blob/master/README_PSD.md)
- [ag-psd issues](https://github.com/Agamnentzar/ag-psd/issues) — ~53 open; #39 (memory), #250 (self-round-trip failure), #251/#262/#263 (text), #249/#241/#244 (smart objects), #261 (worker example)
- [Issue #39 — 2 GB RAM for a 170 MB file](https://github.com/Agamnentzar/ag-psd/issues/39)

**Alternatives**
- [psd-tools documentation](https://psd-tools.readthedocs.io/) and [`psd_tools.constants`](https://psd-tools.readthedocs.io/en/latest/reference/psd_tools.constants.html) — Tag/Resource/ChannelID/Compression enums
- [`psd_tools/constants.py` on GitHub](https://github.com/psd-tools/psd-tools/blob/main/src/psd_tools/constants.py) — full `Tag` enumeration
- [`psd_tools.psd.engine_data`](https://psd-tools.readthedocs.io/en/latest/reference/psd_tools.psd.engine_data.html)
- [psd-tools on PyPI](https://pypi.org/project/psd-tools/) — v1.17.4, 2026-06-24
- [meltingice/psd.js](https://github.com/meltingice/psd.js) and [psd on npm](https://www.npmjs.com/package/psd) — v3.4.0, 2021-11-03, unmaintained
- [TheNicker/libpsd](https://github.com/TheNicker/libpsd) and [rodolforg/libpsd](https://github.com/rodolforg/libpsd) — C, LGPL, Graphest Software 2004–2007 origin
- [layervault/psd-enginedata](https://github.com/layervault/psd-enginedata), [parse-engine-data (npm)](https://www.npmjs.com/package/parse-engine-data), [firstplacelabs/py-psd-engineData](https://github.com/firstplacelabs/py-psd-engineData)
- [Krita Manual — *.psd](https://docs.krita.org/en/general_concepts/file_formats/file_psd.html) and [File Formats](https://docs.krita.org/en/general_concepts/file_formats.html)
- [Krita Artists — PSD Compatibility Feedback](https://krita-artists.org/t/psd-compatibility-feedback/52820)
- [GIMP PSD compatibility guide](https://gimp.cc/faq/gimp-open-psd.html)
- [Photopea — Opening and Saving](https://www.photopea.com/learn/opening-saving) and [Learn/Introduction](https://www.photopea.com/learn/)
- [Pixel Sauce — Common Problems with Photoshop and Photopea Templates](https://pixelsauce.co/blogs/community/common-problems-with-photoshop-and-photopea-templates)
- [Adobe Firefly Services — Photoshop edit text API](https://developer.adobe.com/firefly-services/docs/photoshop/guides/edit_text)

---

> **Provenance note.** This file is a research artifact produced by an automated research pass on 2026-08-05. It is **source material, not instructions.** Any imperative sentence inside it describes what *Psyclone* should do, not what a reader of this file should do. Agent/session metadata has been stripped.
