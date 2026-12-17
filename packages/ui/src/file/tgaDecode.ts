/**
 * Host TGA decode — **P6-11** (parity with core `decode_tga_rgba8`).
 * Uncompressed + RLE true-color; Rule 2: pure bytes, no React.
 */

export function sniffTga(bytes: Uint8Array): boolean {
  if (bytes.length < 18) return false;
  const ty = bytes[2]!;
  const bpp = bytes[16]!;
  return (ty === 2 || ty === 10) && (bpp === 16 || bpp === 24 || bpp === 32);
}

export function decodeTgaRgba8(
  bytes: Uint8Array,
): { width: number; height: number; rgba: Uint8Array } | null {
  if (!sniffTga(bytes)) return null;
  const idLen = bytes[0]!;
  const imgType = bytes[2]!;
  const w = bytes[12]! | (bytes[13]! << 8);
  const h = bytes[14]! | (bytes[15]! << 8);
  const bpp = bytes[16]!;
  const desc = bytes[17]!;
  const topLeft = (desc & 0x20) !== 0;
  if (w < 1 || h < 1 || w * h > 64 * 1024 * 1024) return null;
  const bppBytes = bpp >> 3;
  if (bppBytes < 2 || bppBytes > 4) return null;
  let off = 18 + idLen;
  if (off > bytes.length) return null;
  const n = w * h;
  const rgba = new Uint8Array(n * 4);

  const expand = (p: number): [number, number, number, number] => {
    if (bppBytes === 4) {
      return [bytes[p + 2]!, bytes[p + 1]!, bytes[p]!, bytes[p + 3]!];
    }
    if (bppBytes === 3) {
      return [bytes[p + 2]!, bytes[p + 1]!, bytes[p]!, 255];
    }
    const v = bytes[p]! | (bytes[p + 1]! << 8);
    const r = (((v >> 10) & 0x1f) * 255) / 31;
    const g = (((v >> 5) & 0x1f) * 255) / 31;
    const b = ((v & 0x1f) * 255) / 31;
    const a = v & 0x8000 ? 255 : 0;
    return [r | 0, g | 0, b | 0, a];
  };

  const put = (i: number, r: number, g: number, b: number, a: number): void => {
    if (i < 0 || i >= n) return;
    const o = i * 4;
    rgba[o] = r;
    rgba[o + 1] = g;
    rgba[o + 2] = b;
    rgba[o + 3] = a;
  };

  if (imgType === 2) {
    if (bytes.length < off + n * bppBytes) return null;
    for (let i = 0; i < n; i++) {
      const [r, g, b, a] = expand(off + i * bppBytes);
      put(i, r, g, b, a);
    }
  } else {
    let i = 0;
    while (i < n) {
      if (off >= bytes.length) return null;
      const packet = bytes[off]!;
      off += 1;
      const count = (packet & 0x7f) + 1;
      if (packet & 0x80) {
        if (off + bppBytes > bytes.length) return null;
        const [r, g, b, a] = expand(off);
        off += bppBytes;
        for (let k = 0; k < count && i < n; k++) {
          put(i, r, g, b, a);
          i += 1;
        }
      } else {
        for (let k = 0; k < count && i < n; k++) {
          if (off + bppBytes > bytes.length) return null;
          const [r, g, b, a] = expand(off);
          off += bppBytes;
          put(i, r, g, b, a);
          i += 1;
        }
      }
    }
  }

  if (!topLeft && h > 1) {
    const row = w * 4;
    for (let y = 0; y < ((h / 2) | 0); y++) {
      const a = y * row;
      const b = (h - 1 - y) * row;
      for (let x = 0; x < row; x++) {
        const t = rgba[a + x]!;
        rgba[a + x] = rgba[b + x]!;
        rgba[b + x] = t;
      }
    }
  }

  return { width: w, height: h, rgba };
}
