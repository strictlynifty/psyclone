/**
 * PSD descriptor reader — **P2-31**, `07` §4.
 *
 * Reads OSType-tagged descriptor streams into a JSON-like tree.
 * Tolerates PS 2026 long-form enums (`07` §2.5.2).
 */

import { PsdReadError } from '../read/errors.js';
import { rawDesc, skipUnknownOsType } from './unknown.js';

export type DescValue =
  | { readonly t: 'str'; readonly v: string }
  | { readonly t: 'enum'; readonly type: string; readonly value: string }
  | { readonly t: 'long'; readonly v: number }
  | { readonly t: 'doub'; readonly v: number }
  | { readonly t: 'bool'; readonly v: boolean }
  | { readonly t: 'Objc'; readonly classId: string; readonly items: readonly DescItem[] }
  | { readonly t: 'VlLs'; readonly items: readonly DescValue[] }
  | { readonly t: 'UntF'; readonly unit: string; readonly v: number }
  | { readonly t: 'raw'; readonly key: string; readonly bytes: Uint8Array };

export interface DescItem {
  readonly key: string;
  readonly value: DescValue;
}

function toU8(buf: ArrayBufferView | ArrayBuffer): Uint8Array {
  if (buf instanceof ArrayBuffer) return new Uint8Array(buf);
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
}

function readU32(view: DataView, off: number): number {
  return view.getUint32(off);
}

function readUnicode(view: DataView, off: number): { s: string; next: number } {
  const n = readU32(view, off);
  let s = '';
  for (let i = 0; i < n; i++) {
    const c = view.getUint16(off + 4 + i * 2);
    if (c !== 0) s += String.fromCharCode(c);
  }
  const bytes = 4 + n * 2;
  const pad = bytes % 4 === 0 ? 0 : 4 - (bytes % 4);
  return { s, next: off + bytes + pad };
}

function readId(view: DataView, u8: Uint8Array, off: number): { id: string; next: number } {
  const len = readU32(view, off);
  if (len === 0) {
    // 4-char key
    const id = String.fromCharCode(u8[off + 4]!, u8[off + 5]!, u8[off + 6]!, u8[off + 7]!);
    return { id, next: off + 8 };
  }
  let id = '';
  for (let i = 0; i < len; i++) id += String.fromCharCode(u8[off + 4 + i]!);
  const pad = (4 - (len % 4)) % 4;
  return { id, next: off + 4 + len + pad };
}

/**
 * Parse a descriptor starting at `off`. Returns value + next offset.
 * Minimal OSType set for Phase 2 adjustment params.
 */
export function readDescriptor(
  buf: ArrayBufferView | ArrayBuffer,
  off = 0,
): { value: DescValue; next: number } {
  const u8 = toU8(buf);
  const view = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (off + 4 > u8.length) throw new PsdReadError('truncated', 'descriptor truncated');

  // name (unicode) + classId + item count
  const name = readUnicode(view, off);
  off = name.next;
  const classId = readId(view, u8, off);
  off = classId.next;
  const count = readU32(view, off);
  off += 4;
  const items: DescItem[] = [];
  for (let i = 0; i < count; i++) {
    const key = readId(view, u8, off);
    off = key.next;
    const osType = String.fromCharCode(u8[off]!, u8[off + 1]!, u8[off + 2]!, u8[off + 3]!);
    off += 4;
    const { value, next } = readValue(view, u8, off, osType);
    off = next;
    items.push({ key: key.id, value });
  }
  return {
    value: { t: 'Objc', classId: classId.id, items },
    next: off,
  };
}

function readValue(
  view: DataView,
  u8: Uint8Array,
  off: number,
  osType: string,
): { value: DescValue; next: number } {
  switch (osType) {
    case 'TEXT': {
      const u = readUnicode(view, off);
      return { value: { t: 'str', v: u.s }, next: u.next };
    }
    case 'enum': {
      const type = readId(view, u8, off);
      const val = readId(view, u8, type.next);
      // Normalize long-form enums (PS 2026): "BlnM.colorBurn" → keep as-is
      return {
        value: { t: 'enum', type: type.id, value: val.id },
        next: val.next,
      };
    }
    case 'long':
      return { value: { t: 'long', v: view.getInt32(off) }, next: off + 4 };
    case 'doub':
      return { value: { t: 'doub', v: view.getFloat64(off) }, next: off + 8 };
    case 'bool':
      return { value: { t: 'bool', v: u8[off] !== 0 }, next: off + 1 };
    case 'Objc':
    case 'GlbO':
      return readDescriptor(u8, off);
    case 'VlLs': {
      const n = readU32(view, off);
      off += 4;
      const items: DescValue[] = [];
      for (let i = 0; i < n; i++) {
        const os = String.fromCharCode(u8[off]!, u8[off + 1]!, u8[off + 2]!, u8[off + 3]!);
        off += 4;
        const r = readValue(view, u8, off, os);
        items.push(r.value);
        off = r.next;
      }
      return { value: { t: 'VlLs', items }, next: off };
    }
    case 'UntF': {
      const unit = String.fromCharCode(u8[off]!, u8[off + 1]!, u8[off + 2]!, u8[off + 3]!);
      const v = view.getFloat64(off + 4);
      return { value: { t: 'UntF', unit, v }, next: off + 12 };
    }
    default: {
      // P4-02: unknown OSType is normal. Try safe skip; else empty raw (do not throw).
      const skipped = skipUnknownOsType(u8, off, osType, u8.length);
      if (skipped) {
        return { value: rawDesc(osType, skipped.bytes), next: skipped.next };
      }
      return {
        value: rawDesc(osType, u8.subarray(off, off)),
        next: off,
      };
    }
  }
}

/** Normalize enum value for blend mode maps. */
export function normalizeEnumValue(v: string): string {
  // "BlnM.colorBurn" / "BlnM.ColorBurn" / "ClrB"
  if (v.includes('.')) {
    const part = v.split('.').pop() ?? v;
    return part.charAt(0).toLowerCase() + part.slice(1);
  }
  return v;
}