/**
 * Channel display filters for the present path — **P3-24**.
 * Module state only (not React). Applied when writing the doc cache.
 */

import {
  applyPresentChannelFilters,
  channelKindToIsolate,
  channelVisibleMask,
  defaultChannelVis,
  parseChannelIsolate,
  presentNeedsChannelFilter,
  type ChannelIsolate,
  type ChannelVisMask,
} from '../tools/type/textWarp.js';

let isolate: ChannelIsolate = 'composite';
let vis: ChannelVisMask = defaultChannelVis();

export function setPresentChannelIsolate(kind: ChannelIsolate): void {
  isolate = kind;
}

export function setPresentChannelIsolateFromKind(kind: string): void {
  isolate = channelKindToIsolate(kind);
}

export function setPresentChannelVisibility(
  channels: readonly { id: string; kind: string; visible: boolean }[],
): void {
  vis = channelVisibleMask(channels);
}

export function getPresentChannelIsolate(): ChannelIsolate {
  return isolate;
}

export function getPresentChannelVis(): ChannelVisMask {
  return { ...vis };
}

export function resetPresentChannelFilters(): void {
  isolate = 'composite';
  vis = defaultChannelVis();
}

/** Filter a copy of pixels for display (never mutates caller's buffer if no-op). */
export function filterPresentPixels(
  pixels: Uint8ClampedArray | Uint8Array,
): Uint8ClampedArray | Uint8Array {
  if (!presentNeedsChannelFilter(isolate, vis)) return pixels;
  const copy = new Uint8ClampedArray(pixels);
  applyPresentChannelFilters(copy, isolate, vis);
  return copy;
}

export function syncChannelPresentFromGlobal(): void {
  try {
    const g = globalThis as unknown as Record<string, unknown>;
    isolate = parseChannelIsolate(g['__psyChannelIsolate']);
    const v = g['__psyChannelVis'] as ChannelVisMask | undefined;
    if (v && typeof v === 'object') {
      vis = {
        r: v.r !== false,
        g: v.g !== false,
        b: v.b !== false,
      };
    }
  } catch {
    /* ignore */
  }
}

export function writeChannelPresentGlobals(): void {
  try {
    const g = globalThis as unknown as Record<string, unknown>;
    g['__psyChannelIsolate'] = isolate;
    g['__psyChannelVis'] = { ...vis };
  } catch {
    /* ignore */
  }
}
