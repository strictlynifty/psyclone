/**
 * Type on path — **P3-18**.
 * Sample baselines along a polyline and rasterize characters along it.
 * Core still owns final tiles via loadLayerPixels (Rule 2: no pixels in React state).
 */

export type TypeOnPathSample = {
  readonly x: number;
  readonly y: number;
  readonly angleDeg: number;
  readonly char?: string;
};

export type TypeOnPathPlan = {
  readonly ok: boolean;
  readonly samples: readonly TypeOnPathSample[];
  readonly reason?: string;
  readonly pathLength?: number;
};

/**
 * Sample `count` baseline positions along flat coords `[x0,y0,…]`.
 * Angles are degrees of the local segment tangent.
 */
export function planTypeOnPath(
  coords: readonly number[],
  count: number,
): TypeOnPathPlan {
  if (coords.length < 4 || coords.length % 2 !== 0) {
    return { ok: false, samples: [], reason: 'need a path with ≥2 points' };
  }
  if (count < 1) {
    return { ok: false, samples: [], reason: 'count < 1' };
  }
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i < coords.length; i += 2) {
    pts.push({ x: coords[i]!, y: coords[i + 1]! });
  }
  const seglen: number[] = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const dx = pts[i + 1]!.x - pts[i]!.x;
    const dy = pts[i + 1]!.y - pts[i]!.y;
    const L = Math.hypot(dx, dy);
    seglen.push(L);
    total += L;
  }
  if (total < 1e-6) {
    return { ok: false, samples: [], reason: 'path has zero length' };
  }
  const samples: TypeOnPathSample[] = [];
  for (let k = 0; k < count; k++) {
    const t = count === 1 ? 0 : k / (count - 1);
    samples.push(sampleAt(pts, seglen, total, t * total));
  }
  return { ok: true, samples, pathLength: total };
}

/**
 * Place each character of `text` along the path by cumulative advance widths.
 */
export function planTypeOnPathForText(
  coords: readonly number[],
  text: string,
  measureAdvance: (ch: string) => number,
): TypeOnPathPlan {
  if (!text) {
    return { ok: false, samples: [], reason: 'empty text' };
  }
  if (coords.length < 4) {
    return { ok: false, samples: [], reason: 'need a path with ≥2 points' };
  }
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i < coords.length; i += 2) {
    pts.push({ x: coords[i]!, y: coords[i + 1]! });
  }
  const seglen: number[] = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const L = Math.hypot(
      pts[i + 1]!.x - pts[i]!.x,
      pts[i + 1]!.y - pts[i]!.y,
    );
    seglen.push(L);
    total += L;
  }
  if (total < 1e-6) {
    return { ok: false, samples: [], reason: 'path has zero length' };
  }
  const samples: TypeOnPathSample[] = [];
  let dist = 0;
  for (const ch of text) {
    if (ch === '\n') {
      dist += measureAdvance('M'); // rough line advance
      continue;
    }
    const adv = Math.max(1, measureAdvance(ch));
    // Center glyph on baseline segment midpoint of its advance.
    const mid = dist + adv * 0.5;
    if (mid > total) break;
    const s = sampleAt(pts, seglen, total, mid);
    samples.push({ ...s, char: ch });
    dist += adv;
  }
  if (samples.length === 0) {
    return { ok: false, samples: [], reason: 'text longer than path' };
  }
  return { ok: true, samples, pathLength: total };
}

function sampleAt(
  pts: readonly { x: number; y: number }[],
  seglen: readonly number[],
  total: number,
  distIn: number,
): TypeOnPathSample {
  let dist = Math.max(0, Math.min(total, distIn));
  let si = 0;
  while (si < seglen.length - 1 && dist > seglen[si]!) {
    dist -= seglen[si]!;
    si += 1;
  }
  const L = seglen[si]! || 1;
  const u = dist / L;
  const a = pts[si]!;
  const b = pts[si + 1]!;
  return {
    x: a.x + (b.x - a.x) * u,
    y: a.y + (b.y - a.y) * u,
    angleDeg: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI,
  };
}

export type TypeOnPathRaster = {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly pixels: Uint8ClampedArray;
};

export type TypeOnPathRasterOpts = {
  /** Character anti-alias method (**P3-18**). Applied after fillText. */
  readonly antiAlias?: 'none' | 'sharp' | 'crisp' | 'strong' | 'smooth';
  /** Tracking (letter-spacing) in CSS px, added to each advance. */
  readonly tracking?: number;
  readonly fauxBold?: boolean;
  readonly fauxItalic?: boolean;
  readonly allCaps?: boolean;
};

/**
 * Rasterize characters along path into a tight document-space RGBA buffer.
 * Uses canvas 2D; returns null if 2d unavailable.
 */
export function rasterizeTypeOnPath(
  coords: readonly number[],
  text: string,
  family: string,
  sizePx: number,
  rgba: [number, number, number, number],
  opts: TypeOnPathRasterOpts = {},
): TypeOnPathRaster | null {
  if (typeof document === 'undefined') return null;
  const body = opts.allCaps ? text.toUpperCase() : text;
  if (!body) return null;
  const measure = document.createElement('canvas').getContext('2d');
  if (!measure) return null;
  const weight = opts.fauxBold ? '700' : '600';
  const style = opts.fauxItalic ? 'italic' : 'normal';
  const font = `${style} ${weight} ${sizePx}px "${family}", sans-serif`;
  measure.font = font;
  const tracking = Math.max(0, opts.tracking ?? 0);
  const plan = planTypeOnPathForText(coords, body, (ch) =>
    measure.measureText(ch).width + tracking,
  );
  if (!plan.ok || plan.samples.length === 0) return null;

  // Bounds with pad for rotation
  const pad = Math.ceil(sizePx * 1.5);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of plan.samples) {
    minX = Math.min(minX, s.x - pad);
    minY = Math.min(minY, s.y - pad);
    maxX = Math.max(maxX, s.x + pad);
    maxY = Math.max(maxY, s.y + pad);
  }
  const ox = Math.floor(minX);
  const oy = Math.floor(minY);
  const w = Math.max(1, Math.ceil(maxX - minX));
  const h = Math.max(1, Math.ceil(maxY - minY));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, w, h);
  ctx.font = font;
  ctx.imageSmoothingEnabled = (opts.antiAlias ?? 'smooth') !== 'none';
  ctx.fillStyle = `rgba(${rgba[0]},${rgba[1]},${rgba[2]},${rgba[3]! / 255})`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  for (const s of plan.samples) {
    if (!s.char) continue;
    ctx.save();
    ctx.translate(s.x - ox, s.y - oy);
    ctx.rotate((s.angleDeg * Math.PI) / 180);
    ctx.fillText(s.char, 0, 0);
    ctx.restore();
  }
  const img = ctx.getImageData(0, 0, w, h);
  return {
    x: ox,
    y: oy,
    width: w,
    height: h,
    pixels: img.data,
  };
}
