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

/** Collect unknown tagged keys from a layer's taggedBlocks map as OpaqueBlocks. */
export function opaqueFromTagged(
  tagged: Readonly<Record<string, Uint8Array>>,
  ownerId: string,
  knownKeys: ReadonlySet<string> = new Set(['lsct', 'lsdk', 'luni', 'lyid']),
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