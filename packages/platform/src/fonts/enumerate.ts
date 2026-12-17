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

type QueryLocalFonts = (options?: { postscriptNames?: string[] }) => Promise<LocalFont[]>;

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
      const list = [...byFamily.values()].sort((a, b) => a.family.localeCompare(b.family));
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
export async function loadHostFontData(family: string): Promise<ArrayBuffer | null> {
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

/**
 * OS-common family names for multi-script fallback (**P3-16 / exit #6**).
 * Used by Type panel CSS stack and host→policy mapping — not a guarantee of ink.
 */
export const SCRIPT_FALLBACK_FAMILIES = {
  latin: ['Segoe UI', 'Arial', 'Helvetica', 'system-ui', 'sans-serif'],
  cyrillic: ['Segoe UI', 'Arial', 'DejaVu Sans', 'Noto Sans', 'sans-serif'],
  greek: ['Segoe UI', 'Arial', 'Noto Sans', 'sans-serif'],
  hebrew: ['Segoe UI', 'Arial Hebrew', 'Noto Sans Hebrew', 'Tahoma', 'sans-serif'],
  arabic: ['Segoe UI', 'Tahoma', 'Noto Sans Arabic', 'Arial', 'sans-serif'],
  hangul: ['Malgun Gothic', 'Apple SD Gothic Neo', 'Noto Sans KR', 'NanumGothic', 'sans-serif'],
  thai: ['Tahoma', 'Leelawadee UI', 'Noto Sans Thai', 'sans-serif'],
  cjk: [
    'Microsoft YaHei',
    'PingFang SC',
    'Noto Sans CJK SC',
    'Hiragino Sans',
    'Yu Gothic',
    'sans-serif',
  ],
  emoji: ['Segoe UI Emoji', 'Apple Color Emoji', 'Noto Color Emoji', 'Segoe UI Symbol', 'emoji'],
} as const satisfies Record<string, readonly string[]>;

/** CSS font-family stack for a script role (Type commit / preview). */
export function cssStackForScript(script: keyof typeof SCRIPT_FALLBACK_FAMILIES): string {
  const list = SCRIPT_FALLBACK_FAMILIES[script] ?? SCRIPT_FALLBACK_FAMILIES.latin;
  const parts = list.map((f) => (f.includes(' ') ? `"${f}"` : f));
  // Always terminate with a generic family so CSS never falls through empty.
  if (
    !parts.some((p) => p === 'sans-serif' || p === 'serif' || p === 'monospace' || p === 'emoji')
  ) {
    parts.push('sans-serif');
  } else if (script === 'emoji' && !parts.includes('sans-serif')) {
    parts.push('sans-serif');
  }
  return parts.join(', ');
}

/**
 * Build a multi-script CSS family stack for type preview/commit.
 * Prefer the user family first, then emoji + CJK + generic.
 */
export function typePreviewFontStack(userFamily: string): string {
  const user = userFamily.trim() || 'sans-serif';
  const quoted = user.includes(' ') ? `"${user}"` : user;
  return [
    quoted,
    ...SCRIPT_FALLBACK_FAMILIES.emoji,
    ...SCRIPT_FALLBACK_FAMILIES.cjk.slice(0, 3),
    ...SCRIPT_FALLBACK_FAMILIES.hangul.slice(0, 2),
    'sans-serif',
  ]
    .map((f) => (f.includes(' ') && !f.startsWith('"') ? `"${f}"` : f))
    .join(', ');
}

/** True when the host can load face blobs (not just names). */
export function canLoadHostFontData(): boolean {
  return getQueryLocalFonts() !== null;
}

const registeredFaces = new Map<string, string>();

// The CSS Font Loading spec gives FontFaceSet the Set methods (`add`, `delete`,
// `clear`, `has`). The TypeScript DOM lib currently declares the events and
// `load`/`check` but omits `add`, so the call would not typecheck.
declare global {
  interface FontFaceSet {
    add(font: FontFace): FontFaceSet;
  }
}

/**
 * Register a Local Font Access blob with `document.fonts` so canvas
 * `measureText` / fillText use the real face (**P3-16** metrics path).
 * Returns the CSS family name to use (may be a unique synthetic name).
 */
export async function ensureHostFontRegistered(family: string): Promise<string | null> {
  if (registeredFaces.has(family)) return registeredFaces.get(family)!;
  const data = await loadHostFontData(family);
  if (!data || typeof FontFace === 'undefined' || !document?.fonts) {
    return null;
  }
  const cssName = `psy-host-${family.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
  try {
    const face = new FontFace(cssName, data);
    await face.load();
    document.fonts.add(face);
    registeredFaces.set(family, cssName);
    return cssName;
  } catch {
    return null;
  }
}

/** Measure advance widths with a registered host face, or null if unavailable. */
export async function measureHostAdvances(
  text: string,
  family: string,
  sizePx: number,
): Promise<number[] | null> {
  const css = await ensureHostFontRegistered(family);
  if (!css || typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.font = `${sizePx}px "${css}", "${family}", sans-serif`;
  const advances: number[] = [];
  for (const ch of text) {
    advances.push(ctx.measureText(ch).width);
  }
  return advances;
}
