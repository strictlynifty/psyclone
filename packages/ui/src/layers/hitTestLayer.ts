/**
 * Pick topmost layer whose content AABB contains a document point.
 * Pure over precomputed bounds (caller supplies bounds from core).
 */

export interface LayerHitBounds {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** Higher = drawn later / on top (paint order index). */
  readonly z: number;
}

export function hitTestLayerAabb(
  docX: number,
  docY: number,
  layers: readonly LayerHitBounds[],
): string | null {
  let best: LayerHitBounds | null = null;
  for (const L of layers) {
    if (L.width < 1 || L.height < 1) continue;
    if (
      docX >= L.x &&
      docY >= L.y &&
      docX < L.x + L.width &&
      docY < L.y + L.height
    ) {
      if (!best || L.z >= best.z) best = L;
    }
  }
  return best?.id ?? null;
}
