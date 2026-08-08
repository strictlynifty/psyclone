/**
 * PSD Tier 2 — **P1-29**, `07` §2.5, ADR-008.
 *
 * Layer records, channel IDs −1/−2/−3, masks, `lsct`/`lsdk` group sentinels,
 * blend mode/opacity/clipping/visibility. Channel codecs: raw + PackBits (8-bit).
 * ZIP (2/3) deferred for high-bit-depth (P2).
 *
 * Must not run on the main thread for large files (`07` §7.6).
 */

import {
  ascii4,
  decodeChannel8,
  packbitsDecodeRow,
  readI16,
  readI32,
  readU16,
  readU32,
  readU64,
  scanHasRealMergedData,
  toU8,
} from './binary.js';
import { PsdReadError } from './errors.js';
import { readImageResources } from './resources.js';
import { type PsdHeader, planarToRgba8, readPsdHeader } from './tier1.js';
import {
  decodeAlphaChannelNames,
  decodeDisplayInfo,
  type DecodedDisplayInfo,
} from '../write/tier2.js';
import {
  decodeLayerCompsResource1065,
  type CompExport,
} from '../write/layerComps.js';

/** One channel slot on a layer record. */
export interface PsdChannelInfo {
  readonly id: number;
  readonly dataLength: number;
}

/** Layer mask record (user mask). */
export interface PsdLayerMask {
  readonly top: number;
  readonly left: number;
  readonly bottom: number;
  readonly right: number;
  readonly defaultColor: number;
  readonly disabled: boolean;
  readonly positionRelativeToLayer: boolean;
  readonly density: number | null;
  readonly feather: number | null;
}

/** One parsed layer (file order = bottom-to-top in Photoshop UI for positive counts). */
export interface PsdLayerRecord {
  readonly top: number;
  readonly left: number;
  readonly bottom: number;
  readonly right: number;
  readonly channels: readonly PsdChannelInfo[];
  /** PSD 4CC blend key, e.g. `mul `. */
  readonly blendMode: string;
  readonly opacity: number;
  readonly clipping: boolean;
  /** True when the layer is visible (flags bit 1 clear). */
  readonly visible: boolean;
  readonly name: string;
  readonly unicodeName: string | null;
  readonly mask: PsdLayerMask | null;
  /** `lsct`/`lsdk` type: 1 open, 2 closed, 3 divider, null = normal layer. */
  readonly sectionDivider: 1 | 2 | 3 | null;
  /** Channel planes after decode; keys are channel ids as strings. */
  readonly channelData: Readonly<Record<string, Uint8Array>>;
  /** Tagged-block keys preserved (key → raw bytes). */
  readonly taggedBlocks: Readonly<Record<string, Uint8Array>>;
}

/** Document-level alpha/spot plane from composite channels 3+ (**P3-24**). */
export interface PsdExtraChannel {
  readonly name: string;
  /** `"alpha"` unless name ends with `(spot)` or DisplayInfo kind=2. */
  readonly kind: 'alpha' | 'spot';
  readonly a8: Uint8Array;
  /** Spot solidity 0..=100 when DisplayInfo present. */
  readonly solidity?: number;
  /** Spot colour RGB 0..=255 when DisplayInfo present. */
  readonly colorRgb?: readonly [number, number, number];
}

export interface PsdTier2Result {
  readonly header: PsdHeader;
  readonly layers: readonly PsdLayerRecord[];
  /** Global alpha on composite when layer count was negative. */
  readonly globalAlpha: boolean;
  readonly hasRealMergedData: boolean | null;
  /** Section-5 composite when present and 8-bit RGB/Gray; may be null if skipped. */
  readonly compositeRgba: Uint8ClampedArray | null;
  /** Extra composite planes beyond RGB (document alpha/spot). */
  readonly extraChannels: readonly PsdExtraChannel[];
  /** Image resource 1065 layer comps when present (**P6-14**). */
  readonly layerComps: readonly CompExport[];
  readonly notes: readonly string[];
}

/**
 * Full Tier 2 read: structure + 8-bit layer channel data + optional composite.
 */
