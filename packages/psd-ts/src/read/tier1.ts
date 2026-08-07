/**
 * PSD Tier 1 — **P1-28**, `07` §1.2, §2.6.
 *
 * Header + colour mode data skip + section-5 composite decode (raw + PackBits RLE)
 * for 8-bit RGB/Gray. Checks resource 1057 `hasRealMergedData` when resources are
 * walked; if the flag is present and false, refuses rather than showing a wrong image.
 *
 * Must never run on the main thread for large files (`07` §7.6) — call from a worker.
 */

export type PsdColorMode =
  | 'bitmap'
  | 'grayscale'
  | 'indexed'
  | 'rgb'
  | 'cmyk'
  | 'multichannel'
  | 'duotone'
  | 'lab'
  | 'unknown';

export type PsdBitDepth = 1 | 8 | 16 | 32;

export interface PsdHeader {
  readonly signature: '8BPS';
  readonly version: 1 | 2;
  readonly channels: number;
  readonly height: number;
  readonly width: number;
  readonly depth: PsdBitDepth;
  readonly colorMode: PsdColorMode;
  readonly isPsb: boolean;
}

export interface PsdTier1Result {
  readonly header: PsdHeader;
  /** Straight RGBA8, row-major, length width*height*4. */
  readonly rgba: Uint8ClampedArray;
  readonly hasRealMergedData: boolean | null;
  readonly notes: readonly string[];
}

export class PsdReadError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'PsdReadError';
    this.code = code;
  }
}

const COLOR_MODES: Record<number, PsdColorMode> = {
  0: 'bitmap',
  1: 'grayscale',
  2: 'indexed',
  3: 'rgb',
  4: 'cmyk',
  7: 'multichannel',
  8: 'duotone',
  9: 'lab',
};

/** True when the buffer starts with `8BPS`. */
export function sniffPsdSignature(buf: ArrayBufferView | ArrayBuffer): boolean {
  const u8 = toU8(buf);
  return u8.length >= 4 && u8[0] === 0x38 && u8[1] === 0x42 && u8[2] === 0x50 && u8[3] === 0x53;
}

/** Parse only the 26-byte header. */
export function readPsdHeader(buf: ArrayBufferView | ArrayBuffer): PsdHeader {
  const u8 = toU8(buf);
  if (u8.length < 26) throw new PsdReadError('truncated', 'PSD header needs 26 bytes');
  if (!sniffPsdSignature(u8)) throw new PsdReadError('signature', 'not a PSD/PSB (expected 8BPS)');
  const view = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const version = view.getUint16(4);
  if (version !== 1 && version !== 2) {
    throw new PsdReadError('version', `unsupported PSD version ${version}`);
  }
  const channels = view.getUint16(12);
  const height = view.getUint32(14);
  const width = view.getUint32(18);
  const depth = view.getUint16(22) as PsdBitDepth;
  const modeN = view.getUint16(24);
  if (width < 1 || height < 1) {
    throw new PsdReadError('geometry', 'width/height must be ≥ 1');
  }
  if (![1, 8, 16, 32].includes(depth)) {
    throw new PsdReadError('depth', `unsupported bit depth ${depth}`);
  }
  return {
    signature: '8BPS',
    version: version as 1 | 2,
    channels,
    height,
    width,
    depth,
    colorMode: COLOR_MODES[modeN] ?? 'unknown',
    isPsb: version === 2,
  };
}

/**
 * Tier 1: decode the flattened composite when possible.
 *
 * Supports: 8-bit RGB (3–4 ch) and Gray (1–2 ch), compression 0 (raw) and 1 (RLE).
 */
export function readPsdTier1(buf: ArrayBufferView | ArrayBuffer): PsdTier1Result {
  const u8 = toU8(buf);
  const header = readPsdHeader(u8);
  const notes: string[] = [];
  const view = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let off = 26;

  // Colour mode data
  const cmLen = view.getUint32(off);
  off += 4 + cmLen;

  // Image resources
  if (off + 4 > u8.length) throw new PsdReadError('truncated', 'cut off before image resources');
  const resLen = view.getUint32(off);
  off += 4;
  const resStart = off;
  const resEnd = off + resLen;
  let hasRealMergedData: boolean | null = null;
  if (resLen > 0 && resEnd <= u8.length) {
    hasRealMergedData = scanHasRealMergedData(u8, resStart, resEnd);
  }
  off = resEnd;

  if (hasRealMergedData === false) {
    throw new PsdReadError(
      'no-real-merged',
      'image resource 1057 hasRealMergedData is false — Tier 1 refuses; open with Tier 2 layers',
    );
  }

  // Layer and mask info — skip entirely for Tier 1
  if (off + 4 > u8.length) throw new PsdReadError('truncated', 'cut off before layer section');
  const layerSecLen = header.isPsb
    ? Number(view.getBigUint64(off))
    : view.getUint32(off);
  off += header.isPsb ? 8 : 4;
  off += layerSecLen;

  if (off + 2 > u8.length) throw new PsdReadError('truncated', 'cut off before composite');
  const compression = view.getUint16(off);
  off += 2;

  if (header.depth !== 8) {
    throw new PsdReadError(
      'depth',
      `Tier 1 composite decode supports 8-bit only in this build (got ${header.depth})`,
    );
  }
  if (header.colorMode !== 'rgb' && header.colorMode !== 'grayscale') {
    throw new PsdReadError(
      'mode',
      `Tier 1 supports RGB/Gray only (got ${header.colorMode})`,
    );
  }

  const ch = header.channels;
  const plane = header.width * header.height;
  let planes: Uint8Array[] = [];

  if (compression === 0) {
    const need = plane * ch;
    if (off + need > u8.length) throw new PsdReadError('truncated', 'raw composite truncated');
    for (let c = 0; c < ch; c++) {
      planes.push(u8.subarray(off + c * plane, off + (c + 1) * plane));
    }
  } else if (compression === 1) {
    planes = decodeRlePlanes(u8, off, header, view);
  } else {
    throw new PsdReadError('compression', `unsupported composite compression ${compression}`);
  }

  const rgba = planarToRgba8(planes, header.width, header.height, header.colorMode);
  if (hasRealMergedData === null) {
    notes.push('resource 1057 absent — composite accepted with caution');
  }
  return { header, rgba, hasRealMergedData, notes };
}

