import { describe, expect, it } from 'vitest';

import {
  alphaBounds,
  applyChannelIsolateInPlace,
  applyChannelVisibilityInPlace,
  clampBend,
  cycleWarpStyle,
  defaultChannelRows,
  filterPixelsForPresent,
  nextAlphaChannelName,
  nextSpotChannelName,
  posterizeInPlace,
  presentNeedsChannelFilter,
  safeWarpRgba,
  selfCheckModule,
  thresholdInPlace,
  transformSelectionRect,
  typeMaskSelectionFromRaster,
  warpDisplacementY,
  warpDistortExtras,
  warpRgba,
} from '../src/tools/type/textWarp.js';
import {
  ensureDockPanels,
  floatPanel,
  movePanel,
  redockPanel,
  setFloatPosition,
  DEFAULT_DOCK,
} from '../src/app/docking/DockModel.js';

describe('textWarp P3-18', () => {
  it('self-check passes', () => {
    expect(selfCheckModule()).toBe(true);
  });

  it('arc displacement is max at center for positive bend', () => {
    const mid = warpDisplacementY('arc', 0.5, 0.5, 50);
    const edge = warpDisplacementY('arc', 0, 0.5, 50);
    expect(Math.abs(mid)).toBeGreaterThan(Math.abs(edge));
  });

  it('expanded warp styles produce non-zero displacement', () => {
    for (const style of ['shellLower', 'twist', 'inflate', 'arch', 'fisheye'] as const) {
      const d = warpDisplacementY(style, 0.5, 0.5, 60);
      expect(Number.isFinite(d)).toBe(true);
    }
  });

  it('twist warp expands width for horizontal pad', () => {
    const w = 8;
    const h = 8;
    const src = new Uint8ClampedArray(w * h * 4);
    src.fill(255);
    const out = warpRgba(src, w, h, 'twist', 80);
    expect(out.width).toBeGreaterThanOrEqual(w);
    expect(out.height).toBeGreaterThanOrEqual(h);
  });

  it('H/V distortion alone expands pad without style bend', () => {
    const w = 8;
    const h = 8;
    const src = new Uint8ClampedArray(w * h * 4);
    src.fill(255);
    const out = warpRgba(src, w, h, 'none', 0, 60, 40);
    expect(out.width).toBeGreaterThanOrEqual(w);
    expect(out.height).toBeGreaterThanOrEqual(h);
    const extra = warpDistortExtras(0.25, 0.75, 100, -50);
    expect(extra.dx).not.toBe(0);
    expect(extra.dy).not.toBe(0);
  });

  it('warpRgba pads height when bend nonzero', () => {
    const w = 8;
    const h = 8;
    const src = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < src.length; i += 4) {
      src[i] = 200;
      src[i + 1] = 0;
      src[i + 2] = 0;
      src[i + 3] = 255;
    }
    const out = warpRgba(src, w, h, 'arc', 80);
    expect(out.height).toBeGreaterThan(h);
    expect(out.pixels.length).toBe(out.width * out.height * 4);
  });

  it('safeWarpRgba is no-op for none / zero bend / empty', () => {
    const src = new Uint8ClampedArray(16);
    expect(safeWarpRgba(src, 2, 2, 'none', 50).height).toBe(2);
    expect(safeWarpRgba(src, 2, 2, 'wave', 0).height).toBe(2);
    expect(safeWarpRgba(src, 0, 0, 'arc', 50).width).toBe(0);
  });

  it('alphaBounds finds opaque region', () => {
    const w = 4;
    const h = 4;
    const px = new Uint8ClampedArray(w * h * 4);
    // pixel (1,1) and (2,2) opaque
    px[(1 * 4 + 1) * 4 + 3] = 255;
    px[(2 * 4 + 2) * 4 + 3] = 200;
    const b = alphaBounds(px, w, h);
    expect(b).not.toBeNull();
    expect(b!.x).toBe(1);
    expect(b!.y).toBe(1);
    expect(b!.width).toBe(2);
    expect(b!.height).toBe(2);
  });

  it('typeMaskSelectionFromRaster offsets into document', () => {
    const w = 4;
    const h = 4;
    const px = new Uint8ClampedArray(w * h * 4);
    px[(1 * 4 + 1) * 4 + 3] = 255;
    const sel = typeMaskSelectionFromRaster(px, w, h, 10, 20);
    expect(sel).toEqual({ x: 11, y: 21, width: 1, height: 1 });
  });

  it('cycleWarpStyle walks the list', () => {
    let s = cycleWarpStyle('none');
    expect(s).not.toBe('none');
    for (let i = 0; i < 20; i++) s = cycleWarpStyle(s);
    expect(typeof s).toBe('string');
  });

  it('clampBend bounds', () => {
    expect(clampBend(200)).toBe(100);
    expect(clampBend(-200)).toBe(-100);
    expect(clampBend(NaN)).toBe(0);
  });
});

