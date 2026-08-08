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
  /** Fill closed work path with FG on active layer. */
  onFillPath?: () => void;
  /** P3-14: work path → active layer user mask. */
  onWorkPathAsLayerMask?: () => void;
  /** Save committed path into named library. */
  onSaveNamedPath?: () => void;
  /** Stash current closed path as operand A for booleans. */
  onStashPathA?: () => void;
  /** Stash the selected named library path as operand A. */
  onStashNamedAsA?: () => void;
  /** Load selected named path as work path. */
  onLoadNamedPath?: () => void;
  /** Delete selected named path from library. */
  onDeleteNamedPath?: () => void;
  /** Boolean op: combine | subtract | intersect | exclude with stashed A vs current. */
  onPathBoolean?: (op: 'combine' | 'subtract' | 'intersect' | 'exclude') => void;
  /** Status line for stash A readiness. */
  stashAReady?: boolean;
}

export function PathsPanel({
  paths,
  activeId,
  onSelect,
  onMakeWorkPath,
  onPathToSelection,
  onSelectionToPath,
  onStrokePath,
  onFillPath,
  onWorkPathAsLayerMask,
  onSaveNamedPath,
  onStashPathA,
  onStashNamedAsA,
  onLoadNamedPath,
  onDeleteNamedPath,
  onPathBoolean,
  stashAReady = false,
}: PathsPanelProps): ReactNode {
  return (
    <div className="psy-paths-panel" data-testid="paths-panel">
      <p
        className="psy-panel-hint"
        data-testid="path-stash-status"
        style={{ fontSize: 11, opacity: 0.75, margin: '0 0 6px' }}
      >
        Boolean: {stashAReady ? 'operand A ready' : 'stash A first'} · then close B
      </p>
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
        <button type="button" data-testid="path-fill" onClick={onFillPath}>
          Fill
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
        <button
          type="button"
          data-testid="path-load-named"
          title="Load selected named path as work path"
          onClick={onLoadNamedPath}
        >
          Load
        </button>
        <button
          type="button"
          data-testid="path-delete-named"
          title="Delete selected named path from library"
          onClick={onDeleteNamedPath}
        >
          Delete
        </button>
        <button type="button" data-testid="path-stash-a" onClick={onStashPathA}>
          Stash A
        </button>
        <button
          type="button"
          data-testid="path-stash-named-a"
          title="Stash selected named path as A"
          onClick={onStashNamedAsA}
        >
          Named → A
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