export function readPsdTier2(buf: ArrayBufferView | ArrayBuffer): PsdTier2Result {
  const u8 = toU8(buf);
  const header = readPsdHeader(u8);
  const notes: string[] = [];
  const view = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let off = 26;

  const cmLen = readU32(view, off);
  off += 4 + cmLen;

  if (off + 4 > u8.length) throw new PsdReadError('truncated', 'cut off before image resources');
  const resLen = readU32(view, off);
  off += 4;
  let alphaNames: string[] = [];
  let displayInfo: DecodedDisplayInfo[] = [];
  let layerComps: CompExport[] = [];
  if (resLen > 0 && off + resLen <= u8.length) {
    try {
      const resources = readImageResources(u8, off, resLen);
      for (const r of resources) {
        if (r.id === 1006) {
          alphaNames = decodeAlphaChannelNames(r.data);
        } else if (r.id === 1007) {
          displayInfo = decodeDisplayInfo(r.data);
        } else if (r.id === 1065) {
          layerComps = decodeLayerCompsResource1065(r.data);
          if (layerComps.length > 0) {
            notes.push(`layer comps: ${layerComps.length} (IR 1065)`);
          }
        }
      }
    } catch (e) {
      notes.push(
        `image resources: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }
  const resStart = off;
  const resEnd = off + resLen;
  let hasRealMergedData: boolean | null = null;
  if (resLen > 0 && resEnd <= u8.length) {
    hasRealMergedData = scanHasRealMergedData(u8, resStart, resEnd);
  }
  off = resEnd;

  // Layer and mask information section
  if (off + (header.isPsb ? 8 : 4) > u8.length) {
    throw new PsdReadError('truncated', 'cut off before layer section');
  }
  const layerSecLen = header.isPsb ? readU64(view, off) : readU32(view, off);
  off += header.isPsb ? 8 : 4;
  const layerSecEnd = off + layerSecLen;

  let layers: PsdLayerRecord[] = [];
  let globalAlpha = false;

  if (layerSecLen > 0) {
    const layerInfoLen = header.isPsb ? readU64(view, off) : readU32(view, off);
    off += header.isPsb ? 8 : 4;
    const layerInfoEnd = off + layerInfoLen;

    if (layerInfoLen >= 2) {
      const rawCount = readI16(view, off);
      off += 2;
      globalAlpha = rawCount < 0;
      const count = Math.abs(rawCount);

      const records: Array<{
        top: number;
        left: number;
        bottom: number;
        right: number;
        channels: PsdChannelInfo[];
        blendMode: string;
        opacity: number;
        clipping: boolean;
        visible: boolean;
        name: string;
        unicodeName: string | null;
        mask: PsdLayerMask | null;
        sectionDivider: 1 | 2 | 3 | null;
        taggedBlocks: Record<string, Uint8Array>;
      }> = [];

      for (let i = 0; i < count; i++) {
        const state = { off };
        const parsed = parseLayerRecord(u8, view, header, state);
        records.push(parsed.record);
        off = parsed.next;
      }

      // Channel image data, same order
      for (let i = 0; i < records.length; i++) {
        const rec = records[i]!;
        const channelData: Record<string, Uint8Array> = {};
        const w = Math.max(0, rec.right - rec.left);
        const h = Math.max(0, rec.bottom - rec.top);
        for (const ch of rec.channels) {
          if (off + 2 > u8.length) {
            throw new PsdReadError('truncated', 'channel compression missing');
          }
          const compression = readU16(view, off);
          off += 2;
          const dataLen = Math.max(0, ch.dataLength - 2);
          // Mask channels use mask bounds when present
          let cw = w;
          let chh = h;
          if (ch.id === -2 || ch.id === -3) {
            if (rec.mask) {
              cw = Math.max(0, rec.mask.right - rec.mask.left);
              chh = Math.max(0, rec.mask.bottom - rec.mask.top);
            }
          }
          try {
            const { plane, next } = decodeChannel8(
              u8,
              off,
              dataLen,
              cw,
              chh,
              header.isPsb,
              compression,
            );
            channelData[String(ch.id)] = plane;
            off = next;
          } catch (e) {
            notes.push(
              `layer ${i} channel ${ch.id}: ${e instanceof Error ? e.message : String(e)}`,
            );
            off += dataLen;
          }
        }
        layers.push({ ...rec, channelData });
      }

      // Skip any padding to layerInfoEnd
      if (off < layerInfoEnd) off = layerInfoEnd;
    } else {
      off = layerInfoEnd;
    }

    // Global layer mask + document tagged blocks — skip remainder of layer section
    if (off < layerSecEnd) off = layerSecEnd;
  }

  // Composite image data
  let compositeRgba: Uint8ClampedArray | null = null;
  const extraChannels: PsdExtraChannel[] = [];
  if (off + 2 <= u8.length && header.depth === 8) {
    try {
      const compression = readU16(view, off);
      off += 2;
      if (
        (header.colorMode === 'rgb' || header.colorMode === 'grayscale') &&
        (compression === 0 || compression === 1)
      ) {
        const ch = header.channels;
        const plane = header.width * header.height;
        let planes: Uint8Array[] = [];
        if (compression === 0) {
          for (let c = 0; c < ch; c++) {
            planes.push(u8.subarray(off + c * plane, off + (c + 1) * plane));
          }
        } else {
          planes = decodeCompositeRle(u8, off, header, view);
        }
        compositeRgba = planarToRgba8(planes, header.width, header.height, header.colorMode);
        // Document alpha/spot planes: channels after RGB (or after gray+alpha).
        const baseCh = header.colorMode === 'grayscale' ? 1 : 3;
        // When globalAlpha, plane[baseCh] is often merged transparency — still
        // expose remaining extras. Start after RGB; skip one if only global alpha.
        let start = baseCh;
        if (globalAlpha && ch === baseCh + 1 && alphaNames.length === 0) {
          // Sole extra is merged alpha — not a named document channel.
          start = ch;
        }
        for (let c = start; c < planes.length; c++) {
          const idx = c - start;
          const name =
            alphaNames[c - baseCh] ??
            alphaNames[idx] ??
            `Alpha ${c - baseCh + 1}`;
          const di = displayInfo[idx];
          const kind: 'alpha' | 'spot' =
            di?.kind === 'spot' || /\(spot\)\s*$/i.test(name)
              ? 'spot'
              : 'alpha';
          const src = planes[c]!;
          const a8 = new Uint8Array(plane);
          a8.set(src.subarray(0, Math.min(src.length, plane)));
          extraChannels.push({
            name: name.replace(/\s*\(spot\)\s*$/i, '').trim() || name,
            kind,
            a8,
            solidity: di?.solidity,
            colorRgb: di?.colorRgb,
          });
        }
        if (extraChannels.length > 0) {
          notes.push(`document channels: ${extraChannels.length}`);
        }
      }
    } catch (e) {
      notes.push(`composite: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  if (hasRealMergedData === null) {
    notes.push('resource 1057 absent');
  }

  return {
    header,
    layers,
    globalAlpha,
    hasRealMergedData,
    compositeRgba,
    extraChannels,
    layerComps,
    notes,
  };
}

function parseLayerRecord(
  u8: Uint8Array,
  view: DataView,
  header: PsdHeader,
  state: { off: number },
): {
  record: {
    top: number;
    left: number;
    bottom: number;
    right: number;
    channels: PsdChannelInfo[];
    blendMode: string;
    opacity: number;
    clipping: boolean;
    visible: boolean;
    name: string;
    unicodeName: string | null;
    mask: PsdLayerMask | null;
    sectionDivider: 1 | 2 | 3 | null;
    taggedBlocks: Record<string, Uint8Array>;
  };
  next: number;
} {
  let off = state.off;
  if (off + 16 + 2 > u8.length) throw new PsdReadError('truncated', 'layer record truncated');

  const top = readI32(view, off);
  const left = readI32(view, off + 4);
  const bottom = readI32(view, off + 8);
  const right = readI32(view, off + 12);
  off += 16;

  const channelCount = readU16(view, off);
  off += 2;
  const channels: PsdChannelInfo[] = [];
  const chEntry = header.isPsb ? 10 : 6;
  for (let c = 0; c < channelCount; c++) {
    if (off + chEntry > u8.length) throw new PsdReadError('truncated', 'channel info truncated');
    const id = readI16(view, off);
    const dataLength = header.isPsb ? readU64(view, off + 2) : readU32(view, off + 2);
    channels.push({ id, dataLength });
    off += chEntry;
  }

  if (ascii4(u8, off) !== '8BIM') {
    throw new PsdReadError('corrupt', `layer blend signature not 8BIM at ${off}`);
  }
  off += 4;
  const blendMode = ascii4(u8, off);
  off += 4;
  const opacity = u8[off] ?? 0;
  const clipping = (u8[off + 1] ?? 0) !== 0;
  const flags = u8[off + 2] ?? 0;
  // flags bit 1 set => hidden
  const visible = (flags & 0x02) === 0;
  off += 4; // opacity, clipping, flags, filler

  const extraLen = readU32(view, off);
  off += 4;
  const extraEnd = off + extraLen;

  // Layer mask
  let mask: PsdLayerMask | null = null;
  if (off + 4 <= extraEnd) {
    const maskSize = readU32(view, off);
    off += 4;
    if (maskSize > 0 && off + maskSize <= extraEnd) {
      mask = parseMask(view, off, maskSize);
      off += maskSize;
    }
  }

  // Blending ranges — skip
  if (off + 4 <= extraEnd) {
    const brLen = readU32(view, off);
    off += 4 + brLen;
  }

  // Pascal name padded to multiple of 4
  let name = '';
  if (off < extraEnd) {
    const nameLen = u8[off] ?? 0;
    off += 1;
    const chars: number[] = [];
    for (let i = 0; i < nameLen && off + i < extraEnd; i++) {
      chars.push(u8[off + i]!);
    }
    name = String.fromCharCode(...chars);
    off += nameLen;
    // total field is 1+nameLen padded to 4
    const pad = (4 - ((1 + nameLen) % 4)) % 4;
    off += pad;
  }

  // Tagged blocks fill remainder
  const taggedBlocks: Record<string, Uint8Array> = {};
  let unicodeName: string | null = null;
  let sectionDivider: 1 | 2 | 3 | null = null;

  while (off + 12 <= extraEnd) {
    const sig = ascii4(u8, off);
    if (sig !== '8BIM' && sig !== '8B64') break;
    off += 4;
    const key = ascii4(u8, off);
    off += 4;
    let len: number;
    if (sig === '8B64' || (header.isPsb && isLargeKey(key))) {
      len = readU64(view, off);
      off += 8;
    } else {
      len = readU32(view, off);
      off += 4;
    }
    if (off + len > extraEnd) break;
    const data = u8.subarray(off, off + len);
    taggedBlocks[key] = data;
    if (key === 'luni' && len >= 4) {
      unicodeName = readUnicode(view, off);
    }
    if ((key === 'lsct' || key === 'lsdk') && len >= 4) {
      const t = readU32(view, off);
      if (t === 1 || t === 2 || t === 3) sectionDivider = t;
    }
    off += len + (len % 2); // pad to even
  }

  off = extraEnd;
  state.off = off;

  return {
    record: {
      top,
      left,
      bottom,
      right,
      channels,
      blendMode,
      opacity,
      clipping,
      visible,
      name,
      unicodeName,
      mask,
      sectionDivider,
      taggedBlocks,
    },
    next: off,
  };
}

function parseMask(view: DataView, off: number, size: number): PsdLayerMask {
  const top = readI32(view, off);
  const left = readI32(view, off + 4);
  const bottom = readI32(view, off + 8);
  const right = readI32(view, off + 12);
  const defaultColor = view.getUint8(off + 16);
  const flags = view.getUint8(off + 17);
  let density: number | null = null;
  let feather: number | null = null;
  // parameters if flags bit 4
  if ((flags & 0x10) !== 0 && size > 20) {
    const pflags = view.getUint8(off + 18);
    let p = off + 19;
    if (pflags & 1) {
      density = view.getUint8(p);
      p += 1;
    }
    if (pflags & 2) {
      feather = view.getFloat64(p);
      p += 8;
    }
  }
  return {
    top,
    left,
    bottom,
    right,
    defaultColor,
    disabled: (flags & 2) !== 0,
    positionRelativeToLayer: (flags & 1) !== 0,
    density,
    feather,
  };
}

function readUnicode(view: DataView, off: number): string {
  const count = readU32(view, off);
  let s = '';
  for (let i = 0; i < count; i++) {
    const code = view.getUint16(off + 4 + i * 2);
    if (code === 0) break;
    s += String.fromCharCode(code);
  }
  return s;
}

/** Keys that always use 8-byte lengths in PSB (and some in PSD). Subset for P1. */
function isLargeKey(key: string): boolean {
  return (
    key === 'LMsk' ||
    key === 'Lr16' ||
    key === 'Lr32' ||
    key === 'Layr' ||
    key === 'Mt16' ||
    key === 'Mt32' ||
    key === 'Mtrn' ||
    key === 'Alph' ||
    key === 'FMsk' ||
    key === 'lnk2' ||
    key === 'FEid' ||
    key === 'FXid' ||
    key === 'PxSD'
  );
}

function decodeCompositeRle(
  u8: Uint8Array,
  off: number,
  header: PsdHeader,
  view: DataView,
): Uint8Array[] {
  const rowBytes = header.isPsb ? 4 : 2;
  const rows = header.height * header.channels;
  const lens: number[] = [];
  let p = off;
  for (let i = 0; i < rows; i++) {
    const n = rowBytes === 4 ? view.getUint32(p) : view.getUint16(p);
    lens.push(n);
    p += rowBytes;
  }
  const planes: Uint8Array[] = [];
  const planeSize = header.width * header.height;
  for (let c = 0; c < header.channels; c++) {
    const out = new Uint8Array(planeSize);
    let o = 0;
    for (let y = 0; y < header.height; y++) {
      const n = lens[c * header.height + y] ?? 0;
      o = packbitsDecodeRow(u8, p, n, out, o, header.width);
      p += n;
    }
    planes.push(out);
  }
  return planes;
}

/** Build nested group tree from flat lsct markers (file bottom-to-top order). */
export type LayerTreeNode =
  | { readonly kind: 'layer'; readonly layer: PsdLayerRecord; readonly index: number }
  | {
      readonly kind: 'group';
      readonly open: boolean;
      readonly name: string;
      readonly blendMode: string;
      readonly opacity: number;
      readonly children: LayerTreeNode[];
    };

/**
 * Convert flat layer list to a tree using `lsct`/`lsdk` sentinels.
 * File order is bottom-to-top; we walk bottom-up and stack dividers.
 */
export function layersToTree(layers: readonly PsdLayerRecord[]): LayerTreeNode[] {
  // Walk from end (top of stack) to start so open-folder/divider nesting matches PS.
  const stack: LayerTreeNode[][] = [[]];
  // Process bottom-to-top (index 0 first)
  for (let i = 0; i < layers.length; i++) {
    const L = layers[i]!;
    if (L.sectionDivider === 3) {
      // bounding section divider — close group: push empty frame for children until open marker
      stack.push([]);
      continue;
    }
    if (L.sectionDivider === 1 || L.sectionDivider === 2) {
      const children = stack.pop() ?? [];
      const group: LayerTreeNode = {
        kind: 'group',
        open: L.sectionDivider === 1,
        name: L.unicodeName ?? L.name,
        blendMode: L.blendMode,
        opacity: L.opacity,
        children,
      };
      const parent = stack[stack.length - 1] ?? stack[0]!;
      parent.push(group);
      continue;
    }
    const parent = stack[stack.length - 1] ?? stack[0]!;
    parent.push({ kind: 'layer', layer: L, index: i });
  }
  return stack[0] ?? [];
}