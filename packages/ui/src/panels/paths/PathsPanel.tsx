/**
 * Paths panel scaffold — **P3-14** UI half.
 * Mockup-aligned chrome (no inline hex).
 */

import type { ReactNode } from 'react';

export interface PathListItem {
  id: string;
  name: string;
  visible: boolean;
}

export interface PathsPanelProps {
  paths: PathListItem[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onMakeWorkPath?: () => void;
  onPathToSelection?: () => void;
  onSelectionToPath?: () => void;
}

export function PathsPanel({
  paths,
  activeId,
  onSelect,
  onMakeWorkPath,
  onPathToSelection,
  onSelectionToPath,
}: PathsPanelProps): ReactNode {
  return (
    <div className="psy-paths-panel" data-testid="paths-panel">
      <div className="psy-paths-actions">
        <button type="button" onClick={onMakeWorkPath}>
          Work Path
        </button>
        <button type="button" onClick={onPathToSelection}>
          Path → Sel
        </button>
        <button type="button" onClick={onSelectionToPath}>
          Sel → Path
        </button>
      </div>
      <ul className="psy-paths-list" role="listbox" aria-label="Paths">
        {paths.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              className={
                p.id === activeId
                  ? 'psy-path-row psy-path-row-active'
                  : 'psy-path-row'
              }
              style={{ opacity: p.visible ? 1 : 0.5 }}
              onClick={() => onSelect(p.id)}
            >
              {p.name}
            </button>
          </li>
        ))}
      </ul>
      {paths.length === 0 ? (
        <p className="psy-panel-hint">
          No paths yet — use the Pen tool (click-drag Bézier, Enter to close) or
          Work Path / Sel → Path above.
        </p>
      ) : null}
    </div>
  );
}
