/**
 * Core open path helpers — P1-29 / P1-32 depth (no React).
 */
import { describe, expect, it } from 'vitest';

import {
  collectPixelLayers,
  layerIdFromMirrorKey,
  LOAD_CHUNK_MAX_BYTES,
} from '../src/viewport/corePaint.js';
import type { IngestedNode } from '@psyclone/psd-ts';

describe('corePaint open helpers', () => {
  it('chunk budget is under the core 64 MiB cap', () => {
    expect(LOAD_CHUNK_MAX_BYTES).toBeLessThanOrEqual(64 * 1024 * 1024);
    expect(LOAD_CHUNK_MAX_BYTES).toBeGreaterThan(1024 * 1024);
  });

  it('layerIdFromMirrorKey is stable and crockford-length', () => {
    const a = layerIdFromMirrorKey('L-bg');
    const b = layerIdFromMirrorKey('L-bg');
    const c = layerIdFromMirrorKey('L-other');
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a).toHaveLength(26);
    expect(a).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);
  });

  it('layerIdFromMirrorKey passes through core ULIDs (Import .psy)', () => {
    const core = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
    expect(layerIdFromMirrorKey(core)).toBe(core);
    expect(layerIdFromMirrorKey(core.toLowerCase())).toBe(core);
  });

  it('exports fill/flood/dup/thumb helpers (shape)', async () => {
    // Ensure module surface for shell wiring (no core handle in unit tests).
    const m = await import('../src/viewport/corePaint.js');
    expect(typeof m.coreFillLayer).toBe('function');
    expect(typeof m.coreFloodFill).toBe('function');
    expect(typeof m.coreDuplicateLayer).toBe('function');
    expect(typeof m.coreLayerThumb).toBe('function');
    expect(await m.coreFillLayer('L-x', 0, 0, 0, 255)).toBe(false);
    expect(await m.coreFloodFill('L-x', 0, 0, 0, 0, 0, 255, 0)).toBe(false);
    expect(await m.coreDuplicateLayer('a', 'b')).toBe(false);
    expect(await m.coreLayerThumb('L-x', 32)).toBeNull();
  });

  it('collectPixelLayers walks groups bottom-first', () => {
    const roots: IngestedNode[] = [
      {
        kind: 'pixel',
        name: 'Bottom',
        blendMode: 'norm',
        opacity: 255,
        fillOpacity: 255,
        clipping: false,
        visible: true,
        bounds: { x: 0, y: 0, width: 1, height: 1 },
        rgba: null,
      },
      {
        kind: 'group',
        name: 'G',
        blendMode: 'pass',
        opacity: 255,
        open: true,
        children: [
          {
            kind: 'pixel',
            name: 'Top',
            blendMode: 'norm',
            opacity: 255,
            fillOpacity: 255,
            clipping: false,
            visible: true,
            bounds: { x: 0, y: 0, width: 1, height: 1 },
            rgba: null,
          },
        ],
      },
    ];
    const layers = collectPixelLayers(roots);
    expect(layers.map((l) => l.name)).toEqual(['Bottom', 'Top']);
  });
});
