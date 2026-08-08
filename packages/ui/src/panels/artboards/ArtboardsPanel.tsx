/**
 * Artboards panel — **P6-15** UI half.
 * Geometry chrome only (Spine Rule 2).
 */

import type { ReactNode } from 'react';

import { t } from '../../i18n/index.js';
import type { ArtboardBackground, ArtboardRow } from './artboardsSession.js';
import { ARTBOARD_PRESETS, listMembers } from './artboardsSession.js';

export interface ArtboardsPanelProps {
  boards: readonly ArtboardRow[];
  activeId: string | null;
  onNew: (preset?: string) => void;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  onRename: (id: string, name: string) => void;
  onBackground: (id: string, bg: ArtboardBackground) => void;
  onTogglePreventNest: (id: string) => void;
}

export function ArtboardsPanel({
  boards,
  activeId,
  onNew,
  onSelect,
  onDelete,
  onRename,
  onBackground,
  onTogglePreventNest,
}: ArtboardsPanelProps): ReactNode {
  return (
    <div data-testid="artboards-panel" role="region" aria-label={t('panel.artboards')}>
      <header style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
        <button
          type="button"
          className="psy-layer-blend"
          data-testid="artboard-new"
          onClick={() => onNew()}
        >
          {t('artboard.new')}
        </button>
        <select
          data-testid="artboard-preset"
          defaultValue=""
          aria-label={t('artboard.preset')}
          onChange={(e) => {
            const v = e.target.value;
            if (v) onNew(v);
            e.target.value = '';
          }}
        >
          <option value="">{t('artboard.preset')}</option>
          {ARTBOARD_PRESETS.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      </header>
      {boards.length === 0 ? (
        <p role="status" style={{ fontSize: 12, opacity: 0.75 }}>
          {t('artboard.none')}
        </p>
      ) : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {boards.map((b) => (
            <li
              key={b.id}
              data-testid={`artboard-row-${b.id}`}
              aria-current={activeId === b.id ? 'true' : undefined}
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
                padding: '6px 0',
                borderBottom: '1px solid var(--psy-border, #333)',
                background:
                  activeId === b.id
                    ? 'var(--psy-bg-selected, rgba(80,120,200,0.15))'
                    : undefined,
              }}
            >
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <button
                  type="button"
                  className="psy-layer-blend"
                  onClick={() => onSelect(b.id)}
                  data-testid={`artboard-select-${b.id}`}
                >
                  {b.name}
                </button>
                <span style={{ fontSize: 11, opacity: 0.7 }}>
                  {b.width}×{b.height}
                  {b.presetName ? ` · ${b.presetName}` : ''}
                  {` · ${listMembers(b.id).length} ${t('artboard.layers')}`}
                </span>
                <button
                  type="button"
                  className="psy-layer-blend"
                  aria-label={`${t('common.delete')} ${b.name}`}
                  onClick={() => onDelete(b.id)}
                >
                  {t('common.delete')}
                </button>
              </div>
              <label className="psy-prefs-row" style={{ fontSize: 12 }}>
                {t('common.name')}
                <input
                  type="text"
                  defaultValue={b.name}
                  data-testid={`artboard-rename-${b.id}`}
                  onBlur={(e) => {
                    if (e.target.value !== b.name) onRename(b.id, e.target.value);
                  }}
                />
              </label>
              <label className="psy-prefs-row" style={{ fontSize: 12 }}>
                {t('artboard.background')}
                <select
                  value={b.background}
                  data-testid={`artboard-bg-${b.id}`}
                  onChange={(e) =>
                    onBackground(b.id, e.target.value as ArtboardBackground)
                  }
                >
                  <option value="white">{t('artboard.bg.white')}</option>
                  <option value="black">{t('artboard.bg.black')}</option>
                  <option value="transparent">{t('artboard.bg.transparent')}</option>
                  <option value="custom">{t('artboard.bg.custom')}</option>
                </select>
              </label>
              <label style={{ fontSize: 12, display: 'flex', gap: 6, alignItems: 'center' }}>
                <input
                  type="checkbox"
                  checked={b.preventAutoNest}
                  data-testid={`artboard-prevent-nest-${b.id}`}
                  onChange={() => onTogglePreventNest(b.id)}
                />
                {t('artboard.preventNest')}
              </label>
            </li>
          ))}
        </ul>
      )}
      <p role="note" style={{ fontSize: 11, opacity: 0.7, marginTop: 8 }}>
        {t('artboard.note')}
      </p>
    </div>
  );
}
