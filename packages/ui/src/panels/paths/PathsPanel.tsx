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
  onStrokePath?: () => void;
  /** P3-14: work path → active layer user mask. */
  onWorkPathAsLayerMask?: () => void;
  /** Save committed path into named library. */
  onSaveNamedPath?: () => void;
  /** Stash current closed path as operand A for booleans. */
  onStashPathA?: () => void;
  /** Boolean op: combine | subtract | intersect | exclude with stashed A vs current. */
  onPathBoolean?: (op: 'combine' | 'subtract' | 'intersect' | 'exclude') => void;
}

export function PathsPanel({
  paths,
  activeId,
  onSelect,
  onMakeWorkPath,
  onPathToSelection,
  onSelectionToPath,
  onStrokePath,
  onWorkPathAsLayerMask,
  onSaveNamedPath,
  onStashPathA,
  onPathBoolean,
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
        <button type="button" data-testid="path-stroke" onClick={onStrokePath}>
          Stroke
        </button>
        <button
          type="button"
          data-testid="path-as-layer-mask"
          title="Work path as vector layer mask (retains path)"
          onClick={onWorkPathAsLayerMask}
        >
          Path → Mask
        </button>
        <button
          type="button"
          data-testid="path-save-named"
          title="Save closed path to named list"
          onClick={onSaveNamedPath}
        >
          Save Path
        </button>
        <button type="button" data-testid="path-stash-a" onClick={onStashPathA}>
          Stash A
        </button>
        <button
          type="button"
          data-testid="path-bool-combine"
          onClick={() => onPathBoolean?.('combine')}
        >
          Union
        </button>
        <button
          type="button"
          data-testid="path-bool-sub"
          onClick={() => onPathBoolean?.('subtract')}
        >
          Subtract
        </button>
        <button
          type="button"
          data-testid="path-bool-int"
          onClick={() => onPathBoolean?.('intersect')}
        >
          Intersect
        </button>
        <button
          type="button"
          data-testid="path-bool-exclude"
          onClick={() => onPathBoolean?.('exclude')}
        >
          Exclude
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
          Pen close path · Stash A · draw second path · Union/Subtract/Intersect ·
          Stroke FG · Ctrl+T Free Transform.
        </p>
      ) : null}
    </div>
  );
}
