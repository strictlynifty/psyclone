/**
 * Session PreserveBag — **P4-01** host hold for unmodelled PSD tagged blocks.
 * Never stored in Zustand/React (Rule 2: no large ArrayBuffers in UI state).
 * Filled on PSD open; consumed on Export PSD.
 */

import type { PreserveBag } from '@psyclone/psd-ts';
import {
  countOpaque,
  emptyPreserveBag,
  pushBlock,
} from '@psyclone/psd-ts';

let bag: PreserveBag = emptyPreserveBag();
let sourceTitle: string | null = null;

export function getSessionPreserve(): PreserveBag {
  return bag;
}

export function getSessionPreserveCount(): number {
  return countOpaque(bag);
}

export function getSessionPreserveSource(): string | null {
  return sourceTitle;
}

export function setSessionPreserve(next: PreserveBag, title?: string): void {
  bag = next;
  sourceTitle = title ?? sourceTitle;
}

export function clearSessionPreserve(): void {
  bag = emptyPreserveBag();
  sourceTitle = null;
}

/**
 * Remap every layer-attached opaque block onto `layer:0:…` so a single-layer
 * composite export can still re-emit unknown tags (lossy owner mapping).
 */
export function remapPreserveToLayer0(
  source: PreserveBag,
  layer0Name = 'Background',
): PreserveBag {
  let out = emptyPreserveBag();
  const owner = `layer:0:${layer0Name}`;
  const sorted = source.blocks.slice().sort((a, b) => a.ordinal - b.ordinal);
  let ord = 0;
  const seen = new Set<string>();
  for (const b of sorted) {
    // Prefer first ordinal per key to avoid duplicates.
    if (seen.has(b.key)) continue;
    seen.add(b.key);
    out = pushBlock(out, {
      ...b,
      ordinal: ord++,
      ownerId: owner,
      attachment: 'layer',
    });
  }
  return out;
}

/**
 * Re-home preserve bag owners onto multi-layer export indices.
 *
 * `layerNames[i]` is the write-order name for export layer `i` (bottom-first).
 * Blocks whose `ownerId` is `layer:N:…` land on `layer:N:name` when N is in
 * range; out-of-range or document-level blocks keep their owner when possible,
 * else attach to layer 0. First ordinal wins per (ownerIndex, key).
 */
export function remapPreserveToExportLayers(
  source: PreserveBag,
  layerNames: readonly string[],
): PreserveBag {
  if (layerNames.length === 0) {
    return remapPreserveToLayer0(source, 'Background');
  }
  let out = emptyPreserveBag();
  const sorted = source.blocks.slice().sort((a, b) => a.ordinal - b.ordinal);
  const seen = new Set<string>();
  let ord = 0;
  for (const b of sorted) {
    let idx = 0;
    const m = b.ownerId?.match(/^layer:(\d+):/);
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n >= 0 && n < layerNames.length) {
        idx = n;
      }
    }
    const owner = `layer:${idx}:${layerNames[idx] ?? 'Layer'}`;
    const dedupe = `${idx}:${b.key}`;
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);
    out = pushBlock(out, {
      ...b,
      ordinal: ord++,
      ownerId: owner,
      attachment: 'layer',
    });
  }
  return out;
}

export function sessionPreserveStatusLine(): string {
  const n = countOpaque(bag);
  if (n === 0) return 'Preserve bag empty';
  return `Preserve bag: ${n} opaque block(s)` + (sourceTitle ? ` from “${sourceTitle}”` : '');
}
