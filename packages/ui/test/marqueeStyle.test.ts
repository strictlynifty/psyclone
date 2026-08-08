import { describe, expect, it } from 'vitest';

import { marqueeSettings } from '../src/viewport/marqueeSettings.js';
import { clampMarqueeToDoc } from '../src/layers/marqueeRect.js';

describe('marquee single row/column geometry', () => {
  it('single row spans document width', () => {
    const sel = clampMarqueeToDoc(
      { x: 0, y: 42, width: 800, height: 1 },
      800,
      600,
    );
    expect(sel).toEqual({ x: 0, y: 42, width: 800, height: 1 });
  });

  it('single column spans document height', () => {
    const sel = clampMarqueeToDoc(
      { x: 10, y: 0, width: 1, height: 600 },
      800,
      600,
    );
    expect(sel).toEqual({ x: 10, y: 0, width: 1, height: 600 });
  });

  it('default style is rect', () => {
    expect(marqueeSettings.style).toBe('rect');
  });
});
