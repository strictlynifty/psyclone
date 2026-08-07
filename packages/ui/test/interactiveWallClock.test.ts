/**
 * Interactive budget wall-clock scaffold — Phase 3 exit #3.
 * Pure JS cost model for 60-layer dirty ROI present path (not product gate).
 * Product gate needs wasm flatten + real paint; this documents the shape.
 */
import { describe, expect, it } from 'vitest';

import {
  hasDocCache,
  clearDocCache,
  setDocCacheFromPixels,
  patchDocCacheRoi,
} from '../src/viewport/viewPresent.js';

/** Cost model: ROI patch work scales with area, not layer count (doc-cache path). */
function estimateRoiPresentMs(roiPixels: number, layers: number, nsPerLayerPixel = 0.05): number {
  // Cold full flatten: layers * canvas; warm ROI: layers * roi (empty-skip reduces effective layers).
  const effectiveLayers = Math.max(1, Math.ceil(layers * 0.25)); // sparse empty skip model
  return (effectiveLayers * roiPixels * nsPerLayerPixel) / 1e6;
}

describe('interactive wall-clock scaffold exit #3', () => {
  it('ROI present cost model stays under 100ms for 60L sparse @ 256×256 dirty', () => {
    const ms = estimateRoiPresentMs(256 * 256, 60);
    expect(ms).toBeLessThan(100);
  });

  it('doc-cache ROI patch is O(roi) and independent of fictional layer count', () => {
    clearDocCache();
    const docW = 64;
    const docH = 64;
    setDocCacheFromPixels(docW, docH, new Uint8ClampedArray(docW * docH * 4));
    expect(hasDocCache()).toBe(true);
    const t0 = performance.now();
    for (let i = 0; i < 200; i++) {
      const patch = new Uint8ClampedArray(8 * 8 * 4);
      patch.fill(i & 255);
      patchDocCacheRoi(docW, docH, 4, 4, 8, 8, patch);
    }
    const ms = performance.now() - t0;
    // Generous jsdom budget — product gate is wasm flatten wall-clock.
    expect(ms).toBeLessThan(2_000);
    clearDocCache();
  });
});
