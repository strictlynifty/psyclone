/**
 * Type convert helpers — **P3-18**.
 *
 * Convert to Work Path / Shape without FreeType: bake host-canvas glyph alpha,
 * load as selection, then core `SelectionToWorkPath` (Moore contours in
 * `selection_to_path`). React never holds pixels after the bake callback.
 */

export type TypeConvertSource = {
  readonly layerId: string;
  readonly text: string;
  readonly fontFamily: string;
  readonly fontSize: number;
  readonly point: boolean;
  readonly bounds?: { x: number; y: number; width: number; height: number };
  readonly originX?: number;
  readonly originY?: number;
};

export type ShapeConvertResult = {
  readonly kind: 'shape';
  readonly name: string;
  readonly fromLayerId: string;
  readonly pathHint: 'text-outline-contour' | 'text-outline-approx';
  readonly fill: 'current';
  readonly note: string;
  readonly bounds?: { x: number; y: number; width: number; height: number };
};

export type WorkPathConvertResult = {
  readonly kind: 'workPath';
  readonly fromLayerId: string;
  readonly closed: boolean;
  readonly rect: { x: number; y: number; width: number; height: number };
  readonly note: string;
  readonly contour: boolean;
};

/** Approximate type bounds when meta lacks bounds (point text at origin). */
export function estimateTypeBounds(
  text: string,
  fontSize: number,
  origin: { x: number; y: number } = { x: 0, y: 0 },
): { x: number; y: number; width: number; height: number } {
  const lines = text.split(/\r?\n/);
  const maxLen = Math.max(1, ...lines.map((l) => l.length));
  // ~0.55em average advance — structural estimate only.
  const width = Math.ceil(maxLen * fontSize * 0.55);
  const height = Math.ceil(lines.length * fontSize * 1.2);
  return { x: origin.x, y: origin.y, width: Math.max(1, width), height: Math.max(1, height) };
}

/**
 * Bake type glyphs to straight RGBA via canvas 2d (host fonts).
 * Pure enough for tests when a canvas is available; returns null headless.
 */
export function rasterizeTypeAlpha(
  text: string,
  family: string,
  sizePx: number,
  fillCss = '#000000',
): {
  width: number;
  height: number;
  pixels: Uint8ClampedArray;
  pad: number;
} | null {
  if (typeof document === 'undefined') return null;
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const lineCount = Math.max(1, lines.length);
  const longest = Math.max(1, ...lines.map((l) => l.length));
  const pad = Math.ceil(sizePx * 0.35);
  const width = Math.max(8, Math.ceil(longest * sizePx * 0.7) + pad * 2);
  const height = Math.max(8, Math.ceil(lineCount * sizePx * 1.25) + pad * 2);
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, width, height);
  ctx.font = `600 ${sizePx}px "${family}", "Segoe UI", "Noto Sans", sans-serif`;
  ctx.fillStyle = fillCss;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  let y = pad;
  for (const line of lines) {
    ctx.fillText(line || ' ', pad, y);
    y += sizePx * 1.2;
  }
  const img = ctx.getImageData(0, 0, width, height);
  return { width, height, pixels: img.data, pad };
}

/** Count opaque pixels (α > threshold) — adversarial ink check. */
export function countOpaquePixels(
  pixels: ArrayLike<number>,
  threshold = 8,
): number {
  let n = 0;
  for (let i = 3; i < pixels.length; i += 4) {
    if ((pixels[i] ?? 0) > threshold) n += 1;
  }
  return n;
}

/**
 * Tight AABB of opaque pixels in an RGBA buffer (document-local to the raster).
 */
export function opaqueBounds(
  pixels: ArrayLike<number>,
  width: number,
  height: number,
  threshold = 8,
): { x: number; y: number; width: number; height: number } | null {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const a = pixels[(y * width + x) * 4 + 3] ?? 0;
      if (a <= threshold) continue;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }
  if (maxX < minX || maxY < minY) return null;
  return {
    x: minX,
    y: minY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
  };
}

export function convertTypeToShape(src: TypeConvertSource): ShapeConvertResult {
  const b =
    src.bounds ??
    estimateTypeBounds(src.text, src.fontSize, {
      x: src.originX ?? 0,
      y: src.originY ?? 0,
    });
  return {
    kind: 'shape',
    name: `Shape from ${src.text.slice(0, 24) || 'Type'}`,
    fromLayerId: src.layerId,
    pathHint: 'text-outline-contour',
    fill: 'current',
    bounds: b,
    note: 'shape from type · contour via host alpha + selection_to_path',
  };
}

export function convertTypeToWorkPath(src: TypeConvertSource): WorkPathConvertResult {
  const rect =
    src.bounds ??
    estimateTypeBounds(src.text, src.fontSize, {
      x: src.originX ?? 0,
      y: src.originY ?? 0,
    });
  return {
    kind: 'workPath',
    fromLayerId: src.layerId,
    closed: true,
    rect,
    contour: true,
    note: 'work path from type alpha contour (Moore); FreeType outline deferred',
  };
}

/** Anti-alias method labels (PS parity names). */
export const ANTI_ALIAS_METHODS = [
  'none',
  'sharp',
  'crisp',
  'strong',
  'smooth',
] as const;

export type AntiAliasMethod = (typeof ANTI_ALIAS_METHODS)[number];

/**
 * Soften edge alpha of a straight RGBA buffer per anti-alias method.
 * Pure adversarial kernel — not Adobe's AA tables.
 */
export function applyAntiAliasRgba(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  method: AntiAliasMethod,
): void {
  if (method === 'none' || width < 2 || height < 2) return;
  // Strength scales box-filter radius on alpha.
  const radius =
    method === 'sharp' ? 0 : method === 'crisp' ? 1 : method === 'strong' ? 2 : 1;
  if (radius === 0) {
    // Sharp: threshold semi-transparent alpha harder.
    for (let i = 0; i < width * height; i++) {
      const a = rgba[i * 4 + 3] ?? 0;
      rgba[i * 4 + 3] = a < 96 ? 0 : a > 160 ? 255 : a;
    }
    return;
  }
  const src = new Uint8Array(rgba);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0;
      let n = 0;
      for (let oy = -radius; oy <= radius; oy++) {
        for (let ox = -radius; ox <= radius; ox++) {
          const sx = x + ox;
          const sy = y + oy;
          if (sx < 0 || sy < 0 || sx >= width || sy >= height) continue;
          sum += src[(sy * width + sx) * 4 + 3] ?? 0;
          n += 1;
        }
      }
      const soft = n > 0 ? Math.round(sum / n) : 0;
      const o = (y * width + x) * 4 + 3;
      if (method === 'strong') {
        rgba[o] = Math.min(255, Math.round(soft * 1.15));
      } else {
        rgba[o] = soft;
      }
    }
  }
}
