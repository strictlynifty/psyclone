/**
 * Actions panel — **P6-02**.
 */
import type { ReactNode } from 'react';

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
  onToggleRecord: () => void;
  onPlay: (set: string, action: string) => void;
  onToggleStep: (stepId: string, enabled: boolean) => void;
}

export function ActionsPanel({
  sets,
  recording,
  onToggleRecord,
  onPlay,
  onToggleStep,
}: ActionsPanelProps): ReactNode {
  return (
    <div data-testid="actions-panel" className="psy-actions">
      <header>
        <button type="button" aria-pressed={recording} onClick={onToggleRecord}>
          {recording ? 'Stop' : 'Record'}
        </button>
      </header>
      {sets.map((s) => (
        <section key={s.name}>
          <h3>{s.name}</h3>
          {s.actions.map((a) => (
            <div key={a.name}>
              <button type="button" onClick={() => onPlay(s.name, a.name)}>
                Play {a.name}
              </button>
              <ul>
                {a.steps.map((st) => (
                  <li key={st.id}>
                    <input
                      type="checkbox"
                      checked={st.enabled}
                      onChange={(e) => onToggleStep(st.id, e.target.checked)}
                    />
                    {st.label}
                    {st.modal ? ' [modal]' : ''}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
