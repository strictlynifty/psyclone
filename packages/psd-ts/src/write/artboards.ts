/**
 * PSD artboard halves — **P6-15**, R2 §7.6 / Tier B progressive.
 *
 * Adobe stores:
 * - Per-layer **`artb`** on top-level artboard groups (bounds + background)
 * - Document **`artd`** (list / auto-expand) in additional layer info
 *
 * Encoder is **self-round-trippable** via our descriptor writer. Full Adobe
 * field-for-field parity is progressive; nest prohibition is host-enforced.
 */

import type { DescItem, DescValue } from '../descriptor/read.js';
import { readDescriptor } from '../descriptor/read.js';
import { writeDescriptor } from '../descriptor/write.js';

export type ArtboardBgExport = 'transparent' | 'white' | 'black' | 'custom';

export interface ArtboardExport {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly background: ArtboardBgExport;
  readonly backgroundRgba?: readonly [number, number, number, number];
  readonly preventAutoNest?: boolean;
  readonly presetName?: string;
}

/** Background type codes (aligned with common PS artboardBackgroundType). */
export function backgroundToCode(bg: ArtboardBgExport): number {
  switch (bg) {
    case 'white':
      return 1;
    case 'black':
      return 2;
    case 'transparent':
      return 3;
    case 'custom':
      return 4;
    default:
      return 1;
  }
}

export function codeToBackground(code: number): ArtboardBgExport {
  switch (code) {
    case 2:
      return 'black';
    case 3:
      return 'transparent';
    case 4:
      return 'custom';
    default:
      return 'white';
  }
}

function rectItems(
  top: number,
  left: number,
  bottom: number,
  right: number,
): DescItem[] {
  // Prefer long for self-round-trip stability (R2 notes artd uses long in places).
  return [
    { key: 'Top ', value: { t: 'long', v: top | 0 } },
    { key: 'Left', value: { t: 'long', v: left | 0 } },
    { key: 'Btom', value: { t: 'long', v: bottom | 0 } },
    { key: 'Rght', value: { t: 'long', v: right | 0 } },
  ];
}

function withVersion(version: number, body: Uint8Array): Uint8Array {
  const out = new Uint8Array(4 + body.length);
  out[0] = (version >>> 24) & 0xff;
  out[1] = (version >>> 16) & 0xff;
  out[2] = (version >>> 8) & 0xff;
  out[3] = version & 0xff;
  out.set(body, 4);
  return out;
}

/**
 * Encode per-layer `artb` payload: version 1 + descriptor.
 */
export function encodeArtb(board: ArtboardExport): Uint8Array {
  const top = board.y | 0;
  const left = board.x | 0;
  const bottom = (board.y + board.height) | 0;
  const right = (board.x + board.width) | 0;
  const items: DescItem[] = [
    {
      key: 'artboardRect',
      value: {
        t: 'Objc',
        classId: 'classFloatRect',
        items: rectItems(top, left, bottom, right),
      },
    },
    {
      key: 'artboardBackgroundType',
      value: { t: 'long', v: backgroundToCode(board.background) },
    },
    { key: 'Nm  ', value: { t: 'str', v: board.name } },
  ];
  if (board.preventAutoNest) {
    items.push({ key: 'preventNest', value: { t: 'bool', v: true } });
  }
  if (board.presetName) {
    items.push({ key: 'preset', value: { t: 'str', v: board.presetName } });
  }
  if (board.background === 'custom' && board.backgroundRgba) {
    const [r, g, b, a] = board.backgroundRgba;
    items.push({
      key: 'Clr ',
      value: {
        t: 'Objc',
        classId: 'RGBC',
        items: [
          { key: 'Rd  ', value: { t: 'doub', v: r } },
          { key: 'Grn ', value: { t: 'doub', v: g } },
          { key: 'Bl  ', value: { t: 'doub', v: b } },
          { key: 'alpha', value: { t: 'doub', v: a } },
        ],
      },
    });
  }
  const body = writeDescriptor('artboard', items);
  return withVersion(1, body);
}

