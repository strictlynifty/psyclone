/**
 * Image Processor — **P6-04** (batch sibling).
 */

import type { ReactNode } from 'react';

import { t } from '../i18n/index.js';

export interface ImageProcessorProps {
  open: boolean;
  sourceFolder: string;
  saveAsJpeg: boolean;
  jpegQuality: number;
  onSource: (p: string) => void;
  onJpeg: (v: boolean) => void;
  onQuality: (q: number) => void;
  onRun: () => void;
  onCancel: () => void;
  status?: string;
}

export function ImageProcessorDialog(p: ImageProcessorProps): ReactNode {
  if (!p.open) return null;
  return (
    <div
      role="dialog"
      data-testid="image-processor"
      aria-label={t('dialog.imageProcessor')}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 80,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0,0,0,0.45)',
      }}
    >
      <div
        style={{
          background: 'var(--psy-panel-bg, #2a2a2a)',
          padding: 16,
          minWidth: 360,
          borderRadius: 6,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <h2>{t('dialog.imageProcessor')}</h2>
        <label className="psy-prefs-row">
          {t('ip.sourceFolder')}
          <input
            value={p.sourceFolder}
            onChange={(e) => p.onSource(e.target.value)}
            data-testid="ip-source"
          />
        </label>
        <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <input
            type="checkbox"
            checked={p.saveAsJpeg}
            onChange={(e) => p.onJpeg(e.target.checked)}
          />
          {t('ip.saveAsJpeg')}
        </label>
        <label className="psy-prefs-row">
          {t('ip.quality')}
          <input
            type="range"
            min={1}
            max={12}
            value={p.jpegQuality}
            onChange={(e) => p.onQuality(Number(e.target.value))}
            data-testid="ip-quality"
          />
          <span>{p.jpegQuality}</span>
        </label>
        {p.status ? (
          <p role="status" style={{ fontSize: 12, opacity: 0.85 }}>
            {p.status}
          </p>
        ) : null}
        <footer style={{ display: 'flex', gap: 8, marginTop: 8 }}>
          <button type="button" onClick={p.onCancel}>
            {t('common.cancel')}
          </button>
          <button type="button" data-testid="ip-run" onClick={p.onRun}>
            {t('common.run')}
          </button>
        </footer>
      </div>
    </div>
  );
}
