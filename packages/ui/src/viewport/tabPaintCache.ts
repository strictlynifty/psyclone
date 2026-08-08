/**
 * Per-tab paint-host snapshots — **P2-36 / P3 multi-doc depth**.
 * Single wasm paint workspace: export/import `.psy` on tab switch.
 * Bytes never enter React state (Spine Rule 2).
 */

const cache = new Map<string, Uint8Array>();

export function storeTabPaint(tabId: string, psy: Uint8Array): void {
  if (!tabId || psy.byteLength < 8) return;
  // Copy so callers can reuse their buffer.
  cache.set(tabId, new Uint8Array(psy));
}

export function takeTabPaint(tabId: string): Uint8Array | null {
  return cache.get(tabId) ?? null;
}

export function hasTabPaint(tabId: string): boolean {
  return cache.has(tabId);
}

export function dropTabPaint(tabId: string): void {
  cache.delete(tabId);
}

export function clearTabPaintCache(): void {
  cache.clear();
}

/** Test helper: number of cached tabs. */
export function tabPaintCacheSize(): number {
  return cache.size;
}
