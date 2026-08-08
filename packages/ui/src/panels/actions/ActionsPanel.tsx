/**
 * Actions panel — **P6-02**.
 * Record / play / new / import / export (chrome only; Rule 2).
 */
import type { ReactNode } from 'react';

import { t } from '../../i18n/index.js';

export interface ActionStep {
  readonly id: string;
  readonly label: string;
  readonly enabled: boolean;
  readonly modal: boolean;
}

export interface ActionSet {
  readonly name: string;
  readonly actions: readonly { name: string; steps: readonly ActionStep[] }[];
}

export interface ActionsPanelProps {
  sets: readonly ActionSet[];
  recording: boolean;
  currentSetName: string;
  currentActionName: string;
  onToggleRecord: () => void;
  onPlay: (set: string, action: string) => void;
  onToggleStep: (stepId: string, enabled: boolean) => void;
  onSelectAction: (set: string, action: string) => void;
  onNewAction: () => void;
  onExportAction: (set: string, action: string) => void;
  onImportAction: () => void;
  onClearSteps: (set: string, action: string) => void;
  onDeleteAction: (set: string, action: string) => void;
}

export function ActionsPanel({
  sets,
  recording,
  currentSetName,
  currentActionName,
  onToggleRecord,
  onPlay,
  onToggleStep,
  onSelectAction,
  onNewAction,
  onExportAction,
  onImportAction,
  onClearSteps,
  onDeleteAction,
}: ActionsPanelProps): ReactNode {
  return (
    <div data-testid="actions-panel" className="psy-actions" role="region" aria-label={t('panel.actions')}>
      <header style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
        <button
          type="button"
          data-testid="actions-record"
          aria-pressed={recording}
          onClick={onToggleRecord}
        >
          {recording ? t('actions.stop') : t('actions.record')}
        </button>
        <button type="button" data-testid="actions-new" onClick={onNewAction}>
          {t('actions.new')}
        </button>
        <button type="button" data-testid="actions-import" onClick={onImportAction}>
          {t('actions.import')}
        </button>
      </header>
      {sets.map((s) => (
        <section key={s.name}>
          <h3>{s.name}</h3>
          {s.actions.map((a) => {
            const selected =
              s.name === currentSetName && a.name === currentActionName;
            return (
              <div
                key={a.name}
                data-testid={`action-row-${a.name}`}
                style={{
                  marginBottom: 8,
                  padding: 6,
                  borderRadius: 4,
                  background: selected
                    ? 'var(--psy-bg-selected, rgba(80,120,200,0.15))'
                    : undefined,
                  border: selected
                    ? '1px solid var(--psy-border, #456)'
                    : '1px solid transparent',
                }}
              >
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
                  <button
                    type="button"
                    data-testid={`action-select-${a.name}`}
                    onClick={() => onSelectAction(s.name, a.name)}
                    style={{ fontWeight: selected ? 600 : 400 }}
                  >
                    {a.name}
                    {selected ? ` · ${t('actions.current')}` : ''}
                  </button>
                  <button type="button" onClick={() => onPlay(s.name, a.name)}>
                    {t('actions.play')}
                  </button>
                  <button type="button" onClick={() => onExportAction(s.name, a.name)}>
                    {t('actions.export')}
                  </button>
                  <button type="button" onClick={() => onClearSteps(s.name, a.name)}>
                    {t('actions.clearSteps')}
                  </button>
                  <button type="button" onClick={() => onDeleteAction(s.name, a.name)}>
                    {t('actions.delete')}
                  </button>
                </div>
                <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                  {a.steps.length === 0 ? (
                    <li style={{ opacity: 0.65, fontSize: 12 }}>{t('actions.noSteps')}</li>
                  ) : (
                    a.steps.map((st) => (
                      <li key={st.id}>
                        <input
                          type="checkbox"
                          checked={st.enabled}
                          onChange={(e) => onToggleStep(st.id, e.target.checked)}
                        />{' '}
                        {st.label}
                        {st.modal ? ' [modal]' : ''}
                      </li>
                    ))
                  )}
                </ul>
              </div>
            );
          })}
        </section>
      ))}
      <p role="note" style={{ fontSize: 11, opacity: 0.7, marginTop: 8 }}>
        {t('actions.note')}
      </p>
    </div>
  );
}
