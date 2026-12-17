/**
 * Artboards host session — **P6-15**.
 * Chrome + geometry only (Spine Rule 2: no pixels).
 * Mirrors core `document/artboard.rs` rules for web/host path.
 */

export type ArtboardBackground = 'transparent' | 'white' | 'black' | 'custom';

export interface ArtboardRecord {
  readonly id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  background: ArtboardBackground;
  backgroundRgba: readonly [number, number, number, number];
  rulerOriginX: number;
  rulerOriginY: number;
  presetName?: string;
  preventAutoNest: boolean;
}

export interface ArtboardRow {
  readonly id: string;
  readonly name: string;
  readonly width: number;
  readonly height: number;
  readonly background: ArtboardBackground;
  readonly presetName?: string;
  readonly preventAutoNest: boolean;
}

let nextSerial = 1;
let boards: ArtboardRecord[] = [];
let activeId: string | null = null;
/** layerId → artboardId membership (host parallel list; core dual-write via psy_artboard_op). */
let membership = new Map<string, string>();

export function listArtboards(): readonly ArtboardRow[] {
  return boards.map((b) => ({
    id: b.id,
    name: b.name,
    width: b.width,
    height: b.height,
    background: b.background,
    presetName: b.presetName,
    preventAutoNest: b.preventAutoNest,
  }));
}

export function getArtboards(): readonly ArtboardRecord[] {
  return boards.map((b) => ({
    ...b,
    backgroundRgba: [...b.backgroundRgba] as [number, number, number, number],
  }));
}

export function activeArtboardId(): string | null {
  return activeId;
}

export function setActiveArtboard(id: string | null): void {
  if (id === null) {
    activeId = null;
    return;
  }
  if (boards.some((b) => b.id === id)) activeId = id;
}

export function clearArtboardsSession(): void {
  boards = [];
  activeId = null;
  nextSerial = 1;
  membership = new Map();
}

/**
 * Seed host session from PSD `artb`/`artd` decode (**P6-15**).
 * Returns number of boards loaded.
 *
 * @param membershipByName layer name → artboard id from file nesting
 * @param nameToMirrorId host remap of layer names → mirror layer ids
 */
export function seedArtboardsFromIngest(
  rows: readonly {
    id: string;
    name: string;
    x: number;
    y: number;
    width: number;
    height: number;
    background: ArtboardBackground;
    backgroundRgba?: readonly [number, number, number, number];
    preventAutoNest?: boolean;
    presetName?: string;
  }[],
  opts?: {
    readonly membershipByName?: ReadonlyMap<string, string>;
    readonly nameToMirrorId?: ReadonlyMap<string, string>;
  },
): number {
  clearArtboardsSession();
  let maxSerial = 0;
  for (const row of rows) {
    const m = /^ab-(\d+)$/.exec(row.id);
    if (m) maxSerial = Math.max(maxSerial, Number(m[1]));
    boards.push({
      id: row.id,
      name: row.name || 'Artboard',
      x: row.x | 0,
      y: row.y | 0,
      width: Math.max(1, row.width | 0),
      height: Math.max(1, row.height | 0),
      background: row.background,
      backgroundRgba: row.backgroundRgba
        ? [
            row.backgroundRgba[0],
            row.backgroundRgba[1],
            row.backgroundRgba[2],
            row.backgroundRgba[3],
          ]
        : [255, 255, 255, 255],
      rulerOriginX: 0,
      rulerOriginY: 0,
      presetName: row.presetName,
      preventAutoNest: row.preventAutoNest ?? false,
    });
  }
  nextSerial = maxSerial + 1;
  activeId = boards[0]?.id ?? null;

  if (opts?.membershipByName) {
    for (const [layerName, boardId] of opts.membershipByName) {
      if (!boards.some((b) => b.id === boardId)) continue;
      const mirrorId = opts.nameToMirrorId?.get(layerName);
      if (mirrorId) membership.set(mirrorId, boardId);
      else membership.set(layerName, boardId); // fallback until mirror remap
    }
  }
  return boards.length;
}

