/**
 * Document mirror — UI read-model of the layer tree (**P2-02**).
 *
 * ADR-016 / Rule 2: **no pixels, no ArrayBuffer, no core handles**. Only
 * structure and property fields for panels.
 */

export type MirrorLayerId = string;

/** Smart-filter stack entry on a smart-object layer (**P3-10** mirror). */
export interface MirrorSmartFilter {
  readonly id: string;
  readonly filterType: string;
  readonly param: number;
  readonly enabled: boolean;
}

/** Live type authoring metadata (glyphs still bake to tiles until rustybuzz path). */
/** One character style range over UTF-16 indices (**P3-15** multi-style). */
export interface MirrorTypeStyleRun {
  readonly start: number;
  readonly len: number;
  readonly family: string;
  readonly sizePx: number;
  readonly bold?: boolean;
  readonly italic?: boolean;
}

export interface MirrorTypeMeta {
  readonly text: string;
  readonly family: string;
  readonly sizePx: number;
  readonly boxW?: number;
  readonly boxH?: number;
  readonly originX: number;
  readonly originY: number;
  /**
   * Multi-style runs covering `text` (optional; missing ≡ single family/sizePx).
   * Not full EngineData grammar — Phase 4 owns that.
   */
  readonly styleRuns?: readonly MirrorTypeStyleRun[];
  /** Character / Paragraph / Warp chrome for re-edit (**P3-17/18**). Optional on older mirrors. */
  readonly leading?: number;
  readonly tracking?: number;
  readonly align?: 'left' | 'center' | 'right' | 'justify';
  readonly firstLineIndent?: number;
  readonly spaceBefore?: number;
  readonly spaceAfter?: number;
  readonly antiAlias?: 'none' | 'sharp' | 'crisp' | 'strong' | 'smooth';
  readonly allCaps?: boolean;
  readonly smallCaps?: boolean;
  readonly underline?: boolean;
  readonly strikethrough?: boolean;
  readonly baselineShift?: number;
  readonly scaleX?: number;
  readonly scaleY?: number;
  readonly leftIndent?: number;
  readonly rightIndent?: number;
  readonly fauxBold?: boolean;
  readonly fauxItalic?: boolean;
  readonly vertical?: boolean;
  readonly warpStyle?: string;
  readonly warpBend?: number;
  readonly warpDistortH?: number;
  readonly warpDistortV?: number;
  readonly fillHex?: string;
}

/** Live shape authoring metadata (geometry still bakes to tiles). */
export interface MirrorShapeMeta {
  readonly shapeKind: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly fill: boolean;
  readonly stroke: boolean;
  /** P3-13 stroke options (optional for older mirrors). */
  readonly strokeWidth?: number;
  readonly strokeCap?: 'butt' | 'round' | 'square';
  readonly strokeJoin?: 'miter' | 'round' | 'bevel';
  readonly strokeAlign?: 'center' | 'inside' | 'outside';
  readonly dash?: boolean;
  /**
   * Free path data from SVG import (**P6-12**). When set, geometry is path `d`
   * rather than parametric rect/ellipse; bounds still frame the path.
   */
  readonly pathD?: string;
}

