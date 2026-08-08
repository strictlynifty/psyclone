/**
 * Soft Type Mask selection — **P3-18**.
 *
 * Loads glyph alpha into an ephemeral paint-host layer, runs
 * `SelectLayerTransparency` for a true A8 selection mask (not just an AABB
 * rect), then removes the temp layer. Mirror/React document is not mutated
 * (Spine Rule 2: no pixels in React state).
 */

import {
  coreEnsureLayer,
  coreLoadLayerPixels,
  coreRemoveLayer,
  coreSelectTransparency,
  coreSelectionBounds,
  isCorePaintAvailable,
} from '../../viewport/corePaint.js';

export type SoftTypeMaskResult = {
  readonly ok: boolean;
  readonly bounds: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  } | null;
  readonly note: string;
};

/**
 * Seed paint-host selection from a straight RGBA glyph buffer placed at
 * document `(originX, originY)`.
 */
export async function applySoftTypeMaskFromRaster(
  pixels: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  originX: number,
  originY: number,
): Promise<SoftTypeMaskResult> {
  if (!isCorePaintAvailable()) {
    return { ok: false, bounds: null, note: 'core paint unavailable' };
  }
  if (width < 1 || height < 1 || pixels.length < width * height * 4) {
    return { ok: false, bounds: null, note: 'empty raster' };
  }
  const tempId = `__type-mask-${Date.now().toString(36)}`;
  try {
    await coreEnsureLayer(tempId, false);
    const loaded = await coreLoadLayerPixels(
      tempId,
      Math.round(originX),
      Math.round(originY),
      width,
      height,
      pixels,
      { sourceOver: true },
    );
    if (!loaded) {
      await coreRemoveLayer(tempId);
      return { ok: false, bounds: null, note: 'load temp layer failed' };
    }
    const selected = await coreSelectTransparency(tempId);
    await coreRemoveLayer(tempId);
    if (!selected) {
      return { ok: false, bounds: null, note: 'SelectLayerTransparency failed' };
    }
    const sb = await coreSelectionBounds();
    const bounds =
      sb?.has && sb.bounds && sb.bounds.width > 0 && sb.bounds.height > 0
        ? {
            x: sb.bounds.x,
            y: sb.bounds.y,
            width: sb.bounds.width,
            height: sb.bounds.height,
          }
        : null;
    return {
      ok: true,
      bounds,
      note: bounds
        ? `soft A8 selection ${bounds.width}×${bounds.height} @ ${bounds.x},${bounds.y}`
        : 'soft A8 selection (empty bounds)',
    };
  } catch (e) {
    try {
      await coreRemoveLayer(tempId);
    } catch {
      /* best-effort cleanup */
    }
    return {
      ok: false,
      bounds: null,
      note: e instanceof Error ? e.message : 'type mask error',
    };
  }
}