function readLongField(
  items: readonly DescItem[],
  key: string,
): number | undefined {
  const it = items.find((i) => i.key === key || i.key.trim() === key.trim());
  if (!it) return undefined;
  if (it.value.t === 'long') return it.value.v;
  if (it.value.t === 'doub') return Math.round(it.value.v);
  if (it.value.t === 'UntF') return Math.round(it.value.v);
  return undefined;
}

function readStrField(
  items: readonly DescItem[],
  key: string,
): string | undefined {
  const it = items.find((i) => i.key === key || i.key.trim() === key.trim());
  if (it?.value.t === 'str') return it.value.v;
  return undefined;
}

/**
 * Decode `artb` payload → ArtboardExport (id synthetic if missing).
 */
export function decodeArtb(
  data: Uint8Array,
  fallbackId = 'ab',
): ArtboardExport | null {
  if (data.length < 8) return null;
  try {
    const { value } = readDescriptor(data, 4);
    if (value.t !== 'Objc') return null;
    let top = 0;
    let left = 0;
    let bottom = 0;
    let right = 0;
    let bg: ArtboardBgExport = 'white';
    let name = 'Artboard';
    let preventAutoNest = false;
    let presetName: string | undefined;
    let backgroundRgba: [number, number, number, number] | undefined;

    for (const it of value.items) {
      if (it.key === 'artboardRect' && it.value.t === 'Objc') {
        top = readLongField(it.value.items, 'Top ') ?? 0;
        left = readLongField(it.value.items, 'Left') ?? 0;
        bottom = readLongField(it.value.items, 'Btom') ?? 0;
        right = readLongField(it.value.items, 'Rght') ?? 0;
      }
      if (it.key === 'artboardBackgroundType' && it.value.t === 'long') {
        bg = codeToBackground(it.value.v);
      }
      if ((it.key === 'Nm  ' || it.key === 'name') && it.value.t === 'str') {
        name = it.value.v;
      }
      if (it.key === 'preventNest' && it.value.t === 'bool') {
        preventAutoNest = it.value.v;
      }
      if (it.key === 'preset' && it.value.t === 'str') {
        presetName = it.value.v;
      }
      if (it.key === 'Clr ' && it.value.t === 'Objc') {
        const r = readLongField(it.value.items, 'Rd  ') ?? 255;
        const g = readLongField(it.value.items, 'Grn ') ?? 255;
        const b = readLongField(it.value.items, 'Bl  ') ?? 255;
        const a = readLongField(it.value.items, 'alpha') ?? 255;
        backgroundRgba = [r, g, b, a];
      }
    }
    const width = Math.max(1, right - left);
    const height = Math.max(1, bottom - top);
    return {
      id: fallbackId,
      name,
      x: left,
      y: top,
      width,
      height,
      background: bg,
      backgroundRgba,
      preventAutoNest,
      presetName,
    };
  } catch {
    return null;
  }
}

/**
 * Encode document-level `artd` payload: version 1 + descriptor list.
 */
export function encodeArtd(boards: readonly ArtboardExport[]): Uint8Array {
  const listItems: DescValue[] = boards.map((b) => {
    const artbBody = encodeArtb(b);
    // Store each board as Objc with same fields (not nested raw).
    const top = b.y | 0;
    const left = b.x | 0;
    const bottom = (b.y + b.height) | 0;
    const right = (b.x + b.width) | 0;
    const items: DescItem[] = [
      { key: 'Nm  ', value: { t: 'str', v: b.name } },
      { key: 'id  ', value: { t: 'str', v: b.id } },
      {
        key: 'artboardRect',
        value: {
          t: 'Objc',
          classId: 'classFloatRect',
          items: rectItems(top, left, bottom, right),
        },
      },
      {
        key: 'artboardBackgroundType',
        value: { t: 'long', v: backgroundToCode(b.background) },
      },
    ];
    if (b.presetName) {
      items.push({ key: 'preset', value: { t: 'str', v: b.presetName } });
    }
    void artbBody;
    return { t: 'Objc', classId: 'artboard', items };
  });
  const body = writeDescriptor('null', [
    { key: 'list', value: { t: 'VlLs', items: listItems } },
    { key: 'count', value: { t: 'long', v: boards.length } },
  ]);
  return withVersion(1, body);
}

/**
 * Decode document `artd` list.
 */