export interface MirrorLayer {
  readonly id: MirrorLayerId;
  readonly name: string;
  readonly visible: boolean;
  readonly locked: boolean;
  /**
   * `type` / `shape` are live-authored markers with baked paint tiles underneath
   * until Rasterize (P3-31). Not separate core storage types yet.
   */
  readonly kind:
    | 'pixel'
    | 'group'
    | 'adjustment'
    | 'fill'
    | 'smartObject'
    | 'type'
    | 'shape';
  readonly opacity: number;
  /**
   * Fill opacity 0–255 (PSD). Scales layer **pixels** only; layer styles
   * remain unscaled (`05` §12.2). Default 255 when omitted.
   */
  readonly fillOpacity?: number;
  readonly blendMode: string;
  readonly clipping: boolean;
  readonly children?: readonly MirrorLayerId[];
  readonly parent: MirrorLayerId | null;
  /** Colour label 0–7 (PSD style). */
  readonly colorLabel: number;
  /**
   * UI preview colour only (not document pixels). Hex #rrggbb for canvas stand-in.
   * Real pixels live in the core / GPU path.
   */
  readonly previewColor?: string;
  /**
   * Smart-object content id (**P3-09**). Shared across instances; unique after
   * “New Smart Object via Copy”.
   */
  readonly smartObjectId?: string;
  /** Re-openable smart-filter stack — **P3-10**. */
  readonly smartFilters?: readonly MirrorSmartFilter[];
  /**
   * True when a shared smart-filter mask is retained in the paint host
   * (one mask for the whole stack — not per filter).
   */
  readonly smartFilterMask?: boolean;
  /**
   * Rendered placement of SO content (source body stays at identity).
   * Free Transform / Move update this; re-eval re-renders from source.
   */
  readonly smartPlacement?: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
    readonly rotationDeg: number;
  };
  /** Live type params when kind === 'type' (**P3-15** structure). */
  readonly typeMeta?: MirrorTypeMeta;
  /** Live shape params when kind === 'shape' (**P3-13** structure). */
  readonly shapeMeta?: MirrorShapeMeta;
  /**
   * User layer mask present in paint host (metadata only — no A8 in React).
   * Updated by Layer Mask commands.
   */
  readonly hasLayerMask?: boolean;
  /** Mask density 0..=255 when hasLayerMask. */
  readonly maskDensity?: number;
  /** Mask feather px when hasLayerMask. */
  readonly maskFeather?: number;
}

export interface DocumentMirror {
  readonly documentId: string | null;
  readonly title: string;
  readonly width: number;
  readonly height: number;
  readonly roots: readonly MirrorLayerId[];
  readonly layers: Readonly<Record<MirrorLayerId, MirrorLayer>>;
  readonly activeLayerId: MirrorLayerId | null;
  readonly revision: number;
  readonly dirty: boolean;
  /**
   * Working / assigned colour space tag (**P3-23**). Not ICC bytes.
   * `untagged` | `srgb` | `displayP3` | `adobeRgb`
   */
  readonly colorSpace?: string;
  /**
   * Working bit depth (**P5-09**). Paint host interaction may still be U8 until
   * full U16 tile stores land; tag drives A6 RT format selection and honesty.
   * `8` | `16` | `32`
   */
  readonly bitDepth?: 8 | 16 | 32;
}

export const EMPTY_MIRROR: DocumentMirror = {
  documentId: null,
  title: 'Untitled',
  width: 0,
  height: 0,
  roots: [],
  layers: {},
  activeLayerId: null,
  revision: 0,
  dirty: false,
  bitDepth: 8,
};

let _seq = 1;
function nextId(prefix: string): string {
  return `${prefix}-${_seq++}-${Date.now().toString(36)}`;
}

/**
 * Demo document for shell development — seeded into paint host on boot.
 *
 * Stack (bottom → top):
 *   Background (paper) · Sky (upper band only) · Layer 1 (empty, **active**)
 *
 * Painting on Layer 1 is always on top of Sky. Painting on Background is under
 * Sky — only visible where Sky is transparent (lower half) or if Sky is hidden.
 */
export function demoMirror(): DocumentMirror {
  const bg: MirrorLayer = {
    id: 'L-bg',
    name: 'Background',
    visible: true,
    locked: false,
    kind: 'pixel',
    opacity: 255,
    blendMode: 'norm',
    clipping: false,
    parent: null,
    colorLabel: 0,
    previewColor: '#f0eee8',
  };
  const sky: MirrorLayer = {
    id: 'L-sky',
    name: 'Sky',
    visible: true,
    locked: false,
    kind: 'pixel',
    opacity: 255,
    blendMode: 'norm',
    clipping: false,
    parent: null,
    colorLabel: 0,
    previewColor: '#6ba3d6',
  };
  const paint: MirrorLayer = {
    id: 'L-paint',
    name: 'Layer 1',
    visible: true,
    locked: false,
    kind: 'pixel',
    opacity: 255,
    blendMode: 'norm',
    clipping: false,
    parent: null,
    colorLabel: 0,
    previewColor: '#00cae3',
  };
  return {
    documentId: 'demo',
    title: 'Untitled-1',
    width: 800,
    height: 600,
    // Bottom → top: paper, sky band, empty paint layer (active).
    roots: ['L-bg', 'L-sky', 'L-paint'],
    layers: { 'L-bg': bg, 'L-sky': sky, 'L-paint': paint },
    activeLayerId: 'L-paint',
    revision: 1,
    dirty: false,
  };
}

