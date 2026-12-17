/**
 * CMYK → RGB import — **P4-14**, Spine A5 / ADR-014.
 * Simple undercolour-removal style conversion; provenance note is mandatory.
 */

export interface CmykToRgbResult {
  readonly rgba: Uint8ClampedArray;
  readonly width: number;
  readonly height: number;
  /** Non-dismissable UI note. */
  readonly provenanceNote: string;
}

export const CMYK_PROVENANCE_NOTE =
  'This document was converted from CMYK to RGB on import. ' +
  'Original CMYK values are not preserved for editing. Soft-proof in Photoshop for print accuracy.';

/**
 * Convert planar CMYK (0–255, Photoshop inverted often) to straight RGBA8.
 * `inverted`: Photoshop stores 0=full ink.
 */
export function cmykPlanesToRgba(
  width: number,
  height: number,
  c: Uint8Array,
  m: Uint8Array,
  y: Uint8Array,
  k: Uint8Array,
  inverted = true,
): CmykToRgbResult {
  const n = width * height;
  if (c.length < n || m.length < n || y.length < n || k.length < n) {
    throw new Error('CMYK plane length mismatch');
  }
  if (width < 1 || height < 1) {
    throw new Error('invalid CMYK dimensions');
  }
  const rgba = new Uint8ClampedArray(n * 4);
  for (let i = 0; i < n; i++) {
    let C = c[i]! / 255;
    let M = m[i]! / 255;
    let Y = y[i]! / 255;
    let K = k[i]! / 255;
    if (inverted) {
      C = 1 - C;
      M = 1 - M;
      Y = 1 - Y;
      K = 1 - K;
    }
    const r = 1 - Math.min(1, C * (1 - K) + K);
    const g = 1 - Math.min(1, M * (1 - K) + K);
    const b = 1 - Math.min(1, Y * (1 - K) + K);
    rgba[i * 4] = Math.round(r * 255);
    rgba[i * 4 + 1] = Math.round(g * 255);
    rgba[i * 4 + 2] = Math.round(b * 255);
    rgba[i * 4 + 3] = 255;
  }
  return {
    rgba,
    width,
    height,
    provenanceNote: CMYK_PROVENANCE_NOTE,
  };
}
