import { describe, expect, it } from 'vitest';

import {
  emptyPreserveBag,
  encodeAlphaChannelNames,
  encodeDisplayInfo,
  encodeImageResource,
  ingestPsd,
  layersToTree,
  packbitsEncodeRow,
  packbitsDecodeRow,
  pushBlock,
  readPsdTier2,
  writeModelledPsd,
  writePsdTier2,
} from '../src/index.js';

describe('PackBits RLE write path', () => {
  it('encode→decode row is identity', () => {
    const row = new Uint8Array([1, 1, 1, 1, 2, 3, 4, 4, 4, 5]);
    const enc = packbitsEncodeRow(row);
    const out = new Uint8Array(row.length);
    packbitsDecodeRow(enc, 0, enc.length, out, 0, row.length);
    expect([...out]).toEqual([...row]);
  });

  it('solid layer writes RLE and round-trips pixels', () => {
    const w = 32;
    const h = 32;
    const rgba = new Uint8Array(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      rgba[i * 4] = 200;
      rgba[i * 4 + 1] = 10;
      rgba[i * 4 + 2] = 20;
      rgba[i * 4 + 3] = 255;
    }
    const buf = writePsdTier2({
      width: w,
      height: h,
      layers: [
        {
          name: 'Solid',
          top: 0,
          left: 0,
          bottom: h,
          right: w,
          opacity: 255,
          blendMode: 'norm',
          visible: true,
          clipping: false,
          rgba,
        },
      ],
      compositeRgba: rgba,
    });
    // RLE solid should beat raw size substantially
    const rawish = 26 + 8 + 4 + w * h * 4 * 4; // rough lower bound if raw
    expect(buf.byteLength).toBeLessThan(rawish);
    const r = readPsdTier2(buf);
    expect(r.layers).toHaveLength(1);
    const plane0 = r.layers[0]!.channelData['0'];
    expect(plane0?.[0]).toBe(200);
    expect(plane0?.every((v) => v === 200)).toBe(true);
  });
});