/** Create a new blank document with a single Background layer. */
export function newDocumentMirror(
  width = 800,
  height = 600,
  title = 'Untitled',
): DocumentMirror {
  const id = nextId('doc');
  const bgId = nextId('L');
  const bg: MirrorLayer = {
    id: bgId,
    name: 'Background',
    visible: true,
    locked: true,
    kind: 'pixel',
    opacity: 255,
    blendMode: 'norm',
    clipping: false,
    parent: null,
    colorLabel: 0,
    previewColor: '#ffffff',
  };
  return {
    documentId: id,
    title,
    width,
    height,
    roots: [bgId],
    layers: { [bgId]: bg },
    activeLayerId: bgId,
    revision: 1,
    dirty: false,
  };
}

export function addPixelLayer(
  doc: DocumentMirror,
  name: string,
  previewColor: string,
): DocumentMirror {
  const id = nextId('L');
  const layer: MirrorLayer = {
    id,
    name,
    visible: true,
    locked: false,
    kind: 'pixel',
    opacity: 255,
    blendMode: 'norm',
    clipping: false,
    parent: null,
    colorLabel: 0,
    previewColor,
  };
  return {
    ...doc,
    roots: [...doc.roots, id],
    layers: { ...doc.layers, [id]: layer },
    activeLayerId: id,
    revision: doc.revision + 1,
    dirty: true,
  };
}

/**
 * Remove a layer by id (structure only). Returns null if missing/locked.
 * Used by Action play session mirror after core delete (**P6-02**).
 */
export function removeLayerById(
  doc: DocumentMirror,
  id: string,
): DocumentMirror | null {
  const layer = doc.layers[id];
  if (!layer || layer.locked) return null;
  const { [id]: _drop, ...rest } = doc.layers;
  const roots = doc.roots.filter((r) => r !== id);
  const layers = { ...rest };
  for (const key of Object.keys(layers)) {
    const L = layers[key]!;
    if (L.children?.includes(id)) {
      layers[key] = {
        ...L,
        children: L.children.filter((c) => c !== id),
      };
    }
  }
  // Promote children of a deleted group to roots (matches core delete simplicity).
  if (layer.kind === 'group' && layer.children) {
    for (const cid of layer.children) {
      const ch = layers[cid];
      if (!ch) continue;
      layers[cid] = { ...ch, parent: null };
      if (!roots.includes(cid)) roots.push(cid);
    }
  }
  const activeLayerId =
    doc.activeLayerId === id
      ? (roots[roots.length - 1] ?? Object.keys(layers)[0] ?? null)
      : doc.activeLayerId && layers[doc.activeLayerId]
        ? doc.activeLayerId
        : (roots[roots.length - 1] ?? null);
  return {
    ...doc,
    layers,
    roots,
    activeLayerId,
    revision: doc.revision + 1,
    dirty: true,
  };
}

/**
 * Structural merge-down stub (name fold + drop upper) — mirrors core
 * `layer_ops::merge_down` for session chrome after Action play.
 */
export function mergeDownLayer(
  doc: DocumentMirror,
  upperId: string,
): DocumentMirror | null {
  const roots = doc.roots;
  const i = roots.indexOf(upperId);
  if (i <= 0) return null;
  const lowerId = roots[i - 1];
  if (!lowerId) return null;
  const upper = doc.layers[upperId];
  const lower = doc.layers[lowerId];
  if (!upper || !lower || upper.locked || lower.locked) return null;
  const renamed: MirrorLayer = {
    ...lower,
    name: `${lower.name}+${upper.name}`,
  };
  const next: DocumentMirror = {
    ...doc,
    layers: { ...doc.layers, [lowerId]: renamed },
    activeLayerId: lowerId,
    revision: doc.revision + 1,
    dirty: true,
  };
  return removeLayerById(next, upperId);
}

