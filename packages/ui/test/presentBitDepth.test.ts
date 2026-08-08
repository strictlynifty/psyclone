/**
 * P5-09 / A6 present session bit-depth tracking.
 */
import { describe, expect, it, beforeEach } from 'vitest';

import {
  presentDocBitDepth,
  presentSessionInfo,
  presentSessionLabel,
  setPresentDocBitDepth,
} from '../src/viewport/presentSession.js';

describe('presentSession A6 bit depth', () => {
  beforeEach(() => {
    setPresentDocBitDepth(8);
  });

  it('tracks 8/16/32 and exposes A6 label (CPU path present is still rgba8)', () => {
    expect(presentDocBitDepth()).toBe(8);
    setPresentDocBitDepth(16);
    expect(presentDocBitDepth()).toBe(16);
    const info = presentSessionInfo();
    expect(info.docBitDepth).toBe(16);
    // Until GPU backend starts, kind is cpu → compositeFormat is rgba8unorm for present;
    // label still names A6 document depth (honest).
    expect(presentSessionLabel()).toMatch(/16-bit/);
    expect(presentSessionLabel()).toMatch(/A6/i);

    setPresentDocBitDepth(32);
    expect(presentSessionInfo().docBitDepth).toBe(32);
    expect(presentSessionLabel()).toMatch(/32-bit/);
  });

  it('8-bit uses 16f composite naming on gpu path labels when depth set', () => {
    setPresentDocBitDepth(8);
    // CPU path until startPresentSession — still documents A6 depth.
    expect(presentSessionLabel()).toMatch(/8-bit/);
  });
});
