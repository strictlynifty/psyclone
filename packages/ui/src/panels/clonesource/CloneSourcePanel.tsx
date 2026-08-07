/**
 * Clone Source panel — **P4-24**.
 */

import type { ReactNode } from 'react';

export interface CloneSource {
  readonly id: string;
  readonly label: string;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly showOverlay: boolean;
}

export interface CloneSourcePanelProps {
  sources: readonly CloneSource[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onToggleOverlay: (id: string) => void;
}

export function CloneSourcePanel({
  sources,
  activeId,
  onSelect,
  onToggleOverlay,
}: CloneSourcePanelProps): ReactNode {
  return (
    <div className="psy-clone-source" data-testid="clone-source-panel">
      <div style={{ fontSize: 12, opacity: 0.7, marginBottom: 6 }}>Clone Source</div>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {sources.map((s) => (
          <li key={s.id}>
            <button
              type="button"
              data-active={s.id === activeId ? '1' : '0'}
              onClick={() => onSelect(s.id)}
              style={{
                width: '100%',
                textAlign: 'left',
                background: s.id === activeId ? '#3a3a3a' : 'transparent',
                border: 'none',
                color: 'inherit',
                padding: '4px 6px',
                cursor: 'pointer',
              }}
            >
              {s.label} ({s.offsetX},{s.offsetY})
            </button>
            <label style={{ fontSize: 11 }}>
              <input
                type="checkbox"
                checked={s.showOverlay}
                onChange={() => onToggleOverlay(s.id)}
              />{' '}
              Overlay
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}