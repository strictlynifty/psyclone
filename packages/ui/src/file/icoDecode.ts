/**
 * Host ICO decode — **P6-11** (parity with core `decode_ico_rgba8`).
 * Largest entry by area; **32-bpp BITMAP** sync path + **PNG-in-ICO** async path
 * via browser `createImageBitmap` (no new deps).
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

function isPng(img: Uint8Array): boolean {
  return (
    img.length >= 8 &&
    img[0] === 0x89 &&
    img[1] === 0x50 &&
    img[2] === 0x4e &&
    img[3] === 0x47
  );
}

/** Entry metadata for largest-first walk. */
function listIcoEntries(
  bytes: Uint8Array,
): { index: number; w: number; h: number; size: number; offset: number }[] {
  if (!sniffIco(bytes) || bytes.length < 22) return [];
  const count = bytes[4]! | (bytes[5]! << 8);
  if (count < 1) return [];
  const out: { index: number; w: number; h: number; size: number; offset: number }[] =
    [];
  for (let i = 0; i < count; i++) {
    const e = 6 + i * 16;
    if (e + 16 > bytes.length) break;
    let w = bytes[e]!;
    let h = bytes[e + 1]!;
    if (w === 0) w = 256;
    if (h === 0) h = 256;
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
    out.push({ index: i, w, h, size, offset });
  }
  out.sort((a, b) => b.w * b.h - a.w * a.h);
  return out;
}

/**
 * Sync BITMAP-only path (legacy callers / tests).
 * Returns null for PNG-in-ICO or truncated data.
 */
export function decodeIcoRgba8(
  bytes: Uint8Array,
): { width: number; height: number; rgba: Uint8Array } | null {
  for (const ent of listIcoEntries(bytes)) {
    if (ent.offset + ent.size > bytes.length || ent.size < 8) continue;
    const img = bytes.subarray(ent.offset, ent.offset + ent.size);
    if (isPng(img)) continue; // async path
    const headerSize =
      img[0]! | (img[1]! << 8) | (img[2]! << 16) | (img[3]! << 24);
    if (headerSize < 40) continue;
    const dibW =
      img[4]! | (img[5]! << 8) | (img[6]! << 16) | (img[7]! << 24);
    const dibHSigned =
      (img[8]! | (img[9]! << 8) | (img[10]! << 16) | (img[11]! << 24)) >>> 0;
    const dibH =
      dibHSigned > 0x7fffffff ? dibHSigned - 0x100000000 : dibHSigned;
    const bitcount = img[14]! | (img[15]! << 8);
    if (bitcount !== 32) continue;
    const w = Math.abs(dibW | 0);
    const h = Math.floor(Math.abs(dibH | 0) / 2);
    if (w < 1 || h < 1 || w > 256 || h > 256) continue;
    const xorSize = w * h * 4;
    const dataOff = headerSize;
    if (dataOff + xorSize > img.length) continue;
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
  return null;
}

/**
 * Async: BITMAP first, then PNG-in-ICO via browser decoder.
 * Prefer this from open paths.
 */
export async function decodeIcoRgba8Async(
  bytes: Uint8Array,
): Promise<{ width: number; height: number; rgba: Uint8Array } | null> {
  const sync = decodeIcoRgba8(bytes);
  if (sync) return sync;

  if (typeof createImageBitmap !== 'function') return null;

  for (const ent of listIcoEntries(bytes)) {
    if (ent.offset + ent.size > bytes.length || ent.size < 8) continue;
    const img = bytes.subarray(ent.offset, ent.offset + ent.size);
    if (!isPng(img)) continue;
    try {
      // Copy into a fresh ArrayBuffer-backed view for Blob (SharedArrayBuffer-safe).
      const copy = new Uint8Array(img.byteLength);
      copy.set(img);
      const blob = new Blob([copy], { type: 'image/png' });
      const bmp = await createImageBitmap(blob);
      const c = document.createElement('canvas');
      c.width = bmp.width;
      c.height = bmp.height;
      const ctx = c.getContext('2d');
      if (!ctx) {
        bmp.close();
        continue;
      }
      ctx.drawImage(bmp, 0, 0);
      const data = ctx.getImageData(0, 0, bmp.width, bmp.height);
      bmp.close();
      return {
        width: bmp.width,
        height: bmp.height,
        rgba: new Uint8Array(data.data.buffer.slice(0)),
      };
    } catch {
      continue;
    }
  }
  return null;
}
