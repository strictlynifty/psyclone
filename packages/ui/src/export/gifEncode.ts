/**
 * Single-frame GIF89a encoder — **P3-30**.
 * Pure TS (no deps). Octree-ish palette + GIF LZW.
 * Adversarial: empty dims → empty bytes; alpha < 128 treated as transparent index 0.
 */

/** Quantize RGBA to ≤256 palette indices (index 0 reserved for transparent). */
export function quantizeRgbaToGifPalette(
  width: number,
  height: number,
  rgba: Uint8Array,
): { indices: Uint8Array; palette: Uint8Array; transparentIndex: number } {
  const n = width * height;
  const need = n * 4;
  if (width < 1 || height < 1 || rgba.length < need) {
    return {
      indices: new Uint8Array(0),
      palette: new Uint8Array([0, 0, 0]),
      transparentIndex: 0,
    };
  }

  // Collect opaque colours with simple 5-bit bucket merge (32³ = 32768 max).
  const buckets = new Map<number, { r: number; g: number; b: number; c: number }>();
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const a = rgba[o + 3]!;
    if (a < 128) continue;
    const r = rgba[o]!;
    const g = rgba[o + 1]!;
    const b = rgba[o + 2]!;
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    const prev = buckets.get(key);
    if (prev) {
      prev.r += r;
      prev.g += g;
      prev.b += b;
      prev.c += 1;
    } else {
      buckets.set(key, { r, g, b, c: 1 });
    }
  }

  type Col = { r: number; g: number; b: number; c: number };
  const cols: Col[] = [];
  for (const v of buckets.values()) {
    cols.push({
      r: Math.round(v.r / v.c),
      g: Math.round(v.g / v.c),
      b: Math.round(v.b / v.c),
      c: v.c,
    });
  }
  cols.sort((a, b) => b.c - a.c);

  // Index 0 = transparent black; up to 255 opaque colours.
  const maxOpaque = 255;
  const paletteCols = cols.slice(0, maxOpaque);
  while (paletteCols.length < 1) {
    paletteCols.push({ r: 0, g: 0, b: 0, c: 1 });
  }

  // Build palette size power of 2 (min 2 for GIF).
  let palSize = 2;
  while (palSize < paletteCols.length + 1) palSize *= 2;
  if (palSize > 256) palSize = 256;

  const palette = new Uint8Array(palSize * 3);
  // 0 = transparent
  palette[0] = 0;
  palette[1] = 0;
  palette[2] = 0;
  for (let i = 0; i < paletteCols.length && i + 1 < palSize; i++) {
    const c = paletteCols[i]!;
    const o = (i + 1) * 3;
    palette[o] = c.r;
    palette[o + 1] = c.g;
    palette[o + 2] = c.b;
  }

  const indices = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    if (rgba[o + 3]! < 128) {
      indices[i] = 0;
      continue;
    }
    const r = rgba[o]!;
    const g = rgba[o + 1]!;
    const b = rgba[o + 2]!;
    let best = 1;
    let bestD = 1e15;
    for (let p = 1; p < palSize; p++) {
      const po = p * 3;
      // Skip unused black slots beyond defined palette
      if (p > paletteCols.length) break;
      const dr = r - palette[po]!;
      const dg = g - palette[po + 1]!;
      const db = b - palette[po + 2]!;
      const d = dr * dr + dg * dg + db * db;
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    indices[i] = best;
  }

  return { indices, palette, transparentIndex: 0 };
}

