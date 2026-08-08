/**
 * PSD write Tier 2 — **P2-32**, `07` §2.5.
 *
 * Writes header, empty resources, layer records (8-bit RGB channels),
 * and section-5 composite. Groups as lsct markers.
 * Channel compression: **PackBits RLE (1)** by default (smaller files);
 * falls back to raw if RLE is larger than raw for that plane.
 */

import { encodeChannelRle8 } from '../read/binary.js';

/** User layer mask for PSD channel −2 (20-byte mask record + A8 plane). */
export interface WriteLayerMask {
  readonly top: number;
  readonly left: number;
  readonly bottom: number;
  readonly right: number;
  /** 0 or 255 typical; exterior default. */
  readonly defaultColor: number;
  /** A8 covering [left,right)×[top,bottom). */
  readonly a8: Uint8Array;
  /** Density 0..=255 (PSD mask parameters bit 0); omit = full / no param block. */
  readonly density?: number;
  /** Feather in px as float64 (PSD mask parameters bit 1). */
  readonly feather?: number;
}

export interface WriteLayer {
  readonly name: string;
  readonly top: number;
  readonly left: number;
  readonly bottom: number;
  readonly right: number;
  readonly opacity: number;
  readonly blendMode: string; // 4cc
  readonly visible: boolean;
  readonly clipping: boolean;
  /** Straight RGBA8 covering [left,right)×[top,bottom), or null for empty. */
  readonly rgba: Uint8Array | null;
  /** Group markers. */
  readonly sectionDivider?: 1 | 2 | 3;
  /** Extra 8BIM tagged blocks (key → payload). */
  readonly extraTagged?: Readonly<Record<string, Uint8Array>>;
  /** User mask (channel −2). */
  readonly mask?: WriteLayerMask | null;
}

/**
 * Document-level alpha or spot channel plane (**P3-24**).
 * Written as extra composite channels + image resource 1006 names.
 */
export interface WriteExtraChannel {
  readonly name: string;
  /** `"alpha"` | `"spot"` — both become named alpha channels in RGB mode. */
  readonly kind: 'alpha' | 'spot';
  /** Full-canvas A8, length width×height. */
  readonly a8: Uint8Array;
  /** Spot solidity 0..=100 (DisplayInfo-lite; stored in resource when spot). */
  readonly solidity?: number;
  /** Spot plate colour RGB 0..=255. */
  readonly colorRgb?: readonly [number, number, number];
}

export interface WriteDocument {
  readonly width: number;
  readonly height: number;
  readonly layers: readonly WriteLayer[]; // bottom-to-top
  readonly compositeRgba?: Uint8Array | null;
  /** Document-level alpha/spot planes (beyond RGB). */
  readonly extraChannels?: readonly WriteExtraChannel[];
  /**
   * Extra image resource blocks already serialized (sig+id+name+len+data).
   * Appended after alpha-name resources (**P6-14** layer comps 1065).
   */
  readonly extraImageResources?: readonly Uint8Array[];
}

