import { describe, expect, it } from 'vitest';

import {
  ingestPsd,
  layersToTree,
  readPsdTier1,
  readPsdTier2,
  sniffPsdSignature,
} from '../src/index.js';

/**
 * Build a minimal PSD: 2×2 RGB, one pixel layer (raw channels) + empty composite.
 * Layer order: one normal layer covering full canvas, solid red, full opacity.
 */
function buildLayeredRgbPsd(): Uint8Array {
  const w = 2;
  const h = 2;
  const docChannels = 3;
  const plane = w * h;

  // --- layer record (one layer) ---
  // bounds 0,0,2,2
  // 4 channels: 0,1,2,-1
  // each channel data length = 2 (compression) + plane
  const chDataLen = 2 + plane;
  const channelInfos: { id: number; len: number }[] = [
    { id: 0, len: chDataLen },
    { id: 1, len: chDataLen },
    { id: 2, len: chDataLen },
    { id: -1, len: chDataLen },
  ];

  const name = 'Red';
  // Pascal name padded to 4: 1 + 3 = 4
  const nameField = new Uint8Array(4);
  nameField[0] = name.length;
  for (let i = 0; i < name.length; i++) nameField[1 + i] = name.charCodeAt(i);

  // extra = mask(4=0) + blending ranges(4=0) + nameField + no tagged blocks
  // mask size field 4 bytes of 0, br 4 bytes of 0
  const extra = new Uint8Array(4 + 4 + nameField.length);
  // all zeros for mask size and br len already
  extra.set(nameField, 8);

  const recParts: number[] = [];
  const pushI32 = (n: number) => {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setInt32(0, n);
    for (const x of b) recParts.push(x);
  };
  const pushU16 = (n: number) => {
    const b = new Uint8Array(2);
    new DataView(b.buffer).setUint16(0, n);
    for (const x of b) recParts.push(x);
  };
  const pushU32 = (n: number) => {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setUint32(0, n);
    for (const x of b) recParts.push(x);
  };

  // bounds
  pushI32(0); pushI32(0); pushI32(h); pushI32(w);
  pushU16(channelInfos.length);
  for (const c of channelInfos) {
    pushU16(c.id < 0 ? c.id + 65536 : c.id); // write as int16 via DataView
  }
  // fix channel ids as int16 properly
  // rebuild channel info section more carefully below

  // Simpler: assemble with DataView on growing buffer
  const layerRec = assembleLayerRecord(w, h, name, chDataLen);
  const channelImage = assembleChannelImageData(plane);

  // layer info: length + count + records + channel data
  const layerInfoBody = new Uint8Array(2 + layerRec.length + channelImage.length);
  new DataView(layerInfoBody.buffer).setInt16(0, 1); // count = 1
  layerInfoBody.set(layerRec, 2);
  layerInfoBody.set(channelImage, 2 + layerRec.length);

  // layer info length rounded up to even
  let liLen = layerInfoBody.length;
  if (liLen % 2 === 1) liLen += 1;
  const layerInfo = new Uint8Array(4 + liLen);
  new DataView(layerInfo.buffer).setUint32(0, liLen);
  layerInfo.set(layerInfoBody, 4);

  // layer section = layer info only (no global mask)
  const layerSecLen = layerInfo.length;
  const layerSec = new Uint8Array(4 + layerSecLen);
  new DataView(layerSec.buffer).setUint32(0, layerSecLen);
  layerSec.set(layerInfo, 4);

  // composite raw RGB red
  const composite = new Uint8Array(2 + plane * docChannels);
  new DataView(composite.buffer).setUint16(0, 0);
  let o = 2;
  for (let i = 0; i < plane; i++) composite[o++] = 255; // R
  for (let i = 0; i < plane; i++) composite[o++] = 0;
  for (let i = 0; i < plane; i++) composite[o++] = 0;

  // header + cm + res + layers + composite
  const total = 26 + 4 + 4 + layerSec.length + composite.length;
  const buf = new Uint8Array(total);
  const v = new DataView(buf.buffer);
  buf[0] = 0x38; buf[1] = 0x42; buf[2] = 0x50; buf[3] = 0x53;
  v.setUint16(4, 1);
  v.setUint16(12, docChannels);
  v.setUint32(14, h);
  v.setUint32(18, w);
  v.setUint16(22, 8);
  v.setUint16(24, 3);
  let p = 26;
  v.setUint32(p, 0); p += 4;
  v.setUint32(p, 0); p += 4;
  buf.set(layerSec, p); p += layerSec.length;
  buf.set(composite, p);
  return buf;
}