/**
 * Swap roots order one step for Action play (`towardTop` = higher in stack =
 * later in roots array, matching moveActiveLayer 'up').
 */
export function reorderLayerInRoots(
  doc: DocumentMirror,
  layerId: string,
  towardTop: boolean,
): DocumentMirror | null {
  const roots = [...doc.roots];
  const i = roots.indexOf(layerId);
  if (i < 0) return null;
  const j = towardTop ? i + 1 : i - 1;
  if (j < 0 || j >= roots.length) return null;
  const tmp = roots[i]!;
  roots[i] = roots[j]!;
  roots[j] = tmp;
  return {
    ...doc,
    roots,
    activeLayerId: layerId,
    revision: doc.revision + 1,
    dirty: true,
  };
}

/**
 * Structure-only duplicate with optional fixed dest id (Action play destLayerId).
 */
export function duplicateLayerStructure(
  doc: DocumentMirror,
  srcId: string,
  destId?: string,
): DocumentMirror | null {
  const src = doc.layers[srcId];
  if (!src || src.kind === 'group') return null;
  if (destId && doc.layers[destId]) {
    // Idempotent: dest already present (re-play).
    return {
      ...doc,
      activeLayerId: destId,
      revision: doc.revision + 1,
      dirty: true,
    };
  }
  const id = destId && destId.length > 0 ? destId : nextId('L');
  const copy: MirrorLayer = {
    ...src,
    id,
    name: `${src.name} copy`,
    parent: null,
    children: undefined,
  };
  return {
    ...doc,
    roots: [...doc.roots, id],
    layers: { ...doc.layers, [id]: copy },
    activeLayerId: id,
    revision: doc.revision + 1,
    dirty: true,
  };
}

/**
 * Empty folder group in the mirror tree (**P3** layer structure).
 * Paint host does not store groups — UI structure only until merge.
 */
export function addGroupLayer(
  doc: DocumentMirror,
  name = 'Group',
): DocumentMirror {
  const id = nextId('G');
  const layer: MirrorLayer = {
    id,
    name,
    visible: true,
    locked: false,
    kind: 'group',
    opacity: 255,
    blendMode: 'pass',
    clipping: false,
    parent: null,
    colorLabel: 0,
    children: [],
  };
  return {
    ...doc,
    roots: [...doc.roots, id],
    layers: { ...doc.layers, [id]: layer },
    activeLayerId: id,
    revision: doc.revision + 1,
    dirty: true,
  };
}

/**
 * Nest the active layer under a new group (structure only).
 * If active is already a group, wraps it. Adversarial: no-op without active.
 */
export function groupActiveLayer(
  doc: DocumentMirror,
  groupName = 'Group',
): DocumentMirror {
  const childId = doc.activeLayerId;
  if (!childId) return doc;
  const child = doc.layers[childId];
  if (!child) return doc;
  if (child.kind === 'group') {
    // Already a group — just add empty sibling group.
    return addGroupLayer(doc, groupName);
  }
  const gid = nextId('G');
  const parentId = child.parent;
  const group: MirrorLayer = {
    id: gid,
    name: groupName,
    visible: true,
    locked: false,
    kind: 'group',
    opacity: 255,
    blendMode: 'pass',
    clipping: false,
    parent: parentId,
    colorLabel: 0,
    children: [childId],
  };
  const layers: Record<string, MirrorLayer> = {
    ...doc.layers,
    [gid]: group,
    [childId]: { ...child, parent: gid },
  };
  // Remove child from roots if it was a root; insert group.
  let roots = doc.roots.filter((r) => r !== childId);
  if (parentId === null) {
    // Place group where child was among roots.
    const at = doc.roots.indexOf(childId);
    if (at >= 0) {
      roots = [...doc.roots.slice(0, at), gid, ...doc.roots.slice(at + 1)];
    } else {
      roots = [...roots, gid];
    }
  } else {
    // Update parent group's children list.
    const par = layers[parentId];
    if (par?.kind === 'group' && par.children) {
      const kids = par.children.map((c) => (c === childId ? gid : c));
      layers[parentId] = { ...par, children: kids };
    }
  }
  return {
    ...doc,
    roots,
    layers,
    activeLayerId: gid,
    revision: doc.revision + 1,
    dirty: true,
  };
}

