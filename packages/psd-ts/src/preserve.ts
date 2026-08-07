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

/** Keys we model and must not put in the opaque bag (expand carefully). */
export const MODELLED_TAGGED_KEYS: ReadonlySet<string> = new Set([
  'lsct',
  'lsdk',
  'luni',
  'lyid',
  'lfx2',
  'lmfx',
  'SoLd',
  'SoLE',
  'vmsk',
  'vsms',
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