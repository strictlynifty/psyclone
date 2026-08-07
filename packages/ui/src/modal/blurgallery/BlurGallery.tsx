/**
 * Blur Gallery modal — **P6-17**.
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

export function BlurGalleryWorkspace(p: BlurGalleryProps): ReactNode {
  if (!p.open) return null;
  return (
    <div role="dialog" aria-label="Blur Gallery" data-testid="blur-gallery">
      <header>
        <strong>Blur Gallery</strong>
      </header>
      <nav aria-label="Blur types">
        {KINDS.map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={p.kind === k}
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
          onChange={(e) => p.onBlurRadius(Number(e.target.value))}
        />
      </label>
      <footer>
        <button type="button" onClick={p.onCancel}>
          Cancel
        </button>
        <button type="button" onClick={p.onOk}>
          OK
        </button>
      </footer>
    </div>
  );
}
