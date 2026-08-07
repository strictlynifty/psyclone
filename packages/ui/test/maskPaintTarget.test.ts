import { beforeEach, describe, expect, it } from 'vitest';

import {
  ensureMaskPaintTarget,
  ensurePixelPaintTarget,
  getPaintTarget,
  paintTargetStatusLine,
  togglePaintTarget,
} from '../src/layers/maskPaintTarget.js';

describe('mask paint target', () => {
  beforeEach(() => {
    ensurePixelPaintTarget();
  });

  it('toggles pixels ↔ mask', () => {
    expect(getPaintTarget()).toBe('pixels');
    expect(togglePaintTarget()).toBe('mask');
    expect(paintTargetStatusLine()).toContain('Layer Mask');
    expect(togglePaintTarget()).toBe('pixels');
    ensureMaskPaintTarget();
    expect(getPaintTarget()).toBe('mask');
  });
});
