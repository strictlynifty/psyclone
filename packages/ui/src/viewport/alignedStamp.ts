/**
 * Aligned vs non-aligned source offset for Clone Stamp / Healing Brush.
 * Spec: `06` §4.4–4.5 — Aligned on keeps Δ across strokes; off recomputes each stroke.
 * Pure helpers (unit-tested); tools hold the live refs.
 */

export type DocXY = { readonly x: number; readonly y: number };

/** Δ = strokeStart − sampleAnchor (doc space). */
export function strokeDelta(dest0: DocXY, sample: DocXY): DocXY {
  return { x: dest0.x - sample.x, y: dest0.y - sample.y };
}

/**
 * Source origin for a stroke start.
 * - Aligned + locked Δ: sourceOrigin = dest0 − Δ so dabs use s = dest − Δ.
 * - Otherwise: sourceOrigin = sample (non-aligned or first aligned stroke).
 */
export function sourceOriginForStroke(
  dest0: DocXY,
  sample: DocXY,
  aligned: boolean,
  lockedDelta: DocXY | null,
): { sourceOrigin: DocXY; nextLocked: DocXY | null } {
  if (aligned && lockedDelta) {
    return {
      sourceOrigin: {
        x: dest0.x - lockedDelta.x,
        y: dest0.y - lockedDelta.y,
      },
      nextLocked: lockedDelta,
    };
  }
  const delta = strokeDelta(dest0, sample);
  return {
    sourceOrigin: { x: sample.x, y: sample.y },
    nextLocked: aligned ? delta : null,
  };
}

/** Sample coordinate for dab at dest given stroke origins. */
export function sampleAtDab(dest: DocXY, dest0: DocXY, source0: DocXY): DocXY {
  return {
    x: source0.x + (dest.x - dest0.x),
    y: source0.y + (dest.y - dest0.y),
  };
}
