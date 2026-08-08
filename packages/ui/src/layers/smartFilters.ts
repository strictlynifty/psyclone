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

/** Update params for one filter (re-open dialog path). */
export function setSmartFilterParam(
  stack: readonly SmartFilterEntry[],
  id: string,
  param: number,
): SmartFilterEntry[] {
  return stack.map((f) => (f.id === id ? { ...f, param } : f));
}

/** Remove last filter (PS "clear last"). */
export function clearLastSmartFilter(
  stack: readonly SmartFilterEntry[],
): SmartFilterEntry[] {
  if (stack.length === 0) return [];
  return stack.slice(0, -1);
}

/** Clear entire stack; shared mask remains singular host-side. */
export function clearSmartFilterStack(): SmartFilterEntry[] {
  return [];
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

/**
 * Shared smart-filter mask — **one mask for the whole stack** (P3-10 / OQ-01-13).
 * Not per-filter. Structure-only in the UI mirror; paint host holds the mask tiles.
 */
export type SharedSmartFilterMask = {
  readonly present: boolean;
  /** When true, mask inverts coverage (PS checkbox). */
  readonly invert: boolean;
  /** Density 0–100. */
  readonly density: number;
};

export const DEFAULT_SHARED_MASK: SharedSmartFilterMask = {
  present: false,
  invert: false,
  density: 100,
};

/** Cardinality invariant: stack length free; shared mask is singular or absent. */
export function assertSharedMaskCardinality(
  stack: readonly SmartFilterEntry[],
  mask: SharedSmartFilterMask | null | undefined,
): { ok: true } | { ok: false; reason: string } {
  if (stack.length > 64) {
    return { ok: false, reason: 'stack exceeds practical limit 64' };
  }
  if (mask === null || mask === undefined) {
    return { ok: true };
  }
  // Single mask object — cannot be an array (adversarial shape check for hosts).
  if (Array.isArray(mask)) {
    return { ok: false, reason: 'shared mask must not be an array' };
  }
  if (typeof mask.present !== 'boolean') {
    return { ok: false, reason: 'shared mask missing present flag' };
  }
  if (mask.density < 0 || mask.density > 100) {
    return { ok: false, reason: 'shared mask density out of 0–100' };
  }
  return { ok: true };
}

/** Serialize stack+mask for reopen (params round-trip). */
export function reopenSmartFilterStack(
  stack: readonly SmartFilterEntry[],
  mask: SharedSmartFilterMask = DEFAULT_SHARED_MASK,
): { stack: SmartFilterEntry[]; mask: SharedSmartFilterMask } {
  return {
    stack: stack.map((f) => ({ ...f })),
    mask: { ...mask },
  };
}
