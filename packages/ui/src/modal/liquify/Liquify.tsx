/**
 * Liquify modal — **P6-16** UI. Mesh/dabs in session module; React holds no pixels.
 * Dab pad is a hit target only (coordinates → liquifySession).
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
  /** Document size for mapping pad → doc space. */
  docW: number;
  docH: number;
  hasDisplacement: boolean;
  onTool: (t: LiquifyTool) => void;
  onSize: (n: number) => void;
  onDensity: (n: number) => void;
  onPressure: (n: number) => void;
  /** Document-space dab (from pad hit). */
  onDab: (docX: number, docY: number) => void;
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
  const padPointer = (clientX: number, clientY: number, el: HTMLElement): void => {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1 || p.docW < 1 || p.docH < 1) return;
    const u = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
    const v = Math.min(1, Math.max(0, (clientY - r.top) / r.height));
    p.onDab(u * p.docW, v * p.docH);
  };
  return (
    <div
      role="dialog"
      aria-label="Liquify"
      data-testid="liquify-workspace"
      className="psy-liquify-workspace"
    >
      <header>
        <strong>Liquify</strong>
        <span role="note">No Face tool</span>
        {p.hasDisplacement ? (
          <span data-testid="liquify-has-mesh">mesh dirty</span>
        ) : (
          <span data-testid="liquify-mesh-clean">identity mesh</span>
        )}
      </header>
      <nav aria-label="Liquify tools">
        {TOOLS.map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={p.tool === t}
            data-testid={`liquify-tool-${t}`}
            style={{ minWidth: 44, minHeight: 44 }}
            onClick={() => p.onTool(t)}
          >
            {t}
          </button>
        ))}
      </nav>
      <div
        className="psy-liquify-pad"
        data-testid="liquify-pad"
        role="application"
        aria-label="Liquify brush pad"
        onPointerDown={(e) => {
          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
          padPointer(e.clientX, e.clientY, e.currentTarget);
        }}
        onPointerMove={(e) => {
          if (e.buttons === 0) return;
          padPointer(e.clientX, e.clientY, e.currentTarget);
        }}
      />
      <label>
        Size
        <input
          type="range"
          min={1}
          max={500}
          value={p.size}
          data-testid="liquify-size"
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
          data-testid="liquify-density"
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
          data-testid="liquify-pressure"
          onChange={(e) => p.onPressure(Number(e.target.value))}
        />
      </label>
      <button type="button" data-testid="liquify-reconstruct" onClick={p.onReconstructAll}>
        Reconstruct All
      </button>
      <footer>
        <button type="button" data-testid="liquify-cancel" onClick={p.onCancel}>
          Cancel
        </button>
        <button type="button" data-testid="liquify-ok" onClick={p.onOk}>
          OK
        </button>
      </footer>
    </div>
  );
}
