/**
 * Blur Gallery modal — **P6-17**.
 * Kind → paint-host filter map (box/radial/gaussian/motion). Full iris/tilt
 * mesh kernels live in core `blur_gallery.rs`; host maps until ApplyPaintFilter
 * gains dedicated ids.
 */

import type { ReactNode } from 'react';

export type BlurGalleryKind = 'field' | 'iris' | 'tiltShift' | 'path' | 'spin';

export interface BlurGalleryProps {
  open: boolean;
  kind: BlurGalleryKind;
  blurRadius: number;
  onKind: (k: BlurGalleryKind) => void;
  onBlurRadius: (n: number) => void;
  onOk: () => void;
  onCancel: () => void;
}

const KINDS: readonly BlurGalleryKind[] = ['field', 'iris', 'tiltShift', 'path', 'spin'];

/** Map gallery kind to paint filter name accepted by `coreApplyPaintFilter`. */
export function blurGalleryToPaintFilter(
  kind: BlurGalleryKind,
): 'boxBlur' | 'radialBlur' | 'gaussianBlur' | 'motionBlur' {
  switch (kind) {
    case 'field':
      return 'boxBlur';
    case 'iris':
      return 'radialBlur';
    case 'tiltShift':
    case 'path':
      return 'gaussianBlur';
    case 'spin':
      return 'motionBlur';
    default: {
      const _e: never = kind;
      return _e;
    }
  }
}

export function BlurGalleryWorkspace(p: BlurGalleryProps): ReactNode {
  if (!p.open) return null;
  return (
    <div
      role="dialog"
      aria-label="Blur Gallery"
      data-testid="blur-gallery"
      className="psy-blur-gallery"
    >
      <header>
        <strong>Blur Gallery</strong>
        <span role="note" data-testid="blur-gallery-map">
          → {blurGalleryToPaintFilter(p.kind)}
        </span>
      </header>
      <nav aria-label="Blur types">
        {KINDS.map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={p.kind === k}
            data-testid={`blur-gallery-kind-${k}`}
            style={{ minHeight: 44 }}
            onClick={() => p.onKind(k)}
          >
            {k}
          </button>
        ))}
      </nav>
      <label>
        Blur radius
        <input
          type="range"
          min={0}
          max={64}
          value={p.blurRadius}
          data-testid="blur-gallery-radius"
          onChange={(e) => p.onBlurRadius(Number(e.target.value))}
        />
      </label>
      <footer>
        <button type="button" data-testid="blur-gallery-cancel" onClick={p.onCancel}>
          Cancel
        </button>
        <button type="button" data-testid="blur-gallery-ok" onClick={p.onOk}>
          OK
        </button>
      </footer>
    </div>
  );
}