function u16(n: number): Uint8Array {
  const b = new Uint8Array(2);
  new DataView(b.buffer).setUint16(0, n);
  return b;
}
function i16(n: number): Uint8Array {
  const b = new Uint8Array(2);
  new DataView(b.buffer).setInt16(0, n);
  return b;
}
function u32(n: number): Uint8Array {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, n);
  return b;
}
function i32(n: number): Uint8Array {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setInt32(0, n);
  return b;
}
function ascii(s: string): Uint8Array {
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 0xff;
  return b;
}
function cat(parts: Uint8Array[]): Uint8Array {
  const n = parts.reduce((a, p) => a + p.length, 0);
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

function blendKey(mode: string): Uint8Array {
  const m = (mode + '    ').slice(0, 4);
  return ascii(m);
}

function pascalName(name: string): Uint8Array {
  const s = name.slice(0, 255);
  const raw = new Uint8Array(1 + s.length);
  raw[0] = s.length;
  for (let i = 0; i < s.length; i++) raw[1 + i] = s.charCodeAt(i);
  const pad = (4 - (raw.length % 4)) % 4;
  return cat([raw, new Uint8Array(pad)]);
}

function layerRecord(L: WriteLayer): { rec: Uint8Array; channelBytes: Uint8Array } {
  const w = Math.max(0, L.right - L.left);
  const h = Math.max(0, L.bottom - L.top);
  const plane = w * h;
  const hasMask =
    L.mask != null &&
    L.mask.right > L.mask.left &&
    L.mask.bottom > L.mask.top &&
    L.mask.a8.length >=
      (L.mask.right - L.mask.left) * (L.mask.bottom - L.mask.top);

  const mw = hasMask ? L.mask!.right - L.mask!.left : 0;
  const mh = hasMask ? L.mask!.bottom - L.mask!.top : 0;
  const mplane = mw * mh;

  // Build planes first so we can size channel info (RLE lengths vary).
  const planes: Uint8Array[] = [];
  for (let c = 0; c < 4; c++) {
    const pl = new Uint8Array(plane);
    if (L.rgba && L.rgba.length >= plane * 4) {
      for (let i = 0; i < plane; i++) pl[i] = L.rgba[i * 4 + c] ?? 0;
    } else if (c === 3) {
      pl.fill(255);
    }
    planes.push(pl);
  }
  if (hasMask && L.mask) {
    const mpl = new Uint8Array(mplane);
    const src = L.mask.a8;
    mpl.set(src.subarray(0, Math.min(src.length, mplane)));
    planes.push(mpl);
  }

  // Channel order: R G B A then user mask −2 (Photoshop convention).
  const channelIds = hasMask ? [0, 1, 2, -1, -2] : [0, 1, 2, -1];
  const encodedPlanes: Uint8Array[] = [];
  for (let pi = 0; pi < planes.length; pi++) {
    const pl = planes[pi]!;
    const pw = pi === 4 ? mw : w;
    const ph = pi === 4 ? mh : h;
    encodedPlanes.push(encodePlanePreferRle(pl, pw, ph));
  }
  const chInfo = cat(
    channelIds.map((id, idx) => {
      const payload = encodedPlanes[idx]!;
      return cat([i16(id), u32(payload.length)]);
    }),
  );

  let lsct: Uint8Array = new Uint8Array(0);
  if (L.sectionDivider) {
    // 8BIM + lsct + len + type
    lsct = cat([ascii('8BIM'), ascii('lsct'), u32(4), u32(L.sectionDivider)]);
  }

  const tagged: Uint8Array[] = [];
  if (L.extraTagged) {
    for (const [key, payload] of Object.entries(L.extraTagged)) {
      const k = (key + '    ').slice(0, 4);
      tagged.push(cat([ascii('8BIM'), ascii(k), u32(payload.length), payload]));
    }
  }

  // Mask data: 20-byte base (no params); with params flags bit4 + pflags@18 (parseMask).
  let maskData: Uint8Array = new Uint8Array(0);
  if (hasMask && L.mask) {
    const M = L.mask;
    const hasDens = M.density !== undefined && M.density !== 255;
    const hasFeath = M.feather !== undefined && M.feather > 0;
    const hasParams = hasDens || hasFeath;
    if (!hasParams) {
      maskData = cat([
        i32(M.top),
        i32(M.left),
        i32(M.bottom),
        i32(M.right),
        new Uint8Array([M.defaultColor & 0xff, 0, 0, 0]),
      ]);
    } else {
      let pflags = 0;
      const tail: Uint8Array[] = [];
      if (hasDens) {
        pflags |= 1;
        tail.push(new Uint8Array([M.density! & 0xff]));
      }
      if (hasFeath) {
        pflags |= 2;
        const fd = new Uint8Array(8);
        new DataView(fd.buffer).setFloat64(0, M.feather!);
        tail.push(fd);
      }
      // 18 bytes rect+color+flags, then pflags at 18, then params (reader expects size>20).
      maskData = cat([
        i32(M.top),
        i32(M.left),
        i32(M.bottom),
        i32(M.right),
        new Uint8Array([M.defaultColor & 0xff, 0x10, pflags & 0xff]),
        ...tail,
      ]);
    }
  }

  const extraBody = cat([
    u32(maskData.length),
    maskData,
    u32(0), // blending ranges
    pascalName(L.name),
    lsct,
    ...tagged,
  ]);
  const rec = cat([
    i32(L.top),
    i32(L.left),
    i32(L.bottom),
    i32(L.right),
    u16(channelIds.length),
    chInfo,
    ascii('8BIM'),
    blendKey(L.blendMode || 'norm'),
    new Uint8Array([L.opacity & 0xff, L.clipping ? 1 : 0, L.visible ? 0 : 2, 0]),
    u32(extraBody.length),
    extraBody,
  ]);

  // channel image data (order matches chInfo) — each payload already has compression header
  const channelBytes = cat(encodedPlanes);
  return { rec, channelBytes };
}

/** Prefer RLE when it shrinks; otherwise raw. Payload = u16 compression + data. */
function encodePlanePreferRle(
  plane: Uint8Array,
  width: number,
  height: number,
): Uint8Array {
  if (width < 1 || height < 1 || plane.length === 0) {
    return u16(0); // empty raw
  }
  const raw = cat([u16(0), plane]);
  try {
    const rleBody = encodeChannelRle8(plane, width, height);
    const rle = cat([u16(1), rleBody]);
    return rle.length < raw.length ? rle : raw;
  } catch {
    return raw;
  }
}

/**
 * Image resource 1006 — alpha channel names as Pascal strings (`07` § resource table).
 * One string per extra channel (document-level).
 */
export function encodeAlphaChannelNames(
  names: readonly string[],
): Uint8Array {
  const parts: Uint8Array[] = [];
  for (const raw of names) {
    const s = raw.slice(0, 255);
    const b = new Uint8Array(1 + s.length);
    b[0] = s.length;
    for (let i = 0; i < s.length; i++) b[1 + i] = s.charCodeAt(i) & 0xff;
    parts.push(b);
  }
  return cat(parts);
}

/** Decode IR 1006 Pascal-string list (best-effort; stops on overrun). */
export function decodeAlphaChannelNames(data: Uint8Array): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < data.length) {
    const len = data[i] ?? 0;
    i += 1;
    if (i + len > data.length) break;
    let s = '';
    for (let j = 0; j < len; j++) s += String.fromCharCode(data[i + j]!);
    i += len;
    out.push(s);
  }
  return out;
}

