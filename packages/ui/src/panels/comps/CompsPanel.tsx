/**
 * Layer Comps panel — **P6-14** UI half.
 * Core pairing: resource 1065 + per-layer cmls must both write.
 */

import type { ReactNode } from 'react';

import { t } from '../../i18n/index.js';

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
  /** Toggle captured-info bits (V/P/A). */
  onToggleFlag?: (id: number, flag: 'visibility' | 'position' | 'appearance') => void;
}

export function CompsPanel({
  comps,
  lastApplied,
  onApply,
  onNew,
  onUpdate,
  onDelete,
  onToggleFlag,
}: CompsPanelProps): ReactNode {
  return (
    <div data-testid="comps-panel" role="region" aria-label={t('panel.comps')}>
      <header>
        <button type="button" onClick={() => onNew(`Comp ${comps.length + 1}`)}>
          {t('comps.new')}
        </button>
      </header>
      <ul>
        {comps.map((c) => (
          <li key={c.id} aria-current={lastApplied === c.id ? 'true' : undefined}>
            <button type="button" onClick={() => onApply(c.id)}>
              {c.name}
            </button>
            <span
              className="psy-comps-flags"
              style={{ display: 'inline-flex', gap: 4, marginInline: 6 }}
            >
              <button
                type="button"
                data-testid={`comp-flag-v-${c.id}`}
                aria-pressed={c.visibility}
                aria-label={`${t('comps.flag.visibility')}: ${c.name}`}
                title={t('comps.flag.visibility')}
                className="psy-layer-blend"
                disabled={!onToggleFlag}
                onClick={() => onToggleFlag?.(c.id, 'visibility')}
              >
                V
              </button>
              <button
                type="button"
                data-testid={`comp-flag-p-${c.id}`}
                aria-pressed={c.position}
                aria-label={`${t('comps.flag.position')}: ${c.name}`}
                title={t('comps.flag.position')}
                className="psy-layer-blend"
                disabled={!onToggleFlag}
                onClick={() => onToggleFlag?.(c.id, 'position')}
              >
                P
              </button>
              <button
                type="button"
                data-testid={`comp-flag-a-${c.id}`}
                aria-pressed={c.appearance}
                aria-label={`${t('comps.flag.appearance')}: ${c.name}`}
                title={t('comps.flag.appearance')}
                className="psy-layer-blend"
                disabled={!onToggleFlag}
                onClick={() => onToggleFlag?.(c.id, 'appearance')}
              >
                A
              </button>
            </span>
            <button
              type="button"
              aria-label={`${t('comps.update')} ${c.name}`}
              onClick={() => onUpdate(c.id)}
            >
              {t('comps.update')}
            </button>
            <button
              type="button"
              aria-label={`${t('common.delete')} ${c.name}`}
              onClick={() => onDelete(c.id)}
            >
              {t('common.delete')}
            </button>
          </li>
        ))}
      </ul>
      <p role="note">{t('comps.note')}</p>
    </div>
  );
}
