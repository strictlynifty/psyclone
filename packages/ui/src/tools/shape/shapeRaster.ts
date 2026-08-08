/**
 * Rasterize live shapes to straight RGBA for paint-host load (**P3-13**).
 * Pure geometry → 2D canvas; no React.
 */

export type ShapeKind = 'rect' | 'ellipse' | 'line' | 'polygon';

export type StrokeCap = 'butt' | 'round' | 'square';
export type StrokeJoin = 'miter' | 'round' | 'bevel';
/** Stroke alignment relative to path (canvas approximates center; inside/out noted). */
export type StrokeAlign = 'center' | 'inside' | 'outside';

export type ShapeStrokeOpts = {
  readonly enabled: boolean;
  readonly width: number;
  readonly color: string;
  readonly dash: boolean;
  /** Cap style — **P3-13**. */
  readonly cap?: StrokeCap;
  /** Join style — **P3-13**. */
  readonly join?: StrokeJoin;
  /** Align — canvas 2D is center; inside/outside scale width for approx. */
  readonly align?: StrokeAlign;
  /** Explicit dash pattern in px; when set overrides boolean dash. */
  readonly dashes?: readonly number[];
  readonly dashOffset?: number;
};

export type ShapeFillOpts = {
  readonly enabled: boolean;
  readonly color: string;
};

export type RasterizedShape = {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly pixels: Uint8ClampedArray;
};

function parseHex(hex: string): string {
  if (/^#[0-9A-Fa-f]{6}$/.test(hex)) return hex;
  return '#00cae3';
}

/**
 * Rasterize axis-aligned shape in document space into a tight buffer with pad.
 */
export function rasterizeShape(
  kind: ShapeKind,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  fill: ShapeFillOpts,
  stroke: ShapeStrokeOpts,
): RasterizedShape | null {
  const left = Math.min(x0, x1);
  const top = Math.min(y0, y1);
  const right = Math.max(x0, x1);
  const bottom = Math.max(y0, y1);
  const pad = Math.ceil(Math.max(2, stroke.enabled ? stroke.width + 1 : 1));
  let bx = Math.floor(left) - pad;
  let by = Math.floor(top) - pad;
  let bw = Math.ceil(right - left) + pad * 2;
  let bh = Math.ceil(bottom - top) + pad * 2;
  if (kind === 'line') {
    bx = Math.floor(Math.min(x0, x1)) - pad;
    by = Math.floor(Math.min(y0, y1)) - pad;
    bw = Math.ceil(Math.abs(x1 - x0)) + pad * 2;
    bh = Math.ceil(Math.abs(y1 - y0)) + pad * 2;
    bw = Math.max(bw, pad * 2 + 1);
    bh = Math.max(bh, pad * 2 + 1);
  }
  if (bw < 1 || bh < 1) return null;
  const c = document.createElement('canvas');
  c.width = bw;
  c.height = bh;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, bw, bh);
  const lx0 = x0 - bx;
  const ly0 = y0 - by;
  const lx1 = x1 - bx;
  const ly1 = y1 - by;
  const rl = Math.min(lx0, lx1);
  const rt = Math.min(ly0, ly1);
  const rw = Math.abs(lx1 - lx0);
  const rh = Math.abs(ly1 - ly0);

  const applyStrokeStyle = (): void => {
    ctx.strokeStyle = parseHex(stroke.color);
    let lw = Math.max(1, stroke.width);
    // Inside/outside: approximate by scaling line width (true offset needs path offset).
    if (stroke.align === 'inside') lw = Math.max(1, lw * 0.5);
    if (stroke.align === 'outside') lw = Math.max(1, lw * 1.5);
    ctx.lineWidth = lw;
    ctx.lineCap = stroke.cap ?? (kind === 'line' ? 'round' : 'butt');
    ctx.lineJoin = stroke.join ?? 'miter';
    ctx.miterLimit = 4;
    if (stroke.dashes && stroke.dashes.length > 0) {
      ctx.setLineDash([...stroke.dashes]);
      ctx.lineDashOffset = stroke.dashOffset ?? 0;
    } else if (stroke.dash) {
      ctx.setLineDash([stroke.width * 2, stroke.width * 1.5]);
    } else {
      ctx.setLineDash([]);
    }
  };

  if (kind === 'line') {
    if (!stroke.enabled) return null;
    applyStrokeStyle();
    ctx.beginPath();
    ctx.moveTo(lx0, ly0);
    ctx.lineTo(lx1, ly1);
    ctx.stroke();
  } else {
    ctx.beginPath();
    if (kind === 'rect') {
      ctx.rect(rl, rt, Math.max(1, rw), Math.max(1, rh));
    } else if (kind === 'polygon') {
      const cx = rl + rw / 2;
      const cy = rt + rh / 2;
      const radius = Math.max(0.5, Math.min(rw, rh) / 2);
      const sides = 6;
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2 - Math.PI / 2;
        const px = cx + radius * Math.cos(a);
        const py = cy + radius * Math.sin(a);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    } else {
      const cx = rl + rw / 2;
      const cy = rt + rh / 2;
      const rx = Math.max(0.5, rw / 2);
      const ry = Math.max(0.5, rh / 2);
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    }
    if (fill.enabled) {
      ctx.fillStyle = parseHex(fill.color);
      ctx.fill();
    }
    if (stroke.enabled && stroke.width > 0) {
      applyStrokeStyle();
      ctx.stroke();
    }
  }
  const img = ctx.getImageData(0, 0, bw, bh);
  return {
    x: bx,
    y: by,
    width: bw,
    height: bh,
    pixels: img.data,
  };
}

/** Outline polyline for type sample → work path (axis-aligned line boxes). */
export function typeSampleWorkPathCoords(
  originX: number,
  originY: number,
  width: number,
  height: number,
): number[] {
  const x0 = Math.round(originX);
  const y0 = Math.round(originY - height * 0.8);
  const x1 = Math.round(originX + width);
  const y1 = Math.round(originY + height * 0.25);
  return [x0, y0, x1, y0, x1, y1, x0, y1];
}
