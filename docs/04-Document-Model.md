# 04 — Document Model

> **Status:** Normative for data structures. Subordinate to `_SPINE.md`.
> **Owns:** the TypeScript and Rust data structures for documents, layers, masks, tiles, and the native `.psy` format.
> **Does not own:** blend math (`05-Compositing-and-Rendering.md`), tool behaviour (`06`), PSD wire parsing (`07`).
> **Last updated:** 2026-08-05

This document is the contract every other subsystem codes against. Where it gives a type, that type is the type. Where it gives a range, values outside that range are a bug, not a variation.

---

## 1. Overview & principles

### 1.1 The five principles

**P1 — Immutable-ish with structural sharing.** The document tree is treated as a persistent data structure. A mutation produces a new `Document` value whose unchanged subtrees are shared by reference with the old one. "Immutable-ish" rather than immutable because the *pixel* layer beneath the tree is refcounted copy-on-write (§5.3), not literally immutable: a tile that has exactly one owner is written in place, and only a tile with more than one owner is cloned. This is exactly Krita's `KisTileData` model, where undo and COW are the same mechanism ([R1 §3.3](../research/R1-photopea-gimp-krita.md)). The consequence we want: **an undo step costs the tiles you touched, not the image.**

**P2 — Serializable.** Every field in `Document` is JSON-representable or is an explicit handle into the tile store / blob store. There are no closures, no `Map` of live objects with identity semantics that matter, no back-pointers. A document can be structurally cloned across a `postMessage` boundary or written to `.psy` without a custom walker per node type. This is forced by Spine Rule 3 — the UI/core boundary must be serializable — and by C6, which says we cannot assume `SharedArrayBuffer`.

**P3 — Resolution-independent tree, tiled pixels.** The tree carries geometry in document coordinates as integers and floats; it never carries a resolution or a zoom. Pixels live exclusively in `TileStore` handles hung off leaf nodes. Rescaling a document rewrites tile stores and rect fields; it does not restructure the tree. This is what makes the mipmap pyramid (C2) a pure storage concern instead of a model concern.

**P4 — A superset of what PSD can carry, with an escape hatch on every node.** We must be able to *represent* anything PSD carries even when we cannot yet *render* it. Photoshop adds tagged-block keys every release — `CAI `, `GenI`, `OCIO`, `frgb` are all recent — so **a parse-only design degrades over time by construction** ([R2 §6.1](../research/R2-psd-format-agpsd.md)). `ag-psd`'s biggest round-trip weakness is exactly that it drops unrecognised keys ([R2 §2.2](../research/R2-psd-format-agpsd.md)). Therefore every node in our model carries `unknownData`, and the PSD importer's default handler stashes anything it does not model there, in original order, for byte-exact re-emission.

**P5 — Ids, not pointers.** Nodes reference each other by id. The tree of ids is separate from the map of nodes (§3.1). No node holds a reference to another node.

### 1.2 The unknown-data escape hatch

```ts
/** Attached to Document, every Layer, every LayerMask, every VectorMask, every effect. */
export interface UnknownData {
  /** PSD tagged blocks we did not model, in the order they appeared in the source file. */
  readonly psdTaggedBlocks?: readonly PreservedBlock[];
  /** PSD image resources we did not model (document node only). */
  readonly psdImageResources?: readonly PreservedResource[];
  /** `_classID` / `_name` recovered from descriptors, keyed by our field path. */
  readonly psdDescriptorClasses?: Readonly<Record<string, DescriptorClassInfo>>;
  /** Fields from a NEWER `.psy` formatVersion that this build does not understand. */
  readonly psyForward?: Readonly<Record<string, unknown>>;
}

export interface PreservedBlock {
  /** 4-char code, space-padded, exactly as in the file. e.g. 'shmd', 'CAI '. */
  readonly key: string;
  /** '8BIM' or '8B64'. '8B64' always implies a 64-bit length field. */
  readonly signature: '8BIM' | '8B64';
  /** Opaque payload. Re-emitted byte-for-byte. */
  readonly data: BlobRef;
}

export interface PreservedResource {
  readonly id: number;            // uint16, e.g. 1039 (ICC), 1058 (EXIF)
  readonly name: string;          // Pascal string name, usually ''
  readonly data: BlobRef;
}

export interface DescriptorClassInfo {
  readonly classID: string;
  readonly name: string;
}
```

Three rules make this work, all lifted from [R2 §2.2 and §3.5](../research/R2-psd-format-agpsd.md):

1. **Default-preserve, not default-drop.** The PSD reader is a registry of `{key → {read, write}}` with a fallback that produces a `PreservedBlock`. Unknown ≠ discarded.
2. **Preserve `_classID` and `_name` on every descriptor we read**, not selectively. Losing these means re-emitting a descriptor with the wrong class, which Photoshop mis-interprets.
3. **Preserve ordering.** Blocks are re-emitted in original relative order, with modelled blocks re-inserted at their original index where one existed.

`unknownData` is `undefined` on a natively-created document. It is never inspected by the compositor and never affects rendering. `validateDocument()` (§10) does not validate its contents.

### 1.3 What the model deliberately does *not* do

- It does not cache rendered output. Composited results live in the renderer's tile caches, keyed by a content hash of the subtree; they are not model state.
- It does not carry view state (zoom, pan, active tool, selection *handles*). **The selection splits, and the split is normative (ADR-034, `03` §7):** the **committed** pixel selection mask *is* model state — it is a mask, so it tiles — while the **in-progress** selection is not. The marquee being dragged, the lasso path mid-draw, the transient coverage before commit, the handles and the marching-ants geometry all live in session state and never enter the document or the undo log.
- It does not carry undo history. History is a command log (ADR-007) that references document versions and tile snapshots.

---

## 2. Coordinate systems & units

### 2.1 The four spaces

| Space | Type | Unit | Origin | Y | Fractional? |
|---|---|---|---|---|---|
| Document | `DocPoint`, `DocRect` | document pixels | canvas top-left `(0,0)` | down | `DocPoint` yes, `DocRect` no |
| View | `ViewPoint` | CSS px | viewport widget top-left | down | yes |
| Device | `DevicePoint` | physical device px | viewport widget top-left | down | yes (fractional DPR) |
| Tile | `TileCoord` | tiles | tile `(0,0)` covers doc px `(0,0)…(127,127)` at level 0, at the default `tileSize` | down | no |

Spine §6 fixes two of these by fiat: coordinates are always `DocPoint` / `ViewPoint` / `DevicePoint`, never a bare `{x,y}`; and **all rects are `{x, y, width, height}`, integer, document space, top-left origin.** We add `DocRectF` for the small number of places that genuinely need sub-pixel rectangles (path bounding boxes, text boxes, placed-transform source rects) and mark it non-canonical: it may never be used for a tile-store bound or a layer bound.

Conversions are one-way functions owned by the viewport host, not by the model:

```
view   = (doc - panDoc) * zoom
device = view * devicePixelRatio
doc    = view / zoom + panDoc
```

`zoom` is a positive f64; 1.0 = 100%. The model never sees it.

### 2.2 TypeScript definitions

```ts
declare const SPACE: unique symbol;
declare const BRAND: unique symbol;

export type Brand<T, B extends string> = T & { readonly [BRAND]: B };

/** Document space. Sub-pixel positions are legal (paths, transforms, feather radii). */
export type DocPoint = { readonly x: number; readonly y: number } & { readonly [SPACE]: 'doc' };
/** CSS pixels within the viewport widget. */
export type ViewPoint = { readonly x: number; readonly y: number } & { readonly [SPACE]: 'view' };
/** Physical device pixels. `ViewPoint * devicePixelRatio`. */
export type DevicePoint = { readonly x: number; readonly y: number } & { readonly [SPACE]: 'device' };

export const docPoint = (x: number, y: number): DocPoint => ({ x, y } as DocPoint);
export const viewPoint = (x: number, y: number): ViewPoint => ({ x, y } as ViewPoint);
export const devicePoint = (x: number, y: number): DevicePoint => ({ x, y } as DevicePoint);

/**
 * THE canonical rectangle. Integer, document space, top-left origin, y-down.
 * Half-open: covers x .. x+width-1 inclusive. width/height >= 0; 0 means empty.
 */
export interface DocRect {
  readonly x: number;       // i32, may be negative (layers may sit left of / above the canvas)
  readonly y: number;       // i32, may be negative
  readonly width: number;   // i32, >= 0
  readonly height: number;  // i32, >= 0
  readonly [SPACE]?: 'doc';
}

/** Non-canonical. Sub-pixel rect. Legal ONLY for path bounds, text boxes, source rects. */
export interface DocRectF {
  readonly x: number; readonly y: number;
  readonly width: number; readonly height: number;
  readonly [SPACE]?: 'docF';
}

/** Addresses one tile within one TileStore at one mip level. */
export interface TileCoord {
  readonly col: number;    // i32, may be negative
  readonly row: number;    // i32, may be negative
  readonly level: number;  // u8, 0 = full resolution
}

/** Globally unique tile address: which store, which tile. */
export type TileKey = Brand<string, 'TileKey'>;   // `${TileStoreId}:${level}:${col}:${row}`

/**
 * Node identity. A 26-character Crockford-base-32 ULID, generated without
 * coordination with any external authority, IMMUTABLE for the node's life, and
 * persisted verbatim. Never a counter, never an arena index, never positional.
 * Spine §6 / A7 item 1; ADR-029.
 */
export type DocumentId  = Brand<string, 'DocumentId'>;
export type LayerId     = Brand<string, 'LayerId'>;
export type TileStoreId = Brand<string, 'TileStoreId'>;
export type BlobRef     = Brand<string, 'BlobRef'>;   // content hash, see §9.4
export type ChannelId   = Brand<number, 'ChannelId'>;

/**
 * Sibling order. A string over the 95 printable ASCII code points 0x20..0x7E,
 * read as the fractional digits of a value in (0,1) with the leading "0."
 * omitted, at arbitrary precision. Ordering is byte-wise lexicographic
 * comparison; insert-between averages the neighbours. ADR-030.
 */
export type FracIndex = Brand<string, 'FracIndex'>;

/**
 * Where a layer sits. ONE atomic property — `parent` and `frac` are read and
 * written together and are never assigned independently, because a separate
 * write of either can produce a node claiming a parent it has no valid index
 * in ([R7 §2.6](../research/R7-collaborative-design-tools.md)). ADR-030.
 */
export interface LayerPosition {
  /** `null` for a root layer. */
  readonly parent: LayerId | null;
  readonly frac: FracIndex;
}
```

### 2.3 Rust definitions

```rust
use serde::{Serialize, Deserialize};

/// Document space, sub-pixel. f64 because path math and placed transforms need it.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub struct DocPoint { pub x: f64, pub y: f64 }

/// CSS pixels. Present in the core only so the core can answer hit-test queries.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub struct ViewPoint { pub x: f64, pub y: f64 }

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub struct DevicePoint { pub x: f64, pub y: f64 }

/// THE canonical rect. Integer, document space, top-left origin, y-down, half-open.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Default, Serialize, Deserialize)]
pub struct DocRect { pub x: i32, pub y: i32, pub width: i32, pub height: i32 }

impl DocRect {
    #[inline] pub fn right(&self)  -> i32 { self.x + self.width }
    #[inline] pub fn bottom(&self) -> i32 { self.y + self.height }
    #[inline] pub fn is_empty(&self) -> bool { self.width <= 0 || self.height <= 0 }
    pub fn intersect(&self, o: &DocRect) -> DocRect { /* ... */ }
    pub fn union(&self, o: &DocRect) -> DocRect { /* ... */ }
    /// Grow to tile-grid alignment at the given level. Never shrinks.
    pub fn align_to_tiles(&self, level: u8) -> DocRect { /* ... */ }
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub struct DocRectF { pub x: f64, pub y: f64, pub width: f64, pub height: f64 }

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct TileCoord { pub col: i32, pub row: i32, pub level: u8 }

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct TileKey { pub store: TileStoreId, pub coord: TileCoord }

/// THE identity of a layer, in both languages. A ULID: 128 bits, generated
/// without coordination with any external authority, immutable for the node's
/// life, persisted verbatim. Serialized as the 26-char Crockford-base-32 form,
/// which is what the TS `LayerId` brand holds. ADR-029.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
pub struct LayerId(pub Ulid);

/// Arena index + generation. **A runtime accelerator, not an identity.**
/// Valid only inside one process, for one load of one document. It must never
/// appear in `.psy`, the plugin API, the undo log, the change feed, or any
/// other reference that outlives the process — see §3.5 and ADR-029. The
/// generation counter exists so a stale handle is *detectable* within a
/// session, not so it can be stored.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub struct LayerHandle { pub index: u32, pub generation: u32 }

/// `(parent, frac)` as ONE value. Never two independently-written fields. ADR-030.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct LayerPosition { pub parent: Option<LayerId>, pub frac: FracIndex }

/// Base-95 printable-ASCII fractional index, arbitrary precision. `Ord` is
/// byte-wise lexicographic. ADR-030.
#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
pub struct FracIndex(pub Box<str>);

/// A `PixelStore` partition handle (§5.2), persisted verbatim in the manifest.
/// Not an arena index and not a position, so ADR-029 does not bind it.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct TileStoreId(pub u32);
```

### 2.4 Canvas bounds vs layer bounds vs tight bounds

Three different rectangles, routinely confused, and confusing them is a security bug as well as a correctness bug.

| Name | Field | Definition | Constraints |
|---|---|---|---|
| **Canvas** | `Document.canvas` | The document's own rectangle. Always `{x:0, y:0, width:W, height:H}`. What gets exported when you "Save As PNG". | `1 ≤ W,H ≤ 300_000`. PSD caps at 30 000; PSB at 300 000 ([R2 §7.6](../research/R2-psd-format-agpsd.md)). |
| **Layer bounds** | `LayerBase.bounds` | Tile-aligned bounding box of all *allocated* tiles in the layer's tile store, in document space. Cheap: derived from the tile index, no pixel scan. Krita calls this `extent()` ([R1 §3.4](../research/R1-photopea-gimp-krita.md)). | May be negative. **May extend arbitrarily far beyond the canvas.** |
| **Tight bounds** | `LayerBase.tightBounds` | Exact bounding box of pixels with `alpha > 0`. Requires a scan; cached and invalidated on write. Krita's `exactBounds()`. | Always ⊆ `bounds`. `null` when the layer is fully transparent. |

**Layers may extend beyond the canvas, and this is normal, not exceptional.** Move a layer half off-canvas and its pixels are retained, not clipped. PSD stores layer bounds independently of document bounds and they may exceed them and may be negative — **never size a buffer from the document dimensions when decoding a layer**; that is the exact DoS vector `ag-psd` hardened against with its 2 GB decode budget ([R2 §5.6, §7.6](../research/R2-psd-format-agpsd.md)). Our importer applies the equivalent guard (§10, INV-27).

Because storage is sparse and tiled (§5), an off-canvas layer costs only the tiles it actually occupies. There is no "canvas-sized buffer" anywhere in the model.

---

## 3. The document tree

### 3.1 Flat map + fractionally-ordered id tree — and why

**Decision: `Map<LayerId, Layer>` plus a separate tree of `LayerId`s. Not a nested object tree.**

**Ordering is a fractional index carried on the child, not a position in an array** (ADR-030). Each layer owns `position: LayerPosition` = `(parent, frac)` — one atomic property, §2.2 — and that is the *authoritative* statement of both where the layer sits and whose child it is. `LayerTree` below is a **derived runtime index**, rebuilt from the layers' positions and kept sorted by `frac`. It is not serialized (§9.3) and it is never the thing an edit writes.

```ts
/**
 * DERIVED. Rebuilt from `layers[*].position`; never authoritative, never
 * serialized. Exists because the Layers panel, hit-testing and the compositor
 * all want O(1) "children of g, in order" and O(1) "parent of c". ADR-030.
 */
export interface LayerTree {
  /** Top-level children, bottom-of-stack first (index 0 renders first), frac order. */
  readonly roots: readonly LayerId[];
  /** groupId → its children, bottom-first in frac order. Only groups appear as keys. */
  readonly children: ReadonlyMap<LayerId, readonly LayerId[]>;
  /** childId → parent groupId. Absent for roots. Mirrors `position.parent`. */
  readonly parent: ReadonlyMap<LayerId, LayerId>;
}
```

Reordering therefore writes **one property on one layer** — `SetPosition(id, (parent, frac))`, ADR-032 — and rebuilds one derived array. It does not rewrite a shared child array, which is what a positional `LayerId[]` would force, and which is why [R7 §4.2 item 3](../research/R7-collaborative-design-tools.md) rejects that shape outright. The raster payoff is immediate and has nothing to do with collaboration: *"reordering one layer among 5,000 becomes an O(1) single-property write instead of an O(n) array rewrite. Undo entries shrink. Autosave diffs shrink. Layer-panel virtual scrolling gets easier"* ([R7 §4.1 item 2](../research/R7-collaborative-design-tools.md)).

PSD interop is unaffected: PSD's flat ordered layer list maps to a monotonic sweep of generated `frac` keys on import, and to a sorted traversal on export — argument 4 below is unchanged by this.

Five arguments for the flat map, in descending order of weight:

1. **O(1) lookup.** Every panel, every command, every hit-test, and every history entry addresses layers by id. A nested tree makes `getLayer(id)` an O(n) walk, and the Layers panel does thousands of these per frame in a large document. A flat map makes it a hash lookup.

2. **Cheap structural sharing.** Changing one layer's opacity in a nested tree requires rebuilding every ancestor object to the root. With a flat map, it rebuilds one map entry; the tree of ids is untouched because the *structure* did not change. Conversely, reordering a layer writes that layer's own `position` and rebuilds one *derived* `children` array (ADR-030) — it touches no other layer object and no shared array in the file. The two kinds of edit — property edits and structural edits — become disjoint, and both are O(1) instead of O(depth) or O(n).

3. **Undo becomes a diff over two flat maps.** A command records `{ layerId, before, after }` per touched entry. There is no path-encoding, no "the third child of the second group" fragility under concurrent reordering, and no need to serialize a subtree to snapshot a property.

4. **It matches PSD's storage.** PSD stores layers **flat**, with groups expressed as a marker layer (`lsct` type 1 or 2) at the top and a hidden bounding-section-divider sentinel (`lsct` type 3) at the bottom, children between ([R2 §2.1](../research/R2-psd-format-agpsd.md)). "Getting the ordering right is the #1 structural bug in PSD writers." A flat map plus an explicit ordered id list is a near-isomorphic representation: import is a stack-machine over the flat list, export is a pre-order emission with sentinels. A nested-object model forces two lossy conversions per round trip, which is precisely the impedance mismatch [R2 §6.2](../research/R2-psd-format-agpsd.md) identifies as why Krita and GIMP round-trip worse than Photopea. **Model your in-memory document on PSD's actual structure, not on a "nice" abstraction.**

5. **Serialization is flat.** `manifest.json` writes `layers` as an object, each carrying its own `position`. No `tree` is written at all — it is rebuilt on load (§9.3). No recursion depth limit, no stack overflow on the pathological 200-deep group nesting that `lsdk` exists to encode.

The cost: the parent/child relation is *derived* and can desynchronise from `position`. We accept that cost and pay for it with INV-04..INV-08 and INV-39..INV-41 (§10), checked in debug builds and in every test.

### 3.2 `Document` and `DocumentMeta`

```ts
export interface Document {
  readonly id: DocumentId;
  /** Bumped on every mutation. Renderer caches key off this + subtree hashes. */
  readonly revision: number;                 // u64, monotonic

  readonly canvas: DocRect;                  // always {x:0, y:0, width:W, height:H}
  readonly colorMode: ColorMode;
  readonly bitDepth: BitDepth;
  readonly colorSpace: ColorSpace;

  readonly layers: ReadonlyMap<LayerId, Layer>;
  readonly tree: LayerTree;

  /** Extra document channels: alpha/spot/Duotone plates. NOT the layer's own alpha. */
  readonly channels: readonly Channel[];
  /** Indexed-mode palette. Exactly 256 entries when colorMode==='indexed'. */
  readonly palette?: readonly RgbTriple[];

  readonly guides: readonly Guide[];
  readonly grid: GridSettings;
  readonly artboards: readonly Artboard[];
  readonly layerComps: readonly LayerComp[];
  readonly paths: readonly NamedPath[];      // document-level saved paths
  /** The COMMITTED selection mask only. In-progress selection state is session
   *  state and never appears here — see below and ADR-034. */
  readonly selection: SelectionState;

  readonly meta: DocumentMeta;
  readonly unknownData?: UnknownData;
}

export interface DocumentMeta {
  readonly title: string;
  /** Physical resolution. PSD image resource 1005 ResolutionInfo. */
  readonly resolution: { readonly h: number; readonly v: number; readonly unit: 'ppi' | 'ppcm' };
  /** Global light angle for layer effects. PSD image resource 1037. Default 30. */
  readonly globalLightAngle: number;         // degrees, 0..359
  /** PSD image resource 1049. */
  readonly globalLightAltitude: number;      // degrees, 0..90
  readonly iccProfile?: BlobRef;             // raw ICC bytes. PSD image resource 1039.
  readonly iccUntagged?: boolean;            // PSD image resource 1041
  readonly xmp?: BlobRef;                    // PSD image resource 1060
  readonly exif?: BlobRef;                   // PSD image resource 1058
  readonly iptc?: BlobRef;                   // PSD image resource 1028
  /** Undocumented Duotone spec block. Preserve verbatim ([R2 §1.2]). */
  readonly duotoneSpec?: BlobRef;
  readonly createdAt: string;                // ISO 8601 UTC
  readonly modifiedAt: string;
  readonly createdBy: string;                // "Psyclone 1.2.0"
  /** True if the source PSD's composite was trustworthy (image resource 1057). */
  readonly sourceHadRealMergedData?: boolean;
}
```

