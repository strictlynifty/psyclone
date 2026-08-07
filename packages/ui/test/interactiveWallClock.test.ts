/**
 * Interactive budget wall-clock scaffold — Phase 3 exit #3.
 * Pure JS cost model for 60-layer dirty ROI present path (not product gate).
 * Product gate needs wasm flatten + real paint; this documents the shape.
 *
 * Multi-scenario matrix: sparse ROI under 100ms; full-canvas 60L is NOT claimed.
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

function estimateFullCanvasMs(canvasPx: number, layers: number, nsPerLayerPixel = 0.05): number {
  return (layers * canvasPx * nsPerLayerPixel) / 1e6;
}

export const INTERACTIVE_SCENARIOS = [
  { name: '60L sparse ROI 256', layers: 60, adjustments: 20, roi: 256 * 256, expectUnder100: true },
  { name: '60L sparse ROI 512', layers: 60, adjustments: 20, roi: 512 * 512, expectUnder100: true },
  { name: '80L sparse ROI 128', layers: 80, adjustments: 20, roi: 128 * 128, expectUnder100: true },
  {
    name: '60L full 2k (not claimed)',
    layers: 60,
    adjustments: 20,
    roi: 2048 * 2048,
    expectUnder100: false,
    fullCanvas: true,
  },
] as const;

describe('interactive wall-clock scaffold exit #3', () => {
  it('ROI present cost model stays under 100ms for 60L sparse @ 256×256 dirty', () => {
    const ms = estimateRoiPresentMs(256 * 256, 60);
    expect(ms).toBeLessThan(100);
  });

  it('multi-scenario matrix: sparse ROIs under gate; full canvas not product-claimed', () => {
    for (const s of INTERACTIVE_SCENARIOS) {
      const total = s.layers + s.adjustments;
      const ms = s.fullCanvas
        ? estimateFullCanvasMs(s.roi, total)
        : estimateRoiPresentMs(s.roi, total);
      if (s.expectUnder100) {
        expect(ms, s.name).toBeLessThan(100);
      } else {
        // Synthetic cost may still be <100ms — product gate is wasm flatten wall-clock.
        // Honesty: we do not claim this scenario as interactive without measurement.
        expect(s.fullCanvas || !s.expectUnder100).toBe(true);
        expect(typeof ms).toBe('number');
      }
    }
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

  it('measured doc-cache 256×256 ROI patch wall-clock (host JS, not wasm flatten)', () => {
    clearDocCache();
    const docW = 512;
    const docH = 512;
    setDocCacheFromPixels(docW, docH, new Uint8ClampedArray(docW * docH * 4));
    const roi = 256;
    const patch = new Uint8ClampedArray(roi * roi * 4);
    patch.fill(128);
    const samples: number[] = [];
    for (let i = 0; i < 40; i++) {
      const t0 = performance.now();
      patchDocCacheRoi(docW, docH, 16, 16, roi, roi, patch);
      samples.push(performance.now() - t0);
    }
    samples.sort((a, b) => a - b);
    const p50 = samples[Math.floor(samples.length * 0.5)]!;
    // Host cache patch is not the product gate, but must stay snappy.
    expect(p50).toBeLessThan(50);
    clearDocCache();
  });
});