/**
 * Image resource 1007 DisplayInfo — one 14-byte record per **extra** channel.
 * Layout (version 1): colorSpace u16 + 4×u16 color + opacity u16 + kind u8 + pad1.
 * Kind: 0 selected, 1 protected, 2 spot. Colour is 16-bit RGB (0..65535).
 */
export function encodeDisplayInfo(
  channels: readonly WriteExtraChannel[],
): Uint8Array {
  const n = channels.length;
  const body = new Uint8Array(4 + n * 14);
  const v = new DataView(body.buffer);
  v.setUint32(0, 1); // version
  let o = 4;
  for (const ch of channels) {
    const rgb = ch.colorRgb ?? [128, 128, 128];
    const sol = Math.max(0, Math.min(100, ch.solidity ?? 100));
    v.setUint16(o, 0); // RGB colour space
    o += 2;
    for (let c = 0; c < 3; c++) {
      const u8c = rgb[c] ?? 0;
      v.setUint16(o, Math.round((u8c / 255) * 65535));
      o += 2;
    }
    v.setUint16(o, 0); // fourth component unused for RGB
    o += 2;
    v.setUint16(o, sol);
    o += 2;
    body[o] = ch.kind === 'spot' ? 2 : 0;
    o += 1;
    body[o] = 0; // pad
    o += 1;
  }
  return body;
}

export interface DecodedDisplayInfo {
  readonly kind: 'alpha' | 'spot';
  readonly solidity: number;
  readonly colorRgb: readonly [number, number, number];
}

/** Decode IR 1007 DisplayInfo records (best-effort). */
export function decodeDisplayInfo(data: Uint8Array): DecodedDisplayInfo[] {
  if (data.length < 4) return [];
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength);
  // version at 0 — accept 1 or 2
  const out: DecodedDisplayInfo[] = [];
  let o = 4;
  while (o + 14 <= data.length) {
    // colorSpace at o (ignored)
    const r16 = v.getUint16(o + 2);
    const g16 = v.getUint16(o + 4);
    const b16 = v.getUint16(o + 6);
    const sol = v.getUint16(o + 10);
    const kindByte = data[o + 12] ?? 0;
    out.push({
      kind: kindByte === 2 ? 'spot' : 'alpha',
      solidity: Math.max(0, Math.min(100, sol)),
      colorRgb: [
        Math.round((r16 / 65535) * 255),
        Math.round((g16 / 65535) * 255),
        Math.round((b16 / 65535) * 255),
      ],
    });
    o += 14;
  }
  return out;
}

