/**
 * Missing-font detection helpers — **P4-13** / Phase 3 exit #6 partial.
 * Pure policy over glyph-ink results; preserves original family names.
 */

import { measureGlyphInk } from './glyphInk.js';
import { mergeFontMap, type MissingFontEntry } from '../../dialogs/MissingFonts.js';

/** Sample used to probe whether a family produces any ink on this host. */
export const FONT_PROBE_SAMPLE = 'Ag汉字😀';

/**
 * Probe whether `family` yields canvas ink for a multi-script sample.
 * Returns true when the family appears missing / tofu on this host.
 */
export function isFamilyMissingInk(
  family: string,
  sample = FONT_PROBE_SAMPLE,
  sizePx = 40,
): boolean {
  const ink = measureGlyphInk(sample, family, sizePx);
  // No document / no 2d → do not claim missing (headless tests).
  if (ink.reason === 'no document' || ink.reason === 'no 2d') return false;
  return !ink.ok;
}

/**
 * Build MissingFonts entries for families that produce no ink.
 * Original names are always preserved (never dropped).
 */
export function detectMissingFamilies(
  families: readonly string[],
  replacements: Readonly<Record<string, string>> = {},
  sample = FONT_PROBE_SAMPLE,
): MissingFontEntry[] {
  const missing: string[] = [];
  const seen = new Set<string>();
  for (const f of families) {
    const name = f.trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    if (isFamilyMissingInk(name, sample)) missing.push(name);
  }
  return mergeFontMap(missing, replacements);
}

/**
 * Display family for bake: prefer replacement when present, else original.
 * Original remains the round-trip / typeMeta family.
 */
export function displayFamilyForBake(
  originalFamily: string,
  replacements: Readonly<Record<string, string>>,
): string {
  return replacements[originalFamily] ?? originalFamily;
}

/**
 * Host glyph-ink report for exit #6 partial (single OS).
 * Full 3-OS proof still requires running this on macOS/Linux matrices.
 */
export function hostGlyphInkReport(): {
  platform: string;
  latinOk: boolean;
  cjkOk: boolean;
  emojiOk: boolean;
  hangulOk: boolean;
  cyrillicOk: boolean;
  zeroTofuLikely: boolean;
  note: string;
} {
  const latin = measureGlyphInk('Ag', 'Segoe UI', 40);
  const cjk = measureGlyphInk('汉字', 'Microsoft YaHei', 40);
  const emoji = measureGlyphInk('😀', 'Segoe UI Emoji', 40);
  const hangul = measureGlyphInk('한글', 'Malgun Gothic', 40);
  const cyrillic = measureGlyphInk('Привет', 'Segoe UI', 40);
  const platform =
    typeof navigator !== 'undefined' ? navigator.platform || 'unknown' : 'unknown';
  const zeroTofuLikely = latin.ok && cjk.ok && emoji.ok;
  return {
    platform,
    latinOk: latin.ok,
    cjkOk: cjk.ok,
    emojiOk: emoji.ok,
    hangulOk: hangul.ok,
    cyrillicOk: cyrillic.ok,
    zeroTofuLikely,
    note: zeroTofuLikely
      ? 'Host produced ink for Latin+CJK+emoji (partial #6; not 3-OS proof).'
      : 'Host missing ink for one or more scripts — open Missing Fonts / check system faces.',
  };
}
