/**
 * Guides / grid / snap pure math — `02` §6.4.
 * No DOM; no pixels in React state.
 */

export type GuideOrientation = 'h' | 'v';

export interface Guide {
  readonly id: string;
  readonly orientation: GuideOrientation;
  /** Document-space position (x for vertical, y for horizontal). */
  readonly position: number;
}

/** Default grid: 100 px major, 4 subdivisions (`02` §6.4). */
export const DEFAULT_GRID_SIZE = 100;
export const DEFAULT_GRID_SUBDIVISIONS = 4;

/** Snap tolerances in *device* px (spec): guides/bounds 8, grid 4. */
export const SNAP_TOLERANCE_GUIDE_DEVICE = 8;
export const SNAP_TOLERANCE_GRID_DEVICE = 4;

export function makeGuideId(): string {
  return `g-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function parseGuidePrompt(
  raw: string,
): { orientation: GuideOrientation; position: number } | null {
  const s = raw.trim().toLowerCase();
  // "v 120" | "h 50" | "vertical 120" | "120" (default vertical)
  const m = s.match(/^(h|v|horizontal|vertical)?\s*[:=]?\s*(-?\d+(?:\.\d+)?)$/i);
  if (!m) return null;
  const pos = Number(m[2]);
  if (!Number.isFinite(pos)) return null;
  const o = (m[1] ?? 'v').toLowerCase();
  const orientation: GuideOrientation =
    o.startsWith('h') ? 'h' : 'v';
  return { orientation, position: Math.round(pos) };
}

/**
 * Parse New Guide Layout prompt: `COLS ROWS [MARGIN]` or `c:3 r:2 m:20`.
 * Returns column/row counts and optional uniform margin (document px).
 */
export function parseGuideLayoutPrompt(
  raw: string,
): { cols: number; rows: number; margin: number } | null {
  const s = raw.trim().toLowerCase();
  if (!s) return null;
  const named = s.match(
    /c(?:ols?)?[=:\s]*(\d+)\s*r(?:ows?)?[=:\s]*(\d+)(?:\s*m(?:argin)?[=:\s]*(\d+))?/i,
  );
  if (named) {
    const cols = Number.parseInt(named[1]!, 10);
    const rows = Number.parseInt(named[2]!, 10);
    const margin = named[3] ? Number.parseInt(named[3]!, 10) : 0;
    if (cols < 1 || rows < 1 || cols > 32 || rows > 32) return null;
    if (!Number.isFinite(margin) || margin < 0) return null;
    return { cols, rows, margin };
  }
  const parts = s.split(/[\s,x×]+/).filter(Boolean);
  if (parts.length < 2) return null;
  const cols = Number.parseInt(parts[0]!, 10);
  const rows = Number.parseInt(parts[1]!, 10);
  const margin = parts[2] ? Number.parseInt(parts[2]!, 10) : 0;
  if (!Number.isFinite(cols) || !Number.isFinite(rows)) return null;
  if (cols < 1 || rows < 1 || cols > 32 || rows > 32) return null;
  if (!Number.isFinite(margin) || margin < 0) return null;
  return { cols, rows, margin };
}

/**
 * Build evenly spaced column/row guides inside [margin, size-margin].
 * Internal dividers only (not outer edges) — matches PS “New Guide Layout” columns/rows.
 */
export function buildGuideLayout(
  docW: number,
  docH: number,
  cols: number,
  rows: number,
  margin = 0,
): Guide[] {
  const m = Math.max(0, Math.floor(margin));
  const iw = Math.max(1, docW - 2 * m);
  const ih = Math.max(1, docH - 2 * m);
  const out: Guide[] = [];
  // Vertical dividers between columns
  for (let c = 1; c < cols; c++) {
    const x = m + Math.round((iw * c) / cols);
    out.push({
      id: makeGuideId(),
      orientation: 'v',
      position: Math.max(0, Math.min(docW, x)),
    });
  }
  for (let r = 1; r < rows; r++) {
    const y = m + Math.round((ih * r) / rows);
    out.push({
      id: makeGuideId(),
      orientation: 'h',
      position: Math.max(0, Math.min(docH, y)),
    });
  }
  // Outer margin guides when margin > 0
  if (m > 0) {
    out.push(
      { id: makeGuideId(), orientation: 'v', position: m },
      { id: makeGuideId(), orientation: 'v', position: docW - m },
      { id: makeGuideId(), orientation: 'h', position: m },
      { id: makeGuideId(), orientation: 'h', position: docH - m },
    );
  }
  return out;
}

/**
 * Hit-test a guide under a document-space point (for drag/delete).
 * @param tolDoc hit radius in document px
 */
export function hitTestGuide(
  guides: readonly Guide[],
  docX: number,
  docY: number,
  tolDoc: number,
): Guide | null {
  let best: Guide | null = null;
  let bestD = Infinity;
  for (const g of guides) {
    const d =
      g.orientation === 'v'
        ? Math.abs(docX - g.position)
        : Math.abs(docY - g.position);
    if (d <= tolDoc && d < bestD) {
      bestD = d;
      best = g;
    }
  }
  return best;
}

/**
 * Snap a document-space coordinate to nearest target within toleranceDoc.
 * @returns snapped value and which class won, or original if none.
 */
export function snapScalar(
  value: number,
  targets: readonly number[],
  toleranceDoc: number,
): { value: number; snapped: boolean; target: number | null } {
  if (targets.length === 0 || toleranceDoc < 0) {
    return { value, snapped: false, target: null };
  }
  let best = value;
  let bestDist = Infinity;
  let bestT: number | null = null;
  for (const t of targets) {
    const d = Math.abs(value - t);
    if (d < bestDist && d <= toleranceDoc + 1e-9) {
      bestDist = d;
      best = t;
      bestT = t;
    }
  }
  return {
    value: best,
    snapped: bestT !== null,
    target: bestT,
  };
}

/** Device-px tolerance → document-space tolerance at current css-per-doc scale. */
export function toleranceDocFromDevice(
  devicePx: number,
  cssPerDoc: number,
  dpr = 1,
): number {
  if (cssPerDoc <= 0) return 0;
  // device px / (css-per-doc * dpr) ≈ doc px
  return devicePx / (cssPerDoc * Math.max(dpr, 1e-6));
}

export function documentBoundTargets(
  size: number,
): readonly number[] {
  return [0, size / 2, size];
}

export function guideTargets(
  guides: readonly Guide[],
  orientation: GuideOrientation,
): number[] {
  return guides
    .filter((g) => g.orientation === orientation)
    .map((g) => g.position);
}

/** Grid line positions in document space within [0, size]. */
export function gridLinePositions(
  size: number,
  gridSize = DEFAULT_GRID_SIZE,
  subdivisions = DEFAULT_GRID_SUBDIVISIONS,
): { major: number[]; minor: number[] } {
  const major: number[] = [];
  const minor: number[] = [];
  if (gridSize < 1 || size < 1) return { major, minor };
  const sub = Math.max(1, Math.floor(subdivisions));
  const minorStep = gridSize / sub;
  for (let p = 0; p <= size + 1e-6; p += minorStep) {
    const r = Math.round(p * 1000) / 1000;
    if (r > size + 1e-6) break;
    const isMajor = Math.abs((r / gridSize) - Math.round(r / gridSize)) < 1e-6;
    if (isMajor) major.push(Math.round(r));
    else minor.push(Math.round(r));
  }
  if (!major.includes(0)) major.unshift(0);
  if (!major.includes(size) && size > 0) major.push(size);
  return { major, minor };
}

/**
 * Snap dx,dy translation so layer content edges/centre approach guides/grid/bounds.
 * For Move tool: content AABB + delta, snap edges to targets, return adjusted delta.
 */
export function layerEdgeTargets(
  rects: readonly { x: number; y: number; width: number; height: number }[],
): { x: number[]; y: number[] } {
  const x: number[] = [];
  const y: number[] = [];
  for (const r of rects) {
    if (r.width < 1 || r.height < 1) continue;
    x.push(r.x, r.x + r.width / 2, r.x + r.width);
    y.push(r.y, r.y + r.height / 2, r.y + r.height);
  }
  return { x, y };
}

/**
 * Smart-guide lines to draw after a snap (magenta alignment).
 * Returns document-space guide positions that matched moved edges.
 */
export function smartGuideLines(
  moved: { x: number; y: number; width: number; height: number },
  targetsX: readonly number[],
  targetsY: readonly number[],
  tolDoc: number,
): { vertical: number[]; horizontal: number[] } {
  const pointsX = [moved.x, moved.x + moved.width / 2, moved.x + moved.width];
  const pointsY = [moved.y, moved.y + moved.height / 2, moved.y + moved.height];
  const vertical: number[] = [];
  const horizontal: number[] = [];
  for (const p of pointsX) {
    const s = snapScalar(p, targetsX, tolDoc);
    if (s.snapped && s.target !== null && !vertical.includes(s.target)) {
      vertical.push(s.target);
    }
  }
  for (const p of pointsY) {
    const s = snapScalar(p, targetsY, tolDoc);
    if (s.snapped && s.target !== null && !horizontal.includes(s.target)) {
      horizontal.push(s.target);
    }
  }
  return { vertical, horizontal };
}

export function snapTranslateDelta(
  bounds: { x: number; y: number; width: number; height: number },
  dx: number,
  dy: number,
  opts: {
    readonly docW: number;
    readonly docH: number;
    readonly guides: readonly Guide[];
    readonly snapGuides: boolean;
    readonly snapGrid: boolean;
    readonly snapBounds: boolean;
    /** Other layer edge/centre targets (snap-to-layer). */
    readonly layerTargetsX?: readonly number[];
    readonly layerTargetsY?: readonly number[];
    readonly snapLayers?: boolean;
    readonly gridSize?: number;
    readonly toleranceGuideDoc: number;
    readonly toleranceGridDoc: number;
  },
): {
  dx: number;
  dy: number;
  snappedX: boolean;
  snappedY: boolean;
  smartV: number[];
  smartH: number[];
} {
  const nx = bounds.x + dx;
  const ny = bounds.y + dy;
  const pointsX = [nx, nx + bounds.width / 2, nx + bounds.width];
  const pointsY = [ny, ny + bounds.height / 2, ny + bounds.height];

  // Prefer guide/layer/bounds tolerance over grid when both compete (nearest wins overall).
  let bestDx = dx;
  let bestDy = dy;
  let snappedX = false;
  let snappedY = false;
  let bestDistX = Infinity;
  let bestDistY = Infinity;
  let smartV: number[] = [];
  let smartH: number[] = [];

  const primaryX: number[] = [
    ...(opts.snapBounds ? documentBoundTargets(opts.docW) : []),
    ...(opts.snapGuides ? guideTargets(opts.guides, 'v') : []),
    ...(opts.snapLayers ? (opts.layerTargetsX ?? []) : []),
  ];
  const primaryY: number[] = [
    ...(opts.snapBounds ? documentBoundTargets(opts.docH) : []),
    ...(opts.snapGuides ? guideTargets(opts.guides, 'h') : []),
    ...(opts.snapLayers ? (opts.layerTargetsY ?? []) : []),
  ];

  for (const p of pointsX) {
    const g = snapScalar(p, primaryX, opts.toleranceGuideDoc);
    if (g.snapped && g.target !== null) {
      const dist = Math.abs(p - g.target);
      if (dist < bestDistX) {
        bestDistX = dist;
        bestDx = dx + (g.target - p);
        snappedX = true;
        smartV = [g.target];
      }
    } else if (opts.snapGrid) {
      const grid = gridLinePositions(opts.docW, opts.gridSize);
      const s = snapScalar(
        p,
        [...grid.major, ...grid.minor],
        opts.toleranceGridDoc,
      );
      if (s.snapped && s.target !== null) {
        const dist = Math.abs(p - s.target);
        if (dist < bestDistX) {
          bestDistX = dist;
          bestDx = dx + (s.target - p);
          snappedX = true;
          smartV = [s.target];
        }
      }
    }
  }

  for (const p of pointsY) {
    const g = snapScalar(p, primaryY, opts.toleranceGuideDoc);
    if (g.snapped && g.target !== null) {
      const dist = Math.abs(p - g.target);
      if (dist < bestDistY) {
        bestDistY = dist;
        bestDy = dy + (g.target - p);
        snappedY = true;
        smartH = [g.target];
      }
    } else if (opts.snapGrid) {
      const grid = gridLinePositions(opts.docH, opts.gridSize);
      const s = snapScalar(
        p,
        [...grid.major, ...grid.minor],
        opts.toleranceGridDoc,
      );
      if (s.snapped && s.target !== null) {
        const dist = Math.abs(p - s.target);
        if (dist < bestDistY) {
          bestDistY = dist;
          bestDy = dy + (s.target - p);
          snappedY = true;
          smartH = [s.target];
        }
      }
    }
  }

  return {
    dx: Math.round(bestDx),
    dy: Math.round(bestDy),
    snappedX,
    snappedY,
    smartV,
    smartH,
  };
}
