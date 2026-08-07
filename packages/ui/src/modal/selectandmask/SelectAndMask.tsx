/**
 * Select and Mask workspace — **P4-19**.
 * Host wires core `refine_edge_pipeline` / decontaminate via props callbacks.
 * React owns UI only — zero pixels in React state (Rule 2).
 */

import type { ReactNode } from 'react';

export type SamTool = 'brush' | 'refine' | 'quick' | 'hand' | 'object';

export interface SamSettings {
  /** Grow unknown band (px). */
  readonly growRadius: number;
  /** Local sample window for closed-form alpha. */
  readonly sampleWindow: number;
  /** Feather radius on refined alpha. */
  readonly featherRadius: number;
  /** Decontaminate strength 0..1. */
  readonly decontaminateStrength: number;
  /** Show original / on white / on black / black & white. */
  readonly viewMode: 'onion' | 'onWhite' | 'onBlack' | 'bw' | 'overlay';
}

export const DEFAULT_SAM_SETTINGS: SamSettings = {
  growRadius: 1,
  sampleWindow: 4,
  featherRadius: 1,
  decontaminateStrength: 0.5,
  viewMode: 'onion',
};

export interface SelectAndMaskProps {
  open: boolean;
  tool: SamTool;
  settings: SamSettings;
  onTool: (t: SamTool) => void;
  onSettings: (patch: Partial<SamSettings>) => void;
  /** Host runs core decontaminate on selection pixels — not in React. */
  onDecontaminate: () => void;
  /** Host runs refine_edge_pipeline. */
  onRefine: () => void;
  onOk: () => void;
  onCancel: () => void;
}

const TOOLS: readonly SamTool[] = ['brush', 'refine', 'quick', 'object', 'hand'];

export function SelectAndMaskWorkspace({
  open,
  tool,
  settings,
  onTool,
  onSettings,
  onDecontaminate,
  onRefine,
  onOk,
  onCancel,
}: SelectAndMaskProps): ReactNode {
  if (!open) return null;
  return (
    <div role="dialog" data-testid="select-and-mask" aria-label="Select and Mask" className="sam-workspace">
      <header>
        <strong>Select and Mask</strong>
        <span data-testid="sam-view">{settings.viewMode}</span>
      </header>
      <nav aria-label="Select and Mask tools">
        {TOOLS.map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={tool === t}
            data-testid={`sam-tool-${t}`}
            onClick={() => onTool(t)}
          >
            {t}
          </button>
        ))}
      </nav>
      <section aria-label="Refine edge" data-testid="sam-settings">
        <label>
          Grow
          <input
            type="range"
            min={0}
            max={20}
            value={settings.growRadius}
            onChange={(e) => onSettings({ growRadius: Number(e.target.value) })}
          />
        </label>
        <label>
          Sample
          <input
            type="range"
            min={1}
            max={32}
            value={settings.sampleWindow}
            onChange={(e) => onSettings({ sampleWindow: Number(e.target.value) })}
          />
        </label>
        <label>
          Feather
          <input
            type="range"
            min={0}
            max={32}
            value={settings.featherRadius}
            onChange={(e) => onSettings({ featherRadius: Number(e.target.value) })}
          />
        </label>
        <label>
          Decontaminate
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(settings.decontaminateStrength * 100)}
            onChange={(e) =>
              onSettings({ decontaminateStrength: Number(e.target.value) / 100 })
            }
          />
        </label>
        <label>
          View
          <select
            value={settings.viewMode}
            onChange={(e) =>
              onSettings({ viewMode: e.target.value as SamSettings['viewMode'] })
            }
          >
            <option value="onion">Onion skin</option>
            <option value="onWhite">On white</option>
            <option value="onBlack">On black</option>
            <option value="bw">Black &amp; white</option>
            <option value="overlay">Overlay</option>
          </select>
        </label>
      </section>
      <div className="sam-actions">
        <button type="button" data-testid="sam-refine" onClick={onRefine}>
          Refine Edge
        </button>
        <button type="button" data-testid="sam-decon" onClick={onDecontaminate}>
          Decontaminate Colours
        </button>
      </div>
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
