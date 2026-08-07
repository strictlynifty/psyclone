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
