/**
 * Hand-rolled BMP / TGA / ICO / Radiance HDR encoders — **P6-11**.
 * Mirrors `psyclone-core` `psy/codec/extra.rs` (no new deps, ADR-025).
 * Pixels are flatten buffers only — never React state (Rule 2).
 */

/** Uncompressed 32-bit BMP BGRA bottom-up. */
export function encodeBmpRgba8(
  width: number,
  height: number,
  rgba: Uint8ClampedArray | Uint8Array,
): Uint8Array {
  const w = width | 0;
  const h = height | 0;
  if (w < 1 || h < 1) throw new Error('bmp empty');
  const n = w * h;
  if (rgba.length < n * 4) throw new Error('bmp short rgba');
  const pixelBytes = n * 4;
  const fileSize = 14 + 40 + pixelBytes;
  const out = new Uint8Array(fileSize);
  out[0] = 0x42;
  out[1] = 0x4d;
  const view = new DataView(out.buffer);
  view.setUint32(2, fileSize, true);
  view.setUint32(10, 54, true);
  view.setUint32(14, 40, true);
  view.setInt32(18, w, true);
  view.setInt32(22, h, true);
  view.setUint16(26, 1, true);
  view.setUint16(28, 32, true);
  let o = 54;
  for (let y = h - 1; y >= 0; y--) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      out[o++] = rgba[i + 2] ?? 0;
      out[o++] = rgba[i + 1] ?? 0;
      out[o++] = rgba[i] ?? 0;
      out[o++] = rgba[i + 3] ?? 255;
    }
  }
  return out;
}

/** Uncompressed TGA 32 bpp BGRA, top-left origin. */
export function encodeTgaRgba8(
  width: number,
  height: number,
  rgba: Uint8ClampedArray | Uint8Array,
): Uint8Array {
  const w = width | 0;
  const h = height | 0;
  if (w < 1 || h < 1 || w > 0xffff || h > 0xffff) throw new Error('tga dims');
  const n = w * h;
  if (rgba.length < n * 4) throw new Error('tga short rgba');
  const out = new Uint8Array(18 + n * 4);
  out[2] = 2;
  out[12] = w & 0xff;
  out[13] = (w >> 8) & 0xff;
  out[14] = h & 0xff;
  out[15] = (h >> 8) & 0xff;
  out[16] = 32;
  out[17] = 0x28;
  let o = 18;
  for (let i = 0; i < n; i++) {
    const s = i * 4;
    out[o++] = rgba[s + 2] ?? 0;
    out[o++] = rgba[s + 1] ?? 0;
    out[o++] = rgba[s] ?? 0;
    out[o++] = rgba[s + 3] ?? 255;
  }
  return out;
}

/** Single 32-bpp ICO (1..256). */
export function encodeIcoRgba8(
  width: number,
  height: number,
  rgba: Uint8ClampedArray | Uint8Array,
): Uint8Array {
  const w = width | 0;
  const h = height | 0;
  if (w < 1 || h < 1 || w > 256 || h > 256) throw new Error('ico size 1..=256');
  const n = w * h;
  if (rgba.length < n * 4) throw new Error('ico short rgba');
  const xorSize = n * 4;
  const andRow = Math.ceil(w / 32) * 4;
  const andSize = andRow * h;
  const dibSize = 40 + xorSize + andSize;
  const offset = 6 + 16;
  const fileSize = offset + dibSize;
  const out = new Uint8Array(fileSize);
  const view = new DataView(out.buffer);
  out[2] = 1;
  out[4] = 1;
  out[6] = w === 256 ? 0 : w;
  out[7] = h === 256 ? 0 : h;
  out[10] = 1;
  out[12] = 32;
  view.setUint32(14, dibSize, true);
  view.setUint32(18, offset, true);
  let o = offset;
  view.setUint32(o, 40, true);
  o += 4;
  view.setInt32(o, w, true);
  o += 4;
  view.setInt32(o, h * 2, true);
  o += 4;
  view.setUint16(o, 1, true);
  o += 2;
  view.setUint16(o, 32, true);
  o += 2;
  o += 24;
  for (let y = h - 1; y >= 0; y--) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      out[o++] = rgba[i + 2] ?? 0;
      out[o++] = rgba[i + 1] ?? 0;
      out[o++] = rgba[i] ?? 0;
      out[o++] = rgba[i + 3] ?? 255;
    }
  }
  return out;
}

function srgbToLinear(u: number): number {
  const x = u / 255;
  return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
}

function linearToRgbe(r: number, g: number, b: number): [number, number, number, number] {
  const maxC = Math.max(r, g, b);
  if (maxC < 1e-32) return [0, 0, 0, 0];
  const exp = Math.floor(Math.log2(maxC)) + 1;
  const e = exp + 128;
  if (e <= 0) return [0, 0, 0, 0];
  if (e >= 255) return [255, 255, 255, 255];
  const scale = 256 / Math.pow(2, exp);
  return [
    Math.min(255, Math.max(0, Math.floor(r * scale))),
    Math.min(255, Math.max(0, Math.floor(g * scale))),
    Math.min(255, Math.max(0, Math.floor(b * scale))),
    e,
  ];
}

/** Radiance RGBE flat encode (display sRGB → linear → RGBE). */
export function encodeHdrRgba8(
  width: number,
  height: number,
  rgba: Uint8ClampedArray | Uint8Array,
): Uint8Array {
  const w = width | 0;
  const h = height | 0;
  if (w < 1 || h < 1 || w > 16384 || h > 16384) throw new Error('hdr dims');
  const n = w * h;
  if (rgba.length < n * 4) throw new Error('hdr short rgba');
  const header = `#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${h} +X ${w}\n`;
  const head = new TextEncoder().encode(header);
  const out = new Uint8Array(head.length + n * 4);
  out.set(head, 0);
  let o = head.length;
  for (let i = 0; i < n; i++) {
    const s = i * 4;
    const [rr, gg, bb, e] = linearToRgbe(
      srgbToLinear(rgba[s] ?? 0),
      srgbToLinear(rgba[s + 1] ?? 0),
      srgbToLinear(rgba[s + 2] ?? 0),
    );
    out[o++] = rr;
    out[o++] = gg;
    out[o++] = bb;
    out[o++] = e;
  }
  return out;
}