/** Snapshot for PSD export (**P6-15**). */
export function getArtboardsForExport(): readonly ArtboardRecord[] {
  return getArtboards();
}

/** layerId → artboardId for export nesting. */
export function getMembershipForExport(): ReadonlyMap<string, string> {
  return new Map(membership);
}

/** Preset sizes (mockup Options bar). */
export function artboardPresetBounds(name: string): { width: number; height: number } | null {
  switch (name) {
    case 'Web 1920×1080':
    case 'Web 1920x1080':
      return { width: 1920, height: 1080 };
    case 'Web 1280×720':
    case 'Web 1280x720':
      return { width: 1280, height: 720 };
    case 'iPhone 14':
      return { width: 390, height: 844 };
    case 'iPad':
      return { width: 820, height: 1180 };
    case 'Square 1080':
      return { width: 1080, height: 1080 };
    case 'A4 @ 72ppi':
      return { width: 595, height: 842 };
    case 'Letter @ 72ppi':
      return { width: 612, height: 792 };
    default:
      return null;
  }
}

export const ARTBOARD_PRESETS = [
  'Web 1920×1080',
  'Web 1280×720',
  'iPhone 14',
  'iPad',
  'Square 1080',
  'A4 @ 72ppi',
  'Letter @ 72ppi',
] as const;

/**
 * Ensure an artboard exists with a stable id (Action play / core dual-write).
 * Idempotent: returns existing id without minting a second board.
 */
export function ensureArtboard(opts: {
  id: string;
  name?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  presetName?: string;
  background?: ArtboardBackground;
}): string {
  const id = opts.id.trim();
  if (!id) return newArtboard(opts);
  const existing = boards.find((b) => b.id === id);
  if (existing) {
    if (opts.name) existing.name = opts.name;
    if (opts.width != null) existing.width = Math.max(1, opts.width | 0);
    if (opts.height != null) existing.height = Math.max(1, opts.height | 0);
    if (opts.x != null) existing.x = opts.x | 0;
    if (opts.y != null) existing.y = opts.y | 0;
    activeId = id;
    return id;
  }
  let w = opts.width ?? 800;
  let h = opts.height ?? 600;
  if (opts.presetName) {
    const p = artboardPresetBounds(opts.presetName);
    if (p) {
      w = p.width;
      h = p.height;
    }
  }
  const m = /^ab-(\d+)$/.exec(id);
  if (m) nextSerial = Math.max(nextSerial, Number(m[1]) + 1);
  boards.push({
    id,
    name: opts.name || 'Artboard',
    x: opts.x ?? 0,
    y: opts.y ?? 0,
    width: Math.max(1, w | 0),
    height: Math.max(1, h | 0),
    background: opts.background ?? 'white',
    backgroundRgba: [255, 255, 255, 255],
    rulerOriginX: 0,
    rulerOriginY: 0,
    presetName: opts.presetName,
    preventAutoNest: false,
  });
  activeId = id;
  return id;
}

export function newArtboard(opts?: {
  id?: string;
  name?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  presetName?: string;
  background?: ArtboardBackground;
}): string {
  if (opts?.id?.trim()) {
    return ensureArtboard({
      id: opts.id.trim(),
      name: opts.name,
      x: opts.x,
      y: opts.y,
      width: opts.width,
      height: opts.height,
      presetName: opts.presetName,
      background: opts.background,
    });
  }
  const id = `ab-${nextSerial++}`;
  let w = opts?.width ?? 800;
  let h = opts?.height ?? 600;
  if (opts?.presetName) {
    const p = artboardPresetBounds(opts.presetName);
    if (p) {
      w = p.width;
      h = p.height;
    }
  }
  // Offset new boards so they don't stack perfectly.
  const offset = (boards.length % 5) * 40;
  const rec: ArtboardRecord = {
    id,
    name: opts?.name || `Artboard ${boards.length + 1}`,
    x: opts?.x ?? offset,
    y: opts?.y ?? offset,
    width: Math.max(1, Math.round(w)),
    height: Math.max(1, Math.round(h)),
    background: opts?.background ?? 'white',
    backgroundRgba: [255, 255, 255, 255],
    rulerOriginX: 0,
    rulerOriginY: 0,
    presetName: opts?.presetName,
    preventAutoNest: false,
  };
  boards.push(rec);
  activeId = id;
  return id;
}

