/**
 * Layer Comps panel — **P6-14** UI half.
 * Core pairing: resource 1065 + per-layer cmls must both write.
 */

import type { ReactNode } from 'react';

export interface CompRow {
  readonly id: number;
  readonly name: string;
  readonly visibility: boolean;
  readonly position: boolean;
  readonly appearance: boolean;
}

export interface CompsPanelProps {
  comps: readonly CompRow[];
  lastApplied: number | null;
  onApply: (id: number) => void;
  onNew: (name: string) => void;
  onUpdate: (id: number) => void;
  onDelete: (id: number) => void;
}

export function CompsPanel({
  comps,
  lastApplied,
  onApply,
  onNew,
  onUpdate,
  onDelete,
}: CompsPanelProps): ReactNode {
  return (
    <div data-testid="comps-panel" role="region" aria-label="Layer Comps">
      <header>
        <button type="button" onClick={() => onNew(`Comp ${comps.length + 1}`)}>
          New Comp
        </button>
      </header>
      <ul>
        {comps.map((c) => (
          <li key={c.id} aria-current={lastApplied === c.id ? 'true' : undefined}>
            <button type="button" onClick={() => onApply(c.id)}>
              {c.name}
            </button>
            <span aria-hidden="true">
              {c.visibility ? 'V' : ''}
              {c.position ? 'P' : ''}
              {c.appearance ? 'A' : ''}
            </span>
            <button type="button" aria-label={`Update ${c.name}`} onClick={() => onUpdate(c.id)}>
              Update
            </button>
            <button type="button" aria-label={`Delete ${c.name}`} onClick={() => onDelete(c.id)}>
              Delete
            </button>
          </li>
        ))}
      </ul>
      <p role="note">
        Export writes image resource 1065 and per-layer cmls together; one without the other
        is a defect.
      </p>
    </div>
  );
}