/** Rename a layer (mirror structure only). */
export function renameLayer(
  doc: DocumentMirror,
  id: string,
  name: string,
): DocumentMirror {
  const L = doc.layers[id];
  if (!L) return doc;
  const trimmed = name.trim();
  if (!trimmed || trimmed === L.name) return doc;
  return {
    ...doc,
    layers: {
      ...doc.layers,
      [id]: { ...L, name: trimmed },
    },
    revision: doc.revision + 1,
    dirty: true,
  };
}

/**
 * Ungroup: lift children of an active group to the group's parent/roots.
 * Empty groups are removed. Adversarial: no-op if active is not a group.
 */
export function ungroupActiveLayer(doc: DocumentMirror): DocumentMirror {
  const gid = doc.activeLayerId;
  if (!gid) return doc;
  const group = doc.layers[gid];
  if (!group || group.kind !== 'group') return doc;
  const kids = [...(group.children ?? [])];
  const parentId = group.parent;
  const layers: Record<string, MirrorLayer> = { ...doc.layers };
  delete layers[gid];

  for (const cid of kids) {
    const c = layers[cid];
    if (!c) continue;
    layers[cid] = { ...c, parent: parentId };
  }

  let roots = doc.roots.filter((r) => r !== gid);
  if (parentId === null) {
    const at = doc.roots.indexOf(gid);
    if (at >= 0) {
      roots = [
        ...doc.roots.slice(0, at),
        ...kids,
        ...doc.roots.slice(at + 1),
      ];
    } else {
      roots = [...roots, ...kids];
    }
  } else {
    const par = layers[parentId];
    if (par?.kind === 'group') {
      const oldKids = par.children ?? [];
      const nextKids: string[] = [];
      for (const c of oldKids) {
        if (c === gid) nextKids.push(...kids);
        else nextKids.push(c);
      }
      layers[parentId] = { ...par, children: nextKids };
    }
  }

  const activeLayerId =
    kids[kids.length - 1] ?? parentId ?? roots[roots.length - 1] ?? null;
  return {
    ...doc,
    roots,
    layers,
    activeLayerId,
    revision: doc.revision + 1,
    dirty: true,
  };
}

/** Toggle or set layer lock (structure). Locked layers skip remove. */
export function setLayerLocked(
  doc: DocumentMirror,
  id: string,
  locked: boolean,
): DocumentMirror {
  const L = doc.layers[id];
  if (!L || L.locked === locked) return doc;
  return {
    ...doc,
    layers: {
      ...doc.layers,
      [id]: { ...L, locked },
    },
    revision: doc.revision + 1,
    dirty: true,
  };
}

/**
 * PSD-style colour label 0–7 (0 = none).
 * Pure structure; UI paints swatch from label.
 */
export function setLayerColorLabel(
  doc: DocumentMirror,
  id: string,
  colorLabel: number,
): DocumentMirror {
  const L = doc.layers[id];
  if (!L) return doc;
  const label = Math.max(0, Math.min(7, Math.round(colorLabel)));
  if (L.colorLabel === label) return doc;
  return {
    ...doc,
    layers: {
      ...doc.layers,
      [id]: { ...L, colorLabel: label },
    },
    revision: doc.revision + 1,
    dirty: true,
  };
}

/**
 * Solo: only `soloId` is visible; other layers hidden. Groups stay visible
 * as containers (children drive paint).
 */
export function soloLayerVisibility(
  doc: DocumentMirror,
  soloId: string,
): DocumentMirror {
  if (!doc.layers[soloId]) return doc;
  const layers: Record<string, MirrorLayer> = { ...doc.layers };
  for (const id of Object.keys(layers)) {
    const L = layers[id]!;
    if (L.kind === 'group') {
      layers[id] = { ...L, visible: true };
      continue;
    }
    layers[id] = { ...L, visible: id === soloId };
  }
  return {
    ...doc,
    layers,
    activeLayerId: soloId,
    revision: doc.revision + 1,
    dirty: true,
  };
}

