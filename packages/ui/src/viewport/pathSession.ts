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
