/**
 * PSD descriptor writer — **P3-27**, `07` section 4.5–4.6.
 *
 * Serializes the DescValue tree from read.ts back to OSType-tagged bytes.
 * Key→OSType table is explicit; uncovered keys fail closed in harvest mode.
 */

import type { DescItem, DescValue } from './read.js';

/** Known key → preferred OSType for harvest validation. */
export const KEY_OSTYPE_TABLE: Readonly<Record<string, string>> = {
  // Common adjustment / style keys (subset; harvest grows this).
  Rd  : 'doub',
  Grn : 'doub',
  Bl  : 'doub',
  Brgh: 'long',
  Cntr: 'long',
  Dmst: 'enum',
  enab: 'bool',
  Md  : 'enum',
  Opct: 'UntF',
  uglg: 'bool',
  lagl: 'UntF',
  Dstn: 'UntF',
  blur: 'UntF',
  Ckmt: 'UntF',
  Nose: 'UntF',
  AntA: 'bool',
  TrnS: 'Objc',
  layerKnocksOut: 'bool',
  // Hue/Sat, Levels, Curves, Photo Filter, Vibrance (P3-27 growth)
  H   : 'long',
  Strt: 'long',
  Lght: 'long',
  ClrZ: 'enum',
  Adjs: 'VlLs',
  Inpt: 'VlLs',
  Otpt: 'VlLs',
  Crv : 'Objc',
  chnl: 'enum',
  AutM: 'bool',
  Clr : 'Objc',
  Dnst: 'UntF',
  PrsL: 'bool',
  Vbrc: 'long',
  StrV: 'long',
  Gm  : 'doub',
  Bk  : 'Objc',
  Wh  : 'Objc',
  Gy  : 'Objc',
  useLegacy: 'bool',
  // Stroke / fill
  Styl: 'enum',
  PntT: 'enum',
  Sz  : 'UntF',
  ClrS: 'enum',
  Grad: 'Objc',
  Type: 'enum',
  Rvrs: 'bool',
  Algn: 'bool',
  Scl : 'UntF',
  Ofst: 'Objc',
  // P3-29 adjustment growth (channel mixer / selective / posterize / threshold / photo)
  Mnch: 'bool',
  Cnst: 'long',
  Lvls: 'long',
  'Lvl ': 'long',
  Mthd: 'enum',
  'Cyn ': 'long',
  Mgnt: 'long',
  'Ylw ': 'long',
  Blck: 'long',
  Angl: 'UntF',
  Dthr: 'bool',
  Wdth: 'UntF',
  'Nm  ': 'str',
  Inpr: 'UntF',
  ShdN: 'UntF',
  // Global light / bevel
  Lald: 'UntF',
  bvlS: 'enum',
  srgR: 'UntF',
  Sftn: 'UntF',
  hglC: 'Objc',
  hglO: 'UntF',
  sdwC: 'Objc',
  sdwO: 'UntF',
};

export interface WriteOptions {
  /** When true, unknown keys throw (CI harvest mode). */
  strictKeys?: boolean;
}

function writeU32(out: number[], v: number): void {
  out.push((v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff);
}

function writeU16(out: number[], v: number): void {
  out.push((v >>> 8) & 0xff, v & 0xff);
}

function writeF64(out: number[], v: number): void {
  const buf = new ArrayBuffer(8);
  new DataView(buf).setFloat64(0, v, false);
  out.push(...new Uint8Array(buf));
}

function writeId(out: number[], id: string): void {
  if (id.length === 4) {
    writeU32(out, 0);
    for (let i = 0; i < 4; i++) out.push(id.charCodeAt(i) & 0xff);
    return;
  }
  writeU32(out, id.length);
  for (let i = 0; i < id.length; i++) out.push(id.charCodeAt(i) & 0xff);
  const pad = (4 - (id.length % 4)) % 4;
  for (let i = 0; i < pad; i++) out.push(0);
}

function writeUnicode(out: number[], s: string): void {
  writeU32(out, s.length + 1); // includes null
  for (let i = 0; i < s.length; i++) writeU16(out, s.charCodeAt(i));
  writeU16(out, 0);
  // pad to 4
  const bytes = 4 + (s.length + 1) * 2;
  const pad = (4 - (bytes % 4)) % 4;
  for (let i = 0; i < pad; i++) out.push(0);
}

function writeOsType(out: number[], t: string): void {
  const key = (t + '    ').slice(0, 4);
  for (let i = 0; i < 4; i++) out.push(key.charCodeAt(i) & 0xff);
}

function writeValue(out: number[], value: DescValue, opts: WriteOptions): void {
  switch (value.t) {
    case 'str':
      writeOsType(out, 'TEXT');
      writeUnicode(out, value.v);
      break;
    case 'enum':
      writeOsType(out, 'enum');
      writeId(out, value.type);
      writeId(out, value.value);
      break;
    case 'long':
      writeOsType(out, 'long');
      writeU32(out, value.v | 0);
      break;
    case 'doub':
      writeOsType(out, 'doub');
      writeF64(out, value.v);
      break;
    case 'bool':
      writeOsType(out, 'bool');
      out.push(value.v ? 1 : 0);
      break;
    case 'UntF':
      writeOsType(out, 'UntF');
      writeId(out, value.unit.length === 4 ? value.unit : '#Pxl');
      writeF64(out, value.v);
      break;
    case 'VlLs':
      writeOsType(out, 'VlLs');
      writeU32(out, value.items.length);
      for (const it of value.items) writeValue(out, it, opts);
      break;
    case 'Objc':
      writeOsType(out, 'Objc');
      writeDescriptorBody(out, value.classId, value.items, opts);
      break;
    case 'raw':
      writeOsType(out, value.key.slice(0, 4).padEnd(4, ' '));
      writeU32(out, value.bytes.byteLength);
      out.push(...value.bytes);
      break;
    default:
      throw new Error(`unsupported DescValue`);
  }
}

function writeDescriptorBody(
  out: number[],
  classId: string,
  items: readonly DescItem[],
  opts: WriteOptions,
): void {
  writeUnicode(out, ''); // name
  writeId(out, classId);
  writeU32(out, items.length);
  for (const item of items) {
    if (opts.strictKeys && !(item.key in KEY_OSTYPE_TABLE) && item.key.length !== 4) {
      throw new Error(`uncovered descriptor key: ${item.key}`);
    }
    writeId(out, item.key);
    writeValue(out, item.value, opts);
  }
}

/**
 * Write a top-level descriptor object to bytes.
 */
export function writeDescriptor(
  classId: string,
  items: readonly DescItem[],
  opts: WriteOptions = {},
): Uint8Array {
  const out: number[] = [];
  writeDescriptorBody(out, classId, items, opts);
  return new Uint8Array(out);
}

/**
 * Round-trip helper used by tests: write then length > 0.
 */
export function descriptorByteLength(classId: string, items: readonly DescItem[]): number {
  return writeDescriptor(classId, items).byteLength;
}

/**
 * Harvest helper: report keys in `items` missing from KEY_OSTYPE_TABLE.
 */
export function uncoveredKeys(items: readonly DescItem[]): string[] {
  const missing: string[] = [];
  const walk = (list: readonly DescItem[]) => {
    for (const it of list) {
      if (!(it.key in KEY_OSTYPE_TABLE) && it.key.length !== 4) {
        missing.push(it.key);
      }
      if (it.value.t === 'Objc') walk(it.value.items);
      if (it.value.t === 'VlLs') {
        for (const v of it.value.items) {
          if (v.t === 'Objc') walk(v.items);
        }
      }
    }
  };
  walk(items);
  return [...new Set(missing)];
}