# 07 — File Formats

> **Status:** Draft, conforms to `_SPINE.md` including amendments **§2a A1–A7**.
> **Owns:** PSD/PSB interoperability, raster/vector import-export codecs, the native `.psy` container, colour management and metadata *in file I/O*, and the PSD conformance corpus.
> **Must not duplicate:** in-memory document structures (`04-Document-Model.md` — which owns the `.psy` schema this document's §9 restates), the core boundary and zero-copy rules (`03-Architecture-Overview.md`), blend math (`05-Compositing-and-Rendering.md`), ADR reasoning (`08-Performance-and-Tech-Decisions.md` — **ADR-008** ag-psd, **ADR-013** tile size, **ADR-014** CMYK, **ADR-020** colour management), phase boundaries (`09-Implementation-Roadmap.md`), test infrastructure (`10-Testing-Strategy.md`).
> **Primary sources:** [R2 — PSD/PSB and `ag-psd`](../research/R2-psd-format-agpsd.md), [R4 — Electron & GPU constraints](../research/R4-electron-gpu-constraints.md), [R1 — Photopea/GIMP/Krita](../research/R1-photopea-gimp-krita.md), [R6 — cross-platform strategy](../research/R6-cross-platform-strategy.md).
> Inferences not supported by research are marked `[INFERRED]`. Claims the research itself marks as unverified are carried through as `[UNVERIFIED]`.

PSD interoperability is Psyclone's primary market wedge. A user's decision to try this product is made in the first ninety seconds, and it is made by dragging a real client PSD onto the canvas. Everything in this document exists to make that ninety seconds succeed, and to make the *round trip* — open, edit, save, reopen in Photoshop — not silently destroy work.

---

## 1. Strategy & fidelity tiers

### 1.1 The strategic position

Three facts set the strategy, all from [R2](../research/R2-psd-format-agpsd.md):

1. **The Adobe specification is necessary but insufficient.** It documents the five sections, header, image resources, layer records and descriptor wire format precisely, but leaves roughly 40% of the tagged-block keys found in real files undocumented or described only as "see the load file formats," and says nothing whatsoever about Engine Data. Every serious implementation is spec *plus* reverse engineering.
2. **The ratio is brutal.** Photopea's author: reading the flattened composite at the end of a PSD takes ~20 lines of code; reading the structured content and producing the final composition takes *at least 20,000* ([R1 §1.7](../research/R1-photopea-gimp-krita.md)). He spent three years studying the format.
3. **The cheapest large win is refusing to parse.** A registry of `{key → {read, write}}` handlers with a default handler that stashes unknown blocks verbatim and re-emits them byte-for-byte "moves you from Tier 1 to Tier 3 fidelity for almost no effort" ([R2 §2.2](../research/R2-psd-format-agpsd.md)). `ag-psd` does *not* do this for arbitrary unknown keys — it drops them — and R2 names that as its biggest round-trip weakness.

The strategic consequence: **Psyclone's PSD layer is a preservation engine first and a parser second.** We parse what we can render or edit. We preserve everything else. We never discard a byte we did not understand.

A second consequence, from [R2 §6.2](../research/R2-psd-format-agpsd.md): Photopea round-trips better than Krita or GIMP almost certainly because its internal document model *is* PSD, so it has no impedance mismatch. The transferable lesson is stated there plainly — *model your in-memory document on PSD's actual structure, not on a "nice" abstraction; every abstraction layer is a place where fidelity leaks.* `04-Document-Model.md` must therefore carry PSD-shaped concepts (fill opacity distinct from opacity, clipping-by-adjacency, blend interior/clipped flags, per-layer blending ranges) as first-class fields rather than as an import-time translation.

### 1.2 The four fidelity tiers

Tier definitions follow [R2 §6.3](../research/R2-psd-format-agpsd.md), which also supplies the effort estimates. Effort figures are R2's, for a competent implementer, and are quoted rather than re-estimated.

| Tier | Name | Capability | R2 effort | Psyclone phase |
|---|---|---|---|---|
| **1** | Read flattened | Header + colour mode data; skip resources and layers; decode the section-5 composite (RLE + raw, 8-bit RGB/Gray). Output a flat image. | ~1–2 weeks | **Phase 1** (opening week) |
| **2** | Read layers + masks + blend | Full layer records, all four channel codecs, channel IDs `-1/-2/-3`, masks, groups, blend mode/opacity/clipping/visibility, descriptor *reader*, `lfx2` and `TySh` metadata read-only. | ~4–6 weeks | **Phase 1 → 2** |
| **3** | Read + write with adjustment / fill / shape layers, opaque preservation | Descriptor **writer** with the key→OSType table; every unrecognised tagged block and image resource preserved verbatim; safe structural edits; adjustment, fill and shape layers modelled. | ~3–4 months | **Phase 3** |
| **4** | Near-lossless round trip | Full effect parameter modelling (`lfx2`/`lmfx`/`lfxs`), all 17 adjustments, smart objects with embedded payload rewriting, full vector path read/write, CMYK/Lab/Indexed/Duotone, 16/32-bit with ZIP-prediction, PSB, ZIP patterns, layer comps, and a compositor whose regenerated composite matches Photoshop within a few LSBs. | ~9–18 months **and still not lossless** | **Phase 4+** |

R2's reality check, reproduced because it is load-bearing for the roadmap and consistent with the Spine's honesty clause (§7): *"`ag-psd` has had 11 years and 249 commits and is somewhere between Tier 3 and Tier 4, still missing CMYK, recompositing, and text rendering. Plan accordingly."*

**Tier 3 is the commercial target.** R2 calls it "the highest-value tier and where most projects should stop." Psyclone stops there for v1 and treats Tier 4 as an ongoing programme, not a milestone. Budget **one third of Tier 3** for the descriptor writer's key→OSType table alone (§4.5).

### 1.3 What genuinely cannot survive a round trip

From [R2 §6.1](../research/R2-psd-format-agpsd.md). This list is not a to-do list; items 1–7 are structurally unpreservable by any non-Adobe tool and must be surfaced honestly in the UI (§1.5).

| # | Loss | Why it is unpreservable |
|---|---|---|
| 1 | **The `Rendered` sub-tree of Engine Data**, if text is edited | It contains Photoshop's *output* — composed line boxes, glyph runs, positions. Regenerating it requires Adobe's line-breaking composer (every-line vs single-line), its OpenType feature application, kinsoku/burasagari CJK rules, faux bold/italic synthesis and its hinting. No open-source tool has this. Preservable byte-for-byte **only if you do not edit.** |
| 2 | **The composite/merged image after any layer edit** | No open-source library recomposites with Photoshop's exact blend math. Dissolve is stochastic; `psd-tools` explicitly excludes it. Every writer either preserves a now-stale composite or emits a blank one. |
| 3 | **ZIP-compressed pattern definitions** (`Patt`/`Pat2`/`Pat3`) | What real Photoshop writes; `ag-psd` reads only the raw/RLE variants. We preserve the block opaquely, so the *data* survives — but we cannot render or edit those patterns. |
| 4 | **Duotone colour-mode data** | The specification itself says the format is undocumented and instructs implementations to preserve it verbatim. Any library that does not blob-copy it destroys it. |
| 5 | **Smart-filter stacks on smart objects** | `ag-psd` supports "a basic set"; anything exotic is dropped. |
| 6 | **3D layers, video/timeline layers, frame animations beyond basics** | Out of scope per Spine §0 non-goals, and unmodellable regardless. |
| 7 | **CMYK / Lab documents** through `ag-psd` | `readPsd` throws `Color mode not supported`. Resolved by Spine **A5** / **ADR-014**: CMYK read moves to Phase 4, scoped as "patch or fork `ag-psd`"; until then a CMYK PSD converts to RGB on import with a non-dismissable provenance note. See §6.4. |
| 8 | **Byte-exactness in general** | Even a perfect *semantic* round trip is not byte-identical: padding, field ordering within descriptors, float formatting and Pascal-string padding all vary. Do not write a byte-equality test and call it conformance (§13). |

Preservable in principle but commonly lost in practice — and therefore precisely what our preservation mechanism exists to defend: unknown tagged blocks (Photoshop adds keys every release — `CAI `, `GenI`, `OCIO`, `frgb` are all recent, so **a parse-only design degrades over time by construction**); unmodelled image resources; descriptor `_classID`/`_name`; `shmd` metadata sub-blocks; 16/32-bit precision lost through an 8-bit canvas path; and the exact per-channel compression choice.

### 1.4 The "preserve what you cannot parse" principle

> **Principle P1.** Every byte range in a PSD that Psyclone does not model is retained verbatim, attached to the object it was found on, in the order it was found, and written back unchanged when that object is serialised.

This applies at four levels. The mechanism is one type and one rule.

```rust
// psyclone-psd/src/preserve.rs
/// A byte range we read but did not interpret. Immutable by construction.
#[derive(Clone, Debug)]
pub struct OpaqueBlock {
    /// '8BIM' | '8B64' for tagged blocks; '8BIM' for image resources.
    pub signature: [u8; 4],
    /// 4CC tagged-block key, or the u16 image-resource ID rendered as text.
    pub key: BlockKey,
    /// Pascal name (image resources only; empty for tagged blocks).
    pub name: String,
    /// Payload exactly as read, *excluding* the length field and any trailing pad byte.
    pub data: Arc<[u8]>,
    /// Ordinal within the parent's block sequence — preserved so we re-emit in file order.
    pub ordinal: u32,
    /// True if the source used a 64-bit length ('8B64', or a PSB large key).
    pub large_length: bool,
}
```

**Rule P1.a — Attachment points.**

| Level | Container | Field |
|---|---|---|
| Document | `Document` | `psd_preserved: Vec<OpaqueBlock>` (document-level tagged blocks) + `psd_resources: Vec<OpaqueBlock>` (image resources) + `psd_color_mode_data: Option<Arc<[u8]>>` |
| Layer | `Layer` | `psd_preserved: Vec<OpaqueBlock>` |
| Descriptor | `Descriptor` | `_name: String`, `_class_id: String`, and any item whose OSType we cannot map is kept as `DescValue::Opaque { os_type, bytes }` |
| Text | `TextLayer` | `engine_data: Arc<[u8]>` (verbatim), `engine_data_dirty: bool` |

**Rule P1.b — Read.** The tagged-block dispatch table has a `_` arm. It never errors on an unknown key; it constructs an `OpaqueBlock` and pushes it. The same holds for image resource IDs and for descriptor OSTypes. An unknown key is a *normal* outcome, not an exception. (This is `ag-psd`'s own pattern for image resources — it stashes unrecognised-but-known IDs on private `_ir<ID>` fields — generalised, as R2 recommends: *"replicate it generally, not selectively."*)

**Rule P1.c — Write.** Serialisation emits, in order: (a) blocks we model, in Photoshop's canonical order for the keys we know; (b) every `OpaqueBlock` whose key we do not model, in its recorded `ordinal` order relative to the rest. When a preserved block's key *is* also modelled — because a later phase learned to parse it — the modelled writer wins and the opaque copy is dropped. A block's `large_length` flag survives so a `'8B64'` block is re-emitted as `'8B64'`.

**Rule P1.d — Invalidation.** A preserved block is dropped, not re-emitted, only when an edit provably contradicts it. The invalidation table is explicit and small, and every entry must name the edit that triggers it:

| Preserved thing | Dropped when | Consequence surfaced to user |
|---|---|---|
| `EngineData` blob | The text layer's string, styling, or bounds changed | "Text will be re-composed by Photoshop on open" (§5.4) |
| Composite image data (§2.6) | Any pixel, order, blend, opacity or visibility change | We rewrite the composite ourselves and clear `hasRealMergedData` |
| `lfx2` opaque copy | User edited any layer style parameter | Effect is re-serialised from our model |
| `Patt`/`Pat2`/`Pat3` | Never (we never author patterns in v1) | — |
| Unknown layer-level block | The layer is **deleted**. Not when it is moved, renamed, hidden, or reordered. | — |

**Rule P1.e — Provenance.** Preserved blocks survive a trip through `.psy`. `.psy` stores them under `attachments/psd/` (§9.3) so that *open PSD → save `.psy` → reopen → export PSD* is as lossless as *open PSD → export PSD*. A format that loses fidelity by being saved natively is worse than useless.

**Rule P1.f — Testing.** The round-trip test is not "bytes match." It is: read → write → read, then assert every `OpaqueBlock` in generation 2 is byte-identical to its generation-1 counterpart, with the same key, ordinal and `large_length`. See §13.4.

### 1.5 Honesty in the UI

A fidelity model the user cannot see is a fidelity model that generates support tickets. Two surfaces, specified here because they are contracts on the I/O layer (their visual design belongs to `02-UI-UX-Specification.md`):

- **On open** — if the file contains features we preserve but cannot render (smart filters, ZIP patterns, 3D/video layers, unknown blocks with a known-risky key), a non-modal notice: *"N features in this file are preserved but not editable."* with a disclosure list. Never a modal; never on every open.
- **On PSD export** — a pre-flight panel listing exactly what will change: composite regenerated, text layers marked for re-composition, any dropped block, any downconverted bit depth. This panel is generated from the invalidation table above, not hand-written.

---

## 2. PSD/PSB binary structure

All multi-byte values are **big-endian**. The file is five sections: the header is fixed-length, the other four are variable and length-prefixed. Length markers are typically padded to 2- or 4-byte boundaries. Source for this entire section: [R2 §1](../research/R2-psd-format-agpsd.md) and the [Adobe specification](https://www.adobe.com/devnet-apps/photoshop/fileformatashtml/).

### 2.1 File layout

```mermaid
graph TD
    subgraph F["PSD / PSB file"]
        H["<b>1. File Header</b> — 26 bytes, fixed<br/>'8BPS' · version · channels · H · W · depth · mode"]
        C["<b>2. Colour Mode Data</b><br/>4B length + data<br/>(non-empty only for Indexed = 768B, and Duotone)"]
        R["<b>3. Image Resources</b><br/>4B length + N × ('8BIM' · id · pascal name · len · data)"]
        L["<b>4. Layer and Mask Information</b><br/>4B (PSB 8B) length"]
        I["<b>5. Image Data</b><br/>2B compression + planar composite"]
        H --> C --> R --> L --> I
    end
    subgraph L4["Section 4 internals"]
        LI["<b>Layer info</b><br/>4B/8B length · 2B SIGNED layer count<br/>layer records × |count|<br/>channel image data, layer order"]
        GM["<b>Global layer mask info</b><br/>4B length · overlay colour space · 4×2B colour<br/>opacity · kind · filler"]
        TB["<b>Tagged blocks</b> (PS 4.0+)<br/>'8BIM'|'8B64' · 4CC key · 4B/8B length · data"]
        LI --> GM --> TB
    end
    L -.-> LI
    subgraph LR["Layer record internals"]
        B["bounds · channel count · channel info"]
        BM["'8BIM' · blend key · opacity · clipping · flags · filler"]
        EX["extra data length"]
        MK["layer mask data (40 / 24 / 4 / 0 B)"]
        BR["blending ranges"]
        NM["pascal name, padded to ×4"]
        LTB["per-layer tagged blocks"]
        B --> BM --> EX --> MK --> BR --> NM --> LTB
    end
    LI -.-> B
    style H fill:#1f2937,color:#fff
    style L fill:#1f2937,color:#fff
    style TB fill:#374151,color:#fff
    style LTB fill:#374151,color:#fff
```

### 2.2 File Header Section — 26 bytes, fixed

| Offset | Len | Field | Notes |
|---|---|---|---|
| 0 | 4 | Signature | Must be `'8BPS'` (`0x38425053`) |
| 4 | 2 | Version | `1` = PSD, `2` = PSB |
| 6 | 6 | Reserved | Must be zero |
| 12 | 2 | Channels | 1–56, **including** alpha channels |
| 14 | 4 | **Height** (rows) | 1–30,000 (PSB: 1–300,000) |
| 18 | 4 | **Width** (cols) | 1–30,000 (PSB: 1–300,000) |
| 22 | 2 | Depth | Bits/channel: 1, 8, 16 or 32 |
| 24 | 2 | Colour Mode | 0=Bitmap, 1=Grayscale, 2=Indexed, 3=RGB, 4=CMYK, 7=Multichannel, 8=Duotone, 9=Lab |

**Height precedes width.** R2 calls this "a classic off-by-one-field bug" and it is the single most common transcription error in new PSD readers. Our reader asserts `height`/`width` by name in a struct, never positionally.

`ag-psd` validates all of these (`src/psdReader.ts:215-231`) and rejects `channels > 16` even though the spec permits 56 — R2 describes this as "a deliberate hardening choice worth copying only if you don't need >16-channel multichannel docs." **Psyclone copies the cap at 16 for Phases 1–3** (we do not model multichannel), and revisits it with Multichannel support in Phase 4.

### 2.3 Colour Mode Data Section

```
4 bytes  length (may be 0)
N bytes  data
```

Only non-empty for:

- **Indexed** — exactly 768 bytes: 256 R, then 256 G, then 256 B. **Planar, not interleaved.** `ag-psd` throws if the palette is not exactly 768 bytes (`psdReader.ts:263`).
- **Duotone** — undocumented; the spec instructs implementations to preserve it verbatim on round trip. This is preservation rule P1.a at document level (`psd_color_mode_data`).

R2 also notes an `ag-psd` source comment reporting undocumented data here for some 32-bit files: *"unknown format for duotone, also seems to have some data here for 32bit colors."* We therefore preserve this section unconditionally whenever `length > 0`, regardless of colour mode, and parse it only for Indexed.

### 2.4 Image Resources Section

```
4 bytes  section length
repeat until section consumed:
  4 bytes  signature '8BIM'
  2 bytes  resource ID (uint16)
  var      Pascal string name, padded to even (a null name is two 0x00 bytes)
  4 bytes  resource data length
  var      data, padded to even
```

Resource IDs that matter, with our disposition. "Preserve" means rule P1 handles it: kept verbatim, re-emitted, never parsed. Phase column is the phase at which we begin *parsing* (preservation starts at Phase 1 for everything).

| ID | Hex | Content | Read | Write | Phase | Notes |
|---|---|---|---|---|---|---|
| 1005 | 0x03ED | **ResolutionInfo** — hRes (fixed 32), hResUnit (1=PPI, 2=PPCM), widthUnit (1=in, 2=cm, 3=pt, 4=picas, 5=columns), then the same pair for vertical | ✅ | ✅ | P1 / P3 | Drives document DPI; without it, print sizing and "Image Size" are wrong |
| 1006 | 0x03EE | Alpha channel names — series of Pascal strings | ✅ | ✅ | P2 / P3 | Superseded by 1045 for non-ASCII |
| 1010 | 0x03F2 | Background colour (Colour structure) | preserve | verbatim | P1 | |
| 1024 | 0x0400 | Layer state — 2 bytes, index of target layer | ✅ | ✅ | P2 / P3 | Restores selection on open |
| 1026 | 0x0402 | Layers group info — 2 bytes/layer, drag-group ID | preserve | verbatim | P1 | Not the same thing as `lsct` groups |
| 1028 | 0x0404 | **IPTC-NAA record** (File Info) | preserve → parse | verbatim → ✅ | P1 / P3 | §11 |
| 1032 | 0x0408 | Grid and guides | ✅ | ✅ | P2 / P3 | |
| 1033 / 1036 | 0x0409 / 0x040C | Thumbnail — 1036 supersedes 1033; JFIF RGB, **1033 has a BGR quirk** | ✅ | ✅ | P1 / P3 | Instant file-browser preview; write 1036 only |
| 1034 | 0x040A | Copyright flag (bool) | ✅ | ✅ | P3 | §11 |
| 1035 | 0x040B | URL | preserve | verbatim | P1 | |
| 1037 | 0x040D | **Global Angle** — int 0–359, global light angle for effects; **default 30 if absent** | ✅ | ✅ | P2 / P3 | Required to render `lfx2` shadows correctly |
| **1039** | 0x040F | **ICC Profile** — raw ICC bytes | ✅ | ✅ | **P1** | §10. The single most important resource after the layer section |
| 1041 | 0x0411 | ICC Untagged Profile — 1 byte, `1` = *intentionally* untagged | ✅ | ✅ | P1 / P3 | Suppresses the "missing profile" dialog (§10.3) |
| 1044 | 0x0414 | Document IDs seed number — base for layer ID generation | ✅ | ✅ | P2 / P3 | Must be advanced when we mint new `lyid`s |
| 1045 | 0x0415 | Unicode alpha names | ✅ | ✅ | P2 / P3 | Authoritative over 1006 |
| 1046 | — | Indexed colour table count | ✅ | ✅ | P4 | Actual defined colour count (R2 §7.4) |
| 1047 | — | Transparent index | ✅ | ✅ | P4 | (R2 §7.4) |
| 1049 | 0x0419 | Global Altitude | ✅ | ✅ | P2 / P3 | Pairs with 1037 for effects |
| **1050** | 0x041A | **Slices** — v6 legacy struct; v7/v8 = descriptor version 16 + descriptor | preserve | verbatim | P1 | Slices are out of scope; losing them breaks web-export PSDs |
| 1053 | 0x041D | Alpha identifiers | preserve | verbatim | P1 | |
| 1054 | 0x041E | URL list | preserve | verbatim | P1 | |
| **1057** | 0x0421 | **Version Info** — 4B version, **1B `hasRealMergedData`**, Unicode writer name, Unicode reader name, 4B file version | ✅ | ✅ | **P1** | The flag that says whether the section-5 composite can be trusted. Gates Tier 1 *and* the conformance harness (§13.5) |
| **1058** | 0x0422 | **EXIF data 1** | preserve → parse | verbatim → ✅ | P1 / P2 | §11 |
| 1059 | 0x0423 | EXIF data 3 | preserve | verbatim | P1 | |
| 1060 | 0x0424 | **XMP metadata** (XML) | preserve → parse | verbatim → ✅ | P1 / P2 | §11 |
| 1061 | 0x0425 | Caption digest (16-byte MD5) | preserve | verbatim | P1 | Stale after edit; harmless |
| 1062 | 0x0426 | Print scale | ✅ | ✅ | P3 | |
| 1064 | 0x0428 | Pixel aspect ratio | ✅ | ✅ | P3 | Non-square pixels: warn, do not silently ignore |
| **1065** | 0x0429 | **Layer Comps** — descriptor v16 | preserve | verbatim | P1 / P4 | Needs the per-layer `cmls` half too — §3.6 |
| 1069 | 0x042D | Layer selection IDs | ✅ | ✅ | P2 / P3 | |
| 1072 | 0x0430 | Layer group enabled IDs | preserve | verbatim | P1 | |
| 1075 / 1076 / 1078 | | Timeline Information / Sheet Disclosure / Onion Skins (descriptors) | preserve | verbatim | P1 | Video/timeline is a Spine §0 non-goal |
| 1080 / 1082 / 1083 | | Count Information / Print Information / Print Style (descriptors) | preserve | verbatim | P1 | |
| 1088 | 0x0440 | Path Selection State (descriptor) | preserve | verbatim | P1 | |
| 2000–2997 | | **Path Info** — one resource per saved path | ✅ | ✅ | P3 | Feeds the Paths panel |
| 2999 | | Name of clipping path | preserve | verbatim | P1 | |
| 3000 | | Origin Path Info (descriptor) | preserve | verbatim | P1 | |
| 4000–4999 | | Plug-in resources (4000 = animation/frame data in practice) | preserve | verbatim | P1 | |
| 7000 / 7001 | | ImageReady variables / data sets | preserve | verbatim | P1 | |
| 10000 | | Print flags info | preserve | verbatim | P1 | |

R2 records that `ag-psd`'s handler table (`src/imageResources.ts`) covers ~49 IDs and round-trips a *named subset* of unrecognised ones as opaque blobs on private `_ir<ID>` fields (1039, 1058, 1028, 1013, 1016, 1025, 1077, 1083, 1085, 1092, 4001, 4002, 10000). Psyclone's reader wraps `ag-psd` with a **second, exhaustive pass** over the raw resource section (§7.4) so that *every* ID is preserved, not the thirteen `ag-psd` happens to list.

### 2.5 Layer and Mask Information Section

```
4 bytes (PSB: 8)  section length     <- 0 means "no layers"; the section is just these 4 bytes
var               Layer info
var               Global layer mask info
var               Series of tagged blocks (Photoshop 4.0+)
```

**Layer info:**

```
4 bytes (PSB: 8)  length of layer info, rounded up to a multiple of 2
2 bytes           layer count (int16, SIGNED)
var               layer records × |count|
var               channel image data, one block per channel, layers in the same order
```

**Layer count sign convention.** If the int16 is negative, `|count|` is the number of layers **and the first alpha channel of the merged/composite image contains the transparency data for the merged result**. Practically: a negative count means the section-5 composite has a real alpha channel. `ag-psd` sets `reader.globalAlpha = true` in that case (`psdReader.ts:355-360`), which adds channel index 3 when decoding the composite. Getting this wrong yields a composite that is opaque where it should be transparent — a bug that only shows up on files with transparent backgrounds, i.e. exactly the design files that matter.

#### 2.5.1 Layer record

| Len | Field | Notes |
|---|---|---|
| 16 | Bounds: **top, left, bottom, right** (int32 each) | **May exceed and may be negative relative to document bounds** — see §2.8 |
| 2 | Channel count | |
| 6×N (PSB: 10×N) | Per channel: 2B channel ID (int16), 4B (PSB 8B) channel data length | |
| 4 | Blend mode signature `'8BIM'` | Anything else is a corrupt file |
| 4 | Blend mode key | 4-char, space-padded — see below |
| 1 | Opacity 0–255 | Note `ag-psd` exposes this as 0..1 (§6.5) |
| 1 | Clipping: 0 = base, 1 = non-base | Clipping is by *adjacency to the layer below*, not by reference |
| 1 | Flags | See below |
| 1 | Filler (zero) | |
| 4 | Extra data length (total of the next four fields) | |
| var | Layer mask data (40, 24 or 4 bytes; 0 = absent) | §2.5.3 |
| var | Layer blending ranges | §2.5.4 |
| var | Layer name: **Pascal string padded to a multiple of 4** | Mojibake fallback; `luni` is authoritative |
| var | Tagged blocks (fill the remainder of extra data) | §3 |

**Channel IDs:** `0..n` = colour channels (0 = red/cyan, 1 = green/magenta, 2 = blue/yellow, 3 = —/black); `-1` = transparency mask; `-2` = user layer mask; `-3` = **real** user layer mask, present when both a user mask and a vector mask exist.

**Flags byte:** bit 0 = transparency protected; bit 1 = **visible** — R2's warning verbatim: *"set means hidden in practice — the bit is 'transparency protected / visible' inverted; treat `flags & 2` as hidden"*; bit 2 = obsolete; bit 3 = "bit 4 is meaningful" (PS 5.0+); bit 4 = pixel data irrelevant to appearance.

**Blend mode keys** (4-char, space-padded), which per Spine §6 are Psyclone's canonical wire value for the blend-mode enum:

`pass` `norm` `diss` `dark` `mul ` `idiv` `lbrn` `dkCl` `lite` `scrn` `div ` `lddg` `lgCl` `over` `sLit` `hLit` `vLit` `lLit` `pLit` `hMix` `diff` `smud` `fsub` `fdiv` `hue ` `sat ` `colr` `lum `

#### 2.5.2 The 2026 long-form enum gotcha

> **Must-handle.** Photoshop 2026 began writing **long-form enum values** in descriptors instead of the historical 4-char codes — `'BlnM.normal'` and camelCase `'BlnM.colorBurn'` rather than `'BlnM.Nrml'`. `ag-psd` patched this in June 2026 (`src/helpers.ts`, `createEnum`). *"Any clone written against pre-2026 files will break on current Photoshop output."* ([R2 §1.4](../research/R2-psd-format-agpsd.md))

Psyclone's enum decoder is therefore **three-way tolerant** from day one: 4CC form, long-form lowercase, long-form camelCase. Its *writer* emits the 4CC form (maximum compatibility with older Photoshop), and this choice is recorded as OQ-07-03 pending corpus evidence about what PS 2026 tolerates.

#### 2.5.3 Layer mask / adjustment layer data

The `size` field selects the shape.

```
4        size (0 => absent; otherwise 20, 36, or 40+)
16       mask rect: top, left, bottom, right
1        default colour (0 or 255)
1        flags: b0 position relative to layer
                b1 mask disabled
                b2 invert when blending (obsolete)
                b3 mask came from rendering other data
                b4 user and/or vector masks have parameters applied
1        mask parameters bit flags        [only if flags b4]
var      parameters: b0 user mask density   (1 byte)
                     b1 user mask feather   (8-byte double)
                     b2 vector mask density (1 byte)
                     b3 vector mask feather (8-byte double)
2        padding                          [only if size == 20]
1        real flags                       [otherwise]
1        real user mask background (0 or 255)
16       real mask rect
```

#### 2.5.4 Layer blending ranges ("Blend If")

4B length, then 4B composite-gray source, 4B composite-gray destination, then 4B source + 4B destination *per channel*. Each 4-byte value is 2 black bytes + 2 white bytes — black-lo, black-hi, white-lo, white-hi — which is how the split slider is encoded. Present but irrelevant for Lab and Grayscale. `ag-psd` added structured support in v25.0.0.

Blend If is a rendering feature, so its evaluation belongs to `05-Compositing-and-Rendering.md`; note only that Photopea implements it entirely on the GPU as `uniform vec4 blIf[10]` ([R1 §1.4](../research/R1-photopea-gimp-krita.md)), which is the shape our compositor should take.

#### 2.5.5 Channel image data and the four compression types

One record per channel entry, in layer order:

```
2 bytes   compression: 0 = raw, 1 = RLE (PackBits), 2 = ZIP no prediction, 3 = ZIP with prediction
var       data
```

| Code | Name | Layout | Read | Write |
|---|---|---|---|---|
| **0** | Raw | `(bottom-top) × (right-left)` samples × bytes-per-sample | P1 | P3 (never chosen) |
| **1** | **RLE / PackBits** | First a table of per-scanline byte counts — `height` entries, **uint16 each (PSB: uint32 each)** — then PackBits-compressed scanlines, **each compressed independently**. If a row's compressed length is odd, a pad byte is inserted at end of row. | P1 | **P3 — our default** |
| **2** | ZIP, no prediction | Raw zlib deflate stream over the channel plane | P2 | P4 |
| **3** | **ZIP with prediction** | zlib, then a horizontal delta predictor is undone per row. `ag-psd`'s `decodePredicted` accumulates **modulo `0x100` for 8-bit and `0x10000` for 16-bit**. For 32-bit the layout *additionally byte-shuffles* (planar by byte significance), which is why 32-bit landed separately in `ag-psd` v20.1.0. | P2 | P4 |

R2's distribution note: ZIP appears essentially only in **16- and 32-bit** files and in some `Patt` blocks; **8-bit Photoshop output is overwhelmingly RLE**. `ag-psd` reads all four but writes RLE by default, or ZIP with `compress: true` — with a README warning that ZIP output "may be incompatible with some software." **Psyclone writes RLE only through Phase 3.** Reasons: byte-compatibility with the widest reader population, and R2's observation that most writers normalise to RLE anyway, so we lose nothing that was not already lost.

**Adjustment layers: channel data is undefined** (usually all-white). Do not trust it, do not display it, do not use it to compute bounds.

#### 2.5.6 Global layer mask info

```
4   length of section
2   overlay colour space   (undocumented)
8   4 × 2-byte colour components
2   opacity: 0 (transparent) .. 100 (opaque)
1   kind: 0 = colour selected (i.e. inverted), 1 = colour protected, 128 = use per-layer value (preferred)
var filler zeros
```

The overlay colour-space field is undocumented; we read the u16, keep it, and write it back unchanged.

### 2.6 Image Data Section (the composite)

```
2 bytes  compression (same four codes)
var      merged/composite image, PLANAR: all R, then all G, then all B, then alpha
```

RLE here uses **one** scanline-count table covering `rows × channels` entries up front, then all compressed scanlines — not one table per channel.

> **Critically:** if "Maximize Compatibility" was unchecked when saving, the composite is *not* real — you must composite from layers yourself. Image resource **1057** (`hasRealMergedData`) is the flag that tells you whether to trust it. ([R2 §1.5](../research/R2-psd-format-agpsd.md))

This one flag has three downstream consequences in Psyclone:

1. **Tier 1** (flat read) must check it and refuse — or escalate to Tier 2 — when it is false or absent.
2. **The fast-preview path** (§7.5) shows the composite while layers stream in; when the flag is false we must not, because the preview would be wrong and then visibly "correct itself."
3. **The conformance harness** (§13.5) is only valid on files where the flag is true. This gates the corpus.

On write we always regenerate the composite from our own compositor and set `hasRealMergedData = 1`; if our compositor cannot faithfully render a document (unsupported blend mode present, unrendered smart filter), we write the composite anyway but set the flag to `0` and log it in the pre-flight panel (§1.5).

### 2.7 PSB (Large Document Format)

Signature is still `'8BPS'`; the **version field is 2 instead of 1**. R2 §7.1 enumerates the differences exhaustively:

| Aspect | PSD | PSB |
|---|---|---|
| Max dimension | 30,000 px | **300,000 px** |
| Layer-and-mask section length | 4 bytes | **8 bytes** |
| Layer info length | 4 bytes | **8 bytes** |
| Per-channel data length in layer records | 4 bytes (6 B/channel total) | **8 bytes (10 B/channel total)** |
| RLE scanline byte counts | uint16 | **uint32** |
| The 13 large tagged-block keys | 4-byte length | **8-byte length** |
| Vector mask key | `vmsk` | **`vsms`** |
| `'8B64'` block signature | 64-bit length regardless of file version | same |

Everything else — image resources, descriptors, Engine Data, blend modes — is identical. Adobe: *"All Photoshop features, such as layers, effects, and filters, are supported by the PSB format."*

R2's implementation guidance, adopted verbatim: **thread a single `large: bool` through the reader and writer**, exactly as `ag-psd` does. *"It is far cheaper than it looks (maybe 2% of a codebase) and doubling your addressable file set is worth it."*

**Large-length tagged-block keys** (8-byte length in PSB): `LMsk`, `Lr16`, `Lr32`, `Layr`, `Mt16`, `Mt32`, `Mtrn`, `Alph`, `FMsk`, `lnk2`, `FEid`, `FXid`, `PxSD`. `ag-psd` maintains exactly this list plus a **guessed** addition of `cinf` (`src/helpers.ts:46-52`) — R2 flags the `cinf` addition as reverse-engineered, not spec'd. We adopt the same list including `cinf`, marked `[UNVERIFIED]` in code, with a corpus test (§13.2) that will tell us if it is wrong.

### 2.8 Dimension and size limits

| Limit | Value | Enforcement |
|---|---|---|
| PSD dimensions | 1–30,000 px either axis | Hard-enforced by Photoshop and by `ag-psd` on read (`psdReader.ts:225`) and write (`psdWriter.ts:228`: *"Document size is too large (max is 30000x30000, use PSB format instead)"*) |
| PSB dimensions | 1–300,000 px | |
| Channels | Spec 1–56; `ag-psd` caps at 16 | We cap at 16 through Phase 3 (§2.2) |
| **Layer bounds** | **Independent of document bounds; may exceed them and may be negative** | R2: *"Never size a buffer from the document dimensions when decoding a layer — this is the exact DoS vector the `ag-psd` README warns about."* |
| PSB file size | ~4 EB theoretical, ~300 GB practical Photoshop limit | `[UNVERIFIED]` per R2 §7.6 |

The layer-bounds rule is a security boundary, not a correctness nicety. See §7.6.

### 2.9 High-bit-depth storage — a structural surprise

Layer data for 16- and 32-bit documents does **not** live in the normal layer-info slot. The layer info section is empty or absent, and the real data appears in the **`Lr16`** or **`Lr32`** tagged block at the end of the layer-and-mask section, containing a complete *nested* layer-info structure ([R2 §7.3](../research/R2-psd-format-agpsd.md)). Both keys are in the large-key list, so they take 8-byte lengths in PSB.

16-bit samples are big-endian uint16. 32-bit samples are big-endian IEEE float32 and are **typically linear**, so converting to sRGB for display needs a gamma step — `ag-psd`'s README suggests `Math.pow(source[i], 2.2)`.

This interacts with **Spine C8** (blend in gamma-encoded document space by default). A 32-bit PSD arrives linear; our document blends gamma-encoded. The conversion is explicit, happens once at import, and is recorded in the document's colour state so that export re-linearises. Flagged as OQ-07-05 because `05-Compositing-and-Rendering.md` owns the working-space decision and must agree.

### 2.10 CMYK / Lab / Indexed storage

From [R2 §7.4](../research/R2-psd-format-agpsd.md):

- **Indexed** — colour mode data holds exactly 768 bytes, planar. Image data is one channel of palette indices. Resource 1046 gives the defined colour count, 1047 the transparent index.
- **CMYK** — 4 channels (+ optional alpha), channel IDs 0=cyan, 1=magenta, 2=yellow, 3=black. **Values are stored inverted (0 = full ink)** — a classic trap. `ag-psd`'s `cmykToRgb(..., true)` takes an invert flag for exactly this.
- **Lab** — 3 channels: L (0–100 scaled to bit depth), a and b signed, stored **biased by +128 for 8-bit**.
- **Multichannel / Duotone** — channel-per-spot-colour; the Duotone specification in the colour mode data section is undocumented. Preserve verbatim.

---

## 3. Tagged blocks (Additional Layer Information)

Structure, identical at document level (section 4) and inside a layer record's extra data:

```
4   signature: '8BIM' or '8B64'
4   key (4-char code)
4   length of data, rounded up to an even byte count   (8 bytes for large keys in PSB, or always for '8B64')
var data
```

A `'8B64'` signature **always** means a 64-bit length regardless of PSD/PSB (`psdReader.ts:850`).

### 3.1 Reading the table

- **★** = Tier A, required for a usable MVP. R2 §2.2: a file without these "is broken or unrecognizable."
- **RE** = undocumented by Adobe and therefore reverse-engineered. Where R2 states this explicitly it is marked; absence of the mark does not prove the key is documented, only that R2 did not say so.
- **Read / Write**: `✅` we parse/serialise; `▢` we preserve opaquely per rule P1 (which for round-trip purposes is a *write*, byte-for-byte); `—` not applicable.
- **Phase** is when parsing begins. Opaque preservation begins at Phase 1 for every key, known or unknown.

Sources for this enumeration, per R2 §2.1: the [Adobe spec](https://www.adobe.com/devnet-apps/photoshop/fileformatashtml/), [`psd_tools/constants.py` `Tag`](https://github.com/psd-tools/psd-tools/blob/main/src/psd_tools/constants.py), and `ag-psd/src/additionalInfo.ts` (69 registered handlers).

### 3.2 Structure and identity

| Key | RE | Meaning | Carries | Read | Write | Phase | Notes |
|---|---|---|---|---|---|---|---|
| **`lsct`** ★ | | **Section divider setting** | 4B type: 0=other/normal, 1=**open** folder, 2=**closed** folder, 3=bounding section divider (the hidden sentinel that *closes* a group). Optional `'8BIM'` + 4B blend key, optional 4B subtype (0=normal, 1=scene group) | ✅ | ✅ | P1 / P3 | **Groups are flat in the file**: a group is an `lsct=1|2` marker layer at the *top* plus an `lsct=3` sentinel at the *bottom*, children between. R2: *"Getting the ordering right is the #1 structural bug in PSD writers."* |
| **`lsdk`** ★ | | Nested section divider | Same payload as `lsct`; used when nesting exceeds ~6 levels | ✅ | ✅ | P1 / P3 | `ag-psd` aliases it directly to the `lsct` handler; we do the same |
| **`luni`** ★ | | **Unicode layer name** | 4B char count + UTF-16BE | ✅ | ✅ | P1 / P3 | Authoritative. The Pascal name in the layer record is a mojibake fallback |
| `lnsr` | | Layer name source | 4-char signature | ▢ | ▢ | — | |
| **`lyid`** ★ | | **Layer ID** | uint32 | ✅ | ✅ | P2 / P3 | Must be unique; `ag-psd` de-dupes by adding 100 on collision. Seeded from image resource 1044. Linking, comps and smart objects break without it |
| `lyvr` | | Layer version | | ▢ | ▢ | — | |
| **`lclr`** ★ | | Sheet colour setting | 2B index into `[none, red, orange, yellow, green, blue, violet, gray]` + 6B zeros | ✅ | ✅ | P2 / P3 | Cheap; users notice immediately when labels vanish |
| `shmd` | | **Metadata setting** | 4B count, then per item `'8BIM'` + 4CC key + 1B copy-on-sheet-dup + 3B pad + 4B length + data. Sub-keys: `cust` (e.g. `layerTime`), `mlst` (animation frames), `mdyn`, `tmln` (timeline), `cmls` (**layer comp per-layer state**), `extn` | ▢ → ✅ (`cmls`) | ▢ | P1 / P4 | Preserve the container *and its sub-blocks* verbatim; parse only `cmls` in P4 (§3.6) |
| **`lspf`** ★ | | Protected setting | uint32 bitfield: `0x01` transparency lock, `0x02` composite lock, `0x04` position lock, `0x08` artboard/nesting lock | ✅ | ✅ | P2 / P3 | |
| **`iOpa`** ★ | **RE** | **Fill opacity** | 1 byte | ✅ | ✅ | P2 / P3 | R2: *"Undocumented but universal."* Distinct from layer opacity. **Silently wrong renders without it** — this is the single most common "why does it look different" bug |
| **`lnk2`** ★ / `lnk3` / `lnkD` / `lnkE` | | Linked layer file store | Document-level; holds embedded smart-object payloads | ▢ → ✅ | ▢ → ✅ | P1 / P4 | Large. Streamed, never fully materialised (§7.6) |
| `cinf` | **RE** (large-key status) | Compositor Used (PS 2020+) | Descriptor v16 | ▢ | ▢ | — | R2 flags `ag-psd`'s inclusion of `cinf` in the PSB large-key list as a guess |
| `extn` / `extd` | | Export settings | | ▢ | ▢ | — | |
| `Anno` | | Annotations (notes) | | ▢ | ▢ | — | |
| `CAI ` / `GenI` | | Content credentials / generative-AI provenance (PS 2023+) | | ▢ | ▢ | — | Recent keys — exactly the class rule P1 exists to defend |
| `OCIO` | | Document colour-management info | | ▢ | ▢ | — | |

### 3.3 Blend and compositing modifiers

| Key | RE | Meaning | Carries | Read | Write | Phase | Notes |
|---|---|---|---|---|---|---|---|
| **`clbl`** ★ | | Blend clipped elements | 1B bool + 3B pad | ✅ | ✅ | P2 / P3 | **Must be `true` for correct `color burn` behaviour.** A one-byte block that changes rendering |
| `infx` | | Blend **interior** elements | 1B bool + 3B pad | ✅ | ✅ | P2 / P3 | |
| `knko` | | Knockout setting | 1B + 3B pad | ✅ | ✅ | P3 | |
| `tsly` | | Transparency shapes layer | | ▢ → ✅ | ▢ | P1 / P3 | |
| `brst` | | Channel blending restrictions | | ▢ | ▢ | — | |
| `lmgm` / `vmgm` | | Layer mask / vector mask as global mask | | ▢ | ▢ | — | |

### 3.4 Effects

| Key | RE | Meaning | Carries | Read | Write | Phase | Notes |
|---|---|---|---|---|---|---|---|
| `lrFX` | | **Legacy effects layer (PS 5.0)** | 2B version 0, 2B effect count (6 or 7), then `'8BIM'` + effect signature (`cmnS`, `dsdw`, `isdw`, `oglw`, `iglw`, `bevl`, `sofi`) + fixed structs. **Binary, not descriptor** | ▢ → ✅ | ▢ | P1 / P4 | Only in ancient files; convert to our model on read, re-emit the original bytes unless edited |
| **`lfx2`** ★ | | **Object-based effects (PS 6.0+)** | 4B effects version 0, 4B descriptor version 16, descriptor | ✅ | ✅ | P2 / P3 | **The modern one.** R2: layer styles are "the single most-noticed loss" |
| `lmfx` | **RE** | Undocumented v0 variant of `lfx2` | Descriptor | ▢ → ✅ | ▢ | P1 / P4 | Appears in newer files |
| `lfxs` | **RE** | Undocumented v1 variant | Descriptor | ▢ → ✅ | ▢ | P1 / P4 | Used for **multiple instances** of the same effect (multi-stroke, multi-shadow) |
| `fxrp` | | Reference point | 2 doubles (x, y) | ▢ | ▢ | — | |
| `ffxi` | | Foreign effect ID | | ▢ | ▢ | — | |

Effects `ag-psd` covers: `dropShadow[]`, `innerShadow[]`, `outerGlow`, `innerGlow`, `bevel`, `solidFill[]`, `satin`, `stroke[]`, `gradientOverlay[]`. **`patternOverlay` is read and written only as a name + ID reference** — the actual pattern bitmap is not resolved. Our effect model inherits that limitation in Phases 1–3 and surfaces it in the pre-flight panel.

Effects rendering also requires image resources **1037** (Global Angle, default 30 if absent) and **1049** (Global Altitude) — a shadow rendered with the wrong global light is the most visible possible fidelity failure.

### 3.5 Fill layers

Presence of one of these keys is what makes a layer a *fill layer*. A **shape layer is a fill block plus a vector mask**; missing either yields a blank layer.

| Key | Meaning | Carries | Read | Write | Phase |
|---|---|---|---|---|---|
| **`SoCo`** ★ | Solid colour fill | 4B version 16 + descriptor | ✅ | ✅ | P2 / P3 |
| **`GdFl`** ★ | Gradient fill | 4B version 16 + descriptor | ✅ | ✅ | P2 / P3 |
| **`PtFl`** ★ | Pattern fill | 4B version 16 + descriptor | ✅ (params) | ✅ | P2 / P3 |

`PtFl` parameters round-trip; the referenced pattern bitmap resolves only if the corresponding `Patt`/`Pat2`/`Pat3` block is raw or RLE (§6.3).

### 3.6 Adjustment layers

Presence of one of these keys *is* what makes a layer an adjustment layer. Adobe specifies the payload only as "same as the load file formats" — i.e. mostly small binary structs, **not** descriptors. All 17 are marked **RE** for that reason.

| Key | Adjustment | Read | Write | Phase | Notes |
|---|---|---|---|---|---|
| `brit` | Brightness/Contrast | ✅ | ✅ | P3 | |
| `levl` | Levels | ✅ | ✅ | P3 | |
| `curv` | Curves | ✅ | ✅ | P3 | Photopea samples a 256×1 LUT texture in-shader ([R1 §1.5](../research/R1-photopea-gimp-krita.md)) |
| `expA` | Exposure | ✅ | ✅ | P3 | |
| `vibA` | Vibrance | ✅ | ✅ | P3 | |
| `hue ` | HSL (old, PS4) | ✅ | ✅ | P4 | Legacy layout differs from `hue2` |
| `hue2` | HSL (new, PS5) | ✅ | ✅ | P3 | |
| `blnc` | Colour Balance | ✅ | ✅ | P3 | |
| `blwh` | Black & White | ✅ | ✅ | P3 | |
| `phfl` | Photo Filter | ✅ | ✅ | P3 | |
| `mixr` | Channel Mixer | ✅ | ✅ | P3 | |
| `clrL` | Colour Lookup | ▢ | ▢ | P4 | Needs 3D-LUT machinery |
| `nvrt` | Invert | ✅ | ✅ | P3 | **Zero payload — free** |
| `post` | Posterize | ✅ | ✅ | P3 | 2 bytes — free |
| `thrs` | Threshold | ✅ | ✅ | P3 | 2 bytes — free |
| `grdm` | Gradient Map | ✅ | ✅ | P3 | |
| `selc` | Selective Colour | ✅ | ✅ | P3 | |

**Layer comps** need both halves or Photoshop shows comps that do nothing ([R2 §7.5](../research/R2-psd-format-agpsd.md)): image resource **1065** (the comp list — `id`, `name`, `comment`, `capturedInfo` flags) **and** the per-layer `cmls` sub-block inside `shmd` (`LyrI` layer ID + a `layerSettings` array of `{enab, Ofst:{Hrzn,Vrtc}, FXRefPoint, compList}`). `ag-psd` added both in v20.0.0. We preserve both opaquely from Phase 1 — which is sufficient to keep comps working through an unedited round trip — and model them in Phase 4.

### 3.7 Vector and shape

| Key | RE | Meaning | Carries | Read | Write | Phase | Notes |
|---|---|---|---|---|---|---|---|
| **`vmsk`** ★ | | **Vector mask setting** (PSD) | 4B version, 4B flags (b0 invert, b1 not link, b2 disable), then **26-byte path records**: 2B selector + 24B payload | ✅ | ✅ | P2 / P3 | Selectors: 0/3 = path fill / closed subpath length record; 1/2/4/5 = bezier knots; 6 = path fill rule; 7 = clipboard; 8 = initial fill rule. Coordinates are **8.24 fixed-point in (vertical, horizontal) order, normalised to document size** |
| **`vsms`** ★ | | Same as `vmsk`, PSB variant | | ✅ | ✅ | P2 / P3 | `ag-psd` rewrites `vmsk` → `vsms` when writing PSB; we do the same |
| **`vstk`** ★ | | Vector **stroke** data | 4B version 16 + descriptor (line width, dash, caps, joins, alignment, blend mode) | ✅ | ✅ | P3 | |
| **`vscg`** ★ | | Vector **stroke content** (the fill inside the stroke) | 4B content key + 4B version 16 + descriptor | ✅ | ✅ | P3 | |
| `vogk` | | Vector origination data (live shape parameters: rect corners, radii, ellipse, polygon) | 4B version 1 + 4B version 16 + descriptor | ▢ → ✅ | ▢ | P1 / P4 | Losing this downgrades a live shape to a dumb path — Photoshop stops offering the shape's parametric controls |
| `vowv` | **RE** | Undocumented vector-origination companion | | ▢ | ▢ | — | |
| `pths` | | Unicode path name | | ▢ → ✅ | ▢ | P1 / P3 | |
| `shpa` | | Pattern data for shapes | | ▢ | ▢ | — | |

### 3.8 Type and text

| Key | RE | Meaning | Carries | Read | Write | Phase | Notes |
|---|---|---|---|---|---|---|---|
| **`TySh`** ★ | | **Type tool object setting (PS 6.0+)** | 2B version 1; **6×8B transform** (xx, xy, yx, yy, tx, ty); 2B text version 50; 4B descriptor version 16; **text descriptor** (`TxLr` class — `Txt `, `textGridding`, `Ornt`, `AntA`, `bounds`, `boundingBox`, `TextIndex`, and **`EngineData` as a `tdta` raw blob**); 2B warp version 1; 4B descriptor version 16; **warp descriptor**; then 4 × float32 left/top/right/bottom | ✅ | ✅ | P2 / P3 | Without it, type layers become dumb bitmaps. §5 |
| `tySh` | | Obsolete PS 5.0 type tool info | Different binary layout | ▢ | ▢ | — | Note the case difference from `TySh` — a real source of bugs |
| `Txt2` | **RE** (dialect) | **Document-level text engine data** | A single global Engine Data blob describing all text frames, font resources and text paths | ▢ | ▢ | P1 | Preserved verbatim always. `ag-psd` exposes it as an opaque base64 string on `psd.engineData` |

### 3.9 Smart objects and placed layers

| Key | Meaning | Carries | Read | Write | Phase | Notes |
|---|---|---|---|---|---|---|
| **`SoLd`** ★ | Smart Object layer data | 4B type `'soLD'`, 4B version 4 or 5, descriptor v16. Carries `Idnt` (links to the `lnk2` entry), `placed`, `Type` (raster / vector / image stack), **`Trnf` (8 doubles = 4 corner points)**, `nonAffineTransform`, `Sz  `, `Rslt`, `Crop`, `warp`/`quiltWarp`, `filterFX` | ✅ | ✅ | P2 / P4 | Without smart objects, mockup PSDs are dead — the single most common commercial PSD genre |
| `SoLE` | Smart Object, externally linked | | ▢ → ✅ | ▢ | P1 / P4 | |
| `PlLd` / `plLd` | Legacy placed layer (pre-`SoLd`) | | ▢ | ▢ | — | |
| `PxSc` / `PxSD` | Pixel source data (PS CC / CC 2015) | | ▢ | ▢ | — | `PxSD` is a large key in PSB |

### 3.10 Patterns, storage and miscellaneous

| Key | Meaning | Read | Write | Phase | Notes |
|---|---|---|---|---|---|
| `Patt` / `Pat2` / `Pat3` | Document-level pattern definitions | ▢ (+ ✅ raw/RLE via `ag-psd` ≥30.2.0) | ▢ | P1 | **ZIP-compressed patterns — what real Photoshop writes — are not decodable** by `ag-psd`. Preserved, not rendered (§1.3 #3) |
| `Lr16` / `Lr32` | **16- and 32-bit layer info** | ✅ | ✅ | P2 / P4 | §2.9. Not a side-channel — for high-bit-depth files this *is* the layer data |
| `Layr` | Layer info (large key) | ✅ | ✅ | P2 / P3 | |
| `Mtrn` / `Mt16` / `Mt32` | Saving merged transparency | ▢ | ▢ | — | |
| `LMsk` | User mask / global | ▢ | ▢ | — | Large key |
| `Alph` | Alpha channels | ▢ | ▢ | — | Large key |
| `FMsk` | Filter mask | ▢ | ▢ | — | Large key |
| `FXid` / `FEid` / `FELS` | Filter effects | ▢ | ▢ | — | `FXid`/`FEid` are large keys |
| `artb` | Per-layer artboard | ▢ | ▢ | P4 | Descriptor |
| `artd` / `abdd` | Document artboard | ▢ | ▢ | P4 | |
| `CgEd` | Content generator extra data (content-aware fill) | ▢ | ▢ | — | |
| `sn2P` | Using aligned rendering | ▢ | ▢ | — | |
| `frgb` | Frame tool (CC 2019) | ▢ | ▢ | — | |
| `anFX` | Animation effects | ▢ | ▢ | — | |

### 3.11 The MVP minimum set

R2 §2.2's Tier A, restated as an acceptance criterion. **A PSD reader that omits any of these is not shippable**, because the resulting document is either structurally wrong or visibly wrong:

`lsct` + `lsdk` (no groups at all without them) · `luni` (non-ASCII names become garbage) · `lyid` (linking, comps and smart objects break) · `iOpa` (silently wrong renders) · `lspf` + `lclr` (cheap; users notice immediately) · `lfx2` (the single most-noticed loss) · `TySh` (type layers become dumb bitmaps) · `SoLd` + `lnk2` (mockup PSDs are dead) · `vmsk`/`vsms` + `vstk` + `vscg` + `SoCo`/`GdFl`/`PtFl` (shape layers) · `clbl` (correct `color burn`)

R2's Tier B — *preserve opaquely, do not parse* — is the default arm of the dispatch table and needs no enumeration to work. It is listed in §3.2–§3.10 as `▢` for documentation only: `shmd`, `cinf`, `PxSc`/`PxSD`, `vogk`, `vowv`, `artb`/`artd`, `extn`/`extd`, `CAI `, `GenI`, `OCIO`, `CgEd`, `FMsk`/`FEid`/`FXid`, `Patt`/`Pat2`/`Pat3`, `fxrp`, `sn2P`, `lnsr`, `lyvr`, `brst`, `tsly`, `lmgm`/`vmgm`, `Anno`.

---

## 4. The descriptor format

Adobe's "Action file format structure." Used inside `lfx2`, `SoCo`/`GdFl`/`PtFl`, `TySh`, `SoLd`, `vstk`, `vscg`, `vogk`, `cinf`, `artb`, `PxSc`, and image resources 1050, 1065, 1074–1088 and 3000. Source: [R2 §3](../research/R2-psd-format-agpsd.md).

### 4.1 Container

Almost every use site is prefixed by a **4-byte descriptor version, which must be 16**. `ag-psd` throws otherwise (`readVersionAndDescriptor`). We do the same on read — a descriptor version other than 16 means we have mis-parsed our position in the stream, and continuing produces garbage that looks like data.

### 4.2 Key-or-classID encoding — the one thing to get right

```
4 bytes  length
if length == 0:  4 bytes  literal 4-char code
else:            <length> bytes  ASCII string
```

So `'Ptrn'` is `00 00 00 00 'Ptrn'`, while `'patternFill'` is `00 00 00 0B 'patternFill'`.

**The trap:** on write you must emit the compact form for 4-char keys — but some *semantic* strings happen to be exactly 4 characters. `ag-psd` hard-codes the exceptions: **`warp`, `time`, `hold`, `list` are always written as length-prefixed strings** even though they are 4 characters (`descriptor.ts:349-362`). R2: *"Miss this and Photoshop rejects the file."*

Psyclone's encoder therefore consults an explicit `ALWAYS_LENGTH_PREFIXED` set rather than branching on `key.length === 4`. The set is seeded with those four and is a corpus-maintained artefact (§4.5) — if a fifth ever appears, the harvester finds it.

### 4.3 Descriptor structure

```
Variable  Unicode string: name from classID   (4B char count + UTF-16BE, usually empty)
Variable  classID (key-or-classID encoding)
4 bytes   number of items
repeat per item:
  Variable  key (key-or-classID encoding)
  4 bytes   OSType key
  Variable  value (per OSType)
```

Unicode strings are a 4-byte character count followed by `count` UTF-16BE code units. **Photoshop typically writes a trailing NUL that *is* counted** — so a 5-character name has a count of 6. Off-by-one here corrupts every string in the file.

### 4.4 OSType reference

| OSType | Payload | Read | Write |
|---|---|---|---|
| `'Objc'` | Nested **Descriptor** (recurse into §4.3) | ✅ | ✅ |
| `'GlbO'` | GlobalObject — **byte-identical to `Objc`** | ✅ | ✅ |
| `'VlLs'` | **List**: 4B count, then per item 4B OSType + value. **Items carry their own type, so lists are heterogeneous.** | ✅ | ✅ |
| `'obj '` | **Reference**: 4B count, then per item a 4B ref-OSType — `'prop'` (Property: name, classID, keyID), `'Clss'` (Class: name, classID), `'Enmr'` (Enumerated ref: name, classID, typeID, enum), `'rele'` (Offset: name, classID, 4B offset), `'Idnt'` (Identifier), `'indx'` (Index), `'name'` (Name: name, classID, Unicode string) | ✅ | ✅ |
| `'doub'` | 8-byte IEEE double | ✅ | ✅ |
| `'UntF'` | 4B unit code + 8-byte double | ✅ | ✅ |
| `'UnFl'` | 4B unit code + **4-byte float32**. **Undocumented in the spec; real and common.** | ✅ | ✅ |
| `'TEXT'` | Unicode string (4B count + UTF-16BE) | ✅ | ✅ |
| `'enum'` | typeID (key-or-classID) + enum value (key-or-classID). `ag-psd` joins them as `"Type.Value"`, e.g. `"BlnM.Nrml"`. **See the 2026 long-form gotcha, §2.5.2.** | ✅ | ✅ |
| `'long'` | 4-byte int32 | ✅ | ✅ |
| `'comp'` | 8-byte large integer. Spec says 8 bytes; `ag-psd` reads it as two uint32s `{low, high}` | ✅ | ✅ |
| `'bool'` | **1 byte** (not 4) | ✅ | ✅ |
| `'type'` / `'GlbC'` | Class: Unicode name + classID | ✅ | ✅ |
| `'alis'` | 4B length + platform-specific path bytes (Mac FSSpec / Windows path handle) — legacy | opaque | verbatim |
| `'tdta'` | 4B length + raw bytes. **This is where Engine Data lives.** | opaque | verbatim |
| `'ObAr'` | **Object array. Undocumented.** 4B version 16, Unicode name, classID (e.g. `'rationalPoint'`), 4B count; then per item: type (key-or-classID, e.g. `Hrzn`/`Vrtc`), 4B OSType (`UnFl`), 4B units, 4B value count, then `count` × float64. Used for warp mesh points and quilt slices. | ✅ | ✅ (P4) |
| `'Pth '` | **File path. Undocumented.** 4B total size, 4B signature, then **little-endian** 4B path size, 4B char count, and a UTF-16**LE** string. | ✅ | ✅ |

> **`'Pth '` note.** R2: *"the endianness flip — this is the only LE structure in the entire format."* Our reader has exactly one `read_u32_le` call site and it is here, with a comment pointing at this line.

**Unit codes:** `#Ang` degrees · `#Rsl` density (per inch) · `#Rlt` distance (base 72 ppi) · `#Nne` none/coerced · `#Prc` percent · `#Pxl` pixels · `#Mlm` millimetres · `#Pnt` points — plus **undocumented-but-real** `RrPi` picas, `RrIn` inches, `RrCm` centimetres (`descriptor.ts:32-43`).

### 4.5 The critical asymmetry: reading is self-describing, writing is not

This is the most important engineering fact in this document after rule P1.

**Reading is trivially mechanical.** Every item carries its OSType on the wire. A 200-line reader handles the whole format.

**Writing is not**, because an in-memory representation (a JS object, a Rust enum keyed by name) has lost the OSType. R2's examples, which are not edge cases but the normal condition:

- `Ofst.Hrzn` is `long` in one context and `UntF` in another.
- `Rd `/`Grn `/`Bl ` are `doub` inside an `RGBC` colour, but `long` under an `artd` artboard descriptor.
- `Type` is `enum` if the value is a string, `long` if it is a number.
- `Trnf` is `VlLs` if the value is an array, `Objc` otherwise.

> **This is the hidden cost of any PSD writer and the thing most clones underestimate.** ([R2 §0.3](../research/R2-psd-format-agpsd.md))

`ag-psd` solves it with four mechanisms, all of which Psyclone adopts:

1. **`fieldToType`** — a reverse index built from `typeToField`, a **~5 KB literal** mapping each OSType to the list of key names that use it.
2. **`fieldToExtType` / `fieldToArrayExtType`** — key → `{name, classID}` for nested descriptors, **~150 entries**.
3. **`getTypeByKey(key, value, root, parent)`** — **~15 context-sensitive overrides** keyed on the *root* block name (`'text'`, `'slices'`, `'artd'`, `'quiltWarp'`) and the parent's `_classID`.
4. **`readDescriptorStructure(reader, includeClass)`** — an `includeClass` flag that injects `_name` and `_classID` into the parsed object so a later write can reproduce them.

R2's instruction on the fourth is emphatic and we follow it without exception: *"**This is the escape hatch and you should adopt it universally**: preserve `_classID`/`_name` on every descriptor you read, not just where `ag-psd` chose to."*

Losing `_classID` means re-emitting a descriptor with the wrong class, and Photoshop then mis-interprets it — a failure that produces a file which *opens* and is *wrong*, which is worse than one that fails to open.

### 4.6 Building and maintaining our key→OSType table

The table is a **data asset**, not code, and it is maintained by machine.

**Location.** `psyclone-psd/data/descriptor-types.json`, compiled into the crate with `include_str!` and into `@psyclone/psd` as a JSON import. One source of truth for both the Rust and TypeScript paths, so the Phase-4 port (§7.7) inherits it for free.

**Schema.**

```jsonc
{
  "version": 3,
  "entries": [
    // Unconditional: this key always has this OSType.
    { "key": "Opct", "osType": "UntF", "unit": "#Prc" },
    // Context-sensitive: first matching rule wins; rules are ordered.
    { "key": "Ofst", "rules": [
        { "when": { "rootBlock": "artd" },        "osType": "long" },
        { "when": { "parentClassId": "Ofst" },    "osType": "UntF", "unit": "#Pxl" },
        { "default": true,                        "osType": "Objc", "classId": "Ofst" }
    ]},
    // Value-shape dispatch, for the four cases R2 names.
    { "key": "Type", "rules": [
        { "when": { "valueKind": "string" }, "osType": "enum" },
        { "when": { "valueKind": "number" }, "osType": "long" }
    ]}
  ],
  "alwaysLengthPrefixed": ["warp", "time", "hold", "list"],
  "extTypes": { "Grad": { "name": "", "classId": "Grdn" } }
}
```

**Seeding.** Transcribe `ag-psd`'s `typeToField`, `fieldToExtType`, `fieldToArrayExtType` and `getTypeByKey` (MIT, attribution retained in the file header and in `THIRD-PARTY.md`). This is a licensing-clean starting point and saves months. It is a *seed*, not the deliverable.

**Harvesting.** `psyclone-psd-harvest` is a corpus tool, run in CI:

1. Walk every file in the conformance corpus (§13).
2. Read every descriptor, at every nesting depth, recording a tuple `(rootBlockKey, classIdPath, key) → osType` plus the observed unit code and value shape.
3. Aggregate. A key observed with exactly one OSType across the whole corpus becomes an unconditional entry. A key observed with two or more becomes a context-sensitive entry, with rules derived from whichever discriminator (`rootBlock`, `parentClassId`, `valueKind`) separates the observations cleanly.
4. **Fail the build** on: (a) a key whose OSTypes cannot be separated by any available discriminator — this needs a human and a new discriminator; (b) a key present in the corpus but absent from the table; (c) a table entry contradicted by the corpus.
5. Emit a coverage report: keys covered, keys observed, keys unconditional vs conditional.

**Maintenance.** Every new corpus file is a potential table update, and adding one is a normal PR. When Photoshop ships a new version we add its output to the corpus and the harvester tells us what changed. This converts "reverse-engineer the format" — an unbounded task — into "keep a table green," which is a bounded one.

**Coverage as a release gate.** Phase 3 does not ship until the harvester reports 100% of corpus-observed keys covered with zero unresolved conflicts.

### 4.7 The descriptor AST

TypeScript (`@psyclone/psd`), mirrored one-to-one by a Rust enum in `psyclone-psd`:

```ts
/** Every OSType we can encode. Values we cannot are kept as Opaque. */
export type OSType =
  | 'Objc' | 'GlbO' | 'VlLs' | 'obj ' | 'doub' | 'UntF' | 'UnFl'
  | 'TEXT' | 'enum' | 'long' | 'comp' | 'bool' | 'type' | 'GlbC'
  | 'alis' | 'tdta' | 'ObAr' | 'Pth ';

export type UnitCode =
  | '#Ang' | '#Rsl' | '#Rlt' | '#Nne' | '#Prc' | '#Pxl' | '#Mlm' | '#Pnt'
  | 'RrPi' | 'RrIn' | 'RrCm';   // last three: undocumented but real

/** Ordered, because descriptor item order is part of the wire format. */
export interface Descriptor {
  readonly _name: string;      // Unicode name from classID; usually ''
  readonly _classID: string;   // NEVER discard — see R2 §3.5
  readonly items: readonly DescItem[];
}

export interface DescItem {
  readonly key: string;        // 4CC or long-form; encoder decides the wire form
  readonly value: DescValue;
}

export type DescValue =
  | { t: 'Objc' | 'GlbO'; v: Descriptor }
  | { t: 'VlLs'; v: readonly DescValue[] }                     // heterogeneous
  | { t: 'obj '; v: readonly RefItem[] }
  | { t: 'doub'; v: number }
  | { t: 'UntF'; unit: UnitCode; v: number }                   // f64
  | { t: 'UnFl'; unit: UnitCode; v: number }                   // f32
  | { t: 'TEXT'; v: string }
  | { t: 'enum'; typeId: string; v: string }                   // joined as "Type.Value"
  | { t: 'long'; v: number }                                   // i32
  | { t: 'comp'; low: number; high: number }                   // 8-byte large int
  | { t: 'bool'; v: boolean }                                  // 1 byte on the wire
  | { t: 'type' | 'GlbC'; name: string; classId: string }
  | { t: 'alis'; v: Uint8Array }                               // opaque by policy
  | { t: 'tdta'; v: Uint8Array }                               // Engine Data lives here
  | { t: 'ObAr'; name: string; classId: string; v: readonly ObArItem[] }
  | { t: 'Pth '; v: string }                                   // UTF-16 **LE** on the wire
  | { t: 'Opaque'; osType: string; v: Uint8Array };            // rule P1 at descriptor level

export interface ObArItem { readonly type: string; readonly unit: UnitCode; readonly v: Float64Array; }

export type RefItem =
  | { t: 'prop'; name: string; classId: string; keyId: string }
  | { t: 'Clss'; name: string; classId: string }
  | { t: 'Enmr'; name: string; classId: string; typeId: string; enumV: string }
  | { t: 'rele'; name: string; classId: string; offset: number }
  | { t: 'Idnt'; v: number }
  | { t: 'indx'; v: number }
  | { t: 'name'; name: string; classId: string; v: string };
```

Two design notes. **First**, `items` is an ordered array, not a map: descriptor item order is observable on the wire and Photoshop's own serialiser has conventions (§5.3 notes Engine Data's key-hoisting quirk; descriptors have analogous ones). Round-tripping order costs nothing and buys byte-similarity. **Second**, the AST is *tagged* — `t` carries the OSType — so a descriptor we read and write back unmodified needs **no table lookup at all**. The key→OSType table is consulted only for descriptors we *construct or mutate*. This shrinks the table's blast radius considerably and is the single best mitigation for §4.5's cost.

### 4.8 Worked example: encoding an `SoCo` solid-colour fill

A solid-colour fill layer, RGB(255, 128, 0). The tagged block is `SoCo` = 4B version 16 + descriptor.

**AST:**

```ts
const soco: Descriptor = {
  _name: '', _classID: 'null',            // [INFERRED] root classID; in practice we
  items: [{                               // reuse the _classID read from the source file
    key: 'Clr ',
    value: { t: 'Objc', v: {
      _name: '', _classID: 'RGBC',
      items: [
        { key: 'Rd  ', value: { t: 'doub', v: 255 } },
        { key: 'Grn ', value: { t: 'doub', v: 128 } },
        { key: 'Bl  ', value: { t: 'doub', v: 0   } },
      ],
    }},
  }],
};
```

**Wire bytes** (big-endian throughout; `·` marks a space character inside a 4CC):

```
38 42 49 4D                          '8BIM'          tagged block signature
53 6F 43 6F                          'SoCo'          key
00 00 00 6C                          108             data length (even, no pad)
--------------------------------- data begins ---------------------------------
00 00 00 10                          16              descriptor version (must be 16)
00 00 00 00                          ""              descriptor name: 0 UTF-16 code units
00 00 00 00 6E 75 6C 6C              'null'          classID, compact form (len 0 + 4CC)
00 00 00 01                          1               item count
  00 00 00 00 43 6C 72 20            'Clr·'          item key, compact form
  4F 62 6A 63                        'Objc'          OSType: nested descriptor
    00 00 00 00                      ""              nested name
    00 00 00 00 52 47 42 43          'RGBC'          nested classID
    00 00 00 03                      3               nested item count
      00 00 00 00 52 64 20 20        'Rd··'          key
      64 6F 75 62                    'doub'          OSType
      40 6F E0 00 00 00 00 00        255.0           IEEE-754 binary64
      00 00 00 00 47 72 6E 20        'Grn·'          key
      64 6F 75 62                    'doub'
      40 60 00 00 00 00 00 00        128.0
      00 00 00 00 42 6C 20 20        'Bl··'          key
      64 6F 75 62                    'doub'
      00 00 00 00 00 00 00 00        0.0
---------------------------------- data ends -----------------------------------
```

Sizes: nested descriptor 4 + 8 + 4 + 3×20 = 76; outer 4 + 8 + 4 + (8 + 4 + 76) = 104; plus the 4-byte version = **108**. Block total with header = 120 bytes.

**Decoding** runs the same table in reverse and needs no lookup: `'Objc'` says recurse, `'doub'` says read 8 bytes as an f64. The only judgement calls on read are (a) the key-or-classID length branch and (b) preserving `_classID`. **Encoding** from a freshly-constructed AST is where the table earns its keep: without it, an implementation must guess whether `Rd  ` is `doub` or `long` — and R2 documents that the answer depends on whether the parent is `RGBC` or `artd`.

---

## 5. Engine Data (text layers)

### 5.1 What it is

A PostScript/PDF-flavoured nested dictionary language, introduced ~1998, carrying everything about editable text. It appears in two places ([R2 §4](../research/R2-psd-format-agpsd.md)):

- as the `EngineData` key — a `tdta` raw-data descriptor item — inside the `TySh` text descriptor, **per layer**;
- as the entire payload of the `Txt2` tagged block — **document level** — holding `ResourceDict`, `TextFrameSet`, font resources and text paths.

Adobe's file-format specification says nothing about it. References: [Archive Team file format wiki](http://fileformats.archiveteam.org/wiki/Photoshop_Text_Engine_Data), [psd-tools engine_data](https://psd-tools.readthedocs.io/en/latest/reference/psd_tools.psd.engine_data.html).

**Syntax.** `<<` / `>>` open and close dictionaries; `[` / `]` arrays; `/Name` introduces a property key; bare `true`/`false`; integers and floats; `(...)` strings; `/nil` or `null` for null.

**The string hazard, which is the whole game.** A string literal is `(`, then a **UTF-16 BOM `FE FF`**, then UTF-16BE code units, then `)`. But `(`, `)` and `\` are escaped with a backslash **at the byte level, before UTF-16 interpretation**. You must un-escape bytes first, *then* pair them into UTF-16 code units. `ag-psd`'s `getTextByte()` (`src/engineData.ts:18-30`) does exactly this and R2 confirms it is the correct order; the other order corrupts any text containing a character whose low or high byte is `0x28`, `0x29` or `0x5C`. Trailing NUL bytes pad the blob and must be trimmed before parsing.

**Semantic structure.** `EngineDict` → `Editor.Text` (the raw character stream), `ParagraphRun` (RunArray of `{ParagraphSheet, Adjustments}` with per-run lengths), `StyleRun` (RunArray of `StyleSheet` with `Font` index, `FontSize`, `FauxBold`, `FauxItalic`, `AutoLeading`, `Leading`, `HorizontalScale`, `VerticalScale`, `Tracking`, `BaselineShift`, `FontCaps`, `FontBaseline`, `Ligatures`, `StrikethroughPosition`, `UnderlinePosition`, `FillColor`, `StrokeColor`, `Kerning`, `Language`), **`Rendered`** (the *composed* line boxes — glyph positions, line heights, bounding boxes), plus `ResourceDict` → `FontSet`, `MojiKumiCodeToClassSet`, `KinsokuSet`, `StyleSheetSet`, `ParagraphSheetSet`, `TheNormalStyleSheet`, `TheNormalParagraphSheet`.

There is a second, **numerically-keyed dialect** used by `Txt2` in newer Photoshop versions, where keys are integers (`/0`, `/1`, `/98`, `/99`). `ag-psd` reverse-maps it in `src/engineData2.ts` via a `KeysDict` table, and R2 notes the file "is candidly full of `// '20': ???` comments — roughly two-thirds of the numeric keys are identified; the rest are unknown."

### 5.2 Why it is the hard wall

R2's four-way difficulty breakdown, which is also our plan:

| Task | Difficulty | Psyclone position |
|---|---|---|
| **Parsing the syntax** | **Easy.** `ag-psd`'s `parseEngineData` is 180 lines; `serializeEngineData` another 180 | We do it |
| **Round-tripping the blob** | **Easy, if you do not touch it.** Store as opaque bytes and write back byte-for-byte | We do it, and it is the default |
| **Editing it** | **Medium-hard.** Changing `/Text` requires fixing `ParagraphRun` and `StyleRun` run lengths so they sum to the new character count, or Photoshop mis-styles the text. Serialiser output must also match Photoshop's number-formatting conventions — `ag-psd`'s `serializeFloat` does `toFixed(5)`, strips trailing *and* leading zeros (`.8` not `0.8`), and hoists keys `98`/`99` to the front of dicts. **Empirically derived quirks, documented nowhere.** | We do a constrained subset (§5.4) |
| **Rendering faithfully** | **Effectively impossible in open source.** `Rendered` holds Photoshop's output. Reproducing it needs Adobe's line-breaking composer (every-line vs single-line), OpenType feature application, kinsoku/burasagari CJK rules, faux bold/italic synthesis and its hinting | **We do not attempt it** |

R2 is unambiguous that **no open-source implementation renders it faithfully**: `psd-tools` states plainly that font rendering is not supported and type layers cannot be edited; `psd.js` reads font names, sizes, colours and text content only; `ag-psd` decodes into a typed `LayerTextData` and can re-encode but explicitly does not redraw the bitmap.

### 5.3 Our position, stated honestly

1. **Parse the syntax** into an AST on read. ~200 lines, and it gives us the shallow read-only view.
2. **Extract what maps to our text model**: the character stream, per-run font name / size / colour / tracking / leading / faux styles, justification, orientation, bounds, warp. This drives our Type tool's UI and our own renderer.
3. **Preserve the original blob verbatim** on the layer (`TextLayer.engine_data`), alongside the parsed view.
4. **If the text layer was not edited, re-emit the original blob byte-for-byte.** The parsed view is discarded on write. This is the path that preserves `Rendered` and therefore preserves Photoshop's exact composition.
5. **Never author Engine Data from scratch** for a layer that came from a PSD.

Our own renderer composes text with our text stack (`06-Tools-Specification.md` owns the Type tool). We accept, and state in the pre-flight panel, that our on-canvas rendering of an imported text layer will differ from Photoshop's — different composer, different hinting. This is the same trade every non-Adobe tool makes.

### 5.4 The "text was edited" decision

```
                     ┌──────────────────────────────┐
   PSD text layer ──▶│ engine_data (verbatim bytes) │
                     │ + parsed view (our model)    │
                     └──────────────┬───────────────┘
                                    │
              user edits?  ─── no ──┴──▶  re-emit original bytes.  FULL FIDELITY.
                    │
                   yes
                    │
      ┌─────────────┴─────────────┐
      │ classify the edit         │
      └─────────────┬─────────────┘
                    │
   ┌────────────────┼─────────────────────────┐
   │                │                         │
 Class A          Class B                  Class C
 non-textual      textual, in-place        structural
 (opacity, blend, (string / style change,  (new layer, orientation
  position, mask,  same frame)              change, warp change)
  layer name)
   │                │                         │
   ▼                ▼                         ▼
 re-emit         REGENERATE                DEGRADE
 verbatim        (§5.4.1)                  (§5.4.2)
```

**Class A — non-textual edits.** The Engine Data is untouched and re-emitted byte-for-byte. Moving, hiding, renaming, restyling-as-a-layer, masking or reordering a text layer must **never** invalidate its Engine Data. This is the common case and it must be lossless.

**Class B — regenerate.** We rebuild the Engine Data from our parsed AST with the new text and styles, and we fix the run lengths so `ParagraphRun` and `StyleRun` sum to the new character count. We match `ag-psd`'s serialiser quirks exactly (`toFixed(5)`, stripped leading/trailing zeros, `98`/`99` hoisting) because those are what Photoshop's parser expects. **We delete the `Rendered` sub-tree** — it is now a lie — and set the layer's invalidate flag.

**Class C — degrade.** For edits we cannot express in the existing structure (a text layer we created ourselves, an orientation flip, a warp change), we write a minimal correct `TySh` descriptor plus minimal Engine Data and set the invalidate flag.

#### 5.4.1 The invalidate mechanism

`ag-psd` exposes `invalidateTextLayers: true`, which sets a flag causing **Photoshop itself** to redraw the text on open, with a modal *"Update text layers?"* prompt. R2's verdict: *"That is the honest and correct answer: **delegate rendering to Photoshop.**"*

Psyclone uses it, with these rules:

- The flag is set **per document**, only when at least one layer is Class B or C. A document whose text was untouched never triggers the prompt.
- The pre-flight panel (§1.5) tells the user *before* export: *"3 text layers were edited. Photoshop will ask to update them on open; the composed layout may differ slightly from what you see here."*
- We still write our own rasterisation into the layer's channel data, so non-Photoshop consumers (and our own reopen path) see something correct-ish rather than blank.

#### 5.4.2 What degradation looks like, concretely

In descending order of preference, and the export dialog offers the first two as an explicit choice:

1. **Editable-but-recomposed** (default) — correct `TySh` + regenerated Engine Data + invalidate flag. Layer stays editable text in Photoshop. Layout may shift on lines where our composer and Adobe's disagree (justified text, hyphenation, CJK, OpenType-heavy fonts).
2. **Rasterised** — the layer becomes a normal raster layer with our rendering baked in, and the `TySh` block is dropped. **Pixel-exact to what the user saw in Psyclone**, permanently un-editable as text. The correct choice for final-delivery artwork.
3. **Preserve-and-discard-edit** — refuse the edit at export time, re-emit the original blob, and warn. Available only via the pre-flight panel as an escape hatch when a user discovers they broke a template they only meant to look at.

We never write a text layer with a valid `TySh` but stale `Rendered` data and no invalidate flag. That combination produces a file that looks fine in a thumbnailer and is wrong in Photoshop, which is the worst of all outcomes.

---

## 6. `ag-psd` assessment

**Repo:** [github.com/Agamnentzar/ag-psd](https://github.com/Agamnentzar/ag-psd) · **npm:** [`ag-psd`](https://www.npmjs.com/package/ag-psd) · **MIT** · author Michał Zieliński (Agamnentzar).

### 6.1 Status, verified 2026-08-05 ([R2 §5.1](../research/R2-psd-format-agpsd.md))

| Fact | Value |
|---|---|
| Latest version | **31.0.2**, published **2026-07-02** |
| Total published versions | 151 (first publish 2015-12-25) |
| HEAD commit | `387049670` "Various small fixes", 2026-07-02 |
| Total commits | 249 · last 12 months: 29 · since 2026-01-01: 18 |
| Open issues | ~53 |
| Stars / forks | ~672 / ~87 *(approximate; GitHub API unavailable, figure from page scrape)* |
| Runtime deps | `base64-js@1.5.1`, `pako@2.1.0` — **pinned exactly** |
| Unpacked size | ~12.9 MB (includes `dist`, `dist-es` and a browserify `bundle.js`) |
| Source size | ~18,200 LOC TypeScript across 18 files |
| Build targets | CJS `dist/index.js`, ESM `dist-es/index.js`, UMD `dist/bundle.js` |

R2's verdict: *"actively and competently maintained… by a wide margin the healthiest PSD library in the JS ecosystem."* The June 2026 Photoshop-2026 long-form-enum fix demonstrates the maintainer tracks current Photoshop output — which is the single most valuable property a PSD dependency can have.

### 6.2 The README correction — this changes the build-vs-buy maths

> **Call-out.** [R2 §0.2](../research/R2-psd-format-agpsd.md) names this "the single most important correction in this document if you're evaluating the library." **`ag-psd`'s README is materially out of date and understates the library.** It claims no PSB, no 16-bit, no Indexed. Source and tests contradict all three.

| README claim | Reality (verified against source by R2 §5.3) |
|---|---|
| "Does not support the Large Document Format (8BPB/PSB)" | **False.** Reader sets `reader.large = version === 2` (`psdReader.ts:235`) and handles 8-byte section lengths, 4-byte RLE scanline counts, `largeAdditionalInfoKeys` and `vmsk`→`vsms` rewriting. Writer has a documented `psb: boolean` option (`psdWriter.ts:260`). PSB fixtures exist in `test/read/psb`, `test/read/psb-test`, and a full round-trip fixture at `test/read-write/psb2/{src,expected}.psb` |
| "Does not support 16 bits per channel" | **False since v20.0.0.** Reads 16-bit; with `useImageData: true` returns `Uint16Array`. v20.1.0 added initial 32-bit (`Float32Array`); v30.0.1 fixed 16-bit handling. Handles `Lr16`/`Lr32` and ZIP-with-prediction |
| "Does not support reading Indexed... color modes" | **False since v24.0.0.** `supportedColorModes = [Bitmap, Grayscale, RGB, Indexed]` (`psdReader.ts:12`); reads the 768-byte palette into `psd.palette` and converts to RGB |
| "Does not support color palettes" | **False** — same as above; `palette` is read and written |
| "Does not support patterns" | **Partially updated.** Reads/writes document-level `Patt`/`Pat2`/`Pat3` for raw/RLE, RGB/Grayscale as of v30.2.0. Still no ZIP-compressed patterns (what Photoshop actually writes), no indexed or 16-bit patterns, and Pattern Overlay only as a name/ID reference |

**Why this matters commercially.** [R6 §4.3](../research/R6-cross-platform-strategy.md) — written from the README — states `ag-psd` has "no Indexed/CMYK/Multichannel/Duotone/LAB, no 16- or 32-bit-per-channel, cannot read PSB," and R6's recommendation list repeats "accept its limits (no 16/32-bit, no CMYK, no PSB)." **R2's source-level verification supersedes this**, and the Spine has ruled accordingly: **§2a A4 — "`R2` is source-verified and later; it wins. Anywhere the two disagree about ag-psd, `R2` governs."** The real gap list is one item long for our purposes — CMYK/Lab — instead of four. That moves PSB and high-bit-depth PSD from "write it ourselves in Rust, months" to "already works, pass a flag," and it is the decisive input to **ADR-008**'s continued validity. This document's §6 is the gap list ADR-008 delegates here.

### 6.3 What it genuinely does not support

Confirmed by R2 §5.3 against source:

- **CMYK, Lab, Multichannel, Duotone** — `readPsd` throws `Color mode not supported`. Notably, **there *is* a CMYK decode branch** in `readImageData` (`psdReader.ts:975-1000`, with `cmykToRgb`) but it is unreachable because the header check rejects colorMode 4 first. R2: *"So CMYK support is written but disabled. Enabling it would be a small patch if you need it."*
- **Writing any colour mode other than RGB.**
- **3D effects.**
- **Vertical text orientation on write** — README: *"may end up creating broken PSD file that will crash Photoshop on opening."*
- **Predefined Paragraph Styles / Character Styles.**
- **Automatic recomposite** — change a layer's pixels or blend options and neither `psd.canvas` nor the layer canvas is regenerated. **R2 calls this "the largest practical limitation."** For Psyclone it is a non-issue: we own the compositor and would never use theirs.
- **Text bitmap regeneration** — see `invalidateTextLayers` (§5.4.1).
- Some smart-object filters, some metadata fields, animations partially (v15.0.0 added frame/timeline animations, so that README line is also arguably stale).
- **Arbitrary unknown tagged blocks are dropped** — the round-trip weakness rule P1 exists to fix (§7.4).

### 6.4 The CMYK gate — settled by Spine A5 / ADR-014

Spine §3's table reads "CMYK is read-only until v3," which sounds free. It is not: `ag-psd` **throws** on colour mode 4, and the working `cmykToRgb` branch at `psdReader.ts:975-1000` is unreachable behind the header check. R2: *"CMYK support is written but disabled. Enabling it would be a small patch if you need it."*

**This is not ours to decide — it is settled.** Spine **§2a A5** and **ADR-014** rule:

- **CMYK read moves to Phase 4**, explicitly scoped as *"patch or fork `ag-psd`"*. Whether we upstream a patch or vendor a fork is **OQ-01-10**, owned by `08-Performance-and-Tech-Decisions.md`, not by this document.
- **CMYK write and CMYK editing stay out of scope through v2.**
- **Until the patch lands, a CMYK PSD is converted to RGB on import** with a clear, **non-dismissable** provenance note recorded on the document and surfaced in the UI, so the user knows the file they are editing is not the file they opened.

The sequencing is the point: ADR-014 places CMYK behind **ADR-020**'s ICC transform chain, because a CMYK→RGB conversion without a real ICC profile pipeline produces *plausible-looking, wrong colour* — the worst failure mode for a fidelity product. R2 supplies the second trap that makes this concrete: **CMYK values are stored inverted (0 = full ink)**, which is why `cmykToRgb(..., true)` takes an invert flag ([R2 §7.4](../research/R2-psd-format-agpsd.md)).

**File-format obligations this places on us now, in Phase 1:**

1. Detect colour mode 4 (and 9 = Lab, 7 = Multichannel, 8 = Duotone) from the header **before** handing bytes to `ag-psd`, so the user gets our provenance note rather than an unhandled `Color mode not supported` throw.
2. Preserve the colour-mode-data section and every image resource verbatim (rule P1) **even on the conversion path**, so a Phase 4 build can re-derive what a Phase 1 build could not read.
3. Record `sourceColorMode: 'cmyk'` and the conversion parameters in document provenance and in `.psy` (§9.3), so the note survives save/reload.

### 6.4.1 Interim CMYK conversion path

Through Phase 3, a CMYK PSD opens as **Tier 1 flattened RGB only**, never as layers:

- Read the header ourselves; if mode 4, take the section-5 composite only, gated on image resource **1057** `hasRealMergedData` (§2.6). If that flag is false or absent, **refuse the file** with an explanatory message rather than showing a wrong image.
- De-invert the samples (0 = full ink), then convert CMYK→RGB through the embedded ICC profile (resource 1039) if present, or the configured working CMYK profile if not, using the ADR-020 transform chain once it exists. Before ADR-020's spike lands, use a naive `(1-c)(1-k)` conversion **and say so in the provenance note** — a documented approximation is acceptable, an undocumented one is not.
- Mark the document `readOnlyPsdExport: true`. **We never write a CMYK PSD**, and we never overwrite the CMYK source file.

### 6.5 TypeScript API surface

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
function getCompositeImageData(psd: Psd): PixelData | undefined;
function decodeLayerPixels(...): ...;
function initializeCanvas(createCanvas: (w: number, h: number) => Canvas): void;
```

It also exports **ABR (brush)** and **CSH (custom shape)** readers, and an ASE parser internally — genuinely useful for Photoshop asset import (`06-Tools-Specification.md`).

**Type design.** `Psd` and `Layer` both extend `LayerAdditionalInfo`, a ~90-field flat interface. There is **no discriminated union for layer kinds**: a group is `children`, a text layer is `text`, an adjustment layer is `adjustment`, a smart object is `placedLayer`, a shape layer is `vectorMask` + `vectorFill`. `AdjustmentLayer` *is* a proper 16-member discriminated union.

**Two impedance mismatches with Spine §6** that the seam must translate (§7.3): `Layer.blendMode` is a human-readable string (`'multiply'`), while Spine §6 mandates PSD 4CC keys (`'mul '`) as our canonical wire value; and `Layer.opacity` is `0..1`, not the wire's `0..255`.

**A typing hazard:** `layer.imageData` is polymorphic — `Uint8ClampedArray | Uint16Array | Float32Array` depending on `psd.bitsPerChannel`. Our wrapper narrows this once, at the seam, and the rest of the codebase never sees the union.

### 6.6 Canvas vs `useImageData` vs `useRawData`

| Mode | Behaviour | Our use |
|---|---|---|
| **Default (canvas)** | Every layer, mask and the composite becomes an `HTMLCanvasElement`. Node requires `import 'ag-psd/initialize-canvas'` + `node-canvas`. **Danger: canvas 2D contexts store premultiplied alpha, so `putImageData` → `getImageData` is not lossless for partially-transparent pixels** — colours in transparent-ish regions get quantised | **Never.** This mode is disqualified by Spine ADR-010 (straight alpha in the model) alone |
| **`useImageData: true`** | Populates `imageData: PixelData` (`{width, height, data}`); `Uint8ClampedArray` / `Uint16Array` / `Float32Array` by depth. **No canvas dependency at all** — headless Node with zero native modules | Fallback for small files |
| **`useRawData: true`** (v30.0.0+) | `readPsd` does **not** decompress any bitmap. Layers carry `rawData: LayerRawData` holding compressed channel byte ranges; you call `getLayerImageData(layer)` per layer, on demand | **Default.** This is the memory-safe path and the only one compatible with Spine C3's hard tile-cache budget |

`initializeCanvas(createCanvas)` swaps in a canvas factory (`OffscreenCanvas` in workers, node-canvas in Node). v29.0.0 simplified it to a single `(width, height) => Canvas` function. We do not call it.

**Environments:** Node (node-canvas only for canvas mode), browser (ESM/CJS/UMD), and Web Workers (needs `OffscreenCanvas` + `bitmaprenderer`). Note open issue **#261 — "Web worker example is incorrect."** We run it in a Worker regardless; we just do not follow their example.

### 6.7 Performance and memory

**The headline number:** issue [#39](https://github.com/Agamnentzar/ag-psd/issues/39) reports a **170 MB PSD consuming ~2 GB of RAM** in-browser — **~12× the file size**. R2 is explicit that this ratio is *structural, not a bug*: a PSD stores compressed one-channel-at-a-time planes, while `ag-psd` decodes every layer to a full RGBA8 buffer of the layer's *bounding box*. For a document with many full-canvas layers that is `W × H × 4 × layerCount` bytes, plus a second copy if canvases are materialised.

**v31.0.0 (June 2026) is the direct response** and is a breaking change:

- A **default 2 GB total memory limit** when decoding; exceeding it throws `Exceeded memory limit`. Configurable via `ReadOptions.totalMemoryLimit`; explicitly passing `undefined` disables it.
- The limit is a running budget decremented as each layer/mask/composite bitmap is allocated (`psdReader.ts:655-670, 873-876, 1495-1503`).
- **v31.0.1 immediately fixed "incorrect handling of memory limit"** — R2: *"this machinery is new and lightly seasoned."*

`readPsd` is **fully synchronous** and will stall the event loop on a large file — which is why it lives in a Worker (§7.2). `writePsd` allocates and grows a single buffer then copies; `writePsdUint8Array` skips the final copy and is what we call. `compress: true` (ZIP) is documented as "may be significantly slower."

### 6.8 Known issues

From the ~53 open issues, R2's clusters:

- **Text — the weakest area by a distance.** #263 (fontSize inconsistent with source), #262 (re-rendering a text layer changes its layout), #251 ("text layers have 0x0 dimensions"), #255 (PostScript name resolution).
- **Smart objects.** #249 (linked smart-object imageData is all-white unless flattened), #241 (replacing an image inside a smart object), #244 (smart-filter data unreadable).
- **#250 — self-round-trip failure**: *"Error in `readAdditionalLayerInfo` for file written with ag-psd."* A file the library wrote cannot be read back by the library. **R2 calls this "the most concerning single issue for a round-trip use case,"** and it is the direct justification for §13.4's read→write→read gate running against *our* output on every PR.
- Historical, instructive: v17.0.6 "broken file after saving with layer name longer than 255 characters"; v19.0.0 "rare issue with saving files resulting in corrupted file"; v18.0.1 `fillRule` written wrong; v20.2.1 negative `globalAngle`.

### 6.9 Build vs buy — the decision

**Decision: use `ag-psd`, vendored and wrapped, for Phases 1–3.** This affirms **Spine ADR-008** ("`ag-psd` (TypeScript) for PSD I/O in Phases 1–3 — Accepted, revisit Phase 4").

The alternatives, per [R2 §5.8](../research/R2-psd-format-agpsd.md) and [R6 §4.3](../research/R6-cross-platform-strategy.md):

| Option | Verdict |
|---|---|
| Rust `psd` (chinedufn) | **Not viable.** Last release 0.3.4, 16 Aug 2022. Author: "My approach was to support as much of the PSD spec as I needed." No blend modes, adjustment layers, smart objects, 16/32-bit or CMYK |
| `psd-tools` (Python) | Best **compositor** and best colour-mode coverage, but Python — wrong runtime for both our shells. Excellent as a **test oracle** (§13.6) |
| `libpsd` (C, LGPL) | The only library that re-blends after parameter edits, but CS-era, read-only, dead upstream, LGPL |
| `psd.js` | Abandoned since 2021 |
| **Write our own Rust PSD stack now** | R2's own estimate for Tier 3 is 3–4 months *before* the Rust/WASM/napi plumbing, against a library that is already there. Against Spine §7's honesty clause this is indefensible in Phase 1 |

**Wrapping is mandatory, not optional.** We never import `ag-psd` outside `@psyclone/psd`. That package owns: the raw-block preservation pass (§7.4), the blend-mode and opacity translation, the polymorphic-`imageData` narrowing, the memory budget, and the CMYK patch. The wrapper is the thing we port in Phase 4; nothing above it changes.

#### 6.9.1 Named triggers that force a Rust port

**ADR-008 owns the canonical trigger list; it is reproduced here because this document is where the evidence for each trigger is gathered.** Any **one** fires the ADR-008 revisit and the Phase-4 `psyclone-psd` crate becomes work-in-progress rather than a plan.

| # | ADR-008 trigger | The measurement that decides it, and where it lives |
|---|---|---|
| **T1** | **Performance** — PSD open exceeds the budget (hard 120 ms/MB + 40 ms/layer) on the Phase 3 corpus **and** profiling attributes >40% of it to `ag-psd` rather than to tile ingestion | The corpus timing harness, §13.7 |
| **T2** | **Preservation** — the unknown-block requirement (§1.4, rule P1) cannot be met by wrapping or patching `ag-psd`. R2 names dropped unknown blocks as its biggest round-trip weakness; §7.4's second pass is the mitigation, and if that mitigation fails the port is forced | The preservation round-trip gate, §13.4 |
| **T3** | **CMYK** — ADR-014's patch/fork proves larger than a bounded patch, at which point we already own a fork and the same effort buys a port | §6.4; OQ-01-10 |
| **T4** | **iPad memory** — `ag-psd`'s decode-time allocations prove incompatible with the ~400 MB iPad ceiling (Spine C3), i.e. it materialises whole layers where we need tiles | The iPad memory-ceiling test, §13.7 |
| **T5** | **Recomposite** — we implement PSD composite *writing* with our own compositor and find the round trip is cleaner in a single-language pipeline | §2.6; OQ-01-09 |

Two further operational triggers, offered as candidates to ADR-008 rather than asserted here (**OQ-07-02**):

- **Maintenance stall** — no release for 12 months, which ADR-008's "Revisit if" clause already treats as converting this into a fork-or-port decision.
- **Supply chain** — MIT relicensing, or a compromise in the exactly-pinned `pako@2.1.0` / `base64-js@1.5.1`.

Until then, effort goes into the *wrapper* (preservation, descriptor tables, corpus, conformance), all of which is **portable to the Rust port unchanged** because it is data and tests, not parsing code. That is the strategic point: the expensive assets we build in Phases 1–3 are exactly the assets a Rust rewrite would otherwise have to re-derive.

---

## 7. Integration architecture

### 7.1 The problem, stated precisely

Spine Rule 1 puts "Codecs + PSD I/O" inside the Rust core. Spine Rule 4 grants TypeScript ownership of `ag-psd`-based PSD parsing for Phases 1–3. These are not in conflict once the distinction is made explicit, and making it explicit is this section's job:

> **The PSD I/O *interface* is core-owned and permanent. The Phase 1–3 PSD I/O *implementation* is TypeScript and temporary.**

Everything above `@psyclone/psd` — the document model, the tile store, the command log, the UI — codes against the interface and cannot observe which implementation is behind it. That is what makes the Phase 4 port a module swap rather than a refactor.

### 7.2 Where the seam is

`03-Architecture-Overview.md` §5 owns the process and thread model; this is the PSD-specific placement within it.

| Concern | Owner | Runs in |
|---|---|---|
| Byte-range reading, decompression, structure parsing | `@psyclone/psd` (wraps `ag-psd`) | **I/O worker** (Spine §4 `W3`) |
| Raw-block preservation second pass (§7.4) | `@psyclone/psd` | I/O worker |
| Blend-mode / opacity / bit-depth normalisation | `@psyclone/psd` | I/O worker |
| Tiling, COW, LRU, mipmaps, document model | `psyclone-core` (Rust) | **Document worker** |
| Compositing, effects, adjustments | `psyclone-core` (Rust) | Document worker + GPU |
| PSD serialisation from the core's model | `@psyclone/psd` | I/O worker |

**`readPsd` is fully synchronous** ([R2 §5.6](../research/R2-psd-format-agpsd.md)) and will stall whatever thread it runs on. It therefore never runs on the renderer main thread — not for a thumbnail, not for a "quick peek," not ever. On desktop we additionally have the option of a `utilityProcess` ([R4 §1](../research/R4-electron-gpu-constraints.md)), which is the right home if PSD parsing ever needs to survive a renderer crash; recorded as **OQ-07-04**.

The seam is one TypeScript interface, and the only PSD types that cross it are ours, never `ag-psd`'s:

```ts
// @psyclone/psd — the entire surface the rest of the app sees.
export interface PsdReader {
  /** Pass A: structure only. No bitmap is decompressed. */
  readStructure(bytes: Uint8Array, opts: PsdReadOptions): Promise<PsdSkeleton>;
  /** Pass B: decode exactly one layer's channels, on demand. */
  decodeLayer(handle: PsdHandle, layer: PsdLayerRef): Promise<DecodedPlanes>;
  /** The file's own stored composite, if image resource 1057 says it is real. */
  decodeComposite(handle: PsdHandle): Promise<DecodedPlanes | null>;
  dispose(handle: PsdHandle): void;
}

export interface DecodedPlanes {
  readonly bounds: Rect;                       // layer bounds; MAY exceed the canvas (§2.8)
  readonly depth: 8 | 16 | 32;
  readonly channels: readonly DecodedPlane[];  // straight alpha, per ADR-010
}
export interface DecodedPlane { readonly id: PsdChannelId; readonly data: Uint8Array | Uint16Array | Float32Array; }
```

Note what is *absent*: no `Canvas`, no `HTMLCanvasElement`, no `Psd`, no `Layer`. The canvas mode is disqualified outright by **ADR-010** — canvas 2D stores premultiplied alpha, so `putImageData` → `getImageData` is not lossless for partially transparent pixels ([R2 §5.5](../research/R2-psd-format-agpsd.md)), and our model is straight-alpha.

### 7.3 Translations the seam must perform

Every one of these is a place where a naive integration produces a silently wrong document.

| From `ag-psd` | To Psyclone | Rule |
|---|---|---|
| `blendMode: 'multiply'` (human-readable string) | `BlendMode` = `'mul '` (PSD 4CC) | Spine §6 and `04` §4.1 make the 4CC canonical. A total, exhaustively-tested bidirectional map; an unknown string is an error, never a silent `'norm'` |
| `opacity: 0..1` (float) | `opacity: 0..255` (u8) | `04` §4.2 stores the wire value. Round-tripping through a float loses the exact byte, which shows up as a 1-LSB composite diff in §13.5 |
| `imageData: Uint8ClampedArray \| Uint16Array \| Float32Array` | `depth` + a narrowed plane | Narrowed **once**, here. R2 calls the polymorphism "a real typing hazard"; nothing above the seam ever sees the union |
| `children` presence ⇒ group | Explicit `LayerKind::Group` | `04` §3.3 uses a discriminated union; `ag-psd`'s flat bag does not |
| `text` / `adjustment` / `placedLayer` / `vectorMask`+`vectorFill` presence | `LayerKind::{Text,Adjustment,SmartObject,Shape}` | Same |
| 32-bit float planes, **typically linear** ([R2 §7.3](../research/R2-psd-format-agpsd.md)) | Document working space | Spine **C8/A2**: 8- and 16-bit blend gamma-encoded, **32-bit blends linearly**. So 32-bit planes are ingested linear and *stay* linear — no gamma step at import, contrary to the 8-bit path. Getting this backwards is the classic import bug |
| Enum values `'BlnM.Nrml'` / `'BlnM.normal'` / `'BlnM.colorBurn'` | One canonical enum | §2.5.2 — three-way tolerant decode |

### 7.4 Preservation second pass — closing `ag-psd`'s round-trip gap

R2's finding: `ag-psd` **drops** tagged blocks it does not recognise, and preserves only a named list of image resources on `_ir<ID>` fields. Rule P1 requires better. We cannot fix this inside `ag-psd` without a fork, so we fix it *beside* it.

**Mechanism.** `@psyclone/psd` runs a second, independent, structure-only scan over the same `Uint8Array`. It does not decompress anything; it walks lengths.

1. Parse the header (26 bytes) to learn `large` (PSD vs PSB), depth and colour mode.
2. Walk the image-resources section, recording `(id, name, byteRange)` for **every** resource.
3. Walk the layer-and-mask section: for each layer record, skip to the extra-data field and record `(key, signature, byteRange, ordinal)` for **every** tagged block; then the document-level tagged blocks likewise.
4. Slice those ranges into `OpaqueBlock`s and attach them by layer index, which is the join key against `ag-psd`'s layer array.

**Cost.** One linear pass over the file reading only length fields — no decompression, no allocation beyond the block index. On a 500 MB PSB this is I/O-bound and effectively free next to Pass B. **This is the cheapest large fidelity win available to us**, exactly as R2 predicts, and it is what makes ADR-008's preservation trigger (T2) unlikely to fire.

**Risk.** The second pass duplicates `ag-psd`'s section-walking logic and can disagree with it. Mitigation: the pass asserts that its layer count and every section boundary match `ag-psd`'s, and **fails the open** on disagreement rather than producing a mis-joined preservation set. A file we cannot walk consistently is a file we must not claim to preserve.

### 7.5 Getting pixels into the tile store without a giant copy

**The honest framing first.** A true zero-copy path from `ag-psd` to the Rust tile store **does not exist**, and any design that claims one is wrong. `ag-psd` allocates its output in the JS heap; WASM linear memory is a separate address space; and per [R4 §1](../research/R4-electron-gpu-constraints.md), the V8 memory cage additionally forbids external-backed `ArrayBuffer`s on the native side. The goal is therefore not "no copy" but **"exactly one bounded copy per layer, immediately released."**

The ingestion loop, per layer:

```
for each layer, in viewport-priority then bottom-up order:
  1. planes = decodeLayer(handle, ref)        // ag-psd decompresses ONE layer
  2. lease  = core.leaseIngestStaging(bytesNeeded)   // a wasm-side staging buffer
  3. copy planes -> lease.view                       // the single copy, tile-row at a time
  4. core.ingestPlanes(layerId, bounds, depth)       // Rust interleaves + tiles in place
  5. lease.release(); planes = null                  // JS buffer immediately collectable
```

**Why this is bounded.** Step 1's peak is one layer's bounding box, not the document. Step 2's staging buffer is reused across layers and sized to the largest single layer, not the sum. Nothing accumulates: after step 5, the only retained memory is tiles in the Rust tile store, which are under the Spine C3 LRU budget and can spill to scratch (C4).

**Interleaving happens in Rust, not JS.** PSD channel data is *planar* (all R, then all G…), and our tiles are interleaved RGBA. Doing the transpose in TypeScript would mean a second full-size buffer and a slow scalar loop; doing it in Rust means it happens during the tiling pass with SIMD, writing straight into 128×128 tiles.

**Tile granularity.** Per Spine **A1/ADR-013**, storage tiles are **128×128** and GPU work batches over 512×512 atlas pages. *(Note: `04-Document-Model.md` §5.1 and its §9.3 manifest example still say 256 — the Spine wins; flagged in this document's hand-back.)* The staging copy is therefore performed in **tile-row bands of 128 scanlines**, so the staging buffer is `layerWidth × 128 × channels × bytesPerSample` rather than the whole layer — typically a few MB. This is the mechanism that keeps a 30,000-px-wide layer from ever needing a full-width, full-height intermediate.

**Alpha.** PSD channel `-1` is straight alpha and our model is straight alpha (**ADR-010**), so ingestion performs **no** premultiplication. Premultiplication happens only on GPU upload, which `05-Compositing-and-Rendering.md` owns.

**Lease discipline.** The staging lease obeys `03` §6.5 exactly: it carries a `MemoryEpoch`, it is never held across an `await`, and the core cannot grow WASM memory while it is open. `WebAssembly.Memory.grow()` detaches the backing `ArrayBuffer` and silently turns every existing view into a zero-length window onto nothing — so the ingest loop takes the lease *inside* the per-layer step and releases it before yielding. **Never hoist the lease out of the loop.**

### 7.6 Streaming and incremental parse for large files

Three mechanisms, all mandatory from Phase 1 — R2's instruction is *"apply the lazy decode and a memory budget from day one; do not learn this lesson from a production OOM."*

**1. `useRawData: true` from the first line of code.** `readPsd` does not decompress any bitmap; layers carry `rawData` holding compressed channel byte ranges, and `getLayerImageData(layer)` decodes one on demand. This is the only mode compatible with the Spine C3 budget and it is what makes Pass A cheap.

**2. Two-pass progressive open**, matching `03` §8.2's sequence exactly: structure first, then the file's own composite for an immediate first paint (only when resource 1057 `hasRealMergedData` is true — §2.6), then layers in viewport-priority order, one `ChangeNotification` per layer.

**3. A hard memory budget and hostile-input guards.** `ag-psd` v31 carries a default **2 GB** `totalMemoryLimit`, decremented per allocated bitmap; v31.0.1 immediately fixed "incorrect handling of memory limit," so R2's judgement — *"this machinery is new and lightly seasoned"* — means we set it explicitly and do not rely on the default. We set it to the Spine C3 budget (~1 GB desktop, ~400 MB iPad), not to 2 GB.

R2 relays the `ag-psd` README's threat model, which we adopt verbatim as a validation gate: *"maliciously formatted files can declare large layer sizes without having to encode any data inside the file. As such even valid PSD files could require terabytes of memory to be decompressed into bitmaps."* Concretely, before decoding anything:

- Reject `width`/`height` outside 1–30,000 (PSD) or 1–300,000 (PSB).
- **Validate every layer's bounds independently of the document's** — R2: *"layer sizes are INDEPENDENT of document size and can exceed it."* A layer claiming 200,000 × 200,000 inside a 1000×1000 document is the attack.
- Cap layer count, and cap total declared decompressed bytes against the budget *before* allocating.
- Decode one layer at a time and let GC reclaim between layers; never decode documents in parallel.

These are not paranoia. They are the difference between an editor and a remote OOM.

### 7.7 What moves to Rust in Phase 4

ADR-008's port, when triggered, proceeds in the order that retires risk fastest:

| Step | Moves | Why first |
|---|---|---|
| 1 | **Channel codecs** — RLE/PackBits, ZIP, ZIP-with-prediction, and the planar→tiled interleave | Pure, hot, trivially testable against `ag-psd` output byte-for-byte. This is ADR-008's named "likely first step" and it alone addresses trigger T1 |
| 2 | **Structure reader** — header, resources, layer records, tagged-block walk | Subsumes the §7.4 second pass; the two become one pass |
| 3 | **Descriptor reader/writer** + the `descriptor-types.json` table | The table is already data (§4.6) and ports unchanged |
| 4 | **Writer** | Highest risk; last, with §13.4's round-trip gate already in place |
| — | **Engine Data** | Stays a parse-and-preserve blob in either language. Porting it changes nothing (§5) |

**What does not need porting because it was never `ag-psd`'s:** the preservation model, the type table, the corpus, the conformance harness. That is the point of §6.9's "wrapping is mandatory" rule — the expensive, slow-to-build assets are language-neutral by construction, so the port is bounded work against a green test suite rather than a rediscovery of the format.

### 7.8 Open-PSD sequence

```mermaid
sequenceDiagram
    autonumber
    participant U as User
    participant MT as Renderer main<br/>(React)
    participant IO as I/O worker<br/>@psyclone/psd + ag-psd
    participant DW as Document worker<br/>psyclone-core (Rust)
    participant GPU as GPU backend

    U->>MT: drop / open file.psd
    MT->>IO: transfer ArrayBuffer (no copy)
    IO->>IO: header: '8BPS', version, W/H, depth, colour mode
    alt colour mode is CMYK / Lab / Multichannel / Duotone
        IO-->>MT: provenance note — converted to RGB (ADR-014, §6.4.1)
    end
    IO->>IO: validate limits (§7.6) — reject hostile bounds
    IO->>IO: PASS A — readPsd { useRawData: true, totalMemoryLimit: C3 budget }
    IO->>IO: second pass — index every unknown block (§7.4)
    IO-->>IO: assert both passes agree on layer count + boundaries
    IO->>DW: DocumentSkeleton + OpaqueBlock index (structured clone)
    DW->>DW: build layer tree, blend params, preservation attachments
    DW-->>MT: ChangeNotification { structureChanged }
    MT->>MT: tab opens, Layers panel renders with placeholders

    opt image resource 1057 hasRealMergedData == true
        IO->>IO: decodeComposite()
        IO->>DW: composite planes (transferred)
        DW->>GPU: upload as temporary display layer
        GPU-->>MT: FIRST PAINT
    end

    loop each layer — viewport-intersecting first, then bottom-up
        IO->>IO: getLayerImageData(layer) — ONE layer decompressed
        IO->>DW: DecodedPlanes (transferred, straight alpha)
        DW->>DW: lease staging buffer (epoch-stamped)
        DW->>DW: copy in 128-scanline bands → interleave → 128×128 tiles
        DW->>DW: release lease; JS buffer collectable
        DW-->>MT: ChangeNotification { progress, invalidatedLayers }
    end

    DW->>DW: drop temporary composite layer
    DW->>GPU: composite for real, from tiles
    DW-->>MT: ChangeNotification { revision, complete } — document editable
```

---

## 8. Other formats

### 8.1 Format support matrix

**Library-naming caveat.** Crates and packages named in [R4](../research/R4-electron-gpu-constraints.md) or [R6](../research/R6-cross-platform-strategy.md) are cited. All others are marked **[INFERRED]** — they are real, current packages to the best of the author's knowledge, but no research source in this repository verifies their version, health or suitability. **Every [INFERRED] choice must be re-verified and pinned at implementation time**, per **ADR-025** (dependency policy). Versions are given only where research gives them.

| Format | Library — read | Library — write | R/W | Bit depths | Colour management | Metadata | Phase | Gotchas |
|---|---|---|---|---|---|---|---|---|
| **PNG** | `png` (R6) | `png` (R6); `oxipng` for optimise **[INFERRED]** | R+W | 1/2/4/8/16 | `iCCP`, `sRGB`, `gAMA`, `cHRM` read + written | `tEXt`/`iTXt`/`eXIf` | **P1** | 16-bit PNG is big-endian. Interlaced (Adam7) decode is a separate path. APNG is a *different* feature — see §8.6 |
| **JPEG** | `zune-jpeg` / `jpeg-decoder` (R6) | `jpeg-encoder` **[INFERRED]**; `turbojpeg` bindings on desktop for speed (R6) | R+W | 8 (12-bit rare, out of scope) | APP2 ICC (multi-segment) | APP1 EXIF, APP1 XMP, APP13 IPTC | **P1** | ICC profiles **span multiple APP2 segments** and must be reassembled. No alpha — ever. Progressive decode is slower but smaller. Orientation: §11.3 |
| **TIFF** | `tiff` (image-rs) **[INFERRED]**; `libtiff` via native addon for the long tail (R4 §6) | `tiff` **[INFERRED]** | R+W | 1/8/16/32, float | ICC in tag 34675 | EXIF IFD, XMP tag 700, IPTC tag 33723 | P2 (read) / P3 (write) | §8.2 — the format that is a family |
| **WebP** | `image-webp` **[INFERRED]** | `image-webp` lossless **[INFERRED]**; `libwebp-sys` for full lossy control **[INFERRED]** | R+W | 8 | ICC chunk | EXIF + XMP chunks | P2 | Lossy WebP is **YUV 4:2:0 always** — chroma detail is lost regardless of quality. Max dimension **16,383 px**. Animation: §8.6 |
| **AVIF** | `libavif`/`dav1d` via `image`'s avif feature **[INFERRED]** | `ravif` (wraps `rav1e`) **[INFERRED]** | R+W | 8/10/12 | ICC + CICP/NCLX | EXIF + XMP boxes | P3 | Encoding is **slow** — seconds per megapixel; must run in a worker with progress. 10/12-bit is a genuine advantage over JPEG/WebP. Decode via a dav1d binding is a native dep; the browser can also decode it for preview |
| **GIF** | `gif` **[INFERRED]** | `gif` + `imagequant`/`color_quant` **[INFERRED]** | R+W | 8 (256-colour palette) | None — sRGB assumed | Comment ext. only | P2 | 1-bit transparency, no alpha. Palette quantisation quality *is* the feature. Animation: §8.6 |
| **BMP** | `image` (R6) | `image` (R6) | R+W | 1/4/8/16/24/32 | Rarely; BITMAPV5 has embedded profile | None | P2 | Bottom-up row order by default. The 32-bit alpha channel is frequently garbage — check `BITMAPV*` masks, and treat alpha as opaque if the header is V3 |
| **TGA** | `image` (R6) | `image` (R6) | R+W | 8/16/24/32 | None | None | P3 | RLE variant + origin-corner flag. Still common in game pipelines, which is why it is here at all |
| **HEIC/HEIF** | `libheif-rs`/`libheif-sys` via native addon **[INFERRED]**; R4 §6 names HEIF as native-worthy | Same, **decode-only in v1** | **R only** | 8/10 | ICC + NCLX | EXIF, XMP | P4 | **Licensing: HEVC patents.** `libheif` is LGPL; the HEVC decoder it links may not be redistributable in a commercial product without a licence. **Legal review before shipping** — OQ-07-09. Ship as an optional component |
| **ICO** | `image` **[INFERRED]** | `image` **[INFERRED]** | R+W | 1/4/8/24/32 | None | None | P3 | A container of multiple sizes; PNG-compressed entries are legal for ≥256 px. Export must offer the size set |
| **SVG** | `resvg` / `usvg` (R6) | — (export via our own path serialiser) | R (+W of shapes, P4) | vector | `color-profile` largely unsupported in practice; sRGB assumed | — | P3 | §8.5 |
| **PDF** | `pdfium-render` (PDFium) via native addon **[INFERRED]** | — | **R only** | vector + raster | Per-object; CMYK common | XMP | P4 | §8.4. `mupdf` is **AGPL** — a licensing hazard for a commercial product. Do not use it |
| **EXR** | `exr` (pure Rust) **[INFERRED]**; R4 §6 names OpenEXR as native-worthy | `exr` **[INFERRED]** | R+W | 16/32 float | Linear, chromaticities attribute | Arbitrary attributes | P4 | Multi-part and deep EXR are separate beasts — support scanline/tiled RGBA only. **Linear data**: per Spine A2, a 32-bit document blends linearly, so EXR is the natural fit |
| **HDR (Radiance)** | `image` hdr decoder **[INFERRED]** | `image` **[INFERRED]** | R+W | RGBE → 32f | Linear | None | P4 | RGBE is shared-exponent; round-tripping through float is lossy in the last bits |
| **RAW** | `rawler` **[INFERRED]**, or **LibRaw** via native addon (R4 §6 names libraw as worth going native) | — | **R only** | 12/14/16 → 32f | Camera profile → working space | EXIF, MakerNotes | P4 | §8.3 |

**Cross-cutting rules.**

- **Every decoder runs in a worker** (Spine §4 `W3`), never on the main thread, and every decoder is fed through the same hostile-input validation as §7.6: dimensions, declared decompressed size, and layer/frame counts checked *before* allocation.
- **`createImageBitmap()` is used for preview decode where the browser already supports the format** (PNG, JPEG, WebP, AVIF, GIF) — R4 §6 notes this gives off-main-thread decode for free. It is a *preview* path only: it yields premultiplied, colour-managed-by-Chromium pixels, so it never feeds the document model.
- **Decode never silently changes bit depth.** A 16-bit PNG opened into an 8-bit document is a conversion, and conversions are recorded in provenance (§11.5) and surfaced.

### 8.2 TIFF — the format that is a family

TIFF is not a format; it is a container specification with dozens of mutually-incompatible dialects, and "we support TIFF" is a claim that means nothing without a compatibility list. A TIFF may be:

- **any of ~10 compression schemes** — none, LZW, PackBits, Deflate/ZIP, CCITT G3/G4, JPEG (old-style *and* new-style, which are different), and increasingly JPEG 2000 or ZSTD/WebP via extensions;
- **stripped or tiled**, with any strip/tile size;
- **any photometric interpretation** — WhiteIsZero, BlackIsZero, RGB, palette, transparency mask, CMYK, YCbCr, CIELab, ICCLab;
- **any bit depth** including 1, 2, 4, 12, 24, 32-integer and 32-float, with per-sample bit depths that need not be equal;
- **planar or chunky** configuration;
- **BigTIFF** (64-bit offsets, different magic), which is a different parser;
- **little- or big-endian**, declared by the first two bytes (`II` vs `MM`).

**Our position.** Read the mainstream intersection — uncompressed / LZW / PackBits / Deflate, stripped or tiled, BlackIsZero or RGB or palette, 8/16/32 bits, chunky or planar, both endiannesses, plus BigTIFF — and **fail loudly and specifically** on everything else: *"This TIFF uses CCITT Group 4 compression, which Psyclone does not read."* A named refusal is worth ten times a wrong image. Write exactly one dialect: **RGB(A), chunky, tiled, Deflate, 8 or 16 bits**, with the ICC profile in tag 34675.

**Layered TIFF.** Photoshop writes layers into a TIFF as a private tag — the same `8BIM`-structured layer-and-mask data that a PSD carries, embedded in the TIFF's tag space, which is why a "TIFF" saved from Photoshop with layers is often larger than the equivalent PSD. R2 does not document this tag, so its ID and exact framing are **[UNVERIFIED]** here and must be established from the corpus before implementation (**OQ-07-06**). What we can commit to now is the *policy*, which follows directly from rule P1: **if a TIFF carries a Photoshop layer blob we do not parse, we preserve it verbatim and re-emit it**, so that opening and re-saving a layered TIFF in Psyclone does not destroy the layers for Photoshop — even in a phase where we only read the flattened image.

This matters more than it looks: [R2 §5.8](../research/R2-psd-format-agpsd.md) records that Krita's own documentation *recommends against PSD* and prefers `.ora` or `.tiff` for interchange, so layered TIFF is a real path our users' other tools will push them down.

### 8.3 RAW — native addon versus WASM

RAW is the clearest "go native" case in the whole codec list, and [R4 §6](../research/R4-electron-gpu-constraints.md) says so explicitly:

> **Worth going native: libraw / RAW decoding.** *"Huge C++ codebase, vendor-specific formats, frequent updates, needs threads and SIMD. WASM builds exist but the maintenance and size cost is real. Best run in a `utilityProcess`, isolated from the UI."*

The trade:

| | LibRaw via napi-rs native addon | `rawler` (pure Rust) **[INFERRED]** | LibRaw compiled to WASM |
|---|---|---|---|
| Camera coverage | Best available; updated per camera release | Good and growing, but behind | Same as native |
| Build burden | R4 §6: **8 targets** — win32/darwin/linux × x64/arm64, plus glibc *and* musl | One `cargo build`; runs on iPad | One artefact, all platforms |
| Electron coupling | None **if** it is pure Node-API — R4 §6: *"A pure Node-API addon avoids all of this"* (no `@electron/rebuild` per major) | None | None |
| Threads / SIMD | Full | Full natively; SIMD-only in wasm | SIMD yes, threads need COOP/COEP (Spine C6) |
| Memory | Unbounded, mmap possible | wasm32 capped at 4 GB | wasm32 capped at 4 GB |
| iPad | **Unavailable** | Works | Works |
| Code signing | Native binaries must be signed and notarised | — | — |

**Decision.** Desktop uses **LibRaw in the single napi-rs native addon** sanctioned by **ADR-012**, running in a `utilityProcess` per R4's recommendation, with a **fill-my-buffer API**: R4 §6 is emphatic that the V8 memory cage forbids external-backed `ArrayBuffer`s, so the addon must `napi_create_buffer` first and decode *into* V8-allocated memory — *"design your native API as 'here is a destination buffer, fill it' rather than 'return me a buffer'. Any third-party library that insists on owning its output allocation costs you a full copy."* For an image editor moving hundreds of MB per operation, R4 calls this workaround **mandatory**, not preferred. iPad gets `rawler` in WASM with a narrower camera list and a clear "unsupported camera" message. RAW is **Phase 4** and **read-only, always** — we never write a RAW file.

RAW decode is also where colour management stops being optional: a RAW file is sensor data plus a camera matrix, and "open a RAW" means "demosaic, white-balance, and transform camera space → working space." That chain depends on **ADR-020**, which is why RAW sequences behind it.

### 8.4 PDF — vector import fidelity

PDF import is the format most likely to disappoint, because users expect "open the PDF" to mean "open it the way Illustrator does," and it will not.

**What we will do (Phase 4):** rasterise a chosen page at a chosen resolution via **PDFium** (`pdfium-render` **[INFERRED]**) in the native addon, into a single raster layer, with a dialog offering page selection, resolution, colour mode, transparent-vs-white background, and crop-to (media/crop/trim/bleed/art box). This is the same contract Photoshop's "Import PDF" offers for the raster path, and it is honest.

**What we will not do:** convert page content streams into editable shape layers. The reasons are structural, not effort-related — a PDF's graphics model has no concept of a "layer" in our sense (optional content groups are close but not equivalent), text is positioned glyph-by-glyph with embedded subset fonts that often lack a usable `ToUnicode` map, and colour is per-object and frequently **CMYK or spot** — which lands squarely in ADR-014's out-of-scope zone. A half-working vector import that mangles a client's artwork is worse for us than an honest raster import.

Two notes. First, **`mupdf` is AGPL** and must not be linked into a commercial product; PDFium is BSD-3 and is the correct choice. Second, R4 §1 records that **Electron 41 renders PDFs in the same `WebContents` via OOPIF** — that is a *viewer* capability and is unrelated to import; do not confuse the two.

### 8.5 SVG — shape layers versus rasterise

SVG is the one vector format where editable import is achievable, because `resvg`/`usvg` (R6-named, "mature, widely deployed") already normalises the messy parts — CSS cascade, `use` expansion, transforms, unit resolution, style inheritance — into a clean tree of paths, and a path is a thing our document model already has (`04` §3.7, §8.3).

**On import, the dialog offers three modes:**

| Mode | Result | When |
|---|---|---|
| **Shape layers** | Each `usvg` path becomes a `LayerKind::Shape` with our path data, fill and stroke. Resolution-independent, editable with the Pen tool, exportable back to PSD as `vmsk` + `SoCo`/`GdFl` (§3.5, §3.7) | Icons, logos, UI assets — the common case |
| **Rasterise at size** | One raster layer at a chosen resolution | Complex illustrations; anything using filters, masks, gradients-on-strokes, or patterns we do not model |
| **Rasterise + keep source** | Raster layer, with the original SVG bytes preserved as a blob so a later phase can re-import losslessly | The safe default for anything that fails the fidelity check below |

**The fidelity check that decides the default.** After `usvg` normalisation, we walk the tree; if it contains only constructs our shape model can represent — paths, solid and linear/radial gradient fills, solid strokes with our supported caps/joins/dashes, groups, opacity, clip paths expressible as vector masks — we default to **Shape layers**. If it contains SVG filters, blend modes we do not map, `feImage`, embedded raster, text we cannot convert to outlines, or pattern fills, we default to **Rasterise + keep source** and say why. Deciding by *inspection* rather than by user guess is what makes this feature trustworthy.

**Text in SVG** is converted to outlines on shape import (with a note), because keeping it as live text would require font matching we cannot guarantee — the same honesty position as §5.

**Export** is Phase 4 and covers shape layers only: our paths → SVG paths. We do not attempt to export raster content as SVG.

### 8.6 Animated GIF and WebP

Animation is a **Spine §0 non-goal for v1** ("Video/timeline"), and this section exists to draw the line precisely rather than to open the door.

**Read (Phase 2–3).** An animated GIF or WebP imports as **frames → layers**: one layer per frame, in a group, with per-frame delay and disposal method preserved as metadata on each layer. This is Photoshop's own behaviour with "Make Frame Animation" unchecked, it needs no timeline UI, and it makes the common real task — *"grab frame 7 of this GIF and edit it"* — work on day one. GIF's frame-disposal semantics (`unspecified` / `do not dispose` / `restore to background` / `restore to previous`) must be *applied* during import so each layer holds the fully-composed frame, not the delta; importing raw deltas produces a stack of visually broken partial frames and is the classic bug here.

**Write (Phase 3, GIF; Phase 4, WebP).** Export of an animation requires a frame sequence, which requires a timeline, which is the non-goal. So v1 exports **a single frame only** — the current composite — and the export dialog states that plainly when the source was animated. The frames-as-layers representation means the data is not lost; it is simply not re-assemblable by us yet.

**APNG** is treated identically to animated GIF on read **[INFERRED]** and is not written in v1.

The one thing we must not do is silently export frame 1 of a 40-frame GIF and call it a GIF export. Recorded as **OQ-07-10**: whether "export all layers as frames" is a cheap enough special case to ship in v1 without a timeline.

---

## 9. The native `.psy` format

> **Ownership note.** `04-Document-Model.md` §9 is the normative definition of the `.psy` container, its manifest schema, its content-addressed tiles and its versioning rules. **This section does not redefine any of that.** It restates the decisions compactly for a file-format reader, and adds the three things `04` §9 leaves to this document: the **I/O-side crash-safety protocol**, the **auto-recovery journal**, and the **PSD-provenance attachment rules** that make `.psy` a lossless intermediate for imported PSDs.
>
> **Note on `tileSize`.** `04` §5.1 and its §9.3 manifest example carry `tileSize` as a **per-`TileStore` field persisted in the manifest**, defaulting to **128** (Spine **§2a A1 / ADR-013**; permitted values 64/128/256/512). A reader must take the value from the manifest and never assume the default — a `.psy` written by a future build, or by a user who tuned it, is a conforming file at any of the four sizes.

### 9.1 Container and layout (per `04` §9.1–§9.2)

**ZIP64, not a custom chunked binary.** `04` §9.1's reasoning, in one line: a custom format's only real advantage is guaranteed mmap alignment, and we do not mmap `.psy` — but ZIP gives us universal tooling, an O(1) central directory, per-entry compression control, and *a format a user can open with `unzip` when something has gone wrong*, which is worth a great deal in the years before the format is trustworthy.

```
document.psy                       ZIP64 archive
├── mimetype                       STORE, first entry, no extra field
│                                  "application/vnd.psyclone.document"
├── manifest.json                  DEFLATE  — the whole tree
├── history.json                   DEFLATE  — optional command log (ADR-007)
├── thumbnail.png                  STORE    — 512×512 max, for OS previews
├── tiles/
│   └── 3f/3f9c1a…e2.tile          STORE    — content-addressed, two-hex sharding
├── blobs/
│   └── 7c/7c22ef…40.bin           STORE    — ICC, EXIF, XMP, Engine Data, LUTs,
│                                              preserved PSD blocks, pattern bitmaps
├── linked/
│   └── <identifier>/<fileName>    STORE    — embedded smart-object payloads
└── profiles/
    └── <colorSpaceId>.icc         STORE
```

**Compression.** Tile payloads are already zstd-compressed at the record level, so they are stored **STORE** — double-compressing costs CPU and gains nothing. `manifest.json` and `history.json` are DEFLATE (they are JSON and compress well). `mimetype` is first and STORE so the file is identifiable by magic bytes without parsing the central directory.

### 9.2 Manifest (per `04` §9.3)

The manifest is the whole document tree: `format`, `formatVersion {major, minor}`, `generator`, `requiredCapabilities`, then `document` (canvas, colour mode, bit depth, colour space, meta including `iccProfile` as a blob reference), `layers` (keyed by ULID, each with **`position` = `{parent, frac}`**, kind, name, bounds, tight bounds, the full `blend` block including `blendIf` and `locks`, `colorLabel`, `psdLayerId`, and a `tiles` store reference), `tileStores`, and the flat collections — `channels`, `guides`, `grid`, `artboards`, `layerComps`, `paths`, `selection`.

**There is no `tree` key** (ADR-030): structure and sibling order live on each layer's `position`, and `04` §3.1's `LayerTree` is derived on load by grouping on `position.parent` and sorting on `position.frac`. Two representations of one fact can diverge; one cannot.

Five properties from `04` §9.3 that matter for I/O correctness:

- **Absent tiles are simply not listed**; solid tiles carry `solid` (base64 of the 16-byte `SolidPixel`) and no blob. Sparsity is free.
- **Mip levels are written only if resident at save time**, otherwise regenerated on load.
- **`manifest.json` is UTF-8, LF-terminated, written with sorted keys**, so two saves of an unchanged document produce byte-identical manifests. This makes `.psy` diffable and makes the round-trip test in §13.4 a byte comparison rather than a semantic one.
- **The manifest holds no pixel bytes and no arena handles** (ADR-031, ADR-029, `04` INV-41). `layers` is the `DocTree`; `tiles/`, `blobs/` and `linked/` are the `PixelStore`; the only path between them is `TileStoreId → tileStores[id].levels[].tiles[].blob`, and `blob` is a content hash. A metadata-only edit therefore rewrites `manifest.json` and not one tile.
- **Unknown keys round-trip.** Any JSON member the reader does not recognise, at any node and in any section, is captured into that node's `unknownData.psyForward` and re-emitted verbatim in its original relative order (`04` §9.3, §9.5). This is the same default-preserve discipline §9.3 below applies to PSD, applied to our own format.

### 9.3 PSD provenance — the `unknownData` contract

`04` §9.3's manifest carries an `unknownData` object. This is where rule P1 (§1.4) lands on disk, and the rules are:

```jsonc
"unknownData": {
  "psdImageResources": [ { "id": 1058, "name": "", "data": "blob:9a11…" } ],
  "psdColorModeData": "blob:c401…",              // Duotone / 32-bit undocumented data (§2.3)
  "psdDocumentBlocks": [
    { "key": "Txt2", "signature": "8BIM", "large": false, "ordinal": 3, "data": "blob:5e77…" }
  ]
}
```

and per layer, inside its manifest entry:

```jsonc
"unknownData": {
  "psdBlocks": [
    { "key": "vogk", "signature": "8BIM", "large": false, "ordinal": 7, "data": "blob:8b13…" }
  ],
  "engineData": "blob:aa02…",      // verbatim; see §5
  "engineDataDirty": false
}
```

**The obligation this creates:** *open PSD → save `.psy` → reopen → export PSD* must be exactly as lossless as *open PSD → export PSD*. A native format that quietly discards preservation data is worse than no native format, because it converts a reversible import into an irreversible one at the moment the user thinks they are being careful. `04` §9.5 states this as a testable property covering `.psy` and `.psd` alike; §13.4 is where it is enforced.

Because blobs are content-addressed, preservation is also **cheap**: a 40 MB `Patt` block shared between five documents saved from the same template is stored once per document and never re-serialised on incremental save.

### 9.4 Content-addressed tiles and dedupe (per `04` §9.4)

```
blobName = hex(BLAKE3-256(recordBytes))[0..32]      // 128 bits, truncated
path     = "tiles/" + blobName[0..2] + "/" + blobName + ".tile"
```

Hashed over the **compressed record bytes**, so hashing and dedupe both happen after compression and neither needs the decompressed tile. `04` §9.4 marks the hash choice **[INFERRED]** — no research source dictates one — and records it as OQ-04-10.

Dedupe pays three ways, per `04` §9.4: across layers (a duplicated layer's tiles hash identically), across history (an undo snapshot sharing 99% of a layer's tiles writes 1% of the bytes), and within a layer (repeated flat regions that did not compact to `Solid`). The writer keeps a `HashSet<BlobName>` during save and skips anything already written.

**I/O-side consequence: incremental save is nearly free.** Because every tile's name is a pure function of its content, saving over an existing `.psy` needs only to (a) write tile blobs whose names are not already in the archive's central directory, (b) rewrite `manifest.json`, and (c) rewrite the central directory. A one-brush-stroke edit to a 2 GB document writes a handful of 64 KB tiles plus a manifest. A **compaction** pass — invoked explicitly, or automatically when unreferenced bytes exceed 30% of the archive **[INFERRED]** — rewrites the archive dropping unreferenced blobs.

### 9.5 Versioning and forward compatibility (per `04` §9.5)

| Situation | Reader behaviour |
|---|---|
| `major` > ours | **Refuse to open.** Offer read-only-copy only if `requiredCapabilities` is fully satisfied, which it will not be |
| `major` == ours, `minor` > ours | **Open normally.** Every unrecognised JSON object is captured into that node's `unknownData.psyForward` and **re-emitted verbatim on save**. Save-in-place allowed; the writer emits the *higher* `minor` back so the newer build still recognises its own data |
| `major` == ours, `minor` <= ours | Open normally; emit our `minor` on save |
| Unknown token in `requiredCapabilities` | Open **read-only**. Save-As allowed with a warning; save-in-place blocked |

`major` bumps only for a change that makes old readers produce *wrong* results — a tile record layout change, or a change in the meaning of an existing field. Adding a field, a layer kind, an adjustment type, or a new capability token bumps `minor`.

Note that the `psyForward` rule is **rule P1 applied to our own format**. The same discipline that keeps us honest about Photoshop's undocumented blocks keeps a Psyclone 1.2 document openable in Psyclone 1.0 without data loss. R2's observation that *"a parse-only design degrades over time by construction"* applies to our own format too, and we would rather learn that lesson from Adobe than from ourselves.

### 9.6 Crash safety and atomic write

**No save ever modifies the user's existing file in place.** The protocol, in order, and every step is load-bearing:

1. Create `<name>.psy.tmp-<pid>-<counter>` **in the same directory** as the target — same directory so the final rename is same-filesystem and therefore atomic; a rename across filesystems is a copy and is not.
2. Stream the full ZIP64 archive into it.
3. **`fsync` the temp file.** Without this, the rename can be durable while the contents are not, which is the failure mode that produces a zero-byte or truncated document after a power loss.
4. **`rename()` over the target.** POSIX guarantees atomicity; on Windows use `ReplaceFileW`/`MoveFileExW` with `MOVEFILE_REPLACE_EXISTING` **[INFERRED]** — a plain `MoveFile` over an existing file fails.
5. **`fsync` the containing directory**, so the rename itself is durable.
6. Only now, delete any previous backup and update the recovery journal's checkpoint (§9.7).

**On OPFS (iPad, web).** `createSyncAccessHandle` + `flush()` provides the durability primitive; OPFS `move()` provides the rename. Whether OPFS's `move()` carries the same atomicity guarantee as POSIX `rename()` is **[UNVERIFIED]** — no research source in this repository establishes it — and it must be tested on WKWebView before Phase 2. Recorded as **OQ-07-07**.

**Save-in-place versus save-as.** Both use the identical protocol; save-as differs only in the target path. There is no "faster" in-place path, because there is no acceptable in-place path.

**Interrupted saves leave the original intact by construction.** A crash before step 4 leaves a stray `.tmp-*` file, which is garbage-collected on next open of that directory; a crash during step 4 is impossible to observe partially; a crash after step 4 has already succeeded.

### 9.7 Auto-recovery journal

Atomic save protects the *saved* file. The journal protects the **unsaved work** — which, per Photopea's author's own experience of Chrome's 4 GB crash killing users' work ([R1 §1.6](../research/R1-photopea-gimp-krita.md)), is the loss users actually suffer.

**Design: a sidecar, never inside the `.psy`.**

```
<userData>/recovery/<documentId>/
├── session.json          document id, source path, format version, PID, heartbeat timestamp
├── journal.ndjson        append-only: one serialized Command per line (ADR-007)
└── tiles/                content-addressed tile blobs, same naming as §9.4
```

**How it works.**

1. **On document open or create**, write `session.json` and begin a heartbeat (updated every 5 s **[INFERRED]**).
2. **On every committed command**, append its serialized form to `journal.ndjson` and `fdatasync` on a debounce (250 ms **[INFERRED]**). Because history is a **command log, not snapshots** (**ADR-007**), a journal entry is typically tens of bytes.
3. **Tiles a command dirtied** are written into `recovery/tiles/` on the same debounce, deduped by content hash. This is what makes replay possible for commands whose effect is not deterministic from parameters alone (brush strokes with pressure, filters with random seeds, anything reading the clipboard).
4. **On clean save**, checkpoint: truncate the journal and delete recovery tiles no longer reachable. On clean close, delete the whole directory.
5. **On next launch**, any `recovery/<id>/` whose heartbeat is stale and whose PID is not alive is an unclean exit. Offer recovery, per document, showing the source filename and the timestamp of the last journalled command.
6. **Recovery** = open the last saved `.psy` (or re-import the source PSD, whose provenance is recorded in `session.json`), then replay the journal. Replay is the *same* command-application path as normal editing — no separate code path, therefore no separate bug surface.

**The rule that keeps this honest:** recovery must never produce a document that normal editing could not have produced. If a journal entry fails to replay, recovery stops at the last good entry and tells the user exactly how many commands were recovered and how many were not. Silently skipping a failed command yields a document that looks plausible and is wrong.

**Interaction with the LRU cache.** Recovery-tile writes are I/O, so they are queued on the I/O worker at low priority and must never block the canvas (Spine C3's budget and `03` §10.4's backpressure rule both apply). If the journal falls behind under a fast brush, entries coalesce exactly as history does (`03` §9.3) — we journal the coalesced command, not every intermediate.

---

## 10. Colour management in file I/O

`05-Compositing-and-Rendering.md` owns the display transform and the working-space maths. This section owns only what happens **at the file boundary**: what we read, what we embed, and what we ask the user.

### 10.1 The library, and the risk that must be verified early

**ADR-020 decides this: Little CMS (2.19+) via the Rust `lcms2` bindings, compiled into `psyclone-core` for both wasm32 and native targets.** `qcms` was considered and rejected — pure Rust and trivially buildable, but "deliberately minimal (v2/v4 matrix-shaper + limited LUT)" ([R6 §4.3](../research/R6-cross-platform-strategy.md)), which cannot handle the LUT-based profiles that are the entire reason we are doing our own colour management, and cannot do CMYK.

> **⚠ Named integration risk, flagged for early verification.**
> [R6 §4.3](../research/R6-cross-platform-strategy.md): **`lcms2` is a C binding**, not pure Rust — *"fine natively, needs care for wasm32 (buildable, but verify)."* R6's recommendation 6 is explicit: *"`lcms2` bindings natively; **verify your wasm32 build early — this is a known integration risk, not a solved problem.**"*
> [R4 §6](../research/R4-electron-gpu-constraints.md) independently places LittleCMS on the *"not worth going native — use WASM"* side, noting good WASM builds already exist ([`lcms-wasm`](https://github.com/mattdesl/lcms-wasm), [Kittl's Little-CMS fork](https://github.com/Kittl/Little-CMS)) and that upstream is alive — **Little CMS 2.19, released 2026-04-17**.
> **ADR-020 is therefore marked provisional on a Phase 1 spike**: build `lcms2` for `wasm32-unknown-unknown`, run ICC v4 conformance transforms, measure artefact size and throughput. Fallback order if it fails: (1) Kittl's WASM fork behind the same Rust-side trait, (2) `lcms-wasm` from TypeScript with the trait implemented across the boundary. **The trait boundary exists specifically so this substitution does not touch calling code.**

Two facts from R4 §5 that constrain everything here, and that no amount of correct file-side handling can fix:

1. **Chromium lossily approximates display ICC profiles.** `ui/gfx/icc_profile.h` compresses a full profile into a parametric `gfx::ColorSpace`; `IsColorSpaceAccurate()` returns false when transfer functions had to be approximated, and **it is not exposed to JS**. LUT-based profiles from hardware calibrators are not applied faithfully.
2. **There is no Electron API for raw display ICC bytes.** `Display.colorSpace` is already a lossy `ToString()` of the parametric space. Getting real ICC data requires the native addon (ColorSync / `GetICMProfile` / colord) — R4: *"There is no way around this."*

### 10.2 Per-format ICC behaviour

| Format | Read | Embed on write | Notes |
|---|---|---|---|
| **PSD/PSB** | Image resource **1039** (raw ICC bytes); **1041** = intentionally untagged | 1039 always, 1041 when the document is deliberately untagged | R2 §7.2: `ag-psd` stores 1039 as an opaque `Uint8Array` and re-emits it unchanged — correct, and the minimum bar. **It does not colour-manage**: pixels come back in whatever space the file used, with no transform applied. There is no per-layer profile in PSD |
| **PNG** | `iCCP`; else `sRGB` chunk; else `gAMA`+`cHRM` | `iCCP`, or the `sRGB` chunk when the profile *is* sRGB (smaller) | Never write both `iCCP` and a conflicting `gAMA` |
| **JPEG** | APP2 `ICC_PROFILE` — **reassemble across segments**, each ≤64 KB, sequence-numbered | APP2, split across segments | The multi-segment reassembly is the classic bug; a profile >64 KB read from segment 1 only is garbage |
| **TIFF** | Tag 34675 | Tag 34675 | Also honour `PhotometricInterpretation` — an ICCLab TIFF is not RGB |
| **WebP** | `ICCP` chunk | `ICCP` chunk | |
| **AVIF/HEIC** | `colr` box: ICC (`prof`) or CICP (`nclx`) | ICC preferred; CICP when the space is a standard one | CICP is a 4-value tag, not a profile — map it to a named space, do not synthesise a profile |
| **GIF/BMP/TGA/ICO** | None | None | Assume sRGB, always, and say so if it matters |
| **EXR/HDR** | Chromaticities attribute; linear | Chromaticities | Linear by definition; per Spine A2 this is the natural 32-bit path |
| **RAW** | Camera profile from the decoder | n/a (read-only) | Camera space → working space is part of decode, not a post-step |
| **`.psy`** | `profiles/<id>.icc` + `document.meta.iccProfile` blob ref | Always | Never lossy; the exact bytes we read are the exact bytes we store |

### 10.3 Assign versus convert, and the mismatch dialog

The distinction users get wrong and applications must therefore make explicit:

- **Assign** — reinterpret the existing numbers under a different profile. **Pixel values do not change; appearance does.**
- **Convert** — transform the numbers so appearance is preserved under the new profile. **Pixel values change; appearance does not.**

**On open, four cases:**

| Case | Behaviour |
|---|---|
| Embedded profile == working space | Open silently. No dialog, ever |
| Embedded profile != working space | **Profile mismatch dialog** (below) |
| No embedded profile, and resource 1041 says *intentionally untagged* (PSD only) | Open silently, assign the working space, record it in provenance. The file told us it meant this |
| No embedded profile, no 1041 | Assign the default assumption (§10.4) silently, record it in provenance, and expose it in the title-bar colour indicator. **No dialog** |

**The profile mismatch dialog** appears only in case 2, offers exactly three actions, and remembers the choice per profile pair via a "don't ask again for this profile" checkbox:

1. **Use the embedded profile** (default, pre-selected) — the document's working space becomes the embedded profile. Nothing is transformed. This is right almost always, and making it the default is why the dialog is not annoying.
2. **Convert to working space** — transform pixels, preserving appearance. Offers rendering intent (perceptual / relative colorimetric / saturation / absolute) and a black-point-compensation checkbox, defaulting to relative colorimetric + BPC on.
3. **Discard the embedded profile** — assign the working space without converting. Destructive to appearance, and labelled as such.

Two rules on this dialog: it is **never** shown during a batch or scripted operation (the configured policy applies silently and is logged), and it is **never** shown more than once per open, even for a multi-page or multi-frame import.

### 10.4 Untagged-file assumptions

| Colour mode | Assumption | Rationale |
|---|---|---|
| RGB | **sRGB** | The web's default and the overwhelmingly likely truth for an untagged file |
| Grayscale | **Gray Gamma 2.2** | Matches sRGB's approximate transfer; configurable |
| CMYK | The configured working CMYK profile | There is no defensible universal default; we do not guess a specific press condition |
| Lab | D50 CIELab | The only sane interpretation |
| Indexed | sRGB palette | |
| 32-bit float | **Linear**, primaries of the working space | Per Spine A2, and per R2 §7.3's note that PSD 32-bit data is typically linear |

Every assumption is **recorded in document provenance** and surfaced — a document whose colour space was guessed must never be indistinguishable from one whose colour space was known.

### 10.5 Export-side colour

Export always converts to the chosen output profile (default: the document profile; common alternative: sRGB) using the transform chain, then embeds that profile unless the user unticks "Embed Color Profile." Two guards:

- **Untagged export is a deliberate act**, never a default. An untagged sRGB JPEG is usually fine; an untagged Adobe RGB JPEG is a wrong-colour bug reported as our fault.
- **Formats that cannot carry a profile** (GIF, BMP, TGA, ICO) always convert to sRGB on export, silently, and the dialog says so.

---

## 11. Metadata

### 11.1 The three standards, and how they reach us

| Standard | Carried as | We read | We preserve | We write |
|---|---|---|---|---|
| **EXIF** | PSD image resources **1058** / 1059; JPEG APP1; TIFF IFD; PNG `eXIf`; WebP/AVIF/HEIC boxes | ✅ P2 | ✅ **P1** | ✅ P3 |
| **XMP** | PSD image resource **1060** (XML); JPEG APP1 (`http://ns.adobe.com/xap/1.0/`, extensible across segments); TIFF tag 700; PNG `iTXt`; ISOBMFF `uuid` box | ✅ P2 | ✅ **P1** | ✅ P3 |
| **IPTC-IIM** | PSD image resource **1028**; JPEG APP13 Photoshop IRB; TIFF tag 33723 | ✅ P3 | ✅ **P1** | ✅ P3 |

Preservation precedes parsing by two phases on purpose. Rule P1 means an unparsed EXIF block still survives a round trip from day one, so we never have to choose between "ship" and "don't destroy the photographer's copyright."

**Libraries [INFERRED]:** `kamadak-exif` for EXIF read, `little_exif` for EXIF write, and either the Adobe XMP Toolkit via bindings or a targeted RDF/XML subset parser for XMP. XMP is XML and round-tripping arbitrary XML through a model is lossy, so **XMP is preserved as bytes and patched surgically** — we rewrite only the properties we own, leaving the rest of the packet untouched.

**The three-way conflict.** EXIF, IPTC and XMP can each carry a description, creator, copyright and date, and they can disagree. Resolution order, which follows Adobe's own convention **[INFERRED]**: **XMP wins**, IPTC next, EXIF last. When we write, we write all three in sync for the fields we own so downstream tools agree regardless of which they read.

### 11.2 Where metadata lives in our model

Metadata is document-level, held as (a) a parsed, typed view for the File Info panel and (b) the original byte packets, preserved. Edits patch the packets; they never regenerate them from the parsed view. In `.psy` the packets are content-addressed blobs (§9.3); on PSD export they go back into resources 1058/1060/1028.

### 11.3 Orientation on import — the classic bug

EXIF tag **0x0112 `Orientation`** takes values 1–8 encoding rotations and mirror flips. The bug, which ships in a remarkable number of applications: read the pixels, ignore the tag, display sideways — or, worse, *apply* the rotation to the pixels and *leave the tag set*, so the next application rotates it again.

**Our rule, stated as an invariant:**

> On import of any file carrying an orientation tag, the pixel data is physically transformed to orientation 1 (normal), and the tag is **set to 1** in the preserved metadata packet — not deleted, not left stale.

Details:

- The transform is applied at ingest, before tiling, so no downstream code ever sees an unrotated buffer. Layer bounds, masks and paths transform with it.
- Values 2, 4, 5, 7 are **mirrored**, not merely rotated. An implementation that handles only 3, 6 and 8 produces mirror-image results on a minority of files and is worse than one that handles none, because the failure is rare enough to escape testing.
- We record `sourceOrientation` in provenance, so "Revert to original orientation" is possible and so export can honestly say the file was normalised.
- **PSD has no orientation tag** — Photoshop normalises on import too. So a PSD we write is always orientation 1, which is one fewer thing to get wrong.
- The width/height in the *file header* of a JPEG with orientation 5–8 describe the **un**rotated image; the displayed dimensions are swapped. Any dimension check (including §7.6's hostile-input guards) must use the post-orientation dimensions.

### 11.4 Privacy: GPS and the default

EXIF GPS tags (`GPSLatitude`, `GPSLongitude`, `GPSAltitude`, `GPSDateStamp`, and the whole GPS IFD) identify where a photograph was taken to within metres. Publishing them by accident is a real-world harm, and the harm is asymmetric: leaking a location can be dangerous; stripping one is a minor inconvenience.

**Defaults, by operation:**

| Operation | Metadata default | Rationale |
|---|---|---|
| **Save / Save As** (`.psy`, `.psd`, `.tif`) | **Everything preserved**, including GPS | This is the user's working file, not a publication. Destroying metadata in the master is the wrong failure |
| **Export As** (PNG, JPEG, WebP, AVIF, GIF) | **Copyright & contact only.** GPS **stripped**. Camera/EXIF technical data stripped | The web-publication path. Photoshop's Export As behaves comparably |
| **Save a Copy** | Follows the target format's Export As default, but the dialog exposes the toggle prominently | It is an export wearing a save's clothing |
| **Batch export** | Inherits the Export As default; the preset can override, and the preset's metadata setting is shown in the batch confirmation | Silent per-preset behaviour is how leaks happen |

The Export As metadata control offers four levels, in this order: **None** · **Copyright & Contact** (default) · **All except camera & location** · **All**. "All" re-includes GPS and the dialog states that in plain words next to the option — not in a tooltip.

**One more guard:** thumbnails embedded in EXIF are *separate images* and are not regenerated by most tools. A stale EXIF thumbnail can reveal the pre-edit image — a genuine, historically-exploited leak. **We always regenerate or strip the embedded EXIF thumbnail on export; we never copy the source's.**

### 11.5 Provenance

Distinct from metadata, and ours: a per-document record of every lossy thing that happened on the way in — CMYK→RGB conversion (§6.4.1), bit-depth reduction, assumed colour profile (§10.4), normalised orientation (§11.3), rasterised SVG (§8.5), flattened animation frames (§8.6), preserved-but-unparsed features (§1.5). It is stored in `.psy`, shown in a "Document Info" panel, and is the source of the export pre-flight panel's contents. A provenance note is never dismissable to the point of being forgotten — it is a property of the document, not a notification.

---

## 12. Import / export UX contracts

`02-UI-UX-Specification.md` owns the visual design of these dialogs. This section owns the **contract**: what each must offer, what each must default to, and what each must never do silently.

### 12.1 The three save-shaped commands, and why they are different

| Command | Target | Format | Marks document clean? | Becomes the document's path? | Metadata default |
|---|---|---|---|---|---|
| **Save** | The document's own path | `.psy`, or the format it was opened as if that format can hold the document losslessly | **Yes** | unchanged | Preserve all |
| **Save As** | New path | Any format we can *write as a document* — `.psy`, `.psd`, `.psb`, `.tif` | **Yes** | **Yes — the document follows** | Preserve all |
| **Save a Copy** | New path | Any writable format, including flattening ones | **No** | **No — the document stays where it was** | Export defaults |
| **Export As** | New path | Delivery formats — PNG, JPEG, WebP, AVIF, GIF, TIFF, SVG (shapes), ICO | **No** | No | Copyright & contact only |

**The distinction that matters, stated plainly:** *Save As* changes what the document **is**; *Save a Copy* and *Export As* emit an artefact and leave the document alone. Users lose work when an application blurs this — they "Export As PNG," keep working, hit ⌘S, and overwrite the PNG. Our Save always targets the document's own path, and the title bar always shows that path.

**Save on a document opened from PSD.** Save writes back to the `.psd`, running the full §1.5 pre-flight panel first. If the pre-flight reports anything destructive the panel offers *"Save as .psy instead"* as an equally-weighted button — not a footnote. A user who opened a client PSD to look at it must not lose the client's file to muscle memory.

### 12.2 What every export dialog must offer

Common to all, in this order:

1. **Format** — changing it re-renders the options below, and never resets a shared option (quality persists across format switches where meaningful).
2. **Live preview with an accurate file-size estimate**, computed by actually encoding a downsampled proxy, not by a heuristic. A wrong size estimate is worse than none.
3. **Resize** — width/height with a link toggle, percentage, "fit within", and a resampling method (bicubic sharper for reduction, bicubic smoother for enlargement, nearest for pixel art). Never upscales by default.
4. **Colour profile** — output profile selector (document / sRGB / Display P3 / custom), an **Embed Color Profile** checkbox (§10.5), and rendering intent behind a disclosure.
5. **Metadata** — the four-level control from §11.4, defaulting to *Copyright & Contact*.
6. **Scope** — whole canvas / current selection / current artboard / trim transparent edges.

Format-specific:

| Format | Must offer |
|---|---|
| **JPEG** | Quality 0–100 with the live preview; **chroma subsampling** (4:4:4 / 4:2:2 / 4:2:0) as an explicit control, not hidden behind quality — 4:4:4 is required for text and hard edges and its absence is a common complaint against other tools; **progressive** toggle; optimised Huffman tables; matte colour for the transparency that JPEG cannot store |
| **PNG** | Bit depth (8 / 16); colour type (RGBA / RGB / grayscale / **indexed** with a palette-size control and dithering); interlace toggle (off by default — it inflates size); compression effort; optional `oxipng` post-pass |
| **WebP** | Lossy/lossless toggle; quality; alpha quality; effort/method; **the 16,383 px dimension cap surfaced as a validation error, not a silent failure** |
| **AVIF** | Quality; bit depth (8/10/12); chroma subsampling; speed/effort with an **explicit warning that slow settings take seconds per megapixel**; encode runs off-thread with a cancellable progress bar |
| **GIF** | Palette size; dithering method and amount; transparency index; matte |
| **TIFF** | Compression (none / LZW / Deflate / PackBits); tiled vs stripped; bit depth; byte order; **flatten vs preserve layers** (§8.2) |
| **ICO** | The size set (16/32/48/64/128/256) with per-size preview |
| **SVG** | Shape layers only; a clear statement of what is being dropped |
| **PSD/PSB** | The §1.5 pre-flight panel; the text-layer degradation choice from §5.4.2; Maximize Compatibility (write the composite) on by default; PSD↔PSB with an automatic switch and explanation when dimensions exceed 30,000 px |

**Two prohibitions.** No export dialog may complete an operation that silently loses data without having said so — that is what the pre-flight and provenance machinery is for. And no export may run on the main thread; every encode is a cancellable worker job with progress (`03` §10).

### 12.3 Batch export

Batch is where silent behaviour becomes systematic damage, so it is specified conservatively.

- **Presets are the unit.** A preset is a named, saved export configuration — format plus every option above, plus a filename template (`{name}`, `{width}`, `{height}`, `{scale}`, `{layer}`, `{artboard}`, `{index}`, `{date}`).
- **Multiple presets per run**, so one pass emits `@1x` PNG, `@2x` PNG and a WebP.
- **Sources**: the document; each selected layer; each layer group; each artboard; each frame-layer from an imported animation (§8.6).
- **A dry-run manifest before anything is written**: the full list of output paths, sizes, and any collisions, with an explicit overwrite policy (skip / overwrite / rename with suffix). Nothing is written until this is confirmed.
- **The metadata and colour settings of every preset are shown in the confirmation**, because a batch that strips or leaks metadata across 400 files is not recoverable by hand.
- **Cancellable, resumable, and it reports failures per file** rather than aborting the run. A single corrupt layer must not lose 399 successful exports.

---

## 13. Test corpus and conformance

`10-Testing-Strategy.md` owns the test pyramid and the golden-image infrastructure. This section owns the **PSD corpus** and the **conformance harness**, because both are file-format artefacts.

### 13.1 Sourcing the corpus legally

This is a legal question before it is a technical one. **No file enters the corpus without a recorded provenance and licence.** `corpus/MANIFEST.toml` carries, per file: source, licence, who generated it, what it exercises, and whether it may be redistributed.

| Source | Licence position | Use |
|---|---|---|
| **Files we generate with a Photoshop trial/subscription licence** | We own the content we authored; Adobe's EULA governs the software, not our output. Every asset inside must be our own or public domain — **no stock photography, no licensed fonts embedded, no client work, ever** | **The backbone of the corpus.** Systematic, one feature per file |
| **GIMP / Krita PSD exports** | GPL tools, our content | Cross-implementation variance: the same document written by three writers |
| **`ag-psd`'s own test fixtures** | MIT, redistributable with attribution | Regression parity — if a fixture passes for them and fails for us, the bug is ours. Includes PSB round-trip fixtures (`test/read-write/psb2/`) |
| **`psd-tools` test files** | MIT | Same, plus colour modes `ag-psd` cannot read |
| **Public-domain / CC0 imagery** (Unsplash-CC0 era, Wikimedia PD, our own photography) | Redistributable | Pixel content for realistic files |
| **User-submitted files from bug reports** | **Never redistributed.** Held under a private, access-controlled path, used only to reproduce, with explicit written permission recorded | The long tail of reality, which is where the real bugs are |
| **Photoshop's own sample/template files** | **Excluded.** Adobe's assets, Adobe's licence | — |

Rule: the **public** corpus (in-repo, CI-visible) is redistributable-only. A **private** corpus, referenced by hash from `MANIFEST.toml`, holds everything else and runs in a separate CI job. A contributor without private access must still be able to run the public suite green.

### 13.2 Categories the corpus must cover

Each row is at least one file, and most are several — one per Photoshop version we can generate from, because the format changes (§2.5.2's 2026 long-form enums are exactly this).

| # | Category | What it must contain |
|---|---|---|
| 1 | **Every blend mode** | One layer per mode from §2.5.1's 28 keys, over a fixed gradient/photo backdrop, at 100% and at 50% opacity, and with fill opacity ≠ opacity (`iOpa`) |
| 2 | **Nested groups** | Flat; 2 deep; 6 deep; **>6 deep to force `lsdk`**; groups with non-`pass` blend modes; open and closed (`lsct` 1 vs 2); an empty group; a group whose sentinel ordering is the only thing distinguishing two readings |
| 3 | **Clipping** | Single clipped layer; a chain of three; clipping across a group boundary; clipping combined with `clbl` on and off, over `color burn` specifically |
| 4 | **All mask types** | Raster mask; vector mask; **both together (forcing channel `-3`, the "real" user mask)**; disabled mask; inverted; mask with density and feather (`flags` b4 + parameters); mask positioned outside layer bounds; mask on a group |
| 5 | **Each adjustment type** | One file per key from §3.6's 17, at default and at extreme settings, both as a full-canvas adjustment and as a clipped one |
| 6 | **Layer effects** | Each of the nine `ag-psd` supports; multi-instance stroke and shadow (forcing `lfxs`); legacy `lrFX`; effects depending on global angle/altitude (resources 1037/1049) |
| 7 | **Text** | Point text; paragraph text; multi-style runs; multi-paragraph; RTL; CJK with kinsoku; warped; vertical orientation (**read-only** — `ag-psd` warns its vertical-text *write* "may crash Photoshop on opening"); text on a path; text with `Txt2` present |
| 8 | **Smart objects** | Embedded raster; embedded vector; **linked** (`SoLE`); with a transform (`Trnf`); with warp/quiltWarp (forcing `ObAr`); with smart filters; nested smart objects |
| 9 | **Shape layers** | Rectangle, rounded rectangle, ellipse, polygon, custom path (all with `vogk` live-shape data); stroked (`vstk`+`vscg`); dashed; compound paths with each fill rule; a shape with a gradient fill (`GdFl`) |
| 10 | **Bit depths** | 8, 16 and 32-bit, each with layers — **forcing `Lr16`/`Lr32` and ZIP-with-prediction** |
| 11 | **Colour modes** | RGB, Grayscale, Indexed (768-byte palette), Bitmap; **CMYK** (inverted samples), **Lab**, Duotone, Multichannel — the last four as *refusal* tests through Phase 3 (§6.4.1) and as read tests in Phase 4 |
| 12 | **Large files** | A >30,000 px document forcing **PSB**; a 500 MB PSB; a file with 500+ layers; a document with layers whose bounds exceed the canvas and are negative |
| 13 | **Compression variants** | The same document saved raw, RLE, ZIP and ZIP-with-prediction where the writer allows |
| 14 | **Composite trust** | Maximize Compatibility **on** and **off** for the same document — the `hasRealMergedData` pair. Also a negative layer-count file (composite with real alpha, §2.5) |
| 15 | **Preservation bait** | Files containing `CAI `, `GenI`, `OCIO`, `frgb`, layer comps (1065 + `cmls`), slices (1050), paths (2000–2997), artboards, timeline data, ZIP-compressed patterns — features we deliberately do **not** parse. **These are the rule-P1 tests** |
| 16 | **Malformed and hostile** | Truncated at each section boundary; wrong signature; descriptor version ≠ 16; a layer declaring 200,000 × 200,000 bounds inside a 1000×1000 document (§7.6's attack); a 768-byte-violating indexed palette; layer name >255 chars (`ag-psd` v17.0.6's historical bug) |

### 13.3 The composite comparison — the best correctness test available, and nearly free

> **This is the single highest-value test in the entire project, and it costs almost nothing to build.**

Every PSD saved with Maximize Compatibility contains, in section 5, **Photoshop's own rendering of the document** — the exact output of Adobe's compositor, for that exact file, with every blend mode, mask, clipping relationship, adjustment layer, layer effect and opacity already applied. It is a free golden image, authored by the reference implementation, shipped inside every test file we will ever have.

The test is three lines of pseudocode:

```
doc       = open(file)                       // parse layers, ingest tiles
ours      = doc.renderComposite()            // our compositor, full document
theirs    = readSection5Composite(file)      // Photoshop's own answer
assert perceptualDiff(ours, theirs) < THRESHOLD
```

**Why this is so much better than hand-authored golden images:** it scales with the corpus for free (every new file is a new test), it tests the *whole* pipeline end-to-end (parse → ingest → tile → composite → colour) rather than a unit, it cannot drift from the reference because the reference is in the file, and it catches the entire class of bug that unit tests miss — the ones where every component is individually correct and the composition is wrong. Adding a file to the corpus adds a correctness test at zero marginal engineering cost.

**It also directly de-risks the product thesis.** "Our render matches Photoshop's" is the market wedge, expressed as an assertion, run on every commit.

#### 13.3.1 The gates that make it valid

The test is only meaningful under conditions, and pretending otherwise produces false confidence:

1. **`hasRealMergedData` must be true.** Image resource **1057**'s flag (§2.6) is checked first. If it is false or absent, the composite is not Photoshop's rendering and the file is **skipped with a recorded reason**, never silently passed. Corpus category 14 exists to prove the skip logic itself works.
2. **Dissolve is excluded.** R2 notes dissolve is **stochastic** and that `psd-tools` explicitly excludes it. Any layer using `diss` marks the file as dissolve-affected; those files run with a much looser threshold on a coverage-only basis, or are compared with the dissolve layer's opacity forced to 100% (where dissolve degenerates to normal).
3. **Text layers are compared structurally, not pixel-wise**, per §5.2 — no open-source implementation renders Engine Data faithfully, so a text file's composite test asserts on the *non-text* regions and on layout bounds, not on glyph pixels.
4. **Unsupported-feature files are excluded by declaration**, not by failure. A corpus file exercising ZIP patterns declares `expect = "skip:zip-patterns"` in `MANIFEST.toml`. **An unexpected skip fails the build**, so features cannot quietly fall out of coverage.
5. **Colour management must be identity for the comparison.** Both sides are compared in the document's own space with no display transform applied.

#### 13.3.2 The metric and the threshold

Pure RMS is the wrong metric — it is dominated by large flat areas and hides a badly wrong small region. We use, per file:

- **ΔE2000 in Lab** for colour difference (perceptually uniform, which max-channel-difference is not),
- reported as **mean ΔE**, **P99.9 ΔE**, and **max ΔE**, plus **the count and bounding box of pixels over threshold**,
- with alpha compared separately, because a composite that is right in RGB and wrong in alpha looks identical on white and is a real bug.

| Tier | Mean ΔE | P99.9 ΔE | Meaning |
|---|---|---|---|
| **Exact** | < 0.5 | < 1.0 | 8-bit rounding only. Required for: normal, multiply, screen, darken, lighten, difference, and all opacity/mask paths |
| **Close** | < 1.0 | < 2.5 | Acceptable for the non-separable modes (hue, saturation, colour, luminosity) and for adjustment layers with interpolated curves |
| **Coverage-only** | reported, not enforced | — | Dissolve, text, and declared-unsupported features |

Thresholds are **per file and recorded in `MANIFEST.toml`**, never global, and **a threshold may only ever be tightened** — loosening one requires an explicit commit with a reason, which makes fidelity regressions visible in review rather than absorbed silently.

Every failure emits a **triptych artefact** — ours, theirs, and an amplified difference map with the worst region boxed — attached to the CI run. Debugging a blend-mode bug from three images takes minutes; from a scalar it takes hours.

### 13.4 Round-trip and preservation gates

Distinct from the composite test, and equally non-negotiable. For every corpus file:

1. **read → write → read.** Assert generation-2 structure equals generation-1 structure: same layer tree, names, ids, blend params, masks, effect parameters.
2. **Preservation equality (rule P1.f).** Every `OpaqueBlock` in generation 2 is byte-identical to its generation-1 counterpart, with the same key, ordinal and `large_length`. Same for image resources and for the colour-mode-data blob.
3. **Composite stability.** Generation-2's composite test result is no worse than generation-1's.
4. **`.psy` transitivity** (the `04` §9.5 guarantee): `psd → psy → psd` preserves exactly what `psd → psd` preserves. This is the test that stops `.psy` from becoming a lossy intermediate.
5. **Photoshop-opens-it**, on the manual pre-release checklist — automatable only by having Photoshop, so it is a human gate before each release, run over a fixed 20-file subset.

R2 §5.7 records `ag-psd` issue **#250**: *a file the library wrote cannot be read back by the library.* Gate 1 running against **our own writer's output** on every PR is the direct defence, and it is why this gate exists rather than being assumed.

### 13.5 Descriptor table coverage

Per §4.6: the harvester runs over the corpus in CI and **fails the build** on an uncovered key, an unresolvable OSType conflict, or a table entry the corpus contradicts. Phase 3 does not ship below 100% coverage of corpus-observed keys.

### 13.6 Differential testing against other implementations

`psd-tools` is the best available second opinion — R2 rates it the best **compositor** and best colour-mode coverage of the open-source options. Its Python runtime makes it wrong for the product and right for the test rig. A nightly job renders every corpus file with `psd-tools` and compares all three renders (ours / Photoshop's stored composite / `psd-tools`). **A disagreement where `psd-tools` matches Photoshop and we do not is a high-priority bug**; a disagreement where we match Photoshop and `psd-tools` does not is a note, and occasionally a bug report upstream.

### 13.7 Performance and memory gates

The corpus is also the performance harness, because ADR-008's port triggers are defined against it (§6.9.1):

| Gate | Threshold | Feeds trigger |
|---|---|---|
| Open time | ADR-008's budget: **120 ms/MB + 40 ms/layer**, with the profile attributing time between `ag-psd` and tile ingestion | T1 |
| Peak memory, desktop | Within the Spine C3 budget (~1 GB) for every public-corpus file | T4 |
| Peak memory, iPad profile | Within ~400 MB, measured under a simulated WKWebView ceiling | T4 |
| Time to first paint | Composite-path first paint ≤ 900 ms on the reference 120 MB file (`03` §8.2) | — |

---

## 14. Open questions

Registered here, owned here, resolved by evidence. Questions owned elsewhere are cited, not duplicated.

| ID | Question | Why it is open | Resolve by | Blocking |
|---|---|---|---|---|
| **OQ-07-01** | Do we vendor `ag-psd` as a fork from day one, or consume it from npm and patch at build time? | Rule P1's second pass (§7.4) does not need a fork, but ADR-014's CMYK patch does, and maintaining a fork has a standing cost. ADR-014 defers the patch to Phase 4, so we may not need to choose yet | Phase 3 exit | Phase 4 CMYK work (OQ-01-10) |
| **OQ-07-02** | Should "maintenance stall" and "supply-chain compromise" be added to ADR-008's canonical port-trigger list? | §6.9.1 proposes them; ADR-008's five triggers are all measurable, and these two are judgement calls. ADR-008's "Revisit if" already half-covers the first | Next ADR review | No |
| **OQ-07-03** | On write, do we emit 4CC enum values or Photoshop 2026's long-form values? | §2.5.2. We decode all three forms. Which form *Photoshop 2026 and older versions both accept* on write is an empirical question the corpus can answer | Phase 3 | PSD write |
| **OQ-07-04** | Does PSD parsing run in a Worker or a `utilityProcess` on desktop? | A `utilityProcess` (R4 §1) isolates a parser crash from the renderer and can outlive it, at the cost of an extra IPC hop and a second serialisation. Worth it only if parser crashes prove real | Phase 2, on crash telemetry | No |
| **OQ-07-05** | Does 32-bit PSD ingest stay linear end-to-end? | §2.9 and Spine **A2** say yes — 32-bit documents blend linearly, so no gamma step at import. But `05-Compositing-and-Rendering.md` owns the working-space decision and must confirm the storage format matches | Before 32-bit support (Phase 4) | 32-bit read |
| **OQ-07-06** | What is the tag ID and framing of Photoshop's layer blob in a layered TIFF? | §8.2. R2 does not document it; **[UNVERIFIED]**. The *policy* (preserve verbatim) is settled; the mechanism is not | Phase 2, from corpus inspection | Layered TIFF |
| **OQ-07-07** | Is OPFS `move()` atomic in the sense POSIX `rename()` is, on WKWebView? | §9.6. Our whole crash-safety protocol rests on it. **[UNVERIFIED]** — no research source establishes it | **Phase 2, before the iPad shell** | iPad save safety |
| **OQ-07-08** | Does the `lcms2` wasm32 build work, at what size and throughput? | §10.1. R6 names it "a known integration risk, not a solved problem"; **ADR-020 is provisional on this spike** | **Phase 1 spike — earliest possible** | All colour management |
| **OQ-07-09** | Can we redistribute a HEIC decoder commercially? | §8.1. `libheif` is LGPL and the HEVC decoder carries patent licensing. Needs legal review, not engineering judgement | Before Phase 4 | HEIC support |
| **OQ-07-10** | Is "export all layers as animation frames" cheap enough to ship without a timeline? | §8.6. Animation is a Spine §0 non-goal, but frames-as-layers already gives us the data, and one-way export may be nearly free | Phase 3 | Animated GIF/WebP export |
| **OQ-07-11** | What is the automatic `.psy` compaction threshold? | §9.4 proposes 30% unreferenced **[INFERRED]**. Needs measurement against real editing sessions — too eager wastes I/O, too lazy grows files without bound | Phase 3 | No |
| **OQ-07-12** | Do we ship a PSD thumbnail shell extension / Quick Look plugin? | Reading image resource 1036 is trivial (§2.4) and the OS integration is not. It is also a strong "this app is real" signal on a user's first day | Post-v1 | No |
| **OQ-07-13** | How large may the public corpus grow before CI time forces tiering? | §13. Every file is a composite test, which is the point — but a 2,000-file corpus at 30 s each is not a per-PR job. Needs a fast tier (per PR) and a full tier (nightly) with an explicit selection rule | Phase 3 | No |
| **OQ-07-14** | Do we write ZIP channel compression for 16/32-bit PSDs, or RLE always? | §2.5.5. R2 notes ZIP is what Photoshop itself uses at high bit depths, but `ag-psd` warns its ZIP output "may be incompatible with some software." RLE at 32-bit is substantially larger | Phase 4 | High-bit-depth write |
| **OQ-07-15** | Is `cinf` genuinely a large-length key in PSB? | §2.7. `ag-psd` includes it in `largeAdditionalInfoKeys` as a **guess**; R2 flags it as reverse-engineered, not spec'd. A corpus PSB containing `cinf` settles it | Phase 3, from corpus | PSB write correctness |

**Owned elsewhere, referenced here:** ADR-008's port triggers and ADR-014's CMYK sequencing (`08`); OQ-01-09 (PSD composite writing) and OQ-01-10 (patch vs fork) (`01`/`08`); OQ-04-10 (`.psy` hash choice) (`04`).

---

## Conformance checklist for this document

- [ ] Every PSD read path preserves unknown blocks per rule P1 (§1.4) — verified by §13.4 gate 2.
- [ ] No PSD parse runs on a main thread (§7.2).
- [ ] `useRawData: true` and an explicit `totalMemoryLimit` on every `readPsd` call (§7.6).
- [ ] Hostile-input validation runs before any allocation, and validates layer bounds independently of document bounds (§7.6).
- [ ] The canvas mode of `ag-psd` is never used (§6.6, ADR-010).
- [ ] Storage tiles are 128×128 per ADR-013 (§7.5).
- [ ] Every save is atomic: temp → fsync → rename → fsync dir (§9.6).
- [ ] Export As strips GPS by default; Save preserves everything (§11.4).
- [ ] Embedded EXIF thumbnails are regenerated or stripped on export, never copied (§11.4).
- [ ] Orientation is normalised to 1 on import and the tag is rewritten, not deleted (§11.3).
- [ ] The composite conformance test runs on every corpus file with `hasRealMergedData == true` (§13.3).
- [ ] The descriptor type table reports 100% corpus coverage before Phase 3 ships (§4.6, §13.5).
