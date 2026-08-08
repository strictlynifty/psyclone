/**
 * Paths panel — **P3-14** UI half.
 * Grouped actions (convert / paint / library / boolean); mockup chrome only.
 */

import type { ReactNode } from 'react';

import { t } from '../../i18n/index.js';

export interface PathListItem {
  id: string;
  name: string;
  visible: boolean;
}

export interface PathsPanelProps {
  paths: PathListItem[];
  activeId: string | null;
  onSelect: (id: string) => void;
  /** Toggle named path visibility (eye). */
  onToggleVisible?: (id: string) => void;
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

function ActionGroup(props: {
  label: string;
  children: ReactNode;
}): ReactNode {
  return (
    <div
      className="psy-paths-action-group"
      data-testid={`path-group-${props.label.toLowerCase().replace(/\s+/g, '-')}`}
      style={{ marginBottom: 8 }}
    >
      <div
        style={{
          fontSize: 10,
          opacity: 0.65,
          textTransform: 'uppercase',
          letterSpacing: '0.04em',
          marginBottom: 4,
        }}
      >
        {props.label}
      </div>
      <div
        className="psy-paths-actions"
        style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}
      >
        {props.children}
      </div>
    </div>
  );
}

export function PathsPanel({
  paths,
  activeId,
  onSelect,
  onToggleVisible,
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
        {t('paths.boolean')}:{' '}
        {stashAReady ? t('paths.operandReady') : t('paths.stashAFirst')} ·{' '}
        {t('paths.booleanNote')}
      </p>
      <ActionGroup label={t('paths.convert')}>
        <button type="button" onClick={onMakeWorkPath}>
          {t('paths.workPath')}
        </button>
        <button type="button" onClick={onPathToSelection}>
          {t('paths.pathToSel')}
        </button>
        <button type="button" onClick={onSelectionToPath}>
          {t('paths.selToPath')}
        </button>
        <button
          type="button"
          data-testid="path-as-layer-mask"
          title={t('paths.pathToMaskTitle')}
          onClick={onWorkPathAsLayerMask}
        >
          {t('paths.pathToMask')}
        </button>
      </ActionGroup>
      <ActionGroup label={t('paths.paint')}>
        <button type="button" data-testid="path-stroke" onClick={onStrokePath}>
          {t('shape.stroke')}
        </button>
        <button type="button" data-testid="path-fill" onClick={onFillPath}>
          {t('shape.fill')}
        </button>
      </ActionGroup>
      <ActionGroup label={t('paths.library')}>
        <button
          type="button"
          data-testid="path-save-named"
          title={t('paths.saveTitle')}
          onClick={onSaveNamedPath}
        >
          {t('cmd.file.save')}
        </button>
        <button
          type="button"
          data-testid="path-load-named"
          title={t('paths.loadTitle')}
          onClick={onLoadNamedPath}
        >
          {t('paths.load')}
        </button>
        <button
          type="button"
          data-testid="path-delete-named"
          title={t('paths.deleteTitle')}
          onClick={onDeleteNamedPath}
        >
          {t('common.delete')}
        </button>
      </ActionGroup>
      <ActionGroup label={t('paths.boolean')}>
        <button type="button" data-testid="path-stash-a" onClick={onStashPathA}>
          {t('paths.stashA')}
        </button>
        <button
          type="button"
          data-testid="path-stash-named-a"
          title={t('paths.namedToATitle')}
          onClick={onStashNamedAsA}
        >
          {t('paths.namedToA')}
        </button>
        <button
          type="button"
          data-testid="path-bool-combine"
          onClick={() => onPathBoolean?.('combine')}
        >
          {t('paths.union')}
        </button>
        <button
          type="button"
          data-testid="path-bool-sub"
          title={t('paths.subtractTitle')}
          onClick={() => onPathBoolean?.('subtract')}
        >
          {t('paths.subtract')}
        </button>
        <button
          type="button"
          data-testid="path-bool-int"
          onClick={() => onPathBoolean?.('intersect')}
        >
          {t('paths.intersect')}
        </button>
        <button
          type="button"
          data-testid="path-bool-exclude"
          title={t('paths.excludeTitle')}
          onClick={() => onPathBoolean?.('exclude')}
        >
          {t('paths.exclude')}
        </button>
      </ActionGroup>
      <ul className="psy-paths-list" role="listbox" aria-label={t('a11y.pathsList')}>
        {paths.map((p) => (
          <li
            key={p.id}
            style={{ display: 'flex', alignItems: 'center', gap: 4 }}
          >
            <button
              type="button"
              data-testid={`path-vis-${p.id}`}
              title={p.visible ? 'Hide path' : 'Show path'}
              aria-label={p.visible ? `Hide ${p.name}` : `Show ${p.name}`}
              aria-pressed={p.visible}
              onClick={() => onToggleVisible?.(p.id)}
              style={{
                width: 22,
                border: 'none',
                background: 'transparent',
                color: 'inherit',
                opacity: p.visible ? 1 : 0.4,
                cursor: onToggleVisible ? 'pointer' : 'default',
              }}
            >
              {p.visible ? '👁' : '–'}
            </button>
            <button
              type="button"
              className={
                p.id === activeId
                  ? 'psy-path-row psy-path-row-active'
                  : 'psy-path-row'
              }
              style={{ opacity: p.visible ? 1 : 0.5, flex: 1, textAlign: 'left' }}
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
