/**
 * SVG path import / export — **P6-12**.
 * Geometry only (no resvg; ADR-025). Mirrors core `vector/svg.rs` command set.
 * Never holds pixels in React state (Rule 2) — raster bake is caller-owned.
 */

export interface SvgPathPoint {
  readonly x: number;
  readonly y: number;
}

export interface SvgParsedPath {
  readonly d: string;
  /** Flattened polyline for bounds / simple bake. */
  readonly points: readonly SvgPathPoint[];
  readonly closed: boolean;
  readonly bounds: { x: number; y: number; width: number; height: number };
}

export interface SvgImportResult {
  readonly width: number;
  readonly height: number;
  readonly paths: readonly SvgParsedPath[];
}

function tokenize(d: string): string[] {
  const out: string[] = [];
  let cur = '';
  for (const c of d) {
    if (/[a-zA-Z]/.test(c)) {
      if (cur) out.push(cur);
      cur = '';
      out.push(c);
    } else if (c === ',' || /\s/.test(c)) {
      if (cur) out.push(cur);
      cur = '';
    } else if ((c === '-' || c === '+') && cur && !/[eE]$/.test(cur)) {
      out.push(cur);
      cur = c;
    } else {
      cur += c;
    }
  }
  if (cur) out.push(cur);
  return out;
}

function isCmd(t: string): boolean {
  return t.length === 1 && /[a-zA-Z]/.test(t);
}

/**
 * Flatten path `d` to polyline points (M/L/H/V/C/Q/S/T/Z; arcs skipped).
 * Cubics sampled at 8 segments for bounds/bake.
 */
