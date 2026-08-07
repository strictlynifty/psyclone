/**
 * PSD write Tier 2 — **P2-32**, `07` §2.5.
 *
 * Writes header, empty resources, layer records (8-bit RGB raw channels),
 * and section-5 composite. Groups as lsct markers. Compression: raw (0) for simplicity;
 * RLE is the Phase 3 default for production writers.
 */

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
}

export interface WriteDocument {
  readonly width: number;
  readonly height: number;
  readonly layers: readonly WriteLayer[]; // bottom-to-top
  readonly compositeRgba?: Uint8Array | null;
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
  const channels = [0, 1, 2, -1];
  const chDataLen = 2 + plane; // compression + data
  const chInfo = cat(
    channels.map((id) => cat([i16(id), u32(chDataLen)])),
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

  const extraBody = cat([
    u32(0), // mask size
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
    u16(4),
    chInfo,
    ascii('8BIM'),
    blendKey(L.blendMode || 'norm'),
    new Uint8Array([L.opacity & 0xff, L.clipping ? 1 : 0, L.visible ? 0 : 2, 0]),
    u32(extraBody.length),
    extraBody,
  ]);

  // channel image data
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
  const channelBytes = cat(
    planes.map((pl) => cat([u16(0), pl])),
  );
  return { rec, channelBytes };
}

/** Write a PSD buffer (version 1, 8-bit RGB). */
export function writePsdTier2(doc: WriteDocument): Uint8Array {
  const w = doc.width;
  const h = doc.height;
  if (w < 1 || h < 1) throw new Error('invalid document size');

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

  // composite
  const plane = w * h;
  const comp = doc.compositeRgba;
  const planes = [new Uint8Array(plane), new Uint8Array(plane), new Uint8Array(plane)];
  if (comp && comp.length >= plane * 4) {
    for (let i = 0; i < plane; i++) {
      planes[0]![i] = comp[i * 4] ?? 0;
      planes[1]![i] = comp[i * 4 + 1] ?? 0;
      planes[2]![i] = comp[i * 4 + 2] ?? 0;
    }
  }
  const composite = cat([u16(0), planes[0]!, planes[1]!, planes[2]!]);

  const header = new Uint8Array(26);
  const v = new DataView(header.buffer);
  header[0] = 0x38;
  header[1] = 0x42;
  header[2] = 0x50;
  header[3] = 0x53;
  v.setUint16(4, 1);
  v.setUint16(12, 3);
  v.setUint32(14, h);
  v.setUint32(18, w);
  v.setUint16(22, 8);
  v.setUint16(24, 3);

  return cat([header, u32(0), u32(0), layerSec, composite]);
}