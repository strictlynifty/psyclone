/**
 * Liquify modal — **P6-16** UI. Mesh/dabs in session module; React holds no pixels.
 * Dab pad is a hit target only (coordinates → liquifySession).
 */

import type { ReactNode } from 'react';

import { t as tr } from '../../i18n/index.js';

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
      aria-label={tr('dialog.liquify')}
      data-testid="liquify-workspace"
      className="psy-liquify-workspace"
    >
      <header>
        <strong>{tr('dialog.liquify')}</strong>
        <span role="note">{tr('liquify.noFace')}</span>
        {p.hasDisplacement ? (
          <span data-testid="liquify-has-mesh">{tr('liquify.meshDirty')}</span>
        ) : (
          <span data-testid="liquify-mesh-clean">{tr('liquify.meshClean')}</span>
        )}
      </header>
      <nav aria-label={tr('liquify.toolsAria')}>
        {TOOLS.map((tool) => (
          <button
            key={tool}
            type="button"
            aria-pressed={p.tool === tool}
            data-testid={`liquify-tool-${tool}`}
            style={{ minWidth: 44, minHeight: 44 }}
            onClick={() => p.onTool(tool)}
          >
            {tool}
          </button>
        ))}
      </nav>
      <div
        className="psy-liquify-pad"
        data-testid="liquify-pad"
        role="application"
        aria-label={tr('liquify.padAria')}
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
        {tr('liquify.size')}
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
        {tr('liquify.density')}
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
        {tr('liquify.pressure')}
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
        {tr('liquify.reconstructAll')}
      </button>
      <footer>
        <button type="button" data-testid="liquify-cancel" onClick={p.onCancel}>
          {tr('common.cancel')}
        </button>
        <button type="button" data-testid="liquify-ok" onClick={p.onOk}>
          {tr('common.ok')}
        </button>
      </footer>
    </div>
  );
}
