/**
 * History panel — paint undo stack feedback (labels only; Rule 2).
 * Full op log is P1-21; shell uses UndoPaint snapshots.
 */

import type { ReactNode } from 'react';

import { asCommandId, runCommand, useSessionStore } from '@psyclone/ui-state';

export function HistoryPanel(): ReactNode {
  const msg = useSessionStore((s) => s.statusMessage);
  return (
    <div className="psy-history-panel" data-testid="history-panel">
      <div className="psy-layers-header">
        <span>History</span>
      </div>
      <p style={{ fontSize: 11, opacity: 0.8, padding: '4px 8px', margin: 0 }}>
        Paint undo uses core workspace snapshots (Ctrl+Z / Ctrl+Shift+Z). Last status:
      </p>
      <div
        data-testid="history-status"
        style={{ fontSize: 12, padding: '4px 8px', wordBreak: 'break-word' }}
      >
        {msg || '—'}
      </div>
      <div style={{ display: 'flex', gap: 6, padding: 8 }}>
        <button
          type="button"
          data-testid="history-undo"
          onClick={() => {
            void runCommand(asCommandId('edit.undo'));
          }}
        >
          Undo
        </button>
        <button
          type="button"
          data-testid="history-redo"
          onClick={() => {
            void runCommand(asCommandId('edit.redo'));
          }}
        >
          Redo
        </button>
      </div>
    </div>
  );
}
