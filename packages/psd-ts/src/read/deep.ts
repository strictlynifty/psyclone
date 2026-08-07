/**
 * PSD deep bit-depth read helpers — **P5-10**, `07` §2.5.5.
 * Lr16 / Lr32 tagged sections + ZIP-with-prediction decode (prediction only; zlib via host).
 */

/** Tagged keys that force large-length / deep layer data. */
export const DEEP_LAYER_KEYS = new Set(['Lr16', 'Lr32', 'Mt16', 'Mt32', 'Layr']);

export type DeepDepth = 8 | 16 | 32;

/** Sniff whether a PSD header claims 16 or 32-bit depth. */
export function depthFromHeaderBits(bitsPerChannel: number): DeepDepth {
  if (bitsPerChannel === 32) return 32;
  if (bitsPerChannel === 16) return 16;
  return 8;
}

/**
 * ZIP-with-prediction reverse for 16-bit samples (Photoshop delta encoding).
 * `plane` is raw decompressed bytes, big-endian u16 samples, row-major.
 * Prediction: each sample is previous + delta (within row).
 */
export function unpredictZip16(plane: Uint8Array, width: number, height: number): Uint16Array {
  const n = width * height;
  const out = new Uint16Array(n);
  if (width <= 0 || height <= 0 || plane.length < n * 2) return out;
  const view = new DataView(plane.buffer, plane.byteOffset, plane.byteLength);
  for (let y = 0; y < height; y++) {
    let prev = 0;
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const delta = view.getUint16(i * 2, false); // BE
      const sample = (prev + delta) & 0xffff;
      out[i] = sample;
      prev = sample;
    }
  }
  return out;
}

/**
 * 32-bit byte-shuffle by significance (Photoshop Lr32).
 * Input: four planes of significance-interleaved bytes for one channel float plane.
 * This reverses the common PS "byte shuffle" packing into f32 LE values.
 *
 * Adversarial: short buffers return zeros; never throws.
 */
export function unshuffleF32Planes(
  b0: Uint8Array,
  b1: Uint8Array,
  b2: Uint8Array,
  b3: Uint8Array,
  count: number,
): Float32Array {
  const out = new Float32Array(count);
  const tmp = new Uint8Array(4);
  const dv = new DataView(tmp.buffer);
  for (let i = 0; i < count; i++) {
    tmp[0] = b0[i] ?? 0;
    tmp[1] = b1[i] ?? 0;
    tmp[2] = b2[i] ?? 0;
    tmp[3] = b3[i] ?? 0;
    // Photoshop often stores big-endian floats after unshuffle
    out[i] = dv.getFloat32(0, false);
  }
  return out;
}

/** Expand 16-bit plane + alpha to straight RGBA16 interleaved. */
export function planes16ToRgba16(
  r: Uint16Array,
  g: Uint16Array,
  b: Uint16Array,
  a: Uint16Array | null,
  n: number,
): Uint16Array {
  const out = new Uint16Array(n * 4);
  for (let i = 0; i < n; i++) {
    out[i * 4] = r[i] ?? 0;
    out[i * 4 + 1] = g[i] ?? 0;
    out[i * 4 + 2] = b[i] ?? 0;
    out[i * 4 + 3] = a?.[i] ?? 0xffff;
  }
  return out;
}

/** Quantise RGBA16 → RGBA8 for preview (not fidelity path). */
export function rgba16ToRgba8Preview(src: Uint16Array): Uint8Array {
  const n = Math.floor(src.length / 4);
  const out = new Uint8Array(n * 4);
  for (let i = 0; i < n * 4; i++) {
    out[i] = Math.min(255, Math.floor(((src[i] ?? 0) + 128) / 257));
  }
  return out;
}

export function isDeepLayerKey(key: string): boolean {
  return DEEP_LAYER_KEYS.has(key);
}