**`selection` is the committed mask, and it is document data. Settled 2026-08-06 — ADR-034, resolving OQ-04-09 and `03` OQ-03-15.** [R7 §4.1 item 4](../research/R7-collaborative-design-tools.md) lists "selection" among the state that must never enter the document; the ruling splits the concept rather than choosing a side, because "selection" names two things. Four reasons put the committed mask here:

1. **PSD fidelity requires it.** Photoshop's *Save Selection* writes an alpha channel, and a saved selection is document data that persists across save and reload. A selection mask that could not live in the document could not round-trip a PSD, and PSD fidelity is the product's market wedge ([`00` §4](00-Vision-and-Scope.md)).
2. **It is a mask, and masks are tiles** ([R1 §5](../research/R1-photopea-gimp-krita.md) recommendation 5). In the document it inherits copy-on-write (§5.3), the LRU budget (§5.5), scratch paging (§5.6) and `.psy` serialization (§9) with no new machinery. Modelling it separately duplicates all of it.
3. **Users expect selection changes to be undoable.** *Deselect* is undoable in Photoshop, and an editor where `Ctrl/⌘+Z` cannot recover a lost selection is broken. That requires history participation (`03` §9.3).
4. **R7's rule is about a different product** — a multi-participant document where one user's selection must not appear as another's. That is a Phase 7 concern, and the Phase 7 change is *additive*: the mask becomes per-participant, keyed by author ([`14` §5.1](14-Collaborative-Design-Platform.md) item 4). Nothing here blocks it.

**What is explicitly out.** The **in-progress / live** selection — the marquee being dragged right now, the lasso path mid-draw, the transient coverage before commit, the handles and the marching-ants geometry — is ephemeral. It never appears in `Document.selection`, never enters the undo log, and lives in session state with viewport, active tool, hover and panel state (`03` §7). Only the committed mask crosses into the document; `06` §3.1 specifies where that commit happens. The tie was broken by the asymmetry: moving the mask *out* later is far cheaper than moving it *in*.

### 3.3 `LayerBase` and the layer union

```ts
export type Layer =
  | PixelLayer | GroupLayer | AdjustmentLayer
  | FillLayer  | ShapeLayer | TextLayer | SmartObjectLayer;

export interface LayerBase {
  /** ULID. Minted once, immutable for the node's life, persisted verbatim (ADR-029). */
  readonly id: LayerId;
  /**
   * Where this layer sits: `(parent, frac)` as ONE atomic property (ADR-030).
   * Authoritative. `LayerTree` (§3.1) is derived from this, not the reverse.
   * A reorder or a reparent replaces this whole value and touches nothing else.
   */
  readonly position: LayerPosition;
  readonly kind: Layer['kind'];
  readonly name: string;                      // authoritative; PSD `luni`, not the Pascal name
  readonly visible: boolean;                  // PSD flags bit 1 INVERTED ([R2 §1.4])
  readonly bounds: DocRect;                   // tile-aligned; see §2.4
  readonly tightBounds: DocRect | null;       // exact; null when fully transparent

  readonly blend: BlendParams;                // §4
  readonly mask?: LayerMask;                  // §7
  readonly vectorMask?: VectorMask;           // §7
  readonly effects?: LayerEffects;            // §3.8

  /** UI-only. PSD `lclr` sheet colour index. */
  readonly colorLabel: LayerColorLabel;
  /** PSD `lyid` uint32. Preserved for smart-object / comp / link references. */
  readonly psdLayerId?: number;
  /** Layer-linking group. PSD layer record `linkGroup`. */
  readonly linkGroup?: number;
  readonly linkGroupEnabled?: boolean;

  readonly unknownData?: UnknownData;
}

export type LayerColorLabel =
  'none' | 'red' | 'orange' | 'yellow' | 'green' | 'blue' | 'violet' | 'gray';
```

```ts
export interface PixelLayer extends LayerBase {
  readonly kind: 'pixel';
  readonly tiles: TileStoreId;
  /** Background layers are opaque, unmovable, always bottom. PSD has no flag; inferred. */
  readonly isBackground: boolean;
}

export interface GroupLayer extends LayerBase {
  readonly kind: 'group';
  /** PSD `lsct` 1 = open, 2 = closed. UI state only. */
  readonly open: boolean;
  /**
   * True when blend.blendMode !== 'pass'. Photoshop forces isolation on any
   * non-pass-through group ([R3 §4.5]). Derived, stored for clarity, validated.
   */
  readonly isolated: boolean;
  /** PSD `lsct` sub-type: 0 = normal, 1 = scene group. */
  readonly sectionSubType?: number;
}

export interface AdjustmentLayer extends LayerBase {
  readonly kind: 'adjustment';
  readonly adjustment: Adjustment;             // §8.1
}

export interface FillLayer extends LayerBase {
  readonly kind: 'fill';
  readonly fill: FillContent;                  // §8.2
}

export interface ShapeLayer extends LayerBase {
  readonly kind: 'shape';
  readonly path: PathData;                     // §3.7
  readonly fill: FillContent;                  // PSD `SoCo`/`GdFl`/`PtFl`
  readonly stroke?: ShapeStroke;               // PSD `vstk` + `vscg`
  readonly liveShape?: LiveShape;              // PSD `vogk`
  /** Shape layers rasterise through a vector mask; PSD stores it as `vmsk`/`vsms`. */
  readonly fillRule: 'nonZero' | 'evenOdd';
}

export interface TextLayer extends LayerBase {
  readonly kind: 'text';
  readonly text: TextData;                     // §8.4
}

export interface SmartObjectLayer extends LayerBase {
  readonly kind: 'smartObject';
  readonly smartObject: SmartObject;           // §8.5
}
```

### 3.4 Masks, channels, guides, artboards, comps

```ts
export interface LayerMask {
  readonly tiles: TileStoreId;                 // 1 channel, same bitDepth as document
  /** Mask bounds are independent of the layer's bounds and may differ in size. */
  readonly bounds: DocRect;
  /** Value outside `bounds`. PSD 1 byte, 0 or 255. */
  readonly defaultColor: 0 | 255;
  readonly disabled: boolean;                  // PSD mask flags bit 1
  /** PSD mask flags bit 0. When true, the mask moves with the layer. */
  readonly positionRelativeToLayer: boolean;
  /** Photoshop's chain icon. When false, moving the layer does NOT move the mask. */
  readonly linked: boolean;
  /** PSD Mask Parameters bit 0. 0..255; 255 = full effect, 0 = mask disabled. */
  readonly density: number;
  /** PSD Mask Parameters bit 1, IEEE double. Radius in document px, >= 0. */
  readonly feather: number;
  /** PSD `lmgm`. false = mask shapes the layer AND its effects; true = final crossfade. */
  readonly hidesEffects: boolean;
  /** PSD mask flags bit 3 — mask came from rendering other data. */
  readonly fromRenderingOtherData?: boolean;
  /** Set when the source file carried BOTH a user mask and a "real" (-3) mask. */
  readonly realMask?: { readonly tiles: TileStoreId; readonly bounds: DocRect;
                        readonly defaultColor: 0 | 255 };
  readonly unknownData?: UnknownData;
}

export interface VectorMask {
  readonly path: PathData;
  readonly invert: boolean;                    // PSD `vmsk` flags bit 0
  readonly notLink: boolean;                   // PSD `vmsk` flags bit 1
  readonly disabled: boolean;                  // PSD `vmsk` flags bit 2
  readonly density: number;                    // 0..255, Mask Parameters bit 2
  readonly feather: number;                    // >= 0 px, Mask Parameters bit 3
  readonly hidesEffects: boolean;              // PSD `vmgm`
  readonly fillRule: 'nonZero' | 'evenOdd';
  readonly unknownData?: UnknownData;
}

/** A document-level extra channel: named alpha, spot colour, or Duotone plate. */
export interface Channel {
  readonly id: ChannelId;                      // >= 0 for extra channels
  readonly name: string;                       // PSD image resources 1006 / 1045
  readonly kind: 'alpha' | 'spot' | 'plate';
  readonly tiles: TileStoreId;
  readonly bounds: DocRect;
  readonly color: Color;                       // overlay/spot colour
  readonly opacity: number;                    // 0..100, overlay opacity
  /** 0 = colour selected (inverted), 1 = colour protected, 128 = per-layer. */
  readonly maskKind: 0 | 1 | 128;
  readonly visible: boolean;
}

export interface Guide {
  readonly id: Brand<string, 'GuideId'>;
  readonly orientation: 'horizontal' | 'vertical';
  /** Document-space coordinate on the perpendicular axis. May be fractional. */
  readonly position: number;
  readonly locked: boolean;
  /** Guides owned by an artboard move with it. */
  readonly artboardId?: LayerId;
}

export interface GridSettings {
  readonly spacing: number;                    // document px, > 0
  readonly subdivisions: number;               // integer, >= 1
  readonly visible: boolean;
  readonly snap: boolean;
}

export interface Artboard {
  readonly id: LayerId;                        // an artboard IS a group layer
  readonly rect: DocRect;
  readonly backgroundType: 'transparent' | 'white' | 'black' | 'custom';
  readonly backgroundColor?: Color;
  /** Artboards never nest and are always top-level ([R5 §6]). */
  readonly presetName?: string;
  readonly unknownData?: UnknownData;
}

export interface LayerComp {
  readonly id: Brand<string, 'LayerCompId'>;
  readonly name: string;
  readonly comment: string;
  /** Which aspects the comp captures. PSD image resource 1065 `capturedInfo`. */
  readonly captures: { readonly visibility: boolean;
                       readonly position: boolean;
                       readonly appearance: boolean };
  /** Per-layer saved state. PSD stores this in `cmls` inside `shmd` ([R2 §7.5]). */
  readonly layerStates: readonly LayerCompState[];
}

export interface LayerCompState {
  readonly layerId: LayerId;
  readonly visible?: boolean;
  readonly offset?: { readonly dx: number; readonly dy: number };  // document px
  readonly effectsEnabled?: boolean;
  readonly effectsRefPoint?: DocPoint;
}
```

> **Layer comps need both halves.** Image resource 1065 holds the comp list; the per-layer `cmls` sub-block inside `shmd` holds the saved state. Write one without the other and Photoshop shows comps that do nothing ([R2 §7.5](../research/R2-psd-format-agpsd.md)).

### 3.5 Rust core structs

The Rust side is the authority for pixels and compositing; the TS side is the authority for the UI's view of the tree. They differ in exactly three ways, all deliberate.

| Aspect | TypeScript | Rust | Why |
|---|---|---|---|
| Ids | branded ULID strings | `LayerId(Ulid)` — **the same value**, 128-bit rather than 26 chars | One identity, one name, both sides. ULIDs sort by creation time, which the Layers panel wants and which gives a free deterministic tie-break. ADR-029. |
| Arena | — | `LayerHandle { index: u32, generation: u32 }`, resolved through `HashMap<LayerId, LayerHandle>` | Rust wants dense array indexing and no allocation; the generation counter makes a stale handle detectable instead of silently aliasing a recycled slot. **A runtime accelerator, never an identity** — see below. |
| Tree | derived `children`/`parent` maps | derived `Vec<LayerHandle>` per group | Same derived index, different container. Authoritative ordering is `Layer.position` on both sides (§3.1, ADR-030). |
| Colour | `Color` tagged union | `Color` enum + `[f32; 4]` scratch | Rust computes in f32; TS only displays and edits. |

**Arena handles are a runtime accelerator only (ADR-029).** `LayerArena` keeps a `HashMap<LayerId, LayerHandle>` and resolves `LayerId → LayerHandle` once at the command-batch boundary; the hot code inside a batch works in handles. A `LayerHandle` must **never** appear in `.psy`, the plugin API, the undo log, the change feed, a history entry, or any other reference that outlives the process — because the arena is rebuilt densely on load and generations reset, which is precisely the failure OQ-04-13 raised and which ADR-029 closes. `ExternalLayerId` is retired as a separate name: it *was* `LayerId`.

Ids are minted core-side today, because the core is the only writer. Nothing requires that: a ULID needs no coordination with any authority, and no id is ever assigned by a round trip — which is what makes the scheme safe for two participants that have never met ([R7 §2.6](../research/R7-collaborative-design-tools.md)).

```rust
use std::sync::Arc;
use serde::{Serialize, Deserialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Document {
    pub id: DocumentId,
    pub revision: u64,
    pub canvas: DocRect,
    pub color_mode: ColorMode,
    pub bit_depth: BitDepth,
    pub color_space: ColorSpace,

    pub layers: LayerArena,
    /// DERIVED index: roots in `frac` order. Rebuilt from `Layer.position` on
    /// load and after any structural edit. Never serialized (§9.3), ADR-030.
    #[serde(skip)]
    pub roots: Vec<LayerHandle>,

    pub channels: Vec<Channel>,
    pub palette: Option<Box<[RgbTriple; 256]>>,
    pub guides: Vec<Guide>,
    pub grid: GridSettings,
    pub artboards: Vec<Artboard>,
    pub layer_comps: Vec<LayerComp>,
    pub paths: Vec<NamedPath>,
    pub selection: SelectionState,
    pub meta: DocumentMeta,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub unknown: Option<Box<UnknownData>>,
}

/// Generational arena. Removal frees the slot and bumps its generation.
/// `slots` is the only serialized field: the arena's shape is a runtime detail
/// and is rebuilt densely on load (ADR-029).
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct LayerArena {
    slots: Vec<Option<Layer>>,
    #[serde(skip)] generations: Vec<u32>,
    #[serde(skip)] free: Vec<u32>,
    /// THE accelerator. Identity → handle. Never persisted, never handed out.
    #[serde(skip)] index: hashbrown::HashMap<LayerId, LayerHandle>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Layer {
    /// ULID. Immutable for the node's life; persisted verbatim (ADR-029).
    pub id: LayerId,
    /// `(parent, frac)` as one atomic property. Authoritative for both group
    /// membership and sibling order (ADR-030). Replaces the old `parent` field
    /// and the old positional child arrays.
    pub position: LayerPosition,
    pub name: String,
    pub visible: bool,
    pub bounds: DocRect,
    pub tight_bounds: Option<DocRect>,
    pub blend: BlendParams,
    pub mask: Option<Box<LayerMask>>,
    pub vector_mask: Option<Box<VectorMask>>,
    pub effects: Option<Box<LayerEffects>>,
    pub color_label: LayerColorLabel,
    pub psd_layer_id: Option<u32>,
    pub link_group: Option<u32>,
    pub body: LayerBody,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub unknown: Option<Box<UnknownData>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum LayerBody {
    Pixel { tiles: TileStoreId, is_background: bool },
    /// `children` is a DERIVED index in `frac` order, rebuilt from the children's
    /// own `position` values — never serialized, never written directly (ADR-030).
    Group { #[serde(skip)] children: Vec<LayerHandle>,
            open: bool, isolated: bool, section_sub_type: u32 },
    Adjustment { adjustment: Adjustment },
    Fill { fill: FillContent },
    Shape { path: Arc<PathData>, fill: FillContent,
            stroke: Option<Box<ShapeStroke>>, live: Option<Box<LiveShape>>,
            fill_rule: FillRule },
    Text { text: Box<TextData> },
    SmartObject { smart: Box<SmartObject> },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LayerMask {
    pub tiles: TileStoreId,
    pub bounds: DocRect,
    pub default_color: u8,               // 0 or 255
    pub disabled: bool,
    pub position_relative_to_layer: bool,
    pub linked: bool,
    pub density: u8,                     // 0..=255
    pub feather: f64,                    // px, >= 0
    pub hides_effects: bool,
    pub real_mask: Option<Box<RealMask>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub unknown: Option<Box<UnknownData>>,
}
```

`Arc<PathData>` and `Box<TextData>` are not incidental: paths and text blobs are the two largest non-pixel payloads and are shared, not copied, when a layer is duplicated.

### 3.6 Class diagram

```mermaid
classDiagram
    class Document {
        +DocumentId id
        +u64 revision
        +DocRect canvas
        +ColorMode colorMode
        +BitDepth bitDepth
        +ColorSpace colorSpace
        +Map~LayerId, Layer~ layers
        +LayerTree tree
        +Channel[] channels
        +Guide[] guides
        +Artboard[] artboards
        +LayerComp[] layerComps
        +DocumentMeta meta
        +UnknownData unknownData
    }
    class LayerTree {
        <<derived — never serialized>>
        +LayerId[] roots
        +Map~LayerId, LayerId[]~ children
        +Map~LayerId, LayerId~ parent
    }
    class LayerPosition {
        +LayerId parent
        +FracIndex frac
    }
    class LayerBase {
        +LayerId id
        +LayerPosition position
        +string kind
        +string name
        +bool visible
        +DocRect bounds
        +DocRect tightBounds
        +BlendParams blend
        +LayerColorLabel colorLabel
        +UnknownData unknownData
    }
    class BlendParams {
        +BlendMode blendMode
        +u8 opacity
        +u8 fillOpacity
        +bool clipping
        +Knockout knockout
        +BlendIf blendIf
        +LockFlags locks
        +ChannelBlendFlags channels
    }
    class PixelLayer { +TileStoreId tiles }
    class GroupLayer { +bool open +bool isolated }
    class AdjustmentLayer { +Adjustment adjustment }
    class FillLayer { +FillContent fill }
    class ShapeLayer { +PathData path +FillContent fill +ShapeStroke stroke }
    class TextLayer { +TextData text }
    class SmartObjectLayer { +SmartObject smartObject }
    class LayerMask {
        +TileStoreId tiles
        +DocRect bounds
        +u8 defaultColor
        +u8 density
        +f64 feather
        +bool disabled
    }
    class VectorMask { +PathData path +bool invert +u8 density +f64 feather }
    class LayerEffects { +bool enabled +DropShadow[] dropShadow +Stroke[] stroke }
    class TileStore {
        +TileStoreId id
        +u16 tileSize
        +BitDepth depth
        +u8 channelCount
        +Map~TileCoord, Tile~ tiles
        +MipPyramid mips
    }
    class Tile { +TileState state +Arc~TileData~ data +u32 refCount }
    class PathData { +Subpath[] subpaths }
    class Subpath { +PathPoint[] points +bool closed }

    Document *-- LayerTree
    Document *-- LayerBase
    Document *-- Channel
    Document *-- Guide
    Document *-- Artboard
    Document *-- LayerComp
    LayerBase <|-- PixelLayer
    LayerBase <|-- GroupLayer
    LayerBase <|-- AdjustmentLayer
    LayerBase <|-- FillLayer
    LayerBase <|-- ShapeLayer
    LayerBase <|-- TextLayer
    LayerBase <|-- SmartObjectLayer
    LayerBase *-- LayerPosition
    LayerBase *-- BlendParams
    LayerBase o-- LayerMask
    LayerBase o-- VectorMask
    LayerBase o-- LayerEffects
    PixelLayer ..> TileStore
    LayerMask ..> TileStore
    Channel ..> TileStore
    TileStore *-- Tile
    ShapeLayer *-- PathData
    VectorMask *-- PathData
    PathData *-- Subpath
```

### 3.7 Paths

```ts
export interface PathData {
  readonly subpaths: readonly Subpath[];
  /** PSD `pths` unicode path name, for document-level saved paths. */
  readonly name?: string;
  readonly unknownData?: UnknownData;
}

export interface Subpath {
  readonly points: readonly PathPoint[];
  readonly closed: boolean;
  /** PSD path record selector 0/3 distinguishes closed (0) from open (3) subpaths. */
  readonly initialFillRule?: 0 | 1;
}

/**
 * One bezier knot. PSD stores three points per record in (vertical, horizontal)
 * order as 8.24 fixed-point normalised to document size ([R2 §2.1 `vmsk`]).
 * We store absolute document coordinates in f64 and convert on I/O.
 */
export interface PathPoint {
  readonly anchor: DocPoint;
  /** Control point leading INTO the anchor (the "preceding" control point). */
  readonly inControl: DocPoint;
  /** Control point leading OUT of the anchor. */
  readonly outControl: DocPoint;
  /** PSD selector 1/4 = linked, 2/5 = unlinked. Affects handle dragging only. */
  readonly linked: boolean;
  /** True when in/out controls coincide with the anchor (a corner). Derived. */
  readonly corner: boolean;
}

export interface NamedPath {
  readonly id: Brand<string, 'PathId'>;
  readonly name: string;
  readonly data: PathData;
  /** True for the path named by PSD image resource 2999. */
  readonly isClippingPath: boolean;
  readonly flatness?: number;
}
```

