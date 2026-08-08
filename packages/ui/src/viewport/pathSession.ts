/**
 * Shared work-path session for Pen + Direct Selection + stroke (**P3-12/14**).
 * Structure only — no React pixels (Spine Rule 2).
 */

export type PenAnchor = {
  x: number;
  y: number;
  outX: number;
  outY: number;
  inX: number;
  inY: number;
};

let anchors: PenAnchor[] = [];
/** Last closed path (for Direct Selection / re-stroke). */
let committed: PenAnchor[] | null = null;
let committedClosed = false;

export function corner(x: number, y: number): PenAnchor {
  return { x, y, outX: x, outY: y, inX: x, inY: y };
}

export function getDraftAnchors(): PenAnchor[] {
  return anchors;
}

export function setDraftAnchors(next: PenAnchor[]): void {
  anchors = next;
}

export function clearDraft(): void {
  anchors = [];
}

export function getCommittedPath(): {
  anchors: PenAnchor[];
  closed: boolean;
} | null {
  if (!committed || committed.length === 0) return null;
  return { anchors: committed.map((a) => ({ ...a })), closed: committedClosed };
}

export function commitPath(pts: PenAnchor[], closed: boolean): void {
  committed = pts.map((a) => ({ ...a }));
  committedClosed = closed;
  anchors = [];
}

export function updateCommittedAnchor(index: number, patch: Partial<PenAnchor>): void {
  if (!committed || index < 0 || index >= committed.length) return;
  committed[index] = { ...committed[index]!, ...patch };
}

export function clearCommitted(): void {
  committed = null;
  committedClosed = false;
}

/** Stashed path for boolean ops (operand A). */
let stashed: PenAnchor[] | null = null;
let stashedClosed = false;

export function stashCommittedAsOperandA(): boolean {
  if (!committed || committed.length < 2) return false;
  stashed = committed.map((a) => ({ ...a }));
  stashedClosed = committedClosed;
  return true;
}

export function getStashedOperandA(): {
  anchors: PenAnchor[];
  closed: boolean;
} | null {
  if (!stashed || stashed.length === 0) return null;
  return { anchors: stashed.map((a) => ({ ...a })), closed: stashedClosed };
}

export function clearStashedOperandA(): void {
  stashed = null;
  stashedClosed = false;
}

/** Named path library (Paths panel) — structure only (**P3-14**). */
export type NamedPathEntry = {
  readonly id: string;
  readonly name: string;
  readonly anchors: readonly PenAnchor[];
  readonly closed: boolean;
  readonly createdAtMs: number;
};

const namedPaths: NamedPathEntry[] = [];

export function listNamedPaths(): readonly NamedPathEntry[] {
  return namedPaths.map((p) => ({
    ...p,
    anchors: p.anchors.map((a) => ({ ...a })),
  }));
}