describe('PSD write Tier 2 P2-32', () => {
  it('round-trips a single solid layer via our reader', () => {
    const w = 2;
    const h = 2;
    const rgba = new Uint8Array([255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255]);
    const buf = writePsdTier2({
      width: w,
      height: h,
      layers: [
        {
          name: 'Red',
          top: 0,
          left: 0,
          bottom: h,
          right: w,
          opacity: 255,
          blendMode: 'norm',
          visible: true,
          clipping: false,
          rgba,
        },
      ],
      compositeRgba: rgba,
    });
    expect(buf[0]).toBe(0x38);
    const r = readPsdTier2(buf);
    expect(r.header.width).toBe(2);
    expect(r.layers.length).toBe(1);
    expect(r.layers[0]!.name).toBe('Red');
    expect(r.layers[0]!.opacity).toBe(255);
  });

  it('writes multi-layer with per-layer pixels and preserve tags', () => {
    const w = 4;
    const h = 4;
    const red = new Uint8Array(w * h * 4);
    const blue = new Uint8Array(2 * 2 * 4);
    for (let i = 0; i < w * h; i++) {
      red[i * 4] = 255;
      red[i * 4 + 3] = 255;
    }
    for (let i = 0; i < 4; i++) {
      blue[i * 4 + 2] = 255;
      blue[i * 4 + 3] = 255;
    }
    let bag = emptyPreserveBag();
    bag = pushBlock(bag, {
      signature: '8BIM',
      key: 'TySh',
      ordinal: 0,
      largeLength: false,
      data: new Uint8Array([9, 9, 9]),
      attachment: 'layer',
      ownerId: 'layer:1:Blue',
    });
    const { psd, taggedByLayerIndex } = writeModelledPsd({
      width: w,
      height: h,
      layers: [
        {
          name: 'Red',
          top: 0,
          left: 0,
          bottom: h,
          right: w,
          opacity: 255,
          blendMode: 'norm',
          visible: true,
          clipping: false,
          rgba: red,
          kind: 'pixel',
        },
        {
          name: 'Blue',
          top: 1,
          left: 1,
          bottom: 3,
          right: 3,
          opacity: 200,
          blendMode: 'mul ',
          visible: true,
          clipping: false,
          rgba: blue,
          kind: 'pixel',
        },
      ],
      compositeRgba: red,
      preserve: bag,
    });
    expect(psd[0]).toBe(0x38);
    expect(Object.keys(taggedByLayerIndex[1] ?? {})).toContain('TySh');
    const r = readPsdTier2(psd);
    expect(r.header.width).toBe(4);
    expect(r.layers.length).toBe(2);
    const names = r.layers.map((L) => L.name);
    expect(names).toContain('Red');
    expect(names).toContain('Blue');
    const blueLayer = r.layers.find((L) => L.name === 'Blue');
    expect(blueLayer?.opacity).toBe(200);
    // Per-layer channel planes present (R/G/B/A ids 0,1,2,-1)
    const planes = blueLayer?.channelData ?? {};
    const planeBytes = Object.values(planes).reduce((n, p) => n + p.length, 0);
    expect(planeBytes).toBeGreaterThan(0);
    // Blue plane should be non-zero for solid blue patch
    const bPlane = planes['2'] ?? planes['0'];
    expect(bPlane && bPlane.some((v) => v > 0)).toBe(true);
  });

  it('writes mask density/feather parameters when non-default', () => {
    const rgba = new Uint8Array(4 * 4 * 4).fill(255);
    const a8 = new Uint8Array(4).fill(200);
    const buf = writePsdTier2({
      width: 4,
      height: 4,
      layers: [
        {
          name: 'SoftMask',
          top: 0,
          left: 0,
          bottom: 2,
          right: 2,
          opacity: 255,
          blendMode: 'norm',
          visible: true,
          clipping: false,
          rgba,
          mask: {
            top: 0,
            left: 0,
            bottom: 2,
            right: 2,
            defaultColor: 255,
            a8,
            density: 128,
            feather: 2.5,
          },
        },
      ],
    });
    const r = readPsdTier2(buf);
    const L = r.layers[0]!;
    expect(L.mask).not.toBeNull();
    expect(L.mask?.density).toBe(128);
    expect(L.mask?.feather).toBeCloseTo(2.5, 5);
  });

  it('writes user layer mask channel −2 and parses mask record', () => {
    const w = 4;
    const h = 4;
    const rgba = new Uint8Array(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      rgba[i * 4] = 200;
      rgba[i * 4 + 3] = 255;
    }
    // 2×2 mask at (1,1) — half transparent
    const a8 = new Uint8Array([255, 0, 128, 255]);
    const buf = writePsdTier2({
      width: w,
      height: h,
      layers: [
        {
          name: 'Masked',
          top: 0,
          left: 0,
          bottom: h,
          right: w,
          opacity: 255,
          blendMode: 'norm',
          visible: true,
          clipping: false,
          rgba,
          mask: {
            top: 1,
            left: 1,
            bottom: 3,
            right: 3,
            defaultColor: 255,
            a8,
          },
        },
      ],
      compositeRgba: rgba,
    });
    const r = readPsdTier2(buf);
    expect(r.layers.length).toBe(1);
    const L = r.layers[0]!;
    expect(L.mask).not.toBeNull();
    expect(L.mask?.left).toBe(1);
    expect(L.mask?.top).toBe(1);
    expect(L.mask?.right).toBe(3);
    expect(L.mask?.bottom).toBe(3);
    // Channel −2 present
    const maskPlane = L.channelData['-2'];
    expect(maskPlane?.length).toBe(4);
    // Ingest assembles full-canvas maskA8
    const ing = ingestPsd(buf);
    const walk = (nodes: typeof ing.roots): (typeof ing.roots)[0] | undefined => {
      for (const n of nodes) {
        if (n.kind === 'pixel') return n;
        if (n.kind === 'group') {
          const f = walk(n.children);
          if (f) return f;
        }
      }
      return undefined;
    };
    const px = walk(ing.roots);
    expect(px?.kind).toBe('pixel');
    if (px?.kind === 'pixel') {
      expect(px.maskA8?.length).toBe(w * h);
      // Interior at (1,1) is first mask sample 255
      expect(px.maskA8![1 * w + 1]).toBe(255);
    }
  });

  it('round-trips psyS style JSON via write → ingest', () => {
    const style = JSON.stringify({
      enabled: true,
      scale: 100,
      dropShadow: [{ common: { enabled: true }, distance: 5, size: 8 }],
    });
    const enc = new TextEncoder().encode(style);
    const rgba = new Uint8Array(4 * 4 * 4);
    for (let i = 0; i < 16; i++) {
      rgba[i * 4] = 100;
      rgba[i * 4 + 3] = 255;
    }
    const buf = writePsdTier2({
      width: 4,
      height: 4,
      layers: [
        {
          name: 'Styled',
          top: 0,
          left: 0,
          bottom: 4,
          right: 4,
          opacity: 255,
          blendMode: 'norm',
          visible: true,
          clipping: false,
          rgba,
          extraTagged: { psyS: enc },
        },
      ],
      compositeRgba: rgba,
    });
    const ing = ingestPsd(buf);
    expect(ing.notes.some((n) => n.includes('psyS'))).toBe(true);
    const walk = (nodes: typeof ing.roots): string | null => {
      for (const n of nodes) {
        if (n.kind === 'pixel' && n.styleJson) return n.styleJson;
        if (n.kind === 'group') {
          const s = walk(n.children);
          if (s) return s;
        }
      }
      return null;
    };
    const sj = walk(ing.roots);
    expect(sj).toBeTruthy();
    expect(sj).toContain('dropShadow');
    // Adversarial: garbage psyS must not crash ingest
    const bad = writePsdTier2({
      width: 2,
      height: 2,
      layers: [
        {
          name: 'Bad',
          top: 0,
          left: 0,
          bottom: 2,
          right: 2,
          opacity: 255,
          blendMode: 'norm',
          visible: true,
          clipping: false,
          rgba: new Uint8Array(16).fill(255),
          extraTagged: { psyS: new TextEncoder().encode('not-json') },
        },
      ],
    });
    const ing2 = ingestPsd(bad);
    const walk2 = (nodes: typeof ing2.roots): string | null => {
      for (const n of nodes) {
        if (n.kind === 'pixel') return n.styleJson ?? null;
      }
      return null;
    };
    expect(walk2(ing2.roots)).toBeNull();
  });

  it('writes document-level alpha/spot extras with IR 1006 names', () => {
    const w = 4;
    const h = 4;
    const rgba = new Uint8Array(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      rgba[i * 4] = 10;
      rgba[i * 4 + 1] = 20;
      rgba[i * 4 + 2] = 30;
      rgba[i * 4 + 3] = 255;
    }
    const a8 = new Uint8Array(w * h);
    a8.fill(200);
    const a8spot = new Uint8Array(w * h);
    a8spot.fill(100);
    const names = encodeAlphaChannelNames(['Alpha 1', 'Spot X (spot)']);
    expect(names[0]).toBe('Alpha 1'.length);
    expect(encodeImageResource(1006, names).byteLength).toBeGreaterThan(12);

    const buf = writePsdTier2({
      width: w,
      height: h,
      layers: [
        {
          name: 'Base',
          top: 0,
          left: 0,
          bottom: h,
          right: w,
          opacity: 255,
          blendMode: 'norm',
          visible: true,
          clipping: false,
          rgba,
        },
      ],
      compositeRgba: rgba,
      extraChannels: [
        { name: 'Alpha 1', kind: 'alpha', a8 },
        {
          name: 'Spot X',
          kind: 'spot',
          a8: a8spot,
          solidity: 75,
          colorRgb: [255, 0, 255],
        },
      ],
    });
    // Header channels = 3 RGB + 2 extras
    const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    expect(view.getUint16(12)).toBe(5);
    // Resources length > 0 (IR 1006)
    expect(view.getUint32(26 + 4)).toBeGreaterThan(0);
    // File large enough for RGB + 2 A8 raw planes
    expect(buf.byteLength).toBeGreaterThan(26 + 8 + w * h * 5);

    // Round-trip via our reader: extra planes + names.
    const r = readPsdTier2(buf);
    expect(r.extraChannels.length).toBe(2);
    expect(r.extraChannels[0]?.name).toBe('Alpha 1');
    expect(r.extraChannels[0]?.a8[0]).toBe(200);
    expect(r.extraChannels[1]?.kind).toBe('spot');
    expect(r.extraChannels[1]?.a8[0]).toBe(100);

    // DisplayInfo 1007: version + 2×14-byte records.
    const di = encodeDisplayInfo([
      { name: 'A', kind: 'alpha', a8 },
      {
        name: 'S',
        kind: 'spot',
        a8: a8spot,
        solidity: 75,
        colorRgb: [255, 0, 255],
      },
    ]);
    expect(di.byteLength).toBe(4 + 14 * 2);
    const dv = new DataView(di.buffer);
    expect(dv.getUint32(0)).toBe(1);
    expect(di[4 + 12]).toBe(0); // alpha kind
    expect(di[4 + 14 + 12]).toBe(2); // spot kind

    // Reader picks up DisplayInfo kind/solidity on extras.
    expect(r.extraChannels[1]?.solidity).toBe(75);
    expect(r.extraChannels[1]?.colorRgb?.[0]).toBe(255);
  });

  it('writes group markers (lsct) and rebuilds a group tree', () => {
    const red = new Uint8Array(4 * 4 * 4);
    for (let i = 0; i < 16; i++) {
      red[i * 4] = 255;
      red[i * 4 + 3] = 255;
    }
    const buf = writePsdTier2({
      width: 4,
      height: 4,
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
          top: 0,
          left: 0,
          bottom: 4,
          right: 4,
          opacity: 255,
          blendMode: 'norm',
          visible: true,
          clipping: false,
          rgba: red,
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
      ],
      compositeRgba: red,
    });
    const r = readPsdTier2(buf);
    expect(r.layers.length).toBe(3);
    const tree = layersToTree(r.layers);
    expect(tree).toHaveLength(1);
    expect(tree[0]?.kind).toBe('group');
    if (tree[0]?.kind === 'group') {
      expect(tree[0].name).toBe('Folder');
      expect(tree[0].children).toHaveLength(1);
    }
  });
});