export function decodeArtd(data: Uint8Array): ArtboardExport[] {
  if (data.length < 8) return [];
  try {
    const { value } = readDescriptor(data, 4);
    if (value.t !== 'Objc') return [];
    const list = value.items.find((i) => i.key === 'list');
    if (!list || list.value.t !== 'VlLs') return [];
    const out: ArtboardExport[] = [];
    let idx = 0;
    for (const entry of list.value.items) {
      if (entry.t !== 'Objc') continue;
      // Re-encode minimal body for decodeArtb-style parse via synthetic buffer.
      const name = readStrField(entry.items, 'Nm  ') ?? `Artboard ${idx + 1}`;
      const id = readStrField(entry.items, 'id  ') ?? `ab-${idx + 1}`;
      let top = 0;
      let left = 0;
      let bottom = 100;
      let right = 100;
      let bg: ArtboardBgExport = 'white';
      let presetName: string | undefined;
      for (const it of entry.items) {
        if (it.key === 'artboardRect' && it.value.t === 'Objc') {
          top = readLongField(it.value.items, 'Top ') ?? 0;
          left = readLongField(it.value.items, 'Left') ?? 0;
          bottom = readLongField(it.value.items, 'Btom') ?? top + 1;
          right = readLongField(it.value.items, 'Rght') ?? left + 1;
        }
        if (it.key === 'artboardBackgroundType' && it.value.t === 'long') {
          bg = codeToBackground(it.value.v);
        }
        if (it.key === 'preset' && it.value.t === 'str') presetName = it.value.v;
      }
      out.push({
        id,
        name,
        x: left,
        y: top,
        width: Math.max(1, right - left),
        height: Math.max(1, bottom - top),
        background: bg,
        presetName,
      });
      idx += 1;
    }
    return out;
  } catch {
    return [];
  }
}

export interface ArtboardGroupMarker {
  readonly name: string;
  readonly sectionDivider: 1 | 3;
  readonly artb?: Uint8Array;
  readonly artd?: Uint8Array;
}

/**
 * Build top-level group open/close markers for each board (PSD write order:
 * open … content … close). Content is inserted by
 * [`nestLayersIntoArtboardGroups`] when membership is available.
 */
export function buildArtboardGroupMarkers(
  boards: readonly ArtboardExport[],
): ArtboardGroupMarker[] {
  const out: ArtboardGroupMarker[] = [];
  const artd = boards.length > 0 ? encodeArtd(boards) : undefined;
  for (let i = 0; i < boards.length; i++) {
    const b = boards[i]!;
    out.push({
      name: b.name || `Artboard ${i + 1}`,
      sectionDivider: 1,
      artb: encodeArtb(b),
      // Document artd rides on the first open group (progressive).
      artd: i === 0 ? artd : undefined,
    });
    out.push({
      name: `</${b.name || `Artboard ${i + 1}`}>`,
      sectionDivider: 3,
    });
  }
  return out;
}

/**
 * Nest write-layers into artboard open/close groups by membership.
 *
 * PSD order per board: open(artb) · members… · close. Unassigned layers
 * follow after all boards. Non-pixel layers without membership stay in the
 * unassigned tail (existing groups preserved).
 *
 * Adversarial: empty membership → markers only (open/close back-to-back).
 * Unknown board ids in membership are ignored (layers stay unassigned).
 */
export function nestLayersIntoArtboardGroups<
  T extends { kind?: string; name: string },
