/**
 * Batch dialog — **P6-03**.
 */
import type { ReactNode } from 'react';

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
}

export function BatchDialog(p: BatchProps): ReactNode {
  if (!p.open) return null;
  return (
    <div role="dialog" data-testid="batch-dialog" aria-label="Batch">
      <label>
        Source
        <input value={p.sourceFolder} onChange={(e) => p.onSource(e.target.value)} />
      </label>
      <label>
        Destination
        <input value={p.destFolder} onChange={(e) => p.onDest(e.target.value)} />
      </label>
      <label>
        Action
        <input value={p.actionName} onChange={(e) => p.onAction(e.target.value)} />
      </label>
      <label>
        File naming
        <input value={p.fileNameTemplate} onChange={(e) => p.onTemplate(e.target.value)} />
      </label>
      <button type="button" onClick={p.onCancel}>Cancel</button>
      <button type="button" onClick={p.onRun}>Run</button>
    </div>
  );
}
