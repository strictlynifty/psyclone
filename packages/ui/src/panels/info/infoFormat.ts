/**
 * Pure formatters for Info panel / status — no DOM.
 */

export function formatRgbLine(
  r: number,
  g: number,
  b: number,
  a = 255,
): string {
  const base = `${r}, ${g}, ${b}`;
  return a < 255 ? `${base} · α${a}` : base;
}

export function formatHex(r: number, g: number, b: number): string {
  const h = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

export function formatSelectionBounds(
  sel: {
    x: number;
    y: number;
    width: number;
    height: number;
  } | null,
): string {
  if (!sel || sel.width < 1 || sel.height < 1) return 'None';
  return `${sel.x}, ${sel.y} · ${sel.width}×${sel.height}`;
}

export function formatPointer(
  p: { x: number; y: number } | null,
): string {
  if (!p) return '—, —';
  return `${p.x}, ${p.y}`;
}