export function saveCommittedAsNamedPath(name: string): NamedPathEntry | null {
  if (!committed || committed.length < 2) return null;
  const entry: NamedPathEntry = {
    id: `path-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim() || `Path ${namedPaths.length + 1}`,
    anchors: committed.map((a) => ({ ...a })),
    closed: committedClosed,
    createdAtMs: Date.now(),
  };
  namedPaths.push(entry);
  return entry;
}

export function loadNamedPathToCommitted(id: string): boolean {
  const p = namedPaths.find((x) => x.id === id);
  if (!p) return false;
  commitPath(
    p.anchors.map((a) => ({ ...a })),
    p.closed,
  );
  return true;
}

/** Stash a named library path as boolean operand A (**P3-14**). */
export function stashNamedPathAsOperandA(id: string): boolean {
  const p = namedPaths.find((x) => x.id === id);
  if (!p || p.anchors.length < 2) return false;
  stashed = p.anchors.map((a) => ({ ...a }));
  stashedClosed = p.closed;
  return true;
}

export function deleteNamedPath(id: string): boolean {
  const i = namedPaths.findIndex((p) => p.id === id);
  if (i < 0) return false;
  namedPaths.splice(i, 1);
  return true;
}

export function clearNamedPaths(): void {
  namedPaths.length = 0;
}

export function namedPathCount(): number {
  return namedPaths.length;
}

/** True when operand A is stashed for boolean ops. */
export function hasStashedOperandA(): boolean {
  return stashed !== null && stashed.length >= 2;
}

/**
 * Smooth freeform samples into corner anchors with optional simplify.
 * Spacing residual carries across pointer events (mirrors brush spacing discipline).
 */
export function appendFreeformSample(
  pts: PenAnchor[],
  x: number,
  y: number,
  minDist: number,
  residual: { d: number },
): PenAnchor[] {
  if (pts.length === 0) {
    residual.d = 0;
    return [corner(x, y)];
  }
  const last = pts[pts.length - 1]!;
  const dx = x - last.x;
  const dy = y - last.y;
  const dist = Math.hypot(dx, dy);
  residual.d += dist;
  if (residual.d < minDist) return pts;
  residual.d = 0;
  return [...pts, corner(x, y)];
}

/** Auto-smooth handles for curvature pen (Catmull-ish). */
export function smoothCurvatureHandles(pts: PenAnchor[]): PenAnchor[] {
  if (pts.length < 3) return pts.map((a) => ({ ...a }));
  const out = pts.map((a) => ({ ...a }));
  for (let i = 0; i < out.length; i++) {
    const prev = out[(i - 1 + out.length) % out.length]!;
    const cur = out[i]!;
    const next = out[(i + 1) % out.length]!;
    const tx = (next.x - prev.x) * 0.2;
    const ty = (next.y - prev.y) * 0.2;
    cur.outX = cur.x + tx;
    cur.outY = cur.y + ty;
    cur.inX = cur.x - tx;
    cur.inY = cur.y - ty;
  }
  return out;
}

/** Convert anchor to corner (zero handles) or smooth (mirrored handles). */
export function convertAnchorKind(
  a: PenAnchor,
  to: 'corner' | 'smooth',
): PenAnchor {
  if (to === 'corner') {
    return { ...a, outX: a.x, outY: a.y, inX: a.x, inY: a.y };
  }
  // Smooth: if already has handles, keep; else invent small horizontal handles.
  const has =
    a.outX !== a.x || a.outY !== a.y || a.inX !== a.x || a.inY !== a.y;
  if (has) {
    // Mirror out about anchor to re-link.
    const ox = a.outX - a.x;
    const oy = a.outY - a.y;
    return { ...a, inX: a.x - ox, inY: a.y - oy };
  }
  return {
    ...a,
    outX: a.x + 12,
    outY: a.y,
    inX: a.x - 12,
    inY: a.y,
  };
}

export function deleteCommittedAnchor(index: number): boolean {
  if (!committed || index < 0 || index >= committed.length) return false;
  if (committed.length <= 2) return false; // keep path viable
  committed = committed.filter((_, i) => i !== index);
  return true;
}

/**
 * Insert anchor on the closest segment to (x,y). Returns new index or -1.
 * Parametric projection onto chord of segment i→i+1.
 */
export function insertAnchorOnClosestSegment(
  x: number,
  y: number,
  threshold: number,
): number {
  if (!committed || committed.length < 2) return -1;
  const n = committed.length;
  const segs = committedClosed ? n : n - 1;
  let bestI = -1;
  let bestD = threshold * threshold;
  let bestT = 0.5;
  for (let i = 0; i < segs; i++) {
    const a = committed[i]!;
    const b = committed[(i + 1) % n]!;
    const vx = b.x - a.x;
    const vy = b.y - a.y;
    const len2 = vx * vx + vy * vy;
    let t = 0.5;
    if (len2 > 1e-8) {
      t = ((x - a.x) * vx + (y - a.y) * vy) / len2;
      t = Math.max(0.05, Math.min(0.95, t));
    }
    const px = a.x + vx * t;
    const py = a.y + vy * t;
    const d = (px - x) * (px - x) + (py - y) * (py - y);
    if (d < bestD) {
      bestD = d;
      bestI = i;
      bestT = t;
    }
  }
  if (bestI < 0) return -1;
  const a = committed[bestI]!;
  const b = committed[(bestI + 1) % n]!;
  const nx = a.x + (b.x - a.x) * bestT;
  const ny = a.y + (b.y - a.y) * bestT;
  const neu = corner(nx, ny);
  committed = [
    ...committed.slice(0, bestI + 1),
    neu,
    ...committed.slice(bestI + 1),
  ];
  return bestI + 1;
}

export function convertCommittedAnchor(
  index: number,
  to: 'corner' | 'smooth',
): boolean {
  if (!committed || index < 0 || index >= committed.length) return false;
  committed[index] = convertAnchorKind(committed[index]!, to);
  return true;
}

/** Distance from point to segment chord (for add-anchor hit radius). */
export function distanceToPathSegments(
  pts: readonly PenAnchor[],
  closed: boolean,
  x: number,
  y: number,
): number {
  if (pts.length < 2) return Infinity;
  const n = pts.length;
  const segs = closed ? n : n - 1;
  let best = Infinity;
  for (let i = 0; i < segs; i++) {
    const a = pts[i]!;
    const b = pts[(i + 1) % n]!;
    const vx = b.x - a.x;
    const vy = b.y - a.y;
    const len2 = vx * vx + vy * vy;
    let t = 0;
    if (len2 > 1e-8) {
      t = ((x - a.x) * vx + (y - a.y) * vy) / len2;
      t = Math.max(0, Math.min(1, t));
    }
    const px = a.x + vx * t;
    const py = a.y + vy * t;
    best = Math.min(best, Math.hypot(px - x, py - y));
  }
  return best;
}

/** Flatten cubic Bézier (de Casteljau) — mirrors core path.rs. */
export function flattenCubic(
  p0: [number, number],
  p1: [number, number],
  p2: [number, number],
  p3: [number, number],
  tol = 0.75,
): Array<[number, number]> {
  const out: Array<[number, number]> = [p0];
  const rec = (
    a: [number, number],
    b: [number, number],
    c: [number, number],
    d: [number, number],
    depth: number,
  ): void => {
    if (depth > 16) {
      out.push(d);
      return;
    }
    const dist = (p: [number, number], u: [number, number], v: [number, number]) => {
      const vx = v[0] - u[0];
      const vy = v[1] - u[1];
      const len2 = vx * vx + vy * vy;
      if (len2 < 1e-12) return Math.hypot(p[0] - u[0], p[1] - u[1]);
      let t = ((p[0] - u[0]) * vx + (p[1] - u[1]) * vy) / len2;
      t = Math.max(0, Math.min(1, t));
      return Math.hypot(p[0] - (u[0] + t * vx), p[1] - (u[1] + t * vy));
    };
    if (dist(b, a, d) <= tol && dist(c, a, d) <= tol) {
      out.push(d);
      return;
    }
    const mid = (u: [number, number], v: [number, number]): [number, number] => [
      (u[0] + v[0]) * 0.5,
      (u[1] + v[1]) * 0.5,
    ];
    const p01 = mid(a, b);
    const p12 = mid(b, c);
    const p23 = mid(c, d);
    const p012 = mid(p01, p12);
    const p123 = mid(p12, p23);
    const p0123 = mid(p012, p123);
    rec(a, p01, p012, p0123, depth + 1);
    rec(p0123, p123, p23, d, depth + 1);
  };
  rec(p0, p1, p2, p3, 0);
  return out;
}

export function flattenPenAnchors(
  pts: readonly PenAnchor[],
  closed: boolean,
  tol = 0.75,
): number[] {
  if (pts.length === 0) return [];
  const n = pts.length;
  const segs = closed ? n : n - 1;
  const poly: Array<[number, number]> = [];
  for (let i = 0; i < segs; i++) {
    const a = pts[i]!;
    const b = pts[(i + 1) % n]!;
    const chunk = flattenCubic(
      [a.x, a.y],
      [a.outX, a.outY],
      [b.inX, b.inY],
      [b.x, b.y],
      tol,
    );
    if (poly.length > 0 && chunk.length > 0) chunk.shift();
    poly.push(...chunk);
  }
  const coords: number[] = [];
  for (const p of poly) coords.push(p[0], p[1]);
  return coords;
}

/** Hit-test nearest anchor within threshold (doc px). */
export function hitTestAnchor(
  pts: readonly PenAnchor[],
  x: number,
  y: number,
  threshold: number,
): number {
  let best = -1;
  let bestD = threshold * threshold;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!;
    const d = (a.x - x) * (a.x - x) + (a.y - y) * (a.y - y);
    if (d <= bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

/**
 * Rasterize a stroked polyline to tight RGBA (straight alpha).
 * Returns null when 2d unavailable.
 */
export function rasterizeStrokeRgba(
  coords: number[],
  closed: boolean,
  strokeW: number,
  rgba: [number, number, number, number],
): { x: number; y: number; width: number; height: number; pixels: Uint8ClampedArray } | null {
  if (coords.length < 4) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < coords.length; i += 2) {
    minX = Math.min(minX, coords[i]!);
    minY = Math.min(minY, coords[i + 1]!);
    maxX = Math.max(maxX, coords[i]!);
    maxY = Math.max(maxY, coords[i + 1]!);
  }
  const pad = Math.ceil(strokeW) + 2;
  const x0 = Math.floor(minX - pad);
  const y0 = Math.floor(minY - pad);
  const w = Math.max(1, Math.ceil(maxX - minX + pad * 2));
  const h = Math.max(1, Math.ceil(maxY - minY + pad * 2));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = `rgba(${rgba[0]},${rgba[1]},${rgba[2]},${rgba[3]! / 255})`;
  ctx.lineWidth = strokeW;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(coords[0]! - x0, coords[1]! - y0);
  for (let i = 2; i < coords.length; i += 2) {
    ctx.lineTo(coords[i]! - x0, coords[i + 1]! - y0);
  }
  if (closed) ctx.closePath();
  ctx.stroke();
  const img = ctx.getImageData(0, 0, w, h);
  return { x: x0, y: y0, width: w, height: h, pixels: img.data };
}

/**
 * Rasterize a filled closed polyline to tight RGBA (**P3-14** Path ▸ Fill).
 * Open paths are closed for fill. Returns null when 2d unavailable or <2 points.
 */
export function rasterizeFillRgba(
  coords: number[],
  rgba: [number, number, number, number],
): { x: number; y: number; width: number; height: number; pixels: Uint8ClampedArray } | null {
  if (coords.length < 4) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < coords.length; i += 2) {
    minX = Math.min(minX, coords[i]!);
    minY = Math.min(minY, coords[i + 1]!);
    maxX = Math.max(maxX, coords[i]!);
    maxY = Math.max(maxY, coords[i + 1]!);
  }
  const pad = 2;
  const x0 = Math.floor(minX - pad);
  const y0 = Math.floor(minY - pad);
  const w = Math.max(1, Math.ceil(maxX - minX + pad * 2));
  const h = Math.max(1, Math.ceil(maxY - minY + pad * 2));
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = `rgba(${rgba[0]},${rgba[1]},${rgba[2]},${rgba[3]! / 255})`;
  ctx.beginPath();
  ctx.moveTo(coords[0]! - x0, coords[1]! - y0);
  for (let i = 2; i < coords.length; i += 2) {
    ctx.lineTo(coords[i]! - x0, coords[i + 1]! - y0);
  }
  ctx.closePath();
  ctx.fill();
  const img = ctx.getImageData(0, 0, w, h);
  return { x: x0, y: y0, width: w, height: h, pixels: img.data };
}
