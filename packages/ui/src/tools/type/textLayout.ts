/**
 * Client-side text layout helpers aligned with core `text::layout_lines` stubs.
 * Used for re-edit box sizing estimates when rustybuzz face data is unavailable.
 * When Local Font Access loads a face, prefer `measureHostAdvances` (P3-16).
 * Core owns rustybuzz shaping when a font blob is supplied (P3-15).
 */

export interface StubGlyphRun {
  advances: number[];
  fontSize: number;
  /** Optional mark offsets (core rustybuzz path when available). */
  xOffsets?: number[];
  yOffsets?: number[];
}

/** Half-em advance stub matching core `shape_text` without a face. */
export function stubAdvances(text: string, fontSize: number): StubGlyphRun {
  const n = [...text].length;
  return {
    advances: Array.from({ length: n }, () => fontSize * 0.5),
    fontSize,
    xOffsets: [],
    yOffsets: [],
  };
}

export type AdvanceSource = 'core' | 'host' | 'stub';

/**
 * Prefer core rustybuzz with host OpenType bytes (**P3-15**), then canvas
 * measureText via Local Font Access, then half-em stub.
 * Pure regarding React — no state, may use canvas/document.fonts/core.
 */
export async function resolveAdvances(
  text: string,
  family: string,
  fontSize: number,
): Promise<{
  advances: number[];
  source: AdvanceSource;
  xOffsets?: number[];
  yOffsets?: number[];
}> {
  // Core rustybuzz when face bytes + shapeText transport are available.
  try {
    const shaped = await resolveCoreShaped(text, family, fontSize);
    if (shaped) return shaped;
  } catch {
    /* core / platform unavailable */
  }
  try {
    const { measureHostAdvances } = await import('@psyclone/platform');
    const host = await measureHostAdvances(text, family, fontSize);
    if (host && host.length === [...text].length) {
      return { advances: host, source: 'host' };
    }
  } catch {
    /* platform unavailable in tests */
  }
  return { advances: stubAdvances(text, fontSize).advances, source: 'stub' };
}

/** Cache host face base64 by family (never store in React). */
const fontB64Cache = new Map<string, string | null>();

async function loadHostFontB64(family: string): Promise<string | null> {
  if (fontB64Cache.has(family)) return fontB64Cache.get(family) ?? null;
  try {
    const { loadHostFontData, canLoadHostFontData } = await import(
      '@psyclone/platform'
    );
    if (!canLoadHostFontData()) {
      fontB64Cache.set(family, null);
      return null;
    }
    const data = await loadHostFontData(family);
    if (!data) {
      fontB64Cache.set(family, null);
      return null;
    }
    const bytes = new Uint8Array(data);
    // Chunked btoa for large faces.
    const chunk = 0x8000;
    let bin = '';
    for (let i = 0; i < bytes.length; i += chunk) {
      const slice = bytes.subarray(i, Math.min(i + chunk, bytes.length));
      for (let j = 0; j < slice.length; j++) {
        bin += String.fromCharCode(slice[j]!);
      }
    }
    const b64 = btoa(bin);
    fontB64Cache.set(family, b64);
    return b64;
  } catch {
    fontB64Cache.set(family, null);
    return null;
  }
}

async function resolveCoreShaped(
  text: string,
  family: string,
  fontSize: number,
): Promise<{
  advances: number[];
  source: 'core';
  xOffsets: number[];
  yOffsets: number[];
} | null> {
  if (!text) {
    return { advances: [], source: 'core', xOffsets: [], yOffsets: [] };
  }
  const { coreHandle } = await import('../../app/coreConnection.js');
  const handle = coreHandle();
  if (!handle?.shapeText) return null;
  const fontB64 = await loadHostFontB64(family);
  // Still call core without a face when unavailable — validates path; may stub.
  const { isOk } = await import('@psyclone/core-bindings');
  const res = await handle.shapeText({
    text,
    fontSize,
    fontB64,
    faceIndex: 0,
  });
  if (!isOk(res)) return null;
  const run = res.value;
  if (!run.advances?.length && text.length > 0) return null;
  // Prefer shaped path when we had a face; if stub (no face) and advances are
  // uniform half-em, let host/canvas path try for better metrics.
  if (!fontB64) {
    const half = fontSize * 0.5;
    const allHalf = run.advances.every((a) => Math.abs(a - half) < 1e-3);
    if (allHalf) return null;
  }
  return {
    advances: run.advances,
    source: 'core',
    xOffsets: run.xOffsets ?? [],
    yOffsets: run.yOffsets ?? [],
  };
}

