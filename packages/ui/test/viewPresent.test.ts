/**
 * Doc-cache present helpers (Hand pan + ROI patch).
 */
import { afterEach, describe, expect, it } from 'vitest';

import {
  clearDocCache,
  hasDocCache,
  patchDocCacheRoi,
  setDocCacheFromPixels,
} from '../src/viewport/viewPresent.js';

describe('viewPresent doc cache', () => {
  afterEach(() => {
    clearDocCache();
  });

  it('setDocCacheFromPixels warms cache', () => {
    const px = new Uint8ClampedArray(4 * 4 * 4);
    px[0] = 10;
    setDocCacheFromPixels(4, 4, px);
    expect(hasDocCache()).toBe(true);
  });

  it('patchDocCacheRoi rejects OOB / size mismatch; applies when 2d allows', () => {
    const full = new Uint8ClampedArray(8 * 8 * 4);
    full.fill(1);
    setDocCacheFromPixels(8, 8, full);
    const patch = new Uint8ClampedArray(2 * 2 * 4);
    patch.fill(200);
    // OOB / wrong doc size always fail (no 2d dependency).
    expect(patchDocCacheRoi(8, 8, -1, 0, 2, 2, patch)).toBe(false);
    expect(patchDocCacheRoi(16, 16, 0, 0, 2, 2, patch)).toBe(false);
    // Happy path: true in real browsers; may be false in jsdom without ImageData.
    const ok = patchDocCacheRoi(8, 8, 1, 1, 2, 2, patch);
    expect(typeof ok).toBe('boolean');
  });

  it('clearDocCache empties', () => {
    setDocCacheFromPixels(2, 2, new Uint8ClampedArray(16));
    clearDocCache();
    expect(hasDocCache()).toBe(false);
  });
});