/** Show all layers. */
export function showAllLayers(doc: DocumentMirror): DocumentMirror {
  const layers: Record<string, MirrorLayer> = {};
  let changed = false;
  for (const id of Object.keys(doc.layers)) {
    const L = doc.layers[id]!;
    if (!L.visible) changed = true;
    layers[id] = { ...L, visible: true };
  }
  if (!changed) return doc;
  return {
    ...doc,
    layers,
    revision: doc.revision + 1,
    dirty: true,
  };
}

/** Bring active root layer to top of stack (end of roots array). */
export function bringActiveToFront(doc: DocumentMirror): DocumentMirror {
  const id = doc.activeLayerId;
  if (!id) return doc;
  const i = doc.roots.indexOf(id);
  if (i < 0 || i === doc.roots.length - 1) return doc;
  const roots = doc.roots.filter((r) => r !== id);
  roots.push(id);
  return {
    ...doc,
    roots,
    revision: doc.revision + 1,
    dirty: true,
  };
}

/** Send active root layer to bottom of stack (start of roots). */
export function sendActiveToBack(doc: DocumentMirror): DocumentMirror {
  const id = doc.activeLayerId;
  if (!id) return doc;
  const i = doc.roots.indexOf(id);
  if (i <= 0) return doc;
  const roots = doc.roots.filter((r) => r !== id);
  roots.unshift(id);
  return {
    ...doc,
    roots,
    revision: doc.revision + 1,
    dirty: true,
  };
}

/**
 * Parse "WIDTHxHEIGHT" or "W H" for Image Size / Canvas Size prompts.
 * Returns null if invalid.
 */
export function parseDimensionPair(
  raw: string,
  maxEdge = 16384,
): { width: number; height: number } | null {
  const m = raw.trim().match(/^(\d+)\s*[x×,\s]\s*(\d+)$/i);
  if (!m) return null;
  const width = Number.parseInt(m[1]!, 10);
  const height = Number.parseInt(m[2]!, 10);
  if (!Number.isFinite(width) || !Number.isFinite(height)) return null;
  if (width < 1 || height < 1 || width > maxEdge || height > maxEdge) return null;
  return { width, height };
}

/** One structure-only layer row when opening a PSD (preserves blend/opacity/visible). */
export interface MirrorIngestLayer {
  readonly name: string;
  readonly blendMode?: string;
  readonly opacity?: number;
  readonly visible?: boolean;
  readonly clipping?: boolean;
}

/**
 * Nested group/pixel tree from PSD ingest (preserves folder structure).
 * Paint host still only holds pixel layers; groups are mirror UI structure.
 */
export type MirrorIngestNode =
  | (MirrorIngestLayer & { readonly kind?: 'pixel' })
  | {
      readonly kind: 'group';
      readonly name: string;
      readonly blendMode?: string;
      readonly opacity?: number;
      readonly open?: boolean;
      readonly children: readonly MirrorIngestNode[];
    };