Normalisation matters and is a classic bug source: PSD path coordinates are normalised to the document size, so **a path record cannot be interpreted without knowing the document dimensions**, and resizing a document silently changes what every path means unless you convert to absolute coordinates on import. We convert on import and convert back on export.

### 3.8 `LayerEffects` — all 10

Parameter lists confirmed against [R5 §7.4](../research/R5-photoshop-features-ui.md). Storage is PSD `lfx2` (descriptor v16); `lfxs` carries multiple instances of the same effect (multi-stroke, multi-shadow), which is why the multi-instance effects are arrays ([R2 §2.1](../research/R2-psd-format-agpsd.md)).

```ts
export interface LayerEffects {
  readonly enabled: boolean;                   // master toggle
  readonly scale: number;                      // percent, 0..1000, default 100
  readonly dropShadow?: readonly DropShadowEffect[];
  readonly innerShadow?: readonly InnerShadowEffect[];
  readonly outerGlow?: OuterGlowEffect;
  readonly innerGlow?: InnerGlowEffect;
  readonly bevelEmboss?: BevelEmbossEffect;
  readonly satin?: SatinEffect;
  readonly colorOverlay?: readonly ColorOverlayEffect[];
  readonly gradientOverlay?: readonly GradientOverlayEffect[];
  readonly patternOverlay?: PatternOverlayEffect;
  readonly stroke?: readonly StrokeEffect[];
  readonly unknownData?: UnknownData;
}

export interface EffectCommon {
  readonly enabled: boolean;
  readonly blendMode: BlendMode;
  readonly opacity: number;                    // 0..255
}

export interface Contour {
  /** Monotonic mapping curve, x and y both 0..1. Endpoints implied at (0,0),(1,1). */
  readonly points: readonly { readonly x: number; readonly y: number }[];
  readonly antiAliased: boolean;
  readonly presetName?: string;
}

export interface DropShadowEffect extends EffectCommon {
  readonly color: Color;
  readonly angle: number;                      // degrees 0..359
  readonly useGlobalLight: boolean;
  readonly distance: number;                   // px, >= 0
  readonly spread: number;                     // percent 0..100
  readonly size: number;                       // px, >= 0 (blur radius)
  readonly contour: Contour;
  readonly noise: number;                      // percent 0..100
  readonly layerKnocksOutDropShadow: boolean;  // default true
}

export interface InnerShadowEffect extends EffectCommon {
  readonly color: Color;
  readonly angle: number; readonly useGlobalLight: boolean;
  readonly distance: number;                   // px, >= 0
  readonly choke: number;                      // percent 0..100
  readonly size: number;                       // px, >= 0
  readonly contour: Contour;
  readonly noise: number;                      // percent 0..100
}

export interface GlowEffectBase extends EffectCommon {
  readonly noise: number;                      // percent 0..100
  readonly source: { readonly kind: 'color'; readonly color: Color }
                 | { readonly kind: 'gradient'; readonly gradient: Gradient };
  readonly technique: 'softer' | 'precise';
  readonly size: number;                       // px, >= 0
  readonly contour: Contour;
  readonly range: number;                      // percent 1..100
  readonly jitter: number;                     // percent 0..100
}
export interface OuterGlowEffect extends GlowEffectBase {
  readonly spread: number;                     // percent 0..100
}
export interface InnerGlowEffect extends GlowEffectBase {
  readonly choke: number;                      // percent 0..100
  readonly glowSource: 'center' | 'edge';
}

export interface BevelEmbossEffect extends EffectCommon {
  readonly style: 'outerBevel' | 'innerBevel' | 'emboss' | 'pillowEmboss' | 'strokeEmboss';
  readonly technique: 'smooth' | 'chiselHard' | 'chiselSoft';
  readonly depth: number;                      // percent 1..1000
  readonly direction: 'up' | 'down';
  readonly size: number;                       // px, >= 0
  readonly soften: number;                     // px, 0..16
  readonly angle: number;                      // degrees 0..359
  readonly useGlobalLight: boolean;
  readonly altitude: number;                   // degrees 0..90
  readonly glossContour: Contour;
  readonly highlightMode: BlendMode;
  readonly highlightColor: Color;
  readonly highlightOpacity: number;           // 0..255
  readonly shadowMode: BlendMode;
  readonly shadowColor: Color;
  readonly shadowOpacity: number;              // 0..255
  readonly contourSub?: { readonly contour: Contour; readonly range: number };
  readonly textureSub?: {
    readonly pattern: PatternRef;
    readonly snapToOrigin: boolean;
    readonly scale: number;                    // percent 1..1000
    readonly depth: number;                    // percent -1000..1000
    readonly invert: boolean;
    readonly linkWithLayer: boolean;
    readonly offset: { readonly x: number; readonly y: number };  // px
  };
}

export interface SatinEffect extends EffectCommon {
  readonly color: Color;
  readonly angle: number;                      // degrees 0..359
  readonly distance: number;                   // px, >= 0
  readonly size: number;                       // px, >= 0
  readonly contour: Contour;
  readonly invert: boolean;
}

export interface ColorOverlayEffect extends EffectCommon { readonly color: Color; }

export interface GradientOverlayEffect extends EffectCommon {
  readonly gradient: Gradient;
  readonly reverse: boolean;
  readonly style: GradientStyle;
  readonly alignWithLayer: boolean;
  readonly angle: number;                      // degrees 0..359
  readonly scale: number;                      // percent 10..150
  readonly dither: boolean;
  readonly offset: { readonly x: number; readonly y: number };   // percent -100..100
}

export interface PatternOverlayEffect extends EffectCommon {
  readonly pattern: PatternRef;
  readonly snapToOrigin: boolean;
  readonly angle: number;                      // degrees 0..359
  readonly scale: number;                      // percent 1..1000
  readonly linkWithLayer: boolean;
  readonly offset: { readonly x: number; readonly y: number };
}

export interface StrokeEffect extends EffectCommon {
  readonly size: number;                       // px, 1..250
  readonly position: 'outside' | 'inside' | 'center';
  readonly overprint: boolean;
  readonly fill: FillContent;                  // colour, gradient or pattern
}

/** A pattern is referenced by name+id; the bitmap lives in the document pattern table. */
export interface PatternRef { readonly id: string; readonly name: string; }
```

> **Known fidelity gap.** `ag-psd` reads and writes `patternOverlay` only as a name+ID reference — the actual pattern bitmap is not resolved, and zip-compressed pattern definitions (what real Photoshop writes) are unread ([R2 §2.1, §6.1](../research/R2-psd-format-agpsd.md)). `PatternRef` therefore resolves against our own pattern table, and an unresolvable reference renders as 50% grey with a warning rather than failing the document load.

---

## 4. Blend & compositing parameters on a layer

Everything a layer carries for compositing, in one struct. The compositor reads exactly this and nothing else from the layer.

```ts
export interface BlendParams {
  readonly blendMode: BlendMode;
  readonly opacity: number;                    // 0..255, 255 = opaque
  readonly fillOpacity: number;                // 0..255, 255 = opaque
  readonly clipping: boolean;                  // true = "non-base", clips to layer below
  readonly knockout: Knockout;
  readonly blendInteriorAsGroup: boolean;      // PSD `infx`, default false
  readonly blendClippedAsGroup: boolean;       // PSD `clbl`, default TRUE
  readonly transparencyShapesLayer: boolean;   // PSD `tsly`, default true
  readonly channels: ChannelBlendFlags;        // PSD `brst`
  readonly blendIf: BlendIf;
  readonly locks: LockFlags;                   // PSD `lspf`
}
```

### 4.1 `BlendMode` — PSD 4CC as the canonical wire value

Per Spine §6, the 4-char PSD key **is** the value. All 27 modes plus `pass`, exactly the set in [R2 §1.4](../research/R2-psd-format-agpsd.md). Note the space padding: `'mul '`, `'div '`, `'hue '`, `'sat '`, `'lum '` are four characters including a trailing space.

```ts
export type BlendMode =
  | 'pass'                                                    // groups only
  | 'norm' | 'diss'                                           // normal group
  | 'dark' | 'mul ' | 'idiv' | 'lbrn' | 'dkCl'                // darken group
  | 'lite' | 'scrn' | 'div ' | 'lddg' | 'lgCl'                // lighten group
  | 'over' | 'sLit' | 'hLit' | 'vLit' | 'lLit' | 'pLit' | 'hMix'  // contrast group
  | 'diff' | 'smud' | 'fsub' | 'fdiv'                         // inversion group
  | 'hue ' | 'sat ' | 'colr' | 'lum ';                        // component group
```

| Key | Mode | Key | Mode | Key | Mode |
|---|---|---|---|---|---|
| `pass` | Pass Through | `lite` | Lighten | `pLit` | Pin Light |
| `norm` | Normal | `scrn` | Screen | `hMix` | Hard Mix |
| `diss` | Dissolve | `div ` | Color Dodge | `diff` | Difference |
| `dark` | Darken | `lddg` | Linear Dodge (Add) | `smud` | Exclusion |
| `mul ` | Multiply | `lgCl` | Lighter Color | `fsub` | Subtract |
| `idiv` | Color Burn | `over` | Overlay | `fdiv` | Divide |
| `lbrn` | Linear Burn | `sLit` | Soft Light | `hue ` | Hue |
| `dkCl` | Darker Color | `hLit` | Hard Light | `sat ` | Saturation |
| | | `vLit` | Vivid Light | `colr` | Color |
| | | `lLit` | Linear Light | `lum ` | Luminosity |

`pass` is legal **only** on a `GroupLayer` (INV-12). Two 2026 gotchas the importer must handle, both from [R2 §1.4](../research/R2-psd-format-agpsd.md): Photoshop 2026 writes long-form enum values in descriptors (`'BlnM.normal'`, camelCase `'BlnM.colorBurn'`) rather than `'BlnM.Nrml'`; and the layer *record*'s blend key remains the 4CC. We normalise both forms to the 4CC on read.

### 4.2 Opacity and fill opacity

Both are `u8`, `0..255`. PSD stores layer opacity as one byte in the layer record and fill opacity in the `iOpa` tagged block, which is undocumented but universal ([R2 §2.1](../research/R2-psd-format-agpsd.md)); silently wrong renders result if you ignore it.

- **Opacity** scales the layer *and its layer effects*.
- **Fill opacity** scales only the layer's own pixels/shape/text, not its effects.

For **8 blend modes** fill and opacity differ even with no effects present, because fill *modulates the blend function's input* rather than crossfading the output ([R3 §6.2](../research/R3-blend-modes-compositing.md)):

| Key | Mode |
|---|---|
| `idiv` | Color Burn |
| `lbrn` | Linear Burn |
| `div ` | Color Dodge |
| `lddg` | Linear Dodge (Add) |
| `vLit` | Vivid Light |
| `lLit` | Linear Light |
| `hMix` | Hard Mix |
| `diff` | Difference |

The model's job here is only to carry both numbers separately and never to collapse them. **[UNVERIFIED]** — Adobe publishes no formula for the special-8 fill path, and R3 explicitly recommends against inventing one; `05-Compositing-and-Rendering.md` owns that decision.

### 4.3 Knockout, isolation, locks, channels

```ts
/** PSD `knko`, 1 byte + 3 pad. 0/1/2 per implementations; the spec is under-specified. */
export type Knockout = 'none' | 'shallow' | 'deep';

/** PSD `lspf` uint32 bitfield. */
export interface LockFlags {
  readonly transparency: boolean;   // 0x01 — cannot paint on transparent pixels
  readonly composite: boolean;      // 0x02 — cannot paint at all
  readonly position: boolean;       // 0x04 — cannot move
  readonly nesting: boolean;        // 0x08 — artboard / nesting lock
}

/** PSD `brst` channel blending restrictions — the R/G/B checkboxes in Advanced Blending. */
export interface ChannelBlendFlags {
  /** Index i = channel i (0=R/C, 1=G/M, 2=B/Y, 3=K). true = this channel blends. */
  readonly enabled: readonly boolean[];
}
```

`Knockout` encoding is **[UNVERIFIED]** — the published spec table says "Knockout: boolean" while implementations read `0 = None, 1 = Shallow, 2 = Deep` ([R3 §4.5](../research/R3-blend-modes-compositing.md)). We store the semantic enum and round-trip the raw byte in `unknownData` when it is not 0/1/2.

Isolation is **not** a stored per-layer flag in PSD. `GroupLayer.isolated` is derived: a group is isolated iff its blend mode is not `pass`, because Photoshop forces isolation on any non-pass-through group ([R3 §4.5](../research/R3-blend-modes-compositing.md)). We store the derived value for compositor convenience and validate the relation (INV-13).

### 4.4 `BlendIf`

Layer blending ranges. Each range is four `u8` — the split-slider halves ([R3 §6.4](../research/R3-blend-modes-compositing.md)).

```ts
export interface BlendIfRange {
  readonly blackLo: number;   // 0..255
  readonly blackHi: number;   // 0..255, >= blackLo
  readonly whiteLo: number;   // 0..255, >= blackHi
  readonly whiteHi: number;   // 0..255, >= whiteLo
}

export interface BlendIf {
  /** "This Layer" — gates on the source layer's own value. */
  readonly graySource: BlendIfRange;
  /** "Underlying Layer" — gates on the composite of everything below. */
  readonly grayDest: BlendIfRange;
  /** Per-channel ranges, index-aligned with the document's colour channels. */
  readonly channels: readonly { readonly source: BlendIfRange;
                                readonly dest: BlendIfRange }[];
}

export const BLEND_IF_DEFAULT_RANGE: BlendIfRange =
  { blackLo: 0, blackHi: 0, whiteLo: 255, whiteHi: 255 };
```

Unsplit sliders have `blackLo === blackHi` and `whiteLo === whiteHi` (hard cutoff); split sliders give a linear ramp. Defaults yield `k ≡ 1`. Blending ranges are present but irrelevant for Lab and Grayscale ([R2 §1.4](../research/R2-psd-format-agpsd.md)) — we still round-trip them.

### 4.5 Rust

```rust
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(into = "String", try_from = "String")]
pub struct BlendMode([u8; 4]);        // always the space-padded 4CC

impl BlendMode {
    pub const PASS: BlendMode = BlendMode(*b"pass");
    pub const NORMAL: BlendMode = BlendMode(*b"norm");
    pub const MULTIPLY: BlendMode = BlendMode(*b"mul ");
    pub const COLOR_BURN: BlendMode = BlendMode(*b"idiv");
    // ... 28 constants total
    #[inline] pub fn is_fill_special(self) -> bool {
        matches!(self.0, *b"idiv" | *b"lbrn" | *b"div " | *b"lddg"
                       | *b"vLit" | *b"lLit" | *b"hMix" | *b"diff")
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[repr(u8)]
pub enum Knockout { None = 0, Shallow = 1, Deep = 2 }

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BlendParams {
    pub blend_mode: BlendMode,
    pub opacity: u8,
    pub fill_opacity: u8,
    pub clipping: bool,
    pub knockout: Knockout,
    pub blend_interior_as_group: bool,
    pub blend_clipped_as_group: bool,          // default true
    pub transparency_shapes_layer: bool,       // default true
    pub channels: ChannelBlendFlags,
    pub blend_if: BlendIf,
    pub locks: LockFlags,
}

impl Default for BlendParams {
    fn default() -> Self {
        Self {
            blend_mode: BlendMode::NORMAL,
            opacity: 255, fill_opacity: 255,
            clipping: false, knockout: Knockout::None,
            blend_interior_as_group: false,
            blend_clipped_as_group: true,
            transparency_shapes_layer: true,
            channels: ChannelBlendFlags::all(),
            blend_if: BlendIf::identity(),
            locks: LockFlags::default(),
        }
    }
}
```

---

## 5. Pixel storage — the tile system

This section implements C1, C2, C3, C4, C5 and part of C6.

**The line this section sits behind (ADR-031).** Everything in §1–§4 is the **`DocTree`**: ids, positions, names, bounds, blend parameters, effects, mask *structure*, ordering, metadata, and **references to pixel content**. Everything in this section is the **`PixelStore`**: content-addressed, immutable tile blobs. The two are never fused into one structure and never serialized as one (§9.2). A layer names its pixels through a `TileStoreId` handle and, at rest, through a content hash per tile (§9.4) — it never owns a buffer. That indirection is what buys free dedup, O(1) layer duplication, cheap version history and a metadata-only save path, all of which are raster-editor wins today ([R7 §4.1 item 3](../research/R7-collaborative-design-tools.md)); it is also, per [R7 §2.7](../research/R7-collaborative-design-tools.md), the one separation that cannot be retrofitted without a rewrite.

### 5.1 Tile size: 128×128

Spine **A1 (revised) / ADR-013** fixes the default at **128×128 for all bit depths**, with `tileSize` a per-store field and GPU work batched over 512×512 atlas pages. The data:

