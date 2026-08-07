/**
 * Smart-filter stack helpers — **P3-10** (mirror-side, pure).
 * One shared mask for the whole stack is modelled later; cardinality of
 * filter entries is free, but enable/reorder/params must stay pure-testable.
 */

export type SmartFilterEntry = {
  readonly id: string;
  readonly filterType: string;
  readonly param: number;
  readonly enabled: boolean;
};

let seq = 0;

export function mintSmartFilterId(prefix = 'sf'): string {
  seq += 1;
  return `${prefix}-${seq}-${Date.now().toString(36)}`;
}

/** Reset mint counter (tests only). */
export function resetSmartFilterIdSeqForTests(): void {
  seq = 0;
}

export function pushSmartFilter(
  stack: readonly SmartFilterEntry[],
  filterType: string,
  param: number,
  id?: string,
): SmartFilterEntry[] {
  return [
    ...stack,
    {
      id: id ?? mintSmartFilterId(),
      filterType,
      param,
      enabled: true,
    },
  ];
}

export function setSmartFilterEnabled(
  stack: readonly SmartFilterEntry[],
  id: string,
  enabled: boolean,
): SmartFilterEntry[] {
  return stack.map((f) => (f.id === id ? { ...f, enabled } : f));
}

export function reorderSmartFilter(
  stack: readonly SmartFilterEntry[],
  from: number,
  to: number,
): SmartFilterEntry[] {
  if (from < 0 || from >= stack.length) return [...stack];
  const next = [...stack];
  const [item] = next.splice(from, 1);
  if (!item) return [...stack];
  const clamped = Math.max(0, Math.min(to, next.length));
  next.splice(clamped, 0, item);
  return next;
}

export function enabledSmartFilters(
  stack: readonly SmartFilterEntry[],
): SmartFilterEntry[] {
  return stack.filter((f) => f.enabled);
}

/** Mint a content id for Convert / New via Copy. */
export function mintSmartObjectId(): string {
  return `so-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
}
