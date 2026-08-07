/**
 * Host font enumeration — **P3-16**, `01` §7 / R6 §4.3.
 *
 * Pure policy names live in core `FallbackChain`. This module lists families
 * available on the **host** (browser / Electron renderer). Loading face bytes
 * uses the Local Font Access API when permitted; otherwise returns family
 * names only and core shaping falls back to stub advances.
 */

export interface HostFontFamily {
  readonly family: string;
  readonly fullName?: string;
  readonly style?: string;
  /** PostScript name when known (Local Font Access). */
  readonly postscriptName?: string;
}

/** Standard web-safe / OS-common families for the Type panel before LFA. */
export const STANDARD_FONT_FAMILIES: readonly string[] = [
  'Segoe UI',
  'Arial',
  'Helvetica',
  'Times New Roman',
  'Georgia',
  'Courier New',
  'Verdana',
  'Trebuchet MS',
  'Comic Sans MS',
  'Impact',
  'system-ui',
  'sans-serif',
  'serif',
  'monospace',
] as const;

type LocalFont = {
  family: string;
  fullName: string;
  style: string;
  postscriptName: string;
  blob: () => Promise<Blob>;
};

type QueryLocalFonts = (options?: {
  postscriptNames?: string[];
}) => Promise<LocalFont[]>;

function getQueryLocalFonts(): QueryLocalFonts | null {
  const w = globalThis as { queryLocalFonts?: QueryLocalFonts };
  return typeof w.queryLocalFonts === 'function' ? w.queryLocalFonts.bind(w) : null;
}

/**
 * List fonts for the Type panel.
 * Prefers Local Font Access when available; otherwise standard web families.
 */
export async function listHostFontFamilies(): Promise<HostFontFamily[]> {
  const q = getQueryLocalFonts();
  if (q) {
    try {
      const fonts = await q();
      const byFamily = new Map<string, HostFontFamily>();
      for (const f of fonts) {
        if (!byFamily.has(f.family)) {
          byFamily.set(f.family, {
            family: f.family,
            fullName: f.fullName,
            style: f.style,
            postscriptName: f.postscriptName,
          });
        }
      }
      const list = [...byFamily.values()].sort((a, b) =>
        a.family.localeCompare(b.family),
      );
      if (list.length > 0) return list;
    } catch {
      // Permission denied or unsupported — fall through.
    }
  }
  return STANDARD_FONT_FAMILIES.map((family) => ({ family }));
}

/**
 * Load raw font bytes for a family when Local Font Access grants it.
 * Returns null when unavailable (shaping uses stub advances).
 */
export async function loadHostFontData(
  family: string,
): Promise<ArrayBuffer | null> {
  const q = getQueryLocalFonts();
  if (!q) return null;
  try {
    const fonts = await q();
    const match =
      fonts.find((f) => f.family === family && /regular|normal/i.test(f.style)) ??
      fonts.find((f) => f.family === family);
    if (!match) return null;
    const blob = await match.blob();
    return await blob.arrayBuffer();
  } catch {
    return null;
  }
}

/** True when the host can load face blobs (not just names). */
export function canLoadHostFontData(): boolean {
  return getQueryLocalFonts() !== null;
}
