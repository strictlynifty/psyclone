/**
 * Unknown OSType handling — **P4-02** rule P1.b.
 * An unknown key/OSType is a **normal outcome**, never a hard failure.
 */

import type { DescValue } from './types.js';

/**
 * Fixed-size OSTypes (bytes of payload after the 4-char type tag).
 * Used when the type is unknown to our reader but length is known historically.
 */
export const FIXED_OSTYPE_SIZES: Readonly<Record<string, number>> = {
  long: 4,
  comp: 8,
  doub: 8,
  bool: 1,
  type: 4, // class id often follows differently — conservative
  GlbC: 0,
};

/**
 * Attempt to skip an unknown OSType value starting at `off` (after OSType tag).
 * Returns next offset + raw bytes consumed, or null if cannot skip safely.
 *
 * Adversarial: never overruns `end`; empty skip is allowed for zero-size types.
 */
export function skipUnknownOsType(
  u8: Uint8Array,
  off: number,
  osType: string,
  end: number,
): { next: number; bytes: Uint8Array } | null {
  if (off > end) return null;
  const fixed = FIXED_OSTYPE_SIZES[osType];
  if (fixed !== undefined) {
    const next = off + fixed;
    if (next > end) return null;
    return { next, bytes: u8.subarray(off, next) };
  }
  // tdta / TEXT-like: often u32 length then data
  if (osType === 'tdta' || osType === 'TEXT' || osType === 'alis' || osType === 'Pth ') {
    if (off + 4 > end) return null;
    const view = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    const len = view.getUint32(off);
    const next = off + 4 + len;
    if (next > end || len > end - off) return null;
    return { next, bytes: u8.subarray(off, next) };
  }
  // Cannot safely skip — leave position (caller may abort item)
  return null;
}

export function rawDesc(osType: string, bytes: Uint8Array): DescValue {
  return { t: 'raw', key: osType, bytes };
}
