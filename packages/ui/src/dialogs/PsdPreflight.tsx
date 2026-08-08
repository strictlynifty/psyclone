/**
 * PSD export preflight — **P4-04**, `07` section 1.5.
 * Lists invalidation messages from the data table (edit kinds).
 */

import type { ReactNode } from 'react';

import { t } from '../i18n/index.js';

export type PreflightEditKind =
  | 'pixelPaint'
  | 'layerStructure'
  | 'blendParams'
  | 'typeEdit'
  | 'vectorEdit'
  | 'smartObjectReplace'
  | 'colourProfile';

/** Message catalog keys — keep English meanings aligned with core invalidation_table. */
const TABLE_KEYS: Record<PreflightEditKind, string> = {
  pixelPaint: 'preflight.msg.pixelPaint',
  layerStructure: 'preflight.msg.layerStructure',
  blendParams: 'preflight.msg.blendParams',
  typeEdit: 'preflight.msg.typeEdit',
  vectorEdit: 'preflight.msg.vectorEdit',
  smartObjectReplace: 'preflight.msg.smartObjectReplace',
  colourProfile: 'preflight.msg.colourProfile',
};

/** English fallbacks used by pure tests / when locale keys missing. */
const TABLE_EN: Record<PreflightEditKind, string> = {
  pixelPaint:
    "Pixel edits invalidate the Photoshop composite and this layer's stored channel data.",
  layerStructure: 'Structural layer changes may drop unmodelled layer metadata.',
  blendParams: 'Blend/opacity changes invalidate the stored composite.',
  typeEdit: 'Type edits invalidate EngineData; Photoshop will re-render text.',
  vectorEdit: 'Vector path edits invalidate vector mask payloads.',
  smartObjectReplace: 'Replacing smart-object content invalidates smart filters.',
  colourProfile: 'Profile convert invalidates proofing setup and composite.',
};

export function preflightMessages(edits: readonly PreflightEditKind[]): string[] {
  const set = new Set<string>();
  for (const e of edits) {
    const key = TABLE_KEYS[e];
    const m = key ? t(key) : undefined;
    // Adversarial: if t() returns the key itself, fall back to English.
    const text =
      m && m !== key ? m : TABLE_EN[e];
    if (text) set.add(text);
  }
  return [...set].sort();
}

export interface PsdPreflightProps {
  open: boolean;
  edits: readonly PreflightEditKind[];
  onCancel: () => void;
  onContinue: () => void;
}

export function PsdPreflight({ open, edits, onCancel, onContinue }: PsdPreflightProps): ReactNode {
  if (!open) return null;
  const messages = preflightMessages(edits);
  return (
    <div
      role="dialog"
      aria-label={t('dialog.psdPreflight')}
      data-testid="psd-preflight"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.45)',
        display: 'grid',
        placeItems: 'center',
        zIndex: 2000,
      }}
    >
      <div
        style={{
          width: 440,
          maxWidth: '90vw',
          background: 'var(--psy-bg-panel, #2a2a2a)',
          color: 'var(--psy-fg, #eee)',
          borderRadius: 8,
          padding: 16,
        }}
      >
        <h2 style={{ margin: '0 0 8px', fontSize: 16 }}>{t('preflight.title')}</h2>
        <p style={{ fontSize: 12, opacity: 0.8 }}>{t('preflight.intro')}</p>
        {messages.length === 0 ? (
          <p data-testid="preflight-clean">{t('preflight.clean')}</p>
        ) : (
          <ul data-testid="preflight-list" style={{ fontSize: 12, paddingLeft: 18 }}>
            {messages.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        )}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
          <button type="button" onClick={onCancel}>
            {t('common.cancel')}
          </button>
          <button type="button" data-testid="preflight-continue" onClick={onContinue}>
            {t('preflight.exportAnyway')}
          </button>
        </div>
      </div>
    </div>
  );
}