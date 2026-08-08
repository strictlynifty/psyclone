/**
 * Batch dialog — **P6-03**.
 * Chrome only until a handler is provided (Rule 2: no pixels).
 */

import type { ReactNode } from 'react';

import { t } from '../i18n/index.js';

export interface BatchProps {
  open: boolean;
  sourceFolder: string;
  destFolder: string;
  actionName: string;
  fileNameTemplate: string;
  onSource: (p: string) => void;
  onDest: (p: string) => void;
  onAction: (a: string) => void;
  onTemplate: (t: string) => void;
  onRun: () => void;
  onCancel: () => void;
  /** Optional progress line. */
  status?: string;
}

export function BatchDialog(p: BatchProps): ReactNode {
  if (!p.open) return null;
  return (
    <div
      role="dialog"
      data-testid="batch-dialog"
      aria-label={t('dialog.batch')}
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
        <h2>Batch</h2>
        <label className="psy-prefs-row">
          Source
          <input
            value={p.sourceFolder}
            onChange={(e) => p.onSource(e.target.value)}
            data-testid="batch-source"
          />
        </label>
        <label className="psy-prefs-row">
          Destination
          <input
            value={p.destFolder}
            onChange={(e) => p.onDest(e.target.value)}
            data-testid="batch-dest"
          />
        </label>
        <label className="psy-prefs-row">
          Action
          <input
            value={p.actionName}
            onChange={(e) => p.onAction(e.target.value)}
            data-testid="batch-action"
          />
        </label>
        <label className="psy-prefs-row">
          File naming
          <input
            value={p.fileNameTemplate}
            onChange={(e) => p.onTemplate(e.target.value)}
            data-testid="batch-template"
          />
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
          <button type="button" data-testid="batch-run" onClick={p.onRun}>
            Run
          </button>
        </footer>
      </div>
    </div>
  );
}
