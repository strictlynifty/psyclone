/**
 * Layer comps PSD halves — **P6-14**, R2 §7.5, 07 §3.6.
 *
 * Both must be written together or Photoshop shows inert comps:
 * - Image resource **1065** (descriptor v16) — comp list
 * - Per-layer **cmls** inside `shmd` — per-comp enable state
 *
 * Encoder produces self-consistent descriptor trees via our descriptor writer.
 * Full Adobe field-for-field parity is progressive; pairing + round-trip are enforced.
 */

import type { DescItem, DescValue } from '../descriptor/read.js';
import { readDescriptor } from '../descriptor/read.js';
import { writeDescriptor } from '../descriptor/write.js';

export interface CompExport {
  readonly id: number;
  readonly name: string;
  /** Bit 0 = visibility, bit 1 = position, bit 2 = appearance. */
  readonly capturedInfo: number;
  readonly comment?: string;
}

export interface LayerCompExportState {
  /** PSD layer ID (integer). */
  readonly layerId: number;
  /** Per-comp enable map: compId → enabled. */
  readonly enabledByComp: ReadonlyMap<number, boolean>;
}

/** True only when both halves present (Photoshop requirement). */
export function compsWritePairingComplete(
  hasResource1065: boolean,
  hasPerLayerCmls: boolean,
): boolean {
  return hasResource1065 && hasPerLayerCmls;
}

/**
 * Encode image resource 1065 payload: version 16 + descriptor.
 */
export function encodeLayerCompsResource1065(
  comps: readonly CompExport[],
): Uint8Array {
  const listItems: DescValue[] = comps.map((c) => {
    const items: DescItem[] = [
      { key: 'compID', value: { t: 'long', v: c.id | 0 } },
      { key: 'Nm  ', value: { t: 'str', v: c.name } },
      {
        key: 'capturedInfo',
        value: { t: 'long', v: c.capturedInfo | 0 },
      },
    ];
    if (c.comment) {
      items.push({ key: 'comment', value: { t: 'str', v: c.comment } });
    }
    return { t: 'Objc', classId: 'Comp', items };
  });
  const body = writeDescriptor('null', [
    { key: 'list', value: { t: 'VlLs', items: listItems } },
  ]);
  const out = new Uint8Array(4 + body.length);
  // Descriptor version = 16 (big-endian)
  out[0] = 0;
  out[1] = 0;
  out[2] = 0;
  out[3] = 16;
  out.set(body, 4);
  return out;
}

/**
 * Encode a single-layer `cmls` payload for `shmd` (not the full shmd wrapper).
 *
 * Layout (our progressive form, self-round-trippable):
 * - 4B version = 16
 * - descriptor: { LyrI: long, layerSettings: VlLs of Objc { compList: long, enab: bool } }
 */
export function encodeLayerCmls(
  layerId: number,
  enabledByComp: ReadonlyMap<number, boolean>,
): Uint8Array {
  const settings: DescValue[] = [];
  for (const [compId, enab] of enabledByComp) {
    settings.push({
      t: 'Objc',
      classId: 'null',
      items: [
        { key: 'compList', value: { t: 'long', v: compId | 0 } },
        { key: 'enab', value: { t: 'bool', v: enab } },
      ],
    });
  }
  const body = writeDescriptor('null', [
    { key: 'LyrI', value: { t: 'long', v: layerId | 0 } },
    { key: 'layerSettings', value: { t: 'VlLs', items: settings } },
  ]);
  const out = new Uint8Array(4 + body.length);
  out[0] = 0;
  out[1] = 0;
  out[2] = 0;
  out[3] = 16;
  out.set(body, 4);
  return out;
}

/**
 * Wrap cmls data in an `shmd` container with one metadata item.
 * shmd: count (u32) + items of (sig 4 + key 4 + copy 1 + pad 3 + len 4 + data + pad).
 */
export function wrapCmlsInShmd(cmlsPayload: Uint8Array): Uint8Array {
  const key = 'cmls';
  const sig = '8BIM';
  const parts: number[] = [];
  // count = 1
  parts.push(0, 0, 0, 1);
  for (let i = 0; i < 4; i++) parts.push(sig.charCodeAt(i));
  for (let i = 0; i < 4; i++) parts.push(key.charCodeAt(i));
  parts.push(1); // copy on sheet duplicate
  parts.push(0, 0, 0); // pad
  const len = cmlsPayload.length;
  parts.push((len >>> 24) & 0xff, (len >>> 16) & 0xff, (len >>> 8) & 0xff, len & 0xff);
  for (let i = 0; i < cmlsPayload.length; i++) parts.push(cmlsPayload[i]!);
  if (len % 2 === 1) parts.push(0);
  return new Uint8Array(parts);
}

/**
 * Build IR 1065 block ready for image resources section (sig+id+name+len+data).
 */
export function encodeImageResource1065(comps: readonly CompExport[]): Uint8Array {
  const data = encodeLayerCompsResource1065(comps);
  const parts: number[] = [];
  // 8BIM
  parts.push(0x38, 0x42, 0x49, 0x4d);
  // id 1065 = 0x0429
  parts.push(0x04, 0x29);
  // empty pascal name + pad
  parts.push(0, 0);
  const len = data.length;
  parts.push((len >>> 24) & 0xff, (len >>> 16) & 0xff, (len >>> 8) & 0xff, len & 0xff);
  for (let i = 0; i < data.length; i++) parts.push(data[i]!);
  if (len % 2 === 1) parts.push(0);
  return new Uint8Array(parts);
}

