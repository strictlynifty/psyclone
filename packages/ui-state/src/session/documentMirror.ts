/**
 * Document mirror — UI read-model of the layer tree (**P2-02**).
 *
 * ADR-016 / Rule 2: **no pixels, no ArrayBuffer, no core handles**. Only
 * structure and property fields for panels.
 */

export type MirrorLayerId = string;

export interface MirrorLayer {
  readonly id: MirrorLayerId;
  readonly name: string;
  readonly visible: boolean;
  readonly locked: boolean;
  readonly kind: 'pixel' | 'group' | 'adjustment' | 'fill';
  readonly opacity: number;
  readonly blendMode: string;
  readonly clipping: boolean;
  readonly children?: readonly MirrorLayerId[];
  readonly parent: MirrorLayerId | null;
  /** Colour label 0–7 (PSD style). */
  readonly colorLabel: number;
}

export interface DocumentMirror {
  readonly documentId: string | null;
  readonly title: string;
  readonly width: number;
  readonly height: number;
  readonly roots: readonly MirrorLayerId[];
  readonly layers: Readonly<Record<MirrorLayerId, MirrorLayer>>;
  readonly activeLayerId: MirrorLayerId | null;
  readonly revision: number;
}

export const EMPTY_MIRROR: DocumentMirror = {
  documentId: null,
  title: 'Untitled',
  width: 0,
  height: 0,
  roots: [],
  layers: {},
  activeLayerId: null,
  revision: 0,
};

/** Demo document for shell development before core wire-up. */
export function demoMirror(): DocumentMirror {
  const bg: MirrorLayer = {
    id: 'L-bg',
    name: 'Background',
    visible: true,
    locked: true,
    kind: 'pixel',
    opacity: 255,
    blendMode: 'norm',
    clipping: false,
    parent: null,
    colorLabel: 0,
  };
  const sky: MirrorLayer = {
    id: 'L-sky',
    name: 'Sky',
    visible: true,
    locked: false,
    kind: 'pixel',
    opacity: 255,
    blendMode: 'norm',
    clipping: false,
    parent: null,
    colorLabel: 0,
  };
  return {
    documentId: 'demo',
    title: 'Untitled-1',
    width: 1920,
    height: 1080,
    roots: ['L-bg', 'L-sky'],
    layers: { 'L-bg': bg, 'L-sky': sky },
    activeLayerId: 'L-sky',
    revision: 1,
  };
}