export function flattenSvgPathD(d: string): {
  points: SvgPathPoint[];
  closed: boolean;
} {
  const tokens = tokenize(d);
  const points: SvgPathPoint[] = [];
  let closed = false;
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  let lastC2: [number, number] | null = null;
  let lastQ: [number, number] | null = null;
  let i = 0;

  const push = (x: number, y: number): void => {
    points.push({ x, y });
    cx = x;
    cy = y;
  };

  const readNum = (): number | null => {
    if (i >= tokens.length || isCmd(tokens[i]!)) return null;
    const v = Number.parseFloat(tokens[i]!);
    i += 1;
    return Number.isFinite(v) ? v : null;
  };

  const sampleCubic = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    x3: number,
    y3: number,
  ): void => {
    for (let s = 1; s <= 8; s++) {
      const t = s / 8;
      const u = 1 - t;
      const x =
        u * u * u * x0 +
        3 * u * u * t * x1 +
        3 * u * t * t * x2 +
        t * t * t * x3;
      const y =
        u * u * u * y0 +
        3 * u * u * t * y1 +
        3 * u * t * t * y2 +
        t * t * t * y3;
      push(x, y);
    }
  };

  while (i < tokens.length) {
    let cmd = tokens[i]!;
    let rel = false;
    if (isCmd(cmd)) {
      rel = cmd === cmd.toLowerCase();
      cmd = cmd.toUpperCase();
      i += 1;
    } else {
      cmd = 'L';
    }

    if (cmd === 'M') {
      lastC2 = null;
      lastQ = null;
      const x0 = readNum();
      const y0 = readNum();
      if (x0 == null || y0 == null) break;
      const x = rel ? cx + x0 : x0;
      const y = rel ? cy + y0 : y0;
      push(x, y);
      sx = x;
      sy = y;
      while (i < tokens.length && !isCmd(tokens[i]!)) {
        const lx = readNum();
        const ly = readNum();
        if (lx == null || ly == null) break;
        push(rel ? cx + lx : lx, rel ? cy + ly : ly);
      }
    } else if (cmd === 'L') {
      lastC2 = null;
      lastQ = null;
      const x0 = readNum();
      const y0 = readNum();
      if (x0 == null || y0 == null) break;
      push(rel ? cx + x0 : x0, rel ? cy + y0 : y0);
    } else if (cmd === 'H') {
      lastC2 = null;
      lastQ = null;
      const x0 = readNum();
      if (x0 == null) break;
      push(rel ? cx + x0 : x0, cy);
    } else if (cmd === 'V') {
      lastC2 = null;
      lastQ = null;
      const y0 = readNum();
      if (y0 == null) break;
      push(cx, rel ? cy + y0 : y0);
    } else if (cmd === 'C') {
      lastQ = null;
      const nums: number[] = [];
      for (let k = 0; k < 6; k++) {
        const n = readNum();
        if (n == null) break;
        nums.push(n);
      }
      if (nums.length < 6) break;
      let [x1, y1, x2, y2, x, y] = nums as [number, number, number, number, number, number];
      if (rel) {
        x1 += cx;
        y1 += cy;
        x2 += cx;
        y2 += cy;
        x += cx;
        y += cy;
      }
      sampleCubic(cx, cy, x1, y1, x2, y2, x, y);
      lastC2 = [x2, y2];
    } else if (cmd === 'S') {
      lastQ = null;
      const nums: number[] = [];
      for (let k = 0; k < 4; k++) {
        const n = readNum();
        if (n == null) break;
        nums.push(n);
      }
      if (nums.length < 4) break;
      let [x2, y2, x, y] = nums as [number, number, number, number];
      if (rel) {
        x2 += cx;
        y2 += cy;
        x += cx;
        y += cy;
      }
      const x1 = lastC2 ? 2 * cx - lastC2[0] : cx;
      const y1 = lastC2 ? 2 * cy - lastC2[1] : cy;
      sampleCubic(cx, cy, x1, y1, x2, y2, x, y);
      lastC2 = [x2, y2];
    } else if (cmd === 'Q') {
      lastC2 = null;
      const nums: number[] = [];
      for (let k = 0; k < 4; k++) {
        const n = readNum();
        if (n == null) break;
        nums.push(n);
      }
      if (nums.length < 4) break;
      let [qx, qy, x, y] = nums as [number, number, number, number];
      if (rel) {
        qx += cx;
        qy += cy;
        x += cx;
        y += cy;
      }
      const c1x = cx + (2 / 3) * (qx - cx);
      const c1y = cy + (2 / 3) * (qy - cy);
      const c2x = x + (2 / 3) * (qx - x);
      const c2y = y + (2 / 3) * (qy - y);
      sampleCubic(cx, cy, c1x, c1y, c2x, c2y, x, y);
      lastQ = [qx, qy];
    } else if (cmd === 'T') {
      lastC2 = null;
      const x0 = readNum();
      const y0 = readNum();
      if (x0 == null || y0 == null) break;
      const x = rel ? cx + x0 : x0;
      const y = rel ? cy + y0 : y0;
      const qx: number = lastQ ? 2 * cx - lastQ[0] : cx;
      const qy: number = lastQ ? 2 * cy - lastQ[1] : cy;
      const c1x = cx + (2 / 3) * (qx - cx);
      const c1y = cy + (2 / 3) * (qy - cy);
      const c2x = x + (2 / 3) * (qx - x);
      const c2y = y + (2 / 3) * (qy - y);
      sampleCubic(cx, cy, c1x, c1y, c2x, c2y, x, y);
      lastQ = [qx, qy];
    } else if (cmd === 'Z') {
      closed = true;
      lastC2 = null;
      lastQ = null;
      push(sx, sy);
    } else if (cmd === 'A') {
      lastC2 = null;
      lastQ = null;
      for (let k = 0; k < 7; k++) readNum();
    } else {
      while (i < tokens.length && !isCmd(tokens[i]!)) i += 1;
    }
  }

  return { points, closed };
}