/** One 8BIM image resource block (even-padded data). */
export function encodeImageResource(
  id: number,
  data: Uint8Array,
  name = '',
): Uint8Array {
  const nameBytes = new Uint8Array(1 + Math.min(name.length, 255));
  nameBytes[0] = Math.min(name.length, 255);
  for (let i = 0; i < nameBytes[0]!; i++) {
    nameBytes[1 + i] = name.charCodeAt(i) & 0xff;
  }
  // Pascal name incl. length byte must be even.
  const namePad = (nameBytes.length % 2 === 1) ? new Uint8Array(1) : new Uint8Array(0);
  const dataPad = (data.length % 2 === 1) ? new Uint8Array(1) : new Uint8Array(0);
  return cat([
    ascii('8BIM'),
    u16(id),
    nameBytes,
    namePad,
    u32(data.length),
    data,
    dataPad,
  ]);
}

/** Write a PSD buffer (version 1, 8-bit RGB + optional document alpha/spot planes). */
export function writePsdTier2(doc: WriteDocument): Uint8Array {
  const w = doc.width;
  const h = doc.height;
  if (w < 1 || h < 1) throw new Error('invalid document size');

  const extras = doc.extraChannels ?? [];
  const extraCount = extras.length;
  // Header channel count = RGB + document-level extras (alpha/spot plates).
  const headerChannels = 3 + extraCount;

  const records: Uint8Array[] = [];
  const channelBlocks: Uint8Array[] = [];
  for (const L of doc.layers) {
    const { rec, channelBytes } = layerRecord(L);
    records.push(rec);
    channelBlocks.push(channelBytes);
  }

  // Negative layer count signals "document has transparency" (Photoshop convention).
  // We always write negative for multi-layer / alpha-capable exports so PS does not
  // treat the canvas as fully opaque background.
  const layerCountSigned =
    doc.layers.length === 0 ? 0 : -Math.abs(doc.layers.length);
  const layerInfoBody = cat([i16(layerCountSigned), ...records, ...channelBlocks]);
  let liLen = layerInfoBody.length;
  if (liLen % 2 === 1) liLen += 1;
  const layerInfo = cat([u32(liLen), layerInfoBody, new Uint8Array(liLen - layerInfoBody.length)]);

  const layerSec = cat([u32(layerInfo.length), layerInfo]);

  // composite: RGB + extra A8 planes (raw compression for extras; RLE optional later)
  const plane = w * h;
  const comp = doc.compositeRgba;
  const planes: Uint8Array[] = [
    new Uint8Array(plane),
    new Uint8Array(plane),
    new Uint8Array(plane),
  ];
  if (comp && comp.length >= plane * 4) {
    for (let i = 0; i < plane; i++) {
      planes[0]![i] = comp[i * 4] ?? 0;
      planes[1]![i] = comp[i * 4 + 1] ?? 0;
      planes[2]![i] = comp[i * 4 + 2] ?? 0;
    }
  }
  for (const ch of extras) {
    const a8 = new Uint8Array(plane);
    if (ch.a8.length >= plane) {
      a8.set(ch.a8.subarray(0, plane));
    } else {
      a8.set(ch.a8);
    }
    planes.push(a8);
  }
  // Section 5: one compression field for whole image when raw (mode 0), then planar data.
  // Photoshop expects: if compression is 0, all channels follow as raw planar.
  const composite = cat([u16(0), ...planes]);

  // Image resources: alpha names (1006) + DisplayInfo (1007) for spot colour/solidity
  // + optional extra blocks (e.g. layer comps 1065).
  const resourceParts: Uint8Array[] = [];
  if (extraCount > 0) {
    const names = extras.map((c) =>
      c.kind === 'spot' ? `${c.name || 'Spot'} (spot)` : c.name || 'Alpha',
    );
    resourceParts.push(encodeImageResource(1006, encodeAlphaChannelNames(names)));
    resourceParts.push(encodeImageResource(1007, encodeDisplayInfo(extras)));
  }
  if (doc.extraImageResources?.length) {
    for (const ir of doc.extraImageResources) {
      resourceParts.push(ir);
    }
  }
  const resourcesBody = cat(resourceParts);
  const resources = cat([u32(resourcesBody.length), resourcesBody]);

  const header = new Uint8Array(26);
  const v = new DataView(header.buffer);
  header[0] = 0x38;
  header[1] = 0x42;
  header[2] = 0x50;
  header[3] = 0x53;
  v.setUint16(4, 1);
  v.setUint16(12, headerChannels);
  v.setUint32(14, h);
  v.setUint32(18, w);
  v.setUint16(22, 8);
  v.setUint16(24, 3); // RGB mode — extras are alpha channels, not CMYK plates

  // colour mode data empty
  return cat([header, u32(0), resources, layerSec, composite]);
}