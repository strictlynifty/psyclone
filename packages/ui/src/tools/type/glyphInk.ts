/**
 * Glyph ink probe — exit #6 partial (render proof on hosts with canvas 2d).
 * Does not load fonts from disk; relies on system font fallback for multi-script.
 */

import { typePreviewFontStack } from '@psyclone/platform';

export type GlyphInkResult = {
  readonly ok: boolean;
  readonly opaquePixels: number;
  readonly width: number;
  readonly height: number;
  readonly reason?: string;
};

/**
 * Draw `text` and count non-zero alpha pixels.
 * Returns ok=false when canvas 2d unavailable (jsdom without canvas).
 */
export function measureGlyphInk(
  text: string,
  family = 'sans-serif',
  sizePx = 48,
): GlyphInkResult {
  if (typeof document === 'undefined') {
    return { ok: false, opaquePixels: 0, width: 0, height: 0, reason: 'no document' };
  }
  const w = Math.max(64, Math.ceil(sizePx * Math.max(2, text.length) * 0.75));
  const h = Math.max(64, Math.ceil(sizePx * 1.5));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) {
    return { ok: false, opaquePixels: 0, width: w, height: h, reason: 'no 2d' };
  }
  ctx.clearRect(0, 0, w, h);
  // Multi-script CSS stack (emoji/CJK/Hangul) — same policy as type commit preview.
  ctx.font = `600 ${sizePx}px ${typePreviewFontStack(family)}`;
  ctx.fillStyle = '#000';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(text, 8, h / 2);
  const img = ctx.getImageData(0, 0, w, h);
  let opaque = 0;
  for (let i = 3; i < img.data.length; i += 4) {
    if ((img.data[i] ?? 0) > 8) opaque += 1;
  }
  return {
    ok: opaque > 0,
    opaquePixels: opaque,
    width: w,
    height: h,
    reason: opaque > 0 ? undefined : 'no ink (tofu or blank canvas)',
  };
}

/** Exit #6 smoke: multi-script samples should produce ink on a good host. */
export function glyphInkSuite(): {
  latin: GlyphInkResult;
  cjk: GlyphInkResult;
  emoji: GlyphInkResult;
  hangul: GlyphInkResult;
  cyrillic: GlyphInkResult;
  allHaveInk: boolean;
  /** Core Latin+CJK+emoji gate (historical). */
  coreHaveInk: boolean;
} {
  const latin = measureGlyphInk('Ag', 'Segoe UI', 40);
  const cjk = measureGlyphInk('汉字', 'Microsoft YaHei', 40);
  const emoji = measureGlyphInk('😀', 'Segoe UI Emoji', 40);
  const hangul = measureGlyphInk('한글', 'Malgun Gothic', 40);
  const cyrillic = measureGlyphInk('Привет', 'Segoe UI', 40);
  const coreHaveInk = latin.ok && cjk.ok && emoji.ok;
  return {
    latin,
    cjk,
    emoji,
    hangul,
    cyrillic,
    coreHaveInk,
    allHaveInk: coreHaveInk && hangul.ok && cyrillic.ok,
  };
}