export function extractSvgPathDList(svg: string): string[] {
  const out: string[] = [];
  const re = /(?:^|[\s\n\r\t])d\s*=\s*(["'])([\s\S]*?)\1/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(svg)) !== null) {
    const d = (m[2] ?? '').trim();
    if (d) out.push(d);
  }
  return out;
}

export function sniffSvg(text: string): boolean {
  const t = text.trimStart().toLowerCase();
  return t.startsWith('<svg') || (t.startsWith('<?xml') && t.includes('<svg'));
}

function parseViewBox(svg: string): { w: number; h: number } | null {
  const m = /viewBox\s*=\s*["']\s*([-\d.eE+]+)\s+([-\d.eE+]+)\s+([-\d.eE+]+)\s+([-\d.eE+]+)\s*["']/i.exec(
    svg,
  );
  if (!m) {
    const wm = /width\s*=\s*["']?\s*(\d+)/i.exec(svg);
    const hm = /height\s*=\s*["']?\s*(\d+)/i.exec(svg);
    if (wm && hm) {
      return { w: Number(wm[1]), h: Number(hm[1]) };
    }
    return null;
  }
  const w = Number(m[3]);
  const h = Number(m[4]);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w < 1 || h < 1) return null;
  return { w: Math.ceil(w), h: Math.ceil(h) };
}

function boundsOf(points: readonly SvgPathPoint[]): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  if (points.length === 0) return { x: 0, y: 0, width: 1, height: 1 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  return {
    x: Math.floor(minX),
    y: Math.floor(minY),
    width: Math.max(1, Math.ceil(maxX - minX)),
    height: Math.max(1, Math.ceil(maxY - minY)),
  };
}

/** Parse SVG text → document size + path list. */
export function importSvgDocument(svgText: string): SvgImportResult | null {
  if (!sniffSvg(svgText)) return null;
  const ds = extractSvgPathDList(svgText);
  if (ds.length === 0) return null;
  const paths: SvgParsedPath[] = [];
  let unionMinX = Infinity;
  let unionMinY = Infinity;
  let unionMaxX = -Infinity;
  let unionMaxY = -Infinity;
  for (const d of ds) {
    const { points, closed } = flattenSvgPathD(d);
    if (points.length < 2) continue;
    const b = boundsOf(points);
    paths.push({ d, points, closed, bounds: b });
    unionMinX = Math.min(unionMinX, b.x);
    unionMinY = Math.min(unionMinY, b.y);
    unionMaxX = Math.max(unionMaxX, b.x + b.width);
    unionMaxY = Math.max(unionMaxY, b.y + b.height);
  }
  if (paths.length === 0) return null;
  const vb = parseViewBox(svgText);
  const width = vb?.w ?? Math.max(1, Math.ceil(unionMaxX));
  const height = vb?.h ?? Math.max(1, Math.ceil(unionMaxY));
  return { width, height, paths };
}

/** Bake all paths to straight RGBA8 (black stroke, no fill) for present. */
export function rasterizeSvgPaths(
  width: number,
  height: number,
  paths: readonly SvgParsedPath[],
): Uint8ClampedArray {
  const w = Math.max(1, width | 0);
  const h = Math.max(1, height | 0);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new Uint8ClampedArray(w * h * 4);
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 1;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const p of paths) {
    if (p.points.length < 2) continue;
    ctx.beginPath();
    ctx.moveTo(p.points[0]!.x, p.points[0]!.y);
    for (let i = 1; i < p.points.length; i++) {
      ctx.lineTo(p.points[i]!.x, p.points[i]!.y);
    }
    if (p.closed) ctx.closePath();
    ctx.stroke();
  }
  return ctx.getImageData(0, 0, w, h).data;
}

/** Minimal SVG document from path `d` strings. */
export function exportSvgDocument(
  width: number,
  height: number,
  pathDs: readonly string[],
): string {
  const body = pathDs
    .map((d) => `  <path d="${d.replace(/"/g, "'")}" fill="none" stroke="#000" stroke-width="1"/>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
${body}
</svg>
`;
}

/** Parametric shapeMeta → path d for export. */
export function shapeMetaToPathD(meta: {
  shapeKind: string;
  x: number;
  y: number;
  width: number;
  height: number;
  pathD?: string;
}): string | null {
  if (meta.pathD && meta.pathD.trim()) return meta.pathD.trim();
  const { x, y, width: w, height: h } = meta;
  switch (meta.shapeKind) {
    case 'rect':
    case 'fromType':
      return `M ${x} ${y} L ${x + w} ${y} L ${x + w} ${y + h} L ${x} ${y + h} Z`;
    case 'ellipse': {
      const cx = x + w / 2;
      const cy = y + h / 2;
      const rx = w / 2;
      const ry = h / 2;
      // Approximate ellipse with 4 cubics.
      const k = 0.5522847498;
      return (
        `M ${cx - rx} ${cy} ` +
        `C ${cx - rx} ${cy - k * ry} ${cx - k * rx} ${cy - ry} ${cx} ${cy - ry} ` +
        `C ${cx + k * rx} ${cy - ry} ${cx + rx} ${cy - k * ry} ${cx + rx} ${cy} ` +
        `C ${cx + rx} ${cy + k * ry} ${cx + k * rx} ${cy + ry} ${cx} ${cy + ry} ` +
        `C ${cx - k * rx} ${cy + ry} ${cx - rx} ${cy + k * ry} ${cx - rx} ${cy} Z`
      );
    }
    case 'line':
      return `M ${x} ${y} L ${x + w} ${y + h}`;
    default:
      return null;
  }
}