export function mirrorFromPsdIngest(info: {
  title: string;
  width: number;
  height: number;
  /** Nested tree from ingest (preferred). */
  tree?: readonly MirrorIngestNode[];
  /** Flat rows; `layerNames` kept for older call sites. */
  layers?: readonly MirrorIngestLayer[];
  layerNames?: readonly string[];
}): DocumentMirror {
  const id = nextId('doc');
  const layers: Record<string, MirrorLayer> = {};
  const colors = ['#cccccc', '#6ba3d6', '#e8a87c', '#85c1a0', '#c39bd3', '#f5b7b1'];
  let colorI = 0;
  let lastPixelId: string | null = null;

  const addPixel = (
    row: MirrorIngestLayer,
    parent: string | null,
  ): string => {
    const lid = nextId('L');
    const blend = (row.blendMode ?? 'norm').padEnd(4, ' ').slice(0, 4);
    layers[lid] = {
      id: lid,
      name: row.name,
      visible: row.visible !== false,
      locked: false,
      kind: 'pixel',
      opacity: Math.max(0, Math.min(255, row.opacity ?? 255)),
      blendMode: blend,
      clipping: row.clipping ?? false,
      parent,
      colorLabel: 0,
      previewColor: colors[colorI++ % colors.length],
    };
    lastPixelId = lid;
    return lid;
  };

  const addGroup = (
    name: string,
    parent: string | null,
    blendMode: string | undefined,
    opacity: number | undefined,
    childrenIds: string[],
  ): string => {
    const gid = nextId('G');
    const blend = (blendMode ?? 'pass').padEnd(4, ' ').slice(0, 4);
    layers[gid] = {
      id: gid,
      name,
      visible: true,
      locked: false,
      kind: 'group',
      opacity: Math.max(0, Math.min(255, opacity ?? 255)),
      blendMode: blend,
      clipping: false,
      parent,
      children: childrenIds,
      colorLabel: 0,
    };
    return gid;
  };

  const walk = (
    nodes: readonly MirrorIngestNode[],
    parent: string | null,
  ): string[] => {
    const ids: string[] = [];
    for (const n of nodes) {
      if (n.kind === 'group') {
        const childIds = walk(n.children, null); // parent set after group id known
        const gid = addGroup(n.name, parent, n.blendMode, n.opacity, childIds);
        // Fix parent pointers on children
        for (const cid of childIds) {
          const ch = layers[cid];
          if (ch) layers[cid] = { ...ch, parent: gid };
        }
        ids.push(gid);
      } else {
        ids.push(addPixel(n, parent));
      }
    }
    return ids;
  };

  let roots: string[];
  if (info.tree && info.tree.length > 0) {
    roots = walk(info.tree, null);
  } else {
    const rows: MirrorIngestLayer[] =
      info.layers && info.layers.length > 0
        ? [...info.layers]
        : (info.layerNames ?? []).map((name) => ({ name }));
    roots = rows.map((row) => addPixel(row, null));
  }

  if (roots.length === 0) {
    return newDocumentMirror(info.width, info.height, info.title);
  }
  return {
    documentId: id,
    title: info.title,
    width: info.width,
    height: info.height,
    roots,
    layers,
    activeLayerId: lastPixelId ?? roots[roots.length - 1] ?? null,
    revision: 1,
    dirty: false,
  };
}

/** Depth-first pixel layer ids (bottom-first within each sibling list). */
export function collectMirrorPixelIds(doc: DocumentMirror): string[] {
  const out: string[] = [];
  const walk = (ids: readonly string[]): void => {
    for (const id of ids) {
      const L = doc.layers[id];
      if (!L) continue;
      if (L.kind === 'group' && L.children) walk(L.children);
      else if (
        L.kind === 'pixel' ||
        L.kind === 'smartObject' ||
        L.kind === 'type' ||
        L.kind === 'shape'
      ) {
        out.push(id);
      }
    }
  };
  walk(doc.roots);
  return out;
}

/**
 * Build a structure-only mirror whose layer keys **are** core LayerId ULIDs
 * (P2-33 Import .psy). Brush / EnsurePaintLayer pass these through unhashed.
 */
export function mirrorFromCoreLayers(info: {
  title: string;
  width: number;
  height: number;
  /** Bottom-first paint order LayerId strings. */
  layerIds: readonly string[];
  layerNames?: readonly string[];
}): DocumentMirror {
  const id = nextId('doc');
  const layers: Record<string, MirrorLayer> = {};
  const roots: string[] = [];
  const colors = ['#cccccc', '#6ba3d6', '#e8a87c', '#85c1a0', '#c39bd3', '#f5b7b1'];
  info.layerIds.forEach((lid, i) => {
    if (!lid) return;
    roots.push(lid);
    layers[lid] = {
      id: lid,
      name: info.layerNames?.[i] ?? `Layer ${i + 1}`,
      visible: true,
      locked: i === 0,
      kind: 'pixel',
      opacity: 255,
      blendMode: 'norm',
      clipping: false,
      parent: null,
      colorLabel: 0,
      previewColor: colors[i % colors.length],
    };
  });
  return {
    documentId: id,
    title: info.title,
    width: info.width,
    height: info.height,
    roots,
    layers,
    activeLayerId: roots.length > 0 ? roots[roots.length - 1]! : null,
    revision: 1,
    dirty: false,
  };
}