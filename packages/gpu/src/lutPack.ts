/**
 * Display LUT packing for GPU upload — **P2-09**.
 *
 * Matches `psyclone_core::filters::pack_lut_texture` / `RgbLut` layout:
 * 256×1 RGBA8 texels, channels independent, alpha always 255.
 * WGSL consumer: `packages/gpu/shaders/adjust/lut.wgsl`.
 */

/** Invert LUT — complement each channel (display Invert Preview). */
export function packInvertLutRgba8(): Uint8Array {
  const out = new Uint8Array(256 * 4);
  for (let i = 0; i < 256; i++) {
    const o = i * 4;
    const v = 255 - i;
    out[o] = v;
    out[o + 1] = v;
    out[o + 2] = v;
    out[o + 3] = 255;
  }
  return out;
}

/** Identity LUT (no-op present). */
export function packIdentityLutRgba8(): Uint8Array {
  const out = new Uint8Array(256 * 4);
  for (let i = 0; i < 256; i++) {
    const o = i * 4;
    out[o] = i;
    out[o + 1] = i;
    out[o + 2] = i;
    out[o + 3] = 255;
  }
  return out;
}

/**
 * Posterize-style 1D LUT (P3-19) — separable channel quantize.
 * `levels` must be ≥ 2.
 */
export function packPosterizeLutRgba8(levels: number): Uint8Array {
  const n = Math.max(2, levels | 0);
  const out = new Uint8Array(256 * 4);
  for (let i = 0; i < 256; i++) {
    const x = i / 255;
    const q = Math.round(x * (n - 1)) / (n - 1);
    const v = Math.round(q * 255);
    const o = i * 4;
    out[o] = v;
    out[o + 1] = v;
    out[o + 2] = v;
    out[o + 3] = 255;
  }
  return out;
}

/**
 * Threshold LUT — binary cut at `level` (0..=255).
 */
export function packThresholdLutRgba8(level: number): Uint8Array {
  const t = Math.max(0, Math.min(255, level | 0));
  const out = new Uint8Array(256 * 4);
  for (let i = 0; i < 256; i++) {
    const v = i >= t ? 255 : 0;
    const o = i * 4;
    out[o] = v;
    out[o + 1] = v;
    out[o + 2] = v;
    out[o + 3] = 255;
  }
  return out;
}

export type DisplayLutKind = 'none' | 'invert' | 'posterize' | 'threshold';

/** Pack any supported display LUT for GPU TEXTURE1. */
export function packDisplayLutRgba8(
  kind: DisplayLutKind,
  param = 0,
): Uint8Array | null {
  switch (kind) {
    case 'none':
      return null;
    case 'invert':
      return packInvertLutRgba8();
    case 'posterize':
      return packPosterizeLutRgba8(param >= 2 ? param : 2);
    case 'threshold':
      return packThresholdLutRgba8(param > 0 ? param : 128);
    default:
      return null;
  }
}
