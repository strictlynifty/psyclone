/**
 * Channel split / merge structure — **P3-24**.
 * No pixels: produces channel row models and merge eligibility.
 * Real multi-document split waits multi-channel paint-host docs.
 */

import type { ChannelKind, ChannelRow } from '../../panels/channels/ChannelsPanel.js';

export function defaultRgbChannels(): ChannelRow[] {
  return [
    { id: 'ch-rgb', name: 'RGB', kind: 'composite', visible: true },
    { id: 'ch-r', name: 'Red', kind: 'red', visible: true },
    { id: 'ch-g', name: 'Green', kind: 'green', visible: true },
    { id: 'ch-b', name: 'Blue', kind: 'blue', visible: true },
  ];
}

export interface ExtraChannelListItem {
  readonly id: string;
  readonly name: string;
  readonly channelKind: string;
  readonly solidity?: number;
  readonly colorRgb?: readonly [number, number, number];
}

/**
 * Rebuild Channels panel rows from RGB defaults + paint-host extras (**P3-24** open).
 * Pure: does not touch pixels.
 */
export function buildChannelRowsWithExtras(
  extras: readonly ExtraChannelListItem[],
): ChannelRow[] {
  const rows: ChannelRow[] = [...defaultRgbChannels()];
  for (const e of extras) {
    const kind = e.channelKind === 'spot' ? 'spot' : 'alpha';
    rows.push({
      id: e.id,
      name: e.name || (kind === 'spot' ? 'Spot' : 'Alpha'),
      kind,
      visible: false,
      solidity: kind === 'spot' ? (e.solidity ?? 100) : undefined,
      colorRgb:
        kind === 'spot'
          ? (e.colorRgb ?? ([255, 0, 255] as const))
          : undefined,
    });
  }
  return rows;
}

/** Event name: AppShell rebuilds channel rows from core list. */
export const CHANNELS_FROM_CORE_EVENT = 'psy:channels-from-core';

export function canSplitChannels(channels: readonly ChannelRow[]): boolean {
  const hasComp = channels.some((c) => c.kind === 'composite');
  const hasRgb =
    channels.some((c) => c.kind === 'red') &&
    channels.some((c) => c.kind === 'green') &&
    channels.some((c) => c.kind === 'blue');
  return hasComp && hasRgb;
}

/**
 * Split RGB → three grayscale document descriptors (structure only).
 * Adversarial: fails if not a standard RGB set.
 */
export function planSplitChannels(channels: readonly ChannelRow[]): {
  ok: true;
  documents: readonly { name: string; fromKind: ChannelKind }[];
} | { ok: false; reason: string } {
  if (!canSplitChannels(channels)) {
    return { ok: false, reason: 'need composite + R/G/B channels' };
  }
  return {
    ok: true,
    documents: [
      { name: 'Red', fromKind: 'red' },
      { name: 'Green', fromKind: 'green' },
      { name: 'Blue', fromKind: 'blue' },
    ],
  };
}

/**
 * Merge three grayscale channel docs into RGB row set.
 * Structure: all three must be present as mono kinds mapped to r/g/b.
 */
export function planMergeChannels(
  sources: readonly { name: string; role: 'red' | 'green' | 'blue' }[],
): { ok: true; channels: ChannelRow[] } | { ok: false; reason: string } {
  const roles = new Set(sources.map((s) => s.role));
  if (roles.size !== 3 || !roles.has('red') || !roles.has('green') || !roles.has('blue')) {
    return { ok: false, reason: 'merge needs red+green+blue sources' };
  }
  return { ok: true, channels: defaultRgbChannels() };
}

export function addAlphaChannel(channels: readonly ChannelRow[]): ChannelRow[] {
  if (channels.some((c) => c.kind === 'alpha')) return [...channels];
  return [
    ...channels,
    { id: `ch-a-${Date.now().toString(36)}`, name: 'Alpha 1', kind: 'alpha', visible: true },
  ];
}

export function addSpotChannel(
  channels: readonly ChannelRow[],
  name = 'Spot Color',
  solidity = 100,
): ChannelRow[] {
  return [
    ...channels,
    {
      id: `ch-spot-${Date.now().toString(36)}`,
      name,
      kind: 'spot',
      visible: true,
      solidity: Math.max(0, Math.min(100, Math.round(solidity))),
      colorRgb: [255, 0, 255] as const,
    },
  ];
}

/** Update spot solidity on a row (pure). */
export function setSpotSolidity(
  channels: readonly ChannelRow[],
  id: string,
  solidity: number,
): ChannelRow[] {
  const sol = Math.max(0, Math.min(100, Math.round(solidity)));
  return channels.map((c) =>
    c.id === id && c.kind === 'spot' ? { ...c, solidity: sol } : c,
  );
}

/**
 * Duplicate an alpha/spot channel row (new id). Pure structure;
 * core plane copy is a separate SelectionToExtraChannel round-trip.
 */
export function duplicateExtraChannel(
  channels: readonly ChannelRow[],
  id: string,
): { ok: true; channels: ChannelRow[]; newId: string } | { ok: false; reason: string } {
  const src = channels.find((c) => c.id === id);
  if (!src) return { ok: false, reason: 'channel not found' };
  if (src.kind !== 'alpha' && src.kind !== 'spot') {
    return { ok: false, reason: 'only alpha/spot can be duplicated' };
  }
  // Unique vs source: Date.now alone collides when add+dup in same ms.
  const newId = `${src.kind === 'spot' ? 'ch-spot' : 'ch-a'}-dup-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const copyName = `${src.name} copy`;
  const copy: ChannelRow = {
    id: newId,
    name: copyName,
    kind: src.kind,
    visible: src.visible,
    solidity: src.solidity,
    colorRgb: src.colorRgb,
  };
  return { ok: true, channels: [...channels, copy], newId };
}

/**
 * Delete alpha or spot channel by id. Composite/RGB component rows are protected.
 */
export function deleteChannel(
  channels: readonly ChannelRow[],
  id: string,
): { ok: true; channels: ChannelRow[] } | { ok: false; reason: string } {
  const ch = channels.find((c) => c.id === id);
  if (!ch) return { ok: false, reason: 'channel not found' };
  if (ch.kind === 'composite' || ch.kind === 'red' || ch.kind === 'green' || ch.kind === 'blue') {
    return { ok: false, reason: 'cannot delete composite or RGB component' };
  }
  return { ok: true, channels: channels.filter((c) => c.id !== id) };
}

/** Whether the active channel row may be deleted from the panel. */
export function canDeleteChannel(
  channels: readonly ChannelRow[],
  id: string | null,
): boolean {
  if (!id) return false;
  const ch = channels.find((c) => c.id === id);
  return ch != null && (ch.kind === 'alpha' || ch.kind === 'spot');
}
