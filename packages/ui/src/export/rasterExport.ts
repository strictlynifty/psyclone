/**
 * Raster export helpers — **P3-30**.
 * PNG/WebP/JPEG via canvas; TIFF via hand-rolled LE RGB encoder (no new deps).
 * Pixels come from paint-host flatten or canvas — never stored in React state.
 */

/** Encode straight RGBA8 → little-endian uncompressed RGB TIFF. */
export function encodeTiffRgb8(
  width: number,
  height: number,
  rgba: Uint8ClampedArray | Uint8Array,
): Uint8Array {
  if (width < 1 || height < 1) throw new Error('empty tiff');
  const nPix = width * height;
  const rgb = new Uint8Array(nPix * 3);
  for (let i = 0; i < nPix; i++) {
    const si = i * 4;
    const di = i * 3;
    rgb[di] = rgba[si] ?? 0;
    rgb[di + 1] = rgba[si + 1] ?? 0;
    rgb[di + 2] = rgba[si + 2] ?? 0;
  }
  const entryCount = 9;
  const ifdSize = 2 + 12 * entryCount + 4;
  const bpsArrayOff = 8 + ifdSize;
  const dataOff = bpsArrayOff + 6;
  const stripBytes = rgb.length;
  const out = new Uint8Array(dataOff + stripBytes);
  const view = new DataView(out.buffer);
  // II*\0
  out[0] = 0x49;
  out[1] = 0x49;
  view.setUint16(2, 42, true);
  view.setUint32(4, 8, true);
  let o = 8;
  view.setUint16(o, entryCount, true);
  o += 2;
  const writeEntry = (tag: number, typ: number, count: number, value: number): void => {
    view.setUint16(o, tag, true);
    view.setUint16(o + 2, typ, true);
    view.setUint32(o + 4, count, true);
    view.setUint32(o + 8, value, true);
    o += 12;
  };
  writeEntry(256, 3, 1, width);
  writeEntry(257, 3, 1, height);
  writeEntry(258, 3, 3, bpsArrayOff);
  writeEntry(259, 3, 1, 1);
  writeEntry(262, 3, 1, 2);
  writeEntry(273, 4, 1, dataOff);
  writeEntry(277, 3, 1, 3);
  writeEntry(278, 3, 1, height);
  writeEntry(279, 4, 1, stripBytes);
  view.setUint32(o, 0, true);
  // bps
  view.setUint16(bpsArrayOff, 8, true);
  view.setUint16(bpsArrayOff + 2, 8, true);
  view.setUint16(bpsArrayOff + 4, 8, true);
  out.set(rgb, dataOff);
  return out;
}

/**
 * Encode straight RGBA8 → little-endian uncompressed RGBA TIFF (**P3-30** alpha path).
 * Extra Samples tag 338 = 2 (unassociated alpha).
 */
export function encodeTiffRgba8(
  width: number,
  height: number,
  rgba: Uint8ClampedArray | Uint8Array,
): Uint8Array {
  if (width < 1 || height < 1) throw new Error('empty tiff');
  const nPix = width * height;
  const plane = new Uint8Array(nPix * 4);
  plane.set(rgba.subarray(0, plane.length));
  const entryCount = 10;
  const ifdSize = 2 + 12 * entryCount + 4;
  const bpsArrayOff = 8 + ifdSize;
  const extraOff = bpsArrayOff + 8; // 4×u16 bps
  const dataOff = extraOff + 2;
  const stripBytes = plane.length;
  const out = new Uint8Array(dataOff + stripBytes);
  const view = new DataView(out.buffer);
  out[0] = 0x49;
  out[1] = 0x49;
  view.setUint16(2, 42, true);
  view.setUint32(4, 8, true);
  let o = 8;
  view.setUint16(o, entryCount, true);
  o += 2;
  const writeEntry = (tag: number, typ: number, count: number, value: number): void => {
    view.setUint16(o, tag, true);
    view.setUint16(o + 2, typ, true);
    view.setUint32(o + 4, count, true);
    view.setUint32(o + 8, value, true);
    o += 12;
  };
  writeEntry(256, 3, 1, width);
  writeEntry(257, 3, 1, height);
  writeEntry(258, 3, 4, bpsArrayOff);
  writeEntry(259, 3, 1, 1);
  writeEntry(262, 3, 1, 2);
  writeEntry(273, 4, 1, dataOff);
  writeEntry(277, 3, 1, 4);
  writeEntry(278, 3, 1, height);
  writeEntry(279, 4, 1, stripBytes);
  writeEntry(338, 3, 1, 2); // ExtraSamples unassociated alpha
  view.setUint32(o, 0, true);
  for (let i = 0; i < 4; i++) view.setUint16(bpsArrayOff + i * 2, 8, true);
  view.setUint16(extraOff, 2, true);
  out.set(plane, dataOff);
  return out;
}

