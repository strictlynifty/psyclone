/**
 * Radiance HDR host decode — **P6-11**. Mirrors `psy/codec/extra.rs` decode_hdr_rgba8.
 * Numbers only until loaded into core tiles (Rule 2: not React state).
 */

export interface HdrDecoded {
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8Array;
}

function srgbToLinear(u: number): number {
  return u <= 0.04045 ? u / 12.92 : Math.pow((u + 0.055) / 1.055, 2.4);
}

function linearToSrgb(u: number): number {
  const x = Math.min(1, Math.max(0, u));
  return x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055;
}

function rgbeToLinear(r: number, g: number, b: number, e: number): [number, number, number] {
  if (e === 0) return [0, 0, 0];
  const f = Math.pow(2, e - 136);
  return [(r + 0.5) * f, (g + 0.5) * f, (b + 0.5) * f];
}

function tone(x: number): number {
  const t = Math.max(0, x) / (1 + Math.max(0, x));
  return linearToSrgb(t);
}

/**
 * Decode Radiance RGBE bytes → display RGBA8 (Reinhard present path).
 */
export function decodeHdrRgba8(bytes: Uint8Array): HdrDecoded {
  const text = new TextDecoder('latin1').decode(bytes.subarray(0, Math.min(bytes.length, 4096)));
  if (!text.startsWith('#?RADIANCE') && !text.startsWith('#?RGBE')) {
    throw new Error('not radiance hdr');
  }
  let width = 0;
  let height = 0;
  let pixelOff = 0;
  let i = 0;
  while (i < bytes.length) {
    const start = i;
    while (i < bytes.length && bytes[i] !== 0x0a) i += 1;
    const line = new TextDecoder('latin1').decode(bytes.subarray(start, i));
    if (i < bytes.length) i += 1;
    const s = line.trim().replace(/\r$/, '');
    if (s.includes('X') && s.includes('Y')) {
      const parts = s.split(/\s+/);
      for (let p = 0; p + 1 < parts.length; p += 2) {
        const axis = parts[p]!;
        const val = Number.parseInt(parts[p + 1]!, 10);
        if (!Number.isFinite(val)) continue;
        if (axis.endsWith('Y')) height = val;
        if (axis.endsWith('X')) width = val;
      }
      if (width > 0 && height > 0) {
        pixelOff = i;
        break;
      }
    }
  }
  if (width < 1 || height < 1 || width > 16384 || height > 16384) {
    throw new Error('hdr: bad dimensions');
  }
  const rgbe = decodePixels(bytes.subarray(pixelOff), width, height);
  const rgba = new Uint8Array(width * height * 4);
  for (let px = 0; px < width * height; px++) {
    const o = px * 4;
    const [lr, lg, lb] = rgbeToLinear(rgbe[o]!, rgbe[o + 1]!, rgbe[o + 2]!, rgbe[o + 3]!);
    rgba[o] = Math.round(Math.min(255, Math.max(0, tone(lr) * 255)));
    rgba[o + 1] = Math.round(Math.min(255, Math.max(0, tone(lg) * 255)));
    rgba[o + 2] = Math.round(Math.min(255, Math.max(0, tone(lb) * 255)));
    rgba[o + 3] = 255;
  }
  void srgbToLinear;
  return { width, height, rgba };
}

function decodePixels(data: Uint8Array, width: number, height: number): Uint8Array {
  const out = new Uint8Array(width * height * 4);
  let p = 0;
  for (let y = 0; y < height; y++) {
    const rowOff = y * width * 4;
    if (
      p + 4 <= data.length &&
      data[p] === 2 &&
      data[p + 1] === 2 &&
      ((data[p + 2]! << 8) | data[p + 3]!) === width
    ) {
      p += 4;
      p = decodeRleScanline(data, p, width, out, rowOff);
    } else {
      for (let x = 0; x < width; x++) {
        if (p + 4 > data.length) throw new Error('hdr: truncated');
        const o = rowOff + x * 4;
        out[o] = data[p]!;
        out[o + 1] = data[p + 1]!;
        out[o + 2] = data[p + 2]!;
        out[o + 3] = data[p + 3]!;
        p += 4;
      }
    }
  }
  return out;
}

function decodeRleScanline(
  data: Uint8Array,
  p0: number,
  width: number,
  out: Uint8Array,
  rowOff: number,
): number {
  let p = p0;
  const comps: number[][] = [[], [], [], []];
  for (let c = 0; c < 4; c++) {
    let x = 0;
    const col: number[] = [];
    while (x < width) {
      if (p >= data.length) throw new Error('hdr: rle truncated');
      const code = data[p++]!;
      if (code > 128) {
        const run = code - 128;
        if (p >= data.length || x + run > width) throw new Error('hdr: bad rle run');
        const v = data[p++]!;
        for (let k = 0; k < run; k++) col.push(v);
        x += run;
      } else {
        const n = code;
        if (p + n > data.length || x + n > width) throw new Error('hdr: bad rle dump');
        for (let k = 0; k < n; k++) col.push(data[p++]!);
        x += n;
      }
    }
    comps[c] = col;
  }
  for (let x = 0; x < width; x++) {
    const o = rowOff + x * 4;
    out[o] = comps[0]![x]!;
    out[o + 1] = comps[1]![x]!;
    out[o + 2] = comps[2]![x]!;
    out[o + 3] = comps[3]![x]!;
  }
  return p;
}