export function deleteArtboard(id: string): boolean {
  const before = boards.length;
  boards = boards.filter((b) => b.id !== id);
  if (boards.length === before) return false;
  if (activeId === id) activeId = boards[0]?.id ?? null;
  // Drop membership for deleted board.
  for (const [lid, bid] of [...membership.entries()]) {
    if (bid === id) membership.delete(lid);
  }
  return true;
}

/** Assign layer to artboard (or clear with null). */
export function setLayerArtboardMembership(layerId: string, artboardId: string | null): void {
  if (artboardId === null) {
    membership.delete(layerId);
    return;
  }
  if (!boards.some((b) => b.id === artboardId)) return;
  membership.set(layerId, artboardId);
}

export function getLayerArtboard(layerId: string): string | null {
  return membership.get(layerId) ?? null;
}

export function listMembers(artboardId: string): readonly string[] {
  const out: string[] = [];
  for (const [lid, bid] of membership) {
    if (bid === artboardId) out.push(lid);
  }
  return out;
}

/**
 * Auto-nest membership: place layer centre into smallest board (or clear).
 * Respects preventAutoNest. Returns board id or null.
 */
export function autoNestLayer(layerId: string, centreX: number, centreY: number): string | null {
  const board = autoNestTarget(centreX, centreY);
  if (!board) {
    membership.delete(layerId);
    return null;
  }
  membership.set(layerId, board.id);
  return board.id;
}

export function renameArtboard(id: string, name: string): boolean {
  const b = boards.find((x) => x.id === id);
  if (!b) return false;
  b.name = name;
  return true;
}

export function setArtboardBounds(
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
): boolean {
  const b = boards.find((x) => x.id === id);
  if (!b || width < 1 || height < 1) return false;
  b.x = Math.round(x);
  b.y = Math.round(y);
  b.width = Math.round(width);
  b.height = Math.round(height);
  return true;
}

export function setArtboardBackground(
  id: string,
  background: ArtboardBackground,
  rgba?: readonly [number, number, number, number],
): boolean {
  const b = boards.find((x) => x.id === id);
  if (!b) return false;
  b.background = background;
  if (rgba) b.backgroundRgba = [rgba[0], rgba[1], rgba[2], rgba[3]];
  return true;
}

export function setPreventAutoNest(id: string, prevent: boolean): boolean {
  const b = boards.find((x) => x.id === id);
  if (!b) return false;
  b.preventAutoNest = prevent;
  return true;
}

/** Half-open contains. */
export function artboardContainsPoint(b: ArtboardRecord, x: number, y: number): boolean {
  return x >= b.x && y >= b.y && x < b.x + b.width && y < b.y + b.height;
}

/**
 * Auto-nest: smallest area board containing point that allows nesting.
 * Core parity with `auto_nest_target`.
 */
export function autoNestTarget(x: number, y: number): ArtboardRecord | null {
  let best: ArtboardRecord | null = null;
  let bestArea = Number.POSITIVE_INFINITY;
  for (const b of boards) {
    if (b.preventAutoNest) continue;
    if (!artboardContainsPoint(b, x, y)) continue;
    const area = b.width * b.height;
    if (area < bestArea) {
      bestArea = area;
      best = b;
    }
  }
  return best;
}

/** Artboards never nest inside artboards. */
export function artboardNestAllowed(): boolean {
  return false;
}
