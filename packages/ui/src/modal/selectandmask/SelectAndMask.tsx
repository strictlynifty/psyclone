/**
 * Select and Mask workspace shell — **P4-19**.
 */

import type { ReactNode } from 'react';

export type SamTool = 'brush' | 'refine' | 'quick' | 'hand';

export interface SelectAndMaskProps {
  open: boolean;
  tool: SamTool;
  onTool: (t: SamTool) => void;
  onDecontaminate: () => void;
  onOk: () => void;
  onCancel: () => void;
}

export function SelectAndMaskWorkspace({
  open,
  tool,
  onTool,
  onDecontaminate,
  onOk,
  onCancel,
}: SelectAndMaskProps): ReactNode {
  if (!open) return null;
  return (
    <div role="dialog" data-testid="select-and-mask" aria-label="Select and Mask">
      <header>
        <strong>Select and Mask</strong>
      </header>
      <nav>
        {(['brush', 'refine', 'quick', 'hand'] as const).map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={tool === t}
            onClick={() => onTool(t)}
          >
            {t}
          </button>
        ))}
      </nav>
      <button type="button" onClick={onDecontaminate}>
        Decontaminate Colours
      </button>
      <footer>
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
        <button type="button" onClick={onOk}>
          OK
        </button>
      </footer>
    </div>
  );
}