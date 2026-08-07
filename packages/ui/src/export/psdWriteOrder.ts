/**
 * Flatten DocumentMirror into PSD write order (bottom-first) with lsct group markers.
 * **P2-32** — paint host holds pixels; groups are mirror UI structure only.
 */

import type { DocumentMirror, MirrorLayer } from '@psyclone/ui-state';

export type PsdWriteOrderPixel = {
  readonly kind: 'pixel';
  readonly mirrorId: string;
  readonly name: string;
  readonly opacity: number;
  readonly blendMode: string;
  readonly visible: boolean;
  readonly clipping: boolean;
};

export type PsdWriteOrderGroupMarker = {
  readonly kind: 'groupMarker';
  /** 1 open folder, 2 closed folder, 3 bounding divider. */
  readonly sectionDivider: 1 | 2 | 3;
  readonly name: string;
  readonly opacity: number;
  readonly blendMode: string;
  readonly visible: boolean;
};

export type PsdWriteOrderEntry = PsdWriteOrderPixel | PsdWriteOrderGroupMarker;

function isPaintLayer(L: MirrorLayer): boolean {
  return (
    L.kind === 'pixel' ||
    L.kind === 'smartObject' ||
    L.kind === 'type' ||
    L.kind === 'shape' ||
    L.kind === 'fill' ||
    L.kind === 'adjustment'
  );
}

/**
 * Bottom-first PSD layer stack: for each group emit divider → children → open/closed marker.
 */
export function flattenMirrorToPsdWriteOrder(
  doc: DocumentMirror,
): PsdWriteOrderEntry[] {
  const out: PsdWriteOrderEntry[] = [];

  const walk = (ids: readonly string[]): void => {
    for (const id of ids) {
      const L = doc.layers[id];
      if (!L) continue;
      if (L.kind === 'group') {
        out.push({
          kind: 'groupMarker',
          sectionDivider: 3,
          name: '</Layer group>',
          opacity: 255,
          blendMode: 'norm',
          visible: true,
        });
        walk(L.children ?? []);
        // Mirror does not track open/closed yet — default open (1).
        out.push({
          kind: 'groupMarker',
          sectionDivider: 1,
          name: L.name.slice(0, 255) || 'Group',
          opacity: L.opacity,
          blendMode: (L.blendMode + '    ').slice(0, 4),
          visible: L.visible,
        });
      } else if (isPaintLayer(L)) {
        out.push({
          kind: 'pixel',
          mirrorId: id,
          name: L.name.slice(0, 255) || 'Layer',
          opacity: L.opacity,
          blendMode: (L.blendMode + '    ').slice(0, 4),
          visible: L.visible,
          clipping: L.clipping,
        });
      }
    }
  };

  walk(doc.roots);
  return out;
}

/** Pixel mirror ids in write order (same as collectMirrorPixelIds when trees match). */
export function pixelIdsFromWriteOrder(
  entries: readonly PsdWriteOrderEntry[],
): string[] {
  return entries
    .filter((e): e is PsdWriteOrderPixel => e.kind === 'pixel')
    .map((e) => e.mirrorId);
}
