/**
 * Type convert helpers — **P3-18**.
 * Structure-only: produce shape/path descriptors from live type meta.
 * No pixels in React; paint host rasterize remains separate.
 */

export type TypeConvertSource = {
  readonly layerId: string;
  readonly text: string;
  readonly fontFamily: string;
  readonly fontSize: number;
  readonly point: boolean;
  readonly bounds?: { x: number; y: number; width: number; height: number };
};

export type ShapeConvertResult = {
  readonly kind: 'shape';
  readonly name: string;
  readonly fromLayerId: string;
  readonly pathHint: 'text-outline-approx';
  readonly fill: 'current';
  readonly note: string;
};

export type WorkPathConvertResult = {
  readonly kind: 'workPath';
  readonly fromLayerId: string;
  readonly closed: boolean;
  readonly rect: { x: number; y: number; width: number; height: number };
  readonly note: string;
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

export function convertTypeToShape(src: TypeConvertSource): ShapeConvertResult {
  return {
    kind: 'shape',
    name: `Shape from ${src.text.slice(0, 24) || 'Type'}`,
    fromLayerId: src.layerId,
    pathHint: 'text-outline-approx',
    fill: 'current',
    note: 'vector outline placeholder — paint host traces alpha contour later',
  };
}

export function convertTypeToWorkPath(src: TypeConvertSource): WorkPathConvertResult {
  const rect =
    src.bounds ??
    estimateTypeBounds(src.text, src.fontSize, { x: 0, y: 0 });
  return {
    kind: 'workPath',
    fromLayerId: src.layerId,
    closed: true,
    rect,
    note: 'work path from type bounds (rect); full glyph paths need engine outline',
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