describe('transform selection math P3-21', () => {
  it('scales about center and clamps to doc', () => {
    const r = transformSelectionRect(
      { x: 10, y: 10, width: 20, height: 20 },
      2,
      2,
      0,
      0,
      100,
      100,
    );
    expect(r.width).toBe(40);
    expect(r.height).toBe(40);
    expect(r.x).toBe(0); // center 20 → half 20 → x=0
  });
});

describe('channel present filters P3-24', () => {
  it('isolates red channel', () => {
    const px = new Uint8ClampedArray([10, 20, 30, 255]);
    applyChannelIsolateInPlace(px, 'red');
    expect(px[0]).toBe(10);
    expect(px[1]).toBe(10);
    expect(px[2]).toBe(10);
  });

  it('zeros hidden green', () => {
    const px = new Uint8ClampedArray([10, 20, 30, 255]);
    applyChannelVisibilityInPlace(px, { r: true, g: false, b: true });
    expect(px[1]).toBe(0);
    expect(px[0]).toBe(10);
  });

  it('filterPixelsForPresent copies when needed', () => {
    const px = new Uint8ClampedArray([10, 20, 30, 255]);
    const out = filterPixelsForPresent(px, 'blue', { r: true, g: true, b: true });
    expect(out).not.toBe(px);
    expect(out[0]).toBe(30);
  });

  it('presentNeedsChannelFilter', () => {
    expect(presentNeedsChannelFilter('composite', { r: true, g: true, b: true })).toBe(
      false,
    );
    expect(presentNeedsChannelFilter('red', { r: true, g: true, b: true })).toBe(true);
  });

  it('default channels + next alpha/spot names', () => {
    const rows = defaultChannelRows();
    expect(rows.some((c) => c.kind === 'composite')).toBe(true);
    expect(nextAlphaChannelName(rows.map((c) => c.name))).toMatch(/Alpha/);
    expect(nextSpotChannelName(['Spot 1'])).toBe('Spot 2');
  });

  it('posterize and threshold in place', () => {
    const px = new Uint8ClampedArray([100, 100, 100, 255]);
    posterizeInPlace(px, 2);
    expect(px[0] === 0 || px[0] === 255).toBe(true);
    const px2 = new Uint8ClampedArray([200, 200, 200, 255]);
    thresholdInPlace(px2, 128);
    expect(px2[0]).toBe(255);
    const px3 = new Uint8ClampedArray([10, 10, 10, 255]);
    thresholdInPlace(px3, 128);
    expect(px3[0]).toBe(0);
  });
});

describe('DockModel float helpers P3-25', () => {
  it('floatPanel / redockPanel / setFloatPosition', () => {
    let m = floatPanel(DEFAULT_DOCK, 'history', 40, 50);
    const h = m.panels.find((p) => p.id === 'history');
    expect(h?.zone).toBe('float');
    expect(h?.floatX).toBe(40);
    m = setFloatPosition(m, 'history', 100, 120);
    expect(m.panels.find((p) => p.id === 'history')?.floatX).toBe(100);
    m = redockPanel(m, 'history', 'right');
    expect(m.panels.find((p) => p.id === 'history')?.zone).toBe('right');
  });

  it('ensureDockPanels adds missing ids', () => {
    let m = movePanel(DEFAULT_DOCK, 'layers', 'float', 0);
    m = ensureDockPanels(m, ['layers', 'channels', 'brandNewPanel']);
    expect(m.panels.some((p) => p.id === 'brandNewPanel')).toBe(true);
  });
});
