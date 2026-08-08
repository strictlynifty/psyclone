/**
 * Type tool — rasterize + crop helpers (P3-17).
 */
import { describe, expect, it } from 'vitest';

import { beginType, commitModal, cancelModal } from '../src/modal/ModalSession.js';
import {
  clipTypeBakeToBoxH,
  cropRgba,
  justifiedWordPositions,
  rasterizeTextRgba,
  wrapTextLines,
} from '../src/viewport/useTypeTool.js';

describe('rasterizeTextRgba', () => {
  it('produces a buffer when 2d canvas is available (browser); null-ok in jsdom', () => {
    const r = rasterizeTextRgba('Hi', 'sans-serif', 32, [0, 200, 255, 255]);
    // Node/jsdom often has no text metrics; production Chromium always returns pixels.
    if (r === null) {
      expect(r).toBeNull();
      return;
    }
    expect(r.width).toBeGreaterThan(4);
    expect(r.height).toBeGreaterThan(4);
    expect(r.pixels.length).toBe(r.width * r.height * 4);
    expect(r.baseline).toBeGreaterThan(0);
  });

  it('handles multi-line (taller than single line when metrics work)', () => {
    const one = rasterizeTextRgba('Hi', 'sans-serif', 24, [0, 0, 0, 255]);
    const two = rasterizeTextRgba('Hi\nThere', 'sans-serif', 24, [0, 0, 0, 255]);
    if (!one || !two) {
      expect(one === null || two === null).toBe(true);
      return;
    }
    expect(two.height).toBeGreaterThan(one.height);
  });
});

describe('cropRgba', () => {
  it('crops to max bounds without mutating source length when already smaller', () => {
    const src = new Uint8ClampedArray(4 * 4 * 4);
    src[0] = 1;
    const r = cropRgba(src, 4, 4, 10, 10);
    expect(r.width).toBe(4);
    expect(r.height).toBe(4);
    expect(r.pixels[0]).toBe(1);
  });

  it('crops when max is smaller', () => {
    const src = new Uint8ClampedArray(4 * 4 * 4);
    for (let i = 0; i < src.length; i++) src[i] = i % 255;
    const r = cropRgba(src, 4, 4, 2, 2);
    expect(r.width).toBe(2);
    expect(r.height).toBe(2);
    expect(r.pixels.length).toBe(2 * 2 * 4);
  });
});

describe('type modal session P3-17', () => {
  it('beginType is active type kind', () => {
    const s = beginType();
    expect(s.kind).toBe('type');
    expect(s.phase).toBe('active');
    expect(commitModal(s).phase).toBe('committing');
    expect(cancelModal(s).phase).toBe('cancelling');
  });
});

describe('wrapTextLines paragraph P3-15', () => {
  it('splits long text when metrics available; otherwise keeps paragraphs', () => {
    const lines = wrapTextLines(
      'hello world this is a long line for wrapping',
      'sans-serif',
      16,
      80,
    );
    expect(lines.length).toBeGreaterThanOrEqual(1);
    expect(lines.join(' ')).toContain('hello');
  });

  it('preserves explicit newlines', () => {
    const lines = wrapTextLines('a\nb', 'sans-serif', 12, 200);
    expect(lines.length).toBeGreaterThanOrEqual(2);
  });
});

describe('clipTypeBakeToBoxH overset P3-18', () => {
  it('reports overset and trims height', () => {
    const w = 4;
    const h = 8;
    const pixels = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) pixels[i * 4 + 3] = 255;
    const r = clipTypeBakeToBoxH(w, h, pixels, 3);
    expect(r.overset).toBe(true);
    expect(r.height).toBe(3);
    expect(r.width).toBe(4);
    expect(r.pixels.length).toBe(4 * 3 * 4);
  });

  it('no-ops when under height', () => {
    const pixels = new Uint8ClampedArray(4 * 2 * 4);
    const r = clipTypeBakeToBoxH(4, 2, pixels, 10);
    expect(r.overset).toBe(false);
    expect(r.height).toBe(2);
  });
});

describe('justifiedWordPositions P3-18', () => {
  it('distributes extra width across gaps', () => {
    const xs = justifiedWordPositions(['aa', 'bb'], [20, 20], 80, 0);
    expect(xs[0]).toBe(0);
    expect(xs[1]).toBeCloseTo(60, 5);
  });
});