>(
  boards: readonly ArtboardExport[],
  layers: readonly T[],
  layerIds: readonly (string | undefined)[],
  membership: ReadonlyMap<string, string>,
  openClose: readonly ArtboardGroupMarker[],
): T[] {
  if (boards.length === 0 || openClose.length === 0) {
    return [...layers];
  }
  // Pair open (divider 1) with close (divider 3) by board index.
  const opens = openClose.filter((m) => m.sectionDivider === 1);
  const closes = openClose.filter((m) => m.sectionDivider === 3);
  const byBoard = new Map<string, T[]>();
  for (const b of boards) byBoard.set(b.id, []);
  const unassigned: T[] = [];
  for (let i = 0; i < layers.length; i++) {
    const L = layers[i]!;
    const id = layerIds[i];
    const boardId = id ? membership.get(id) : undefined;
    if (boardId && byBoard.has(boardId)) {
      byBoard.get(boardId)!.push(L);
    } else {
      unassigned.push(L);
    }
  }
  const out: T[] = [];
  for (let bi = 0; bi < boards.length; bi++) {
    const b = boards[bi]!;
    const open = opens[bi];
    const close = closes[bi];
    if (open) {
      const tags: Record<string, Uint8Array> = {};
      if (open.artb) tags.artb = open.artb;
      if (open.artd) tags.artd = open.artd;
      out.push({
        name: open.name,
        kind: 'group',
        sectionDivider: 1 as const,
        extraTagged: Object.keys(tags).length ? tags : undefined,
        top: 0,
        left: 0,
        bottom: 0,
        right: 0,
        opacity: 255,
        blendMode: 'pass',
        visible: true,
        clipping: false,
        rgba: null,
      } as unknown as T);
    }
    for (const m of byBoard.get(b.id) ?? []) out.push(m);
    if (close) {
      out.push({
        name: close.name,
        kind: 'group',
        sectionDivider: 3 as const,
        top: 0,
        left: 0,
        bottom: 0,
        right: 0,
        opacity: 255,
        blendMode: 'pass',
        visible: true,
        clipping: false,
        rgba: null,
      } as unknown as T);
    }
  }
  for (const L of unassigned) out.push(L);
  return out;
}

/**
 * Collect artboards from layer tagged blocks after Tier2 parse.
 * Prefers document `artd` on any layer; else unions per-layer `artb`.
 */
export function collectArtboardsFromTagged(
  layers: readonly {
    readonly name: string;
    readonly taggedBlocks: Readonly<Record<string, Uint8Array>>;
    readonly sectionDivider: 1 | 2 | 3 | null;
  }[],
): ArtboardExport[] {
  for (const L of layers) {
    const artd = L.taggedBlocks['artd'];
    if (artd && artd.length > 8) {
      const list = decodeArtd(artd);
      if (list.length > 0) return list;
    }
  }
  const out: ArtboardExport[] = [];
  let i = 0;
  for (const L of layers) {
    const artb = L.taggedBlocks['artb'];
    if (!artb || artb.length < 8) continue;
    const decoded = decodeArtb(artb, `ab-${++i}`);
    if (decoded) {
      // Prefer layer name when artb name empty
      out.push({
        ...decoded,
        name: decoded.name || L.name || decoded.id,
      });
    }
  }
  return out;
}

/**
 * Walk file layer order: layers between artboard open (artb + lsct=1) and
 * matching close (lsct=3) become members of that board.
 *
 * Returns Map of **layer name → artboard id** (ids synthetic ab-1.. when only
 * artb names available). Host remaps names → mirror ids after open.
 */
export function collectMembershipFromLayerOrder(
  layers: readonly {
    readonly name: string;
    readonly taggedBlocks: Readonly<Record<string, Uint8Array>>;
    readonly sectionDivider: 1 | 2 | 3 | null;
  }[],
  boards: readonly ArtboardExport[],
): Map<string, string> {
  const out = new Map<string, string>();
  if (boards.length === 0) return out;
  // name → id (first match)
  const byName = new Map<string, string>();
  for (const b of boards) byName.set(b.name, b.id);

  let stack: string[] = [];
  let boardOrdinal = 0;
  for (const L of layers) {
    const artb = L.taggedBlocks['artb'];
    if (L.sectionDivider === 1 && artb && artb.length >= 8) {
      const decoded = decodeArtb(artb, boards[boardOrdinal]?.id ?? `ab-${boardOrdinal + 1}`);
      boardOrdinal += 1;
      const bid =
        (decoded && byName.get(decoded.name)) ||
        decoded?.id ||
        boards[boardOrdinal - 1]?.id;
      if (bid) stack.push(bid);
      continue;
    }
    if (L.sectionDivider === 3 && stack.length > 0) {
      stack.pop();
      continue;
    }
    // Pixel / content layers under current open artboard
    if (L.sectionDivider == null && stack.length > 0) {
      const bid = stack[stack.length - 1]!;
      // Prefer unique names; later layers with same name overwrite (honest).
      out.set(L.name, bid);
    }
  }
  return out;
}
