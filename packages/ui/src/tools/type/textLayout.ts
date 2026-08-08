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

/**
 * Prefer host-measured advances; fall back to half-em stub.
 * Pure regarding React — no state, may use canvas/document.fonts.
 */
export async function resolveAdvances(
  text: string,
  family: string,
  fontSize: number,
): Promise<{ advances: number[]; source: 'host' | 'stub' }> {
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

export function estimateTypeBox(
  text: string,
  fontSize: number,
  boxW?: number,
): { width: number; height: number } {
  const lines = text.split('\n');
  const lineH = fontSize * 1.25;
  if (boxW !== undefined && boxW > 0) {
    // Rough wrap: chars per line ≈ boxW / (0.5 * size)
    const cpl = Math.max(1, Math.floor(boxW / (fontSize * 0.5)));
    let rows = 0;
    for (const line of lines) {
      const n = Math.max(1, [...line].length);
      rows += Math.ceil(n / cpl);
    }
    return { width: boxW, height: Math.max(lineH, rows * lineH) };
  }
  let maxW = 0;
  for (const line of lines) {
    maxW = Math.max(maxW, measureStubWidth(line, fontSize));
  }
  return {
    width: Math.max(8, maxW),
    height: Math.max(lineH, lines.length * lineH),
  };
}