| Tile | RGBA8 bytes | Tiles for 6000×4000 | Index entries | Cache-fit |
|---|---|---|---|---|
| 64×64 (Krita) | 16 KiB | 5 922 | 5 922 | L1/L2 resident |
| **128×128 (ours; GEGL's too)** | **64 KiB** | **1 504** | **1 504** | **L2** |
| 256×256 | 256 KiB | 384 | 384 | L2/L3 |
| 512×512 | 1 MiB | 96 | 96 | L3/DRAM |

Per-tile bytes at 128×128 = 16 384 px, across the depths we support (Spine A1 ruling 5): **RGBA8 = 64 KiB · RGBA16F = 128 KiB · RGBA32F = 256 KiB.**

Krita uses 64×64 and gets L1/L2 residency ([R1 §3.1, §3.8](../research/R1-photopea-gimp-krita.md)); GEGL uses 128×128 and pays 256 KiB per tile at `RGBA float` ([R1 §2.1](../research/R1-photopea-gimp-krita.md)) — a figure we now match exactly, because we land on the same tile size.

**How this was settled.** An earlier draft of this section argued for 256×256 on three grounds: the UI/core boundary cost scales with tile *count*; the compositor is GPU-first and 256 is a comfortable GPU tile; and scratch I/O favours larger records. Spine A1 was revised on 2026-08-06 in direct response to that argument, and it splits the verdict — **the mechanism was adopted, the default was overridden.**

- **Adopted: `tileSize` is per-store, not a compile-time constant.** A1 ruling 1 takes this section's design as-is: `tileSize` is a per-`TileStore` field, **persisted in `.psy` and carried through migration**. The reasoning holds regardless of which number wins — it makes the value a migration-safe tuning knob rather than an irreversible commitment, and it lets a store at one depth differ from a store at another. Permitted values are **64, 128, 256, 512**; nothing else.
- **Overridden: the GPU argument no longer applies.** The load-bearing case for 256 was draw granularity, and A1 ruling 4 removes it: **GPU work batches over 512×512 atlas pages** assembled from N×N storage tiles, so storage granularity no longer drives draw-call count, atlas packing, or state changes. The GPU never sees a storage tile, and the `MAX_TEXTURE_SIZE` cliff that tiling exists to avoid (Photopea disables WebGL entirely past it, [R1 §1.3](../research/R1-photopea-gimp-krita.md)) is a property of the atlas page, not of the tile.
- **The other two arguments survive but do not decide.** The boundary cost is real (Spine Rule 3: design as if the boundary were a network hop) but it discriminates against 64, not against 128: 5 922 tiles per layer × 20 layers = 118 440 addressable units per frame is intractable in JS, while 1 504 × 20 = 30 080 is not — and the compositor schedules by dirty-rect union and atlas page, not tile by tile. Scratch I/O genuinely favours larger records, and the answer to that is to batch adjacent tiles into one scratch record (§5.6), not to grow the storage tile.

With the GPU argument neutralised, the remaining forces all point the same way, and none of them favours 256:

1. **COW clone cost on small dabs.** A 12 px brush dab dirties one 128² tile — 64 KiB of clone — where at 256² the same dab would clone 256 KiB. This sits on the interactive path. (It is further mitigated by rendering dabs into a flat, non-tiled `FixedBuffer` and blitting at stroke-segment granularity — Krita's `KisFixedPaintDevice` trick, [R1 §3.6](../research/R1-photopea-gimp-krita.md) — so the COW cost is paid once per dirty tile per stroke, not once per dab. See §5.9.)
2. **Cache residency for CPU SIMD.** 64 KiB is comfortably L2-resident on every target; a 256 KiB source tile plus its destination plus a filter's working buffer is not.
3. **Eviction granularity.** Finer tiles let the LRU shed exactly the working set that went cold instead of rounding up 4× (§5.5).
4. **The iPad memory ceiling (C3).** At a 400 MiB budget, allocation granularity is a real cost.

**The F32 carve-out collapses.** The earlier draft had `BitDepth.F32` stores default to 128 while every other depth defaulted to 256. With the default now **128 at every depth**, that exception is no longer an exception — F32 gets the same 128 as U8 and U16, and the condition that motivated it (256² RGBA32F is 1 MiB per tile, and a 12-filter stack ping-ponging those thrashes L3) simply does not arise: at 128² an RGBA32F tile is 256 KiB. There is no depth-conditional default left in the model.

**512×512 still wins for whole-canvas adjustment passes and for scratch paging on desktop**, where per-op overhead dominates. We do not use it as a *storage* default: relative to 128 it is a 16× COW clone cost on a single-pixel edit, and iPad memory pressure (C3) makes 1 MiB allocation granularity dangerous. It is the **atlas page** size instead (A1 ruling 4), which is exactly where its advantages apply and none of its costs do.

So: `tileSize` is per-store, defaults to **128 at every depth**, is one of 64/128/256/512, and is stored in the file (§9) so a document authored under a different default still loads. The default is **provisional pending the Phase 1 benchmark** that locks it with data — ADR-013 is "Accepted, provisional", and OQ-04-01 (§12) carries the measurement.

### 5.2 `Tile`, `TileKey`, `TileStore`, and sparsity

**An all-transparent tile is absent, not allocated.** This is the single most important property of the store. A layer covering 3% of a 6000×4000 canvas costs 3% of the tiles, and an off-canvas layer costs only what it occupies.

```rust
pub const DEFAULT_TILE_SIZE: u16 = 128;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TileState {
    /// Not in the index. Reads return the store's `default_pixel`. Costs 0 bytes.
    Absent,
    /// Every pixel identical. Costs 16 bytes, not 64 KiB.
    Solid(SolidPixel),
    /// Real pixel data, resident in memory.
    Resident,
    /// Written since the last commit; must be flushed before eviction.
    Dirty,
    /// Serialized to scratch, not resident. Index entry retains the ScratchRef.
    Paged,
}

/// The "all one colour" optimisation. Up to 4 channels at up to 32 bits.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct SolidPixel(pub [u8; 16]);

#[derive(Debug)]
pub struct Tile {
    pub coord: TileCoord,
    pub state: TileState,
    /// None for Absent and Solid. `Arc::strong_count` IS the COW refcount.
    pub data: Option<Arc<TileData>>,
    pub scratch: Option<ScratchRef>,
    /// Monotonic clock used by the LRU. Not a wall time.
    pub last_use: u64,
    pub pinned: bool,
}

/// The immutable-once-shared pixel payload. Straight (non-premultiplied) alpha.
#[derive(Debug)]
pub struct TileData {
    /// Length = tile_size * tile_size * channel_count * bytes_per_sample.
    pub bytes: Box<[u8]>,
}

#[derive(Debug)]
pub struct TileStore {
    pub id: TileStoreId,
    pub tile_size: u16,                // 128 default at every depth; 64/128/256/512 only
    pub depth: BitDepth,
    pub channel_count: u8,             // 4 = RGBA, 2 = GA, 1 = mask/channel
    /// The value of an Absent tile. Transparent black for layers, `defaultColor` for masks.
    pub default_pixel: SolidPixel,
    tiles: hashbrown::HashMap<TileCoord, Tile>,
    mips: MipPyramid,
    /// Tile-aligned union of all present tiles at level 0. Cheap `bounds`.
    extent: DocRect,
}

impl TileStore {
    /// Read-only fetch. Never allocates. Returns None for Absent.
    pub fn get(&self, c: TileCoord) -> Option<&Tile>;

    /// Read a tile's pixels, paging back from scratch and materialising Solid if needed.
    pub fn read(&mut self, c: TileCoord) -> Result<&TileData, TileError>;

    /// Fetch for writing. Allocates if Absent, clones if shared (§5.3), marks Dirty,
    /// invalidates the mip chain above `c`, and unions `c` into `extent`.
    pub fn write(&mut self, c: TileCoord) -> Result<&mut [u8], TileError>;

    /// Drop a tile back to Absent. O(1). Used by erase-to-transparent and by crop.
    pub fn clear(&mut self, c: TileCoord);

    /// Collapse a uniform tile to Solid. Called opportunistically after a write.
    pub fn try_compact(&mut self, c: TileCoord) -> bool;

    pub fn extent(&self) -> DocRect { self.extent }
    pub fn exact_bounds(&mut self) -> Option<DocRect>;   // scans; caches
}
```

The **empty-tile sentinel** is `default_pixel`, not a shared zero buffer. Reads of an absent tile are answered from it without touching memory. This gives us Krita's infinite-canvas-with-a-default-pixel semantics ([R1 §3.4](../research/R1-photopea-gimp-krita.md)) for free, and it is what makes a mask's `defaultColor` (0 or 255, §7) cost nothing outside its bounds.

The **all-one-colour optimisation** (`TileState::Solid`) matters more than it looks. A solid-colour fill layer, a fully-opaque mask region, a flat background: all collapse to 16 bytes per tile. `try_compact` runs after a write only when the write covered the whole tile, so the scan cost is bounded and amortised. A `Solid` tile promotes back to `Resident` on the first partial write.

TS sees only handles; it never sees tile bytes:

```ts
export interface TileStoreHandle {
  readonly id: TileStoreId;
  readonly tileSize: 64 | 128 | 256 | 512;
  readonly depth: BitDepth;
  readonly channelCount: 1 | 2 | 3 | 4;
  readonly extent: DocRect;
  /** Number of index entries, for the memory HUD. Not a byte count. */
  readonly presentTileCount: number;
}
```

### 5.3 Copy-on-write with refcounting

C5. The rules, exactly:

**Ownership.** A `Tile` owns an `Arc<TileData>`. Multiple `Tile`s — in different stores, in different document revisions, in different history entries — may hold `Arc`s to the same `TileData`. `Arc::strong_count` *is* the refcount; there is no second counter.

**Write rule.** Every write goes through `TileStore::write`, which is:

```rust
pub fn write(&mut self, c: TileCoord) -> Result<&mut [u8], TileError> {
    self.ensure_resident(c)?;                       // pages back / materialises Solid
    let tile = self.tiles.get_mut(&c).expect("resident");
    let arc = tile.data.get_or_insert_with(|| Arc::new(TileData::filled(
        self.tile_size, self.channel_count, self.depth, self.default_pixel)));

    // THE COW POINT. Clones iff strong_count > 1; otherwise returns &mut in place.
    let data: &mut TileData = Arc::make_mut(arc);

    tile.state = TileState::Dirty;
    self.mips.invalidate_above(c);
    self.extent = self.extent.union(&tile_rect(c, self.tile_size));
    Ok(&mut data.bytes)
}
```

`Arc::make_mut` is the whole trick: it is `if Arc::strong_count(a) == 1 { in place } else { clone, swap, write }`, branchless from the caller's perspective, and it is exactly what Krita's `acquire()`/`release()` pair does by hand ([R1 §3.2](../research/R1-photopea-gimp-krita.md)) and what GEGL's `gegl_tile_unclone()` does with an inline atomic clone counter ([R1 §2.1](../research/R1-photopea-gimp-krita.md)).

**When a write triggers a clone.** Exactly when the tile is shared: after a layer duplication, after a snapshot, or after a history commit that captured the tile. Not otherwise. A stroke that repeatedly hits the same tile clones it once — on the first write after the last commit — and then writes in place for the rest of the stroke.

**Snapshots.** `TileStore::snapshot()` produces a `TileSnapshot` that clones the *index* (a `HashMap<TileCoord, Arc<TileData>>`) and bumps every `Arc`. Cost is O(present tiles) pointer copies and refcount increments — no pixel copying. This is O(1) layer duplication and O(touched-tiles) undo, which is the property [R1 §3.3](../research/R1-photopea-gimp-krita.md) identifies as the best design in the survey: *"an undo step costs only the tiles actually touched… and the 'old' state is available concurrently to readers."*

```rust
#[derive(Debug, Clone)]
pub struct TileSnapshot {
    pub store: TileStoreId,
    pub tile_size: u16,
    pub extent: DocRect,
    pub tiles: im::HashMap<TileCoord, Arc<TileData>>,   // persistent map, cheap to clone
}

impl TileStore {
    pub fn snapshot(&self) -> TileSnapshot;
    pub fn restore(&mut self, snap: &TileSnapshot);     // O(differing tiles)
}
```

**Concurrency.** A reader holding an `Arc<TileData>` is safe against any concurrent writer, because the writer will `make_mut` and get its own copy. This is what lets the compositor read a consistent snapshot while a stroke writes, with no lock on the pixel data. The *index* is guarded by a `parking_lot::RwLock` per store; the payload is not guarded at all. Krita reaches the same conclusion and additionally maintains `blockSwapping()`/`unblockSwapping()` so a reader's data cannot be paged out from under it ([R1 §3.2](../research/R1-photopea-gimp-krita.md)); our equivalent is that a paged-out tile's `Arc` is only dropped when `strong_count == 1`, so a live reader pins its own tile implicitly.

**Under C6 (no guaranteed `SharedArrayBuffer`)**: when cross-origin isolation is unavailable, worker threads are unavailable and the store runs single-threaded on the wasm instance; the `Arc`s become effectively `Rc`s with an unused atomic. The API does not change. This is the degradation path, not a second implementation.

### 5.4 The mipmap pyramid

C2. Per-store, per-level, lazily generated.

```rust
#[derive(Debug, Default)]
pub struct MipPyramid {
    /// Index 0 is level 1 (half resolution). Level 0 is the base store itself.
    levels: Vec<hashbrown::HashMap<TileCoord, Tile>>,
    /// Coords whose content changed since their mip parent was generated.
    dirty: hashbrown::HashSet<TileCoord>,
}
```

| Question | Answer |
|---|---|
| How many levels | `maxLevel = ceil(log2(max(extentW, extentH) / tileSize))`, capped at 8. Stop when the level fits in one tile. For 6000×4000 at 128: `ceil(log2(6000/128)) = ceil(5.55) = 6`, so levels 0–6 (7 levels; L6 is 94×63, which fits one 128² tile — L5 at 188×125 does not). |
| When generated | **Lazily, on demand.** A mip tile is generated when the compositor asks for level *n* and finds it absent or dirty. Never eagerly, never on write. |
| Generation trigger | `TileStore::write` calls `mips.invalidate_above(coord)`, which marks the ancestor coordinate at every level up to `maxLevel` dirty. That is a `log2(n)`-length loop of set inserts, ~6 inserts, ~50 ns. Regeneration itself is deferred. |
| Downsample filter | **2×2 box on premultiplied values.** Premultiply → average 4 samples → un-premultiply → store straight. Interpolating straight-alpha RGB across a transparent-to-opaque edge produces the classic dark or coloured halo ([R3 §3.2](../research/R3-blend-modes-compositing.md)), so the premultiply step is mandatory, not an optimisation. For masks and single-channel stores, plain box average. |
| Invalidation direction | **Up only.** Writes at level 0 dirty levels 1..max at the covering coordinate. Nothing ever propagates down; a mip level is never authoritative. |
| Level selection | `level = clamp(floor(log2(1 / zoom)), 0, maxLevel)`. At 12% zoom: `log2(8.33) = 3.06 → level 3` (1/8 scale), then bilinear from there. The compositor may request `level-1` when a filter needs headroom; it may never request a level it has not first ensured. |

Four level-0 tiles feed one level-1 tile, so one level-1 tile requires all four parents resident. Generation therefore pages back up to 4 tiles; the pyramid builder batches by parent quad to keep that bounded.

Photopea's author put the cost of retrofitting mipmaps into an already-shipped compositor at *"like 1 000 hours of work"* ([R1 §1.6](../research/R1-photopea-gimp-krita.md)). That is precisely why C2 is a day-one constraint and why the pyramid lives inside `TileStore` rather than in the renderer.

### 5.5 The LRU cache with a hard byte budget

C3. **One cache per renderer process, shared across all tile stores within that document process** — layers, masks, group intermediates, the composite cache, and history's retained tiles all draw on the same budget (the useful half of GEGL's process-global tile cache, [R1 §2.1](../research/R1-photopea-gimp-krita.md)), but without GEGL's single global mutex, which R1 explicitly flags as a design to reject.

> **Amended.** An earlier draft of this section said "one cache per process, shared across **all open documents**". That cannot hold under Spine §4, which fixes **one document = one renderer process**: with one document per process, a per-process cache is a per-*document* cache, and a 1 GiB per-process default would mean N × 1 GiB across N open documents — 4 GiB of tile bytes with four documents open, on a machine that also has to run Chromium. [`03-Architecture-Overview.md` §5.1](03-Architecture-Overview.md) caught this and resolved it, registering **OQ-03-01**. The resolution is authoritative and this section defers to it: a **`MemoryBroker`** in the Electron main process (`03` C08) holds **one global ceiling**, default `min(1 GiB × 1.5, 0.5 × system RAM)`, and **divides it among live document processes**, weighted by focus and working-set size, re-granting on focus change and on `PressureLevel` transitions. **Each renderer's `TileCache.budget` is its current grant, not a per-process entitlement.** The table below gives the *shape* of the grant for a single open document; it is a starting point the broker adjusts downward, never a floor.

```rust
pub struct TileCache {
    /// Hard ceiling in bytes. Never exceeded except by pinned tiles.
    /// This is the MemoryBroker's current grant for this document process
    /// (03 §5.1), not a fixed per-process entitlement. Re-granted on focus
    /// change and on memory-pressure transitions; the cache evicts to meet it.
    budget: u64,
    /// Sum over UNIQUE TileData of bytes. Shared tiles counted ONCE.
    resident_bytes: u64,
    /// Sum over Tile entries of bytes, ignoring sharing. Diagnostics only.
    logical_bytes: u64,
    clock: u64,
    /// Sharded to avoid a global lock. Shard = hash(TileStoreId) & (N-1).
    shards: [parking_lot::Mutex<LruShard>; 16],
}
```

**Accounting.** `resident_bytes` counts each unique `TileData` once, regardless of how many `Tile`s and snapshots point at it. This mirrors GEGL's separate `cache_total` / `cache_total_uncloned` counters and is the only accounting that does not wildly over-report after a layer duplication. Solid tiles are charged 16 bytes. Absent tiles are charged 0. Index overhead is charged at a flat 48 bytes per entry.

**Eviction policy.** When `resident_bytes > budget`, evict in this order until under budget minus a 5% hysteresis margin:

1. Clean mip tiles at level ≥ 1 (regenerable for free — drop, do not write back).
2. Clean level-0 tiles that already have a valid `ScratchRef` (drop, do not write back).
3. Clean level-0 tiles with no `ScratchRef` (write back, then drop).
4. Dirty tiles, oldest first (write back, then drop).

Within each class, strictly least-recently-used by `last_use`. A tile whose `Arc::strong_count > 1` is still evictable — we drop *our* `Arc`; the snapshot holding the other one keeps the payload alive and pays for it in its own accounting.

**What is pinned and never evicted:**

- Every tile intersecting the **visible viewport at the current mip level**, plus a one-tile apron in each direction for pan headroom.
- Every tile touched by the **in-flight stroke or filter preview**.
- Every **dirty tile that has not yet been committed to history** (evicting one would lose data that no snapshot references).
- The **level-`maxLevel` tile** of every visible layer — it is the layer thumbnail, it is one tile, and regenerating it means paging the whole layer.

Pinned bytes are counted against the budget but are exempt from eviction; if pinned bytes alone exceed the budget the cache logs a hard warning and the renderer must reduce the viewport working set (that is a renderer bug, and INV-29 catches it in debug).

**Budget defaults** (Spine C3). These are the values for a **single open document** — i.e. the grant a lone renderer receives when the `MemoryBroker` has no one else to divide with. With N documents open, each figure is the *maximum* a process can be granted, not what it gets:

| Platform | Default (one document) | Ceiling | Rationale |
|---|---|---|---|
| Desktop (Electron, native addon available) | **1 GiB** | `min(configured, 0.5 × system RAM)`, and never more than the broker's grant | The V8 heap is capped at 4 GB per process ([R4 §3](../research/R4-electron-gpu-constraints.md)); tile bytes live in wasm/native memory, not the JS heap, but the process still competes with it. |
| Desktop (wasm only) | 1 GiB | `min(configured, 2.5 GiB)`, and never more than the broker's grant | wasm32 has a 4 GiB address space ceiling ([R4 §6](../research/R4-electron-gpu-constraints.md), [R6 §4](../research/R6-cross-platform-strategy.md)); leave headroom for code, stacks and fragmentation. |
| **iPadOS** | **400 MiB** | 400 MiB, not user-raisable | WebKit's memory-pressure ladder starts deleting compiled JS at 65% and kills the content process above that. Photopea publicly hit a ~1 GB iPad wall. Safari has no Memory64 ([R6 §4](../research/R6-cross-platform-strategy.md)). |

The **global** ceiling the broker divides is `min(1 GiB × 1.5, 0.5 × system RAM)` on desktop ([`03` §5.1](03-Architecture-Overview.md)), so four open documents share roughly what one used to claim alone. The weighting function is unmeasured and is the live part of **OQ-03-01**; this document takes the mechanism as settled and the weighting as `03`'s to fix.

The budget is checked on every allocation, not on a timer, and a grant reduction is handled on the same path as any other over-budget condition: evict until `resident_bytes` is under the new grant.

### 5.6 The scratch backing store

C4. One trait, two implementations.

```rust
/// A content-addressed, append-mostly blob store for evicted tiles.
/// Implementations must be safe against process death: a torn write must be
/// detectable (via the per-record checksum) and treated as absent.
pub trait ScratchStore: Send + Sync {
    /// Write a record. Returns a handle. Idempotent for identical content.
    fn put(&self, payload: &[u8]) -> Result<ScratchRef, ScratchError>;
    /// Read a record back. Errors if absent or checksum-invalid.
    fn get(&self, r: ScratchRef, out: &mut Vec<u8>) -> Result<(), ScratchError>;
    /// Drop a record. May be a no-op until compaction.
    fn release(&self, r: ScratchRef);
    /// Bytes currently occupied on the backing medium.
    fn used_bytes(&self) -> u64;
    /// Reclaim space from released records. Long-running; called at idle.
    fn compact(&self) -> Result<u64, ScratchError>;
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct ScratchRef { pub file: u32, pub offset: u64, pub len: u32 }
```

| Impl | Context | Mechanism |
|---|---|---|
| `OpfsScratch` | browser, iPad WKWebView, Electron renderer when the native addon is unavailable | Origin Private File System via `createSyncAccessHandle()`, **inside a worker** (sync handles are worker-only). Segment files of 64 MiB, a new one created as demand grows. This is precisely Photoshop Web's design: a software virtual memory system with scratch files in OPFS as backing ([R6 §2.2](../research/R6-cross-platform-strategy.md)). |
| `NodeFsScratch` | Electron desktop via the napi addon (ADR-012) | Real files in the OS temp dir, `pwrite`/`pread` at offsets, `O_TMPFILE`-style unlink-on-open where the platform allows it so a crash leaves no litter. |

**On-disk record format.** Fixed 32-byte header, then payload:

```
offset  size  field
0       4     magic 'PSYT'
4       1     version (1)
5       1     codec (0 = raw, 1 = LZ4 block, 2 = zstd)
6       1     channel_count
7       1     bit_depth_code (0 = U8, 1 = U16, 2 = F32)
8       2     tile_size (px)
10      2     reserved (0)
12      4     uncompressed_len
16      4     compressed_len
20      4     xxh3_32 of the compressed payload
24      8     TileCoord packed (col i32, row i32) ; level lives in the index
32      var   payload
```

The checksum is over the *compressed* bytes so a torn write is detected without decompressing. Records are never mutated in place; a re-put of changed content appends and the old record is released.

**Compression: LZ4 for scratch, zstd for `.psy`.**

The tradeoff is compress throughput against I/O bandwidth, and for scratch the compressor is on the eviction path — i.e. on the interactive path. Order-of-magnitude figures **[INFERRED]** (these throughputs are not in the research corpus; they are standard published figures for the respective libraries and must be re-measured on target hardware before the numbers are relied on):

| Codec | Compress | Decompress | Ratio on RGBA8 photo | Ratio on flat/UI art |
|---|---|---|---|---|
| none | — | — | 1.00× | 1.00× |
| **LZ4 (block, default level)** | ~400–600 MB/s | ~2–4 GB/s | ~1.1–1.4× | ~3–10× |
| zstd -1 | ~250–400 MB/s | ~0.8–1.2 GB/s | ~1.5–2.0× | ~5–20× |
| zstd -3 | ~90–150 MB/s | ~0.8–1.2 GB/s | ~1.7–2.2× | ~6–25× |
| zlib -6 (what PSD uses) | ~30–80 MB/s | ~0.2–0.3 GB/s | ~1.7–2.2× | ~6–25× |

Reasoning:

- **zlib is disqualified for scratch.** At 30–80 MB/s compress it is slower than an NVMe SSD is at writing raw bytes. You would be spending CPU to make I/O slower. Its only advantage is that it is what PSD already uses, which is irrelevant here because the scratch format is ours.
- **LZ4 is roughly free.** At ~500 MB/s compress it is faster than any consumer SSD's sustained write and far faster than OPFS's effective throughput. On photographic tiles it saves 10–30% of I/O; on the flat regions that dominate real documents (UI mockups, logos, large masks) it saves 3–10×, and the all-solid case never reaches the compressor at all because `TileState::Solid` intercepts it.
- **zstd-1 is the better choice when the medium is slow.** On OPFS in Safari, where effective write throughput is meaningfully below native fs, the extra ~30% ratio buys back more than the compressor costs. So: `OpfsScratch` uses **zstd level 1**; `NodeFsScratch` uses **LZ4**. Both are wired through the same `codec` byte, so a scratch file is readable by either.
- **`.psy` archival uses zstd level 3**, because that path is not interactive and file size is user-visible.

**Write-back policy: write-behind, with a background wash.** Dirty tiles are not written on every stroke. A low-priority idle task ("the wash", named after GEGL's `gegl_tile_handler_cache_wash`, [R1 §2.1](../research/R1-photopea-gimp-krita.md)) proactively serialises the oldest dirty tiles so that when eviction eventually comes it is an O(1) unlink rather than a synchronous compress-and-write. The wash targets keeping dirty bytes below 15% of the budget. It is suspended while a stroke is in flight and resumed on stroke end.

### 5.7 Tile lifecycle

```mermaid
stateDiagram-v2
    [*] --> Absent : store created
    Absent --> Solid : fill with uniform colour
    Absent --> Resident : write() allocates
    Solid --> Resident : partial write materialises
    Resident --> Solid : try_compact() finds uniform
    Resident --> Dirty : write()
    Dirty --> Dirty : write() again (same owner, no clone)
    Dirty --> Resident : commit() — history takes an Arc, tile becomes shared
    Resident --> Resident : read by compositor (no state change)
    Dirty --> Washed : idle wash serialises to scratch
    Washed --> Resident : commit()
    Resident --> Paged : LRU evicts (ScratchRef retained)
    Washed --> Paged : LRU evicts (no write needed)
    Paged --> Resident : read()/write() pages back
    Resident --> Absent : clear() / erase to transparent
    Solid --> Absent : clear()
    Paged --> [*] : store dropped, scratch released

    note right of Dirty
        COW point: write() calls Arc::make_mut.
        Clones iff strong_count > 1.
    end note
    note right of Paged
        Index entry survives; only the
        Arc<TileData> is dropped.
        Mip tiles at level>=1 are
        dropped without write-back.
    end note
```

### 5.8 Memory accounting — worked example

**Document: 6000 × 4000, 20 layers, 8-bit RGBA, 50% layer coverage.**

Grid at level 0, tile size 128 (the default, §5.1):

```
cols = ceil(6000 / 128) = 47        rows = ceil(4000 / 128) = 32
tiles per full-coverage layer       = 47 × 32 = 1 504
bytes per tile (128 × 128 × 4)      = 65 536 B = 64 KiB
```

| Quantity | Calculation | Value |
|---|---|---|
| Full-coverage layer, level 0 | 1 504 × 64 KiB | 94.0 MiB |
| At 50% coverage | 752 × 64 KiB | **47.0 MiB** |
| 20 layers, level 0 | 20 × 47.0 MiB | **940 MiB** |

Mip pyramid, per layer, 50% coverage throughout. `maxLevel = ceil(log2(6000/128)) = 6`:

| Level | Pixel dims | Grid | Tiles @50% | Bytes |
|---|---|---|---|---|
| 0 | 6000×4000 | 47×32 | 752 | 47.000 MiB |
| 1 | 3000×2000 | 24×16 | 192 | 12.000 MiB |
| 2 | 1500×1000 | 12×8 | 48 | 3.000 MiB |
| 3 | 750×500 | 6×4 | 12 | 0.750 MiB |
| 4 | 375×250 | 3×2 | 3 | 0.188 MiB |
| 5 | 188×125 | 2×1 | 1 | 0.063 MiB |
| 6 | 94×63 | 1×1 | 1 | 0.063 MiB |
| **1–6 total** | | | **257** | **16.063 MiB** |

The pyramid is 34.2% of the base — the expected geometric sum with ratio ¼ ([R1 §2.3](../research/R1-photopea-gimp-krita.md): *"The pyramid levels constitute a geometric sum with a ratio of 1/4"*), which converges to ⅓ = 33.3%; the extra 0.9 points is the last few levels each rounding up to a whole tile.

| Scenario | Bytes |
|---|---|
| 20 layers, level 0 only | 940 MiB |
| 20 layers, all mip levels resident | 20 × 63.063 MiB = **1 261 MiB (1.232 GiB)** |
| Same document, untiled contiguous buffers (`6000×4000×4` each) | 20 × 91.55 MiB = **1 831 MiB** |
| Index overhead, tiled, all levels (20 × 1 009 entries × 48 B) | 0.92 MiB |

Three things fall out:

1. **Sparsity pays for itself immediately.** 940 MiB tiled vs 1 831 MiB untiled at the same 50% coverage — because a contiguous buffer cannot be sparse. The margin is slightly *better* at 128 than it was at 256, because finer tiles round the 50%-coverage set up less.
2. **This document does not fit the desktop budget with mipmaps resident.** 1.232 GiB > 1 GiB, so the LRU evicts — and on desktop the ceiling is a `MemoryBroker` grant that may be well below 1 GiB when several documents are open (§5.5). That is working as designed: the pinned set always fits — a 2560×1440 viewport plus the one-tile apron is 22 × 14 = 308 tiles ≈ 19 MiB at 128², *below* the 96 tiles ≈ 24 MiB the same viewport would pin at 256² — and everything else pages. On iPad at 400 MiB the eviction rate is roughly 3× higher and the wash matters correspondingly more.
3. **The pyramid is cheap insurance.** 321 MiB across the document buys correct, fast rendering at every zoom below 100%, where naive compositing at 1:1 is the #1 perf bug (C2).

Index overhead is the one line that got worse at 128: 4× the entries for the same pixels, 0.92 MiB against 0.24 MiB at 256. At under 0.1% of the tile bytes it is not a consideration.

Add for a realistic session: masks at 1 channel (¼ the bytes of a layer, so a fully-masked 20-layer doc adds ~235 MiB at level 0), the document composite cache (1 504 tiles = 94 MiB at level 0, but normally only the viewport's worth is resident), and per-group intermediates for isolated groups (one composite store per non-pass-through group).

### 5.9 `FixedBuffer` — the sanctioned flat, non-tiled buffer

C1 governs **persistent layer storage**. Spine **A3 / ADR-015** carves out the complement: a flat, contiguous, bounded, short-lived buffer is explicitly sanctioned for brush dabs, filter working buffers and selection scratch, because SIMD dab compositing over a tiled structure is painful — Krita's `KisFixedPaintDevice` ([R1 §3.6](../research/R1-photopea-gimp-krita.md)). A3 requires this document **and** [`06-Tools-Specification.md`](06-Tools-Specification.md) §1.9 to spec it.

**Division of labour:** this section is the **type-definition home** — the struct, the texel set, and where it may and may not appear in the model. [`06` §1.9](06-Tools-Specification.md) is the **behavioural and usage home** — it owns invariants **FB1–FB5** (size ceilings, pool allocation, no-refcount rule, no-boundary-crossing rule, stride padding) and the list of call sites. Where the two are read together, `06` governs behaviour; nothing here restates or overrides FB1–FB5.

```rust
/// Flat, contiguous, bounded, short-lived. NEVER retained across frames.
/// Krita's KisFixedPaintDevice (R1 §3.6). Sanctioned by Spine A3 / ADR-015.
/// Behavioural invariants FB1–FB5 live in `06-Tools-Specification.md` §1.9.
pub struct FixedBuffer<T: Texel> {
    pub origin: (i32, i32),   // doc-space position of pixel (0,0). INTEGER — sub-pixel
                              // offsets are baked into the content, never into the origin.
    pub width:  u16,
    pub height: u16,
    pub stride: u16,          // in texels, padded to a multiple of 8 for tail-free SIMD (FB5)
    data: Box<[T]>,
}

/// The closed set of texel types a FixedBuffer may carry.
/// u8   — dab masks, coverage, selection scratch
/// u16  — the stroke accumulation buffer (06 §2.7; mandatory, not an optimisation)
/// Rgba8 / Rgba16 — filter working buffers, smudge/mixer reservoirs, clone sampling
pub trait Texel: Copy + Default + 'static {}
impl Texel for u8 {}
impl Texel for u16 {}
impl Texel for Rgba8 {}
impl Texel for Rgba16 {}
```

**How it relates to the tile store.** A `FixedBuffer` is *not* a `TileStore` and is not a degenerate one:

| | `TileStore` (§5.2) | `FixedBuffer` |
|---|---|---|
| Layout | sparse, tiled at `tileSize` | flat, contiguous, one allocation |
| Lifetime | the document's | one core call; never across frames |
| Sharing | `Arc<TileData>`, COW via `Arc::make_mut` (§5.3) | none — never refcounted, never COW (FB3) |
| Bounds | may be canvas-sized or larger | bounded, dab-sized (FB1) |
| Cache | charged to `TileCache` (§5.5) | charged to the per-worker pool (FB2), not to the tile budget |
| Scratch | evictable to `ScratchStore` (§5.6) | never paged; it is already scratch |
| Serialization | written to `.psy` (§9) | never serialized |

The one-way relationship is that a `FixedBuffer` is **blitted into** tiles to become persistent — `TileStore::write` on each touched coordinate, which is where the COW clone of §5.3 is paid, once per dirty tile per stroke rather than once per dab. Nothing in the model ever holds a reference to a `FixedBuffer`; if it needs to survive, it has already been blitted.

**TypeScript sees nothing.** FB4 forbids a `FixedBuffer` from crossing the wasm/JS boundary — it exists inside one core call, which is Spine Rule 3 applied to the smallest object we have. So there is no TS pixel-carrying type, exactly as there is none for `TileData` (§5.2). The only thing TS may observe is aggregate pool occupancy, for the memory HUD:

```ts
/** Diagnostics only. Aggregate over a worker's FixedBuffer pool (FB2). No pixels. */
export interface FixedBufferPoolStats {
  readonly workerId: number;
  /** Live buffers currently checked out of the pool. */
  readonly liveCount: number;
  /** Bytes held by the pool, including recycled buffers not currently checked out. */
  readonly pooledBytes: number;
  /** Largest single buffer the pool will hand out: 16 MiB desktop, 4 MiB iPad (FB1). */
  readonly ceilingBytes: number;
}
```

**[INFERRED]** — `06` §1.9 defines the Rust type and FB1–FB5 but names no TS surface; `FixedBufferPoolStats` is this document's addition so that the memory HUD can account for pool bytes alongside `TileStoreHandle.presentTileCount` (§5.2). It carries no pixels and therefore does not weaken FB4.

---

## 6. Color model

### 6.1 Modes, depths, spaces

```ts
export type ColorMode =
  | 'bitmap'        // 1 bit, PSD 0
  | 'grayscale'     // PSD 1
  | 'indexed'       // PSD 2, 768-byte planar palette
  | 'rgb'           // PSD 3
  | 'cmyk'          // PSD 4, values stored INVERTED (0 = full ink)
  | 'multichannel'  // PSD 7
  | 'duotone'       // PSD 8, spec block undocumented — preserve verbatim
  | 'lab';          // PSD 9

export type BitDepth = 8 | 16 | 32;

export interface ColorSpace {
  readonly id: ColorSpaceId;
  /** Human name for the UI. */
  readonly name: string;
  /** Transfer function used for encoding. Blending happens in ENCODED values (C8). */
  readonly transfer: 'srgb' | 'gamma22' | 'gamma18' | 'linear' | 'labL' | 'rec1886';
  /** Primaries + white point, or 'icc' when only the profile defines it. */
  readonly primaries: 'srgb' | 'displayP3' | 'adobeRgb' | 'proPhoto' | 'icc';
  /** Raw ICC bytes when this space came from a profile. */
  readonly icc?: BlobRef;
}

export type ColorSpaceId = Brand<string, 'ColorSpaceId'>;

/** A colour value in the document's space. Tagged so mode changes are explicit. */
export type Color =
  | { readonly m: 'rgb';  readonly r: number; readonly g: number; readonly b: number }  // 0..1
  | { readonly m: 'gray'; readonly v: number }                                           // 0..1
  | { readonly m: 'cmyk'; readonly c: number; readonly m_: number;
      readonly y: number; readonly k: number }                                           // 0..1
  | { readonly m: 'lab';  readonly l: number; readonly a: number; readonly b: number }   // L 0..100, a/b -128..127
  | { readonly m: 'index'; readonly i: number }                                          // 0..255
  | { readonly m: 'spot'; readonly channel: ChannelId; readonly tint: number };          // 0..1

export interface RgbTriple { readonly r: number; readonly g: number; readonly b: number } // 0..255
```

`Color` components are normalised floats, not bytes, even at 8-bit storage — the model is the authoring representation, and quantising a picker value to 8 bits on the way in is lossy for no reason.

### 6.2 Storage format vs compositing format

Spine ADR-010 and §3 fix this and it is worth stating in one place because it is the most-violated invariant in raster editors:

| | Storage (this document) | Compositing (`05`) |
|---|---|---|
| Alpha | **Straight** (non-premultiplied) | **Premultiplied** in GPU textures |
| Numeric | U8 / U16 / F32 per `BitDepth` | **Depth-dependent** — see below |
| Space | Document working space, **gamma-encoded** | Same space, still gamma-encoded (C8) |
| Conversion | — | Explicit, at the upload/download boundary, documented per call site |

**The compositing render target is chosen by document bit depth**, per Spine **A6 / ADR-026** — it is *not* a flat RGBA16F:

| `Document.bitDepth` | Storage | Compositing render target |
|---|---|---|
| 8 | U8 | **RGBA16F** |
| 16 | U16 | **RGBA32F** |
| 32 | F32 | **RGBA32F** |

The reason is measured, not assumed: [`05-Compositing-and-Rendering.md` §13.3](05-Compositing-and-Rendering.md) shows that one f16 ULP near white spans **~32–64 sixteen-bit levels**, so a 16-bit document composited through an RGBA16F target silently truncates to roughly 11 effective bits **at every group boundary**, and the error compounds through a deep layer tree. A6 supersedes the flat "RGBA16F on GPU" line in Spine §3 and ratifies OQ-05-14. This bears on the model only at the edges — `BitDepth` is a document field (§6.1) and it is what the renderer reads to choose the format — but it is stated here because §6.2 is where the storage/compositing split is defined, and a reader who takes "RGBA16F" from this table alone would ship the defect.

Two supporting facts, both from [R3 §3.2–3.3](../research/R3-blend-modes-compositing.md):

- **Blending must use straight colour.** W3C is explicit: *"The blending calculations must not use pre-multiplied color values."* `B()` is nonlinear in every mode except Normal.
- **8-bit premultiplied storage is lossy at low alpha** — at α = 1/255 you retain barely 1 bit of colour, with a worst-case round-trip error of 127 8-bit levels. Storing straight alpha in the model is therefore not a stylistic choice; at `BitDepth.U8` it is the only correct one.

And C8/ADR-009: **blending happens in the document's working space, gamma-encoded, by default.** Photoshop blends encoded values; "correct" linear-light blending will not match it ([R3 §7.1](../research/R3-blend-modes-compositing.md)). The model therefore stores encoded values and carries no linearisation flag on tiles. A future "blend at gamma 1.0" option is a *renderer* setting that linearises explicitly in-shader, never a storage change.

### 6.3 Support matrix by phase

Per Spine §3 (bit depths: 8 v1, 16 v2, 32 v3; colour spaces: sRGB + Display P3 first) and Spine **A5 / ADR-014** for CMYK.

| Mode \ Depth | 8-bit | 16-bit | 32-bit |
|---|---|---|---|
| RGB | **v1 full** | v2 full | v3 full |
| Grayscale | v1 full | v2 full | v3 full |
| Indexed | v1 read + preserve; edits promote to RGB | — | — |
| Bitmap | v1 read + preserve; edits promote to Grayscale | — | — |
| CMYK | **Phase 4 read** (import → preserve, composite via conversion to RGB); until then, converted to RGB on import | **Phase 4 read** | — |
| Lab | v3 read-only | v3 read-only | — |
| Duotone | any: **preserve verbatim**, edit as Grayscale | | |
| Multichannel | any: preserve channels, no editing | | |

Notes bearing on the model rather than the codec:

- **Indexed** needs `Document.palette` to survive even when we internally composite in RGB; PSD carries it as exactly 768 planar bytes and `ag-psd` throws on any other length ([R2 §1.2](../research/R2-psd-format-agpsd.md)).
- **CMYK read lands in Phase 4, and it is not free.** Spine **A5 / ADR-014**: `ag-psd`'s CMYK decode branch exists but is unreachable behind a header check, so the library **throws** on CMYK ([R2 §5.3](../research/R2-psd-format-agpsd.md)). Phase 4 CMYK read is therefore explicitly scoped as *"patch or fork `ag-psd`"*, not as "turn on a flag". CMYK **write** and CMYK **editing** stay out of scope through v2. In the interim a CMYK PSD is **converted to RGB on import** and the document carries a clear, non-dismissable **provenance note** saying so, so the user is never misled about what they are editing. The `'cmyk'` `ColorMode` and the `Color.m === 'cmyk'` variant exist in the model from v1 regardless — they are needed to *describe* a converted document's origin and to keep the enum stable.
- **CMYK values are stored inverted in PSD** (0 = full ink) — a classic trap ([R2 §7.4](../research/R2-psd-format-agpsd.md)). We de-invert on import; `Color.m === 'cmyk'` components are always ink fractions where 0 = no ink.
- **Duotone's colour-mode-data block is undocumented**; the spec itself says preserve verbatim. It lives in `DocumentMeta.duotoneSpec` as a `BlobRef` and is never parsed.
- There is **no per-layer ICC profile** in PSD ([R2 §7.2](../research/R2-psd-format-agpsd.md)) and there is none in our model either. Profiles are document-level.

---

## 7. Masks

### 7.1 Four different things called "mask"

| | What it is | Where it lives | Affects effects? |
|---|---|---|---|
| **Layer transparency** | the layer's own alpha channel | the layer's tile store, channel 3 (PSD channel −1) | yes — it *generates* them |
| **Layer mask** | an independent grayscale raster, independently positioned | `LayerMask.tiles` (PSD channel −2, or −3 for the "real" mask) | per `hidesEffects` (`lmgm`) |
| **Vector mask** | a path, rasterised with anti-aliasing to a coverage value | `VectorMask.path` (PSD `vmsk`/`vsms`) | per `hidesEffects` (`vmgm`) |
| **Clipping** | the *base* layer's alpha clipping a run above it | `BlendParams.clipping` on each clipped layer | base's effects render outside the clipped content |

These are strictly multiplicative and commutative as shape factors ([R3 §6.1, §6.3](../research/R3-blend-modes-compositing.md)). Photoshop shows separate thumbnails; they collapse to one factor.

### 7.2 A mask is independently positioned and may be a different size

`LayerMask.bounds` is not `LayerBase.bounds`, and neither is derived from the other. A mask may be smaller than its layer (everything outside reads `defaultColor`), larger, or entirely disjoint. `positionRelativeToLayer` (PSD mask flags bit 0) says whether the stored rect is relative to the layer or absolute; we normalise to absolute document space on import and re-derive the flag on export. `linked` (the chain icon) is a *tool* behaviour — whether a move drags both — and does not affect rendering.

`density` and `feather` are per-mask, stored only when PSD mask-flags bit 4 is set, in the Mask Parameters sub-record: bit 0 user density (1 byte), bit 1 user feather (8-byte double), bit 2 vector density, bit 3 vector feather ([R2 §1.4](../research/R2-psd-format-agpsd.md), [R3 §6.1](../research/R3-blend-modes-compositing.md)).

### 7.3 Order of operations

For a pixel at document coordinate `p`, the layer's shape factor is:

```
  m_raw(p)   = layerMask.disabled ? 1
             : sample(layerMask.tiles, p, default = layerMask.defaultColor / 255)

  m_feather  = gaussian(m_raw, layerMask.feather)(p)          // radius in doc px; identity when 0
  m_layer    = 1 - (layerMask.density / 255) * (1 - m_feather)

  v_raw(p)   = vectorMask.disabled ? 1
             : coverage(rasterise(vectorMask.path, vectorMask.fillRule), p)
  v_raw      = vectorMask.invert ? (1 - v_raw) : v_raw
  v_feather  = gaussian(v_raw, vectorMask.feather)(p)
  v_vector   = 1 - (vectorMask.density / 255) * (1 - v_feather)

  a_pixel(p) = layer's own alpha at p                          // 0..1

  α_shape(p) = a_pixel(p) * m_layer(p) * v_vector(p)
  α_s(p)     = α_shape(p) * (fillOpacity/255) * (opacity/255) * blendIf(p) * α_clipBase(p)
```

Three things to note.

**Feather before density.** [R3 §6.1](../research/R3-blend-modes-compositing.md) marks the ordering **[UNVERIFIED]** but argues the natural order is feather first, then density, "since density is a range remap and feather is a spatial blur." We adopt that order and record it as OQ-04-05. Note the density formula's endpoints: `density = 255 → m' = m` (full effect), `density = 0 → m' = 1` (mask has no effect).

**`hidesEffects` changes *where* the factor is applied, not the factor.** With `hidesEffects = false` (PSD `lmgm`/`vmgm` = 0), the mask multiplies shape *before* effects are generated, so effects follow the masked silhouette. With `true`, the mask multiplies the composited layer+effects at the very end as a crossfade. For old files lacking the key, the mask's *link status* supplies the value: an unlinked mask behaves as 1, a linked mask as 0 ([R3 §4.5](../research/R3-blend-modes-compositing.md)). Our importer applies that fallback and then stores an explicit boolean.

**`transparencyShapesLayer` (PSD `tsly`) reroutes `a_pixel`.** When `tsly = 1` (default), the layer's own alpha feeds *shape* `f`. When `tsly = 0`, it feeds *opacity* `q` instead — "treated in the same way as fill opacity including modulating blend modes" — so effects extend to the full layer bounds instead of being clipped to the pixels. The model carries the flag; `05` implements the routing. The shape-vs-opacity distinction is also the reason the compositor must track shape separately from alpha at all: it is what makes fractional knockout expressible ([R3 §4.4](../research/R3-blend-modes-compositing.md)).

**Clipping is not a mask on the clipped layer.** `α_clipBase` above is the *base* layer's alpha — the bottom-most layer of the clipping run, the one with `clipping === false`. Its layer mask and vector mask are already folded into that alpha. A mask on a clipped layer affects only that layer, never its siblings ([R3 §5](../research/R3-blend-modes-compositing.md)).

---

## 8. Non-pixel layer data

### 8.1 Adjustment layers

All 16 types Photoshop offers as adjustment layers ([R5 §5.1](../research/R5-photoshop-features-ui.md)), which is also the 17-key set in PSD minus the obsolete PS4 `hue ` ([R2 §2.1](../research/R2-psd-format-agpsd.md)).

```ts
export type Adjustment =
  | BrightnessContrastAdj | LevelsAdj | CurvesAdj | ExposureAdj | VibranceAdj
  | HueSaturationAdj | ColorBalanceAdj | BlackAndWhiteAdj | PhotoFilterAdj
  | ChannelMixerAdj | ColorLookupAdj | InvertAdj | PosterizeAdj | ThresholdAdj
  | GradientMapAdj | SelectiveColorAdj;

/** PSD `brit`. */
export interface BrightnessContrastAdj {
  readonly type: 'brightnessContrast';
  readonly brightness: number;      // -150..150 (legacy: -100..100)
  readonly contrast: number;        // -50..100  (legacy: -100..100)
  readonly meanValue: number;       // 0..255, internal reference point
  readonly useLegacy: boolean;
  readonly labColorOnly: boolean;
}

/** PSD `levl`. One entry per channel plus index 0 = composite. */
export interface LevelsAdj {
  readonly type: 'levels';
  readonly channels: readonly LevelsChannel[];
}
export interface LevelsChannel {
  readonly channel: number;         // 0 = composite/RGB, 1..n = per channel
  readonly inputBlack: number;      // 0..253
  readonly inputWhite: number;      // 2..255, > inputBlack
  readonly gamma: number;           // 0.10..9.99
  readonly outputBlack: number;     // 0..255
  readonly outputWhite: number;     // 0..255
}

/** PSD `curv`. */
export interface CurvesAdj {
  readonly type: 'curves';
  readonly channels: readonly CurveChannel[];
}
```

**Curves needs a real spline representation.** Photoshop's curve is a set of control points plus an interpolation, and it also supports an arbitrary "pencil" mode that is a raw 256-entry map. We carry both, plus an explicit evaluation contract:

```ts
export interface CurveChannel {
  readonly channel: number;                    // 0 = composite, 1..n = per channel
  readonly mode: 'spline' | 'arbitrary';
  /**
   * Control points, REQUIRED to be strictly increasing in x, 2..19 points.
   * x = input level, y = output level, both in 0..255 regardless of BitDepth
   * (Photoshop's UI is 0-255 at every depth; we scale at evaluation).
   */
  readonly points: readonly CurvePoint[];
  /** Present only when mode === 'arbitrary'. Exactly 256 entries, 0..255. */
  readonly map?: Uint8Array;
}

export interface CurvePoint {
  readonly x: number;    // 0..255, strictly increasing across the array
  readonly y: number;    // 0..255
}
```

**Spline definition (normative).** Evaluate with a **monotone cubic Hermite** spline (Fritsch–Carlson tangent limiting) over the control points, clamped to `[0, 255]`, with linear extrapolation outside the first and last control points. Monotone Hermite is chosen over a natural cubic spline because a natural cubic through user-placed control points overshoots, producing the classic "curves adjustment creates a bright halo I did not ask for" artefact; Fritsch–Carlson cannot overshoot by construction.

**[INFERRED]** — Adobe does not publish the exact spline Photoshop uses, and R2 documents only that `curv` payloads are "same as the load file formats", i.e. small binary structs, without giving the interpolation. Monotone Hermite matches Photoshop closely but is not guaranteed bit-identical. Recorded as OQ-04-06.

**Evaluation contract.** The compositor never evaluates the spline per pixel. At bind time the adjustment produces a LUT: 256 entries at `BitDepth.U8`, 1024 entries with linear interpolation at U16, and 1024 entries with linear interpolation **plus linear extrapolation past 1.0** at F32 (extrapolation is needed because F32 documents carry out-of-range values; Photopea does the same for its 256×1 curve LUT texture, [R1 §1.4](../research/R1-photopea-gimp-krita.md)).

```ts
/** PSD `expA`. */
export interface ExposureAdj {
  readonly type: 'exposure';
  readonly exposure: number;        // -20.00..+20.00 stops
  readonly offset: number;          // -0.5000..+0.5000
  readonly gammaCorrection: number; // 0.10..9.99
}

/** PSD `vibA`. */
export interface VibranceAdj {
  readonly type: 'vibrance';
  readonly vibrance: number;        // -100..100
  readonly saturation: number;      // -100..100
}

/** PSD `hue2` (the PS5+ form; `hue ` is the obsolete PS4 form, read-only). */
export interface HueSaturationAdj {
  readonly type: 'hueSaturation';
  readonly colorize: boolean;
  /** Applied when colorize === true. */
  readonly colorization: { readonly hue: number;        // -180..180
                           readonly saturation: number; // 0..100
                           readonly lightness: number };// -100..100
  /** Master first, then the 6 colour ranges (reds, yellows, greens, cyans, blues, magentas). */
  readonly master: HueSatRange;
  readonly ranges: readonly [HueSatRange, HueSatRange, HueSatRange,
                             HueSatRange, HueSatRange, HueSatRange];
}
export interface HueSatRange {
  readonly hue: number;             // -180..180
  readonly saturation: number;      // -100..100
  readonly lightness: number;       // -100..100
  /** Four band-edge hue angles: falloffStart, rangeStart, rangeEnd, falloffEnd. 0..360. */
  readonly band?: readonly [number, number, number, number];
}

/** PSD `blnc`. */
export interface ColorBalanceAdj {
  readonly type: 'colorBalance';
  readonly shadows:    readonly [number, number, number];  // each -100..100 (C-R, M-G, Y-B)
  readonly midtones:   readonly [number, number, number];
  readonly highlights: readonly [number, number, number];
  readonly preserveLuminosity: boolean;
}

/** PSD `blwh`. */
export interface BlackAndWhiteAdj {
  readonly type: 'blackAndWhite';
  readonly reds: number;      // -200..300
  readonly yellows: number;   // -200..300
  readonly greens: number;    // -200..300
  readonly cyans: number;     // -200..300
  readonly blues: number;     // -200..300
  readonly magentas: number;  // -200..300
  readonly useTint: boolean;
  readonly tintColor: Color;
}

/** PSD `phfl`. */
export interface PhotoFilterAdj {
  readonly type: 'photoFilter';
  readonly filter: { readonly kind: 'color'; readonly color: Color }
                 | { readonly kind: 'preset'; readonly preset: string };
  readonly density: number;             // 1..100
  readonly preserveLuminosity: boolean;
}

/** PSD `mixr`. */
export interface ChannelMixerAdj {
  readonly type: 'channelMixer';
  readonly monochrome: boolean;
  /** One entry per OUTPUT channel; when monochrome, exactly one (gray). */
  readonly outputs: readonly ChannelMixerOutput[];
}
export interface ChannelMixerOutput {
  readonly channel: number;
  /** Source coefficients, one per input channel. Each -200..200 (percent). */
  readonly source: readonly number[];
  readonly constant: number;            // -200..200 percent
}

/** PSD `clrL`. */
export interface ColorLookupAdj {
  readonly type: 'colorLookup';
  readonly lut: { readonly kind: '3dlut';      readonly name: string; readonly data: BlobRef }
              | { readonly kind: 'abstract';   readonly name: string; readonly data: BlobRef }
              | { readonly kind: 'deviceLink'; readonly name: string; readonly data: BlobRef };
  readonly dither: boolean;
  readonly interpolation: 'trilinear' | 'tetrahedral';
}

/** PSD `nvrt` — zero-byte payload. */
export interface InvertAdj { readonly type: 'invert' }

/** PSD `post` — 2 bytes. */
export interface PosterizeAdj { readonly type: 'posterize'; readonly levels: number } // 2..255

/** PSD `thrs` — 2 bytes. */
export interface ThresholdAdj { readonly type: 'threshold'; readonly level: number }  // 1..255

/** PSD `grdm`. */
export interface GradientMapAdj {
  readonly type: 'gradientMap';
  readonly gradient: Gradient;
  readonly dither: boolean;
  readonly reverse: boolean;
}

/** PSD `selc`. */
export interface SelectiveColorAdj {
  readonly type: 'selectiveColor';
  readonly method: 'relative' | 'absolute';
  /** Exactly 9: reds, yellows, greens, cyans, blues, magentas, whites, neutrals, blacks. */
  readonly corrections: readonly SelectiveColorEntry[];
}
export interface SelectiveColorEntry {
  readonly cyan: number;      // -100..100 percent
  readonly magenta: number;   // -100..100
  readonly yellow: number;    // -100..100
  readonly black: number;     // -100..100
}
```

> `nvrt` has zero payload and `post`/`thrs` are two bytes each — those three are essentially free to support ([R2 §2.2](../research/R2-psd-format-agpsd.md)). Note also that **adjustment layers' channel image data is undefined in PSD** (usually all-white) — do not trust it ([R2 §1.4](../research/R2-psd-format-agpsd.md)); our importer discards it and allocates no tile store for an adjustment layer.

### 8.2 Fill layers

```ts
export type FillContent = SolidFill | GradientFill | PatternFill;

/** PSD `SoCo`. */
export interface SolidFill { readonly type: 'solid'; readonly color: Color }

/** PSD `GdFl`. */
export interface GradientFill {
  readonly type: 'gradient';
  readonly gradient: Gradient;
  readonly style: GradientStyle;
  readonly angle: number;          // degrees 0..359
  readonly scale: number;          // percent 10..150
  readonly reverse: boolean;
  readonly dither: boolean;
  readonly alignWithLayer: boolean;
  readonly offset: { readonly x: number; readonly y: number };   // percent -100..100
}

/** PSD `PtFl`. */
export interface PatternFill {
  readonly type: 'pattern';
  readonly pattern: PatternRef;
  readonly scale: number;          // percent 1..1000
  readonly angle: number;          // degrees 0..359
  readonly linkWithLayer: boolean;
  readonly offset: { readonly x: number; readonly y: number };   // px
}

export type GradientStyle = 'linear' | 'radial' | 'angle' | 'reflected' | 'diamond';
```

**The gradient model in full.** Photoshop gradients have two independent stop tracks — colour and opacity — each with a midpoint between consecutive stops, plus a separate noise variant.

```ts
export type Gradient = SolidGradient | NoiseGradient;

export interface SolidGradient {
  readonly kind: 'solid';
  readonly name?: string;
  /** Overall interpolation smoothness. 0..4096 in PSD units; 4096 = 100%. */
  readonly smoothness: number;
  readonly colorStops: readonly GradientColorStop[];      // >= 2, sorted by location
  readonly opacityStops: readonly GradientOpacityStop[];  // >= 2, sorted by location
}

export interface GradientColorStop {
  /** Position along the gradient. 0..4096 (PSD units); 0 = start, 4096 = end. */
  readonly location: number;
  /** Position of the interpolation midpoint between THIS stop and the next. 0..100 percent,
   *  50 = geometric middle. Ignored on the last stop. */
  readonly midpoint: number;
  readonly color: Color;
  /** 'user' = explicit colour; the others follow the current fg/bg colour live. */
  readonly colorSource: 'user' | 'foreground' | 'background';
}

export interface GradientOpacityStop {
  readonly location: number;    // 0..4096
  readonly midpoint: number;    // 0..100
  readonly opacity: number;     // 0..255
}

/** Photoshop's "Noise" gradient type: randomised bands within per-channel ranges. */
export interface NoiseGradient {
  readonly kind: 'noise';
  readonly name?: string;
  readonly roughness: number;            // 0..4096 (0..100%)
  readonly colorModel: 'rgb' | 'hsb' | 'lab';
  readonly randomSeed: number;           // u32
  readonly showTransparency: boolean;
  readonly restrictColors: boolean;
  /** Per-channel min/max, one pair per channel of `colorModel`, each 0..1. */
  readonly minimum: readonly number[];
  readonly maximum: readonly number[];
}
```

Interpolation between two colour stops at parameter `t ∈ [0,1]` with midpoint `m ∈ (0,100)`:

```
t' = (t <= m/100) ? 0.5 * t / (m/100)
                  : 0.5 + 0.5 * (t - m/100) / (1 - m/100)
C  = lerp(C_i, C_{i+1}, t')
```

i.e. the midpoint remaps the parameter so that 50% of the colour transition has happened at the midpoint's position. Opacity stops use the same remap independently. **[UNVERIFIED]** — the 0..4096 location range and 0..100 midpoint range are the descriptor conventions used by PSD gradient descriptors inside `GdFl` and `lfx2`; R2 documents the containing blocks but not these field ranges. If measurement disagrees, the model's ranges change and the importer scales.

### 8.3 Shape layers

A shape layer in PSD is a fill block (`SoCo`/`GdFl`/`PtFl`) **plus** a vector mask (`vmsk`/`vsms`); missing either yields a blank layer ([R2 §2.2](../research/R2-psd-format-agpsd.md)). Our model makes the path a first-class field of `ShapeLayer` and synthesises the vector mask on export.

```ts
export interface ShapeStroke {
  readonly enabled: boolean;
  /** PSD `vscg` — the fill INSIDE the stroke. */
  readonly content: FillContent;
  readonly width: number;                   // document px, > 0
  readonly alignment: 'inside' | 'center' | 'outside';
  readonly cap: 'butt' | 'round' | 'square';
  readonly join: 'miter' | 'round' | 'bevel';
  readonly miterLimit: number;              // >= 1, default 100 (Photoshop's unit is %)
  /** Dash pattern in MULTIPLES OF STROKE WIDTH, Photoshop's convention. Empty = solid. */
  readonly dashPattern: readonly number[];
  readonly dashOffset: number;              // same units, >= 0
  readonly blendMode: BlendMode;
  readonly opacity: number;                 // 0..255
  readonly scaleLock: boolean;
  readonly strokeAdjust: boolean;
}

/** PSD `vogk` vector origination data — live, re-editable shape parameters. */
export type LiveShape =
  | { readonly type: 'rect'; readonly rect: DocRectF;
      /** Per-corner radii, clockwise from top-left. Document px, >= 0. */
      readonly radii: readonly [number, number, number, number];
      readonly radiiLinked: boolean }
  | { readonly type: 'ellipse'; readonly rect: DocRectF }
  | { readonly type: 'line'; readonly from: DocPoint; readonly to: DocPoint;
      readonly arrowStart: boolean; readonly arrowEnd: boolean }
  | { readonly type: 'polygon'; readonly center: DocPoint; readonly radius: number;
      readonly sides: number;                     // integer >= 3
      readonly cornerRadius: number;              // px >= 0
      readonly star: boolean;
      /** Star inset, percent 1..100. Ignored when star === false. */
      readonly starInset: number;
      readonly angle: number }                    // degrees
  | { readonly type: 'custom'; readonly presetName: string };
```

The `vogk` block is Tier B in [R2 §2.2](../research/R2-psd-format-agpsd.md) — "preserve opaquely, don't parse". We parse it when we can and preserve the original block in `unknownData` regardless, so a shape whose live parameters we mis-model still exports byte-identically as long as the user did not edit them.

### 8.4 Text layers — an honest treatment

**Position, stated plainly: our `TextData` is authoritative for rendering; Adobe's Engine Data is preserved as an opaque blob and is authoritative for round-trip.**

The reason is in [R2 §4.4](../research/R2-psd-format-agpsd.md), and it is not a matter of effort:

> **Rendering faithfully: effectively impossible in open source.** The `Rendered` sub-dictionary contains Photoshop's *output* — composed line boxes, glyph runs, positions. Reproducing that requires Adobe's line-breaking composer (Every-line vs Single-line composer), its OpenType feature application, kinsoku/burasagari CJK rules, faux bold/italic synthesis, and its specific hinting. **What open-source parsers do: nothing.**

`psd-tools` states plainly that font rendering is not supported and type layers cannot be edited. `psd.js` reads metadata only. `ag-psd` decodes and re-encodes but does not redraw, offering instead `invalidateTextLayers: true`, which makes **Photoshop itself** redraw on open. R2's recommendation is explicit: *"treat EngineData as opaque for round-trip, decode a shallow read-only view for display, and never attempt to author it from scratch."* We follow it exactly.

```ts
export interface TextData {
  /** The character stream. LF-separated paragraphs. Authoritative for editing. */
  readonly text: string;
  /** Style runs. Must tile `text` exactly: sum(length) === text.length. */
  readonly styleRuns: readonly StyleRun[];
  /** Paragraph runs. Must also tile `text` exactly. */
  readonly paragraphRuns: readonly ParagraphRun[];

  /** Point text vs paragraph (box) text. */
  readonly shape: { readonly kind: 'point'; readonly anchor: DocPoint }
                | { readonly kind: 'box'; readonly box: DocRectF }
                | { readonly kind: 'onPath'; readonly path: PathData;
                    readonly startOffset: number; readonly side: 'left' | 'right' };

  /** PSD `TySh` carries 6 doubles: xx, xy, yx, yy, tx, ty. Applied to the laid-out text. */
  readonly transform: Matrix2D;
  readonly orientation: 'horizontal' | 'vertical';
  readonly antiAlias: 'none' | 'sharp' | 'crisp' | 'strong' | 'smooth';
  readonly warp?: TextWarp;

  /**
   * OPAQUE. Adobe Engine Data, byte-for-byte as read. Re-emitted unchanged unless
   * `text` or a run changed, in which case `engineDataStale` is set and the exporter
   * marks the layer for Photoshop-side redraw. NEVER parsed for rendering.
   */
  readonly engineData?: BlobRef;
  readonly engineDataStale?: boolean;

  readonly unknownData?: UnknownData;
}

export interface Matrix2D {
  readonly xx: number; readonly xy: number;
  readonly yx: number; readonly yy: number;
  readonly tx: number; readonly ty: number;
}

export interface StyleRun {
  readonly length: number;              // characters, >= 1
  readonly style: CharacterStyle;
}

export interface CharacterStyle {
  readonly fontFamily: string;
  readonly fontPostScriptName?: string;
  readonly fontSize: number;            // document px, > 0
  readonly faux: { readonly bold: boolean; readonly italic: boolean };
  readonly autoLeading: boolean;
  readonly leading: number;             // px, > 0; ignored when autoLeading
  readonly tracking: number;            // 1/1000 em, -1000..10000
  readonly kerning: 'metrics' | 'optical' | number;   // number = manual, 1/1000 em
  readonly baselineShift: number;       // px
  readonly horizontalScale: number;     // percent, > 0, default 100
  readonly verticalScale: number;       // percent, > 0, default 100
  readonly fillColor: Color;
  readonly strokeColor?: Color;
  readonly strokeWidth?: number;        // px, >= 0
  readonly caps: 'none' | 'small' | 'all';
  readonly baseline: 'normal' | 'superscript' | 'subscript';
  readonly underline: 'none' | 'single' | 'double';
  readonly strikethrough: boolean;
  readonly ligatures: boolean;
  readonly discretionaryLigatures: boolean;
  readonly language?: string;           // BCP-47
  readonly noBreak: boolean;
}

export interface ParagraphRun {
  readonly length: number;              // characters, >= 1
  readonly style: ParagraphStyle;
}

export interface ParagraphStyle {
  readonly justification: 'left' | 'center' | 'right'
                        | 'justifyLeft' | 'justifyCenter' | 'justifyRight' | 'justifyAll';
  readonly firstLineIndent: number;     // px
  readonly startIndent: number;         // px
  readonly endIndent: number;           // px
  readonly spaceBefore: number;         // px
  readonly spaceAfter: number;          // px
  readonly autoHyphenate: boolean;
  readonly hyphenation: { readonly wordSize: number; readonly preHyphen: number;
                          readonly postHyphen: number; readonly consecutive: number;
                          readonly zone: number };
  readonly wordSpacing: readonly [number, number, number];    // min, desired, max
  readonly letterSpacing: readonly [number, number, number];
  readonly glyphSpacing: readonly [number, number, number];
  readonly autoLeadingPercent: number;  // e.g. 1.2 = 120%
  readonly hanging: boolean;
  readonly burasagari: boolean;
  readonly kinsokuOrder: number;
  readonly everyLineComposer: boolean;
}

export interface TextWarp {
  readonly style: 'none' | 'arc' | 'arcLower' | 'arcUpper' | 'arch' | 'bulge'
                | 'shellLower' | 'shellUpper' | 'flag' | 'wave' | 'fish' | 'rise'
                | 'fisheye' | 'inflate' | 'squeeze' | 'twist';
  readonly value: number;               // percent -100..100
  readonly horizontalDistortion: number;// percent -100..100
  readonly verticalDistortion: number;  // percent -100..100
  readonly rotate: boolean;             // horizontal vs vertical warp axis
}
```

The field names above deliberately mirror Engine Data's `StyleSheet` and `ParagraphSheet` property names (`FauxBold`, `AutoLeading`, `Tracking`, `BaselineShift`, `HorizontalScale`, `Hanging`, `Burasagari`, `KinsokuOrder`, `EveryLineComposer`, `WordSpacing`, `LetterSpacing`, `GlyphSpacing` — see the excerpt in [R2 §4.2](../research/R2-psd-format-agpsd.md)) so that the shallow decode is a rename rather than a semantic translation. That keeps the lossy step small and auditable.

**The staleness rule.** If nothing in `TextData` changed since import, we re-emit `engineData` byte-for-byte and the round trip is lossless. If anything changed, `engineDataStale = true` and the PSD exporter writes correct descriptor metadata and sets the equivalent of `invalidateTextLayers`, delegating redraw to Photoshop with its "Update text layers?" prompt. Editing Engine Data in place is possible in principle — you must fix `ParagraphRun`/`StyleRun` lengths to sum to the new character count, match Photoshop's `toFixed(5)`-then-strip float formatting, and hoist keys 98/99 to the front of dicts ([R2 §4.4](../research/R2-psd-format-agpsd.md)) — and we do not do it, because the `Rendered` sub-tree would be wrong anyway.

There is a second, numerically-keyed Engine Data dialect used by `Txt2` in newer Photoshop, of which roughly two-thirds of the numeric keys are identified ([R2 §4.3](../research/R2-psd-format-agpsd.md)). We never parse `Txt2`; it lives in the document's `unknownData` as a `PreservedBlock`.

### 8.5 Smart objects

```ts
export interface SmartObject {
  readonly source: SmartObjectSource;
  /** The placed transform: 4 corner points, matching PSD `SoLd`'s `Trnf` (8 doubles). */
  readonly transform: readonly [DocPoint, DocPoint, DocPoint, DocPoint];
  /** Set when the placement is not affine (perspective). PSD `nonAffineTransform`. */
  readonly nonAffineTransform?: readonly [DocPoint, DocPoint, DocPoint, DocPoint];
  /** Native size of the source content in px. PSD `Sz  `. */
  readonly sourceSize: { readonly width: number; readonly height: number };
  /** Resolution the source was rasterised at. PSD `Rslt`, in ppi. */
  readonly resolution: number;
  /** PSD `Crop`. */
  readonly crop?: DocRectF;
  readonly warp?: SmartObjectWarp;
  readonly filters: SmartFilterStack;
  /** PSD `Idnt` — links the layer to its entry in the document link table. */
  readonly identifier: string;
  readonly pageNumber?: number;         // multi-page sources (PDF/AI)
  readonly comp?: string;               // selected layer comp of the source
  readonly unknownData?: UnknownData;
}

export type SmartObjectSource =
  /** Payload stored inside our document (PSD stores these in `lnk2`/`lnkD`). */
  | { readonly kind: 'embedded'; readonly blob: BlobRef; readonly fileName: string;
      readonly fileType: string; readonly childDocument?: DocumentId }
  /** External file on disk. PSD `SoLE` / linked entries in `lnk2`. */
  | { readonly kind: 'linked'; readonly path: string; readonly fileName: string;
      readonly fileType: string;
      readonly state: 'ok' | 'modified' | 'missing';
      readonly modifiedAt?: string; readonly fileSize?: number };

export interface SmartObjectWarp {
  readonly style: 'none' | 'custom' | 'quilt' | TextWarp['style'];
  readonly value: number; readonly horizontalDistortion: number;
  readonly verticalDistortion: number; readonly rotate: boolean;
  /** Mesh control points for custom/quilt warps. PSD stores these as `ObAr` object arrays. */
  readonly mesh?: readonly DocPoint[];
  readonly meshRows?: number; readonly meshCols?: number;
}
```

**Instancing.** Duplicating a smart object keeps the **same source**; editing one updates all ([R5 §7.1](../research/R5-photoshop-features-ui.md)). Our model gets this for free: two `SmartObjectLayer`s share a `BlobRef` / `DocumentId`. "New Smart Object via Copy" clones the blob and mints a new identifier.

**Embedded vs linked.** Embedded sources are self-contained and inflate the file; linked sources are external and carry modified/missing state. PSD stores both in the document-level `lnk2`/`lnk3`/`lnkD`/`lnkE` link table ([R2 §2.1](../research/R2-psd-format-agpsd.md)); `.psy` stores embedded payloads under `linked/` (§9.3).

**Smart filters.**

```ts
export interface SmartFilterStack {
  readonly enabled: boolean;
  /** Bottom-first: filters[0] applies first. Re-orderable. */
  readonly filters: readonly SmartFilter[];
  /**
   * ONE shared grayscale mask for the WHOLE stack — not one per filter.
   * This is Photoshop's actual behaviour ([R5 §7.2]).
   */
  readonly mask?: LayerMask;
}

export interface SmartFilter {
  readonly id: Brand<string, 'FilterId'>;
  readonly enabled: boolean;
  readonly filterType: string;                 // e.g. 'gaussianBlur'
  readonly params: Readonly<Record<string, unknown>>;
  /** Per-filter Blending Options: mode + opacity only ([R5 §7.2]). */
  readonly blendMode: BlendMode;
  readonly opacity: number;                    // 0..255
  readonly unknownData?: UnknownData;
}
```

> **Correction to a common assumption.** Smart filters do **not** each get their own mask. Photoshop gives the entire smart-filter stack **one shared grayscale filter mask**; per-filter controls are limited to Blending Options (Mode + Opacity) ([R5 §7.2](../research/R5-photoshop-features-ui.md)). Our model matches Photoshop rather than the more general design, because diverging here would create an export path with no PSD home. If per-filter masks are ever wanted they go on `SmartFilter` as an additive field and export into `unknownData`.

`ag-psd` supports "a basic set" of smart filters and drops anything exotic ([R2 §6.1](../research/R2-psd-format-agpsd.md)); the raw `filterFX` payload from `SoLd` is therefore always preserved in `SmartObject.unknownData` even when we parsed part of it.

---

## 9. Serialization — the native `.psy` format

### 9.1 Container: ZIP64, not a custom chunked binary

| | ZIP64 | Custom chunked binary |
|---|---|---|
| Tooling | universal — `unzip`, any language, any OS | none; two readers to write and keep in sync (Rust + TS) |
| Random access | central directory at end; O(1) per entry after one read | requires our own index chunk (i.e. we reinvent the central directory) |
| Incremental save | append entries, rewrite central directory | append chunks, rewrite index |
| Per-entry compression control | yes (STORE vs DEFLATE per entry) | yes |
| Streaming write | yes | yes |
| mmap-friendly | entries are contiguous; alignment not guaranteed | can guarantee alignment |
| Crash safety | same for both: temp file + atomic rename |
| Risk | ZIP64 edge cases in third-party readers | every bug is ours |

**Decision: ZIP64.** The custom format's only real advantage is guaranteed alignment for mmap, and we do not mmap `.psy` — tiles are read into the tile store through the same path as scratch. Everything else the custom format offers, ZIP already has, and ZIP additionally gives us a format a user can open with `unzip` when something has gone wrong, which is worth a great deal during the years before the format is trustworthy. We adopt a *chunk-like discipline inside* the archive: a fixed directory layout, one JSON manifest, everything else opaque and content-addressed.

Tile payloads are already zstd-compressed at the record level, so they are stored with **STORE** (no DEFLATE) — double-compressing costs CPU and gains nothing.

### 9.2 Layout

**The archive is the `DocTree` / `PixelStore` split, made physical (ADR-031).** `manifest.json` is the `DocTree` and contains **no pixel bytes at any depth**; `tiles/`, `blobs/` and `linked/` are the `PixelStore` and are reached only through content hashes. A metadata-only edit therefore rewrites `manifest.json` and not one tile.

```
document.psy                       ZIP64 archive
├── mimetype                       STORE, first entry, no extra field
│                                  "application/vnd.psyclone.document"
├── manifest.json                  DEFLATE  — the DocTree, no pixel bytes; see §9.3
├── history.json                   DEFLATE  — optional command log (ADR-007)
├── thumbnail.png                  STORE    — 512×512 max, for OS previews
├── tiles/                         ── the PixelStore ──
│   ├── 3f/3f9c1a…e2.tile          STORE    — content-addressed, §9.4
│   ├── 3f/3fa07b…91.tile
│   └── …                          two-hex-char sharding, ≤4096 files per directory
├── blobs/
│   ├── 7c/7c22ef…40.bin           STORE    — ICC, EXIF, XMP, Engine Data, LUTs,
│   └── …                                     preserved PSD blocks, pattern bitmaps
├── linked/
│   └── <identifier>/<fileName>    STORE    — embedded smart-object payloads
└── profiles/
    └── <colorSpaceId>.icc         STORE
```

### 9.3 Manifest schema

```jsonc
{
  "format": "psyclone-document",
  "formatVersion": { "major": 1, "minor": 0 },
  "generator": "Psyclone 1.0.0",
  "requiredCapabilities": ["tiles-v1", "layers-v1"],

  "document": {
    "id": "01J8…", "revision": 4711,
    "canvas": { "x": 0, "y": 0, "width": 6000, "height": 4000 },
    "colorMode": "rgb", "bitDepth": 8, "colorSpace": "srgb",
    "meta": { "title": "Poster", "resolution": { "h": 300, "v": 300, "unit": "ppi" },
              "globalLightAngle": 30, "globalLightAltitude": 30,
              "iccProfile": "blob:7c22ef…40", "createdAt": "2026-08-05T09:12:00Z" }
  },

  // No "tree" key. Structure and order live on each layer's `position`
  // (ADR-030); `LayerTree` (§3.1) is derived on load. Two representations of
  // one fact can diverge; one cannot.

  "layers": {
    "01J8…A": {
      "kind": "pixel", "name": "Background", "visible": true,
      "position": { "parent": null, "frac": "V" },
      "bounds": { "x": 0, "y": 0, "width": 6016, "height": 4096 },
      "tightBounds": { "x": 0, "y": 0, "width": 6000, "height": 4000 },
      "blend": { "blendMode": "norm", "opacity": 255, "fillOpacity": 255,
                 "clipping": false, "knockout": "none",
                 "blendInteriorAsGroup": false, "blendClippedAsGroup": true,
                 "transparencyShapesLayer": true,
                 "channels": { "enabled": [true, true, true] },
                 "blendIf": { "graySource": { "blackLo": 0, "blackHi": 0,
                                              "whiteLo": 255, "whiteHi": 255 },
                              "grayDest":   { "blackLo": 0, "blackHi": 0,
                                              "whiteLo": 255, "whiteHi": 255 },
                              "channels": [] },
                 "locks": { "transparency": false, "composite": false,
                            "position": true, "nesting": false } },
      "colorLabel": "none", "psdLayerId": 2,
      "tiles": "store:1"
    }
  },

  "tileStores": {
    "store:1": {
      "tileSize": 128, "depth": 8, "channelCount": 4,
      "defaultPixel": "AAAAAA==",
      "extent": { "x": 0, "y": 0, "width": 6016, "height": 4096 },
      "levels": [
        { "level": 0,
          "tiles": [
            { "col": 0, "row": 0, "blob": "3f9c1a…e2" },
            { "col": 1, "row": 0, "solid": "/wAAAP8AAAA=" }
          ] },
        { "level": 1, "tiles": [ /* … */ ] }
      ]
    }
  },

  "channels": [], "guides": [], "grid": {}, "artboards": [],
  "layerComps": [], "paths": [], "selection": null,

  "unknownData": {
    "psdImageResources": [ { "id": 1058, "name": "", "data": "blob:9a11…" } ]
  }
}
```

Rules: absent tiles are simply not listed; solid tiles carry `solid` (base64 of the 16-byte `SolidPixel`) and no blob; mip levels are written only if they were resident at save time and are otherwise regenerated on load. `manifest.json` is UTF-8, LF-terminated, and written with sorted keys so that two saves of an unchanged document produce byte-identical manifests (which makes `.psy` diffable and makes round-trip tests trivial).

Three further rules, all normative:

- **The manifest holds no pixel bytes and no arena handles.** `layers` and `tileStores` are separate top-level sections and the only path from one to the other is `TileStoreId → tileStores[id].levels[].tiles[].blob`, where `blob` is a content hash (§9.4). `LayerHandle` — index and generation — never appears (ADR-029, ADR-031, INV-41). This is checkable against the manifest schema alone, which is what INV-41 asserts.
- **Every layer carries its own `position`.** Order and group membership are read from `position`, not from any array in the file. On load, `LayerTree` is rebuilt by grouping on `position.parent` and sorting on `position.frac`.
- **Unknown keys round-trip.** Any JSON member the reader does not recognise — at any node, in any section — is captured into that node's `unknownData.psyForward` and re-emitted verbatim on save, in its original relative order. §9.5 states the version rules that make this safe; §1.2 defines the container. An old build opening a newer file must not silently destroy data, and that guarantee is tested as a property, not asserted as a promise.

### 9.4 Content-addressed tiles

Every tile payload is named by the hash of its **compressed record bytes**:

```
blobName = hex(BLAKE3-256(recordBytes))[0..32]      // 128 bits, truncated
path     = "tiles/" + blobName[0..2] + "/" + blobName + ".tile"
```

BLAKE3 is chosen for throughput (it is the fastest well-reviewed modern hash and parallelises within a single 64 KiB record — 256 KiB at RGBA32F); truncation to 128 bits keeps names short while leaving collision probability negligible for the ~10⁷ tiles a large document plus its history could plausibly contain. **[INFERRED]** — no research source dictates a hash; this is an engineering choice, recorded as OQ-04-10.

Deduplication falls out for free and pays three times over:

1. **Across layers** — a duplicated layer's tiles hash identically, so the archive stores them once even though the tile store has two entries.
2. **Across history** — an undo snapshot that shares 99% of a layer's tiles writes 1% of the bytes.
3. **Within a layer** — large flat regions that did not compact to `Solid` (because they carry noise below the compaction threshold) still frequently repeat.

The writer maintains a `HashSet<BlobName>` during save and skips any entry already written.

### 9.5 Versioning and forward compatibility

`formatVersion` is `{ major, minor }`. The rules are exhaustive and enforced:

| Situation | Reader behaviour |
|---|---|
| `major` > ours | **Refuse to open.** Offer "open a copy read-only" only if `requiredCapabilities` is fully satisfied, which it will not be. |
| `major` == ours, `minor` > ours | **Open normally.** Every JSON object the reader does not recognise is captured into that node's `unknownData.psyForward` and re-emitted verbatim on save. Save-in-place is allowed; the writer emits the *higher* `minor` back so the newer build still recognises its own data. |
| `major` == ours, `minor` <= ours | Open normally; on save, emit our `minor`. |
| `requiredCapabilities` contains an unknown token | Open **read-only**. Save-As is allowed (with a warning that the unknown capability's data is preserved but not editable); save-in-place is blocked. |

`major` is bumped only for a change that makes old readers produce *wrong* results (e.g. a change in tile record layout or in the meaning of an existing field). Adding a field, a layer kind, an adjustment type, or a new `requiredCapabilities` token bumps `minor`.

**The unknown-data guarantee, stated as a testable property:**

> For any `.psy` or `.psd` file `F` that Psyclone can open, `save(open(F))` preserves every byte of every `PreservedBlock`, `PreservedResource`, `psyForward` value, and opaque `BlobRef` payload in `F`, in the same relative order, regardless of whether Psyclone models the data those bytes represent.

`10-Testing-Strategy.md` owns the corpus that proves this. Note that this is a guarantee about *preserved* data, not about byte-exactness of the whole file: even a perfect semantic round trip will not be byte-identical for PSD, because padding, descriptor field ordering, float formatting and Pascal-string padding all vary ([R2 §6.1](../research/R2-psd-format-agpsd.md)).

---

## 10. Invariants & validation

Numbered, stable, and referenced by test names. Each is checkable in O(n) or better over the document.

**Structure**

- **INV-01** — Every `LayerId` appearing in `tree.roots`, `tree.children` or `tree.parent` exists as a key in `document.layers`.
- **INV-02** — Every key of `document.layers` appears exactly once in the union of `tree.roots` and all `tree.children` values. No orphans, no duplicates.
- **INV-03** — `tree.children` has a key only for layers whose `kind === 'group'`.
- **INV-04** — `tree.parent[c] === g` ⟺ `c ∈ tree.children[g]`. The two maps are mutually consistent.
- **INV-05** — A layer in `tree.roots` has no entry in `tree.parent`.
- **INV-06** — The parent relation is acyclic: following `tree.parent` from any layer reaches a root in ≤ depth steps.
- **INV-07** — Nesting depth ≤ 256. (PSD needs `lsdk` beyond ~6 levels; 256 is our own guard against pathological files.)
- **INV-08** — Group open/close dividers balance on PSD export: emitting the tree produces exactly one `lsct` type 1|2 marker and one `lsct` type 3 sentinel per group, correctly nested.

**Blend and clipping**

- **INV-09** — `opacity` and `fillOpacity` ∈ `[0, 255]`, integers.
- **INV-10** — `blendMode` is one of the 28 keys in §4.1, exactly 4 characters.
- **INV-11** — A layer with `clipping === true` **must have a layer below it in the same group's child list**, and the nearest such layer with `clipping === false` is its clip base. A clipping layer at index 0 of any child list is invalid.
- **INV-12** — `blendMode === 'pass'` only on `kind === 'group'`.
- **INV-13** — `GroupLayer.isolated === (blend.blendMode !== 'pass')`.
- **INV-14** — `BlendIfRange` satisfies `0 ≤ blackLo ≤ blackHi ≤ whiteLo ≤ whiteHi ≤ 255`.
- **INV-15** — `blendIf.channels.length` is 0 or equals the document's colour channel count.
- **INV-16** — `channels.enabled.length` equals the document's colour channel count.

**Geometry and tiles**

- **INV-17** — `document.canvas.x === 0 && document.canvas.y === 0`, and `width, height ≥ 1`.
- **INV-18** — Every `DocRect` has `width ≥ 0 && height ≥ 0` and integer fields.
- **INV-19** — `layer.bounds` is tile-aligned at the layer's store `tileSize`: `x % tileSize === 0`, likewise `y`, `width`, `height`.
- **INV-20** — `layer.tightBounds`, when non-null, is contained in `layer.bounds`.
- **INV-21** — **A mask's tile store bounds must be integral and tile-aligned**, exactly as INV-19, and independently of the layer's bounds.
- **INV-22** — `mask.density ∈ [0, 255]`, integer; `mask.feather ≥ 0`, finite.
- **INV-23** — `mask.defaultColor` is exactly 0 or 255.
- **INV-24** — For every `TileStore`, `extent` equals the tile-aligned union of all present tile coordinates at level 0, or the empty rect when there are none.
- **INV-25** — A `TileData` payload length is exactly `tileSize² × channelCount × bytesPerSample(depth)`.
- **INV-26** — Mip level *n* exists only if level *n−1* exists at the covering coordinate, or that coordinate is `Absent`.
- **INV-27** — On import, any single layer whose bounds exceed `MAX_IMPORT_LAYER_DIM` (default 30 000 in either axis) or whose total pixel count exceeds `MAX_IMPORT_LAYER_PIXELS` is rejected before allocation. Layer bounds are independent of document bounds and are attacker-controlled ([R2 §5.6](../research/R2-psd-format-agpsd.md)).
- **INV-28** — Total resident tile bytes ≤ cache budget + pinned bytes.
- **INV-29** — Pinned bytes ≤ 25% of the cache budget. Exceeding this is a renderer bug.

**Content**

- **INV-30** — `TextData.styleRuns` and `TextData.paragraphRuns` each have lengths summing exactly to `text.length`.
- **INV-31** — `CurveChannel.points` has 2..19 entries with strictly increasing `x`, all in `[0, 255]`.
- **INV-32** — `SolidGradient.colorStops` and `.opacityStops` each have ≥ 2 entries, sorted non-decreasing by `location`, all locations in `[0, 4096]`, all midpoints in `[0, 100]`.
- **INV-33** — `SelectiveColorAdj.corrections.length === 9`; `HueSaturationAdj.ranges.length === 6`.
- **INV-34** — `Document.palette`, when present, has exactly 256 entries, and is present iff `colorMode === 'indexed'`.
- **INV-35** — Every `BlobRef` in the document resolves in the blob store.
- **INV-36** — `LayerComp.layerStates[*].layerId` all exist in `document.layers`.
- **INV-37** — `Artboard.id` refers to a `GroupLayer` that is a root (artboards never nest, [R5 §6](../research/R5-photoshop-features-ui.md)).

**Identity and ordering** (Spine A7; ADR-029, ADR-030, ADR-031)

- **INV-38** — **Ids are well-formed and immutable.** Every `LayerId`, `DocumentId` and `HistoryEntryId` is a valid ULID, and `document.layers[k].id === k` for every key. Across any `apply → serialize → load` cycle, every surviving layer's `id` is byte-identical to what it was before. A command that changes an existing node's `id` is a defect, not a variation: duplication and copy/paste mint *new* ids because they create new nodes. Checked as an equality over the pre/post maps in tests, and as a format check at rest.
- **INV-39** — **Frac indices are unique among siblings.** For every parent `p` (including the implicit root parent `null`), the multiset `{ position.frac | position.parent === p }` contains no duplicates. Sibling render order is the byte-wise lexicographic order of those keys, and it is therefore total.
- **INV-40** — **Frac indices are canonical.** A `FracIndex` is non-empty, contains only code points `0x20`–`0x7E`, and does not end in the minimum digit `0x20` — the canonical form, without which two distinct strings could denote the same fraction and INV-39 would be unenforceable.
- **INV-41** — **The derived tree agrees with `position`, and nothing runtime-only is persisted.** `tree.parent[c] === position(c).parent` for every layer (with a root's absence from `tree.parent` matching `parent === null`), and `tree.children[g]` lists exactly the layers whose `position.parent` is `g`, in `frac` order. Additionally, no serialized `.psy` manifest contains an arena index, an arena generation, or any pixel byte — checkable against the manifest schema alone (§9.3).

### 10.1 `validateDocument()` contract

```ts
export type Severity = 'error' | 'warning';

export interface Violation {
  readonly inv: string;              // 'INV-11'
  readonly severity: Severity;
  readonly message: string;
  readonly layerId?: LayerId;
  readonly path?: string;            // JSON pointer into the manifest shape
}

export interface ValidateOptions {
  /** Stop after this many violations. Default 100. */
  readonly maxViolations?: number;
  /** Include O(n·tiles) checks (INV-24, INV-25). Default false. */
  readonly deep?: boolean;
  /** Subset of invariants to run. Default: all. */
  readonly only?: readonly string[];
}

/**
 * Pure. Never mutates. Never throws on a malformed document — it REPORTS.
 * Complexity: O(layers + guides + comps) shallow; O(layers + tiles) deep.
 *
 * Contract:
 *  - Debug builds call this after every command application and assert `errors.length === 0`.
 *  - Release builds call it after import (PSD, .psy, any codec) and on explicit user request.
 *  - Every test that constructs a Document by hand calls it in an afterEach.
 *  - It is NEVER called on a per-frame path.
 */
export function validateDocument(doc: Document, opts?: ValidateOptions): readonly Violation[];
```

```rust
impl Document {
    /// Same contract as the TS function. `debug_assert!`-gated call sites in the core.
    pub fn validate(&self, opts: &ValidateOptions) -> Vec<Violation>;

    /// Convenience for tests and debug builds.
    #[cfg(debug_assertions)]
    pub fn assert_valid(&self) {
        let v = self.validate(&ValidateOptions::deep());
        assert!(v.iter().all(|x| x.severity != Severity::Error),
                "document invariants violated: {v:#?}");
    }
}
```

Severity assignment: structural invariants (INV-01..INV-08, INV-17..INV-26, INV-30..INV-35, **INV-38..INV-41**) are `error` — the document cannot be rendered correctly. Semantic ones that a real PSD can violate (INV-11 clipping-without-a-base, INV-13 isolation mismatch, INV-15/16 channel-count mismatch, INV-36/37) are `warning` on import and `error` on documents we authored, because Photoshop does write files that violate them and refusing to open such a file is worse than rendering it approximately.

**Validating the identity and ordering invariants.** All four are O(layers) or better and run in the shallow pass:

| Invariant | Check |
|---|---|
| **INV-38** | Parse each id as a ULID; assert `layers[k].id === k`. Immutability is proved by a *test-suite* obligation rather than by a single-document check: `10-Testing-Strategy.md`'s round-trip tier asserts the id set and per-id equality across `apply → save → load`, and the command-lowering test (ADR-032, P1-37) asserts that no `Patch` produced by any command sets `id` on an existing node. |
| **INV-39** | One pass building `HashMap<Option<LayerId>, HashSet<FracIndex>>`; a failed insert is the violation, reported with both layer ids. |
| **INV-40** | Byte scan per key: non-empty, every byte in `0x20..=0x7E`, last byte `!= 0x20`. |
| **INV-41** | One pass comparing the derived `tree` against the layers' `position`, reporting the first disagreement with both readings. The "nothing runtime-only is persisted" half is a **schema** assertion over `manifest.json`, run by the `.psy` writer's own test (P1-39), not by `validateDocument()` — it is a property of the file, not of the in-memory document. |

A violation of INV-39 or INV-41 on **import** is repaired, not refused: a duplicate or missing `frac` is reassigned by a rebalance over that parent's children (ADR-030 rule 4) preserving the incoming order, and the violation is reported as a `warning`. On a document Psyclone authored it is an `error`, because we wrote it.

---

## 11. Mapping to PSD

Fidelity key: **F** = full round trip · **P** = partial, semantics preserved but not byte-exact · **O** = preserved opaquely in `unknownData`, not modelled · **L** = lost on export.

| Our field | PSD location | Fid | Note |
|---|---|---|---|
| `Document.canvas` | header width/height (note: **height precedes width**) | F | 30 000 cap; PSB to 300 000 |
| `Document.colorMode` / `bitDepth` | header colour mode / depth | F | 16/32-bit layer data lives in `Lr16`/`Lr32`, not the normal slot |
| `Document.palette` | Color Mode Data, 768 bytes **planar** | F | throws if not exactly 768 |
| `meta.duotoneSpec` | Color Mode Data (Duotone) | O | undocumented; verbatim preserve |
| `meta.resolution` | image resource 1005 ResolutionInfo | F | |
| `meta.globalLightAngle` | image resource 1037 | F | default 30 if absent |
| `meta.globalLightAltitude` | image resource 1049 | F | |
| `meta.iccProfile` | image resource 1039 | F | raw bytes; no per-layer profiles exist |
| `meta.iccUntagged` | image resource 1041 | F | |
| `meta.xmp` / `exif` / `iptc` | image resources 1060 / 1058 / 1028 | O | opaque blobs |
| `meta.sourceHadRealMergedData` | image resource 1057 `hasRealMergedData` | F | tells you whether to trust the composite |
| `Guide[]` | image resource 1032 Grid and Guides | P | our `artboardId` ownership has no PSD home |
| `LayerComp[]` (list) | image resource 1065, descriptor v16 | F | **must** be written with the `cmls` half |
| `LayerComp.layerStates` | `cmls` sub-block inside layer `shmd` | P | write one without the other and comps do nothing |
| `NamedPath[]` | image resources 2000–2997; name in 2999 | P | coords are 8.24 fixed, normalised to doc size |
| `Artboard` | `artb` (per layer), `artd`/`abdd` (document) | O | Tier B; preserve, re-emit |
| `LayerBase.name` | `luni` (authoritative) + Pascal name in the record | F | legacy Pascal name is a mojibake fallback |
| `LayerBase.visible` | layer record flags **bit 1, inverted** | F | set bit = hidden |
| `LayerBase.bounds` | layer record top/left/bottom/right | F | may be negative, may exceed the canvas |
| `LayerBase.psdLayerId` | `lyid` uint32 | F | de-dupe on collision when writing |
| `LayerBase.colorLabel` | `lclr` (index into 8 labels) | F | |
| `LayerBase.linkGroup` | image resource 1026 + `lnsr` | P | |
| `blend.blendMode` | layer record blend key (4CC) | F | also long-form in 2026 descriptors |
| `blend.opacity` | layer record opacity byte | F | 0–255 |
| `blend.fillOpacity` | `iOpa` (1 byte) | F | undocumented but universal |
| `blend.clipping` | layer record clipping byte (0 base, 1 non-base) | F | |
| `blend.locks` | `lspf` bitfield 0x01/0x02/0x04/0x08 | F | |
| `blend.knockout` | `knko` (1 byte + 3 pad) | P | encoding **[UNVERIFIED]**; raw byte kept in `unknownData` |
| `blend.blendInteriorAsGroup` | `infx` | F | |
| `blend.blendClippedAsGroup` | `clbl` | F | required for correct Color Burn |
| `blend.transparencyShapesLayer` | `tsly` | F | |
| `blend.channels` | `brst` | P | our per-channel booleans vs PSD's restriction records |
| `blend.blendIf` | Layer blending ranges | F | 4 bytes/range, split-slider halves |
| `GroupLayer` open/closed | `lsct` type 1/2 + `lsdk` when deeply nested | F | plus a type-3 sentinel per group |
| `GroupLayer.sectionSubType` | `lsct` optional 4-byte sub-type | F | |
| `GroupLayer.isolated` | *(none)* | — | derived from blend mode; nothing to write |
| `LayerMask.*` | layer mask data (40/24/4 bytes) + channel −2 | F | |
| `LayerMask.realMask` | channel −3 + "real" fields of the mask record | F | present when both a user and a vector mask exist |
| `LayerMask.density` / `feather` | Mask Parameters bits 0/1 (only if flags bit 4) | F | feather is an 8-byte double |
| `LayerMask.hidesEffects` | `lmgm` | F | fall back to link status on old files |
| `VectorMask.*` | `vmsk` / `vsms` (PSB) + `vmgm` | F | 26-byte path records, (vertical, horizontal) order |
| `VectorMask.density` / `feather` | Mask Parameters bits 2/3 | F | |
| `LayerEffects` | `lfx2` (descriptor v16) | P | `lrFX` legacy read-only; `lmfx`/`lfxs` variants preserved |
| multi-instance effects | `lfxs` | P | multi-stroke / multi-shadow |
| `PatternOverlayEffect.pattern` | `lfx2` name+ID ref + `Patt`/`Pat2`/`Pat3` | P | zip-compressed pattern definitions are **not** read |
| `effects` reference point | `fxrp` (2 doubles) | O | |
| `Adjustment` (all 16) | `brit` `levl` `curv` `expA` `vibA` `hue2` `blnc` `blwh` `phfl` `mixr` `clrL` `nvrt` `post` `thrs` `grdm` `selc` | P | payloads are "same as the load file formats"; our ranges are normalised |
| obsolete HSL | `hue ` (PS4) | P | read-only; re-emitted as `hue2` |
| `FillContent` solid/gradient/pattern | `SoCo` / `GdFl` / `PtFl` | F | presence of one makes the layer a fill layer |
| `ShapeLayer.path` | `vmsk`/`vsms` | F | |
| `ShapeStroke` | `vstk` (width, dash, caps, joins, alignment, blend mode) | P | |
| `ShapeStroke.content` | `vscg` | P | |
| `LiveShape` | `vogk` (+ `vowv`) | O→P | parsed opportunistically, always preserved verbatim |
| `TextData` (our model) | `TySh` descriptor: `Txt `, `Ornt`, `AntA`, `bounds`, `boundingBox`, `TextIndex` | P | authoritative for our rendering |
| `TextData.transform` | `TySh` 6×8-byte doubles (xx, xy, yx, yy, tx, ty) | F | |
| `TextData.warp` | `TySh` warp descriptor | P | |
| `TextData.engineData` | `EngineData` as a `tdta` blob inside the `TySh` descriptor | **F if untouched**, else L | edit ⇒ stale ⇒ delegate redraw to Photoshop |
| document text engine data | `Txt2` | O | numeric-key dialect; never parsed |
| obsolete type info | `tySh` (PS 5.0) | O | different binary layout |
| `SmartObject` | `SoLd` (`Idnt`, `placed`, `Type`, `Trnf`, `Sz  `, `Rslt`, `Crop`, `warp`/`quiltWarp`, `filterFX`) | P | |
| externally linked variant | `SoLE` | P | |
| smart-object payloads | `lnk2` / `lnk3` / `lnkD` / `lnkE` (document level) | P | embedded PSB payloads |
| `SmartFilterStack` | `filterFX` inside `SoLd`; `FMsk`/`FEid`/`FXid` | O→P | "a basic set" is all any library manages |
| pixel data | channel image data, compression 0/1/2/3 | P | we write RLE; ZIP-with-prediction read only |
| 16/32-bit layer data | `Lr16` / `Lr32` | P | not in the normal layer-info slot |
| `Channel[]` (alpha/spot) | image resources 1006/1045/1053 + `Alph` | P | |
| global layer mask | Global layer mask info; `LMsk` | O | |
| — | `shmd` (except `cmls`) | O | layer timestamps, generator settings, animation |
| — | `cinf`, `PxSc`/`PxSD`, `extn`/`extd`, `CAI `, `GenI`, `OCIO`, `CgEd`, `sn2P`, `lyvr`, `Anno` | O | Tier B: preserve, never parse |
| — | `Patt`/`Pat2`/`Pat3` (zip-compressed variants) | O | preserved as bytes; bitmaps unresolved |
| — | merged composite in section 5 | L | we regenerate it, or set `hasRealMergedData` false |

**Ours with no PSD home** (exported into `unknownData` on PSD write, or simply dropped): `Document.revision`; `TileStore` geometry (`tileSize`, mip levels — PSD has no tiling concept); `layer.tightBounds` (recomputed on import); `GroupLayer.isolated` (derived); `Guide.artboardId`; `SmartFilter.id`; `ColorLookupAdj.interpolation`; `CurveChannel.mode === 'spline'` vs Photoshop's own spline (we write control points, Photoshop re-interpolates); `.psy` `formatVersion` and `requiredCapabilities`.

**PSD fields we deliberately drop on import** (preserved as opaque blocks, not modelled): 3D layers; video/timeline layers (`tmln`, `mlst`, `mdyn` inside `shmd`, image resources 1075/4000); frame animations beyond structure; ImageReady variables and data sets (7000/7001); print flags and print style (10000, 1082/1083); slices (1050); onion skins (1078); count information (1080).

---

## 12. Open questions

| ID | Question | Why it is open | Resolution path |
|---|---|---|---|
| **OQ-04-01** | The 128×128 default is settled *provisionally* — what locks it? | **Not open on the mechanism or the direction.** Spine **A1 (revised) / ADR-013** ruled 128×128 for all depths, per-store, GPU batched over 512×512 atlas pages, and adopted this document's per-store `tileSize` design (§5.1). ADR-013's status is "Accepted, **provisional**": the default is reasoned, not measured. Krita ships 64 and GEGL 128 for CPU cache reasons ([R1 §3.1, §2.1](../research/R1-photopea-gimp-krita.md)), and neither has our GPU path. | The **Phase 1 exit criterion** in `09-Implementation-Roadmap.md`: benchmark 64/128/256 on a representative document across both the CPU and GPU paths — brush latency, filter throughput, eviction rate, atlas-page assembly cost — and lock the default with data. Because `tileSize` is per-store and persisted in `.psy`, a change is a default plus a migration note, not a rewrite. Data showing >20% at 64 or 256 reopens ADR-013 (`03` R7). |
| **OQ-04-02** | Should mip level 0 be storable at reduced bit depth for very large documents? | A 32-bit F32 document at 6000×4000 is 376 MiB per layer at level 0 (1 504 tiles × 256 KiB at the 128 default). iPad's 400 MiB budget cannot hold one such layer. | Consider a "proxy level" where levels ≥ 1 are stored at U8 regardless of document depth. Needs a correctness argument for filters that read from mips. |
| **OQ-04-03** | Do we need a `shape` accumulator separate from `alpha` in the model, or only in the compositor? | Fractional knockout provably requires shape ≠ alpha ([R3 §4.4](../research/R3-blend-modes-compositing.md)), and `tsly = 0` reroutes alpha from shape to opacity. Today the model stores only alpha and the flags. | If `05` finds it needs a stored shape channel, it becomes a second channel on the tile store. Decide before knockout ships. |
| **OQ-04-04** | Is `blendIf` a shape factor or a final crossfade? | [R3 §6.3](../research/R3-blend-modes-compositing.md) marks "affects effects?" as **[UNVERIFIED]**. | Empirical: build a test PSD with Blend If + a drop shadow, compare against Photoshop. Also test the known Adobe bug 657703 interaction with clipped layers. |
| **OQ-04-05** | Mask density before or after feather? | [R3 §6.1](../research/R3-blend-modes-compositing.md) marks the ordering **[UNVERIFIED]**; §7.3 assumes feather-then-density. | Golden-image test against Photoshop with a feathered mask at density 50. |
| **OQ-04-06** | Which spline does Photoshop's Curves use? | Not published. §8.1 specifies monotone cubic Hermite as **[INFERRED]**. | Fit: place 3–5 control points in Photoshop, export the resulting curve as an applied LUT, compare against Hermite / natural cubic / Catmull-Rom. |
| **OQ-04-07** | Are gradient stop locations really 0..4096 and midpoints 0..100? | **[UNVERIFIED]** — R2 documents `GdFl` but not these descriptor field ranges. | Read a known gradient from a reference PSD and inspect. Cheap. |
| **OQ-04-08** | How do we represent a pass-through group with a non-Normal blend mode? | PSD's `lsct` puts the folder type and the blend mode in the same slot, so the two are mutually exclusive in Photoshop; other formats permit both, and **there is no PDF representation of it either** ([R3 §4.5](../research/R3-blend-modes-compositing.md)). | Our model *can* express it (`blendMode` and `open`/`isolated` are separate fields). Decide whether to forbid it (INV-13 becomes an error) or allow it and mark it a lossy export. Currently INV-13 forbids it. |
| **OQ-04-09** | ~~Does `Document.selection` belong in the document or in session state?~~ | **Resolved 2026-08-06 by architect's ruling — ADR-034. Both, because "selection" is two things.** The **committed mask** is document data and stays in `Document.selection`: PSD fidelity requires it (*Save Selection* writes an alpha channel that persists across save/reload, and PSD fidelity is the market wedge, [`00` §4](00-Vision-and-Scope.md)); it is a mask, so the document gives it COW, the LRU budget, scratch paging and `.psy` serialization for free ([R1 §5](../research/R1-photopea-gimp-krita.md) recommendation 5); *Deselect* is undoable in Photoshop, so it must participate in history; and [R7 §4.1 item 4](../research/R7-collaborative-design-tools.md)'s rule is written for a multi-participant document — a Phase 7 concern whose change is *additive* (per-participant, author-keyed). The **in-progress selection** is ephemeral and never enters the document or undo. The asymmetry broke the tie: moving the mask out later is cheaper than moving it in. | Closed, jointly with `03` **OQ-03-15**. §1.3 and §3.2 carry the split; `03` §7 carries the ephemeral-state rule; `06` §3.1 carries the commit boundary; ADR-034 carries the reasoning. |
| **OQ-04-10** | BLAKE3-128 for content addressing — right choice, right truncation? | **[INFERRED]**; no research source dictates a hash. | Measure hash throughput against tile compression throughput; if hashing is >10% of save time, consider hashing the *uncompressed* payload instead and caching the hash on `TileData`. |
| **OQ-04-11** | LZ4 for Node scratch and zstd-1 for OPFS — do the crossover assumptions hold? | The throughput table in §5.6 is **[INFERRED]** from published library figures, not measured on our data or on Safari's OPFS. | Measure on real tiles: photographic, flat-art, and mask-heavy corpora, on Windows NVMe, macOS, and iPad Safari. |
| **OQ-04-12** | Should smart filters get per-filter masks as an extension? | Photoshop gives the stack **one** shared mask ([R5 §7.2](../research/R5-photoshop-features-ui.md)); a per-filter design is more general but has no PSD home. | Ship stack-level only. Revisit if user research demands it; the field is additive. |
| **OQ-04-13** | ~~Does the arena's generation counter need to survive serialization?~~ | **Resolved 2026-08-06 — no, and the question is closed at its root.** The generation counter never needs to survive serialization because **nothing outside the process ever holds an arena handle**. Spine **A7 item 1 / ADR-029** makes the ULID the authoritative `LayerId` in both languages and demotes `LayerHandle { index, generation }` to a runtime accelerator resolved through `HashMap<LayerId, LayerHandle>` — barred from `.psy`, the plugin API, the undo log, the change feed and every other reference that outlives the process (§2.3, §3.5, INV-41). This generalises `03` §9.6's history-only ruling, which had answered the same question for one consumer; that ruling stands unchanged and is now an instance of the general rule. | Closed. `04` §2.3 and §3.5 carry the types; INV-38 and INV-41 carry the checks; `03` §9.2 carries the history shape. |
