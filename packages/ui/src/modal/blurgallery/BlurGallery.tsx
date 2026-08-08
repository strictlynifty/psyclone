/**
 * Blur Gallery modal — **P6-17**.
 * Kind → paint-host filter names that route to core `blur_gallery` kernels
 * (field/iris/tilt/spin) or path-blur motion stand-in.
 */

import type { ReactNode } from 'react';

import { t } from '../../i18n/index.js';

export type BlurGalleryKind = 'field' | 'iris' | 'tiltShift' | 'path' | 'spin';

export type BlurGalleryPaintFilter =
  | 'fieldBlur'
  | 'irisBlur'
  | 'tiltShift'
  | 'pathBlur'
  | 'spinBlur';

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
export function blurGalleryToPaintFilter(kind: BlurGalleryKind): BlurGalleryPaintFilter {
  switch (kind) {
    case 'field':
      return 'fieldBlur';
    case 'iris':
      return 'irisBlur';
    case 'tiltShift':
      return 'tiltShift';
    case 'path':
      return 'pathBlur';
    case 'spin':
      return 'spinBlur';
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
      aria-label={t('dialog.blurGallery')}
      data-testid="blur-gallery"
      className="psy-blur-gallery"
    >
      <header>
        <strong>{t('dialog.blurGallery')}</strong>
        <span role="note" data-testid="blur-gallery-map">
          → {blurGalleryToPaintFilter(p.kind)}
        </span>
      </header>
      <nav aria-label={t('blurGallery.typesAria')}>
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
        {t('blurGallery.radius')}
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
          {t('common.cancel')}
        </button>
        <button type="button" data-testid="blur-gallery-ok" onClick={p.onOk}>
          {t('common.ok')}
        </button>
      </footer>
    </div>
  );
}
