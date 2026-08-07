/**
 * History panel — paint undo stack feedback (labels only; Rule 2).
 * Full op log is P1-21; shell uses UndoPaint snapshots.
 * Chrome aligned with mockup tokens.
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
      <p className="psy-panel-hint">
        Undo/Redo restores paint tiles only (Ctrl+Z / Ctrl+Shift+Z). Does not
        rewrite layer names, blend modes, or structure. Empty stack: status only.
        Last status:
      </p>
      <div data-testid="history-status" className="psy-history-status">
        {msg || '—'}
      </div>
      <div className="psy-history-actions">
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
