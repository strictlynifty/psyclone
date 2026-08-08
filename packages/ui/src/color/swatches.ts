/**
 * Colour swatches library — **P3 UI polish / mockup Color panel**.
 * Hex strings only (no pixels). Persists to localStorage.
 */

export const SWATCHES_STORAGE_KEY = 'psy.swatches.v1';
export const SWATCHES_MAX = 64;

/** Photoshop-ish default swatches (subset). */
export const DEFAULT_SWATCHES: readonly string[] = [
  '#000000',
  '#ffffff',
  '#ff0000',
  '#00ff00',
  '#0000ff',
  '#ffff00',
  '#00ffff',
  '#ff00ff',
  '#808080',
  '#c0c0c0',
  '#800000',
  '#808000',
  '#008000',
  '#800080',
  '#008080',
  '#000080',
  '#00cae3',
  '#ffb225',
  '#ff7571',
  '#54d581',
  '#906fe7',
  '#4de9ff',
];

export function normalizeHex(hex: string): string | null {
  const h = hex.startsWith('#') ? hex.toLowerCase() : `#${hex.toLowerCase()}`;
  if (!/^#[0-9a-f]{6}$/.test(h)) return null;
  return h;
}

export function loadSwatches(
  storage: Storage | null = typeof localStorage !== 'undefined'
    ? localStorage
    : null,
): string[] {
  if (!storage) return [...DEFAULT_SWATCHES];
  try {
    const raw = storage.getItem(SWATCHES_STORAGE_KEY);
    if (!raw) return [...DEFAULT_SWATCHES];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [...DEFAULT_SWATCHES];
    const out: string[] = [];
    for (const x of parsed) {
      if (typeof x !== 'string') continue;
      const h = normalizeHex(x);
      if (h && !out.includes(h)) out.push(h);
      if (out.length >= SWATCHES_MAX) break;
    }
    return out.length > 0 ? out : [...DEFAULT_SWATCHES];
  } catch {
    return [...DEFAULT_SWATCHES];
  }
}

export function saveSwatches(
  swatches: readonly string[],
  storage: Storage | null = typeof localStorage !== 'undefined'
    ? localStorage
    : null,
): void {
  if (!storage) return;
  try {
    storage.setItem(
      SWATCHES_STORAGE_KEY,
      JSON.stringify(swatches.slice(0, SWATCHES_MAX)),
    );
  } catch {
    /* private mode */
  }
}

export function addSwatch(
  hex: string,
  current: readonly string[],
): string[] | null {
  const h = normalizeHex(hex);
  if (!h) return null;
  return [h, ...current.filter((c) => c !== h)].slice(0, SWATCHES_MAX);
}

export function removeSwatch(
  hex: string,
  current: readonly string[],
): string[] {
  const h = normalizeHex(hex);
  if (!h) return [...current];
  return current.filter((c) => c !== h);
}

export function resetSwatches(): string[] {
  return [...DEFAULT_SWATCHES];
}

/** Parse FG/BG hex from session-style string. */
export function parseFgBg(hex: string | null | undefined): string {
  return normalizeHex(hex ?? '') ?? '#000000';
}
