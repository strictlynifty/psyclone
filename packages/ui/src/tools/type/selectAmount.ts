/**
 * Select ▸ Expand/Contract/Feather/… amount prompts — **P3-21**.
 */

/** Parse a positive radius/amount (px or fuzz). Returns null if invalid. */
export function parseSelectAmount(
  raw: string | number | null | undefined,
  opts: { min?: number; max?: number; integer?: boolean } = {},
): number | null {
  if (raw == null || raw === '') return null;
  const n = typeof raw === 'number' ? raw : Number.parseFloat(String(raw).trim());
  if (!Number.isFinite(n)) return null;
  const min = opts.min ?? 0;
  const max = opts.max ?? 500;
  let v = Math.max(min, Math.min(max, n));
  if (opts.integer) v = Math.round(v);
  return v;
}

/** Prompt helper; returns null when cancelled or invalid. */
export function promptSelectAmount(
  label: string,
  defaultValue: number,
  opts?: { min?: number; max?: number; integer?: boolean },
): number | null {
  if (typeof window === 'undefined') return defaultValue;
  const raw = window.prompt(`${label} (px)`, String(defaultValue));
  if (raw == null) return null;
  return parseSelectAmount(raw, opts);
}
