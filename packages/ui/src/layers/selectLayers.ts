/**
 * Layer multi-select helpers — Select ▸ All Layers / Deselect (**P3-24** / `01` §3).
 * Pure over document mirror roots + kinds.
 */

export interface LayerSelectTarget {
  readonly id: string;
  readonly kind: string;
  readonly name?: string;
  readonly visible?: boolean;
  readonly children?: readonly string[];
}

/**
 * Layer ids that participate in “Select All Layers”:
 * every non-group leaf under the root list (full tree walk).
 */
export function collectSelectableLayerIds(
  roots: readonly string[],
  layers: Readonly<Record<string, LayerSelectTarget | undefined>>,
): string[] {
  const out: string[] = [];
  const walk = (id: string): void => {
    const L = layers[id];
    if (!L) return;
    if (L.kind === 'group') {
      for (const c of L.children ?? []) walk(c);
      return;
    }
    out.push(id);
  };
  for (const id of roots) walk(id);
  return out;
}

/** Filter selectable layers by case-insensitive name substring (Find Layers). */
export function findLayersByName(
  roots: readonly string[],
  layers: Readonly<Record<string, LayerSelectTarget | undefined>>,
  query: string,
): string[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return collectSelectableLayerIds(roots, layers).filter((id) => {
    const n = layers[id]?.name ?? id;
    return n.toLowerCase().includes(q);
  });
}

/**
 * Shift-click range select (PS Layers panel).
 * Inclusive span of `orderedIds` from `anchorId` to `targetId`.
 * When `additive`, union with `current`; otherwise replace.
 * Missing ids fall back to `[targetId]`.
 */
export function rangeSelectLayerIds(
  orderedIds: readonly string[],
  anchorId: string | null,
  targetId: string,
  current: readonly string[] = [],
  additive = false,
): string[] {
  if (!anchorId || anchorId === targetId) {
    const base = [targetId];
    if (!additive) return base;
    return uniqueIds([...current, ...base]);
  }
  const a = orderedIds.indexOf(anchorId);
  const b = orderedIds.indexOf(targetId);
  if (a < 0 || b < 0) {
    const base = [targetId];
    if (!additive) return base;
    return uniqueIds([...current, ...base]);
  }
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  const span = orderedIds.slice(lo, hi + 1);
  if (!additive) return [...span];
  return uniqueIds([...current, ...span]);
}

function uniqueIds(ids: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

/**
 * Layers the Move tool should translate together:
 * multi-select if it includes the primary (active/drag) id, else just primary.
 */
export function moveTargetLayerIds(
  primaryId: string,
  selectedIds: readonly string[],
): string[] {
  if (selectedIds.length > 1 && selectedIds.includes(primaryId)) {
    return uniqueIds([...selectedIds]);
  }
  return [primaryId];
}
