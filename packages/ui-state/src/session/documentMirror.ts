/**
 * Document mirror — UI read-model of the layer tree (**P2-02**).
 *
 * ADR-016 / Rule 2: **no pixels, no ArrayBuffer, no core handles**. Only
 * structure and property fields for panels.
 */

export type MirrorLayerId = string;

export interface MirrorLayer {
  readonly id: MirrorLayerId;
  readonly name: string;
  readonly visible: boolean;
  readonly locked: boolean;
  readonly kind: 'pixel' | 'group' | 'adjustment' | 'fill';
  readonly opacity: number;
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
};

let _seq = 1;
function nextId(prefix: string): string {
  return `${prefix}-${_seq++}-${Date.now().toString(36)}`;
}

/** Demo document for shell development before core wire-up. */
export function demoMirror(): DocumentMirror {
  const bg: MirrorLayer = {
    id: 'L-bg',
    name: 'Background',
    visible: true,
    locked: true,
    kind: 'pixel',
    opacity: 255,
    blendMode: 'norm',
    clipping: false,
    parent: null,
    colorLabel: 0,
    previewColor: '#e8e8e8',
  };
  const sky: MirrorLayer = {
    id: 'L-sky',
    name: 'Sky',
    visible: true,
    locked: false,
    kind: 'pixel',
    opacity: 200,
    blendMode: 'norm',
    clipping: false,
    parent: null,
    colorLabel: 0,
    previewColor: '#6ba3d6',
  };
  return {
    documentId: 'demo',
    title: 'Untitled-1',
    width: 800,
    height: 600,
    roots: ['L-bg', 'L-sky'],
    layers: { 'L-bg': bg, 'L-sky': sky },
    activeLayerId: 'L-sky',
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

/** One structure-only layer row when opening a PSD (preserves blend/opacity/visible). */
export interface MirrorIngestLayer {
  readonly name: string;
  readonly blendMode?: string;
  readonly opacity?: number;
  readonly visible?: boolean;
  readonly clipping?: boolean;
}

export function mirrorFromPsdIngest(info: {
  title: string;
  width: number;
  height: number;
  /** Prefer full rows; `layerNames` kept for older call sites. */
  layers?: readonly MirrorIngestLayer[];
  layerNames?: readonly string[];
}): DocumentMirror {
  const id = nextId('doc');
  const layers: Record<string, MirrorLayer> = {};
  const roots: string[] = [];
  const colors = ['#cccccc', '#6ba3d6', '#e8a87c', '#85c1a0', '#c39bd3', '#f5b7b1'];
  const rows: MirrorIngestLayer[] =
    info.layers && info.layers.length > 0
      ? [...info.layers]
      : (info.layerNames ?? []).map((name) => ({ name }));
  rows.forEach((row, i) => {
    const lid = nextId('L');
    roots.push(lid);
    const blend = (row.blendMode ?? 'norm').padEnd(4, ' ').slice(0, 4);
    layers[lid] = {
      id: lid,
      name: row.name,
      visible: row.visible !== false,
      locked: i === 0,
      kind: 'pixel',
      opacity: Math.max(0, Math.min(255, row.opacity ?? 255)),
      blendMode: blend,
      clipping: row.clipping ?? false,
      parent: null,
      colorLabel: 0,
      previewColor: colors[i % colors.length],
    };
  });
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
    activeLayerId: roots[roots.length - 1] ?? null,
    revision: 1,
    dirty: false,
  };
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