/** Decode our own LE uncompressed RGB/RGBA TIFF → RGBA8. */
export function decodeTiffRgb8(
  bytes: Uint8Array,
): { width: number; height: number; rgba: Uint8ClampedArray } | null {
  if (bytes.length < 8) return null;
  if (!(bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 42 && bytes[3] === 0)) {
    // Only little-endian path for hand-rolled codec.
    return null;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ifd = view.getUint32(4, true);
  if (ifd + 2 > bytes.length) return null;
  const count = view.getUint16(ifd, true);
  let width = 0;
  let height = 0;
  let stripOff = 0;
  let stripCount = 0;
  let spp = 3;
  for (let i = 0; i < count; i++) {
    const e = ifd + 2 + i * 12;
    if (e + 12 > bytes.length) break;
    const tag = view.getUint16(e, true);
    const value = view.getUint32(e + 8, true);
    if (tag === 256) width = value;
    if (tag === 257) height = value;
    if (tag === 273) stripOff = value;
    if (tag === 279) stripCount = value;
    if (tag === 277) spp = value;
  }
  if (width < 1 || height < 1 || stripOff < 1) return null;
  const need = width * height * spp;
  if (stripOff + need > bytes.length && stripCount > 0 && stripOff + stripCount > bytes.length) {
    return null;
  }
  const n = width * height;
  const rgba = new Uint8ClampedArray(n * 4);
  for (let i = 0; i < n; i++) {
    const si = stripOff + i * spp;
    const di = i * 4;
    rgba[di] = bytes[si] ?? 0;
    rgba[di + 1] = bytes[si + 1] ?? 0;
    rgba[di + 2] = bytes[si + 2] ?? 0;
    rgba[di + 3] = spp >= 4 ? (bytes[si + 3] ?? 255) : 255;
  }
  return { width, height, rgba };
}

export function sniffTiff(bytes: Uint8Array): boolean {
  return (
    (bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 42 && bytes[3] === 0) ||
    (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0 && bytes[3] === 42)
  );
}

export type RasterExportFormat = 'png' | 'jpeg' | 'webp' | 'tiff';

export function downloadBytes(bytes: Uint8Array, filename: string, mime: string): void {
  const blob = new Blob([new Uint8Array(bytes)], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** Put RGBA into a canvas and export via browser encoder. */
export async function exportRgbaViaCanvas(
  width: number,
  height: number,
  rgba: Uint8ClampedArray | Uint8Array,
  format: 'png' | 'jpeg' | 'webp',
  quality = 0.92,
): Promise<Blob | null> {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const copy = new Uint8ClampedArray(width * height * 4);
  copy.set(rgba.subarray(0, copy.length));
  try {
    ctx.putImageData(new ImageData(copy, width, height), 0, 0);
  } catch {
    return null;
  }
  const mime = format === 'png' ? 'image/png' : format === 'jpeg' ? 'image/jpeg' : 'image/webp';
  return new Promise((resolve) => {
    c.toBlob((b) => resolve(b), mime, quality);
  });
}

export function baseName(title: string): string {
  return (title || 'document').replace(/\.[^.]+$/, '') || 'document';
}

/** Safe fragment for layer export filenames (no path separators). */
export function safeLayerFilename(name: string, index: number): string {
  const cleaned = (name || '')
    .replace(
      new RegExp(`[<>:"/\\\\|?*${String.fromCharCode(0)}-${String.fromCharCode(31)}]`, 'g'),
      '_',
    )
    .replace(/\s+/g, '-')
    .replace(/\.+/g, '.')
    .replace(/-+/g, '-')
    .slice(0, 64)
    .replace(/^[-.]+|[-.]+$/g, '');
  const base = cleaned.length > 0 ? cleaned : `layer-${index}`;
  return `${String(index).padStart(2, '0')}-${base}`;
}