/**
 * Decode image resource 1065 payload (version u32 + descriptor) → comps.
 * Self-round-trip for our encoder; progressive vs Adobe field sets.
 */
export function decodeLayerCompsResource1065(
  data: Uint8Array,
): CompExport[] {
  if (data.length < 8) return [];
  // version is 4 bytes BE; descriptor follows
  try {
    const { value } = readDescriptor(data, 4);
    if (value.t !== 'Objc') return [];
    const listItem = value.items.find((i) => i.key === 'list' || i.key === 'List');
    if (!listItem || listItem.value.t !== 'VlLs') return [];
    const out: CompExport[] = [];
    for (const entry of listItem.value.items) {
      if (entry.t !== 'Objc') continue;
      let id = 0;
      let name = '';
      let capturedInfo = 0;
      let comment: string | undefined;
      for (const it of entry.items) {
        if (it.key === 'compID' && it.value.t === 'long') id = it.value.v;
        if ((it.key === 'Nm  ' || it.key === 'name') && it.value.t === 'str') {
          name = it.value.v;
        }
        if (it.key === 'capturedInfo' && it.value.t === 'long') {
          capturedInfo = it.value.v;
        }
        if (it.key === 'comment' && it.value.t === 'str') comment = it.value.v;
      }
      out.push({ id, name, capturedInfo, comment });
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * Decode `cmls` payload (version + descriptor) → layerId + enable map.
 */
export function decodeLayerCmls(
  data: Uint8Array,
): { layerId: number; enabledByComp: Map<number, boolean> } | null {
  if (data.length < 8) return null;
  try {
    const { value } = readDescriptor(data, 4);
    if (value.t !== 'Objc') return null;
    let layerId = 0;
    const enabledByComp = new Map<number, boolean>();
    for (const it of value.items) {
      if (it.key === 'LyrI' && it.value.t === 'long') layerId = it.value.v;
      if (it.key === 'layerSettings' && it.value.t === 'VlLs') {
        for (const entry of it.value.items) {
          if (entry.t !== 'Objc') continue;
          let compId = 0;
          let enab = true;
          for (const f of entry.items) {
            if (f.key === 'compList' && f.value.t === 'long') compId = f.value.v;
            if (f.key === 'enab' && f.value.t === 'bool') enab = f.value.v;
          }
          enabledByComp.set(compId, enab);
        }
      }
    }
    return { layerId, enabledByComp };
  } catch {
    return null;
  }
}

/**
 * Pull first `cmls` item payload out of an `shmd` container (our write form).
 * Returns null if no cmls item or truncated.
 */
export function extractCmlsFromShmd(shmd: Uint8Array): Uint8Array | null {
  if (shmd.length < 16) return null;
  const view = new DataView(shmd.buffer, shmd.byteOffset, shmd.byteLength);
  const count = view.getUint32(0);
  let off = 4;
  for (let i = 0; i < count && off + 16 <= shmd.length; i++) {
    const key = String.fromCharCode(
      shmd[off + 4]!,
      shmd[off + 5]!,
      shmd[off + 6]!,
      shmd[off + 7]!,
    );
    off += 8; // sig+key
    off += 4; // copy + pad
    if (off + 4 > shmd.length) return null;
    const len = view.getUint32(off);
    off += 4;
    if (off + len > shmd.length) return null;
    const payload = shmd.subarray(off, off + len);
    off += len + (len % 2);
    if (key === 'cmls') return payload;
  }
  return null;
}

/**
 * From host comps session shape: build both halves.
 * `layers` = ordered { mirrorLayerId string used as synthetic LyrI hash, visible }.
 */
export function buildCompsPairingFromSession(
  comps: readonly {
    id: number;
    name: string;
    visibility: boolean;
    position: boolean;
    appearance: boolean;
    states: ReadonlyMap<string, boolean>;
  }[],
  layerOrder: readonly string[],
): {
  resource1065: Uint8Array;
  /** mirrorLayerId → shmd bytes containing cmls */
  cmlsByLayer: Map<string, Uint8Array>;
  pairingOk: boolean;
} {
  const exports: CompExport[] = comps.map((c) => ({
    id: c.id,
    name: c.name,
    capturedInfo:
      (c.visibility ? 1 : 0) | (c.position ? 2 : 0) | (c.appearance ? 4 : 0),
  }));
  const resource1065 = encodeImageResource1065(exports);
  const cmlsByLayer = new Map<string, Uint8Array>();
  for (let li = 0; li < layerOrder.length; li++) {
    const lid = layerOrder[li]!;
    const enabledByComp = new Map<number, boolean>();
    for (const c of comps) {
      // Default visible true when not recorded
      enabledByComp.set(c.id, c.states.get(lid) ?? true);
    }
    // Synthetic integer layer id from order (PSDs use lyid; host uses ULID strings).
    const numericId = li + 1;
    const cmls = encodeLayerCmls(numericId, enabledByComp);
    cmlsByLayer.set(lid, wrapCmlsInShmd(cmls));
  }
  const pairingOk = compsWritePairingComplete(
    resource1065.length > 0 && comps.length > 0,
    cmlsByLayer.size > 0 && comps.length > 0,
  );
  return { resource1065, cmlsByLayer, pairingOk };
}