/** GIF LZW encode of index stream (code size = minCodeSize). */
export function lzwEncodeGif(indices: Uint8Array, minCodeSize: number): Uint8Array {
  const clear = 1 << minCodeSize;
  const eoi = clear + 1;
  let codeSize = minCodeSize + 1;
  let nextCode = eoi + 1;
  const maxCode = 4095;

  type Dict = Map<string, number>;
  let dict: Dict = new Map();
  const resetDict = (): void => {
    dict = new Map();
    for (let i = 0; i < clear; i++) dict.set(String(i), i);
    nextCode = eoi + 1;
    codeSize = minCodeSize + 1;
  };
  resetDict();

  const outBits: number[] = [];
  let bitBuf = 0;
  let bitN = 0;
  const writeCode = (code: number): void => {
    bitBuf |= code << bitN;
    bitN += codeSize;
    while (bitN >= 8) {
      outBits.push(bitBuf & 0xff);
      bitBuf >>= 8;
      bitN -= 8;
    }
  };

  writeCode(clear);
  if (indices.length === 0) {
    writeCode(eoi);
    if (bitN > 0) outBits.push(bitBuf & 0xff);
    return new Uint8Array(outBits);
  }

  let w = String(indices[0]!);
  for (let i = 1; i < indices.length; i++) {
    const k = String(indices[i]!);
    const wk = `${w},${k}`;
    if (dict.has(wk)) {
      w = wk;
    } else {
      writeCode(dict.get(w)!);
      if (nextCode <= maxCode) {
        dict.set(wk, nextCode);
        if (nextCode === 1 << codeSize && codeSize < 12) {
          codeSize += 1;
        }
        nextCode += 1;
      } else {
        writeCode(clear);
        resetDict();
      }
      w = k;
    }
  }
  writeCode(dict.get(w)!);
  writeCode(eoi);
  if (bitN > 0) outBits.push(bitBuf & 0xff);
  return new Uint8Array(outBits);
}

/** Pack LZW bytes into GIF sub-blocks (max 255). */
export function gifSubBlocks(data: Uint8Array): Uint8Array {
  const chunks: number[] = [];
  let i = 0;
  while (i < data.length) {
    const n = Math.min(255, data.length - i);
    chunks.push(n);
    for (let j = 0; j < n; j++) chunks.push(data[i + j]!);
    i += n;
  }
  chunks.push(0);
  return new Uint8Array(chunks);
}

/**
 * Encode straight RGBA8 → GIF89a single frame with transparency.
 */
export function encodeGifRgba8(
  width: number,
  height: number,
  rgba: Uint8Array,
): Uint8Array {
  if (width < 1 || height < 1) return new Uint8Array(0);
  const { indices, palette, transparentIndex } = quantizeRgbaToGifPalette(
    width,
    height,
    rgba,
  );
  if (indices.length === 0) return new Uint8Array(0);

  const palColors = palette.length / 3;
  let gctSize = 0;
  let sizeFlag = 0;
  // sizeFlag = log2(palColors)-1
  let s = palColors;
  while (s > 2) {
    s >>= 1;
    gctSize += 1;
  }
  sizeFlag = gctSize;
  const gctCount = 2 << sizeFlag;

  // Ensure palette padded to gctCount
  const gct = new Uint8Array(gctCount * 3);
  gct.set(palette.subarray(0, Math.min(palette.length, gct.length)));

  const minCodeSize = Math.max(2, sizeFlag + 1);
  const lzw = lzwEncodeGif(indices, minCodeSize);
  const imageData = gifSubBlocks(lzw);

  // Header + LSD + GCT + GCE + Image Descriptor + minCodeSize + blocks + trailer
  const header = 6 + 7 + gct.length + 8 + 10 + 1 + imageData.length + 1;
  const out = new Uint8Array(header);
  let o = 0;
  // GIF89a
  out[o++] = 0x47;
  out[o++] = 0x49;
  out[o++] = 0x46;
  out[o++] = 0x38;
  out[o++] = 0x39;
  out[o++] = 0x61;
  // Logical Screen Descriptor
  out[o++] = width & 0xff;
  out[o++] = (width >> 8) & 0xff;
  out[o++] = height & 0xff;
  out[o++] = (height >> 8) & 0xff;
  out[o++] = 0x80 | 0x70 | sizeFlag; // GCT, 8-bit, size
  out[o++] = 0; // bg
  out[o++] = 0; // aspect
  out.set(gct, o);
  o += gct.length;
  // Graphic Control Extension (transparency)
  out[o++] = 0x21;
  out[o++] = 0xf9;
  out[o++] = 0x04;
  out[o++] = 0x01; // transparent colour flag
  out[o++] = 0;
  out[o++] = 0; // delay
  out[o++] = transparentIndex & 0xff;
  out[o++] = 0;
  // Image Descriptor
  out[o++] = 0x2c;
  out[o++] = 0;
  out[o++] = 0;
  out[o++] = 0;
  out[o++] = 0; // left/top
  out[o++] = width & 0xff;
  out[o++] = (width >> 8) & 0xff;
  out[o++] = height & 0xff;
  out[o++] = (height >> 8) & 0xff;
  out[o++] = 0; // no local table
  out[o++] = minCodeSize;
  out.set(imageData, o);
  o += imageData.length;
  out[o++] = 0x3b; // trailer
  return out.subarray(0, o);
}
