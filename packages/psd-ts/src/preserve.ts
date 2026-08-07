/**
 * OpaqueBlock preserve model — **P4-01** (TS mirror of core preserve.rs).
 */

export type OpaqueAttachment = 'document' | 'layer' | 'descriptor' | 'text';

export interface OpaqueBlock {
  readonly signature: string;
  readonly key: string;
  readonly ordinal: number;
  readonly largeLength: boolean;
  readonly data: Uint8Array;
  readonly attachment: OpaqueAttachment;
  readonly ownerId?: string;
}

export interface PreserveBag {
  readonly blocks: readonly OpaqueBlock[];
}

export function emptyPreserveBag(): PreserveBag {
  return { blocks: [] };
}

export function pushBlock(bag: PreserveBag, block: OpaqueBlock): PreserveBag {
  return { blocks: [...bag.blocks, block] };
}

export function forAttachment(bag: PreserveBag, site: OpaqueAttachment): OpaqueBlock[] {
  return bag.blocks
    .filter((b) => b.attachment === site)
    .slice()
    .sort((a, b) => a.ordinal - b.ordinal);
}

/**
 * Keys fully modelled by our writer (do not put in the opaque bag).
 * Style *raw* PS keys (lfx2/…) are **not** here — we shallow-map them for
 * ImportLayerStyle but still re-emit the original bytes (P3-28 / P4-01).
 */
export const MODELLED_TAGGED_KEYS: ReadonlySet<string> = new Set([
  'lsct',
  'lsdk',
  'luni',
  'lyid',
  'SoLd',
  'SoLE',
  'vmsk',
  'vsms',
  /** Psyclone layer-style JSON snapshot (not PS lfx2). */
  'psyS',
]);

/**
 * Keys we shallow-interpret for authoring/import but still re-emit verbatim.
 * Used by ingest preserve collect so PS open → save does not drop styles.
 */
export const SHALLOW_REEMIT_TAGGED_KEYS: ReadonlySet<string> = new Set([
  'lfx2',
  'lmfx',
  'lfxs',
  'lrFX',
]);

/** Collect unknown tagged keys from a layer's taggedBlocks map as OpaqueBlocks. */
export function opaqueFromTagged(
  tagged: Readonly<Record<string, Uint8Array>>,
  ownerId: string,
  knownKeys: ReadonlySet<string> = MODELLED_TAGGED_KEYS,
): OpaqueBlock[] {
  const out: OpaqueBlock[] = [];
  let ord = 0;
  for (const [key, data] of Object.entries(tagged)) {
    if (knownKeys.has(key)) continue;
    out.push({
      signature: '8BIM',
      key,
      ordinal: ord++,
      largeLength: data.byteLength > 0xffff_ffff,
      data,
      attachment: 'layer',
      ownerId,
    });
  }
  return out;
}

/**
 * Merge tier3 `otherTagged` into a preserve bag for Phase 4 round-trip (**P4-01**).
 * Does not put pixels in React — only raw tagged bytes for re-emit.
 */
export function bagFromTier3Other(
  otherTagged: Readonly<Record<string, Uint8Array>>,
  ownerId: string,
  bag: PreserveBag = emptyPreserveBag(),
): PreserveBag {
  let next = bag;
  for (const block of opaqueFromTagged(otherTagged, ownerId)) {
    next = pushBlock(next, block);
  }
  return next;
}

export function countOpaque(bag: PreserveBag): number {
  return bag.blocks.length;
}

export function opaqueKeys(bag: PreserveBag): string[] {
  return bag.blocks.map((b) => b.key).sort();
}

/**
 * Convert preserve bag into per-owner extraTagged maps for write re-emit.
 * Key collisions keep the lowest ordinal.
 */
export function extraTaggedByOwner(
  bag: PreserveBag,
): Record<string, Record<string, Uint8Array>> {
  const byOwner: Record<string, Record<string, Uint8Array>> = {};
  const sorted = bag.blocks.slice().sort((a, b) => a.ordinal - b.ordinal);
  for (const b of sorted) {
    const owner = b.ownerId ?? 'document';
    if (!byOwner[owner]) byOwner[owner] = {};
    const map = byOwner[owner]!;
    if (!(b.key in map)) {
      map[b.key] = b.data;
    }
  }
  return byOwner;
}

/** Flat map of key→data for a single owner (or all if owner omitted). */
export function extraTaggedForOwner(
  bag: PreserveBag,
  ownerId?: string,
): Record<string, Uint8Array> {
  if (ownerId === undefined) {
    const all: Record<string, Uint8Array> = {};
    for (const b of bag.blocks.slice().sort((a, c) => a.ordinal - c.ordinal)) {
      if (!(b.key in all)) all[b.key] = b.data;
    }
    return all;
  }
  return extraTaggedByOwner(bag)[ownerId] ?? {};
}

/**
 * Merge opaque bag into modelled write layers by index via `ownerId`
 * matching `layer:${i}:…` from ingest.
 */
export function applyPreserveToWriteLayers<
  T extends { extraTagged?: Readonly<Record<string, Uint8Array>> },
>(layers: readonly T[], bag: PreserveBag): T[] {
  return layers.map((L, i) => {
    const prefix = `layer:${i}:`;
    const matching = bag.blocks.filter((b) => b.ownerId?.startsWith(prefix));
    if (matching.length === 0) return L;
    const extra: Record<string, Uint8Array> = { ...(L.extraTagged ?? {}) };
    for (const b of matching.sort((a, c) => a.ordinal - c.ordinal)) {
      if (!(b.key in extra)) extra[b.key] = b.data;
    }
    return { ...L, extraTagged: extra };
  });
}