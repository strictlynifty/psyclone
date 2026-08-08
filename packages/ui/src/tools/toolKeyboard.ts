/**
 * Tool / brush keyboard pure helpers — `02` §10.
 * No DOM; used by AppShell dispatch.
 */

/** Tools that use brush size/hardness/opacity digit shortcuts. */
export const PAINTING_TOOL_IDS = new Set([
  'brush',
  'pencil',
  'eraser',
  'backgroundEraser',
  'clone',
  'spotHeal',
  'heal',
  'smudge',
  'quickSelect',
]);

/** Single-letter tool accelerators (no modifiers). */
export const TOOL_LETTER_MAP: Readonly<Record<string, string>> = {
  v: 'move',
  b: 'brush',
  e: 'eraser',
  s: 'clone',
  j: 'spotHeal',
  g: 'bucket',
  w: 'wand',
  m: 'marquee',
  l: 'lasso',
  p: 'pen',
  a: 'pathSelect',
  t: 'type',
  u: 'shape',
  i: 'eyedropper',
  h: 'hand',
  z: 'zoom',
  y: 'pencil',
  c: 'crop', // may be inactive — still select if present
  r: 'rotate', // optional
  o: 'dodge', // optional
};

/**
 * Brush diameter step — PS-like: larger absolute steps for larger brushes.
 */
export function stepBrushSize(sizePx: number, direction: 1 | -1): number {
  const s = Math.max(1, Math.round(sizePx));
  let step: number;
  if (s < 10) step = 1;
  else if (s < 50) step = 2;
  else if (s < 100) step = 5;
  else if (s < 200) step = 10;
  else step = 25;
  return Math.max(1, Math.min(500, s + direction * step));
}

/** Hardness in 0–100; Shift+[ / ] steps by 25. */
export function stepBrushHardness(hardness: number, direction: 1 | -1): number {
  const h = Math.max(0, Math.min(100, Math.round(hardness)));
  return Math.max(0, Math.min(100, h + direction * 25));
}

/**
 * Opacity digit entry (PS: 1…0 = 10…100; two digits = exact %).
 * @returns next buffer and optional commit percent 0–100
 */
export function opacityDigitStep(
  buf: string,
  key: string,
): { buf: string; commitPct: number | null } {
  if (!/^[0-9]$/.test(key)) return { buf, commitPct: null };
  const next = (buf + key).slice(-2);
  if (next.length === 1) {
    // Single digit: wait for second (caller sets timeout) — don't commit yet
    // except we still allow reading provisional: digit * 10, 0 → 100
    return { buf: next, commitPct: null };
  }
  // Two digits
  const n = Number.parseInt(next, 10);
  if (!Number.isFinite(n)) return { buf: '', commitPct: null };
  return { buf: '', commitPct: Math.max(0, Math.min(100, n)) };
}

/** Commit single-digit buffer after timeout (1→10 … 9→90, 0→100). */
export function commitOpacityDigitBuf(buf: string): number | null {
  if (buf.length !== 1) return null;
  if (buf === '0') return 100;
  const d = Number.parseInt(buf, 10);
  if (!Number.isFinite(d) || d < 1 || d > 9) return null;
  return d * 10;
}

export function isPaintingTool(toolId: string): boolean {
  return PAINTING_TOOL_IDS.has(toolId);
}
