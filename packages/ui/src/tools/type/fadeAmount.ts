/**
 * Edit ▸ Fade amount parsing — pure helper for prompts / Actions.
 */

/** Clamp Fade amount to 0..=100. Returns null when not a finite number. */
export function parseFadeAmount(raw: string | number | null | undefined): number | null {
  if (raw == null || raw === '') return null;
  const n = typeof raw === 'number' ? raw : Number.parseFloat(String(raw).trim());
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.min(100, n));
}
