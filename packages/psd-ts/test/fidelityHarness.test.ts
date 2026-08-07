import { describe, expect, it } from 'vitest';

import {
  ingestPsd,
  layersToTree,
  readPsdTier2,
  writePsdTier2,
} from '../src/index.js';

function solid(w: number, h: number, r: number, g: number, b: number, a = 255) {
  const rgba = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    rgba[i * 4] = r;
    rgba[i * 4 + 1] = g;
    rgba[i * 4 + 2] = b;
    rgba[i * 4 + 3] = a;
  }
  return rgba;
}

describe('PSD multi-layer fidelity harness', () => {
  it('write groups+mask+psyS round-trips via reader/ingest', () => {
    const w = 16;
    const h = 16;
    const style = new TextEncoder().encode(
      JSON.stringify({
        enabled: true,
        scale: 100,
        dropShadow: [{ distance: 4, size: 6 }],
      }),
    );
    const maskA8 = new Uint8Array(8 * 8).fill(255);
    maskA8.fill(0, 0, 16);
    const buf = writePsdTier2({
      width: w,
      height: h,
      layers: [
        {
          name: '</Layer group>',
          top: 0,
          left: 0,
          bottom: 0,
          right: 0,
          opacity: 255,
          blendMode: 'norm',
          visible: true,
          clipping: false,
          rgba: null,
          sectionDivider: 3,
        },
        {
          name: 'Child',
          top: 2,
          left: 2,
          bottom: 10,
          right: 10,
          opacity: 200,
          blendMode: 'mul ',
          visible: true,
          clipping: false,
          rgba: solid(8, 8, 40, 80, 120),
          mask: {
            top: 2,
            left: 2,
            bottom: 10,
            right: 10,
            defaultColor: 255,
            a8: maskA8,
          },
          extraTagged: { psyS: style },
        },
        {
          name: 'Folder',
          top: 0,
          left: 0,
          bottom: 0,
          right: 0,
          opacity: 255,
          blendMode: 'pass',
          visible: true,
          clipping: false,
          rgba: null,
          sectionDivider: 1,
        },
        {
          name: 'Bg',
          top: 0,
          left: 0,
          bottom: h,
          right: w,
          opacity: 255,
          blendMode: 'norm',
          visible: true,
          clipping: false,
          rgba: solid(w, h, 220, 220, 220),
        },
      ],
      compositeRgba: solid(w, h, 200, 200, 200),
    });
    const r = readPsdTier2(buf);
    const tree = layersToTree(r.layers);
    const ing = ingestPsd(buf);
    expect(r.layers.length).toBe(4);
    expect(tree.some((n) => n.kind === 'group')).toBe(true);
    const child = r.layers.find((L) => L.name === 'Child');
    expect(child?.opacity).toBe(200);
    expect(child?.mask).not.toBeNull();
    expect(child?.taggedBlocks.psyS?.length).toBeGreaterThan(0);
    expect(ing.notes.some((n) => n.includes('psyS') || n.includes('mask'))).toBe(
      true,
    );
  });
});