function assembleLayerRecord(
  w: number,
  h: number,
  name: string,
  chDataLen: number,
): Uint8Array {
  const channels = [0, 1, 2, -1];
  // 16 bounds + 2 count + 6*4 channel info + 4 sig + 4 blend + 4 flags + 4 extraLen + extra
  const nameFieldLen = 4; // "Red" fits in 1+3
  const extraLen = 4 + 4 + nameFieldLen; // mask size, br size, name
  const size =
    16 + 2 + 6 * channels.length + 4 + 4 + 4 + 4 + extraLen;
  const buf = new Uint8Array(size);
  const v = new DataView(buf.buffer);
  let o = 0;
  v.setInt32(o, 0); o += 4;
  v.setInt32(o, 0); o += 4;
  v.setInt32(o, h); o += 4;
  v.setInt32(o, w); o += 4;
  v.setUint16(o, channels.length); o += 2;
  for (const id of channels) {
    v.setInt16(o, id); o += 2;
    v.setUint32(o, chDataLen); o += 4;
  }
  // 8BIM
  buf[o++] = 0x38; buf[o++] = 0x42; buf[o++] = 0x49; buf[o++] = 0x4d;
  // norm
  buf[o++] = 0x6e; buf[o++] = 0x6f; buf[o++] = 0x72; buf[o++] = 0x6d;
  buf[o++] = 255; // opacity
  buf[o++] = 0; // clipping base
  buf[o++] = 0; // flags visible
  buf[o++] = 0; // filler
  v.setUint32(o, extraLen); o += 4;
  v.setUint32(o, 0); o += 4; // no mask
  v.setUint32(o, 0); o += 4; // no blend ranges
  buf[o++] = name.length;
  for (let i = 0; i < name.length; i++) buf[o++] = name.charCodeAt(i);
  while (o % 4 !== 0) buf[o++] = 0; // should already be aligned for "Red"
  return buf.subarray(0, size);
}

function assembleChannelImageData(plane: number): Uint8Array {
  // 4 channels: R=255, G=0, B=0, A=255, each: compression 0 + plane bytes
  const per = 2 + plane;
  const buf = new Uint8Array(per * 4);
  const v = new DataView(buf.buffer);
  let o = 0;
  const planes = [
    new Uint8Array(plane).fill(255),
    new Uint8Array(plane).fill(0),
    new Uint8Array(plane).fill(0),
    new Uint8Array(plane).fill(255),
  ];
  for (const pl of planes) {
    v.setUint16(o, 0); o += 2;
    buf.set(pl, o); o += plane;
  }
  return buf;
}

describe('Tier 2 layered PSD', () => {
  it('sniffs and reads one pixel layer with blend metadata', () => {
    const buf = buildLayeredRgbPsd();
    expect(sniffPsdSignature(buf)).toBe(true);
    const r = readPsdTier2(buf);
    expect(r.layers).toHaveLength(1);
    const L = r.layers[0]!;
    expect(L.name).toBe('Red');
    expect(L.blendMode).toBe('norm');
    expect(L.opacity).toBe(255);
    expect(L.visible).toBe(true);
    expect(L.clipping).toBe(false);
    expect(L.sectionDivider).toBeNull();
    expect(L.channelData['0']?.[0]).toBe(255);
    expect(L.channelData['-1']?.[0]).toBe(255);
  });

  it('ingest produces pixel root', () => {
    const doc = ingestPsd(buildLayeredRgbPsd());
    expect(doc.width).toBe(2);
    expect(doc.roots).toHaveLength(1);
    const root = doc.roots[0]!;
    expect(root.kind).toBe('pixel');
    if (root.kind === 'pixel') {
      expect(root.name).toBe('Red');
      expect(root.rgba?.[0]).toBe(255);
      expect(root.rgba?.[3]).toBe(255);
    }
  });

  it('Tier 1 still works on layered file', () => {
    const r = readPsdTier1(buildLayeredRgbPsd());
    expect(r.rgba[0]).toBe(255);
  });
});

describe('layersToTree', () => {
  it('nests open folder + divider', () => {
    const mk = (
      name: string,
      div: 1 | 2 | 3 | null,
    ): import('../src/index.js').PsdLayerRecord =>
      ({
        top: 0,
        left: 0,
        bottom: 1,
        right: 1,
        channels: [],
        blendMode: div ? 'pass' : 'norm',
        opacity: 255,
        clipping: false,
        visible: true,
        name,
        unicodeName: null,
        mask: null,
        sectionDivider: div,
        channelData: {},
        taggedBlocks: {},
      });
    // bottom-to-top: child, divider(3), folder open(1)
    // Actually file order bottom-to-top: first in array is bottom.
    // Group: ... children ..., then open/closed folder marker is ABOVE children,
    // divider is BELOW children.
    // Bottom-to-top: [divider, child, openFolder]
    const layers = [mk('</Layer group>', 3), mk('Child', null), mk('Group', 1)];
    const tree = layersToTree(layers);
    expect(tree).toHaveLength(1);
    const g = tree[0]!;
    expect(g.kind).toBe('group');
    if (g.kind === 'group') {
      expect(g.name).toBe('Group');
      expect(g.children).toHaveLength(1);
      expect(g.children[0]?.kind).toBe('layer');
    }
  });
});