/**
 * Client-side font fallback itemize mirror — **P3-16**.
 * Core owns the authoritative policy (`text::fallback`); this helps Type panel /
 * glyph probe show substitutions without holding font blobs in React.
 */

export type ScriptRole =
  | 'latin'
  | 'greek'
  | 'cyrillic'
  | 'hebrew'
  | 'arabic'
  | 'hangul'
  | 'thai'
  | 'cjk'
  | 'emoji'
  | 'common'
  | 'other';

export function scriptOfCodepoint(cp: number): ScriptRole {
  if ((cp >= 0x0000 && cp <= 0x024f) || (cp >= 0x1e00 && cp <= 0x1eff)) return 'latin';
  if (cp >= 0x0370 && cp <= 0x03ff) return 'greek';
  if ((cp >= 0x0400 && cp <= 0x04ff) || (cp >= 0x0500 && cp <= 0x052f)) return 'cyrillic';
  if (cp >= 0x0590 && cp <= 0x05ff) return 'hebrew';
  if (
    (cp >= 0x0600 && cp <= 0x06ff) ||
    (cp >= 0x0750 && cp <= 0x077f) ||
    (cp >= 0x08a0 && cp <= 0x08ff)
  ) {
    return 'arabic';
  }
  if (cp >= 0x0e00 && cp <= 0x0e7f) return 'thai';
  if (
    (cp >= 0xac00 && cp <= 0xd7af) ||
    (cp >= 0x1100 && cp <= 0x11ff) ||
    (cp >= 0x3130 && cp <= 0x318f)
  ) {
    return 'hangul';
  }
  if (
    (cp >= 0x4e00 && cp <= 0x9fff) ||
    (cp >= 0x3400 && cp <= 0x4dbf) ||
    (cp >= 0x3000 && cp <= 0x30ff) ||
    (cp >= 0xff00 && cp <= 0xffef)
  ) {
    return 'cjk';
  }
  if (
    (cp >= 0x1f300 && cp <= 0x1faff) ||
    (cp >= 0x2600 && cp <= 0x27bf) ||
    (cp >= 0xfe00 && cp <= 0xfe0f)
  ) {
    return 'emoji';
  }
  if (
    (cp >= 0x0300 && cp <= 0x036f) ||
    cp === 0x20 ||
    cp === 0x09 ||
    cp === 0x0a ||
    cp === 0x0d
  ) {
    return 'common';
  }
  if (cp < 0x80) return 'latin';
  return 'other';
}

export type FallbackRunClient = {
  readonly text: string;
  readonly script: ScriptRole;
  readonly charStart: number;
  readonly charLen: number;
};

/** Contiguous script runs (Common inherits previous) — mirrors core itemize shape. */
export function itemizeScripts(text: string): FallbackRunClient[] {
  const runs: FallbackRunClient[] = [];
  let prev: ScriptRole | null = null;
  let buf = '';
  let start = 0;
  let i = 0;
  for (const ch of text) {
    let scr = scriptOfCodepoint(ch.codePointAt(0) ?? 0);
    if (scr === 'common') scr = prev ?? 'latin';
    if (buf && scr !== prev) {
      runs.push({ text: buf, script: prev!, charStart: start, charLen: [...buf].length });
      start = i;
      buf = '';
    }
    buf += ch;
    prev = scr;
    i += 1;
  }
  if (buf && prev) {
    runs.push({ text: buf, script: prev, charStart: start, charLen: [...buf].length });
  }
  return runs;
}

/**
 * Summarize multi-script coverage for status line.
 * Original family is always returned as-is for PSD honesty.
 */
export function fallbackStatusLine(
  text: string,
  originalFamily: string,
): { originalFamily: string; runCount: number; scripts: string; multiScript: boolean } {
  const runs = itemizeScripts(text);
  const scripts = [...new Set(runs.map((r) => r.script))].join('+');
  return {
    originalFamily,
    runCount: runs.length,
    scripts,
    multiScript: runs.length > 1,
  };
}
