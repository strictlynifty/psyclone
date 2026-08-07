/**
 * Liquify modal — **P6-16** UI. Host runs WarpMesh in core; React has no pixels.
 */

import type { ReactNode } from 'react';

export type LiquifyTool =
  | 'forwardWarp'
  | 'reconstruct'
  | 'smooth'
  | 'twirlCw'
  | 'twirlCcw'
  | 'pucker'
  | 'bloat'
  | 'pushLeft';

export interface LiquifyProps {
  open: boolean;
  tool: LiquifyTool;
  size: number;
  density: number;
  pressure: number;
  onTool: (t: LiquifyTool) => void;
  onSize: (n: number) => void;
  onDensity: (n: number) => void;
  onPressure: (n: number) => void;
  onOk: () => void;
  onCancel: () => void;
  onReconstructAll: () => void;
}

const TOOLS: readonly LiquifyTool[] = [
  'forwardWarp',
  'reconstruct',
  'smooth',
  'twirlCw',
  'twirlCcw',
  'pucker',
  'bloat',
  'pushLeft',
];

export function LiquifyWorkspace(p: LiquifyProps): ReactNode {
  if (!p.open) return null;
  return (
    <div role="dialog" aria-label="Liquify" data-testid="liquify-workspace">
      <header>
        <strong>Liquify</strong>
        <span role="note">No Face tool</span>
      </header>
      <nav aria-label="Liquify tools">
        {TOOLS.map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={p.tool === t}
            style={{ minWidth: 44, minHeight: 44 }}
            onClick={() => p.onTool(t)}
          >
            {t}
          </button>
        ))}
      </nav>
      <label>
        Size
        <input
          type="range"
          min={1}
          max={500}
          value={p.size}
          onChange={(e) => p.onSize(Number(e.target.value))}
        />
      </label>
      <label>
        Density
        <input
          type="range"
          min={0}
          max={100}
          value={p.density}
          onChange={(e) => p.onDensity(Number(e.target.value))}
        />
      </label>
      <label>
        Pressure
        <input
          type="range"
          min={0}
          max={100}
          value={p.pressure}
          onChange={(e) => p.onPressure(Number(e.target.value))}
        />
      </label>
      <button type="button" onClick={p.onReconstructAll}>
        Reconstruct All
      </button>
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