function toU8(buf: ArrayBufferView | ArrayBuffer): Uint8Array {
  if (buf instanceof ArrayBuffer) return new Uint8Array(buf);
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
}

function scanHasRealMergedData(u8: Uint8Array, start: number, end: number): boolean | null {
  let p = start;
  const view = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  while (p + 12 <= end) {
    // signature 8BIM
    if (u8[p] !== 0x38 || u8[p + 1] !== 0x42 || u8[p + 2] !== 0x49 || u8[p + 3] !== 0x4d) {
      p += 1;
      continue;
    }
    const id = view.getUint16(p + 4);
    p += 6;
    const nameLen = u8[p] ?? 0;
    p += 1 + nameLen;
    if ((nameLen + 1) % 2 === 1) p += 1; // pad
    if (p + 4 > end) break;
    const size = view.getUint32(p);
    p += 4;
    if (id === 0x0421 && size >= 5) {
      // Version Info: 4B version, 1B hasRealMergedData
      const flag = u8[p + 4];
      return flag !== 0;
    }
    p += size + (size % 2); // pad to even
  }
  return null;
}

function decodeRlePlanes(
  u8: Uint8Array,
  off: number,
  header: PsdHeader,
  view: DataView,
): Uint8Array[] {
  const rowBytes = header.isPsb ? 4 : 2;
  const rows = header.height * header.channels;
  const lens: number[] = [];
  let p = off;
  for (let i = 0; i < rows; i++) {
    if (p + rowBytes > u8.length) throw new PsdReadError('truncated', 'RLE row lengths truncated');
    const n = rowBytes === 4 ? view.getUint32(p) : view.getUint16(p);
    lens.push(n);
    p += rowBytes;
  }
  const planes: Uint8Array[] = [];
  const planeSize = header.width * header.height;
  for (let c = 0; c < header.channels; c++) {
    const out = new Uint8Array(planeSize);
    let o = 0;
    for (let y = 0; y < header.height; y++) {
      const idx = c * header.height + y;
      const n = lens[idx] ?? 0;
      if (p + n > u8.length) throw new PsdReadError('truncated', 'RLE data truncated');
      o = packbitsDecodeRow(u8, p, n, out, o, header.width);
      p += n;
    }
    planes.push(out);
  }
  return planes;
}

/** PackBits into exactly `width` bytes starting at `outOff`. Returns next out offset. */
function packbitsDecodeRow(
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
    // 128 = nop
  }
  return rowEnd;
}

function planarToRgba8(
  planes: Uint8Array[],
  w: number,
  h: number,
  mode: PsdColorMode,
): Uint8ClampedArray {
  const n = w * h;
  const rgba = new Uint8ClampedArray(n * 4);
  if (mode === 'grayscale') {
    const g = planes[0] ?? new Uint8Array(n);
    const a = planes[1];
    for (let i = 0; i < n; i++) {
      const v = g[i] ?? 0;
      const o = i * 4;
      rgba[o] = v;
      rgba[o + 1] = v;
      rgba[o + 2] = v;
      rgba[o + 3] = a ? (a[i] ?? 255) : 255;
    }
    return rgba;
  }
  // RGB
  const r = planes[0] ?? new Uint8Array(n);
  const g = planes[1] ?? new Uint8Array(n);
  const b = planes[2] ?? new Uint8Array(n);
  const a = planes[3];
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    rgba[o] = r[i] ?? 0;
    rgba[o + 1] = g[i] ?? 0;
    rgba[o + 2] = b[i] ?? 0;
    rgba[o + 3] = a ? (a[i] ?? 255) : 255;
  }
  return rgba;
}