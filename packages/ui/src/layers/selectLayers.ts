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