export function totalAdvance(advances: readonly number[]): number {
  return advances.reduce((a, b) => a + b, 0);
}

export function layoutStubPositions(
  run: StubGlyphRun,
  originX: number,
  originY: number,
  maxWidth?: number,
  leading = 0,
): Array<{ x: number; y: number }> {
  const positions: Array<{ x: number; y: number }> = [];
  let x = originX;
  let y = originY;
  const maxW = maxWidth ?? Number.POSITIVE_INFINITY;
  const lineH = run.fontSize + Math.max(0, leading);
  for (let i = 0; i < run.advances.length; i++) {
    const adv = run.advances[i] ?? 0;
    if (x - originX + adv > maxW && x > originX) {
      x = originX;
      y += lineH;
    }
    const ox = run.xOffsets?.[i] ?? 0;
    const oy = run.yOffsets?.[i] ?? 0;
    positions.push({ x: x + ox, y: y + oy });
    x += adv;
  }
  return positions;
}

export function measureStubWidth(text: string, fontSize: number): number {
  return stubAdvances(text.replace(/\n/g, ''), fontSize).advances.reduce((a, b) => a + b, 0);
}

/**
 * Word-wrap by measuring each trial word via a width function (adversarial pure).
 * Explicit `\n` force breaks. Same policy as canvas `wrapTextLines`.
 */
export function wrapTextByWidthFn(
  text: string,
  maxWidth: number,
  measure: (s: string) => number,
): string[] {
  if (!text) return [];
  if (maxWidth < 1) return text.split('\n');
  const paragraphs = text.split('\n');
  const out: string[] = [];
  for (const para of paragraphs) {
    if (!para) {
      out.push('');
      continue;
    }
    const words = para.split(/(\s+)/);
    let line = '';
    for (const word of words) {
      const trial = line + word;
      if (measure(trial) <= maxWidth || !line) {
        line = trial;
      } else {
        out.push(line.replace(/\s+$/, ''));
        line = word.replace(/^\s+/, '');
      }
    }
    out.push(line.replace(/\s+$/, ''));
  }
  return out.length > 0 ? out : [''];
}

/**
 * Sum advances over a codepoint range [start, end).
 */
export function sumAdvances(
  advances: readonly number[],
  start: number,
  end: number,
): number {
  let w = 0;
  const lo = Math.max(0, start);
  const hi = Math.min(advances.length, end);
  for (let i = lo; i < hi; i++) w += advances[i] ?? 0;
  return w;
}

/**
 * Word-wrap using per-codepoint advances (aligned with `[...text]`).
 * Index-based measure (not substring search) so repeated tokens stay correct.
 * Falls back to `\n` split when lengths mismatch.
 */
export function wrapTextWithAdvances(
  text: string,
  advances: readonly number[],
  maxWidth: number,
): string[] {
  const chars = [...text];
  if (chars.length !== advances.length || maxWidth < 1) {
    return text.split('\n');
  }
  const out: string[] = [];
  // Process paragraph by paragraph (codepoints)
  let i = 0;
  while (i <= chars.length) {
    // Collect one paragraph [i, j) excluding the newline
    if (i === chars.length) break;
    let j = i;
    while (j < chars.length && chars[j] !== '\n') j++;
    const para = chars.slice(i, j).join('');
    const paraAdv = advances.slice(i, j);
    if (!para) {
      out.push('');
    } else {
      const words = para.split(/(\s+)/);
      let line = '';
      let lineStart = 0; // codepoint index into para
      let cursor = 0;
      for (const word of words) {
        const wChars = [...word];
        const wordStart = cursor;
        const wordEnd = cursor + wChars.length;
        const trialStart = lineStart;
        const trialEnd = wordEnd;
        const trialW = sumAdvances(paraAdv, trialStart, trialEnd);
        if (trialW <= maxWidth || !line) {
          line += word;
          cursor = wordEnd;
        } else {
          out.push(line.replace(/\s+$/, ''));
          // start new line with word (trim leading space tokens)
          const trimmed = word.replace(/^\s+/, '');
          const trimSkip = wChars.length - [...trimmed].length;
          line = trimmed;
          lineStart = wordStart + trimSkip;
          cursor = wordEnd;
        }
      }
      out.push(line.replace(/\s+$/, ''));
    }
    // skip newline
    i = j < chars.length && chars[j] === '\n' ? j + 1 : j;
    if (j >= chars.length) break;
  }
  return out.length > 0 ? out : [''];
}

