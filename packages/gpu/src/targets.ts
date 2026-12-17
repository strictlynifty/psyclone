/**
 * Depth-dependent render targets — **P1-19**, Spine **A6**, ADR-026, `05` §13.3.
 *
 * | Document depth | Composite RT |
 * |---|---|
 * | 8-bit  | rgba16float / RGBA16F |
 * | 16-bit | rgba32float / RGBA32F |
 * | 32-bit | rgba32float / RGBA32F |
 *
 * Never `*-srgb` for document pixels.
 */

export type DocBitDepth = 8 | 16 | 32;

export interface TargetFormats {
  readonly storage: string;
  readonly composite: string;
  readonly mask: string;
}

/** WebGPU format names for a document bit depth. */
export function webgpuFormats(depth: DocBitDepth): TargetFormats {
  switch (depth) {
    case 8:
      return { storage: 'rgba8unorm', composite: 'rgba16float', mask: 'r8unorm' };
    case 16:
      return { storage: 'rgba16float', composite: 'rgba32float', mask: 'r16float' };
    case 32:
      return { storage: 'rgba32float', composite: 'rgba32float', mask: 'r32float' };
  }
}

/** WebGL2 internal format labels (logical). */
export function webgl2Formats(depth: DocBitDepth): TargetFormats {
  switch (depth) {
    case 8:
      return { storage: 'RGBA8', composite: 'RGBA16F', mask: 'R8' };
    case 16:
      return { storage: 'RGBA16F', composite: 'RGBA32F', mask: 'R16F' };
    case 32:
      return { storage: 'RGBA32F', composite: 'RGBA32F', mask: 'R32F' };
  }
}
