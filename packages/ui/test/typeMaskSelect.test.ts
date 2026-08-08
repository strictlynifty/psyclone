import { describe, expect, it, vi, beforeEach } from 'vitest';

// Soft type mask is async and depends on corePaint — unit-test the module
// contract with mocks so we don't need wasm in vitest.

const ensure = vi.fn(async () => true);
const load = vi.fn(async () => true);
const remove = vi.fn(async () => true);
const select = vi.fn(async () => true);
const bounds = vi.fn(async () => ({
  has: true,
  bounds: { x: 2, y: 3, width: 10, height: 12 },
}));
const available = vi.fn(() => true);

vi.mock('../src/viewport/corePaint.js', () => ({
  coreEnsureLayer: (...a: unknown[]) => ensure(...a),
  coreLoadLayerPixels: (...a: unknown[]) => load(...a),
  coreRemoveLayer: (...a: unknown[]) => remove(...a),
  coreSelectTransparency: (...a: unknown[]) => select(...a),
  coreSelectionBounds: (...a: unknown[]) => bounds(...a),
  isCorePaintAvailable: () => available(),
}));

import { applySoftTypeMaskFromRaster } from '../src/tools/type/typeMaskSelect.js';

describe('typeMaskSelect soft A8 P3-18', () => {
  beforeEach(() => {
    ensure.mockClear();
    load.mockClear();
    remove.mockClear();
    select.mockClear();
    bounds.mockClear();
    available.mockReturnValue(true);
    ensure.mockResolvedValue(true);
    load.mockResolvedValue(true);
    remove.mockResolvedValue(true);
    select.mockResolvedValue(true);
    bounds.mockResolvedValue({
      has: true,
      bounds: { x: 2, y: 3, width: 10, height: 12 },
    });
  });

  it('loads temp layer, selects transparency, removes temp', async () => {
    const px = new Uint8ClampedArray(4 * 4 * 4);
    px[3] = 200;
    const r = await applySoftTypeMaskFromRaster(px, 4, 4, 1, 2);
    expect(r.ok).toBe(true);
    expect(r.bounds).toEqual({ x: 2, y: 3, width: 10, height: 12 });
    expect(ensure).toHaveBeenCalled();
    expect(load).toHaveBeenCalled();
    expect(select).toHaveBeenCalled();
    expect(remove).toHaveBeenCalled();
    // load at origin
    const loadArgs = load.mock.calls[0]!;
    expect(loadArgs[1]).toBe(1);
    expect(loadArgs[2]).toBe(2);
  });

  it('rejects empty raster without touching core', async () => {
    const r = await applySoftTypeMaskFromRaster(new Uint8ClampedArray(0), 0, 0, 0, 0);
    expect(r.ok).toBe(false);
    expect(ensure).not.toHaveBeenCalled();
  });

  it('reports when core unavailable', async () => {
    available.mockReturnValue(false);
    const px = new Uint8ClampedArray(4);
    px[3] = 255;
    const r = await applySoftTypeMaskFromRaster(px, 1, 1, 0, 0);
    expect(r.ok).toBe(false);
    expect(r.note).toMatch(/unavailable/i);
  });
});