/**
 * Build a measure fn from per-codepoint advances of `sourceText` (must match).
 * Uses first-occurrence search; prefer `sumAdvances` / `wrapTextWithAdvances` for wrap.
 */
export function measureFnFromAdvances(
  sourceText: string,
  advances: readonly number[],
): (s: string) => number {
  const chars = [...sourceText];
  if (chars.length !== advances.length) {
    return (s) => [...s].length * ((advances[0] ?? 10) || 10);
  }
  const prefix: number[] = [0];
  for (const a of advances) {
    prefix.push(prefix[prefix.length - 1]! + a);
  }
  return (s: string) => {
    if (!s) return 0;
    const needle = [...s];
    outer: for (let i = 0; i + needle.length <= chars.length; i++) {
      for (let j = 0; j < needle.length; j++) {
        if (chars[i + j] !== needle[j]) continue outer;
      }
      return prefix[i + needle.length]! - prefix[i]!;
    }
    const avg =
      advances.reduce((a, b) => a + b, 0) / Math.max(1, advances.length);
    return needle.length * avg;
  };
}

export function estimateTypeBox(
  text: string,
  fontSize: number,
  boxW?: number,
  advances?: readonly number[],
): { width: number; height: number; lines?: string[] } {
  const lineH = fontSize * 1.25;
  const body = text;
  if (boxW !== undefined && boxW > 0) {
    let lines: string[];
    if (advances && advances.length === [...body].length) {
      lines = wrapTextWithAdvances(body, advances, boxW);
    } else {
      // Rough wrap: chars per line ≈ boxW / (0.5 * size)
      const cpl = Math.max(1, Math.floor(boxW / (fontSize * 0.5)));
      lines = [];
      for (const line of body.split('\n')) {
        const n = Math.max(1, [...line].length);
        const rows = Math.ceil(n / cpl);
        if (!line) {
          lines.push('');
          continue;
        }
        const chs = [...line];
        for (let r = 0; r < rows; r++) {
          lines.push(chs.slice(r * cpl, (r + 1) * cpl).join(''));
        }
      }
    }
    return {
      width: boxW,
      height: Math.max(lineH, lines.length * lineH),
      lines,
    };
  }
  if (advances && advances.length === [...body].length) {
    const measure = measureFnFromAdvances(body, advances);
    let maxW = 0;
    for (const line of body.split('\n')) {
      maxW = Math.max(maxW, measure(line));
    }
    const nLines = Math.max(1, body.split('\n').length);
    return {
      width: Math.max(8, maxW),
      height: Math.max(lineH, nLines * lineH),
      lines: body.split('\n'),
    };
  }
  let maxW = 0;
  const lines = body.split('\n');
  for (const line of lines) {
    maxW = Math.max(maxW, measureStubWidth(line, fontSize));
  }
  return {
    width: Math.max(8, maxW),
    height: Math.max(lineH, lines.length * lineH),
    lines,
  };
}

/** Async box estimate using core/host/stub advances (**P3-15**). */
export async function estimateTypeBoxResolved(
  text: string,
  family: string,
  fontSize: number,
  boxW?: number,
): Promise<{
  width: number;
  height: number;
  lines?: string[];
  source: AdvanceSource;
}> {
  // Shape without newlines for wrap fidelity, then map — for multi-line, shape full text.
  const shaped = await resolveAdvances(text, family, fontSize);
  const box = estimateTypeBox(text, fontSize, boxW, shaped.advances);
  return { ...box, source: shaped.source };
}
