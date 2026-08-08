/**
 * Host ICO decode — **P6-11** (parity with core `decode_ico_rgba8` for BITMAP path).
 * Largest 32-bpp entry; PNG-in-ICO deferred to core wasm when available.
 */

export function sniffIco(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 6 &&
    bytes[0] === 0 &&
    bytes[1] === 0 &&
    bytes[2] === 1 &&
    bytes[3] === 0
  );
}

export function decodeIcoRgba8(
  bytes: Uint8Array,
): { width: number; height: number; rgba: Uint8Array } | null {
  if (!sniffIco(bytes) || bytes.length < 22) return null;
  const count = bytes[4]! | (bytes[5]! << 8);
  if (count < 1) return null;
  let bestI = 0;
  let bestArea = 0;
  for (let i = 0; i < count; i++) {
    const e = 6 + i * 16;
    if (e + 16 > bytes.length) return null;
    let w = bytes[e]!;
    let h = bytes[e + 1]!;
    if (w === 0) w = 256;
    if (h === 0) h = 256;
    const area = w * h;
    if (area >= bestArea) {
      bestArea = area;
      bestI = i;
    }
  }
  const e = 6 + bestI * 16;
  const size =
    bytes[e + 8]! |
    (bytes[e + 9]! << 8) |
    (bytes[e + 10]! << 16) |
    (bytes[e + 11]! << 24);
  const offset =
    bytes[e + 12]! |
    (bytes[e + 13]! << 8) |
    (bytes[e + 14]! << 16) |
    (bytes[e + 15]! << 24);
  if (offset + size > bytes.length || size < 40) return null;
  const img = bytes.subarray(offset, offset + size);
  // PNG-in-ICO: not decoded on host (needs png crate); refuse honestly.
  if (
    img.length >= 8 &&
    img[0] === 0x89 &&
    img[1] === 0x50 &&
    img[2] === 0x4e &&
    img[3] === 0x47
  ) {
    return null;
  }
  const headerSize =
    img[0]! | (img[1]! << 8) | (img[2]! << 16) | (img[3]! << 24);
  if (headerSize < 40) return null;
  const dibW =
    img[4]! | (img[5]! << 8) | (img[6]! << 16) | (img[7]! << 24);
  const dibHSigned =
    (img[8]! | (img[9]! << 8) | (img[10]! << 16) | (img[11]! << 24)) >>> 0;
  // interpret as signed
  const dibH =
    dibHSigned > 0x7fffffff ? dibHSigned - 0x100000000 : dibHSigned;
  const bitcount = img[14]! | (img[15]! << 8);
  if (bitcount !== 32) return null;
  const w = Math.abs(dibW | 0);
  const h = Math.floor(Math.abs(dibH | 0) / 2);
  if (w < 1 || h < 1 || w > 256 || h > 256) return null;
  const xorSize = w * h * 4;
  const dataOff = headerSize;
  if (dataOff + xorSize > img.length) return null;
  const rgba = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const srcY = h - 1 - y;
    for (let x = 0; x < w; x++) {
      const si = dataOff + (srcY * w + x) * 4;
      const di = (y * w + x) * 4;
      rgba[di] = img[si + 2]!;
      rgba[di + 1] = img[si + 1]!;
      rgba[di + 2] = img[si]!;
      rgba[di + 3] = img[si + 3]!;
    }
  }
  return { width: w, height: h, rgba };
}
