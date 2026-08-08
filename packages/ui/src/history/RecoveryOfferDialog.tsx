/**
 * Boot recovery offer — **P3-26**. Chrome only; restore is a command.
 */

import type { ReactNode } from 'react';

import { t } from '../i18n/index.js';

import type { RecoveryOffer } from './recoveryOffer.js';

export interface RecoveryOfferDialogProps {
  offer: Extract<RecoveryOffer, { kind: 'offer' }>;
  onRestore: () => void;
  onDismiss: () => void;
}

export function RecoveryOfferDialog({
  offer,
  onRestore,
  onDismiss,
}: RecoveryOfferDialogProps): ReactNode {
  return (
    <div
      role="dialog"
      aria-label={offer.title}
      data-testid="recovery-offer-dialog"
      style={{
        position: 'fixed',
        inset: 0,
        display: 'grid',
        placeItems: 'center',
        background: 'rgba(0,0,0,0.45)',
        zIndex: 2000,
      }}
    >
      <div
        style={{
          width: 420,
          maxWidth: '92vw',
          background: 'var(--psy-panel-bg, #2a2a2a)',
          color: 'var(--psy-fg, #eee)',
          borderRadius: 8,
          padding: 16,
          boxShadow: '0 8px 32px rgba(0,0,0,0.4)',
        }}
      >
        <h2 style={{ margin: '0 0 8px', fontSize: 16 }}>{offer.title}</h2>
        <p style={{ margin: '0 0 12px', fontSize: 13, lineHeight: 1.45, opacity: 0.9 }}>
          {offer.body}
        </p>
        {offer.plan.kind === 'restoreCheckpoint' &&
        offer.plan.labelsAfterCheckpoint.length > 0 ? (
          <p
            data-testid="recovery-post-labels"
            style={{ fontSize: 12, opacity: 0.7, marginBottom: 12 }}
          >
            {t('recovery.afterCheckpoint')}:{' '}
            {offer.plan.labelsAfterCheckpoint.slice(0, 6).join(' · ')}
            {offer.plan.labelsAfterCheckpoint.length > 6 ? '…' : ''}
          </p>
        ) : null}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" data-testid="recovery-dismiss" onClick={onDismiss}>
            {t('recovery.dismiss')}
          </button>
          <button
            type="button"
            data-testid="recovery-restore"
            disabled={!offer.canRestorePixels}
            onClick={onRestore}
            style={{ fontWeight: 600 }}
          >
            {offer.canRestorePixels
              ? t('recovery.restore')
              : t('recovery.noCheckpoint')}
          </button>
        </div>
      </div>
    </div>
  );
}
