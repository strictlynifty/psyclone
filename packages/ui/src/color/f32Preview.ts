/**
 * 32-bit preview options — **P6-10**, Spine A2.
 * Numbers only (Rule 2). Applied as a display-side exposure on present post-process.
 */

export interface F32PreviewState {
  /** Exposure stops (−5 … +5). 0 = identity. */
  readonly exposure: number;
  /** Whether preview applies (only meaningful for 32-bit docs). */
  readonly enabled: boolean;
}

let exposure = 0;
let enabled = true;

export function getF32Preview(): F32PreviewState {
  return { exposure, enabled };
}

export function setF32PreviewExposure(stops: number): void {
  exposure = Math.min(5, Math.max(-5, stops));
}

export function setF32PreviewEnabled(on: boolean): void {
  enabled = on;
}

/**
 * Multiplier for display RGB from exposure stops: 2^stops.
 * Alpha unchanged. Pure math for tests.
 */
export function exposureMultiplier(stops: number): number {
  return Math.pow(2, stops);
}

/**
 * Apply exposure to a straight RGBA8 buffer in place (display-referred).
 * Used when document bitDepth is 32 and preview is enabled.
 */
export function applyF32PreviewRgba8(
  rgba: Uint8ClampedArray | Uint8Array,
  stops: number,
): void {
  if (Math.abs(stops) < 1e-6) return;
  const m = exposureMultiplier(stops);
  const n = Math.floor(rgba.length / 4);
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    for (let c = 0; c < 3; c++) {
      const v = (rgba[o + c]! / 255) * m;
      rgba[o + c] = Math.round(Math.min(1, Math.max(0, v)) * 255);
    }
  }
}
