/**
 * Apply PrefsV1 chrome to the document element — **P2-05 / P3 prefs polish**.
 * Pure helpers + DOM side-effect boundary (no pixels).
 */

import type { InterfaceBrightness, PrefsV1, UiDensity } from '@psyclone/platform';

export const PREFS_STORAGE_KEY = 'psy.prefs.v1';

/** Resolve data-theme from brightness (mockup: four rungs ARE the theme). */
export function themeFromBrightness(
  b: InterfaceBrightness,
): 'dark' | 'light' {
  return b === 'darkest' || b === 'dark' ? 'dark' : 'light';
}

/** Row height px for density tier (`02` §12.3). */
export function rowHeightForDensity(d: UiDensity): number {
  if (d === 'compact') return 20;
  if (d === 'comfortable') return 28;
  return 24;
}

/** Attributes + scale style derived from prefs (testable without DOM). */
export function chromeAttrsFromPrefs(prefs: PrefsV1): {
  theme: 'dark' | 'light';
  brightness: InterfaceBrightness;
  density: UiDensity;
  uiScale: string;
  rowHeightPx: number;
} {
  const brightness = prefs.brightness;
  const density = prefs.density ?? 'default';
  return {
    theme: themeFromBrightness(brightness),
    brightness,
    density,
    uiScale: String(prefs.uiScale),
    rowHeightPx: rowHeightForDensity(density),
  };
}

/**
 * Apply theme/brightness/density/uiScale to `root` (defaults to documentElement).
 * Also persists JSON when `storage` is provided.
 */
export function applyChromePrefs(
  prefs: PrefsV1,
  root: HTMLElement | null = typeof document !== 'undefined'
    ? document.documentElement
    : null,
  storage: Storage | null = typeof localStorage !== 'undefined'
    ? localStorage
    : null,
): void {
  const a = chromeAttrsFromPrefs(prefs);
  if (root) {
    root.setAttribute('data-theme', a.theme);
    root.setAttribute('data-brightness', a.brightness);
    root.setAttribute('data-density', a.density);
    root.style.setProperty('--psy-ui-scale', a.uiScale);
    root.style.setProperty('--psy-row-height', `${a.rowHeightPx}px`);
    // Scale the whole shell via font-size root trick (layout tokens in px stay).
    root.style.fontSize = `${Math.round(12 * prefs.uiScale * 10) / 10}px`;
  }
  if (storage) {
    try {
      storage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      /* private mode */
    }
  }
}

/** Load prefs JSON from storage or null. */
export function loadPrefsJson(
  storage: Storage | null = typeof localStorage !== 'undefined'
    ? localStorage
    : null,
): string | null {
  if (!storage) return null;
  try {
    return storage.getItem(PREFS_STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Clamp prefs historyStates for paint-host undo depth. */
export function clampHistoryStates(n: number): number {
  if (!Number.isFinite(n)) return 50;
  return Math.round(Math.min(1000, Math.max(5, n)));
}
