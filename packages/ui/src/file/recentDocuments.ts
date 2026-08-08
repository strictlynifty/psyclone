/**
 * Open Recent list — **P2/P3 shell polish**.
 * Names + metadata only (no pixels). Web cannot reopen by path without a
 * re-pick; entries still drive the menu and Clear Recent.
 */

export const RECENT_STORAGE_KEY = 'psy.recent.v1';
export const RECENT_MAX = 12;

export interface RecentDocumentEntry {
  readonly id: string;
  readonly title: string;
  readonly format: string;
  readonly width: number;
  readonly height: number;
  readonly openedAt: number;
}

export function loadRecent(
  storage: Storage | null = typeof localStorage !== 'undefined'
    ? localStorage
    : null,
): RecentDocumentEntry[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (e): e is RecentDocumentEntry =>
          !!e &&
          typeof e === 'object' &&
          typeof (e as RecentDocumentEntry).title === 'string' &&
          typeof (e as RecentDocumentEntry).openedAt === 'number',
      )
      .slice(0, RECENT_MAX);
  } catch {
    return [];
  }
}

export function saveRecent(
  entries: readonly RecentDocumentEntry[],
  storage: Storage | null = typeof localStorage !== 'undefined'
    ? localStorage
    : null,
): void {
  if (!storage) return;
  try {
    storage.setItem(
      RECENT_STORAGE_KEY,
      JSON.stringify(entries.slice(0, RECENT_MAX)),
    );
  } catch {
    /* private mode */
  }
}

/**
 * Push or bump a document to the front of the recent list (dedupe by title+format).
 */
export function pushRecent(
  entry: Omit<RecentDocumentEntry, 'id' | 'openedAt'> & {
    id?: string;
    openedAt?: number;
  },
  storage: Storage | null = typeof localStorage !== 'undefined'
    ? localStorage
    : null,
): RecentDocumentEntry[] {
  const title = entry.title.trim() || 'Untitled';
  const format = entry.format || 'unknown';
  const next: RecentDocumentEntry = {
    id:
      entry.id ??
      `r-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    title,
    format,
    width: Math.max(0, Math.round(entry.width)),
    height: Math.max(0, Math.round(entry.height)),
    openedAt: entry.openedAt ?? Date.now(),
  };
  const prev = loadRecent(storage).filter(
    (e) =>
      !(
        e.title.toLowerCase() === title.toLowerCase() &&
        e.format === format
      ),
  );
  const list = [next, ...prev].slice(0, RECENT_MAX);
  saveRecent(list, storage);
  return list;
}

export function clearRecent(
  storage: Storage | null = typeof localStorage !== 'undefined'
    ? localStorage
    : null,
): void {
  saveRecent([], storage);
}
