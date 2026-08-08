/**
 * Image resource block reader — **P4-02**.
 * Unknown resource IDs are a normal outcome → OpaqueResource.
 */

import { readU16, readU32, toU8 } from './binary.js';
import { PsdReadError } from './errors.js';

export interface ImageResource {
  readonly id: number;
  readonly name: string;
  readonly data: Uint8Array;
  /** True when this id is not on the modelled table. */
  readonly unknown: boolean;
}

/** Resource IDs we model (not exhaustive — everything else is unknown/normal). */
export const MODELLED_RESOURCE_IDS = new Set<number>([
  1005, // resolution
  1006, // alpha names
  1024, // caption
  1026, // page setup
  1028, // IPTC
  1032, // grid and guides
  1033, // thumbnail
  1036, // thumbnail (new)
  1037, // global angle
  1039, // ICC
  1041, // untagged
  1044, // document id
  1045, // unicode alpha names
  1050, // slices
  1057, // has real merged data
  1058, // XMP
  1060, // caption digest
  1061, // print scale
  1064, // pixel aspect
  1065, // layer comps (must pair with per-layer cmls)
  // Note: artboard data is primarily per-layer `artb` + doc `artd` tagged blocks
  // (R2 Tier B preserve), not a dedicated IR id — host artboards are P6-15 session.
  1069, // layer selection ids
  1072, // layer groups enabled
  1073, // color samplers
  1077, // measurement scale
  1082, // print info
  1083, // print style
]);

/**
 * Parse image resources section. Never throws on unknown IDs.
 * Truncation → PsdReadError.
 */
export function readImageResources(
  buf: ArrayBufferView | ArrayBuffer,
  start: number,
  length: number,
): ImageResource[] {
  const u8 = toU8(buf);
  const view = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const end = start + length;
  if (end > u8.length) throw new PsdReadError('truncated', 'image resources overrun');
  const out: ImageResource[] = [];
  let off = start;
  while (off + 12 <= end) {
    const sig =
      String.fromCharCode(u8[off]!, u8[off + 1]!, u8[off + 2]!, u8[off + 3]!);
    if (sig !== '8BIM' && sig !== 'MeSa') break;
    off += 4;
    const id = readU16(view, off);
    off += 2;
    // Pascal name padded to even
    const nameLen = u8[off] ?? 0;
    off += 1;
    let name = '';
    for (let i = 0; i < nameLen && off + i < end; i++) {
      name += String.fromCharCode(u8[off + i]!);
    }
    off += nameLen;
    if ((nameLen + 1) % 2 === 1) off += 1; // pad
    if (off + 4 > end) break;
    const dataLen = readU32(view, off);
    off += 4;
    if (off + dataLen > end) {
      // Adversarial: truncated resource — keep partial as unknown
      const data = u8.subarray(off, end);
      out.push({
        id,
        name,
        data,
        unknown: !MODELLED_RESOURCE_IDS.has(id),
      });
      break;
    }
    const data = u8.subarray(off, off + dataLen);
    out.push({
      id,
      name,
      data,
      unknown: !MODELLED_RESOURCE_IDS.has(id),
    });
    off += dataLen;
    if (dataLen % 2 === 1) off += 1;
  }
  return out;
}

export function resourcesToOpaque(
  resources: readonly ImageResource[],
): Array<{ id: number; key: string; data: Uint8Array; ordinal: number }> {
  return resources
    .filter((r) => r.unknown)
    .map((r, ordinal) => ({
      id: r.id,
      key: `IR${r.id}`,
      data: r.data,
      ordinal,
    }));
}