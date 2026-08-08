/**
 * Soft-proof present post-process — **P6-19**.
 * Operates on viewport canvas pixels after blit (imperative path; not React state).
 * Honest approximations: paper white = slight dim; gamut warning = clip/saturation highlight.
 * Also applies **P6-10** 32-bit preview exposure when document is F32.
 */

import {
  applyF32PreviewRgba8,
  getF32Preview,
} from './f32Preview.js';
import {
  proofGamutWarningActive,
  proofPaperWhiteActive,
  proofPresentActive,
} from './proofSession.js';

const PAPER = 0.92;
/** Magenta overlay for out-of-gamut / clip warning (PS-like). */
const WARN_R = 255;
const WARN_G = 0;
const WARN_B = 255;

/**
 * Apply soft-proof post-process in place on a 2D canvas covering the letterboxed doc rect.
 * No-op when proof is off. Safe when getImageData fails (jsdom).
 */
export function applyProofPresentToCanvas(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  dw: number,
  dh: number,
  /** Document bit depth for P6-10 32-bit preview exposure. */
  docBitDepth: 8 | 16 | 32 = 8,
): void {
  const f32Prev = getF32Preview();
  const wantF32 =
    docBitDepth === 32 && f32Prev.enabled && Math.abs(f32Prev.exposure) > 1e-6;
  if (!proofPresentActive() && !wantF32) return;
  if (dw < 1 || dh < 1) return;
  const x = Math.max(0, Math.floor(ox));
  const y = Math.max(0, Math.floor(oy));
  const w = Math.max(1, Math.floor(dw));
  const h = Math.max(1, Math.floor(dh));
  let img: ImageData;
  try {
    img = ctx.getImageData(x, y, w, h);
  } catch {
    return;
  }
  const data = img.data;
  if (wantF32) {
    applyF32PreviewRgba8(data, f32Prev.exposure);
  }
  if (proofPresentActive()) {
    const paper = proofPaperWhiteActive();
    const gamut = proofGamutWarningActive();
    for (let i = 0; i < data.length; i += 4) {
      let r = data[i]!;
      let g = data[i + 1]!;
      let b = data[i + 2]!;
      const a = data[i + 3]!;
      if (a === 0) continue;
      if (paper) {
        r = Math.round(r * PAPER);
        g = Math.round(g * PAPER);
        b = Math.round(b * PAPER * 0.98); // slight warm paper
      }
      if (gamut) {
        // Crude OOG: channel at 8-bit rail with saturation (clipped gamut proxy).
        const maxc = Math.max(r, g, b);
        const minc = Math.min(r, g, b);
        const sat = maxc - minc;
        const clipped = maxc >= 252 || minc <= 3;
        if (clipped && sat > 8) {
          // Blend toward magenta warning.
          r = Math.round(r * 0.35 + WARN_R * 0.65);
          g = Math.round(g * 0.35 + WARN_G * 0.65);
          b = Math.round(b * 0.35 + WARN_B * 0.65);
        }
      }
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
    }
  }
  try {
    ctx.putImageData(img, x, y);
  } catch {
    /* ignore */
  }
}
