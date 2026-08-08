/**
 * Bit-depth product helpers — **P5-09**, ADR-026 / Spine A6.
 * Mirrors `tiles/depth.rs` render-target selection (no pixels).
 */

export type HostBitDepth = 8 | 16 | 32;

/** ADR-026 / A6 render-target format name for GPU. */
export function renderTargetFormatForDepth(depth: HostBitDepth): string {
  switch (depth) {
    case 8:
      return 'rgba16float';
    case 16:
    case 32:
      return 'rgba32float';
    default: {
      const _e: never = depth;
      return _e;
    }
  }
}

/** Spine A2: only 32-bit float documents blend linearly. */
export function blendsLinear(depth: HostBitDepth): boolean {
  return depth === 32;
}

export function bytesPerPixelRgba(depth: HostBitDepth): number {
  switch (depth) {
    case 8:
      return 4;
    case 16:
      return 8;
    case 32:
      return 16;
    default: {
      const _e: never = depth;
      return _e;
    }
  }
}

/** Expand u8 → u16 (*257). */
export function expandU8Channel(v: number): number {
  return Math.min(65535, Math.max(0, Math.round(v)) * 257);
}

/** Quantize u16 → u8 with rounding. */
export function quantizeU16Channel(v: number): number {
  return Math.min(255, Math.floor((Math.max(0, v) + 128) / 257));
}

/** Convert straight RGBA8 buffer → RGBA16 (native u16 values as number[] for tests). */
export function rgba8ToRgba16(src: Uint8Array | Uint8ClampedArray): Uint16Array {
  const n = Math.floor(src.length / 4);
  const dst = new Uint16Array(n * 4);
  for (let i = 0; i < n; i++) {
    const si = i * 4;
    const di = i * 4;
    for (let c = 0; c < 4; c++) {
      dst[di + c] = expandU8Channel(src[si + c]!);
    }
  }
  return dst;
}

export function rgba16ToRgba8(src: Uint16Array): Uint8Array {
  const n = Math.floor(src.length / 4);
  const dst = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const si = i * 4;
    const di = i * 4;
    for (let c = 0; c < 4; c++) {
      dst[di + c] = quantizeU16Channel(src[si + c]!);
    }
  }
  return dst;
}
