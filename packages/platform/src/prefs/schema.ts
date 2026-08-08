/**
 * Preferences schema — **P2-05**, `02` §12.
 *
 * Per-user vs per-machine split. Validation + migration by schemaVersion.
 */

export type PrefScope = 'user' | 'machine';

/** Interface brightness rungs — mockup `data-brightness` (`12` §3.1). */
export type InterfaceBrightness = 'darkest' | 'dark' | 'light' | 'lightest';

/** UI density tiers — `02` §12.3 / `12` §5.2 row heights. */
export type UiDensity = 'compact' | 'default' | 'comfortable';

export interface PrefsV1 {
  readonly schemaVersion: 1;
  readonly uiScale: number;
  readonly hideSingleTab: boolean;
  readonly optionsBarVisible: boolean;
  readonly rightDockPx: number;
  readonly gpuBackend: 'auto' | 'webgpu' | 'webgl2' | 'cpu';
  /** High-level theme; brightness rungs are authoritative for chrome colours. */
  readonly theme: 'system' | 'dark' | 'light';
  /** Four-level interface brightness (Photoshop-style). */
  readonly brightness: InterfaceBrightness;
  /** Undo/history depth target (session UI hint; core may clamp). */
  readonly historyStates: number;
  /** Panel/list row density (does not change type size). */
  readonly density: UiDensity;
}

export const DEFAULT_PREFS: PrefsV1 = {
  schemaVersion: 1,
  uiScale: 1,
  hideSingleTab: true,
  optionsBarVisible: true,
  rightDockPx: 320,
  gpuBackend: 'auto',
  theme: 'system',
  brightness: 'dark',
  historyStates: 50,
  density: 'default',
};

export function validatePrefs(raw: unknown): PrefsV1 {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PREFS };
  const o = raw as Record<string, unknown>;
  const version = typeof o.schemaVersion === 'number' ? o.schemaVersion : 0;
  if (version !== 1) {
    return migratePrefs(raw);
  }
  const brightness = pick(
    o.brightness,
    ['darkest', 'dark', 'light', 'lightest'] as const,
    'dark',
  );
  // Derive theme from brightness when theme is system or missing (mockup OQ-12-17).
  let theme = pick(o.theme, ['system', 'dark', 'light'] as const, 'system');
  if (theme === 'system') {
    theme =
      brightness === 'darkest' || brightness === 'dark' ? 'dark' : 'light';
  }
  return {
    schemaVersion: 1,
    uiScale: clampNum(o.uiScale, 0.75, 2, 1),
    hideSingleTab: Boolean(o.hideSingleTab ?? true),
    optionsBarVisible: Boolean(o.optionsBarVisible ?? true),
    rightDockPx: clampNum(o.rightDockPx, 200, 640, 320),
    gpuBackend: pick(o.gpuBackend, ['auto', 'webgpu', 'webgl2', 'cpu'] as const, 'auto'),
    theme,
    brightness,
    historyStates: Math.round(clampNum(o.historyStates, 5, 1000, 50)),
    density: pick(o.density, ['compact', 'default', 'comfortable'] as const, 'default'),
  };
}

export function migratePrefs(raw: unknown): PrefsV1 {
  // Future versions chain here. Unknown → defaults.
  void raw;
  return { ...DEFAULT_PREFS };
}

function clampNum(v: unknown, lo: number, hi: number, d: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : d;
  return Math.min(hi, Math.max(lo, n));
}

function pick<T extends string>(v: unknown, allowed: readonly T[], d: T): T {
  return typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : d;
}

/** In-memory store (Electron will persist via main process later). */
export class PrefsStore {
  #prefs: PrefsV1;
  #scope: PrefScope;

  constructor(scope: PrefScope = 'user', initial?: unknown) {
    this.#scope = scope;
    this.#prefs = validatePrefs(initial ?? DEFAULT_PREFS);
  }

  get scope(): PrefScope {
    return this.#scope;
  }

  get(): PrefsV1 {
    return this.#prefs;
  }

  set(patch: Partial<PrefsV1>): PrefsV1 {
    this.#prefs = validatePrefs({ ...this.#prefs, ...patch, schemaVersion: 1 });
    return this.#prefs;
  }

  toJSON(): string {
    return JSON.stringify(this.#prefs);
  }

  static fromJSON(scope: PrefScope, text: string): PrefsStore {
    try {
      return new PrefsStore(scope, JSON.parse(text) as unknown);
    } catch {
      return new PrefsStore(scope);
    }
  }
}