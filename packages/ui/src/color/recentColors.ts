/**
 * Recent foreground colours — module singleton (not Zustand / Rule 2).
 * Holds hex strings only.
 */

const MAX = 12;
let recent: string[] = [];

export function pushRecentColor(hex: string): void {
  const h = hex.startsWith('#') ? hex.toLowerCase() : `#${hex.toLowerCase()}`;
  if (!/^#[0-9a-f]{6}$/.test(h)) return;
  recent = [h, ...recent.filter((c) => c !== h)].slice(0, MAX);
}

export function listRecentColors(): readonly string[] {
  return recent;
}

export function clearRecentColors(): void {
  recent = [];
}
