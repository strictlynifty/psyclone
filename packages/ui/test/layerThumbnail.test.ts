/**
 * Layer thumbnails (item 8 of the release-prep brief).
 *
 * The old implementation gated `coreLayerThumb` on `coreDocumentHasPixels()`,
 * which stays false until the first commit — freshly opened PSDs showed only
 * the checkerboard. This test pins the new contract: the service always asks
 * the core for a thumbnail when paint is available, so the panel refresh
 * triggered by `paintTick` has something to draw.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

const layerThumb = vi.fn();
const available = vi.fn();

vi.mock('../src/viewport/corePaint.js', () => ({
  coreLayerThumb: (...a: unknown[]) => layerThumb(...a),
  isCorePaintAvailable: () => available(),
}));
vi.mock('../src/viewport/paintSurface.js', () => ({
  getLayerSurface: () => null,
}));

import { paintLayerThumbnail } from '../src/services/thumbnail.js';

function stubCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const ctx = {
    setTransform: vi.fn(),
    fillRect: vi.fn(),
    drawImage: vi.fn(),
    putImageData: vi.fn(),
    getImageData: vi.fn(),
    fillStyle: '',
  };
  canvas.getContext = (() => ctx) as HTMLCanvasElement['getContext'];
  return canvas;
}

beforeEach(() => {
  layerThumb.mockReset();
  available.mockReset();
});

describe('paintLayerThumbnail', () => {
  it('queries the core for pixels when paint host is available', async () => {
    available.mockReturnValue(true);
    layerThumb.mockResolvedValue({
      width: 8,
      height: 8,
      pixels: new Uint8ClampedArray(8 * 8 * 4).fill(255),
    });
    paintLayerThumbnail(stubCanvas(), 'L-top', 28);
    // Let the pending LayerThumb promise resolve.
    await Promise.resolve();
    await Promise.resolve();
    expect(layerThumb).toHaveBeenCalledTimes(1);
    // Service requests >= target size so downscaling preserves detail.
    expect(layerThumb).toHaveBeenCalledWith('L-top', 56);
  });

  it('skips the core query when paint host is unavailable', () => {
    available.mockReturnValue(false);
    paintLayerThumbnail(stubCanvas(), 'L-top', 28);
    expect(layerThumb).not.toHaveBeenCalled();
  });
});
