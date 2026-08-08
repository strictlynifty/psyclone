import { describe, expect, it } from 'vitest';

import { baseName, safeLayerFilename } from '../src/export/rasterExport.js';

describe('safeLayerFilename', () => {
  it('strips path-hostile characters and pads index', () => {
    expect(safeLayerFilename('Sky/Clouds:1', 3)).toBe('03-Sky_Clouds_1');
  });

  it('falls back when name empty', () => {
    expect(safeLayerFilename('   ', 1)).toBe('01-layer-1');
  });

  it('baseName drops extension', () => {
    expect(baseName('photo.psd')).toBe('photo');
  });
});
