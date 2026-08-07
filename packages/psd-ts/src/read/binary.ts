/**
 * Shared PSD binary helpers — used by Tier 1 and Tier 2.
 */

import { PsdReadError } from './errors.js';

export function toU8(buf: ArrayBufferView | ArrayBuffer): Uint8Array {
  if (buf instanceof ArrayBuffer) return new Uint8Array(buf);
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
}

export function readU32(view: DataView, off: number): number {
  return view.getUint32(off);
}

export function readU16(view: DataView, off: number): number {
  return view.getUint16(off);
}

export function readI16(view: DataView, off: number): number {
  return view.getInt16(off);
}

export function readI32(view: DataView, off: number): number {
  return view.getInt32(off);
}

export function readU64(view: DataView, off: number): number {
  return Number(view.getBigUint64(off));
}

export function ascii4(u8: Uint8Array, off: number): string {
  return String.fromCharCode(u8[off]!, u8[off + 1]!, u8[off + 2]!, u8[off + 3]!);
}

/** PackBits into exactly `width` samples (8-bit). Returns next out offset. */
export function packbitsDecodeRow(
  src: Uint8Array,
  srcOff: number,
  srcLen: number,
  out: Uint8Array,
  outOff: number,
  width: number,
): number {
  let i = srcOff;
  const end = srcOff + srcLen;
  let o = outOff;
  const rowEnd = outOff + width;
  while (i < end && o < rowEnd) {
    const n = src[i]!;
    i += 1;
    if (n <= 127) {
      const count = n + 1;
      for (let k = 0; k < count && o < rowEnd && i < end; k++) {
        out[o++] = src[i++]!;
      }
    } else if (n >= 129) {
      const count = 257 - n;
      const v = i < end ? src[i++]! : 0;
      for (let k = 0; k < count && o < rowEnd; k++) {
        out[o++] = v;
      }
    }
  }
  return rowEnd;
}

/**
 * Encode one 8-bit scanline with PackBits (PSD compression 1).
 * Literal runs max 128; repeat runs max 128 (header 257−count).
 */
export function packbitsEncodeRow(row: Uint8Array): Uint8Array {
  const parts: number[] = [];
  let i = 0;
  const n = row.length;
  while (i < n) {
    // Count identical run from i
    let run = 1;
    while (i + run < n && row[i + run] === row[i] && run < 128) run += 1;
    if (run >= 2) {
      parts.push(257 - run, row[i]!);
      i += run;
      continue;
    }
    // Literal until an upcoming run of ≥2 or 128-cap
    const litStart = i;
    i += 1;
    while (i < n && i - litStart < 128) {
      let r = 1;
      while (i + r < n && row[i + r] === row[i] && r < 128) r += 1;
      if (r >= 2) break;
      i += 1;
    }
    const litCount = i - litStart;
    parts.push(litCount - 1);
    for (let k = 0; k < litCount; k++) parts.push(row[litStart + k]!);
  }
  return new Uint8Array(parts);
}

/**
 * Encode full plane (height rows × width) as PSD RLE channel payload
 * (row-length table of uint16 + PackBits rows). Compression type not included.
 */
export function encodeChannelRle8(
  plane: Uint8Array,
  width: number,
  height: number,
): Uint8Array {
  if (width < 1 || height < 1) return new Uint8Array(0);
  const rowLens: number[] = [];
  const rows: Uint8Array[] = [];
  for (let y = 0; y < height; y++) {
    const row = plane.subarray(y * width, y * width + width);
    const enc = packbitsEncodeRow(row);
    rowLens.push(enc.length);
    rows.push(enc);
  }
  const header = new Uint8Array(height * 2);
  const hv = new DataView(header.buffer);
  for (let y = 0; y < height; y++) hv.setUint16(y * 2, rowLens[y]!);
  let total = header.length;
  for (const r of rows) total += r.length;
  const out = new Uint8Array(total);
  out.set(header, 0);
  let o = header.length;
  for (const r of rows) {
    out.set(r, o);
    o += r.length;
  }
  return out;
}

/**
 * Decode one channel plane (height × width, 8-bit) with compression 0 or 1.
 * ZIP (2/3) deferred to later phase for 16/32-bit docs.
 */
export function decodeChannel8(
  u8: Uint8Array,
  off: number,
  length: number,
  width: number,
  height: number,
  isPsb: boolean,
  compression: number,
): { plane: Uint8Array; next: number } {
  if (width <= 0 || height <= 0) {
    return { plane: new Uint8Array(0), next: off + length };
  }
  const planeSize = width * height;
  if (compression === 0) {
    if (off + planeSize > u8.length) {
      throw new PsdReadError('truncated', 'raw channel truncated');
    }
    return {
      plane: u8.subarray(off, off + planeSize),
      next: off + length,
    };
  }
  if (compression === 1) {
    const view = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    const rowBytes = isPsb ? 4 : 2;
    let p = off;
    const lens: number[] = [];
    for (let y = 0; y < height; y++) {
      if (p + rowBytes > u8.length) {
        throw new PsdReadError('truncated', 'RLE channel row lengths truncated');
      }
      const n = rowBytes === 4 ? view.getUint32(p) : view.getUint16(p);
      lens.push(n);
      p += rowBytes;
    }
    const out = new Uint8Array(planeSize);
    let o = 0;
    for (let y = 0; y < height; y++) {
      const n = lens[y] ?? 0;
      if (p + n > u8.length) throw new PsdReadError('truncated', 'RLE channel data truncated');
      o = packbitsDecodeRow(u8, p, n, out, o, width);
      p += n;
    }
    return { plane: out, next: off + length };
  }
  throw new PsdReadError(
    'compression',
    `channel compression ${compression} not supported in Phase 1 Tier 2 (need 0 raw or 1 RLE)`,
  );
}

export function scanHasRealMergedData(
  u8: Uint8Array,
  start: number,
  end: number,
): boolean | null {
  let p = start;
  const view = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  while (p + 12 <= end) {
    if (u8[p] !== 0x38 || u8[p + 1] !== 0x42 || u8[p + 2] !== 0x49 || u8[p + 3] !== 0x4d) {
      p += 1;
      continue;
    }
    const id = view.getUint16(p + 4);
    p += 6;
    const nameLen = u8[p] ?? 0;
    p += 1 + nameLen;
    if ((nameLen + 1) % 2 === 1) p += 1;
    if (p + 4 > end) break;
    const size = view.getUint32(p);
    p += 4;
    if (id === 0x0421 && size >= 5) {
      const flag = u8[p + 4];
      return flag !== 0;
    }
    p += size + (size % 2);
  }
  return null;
}