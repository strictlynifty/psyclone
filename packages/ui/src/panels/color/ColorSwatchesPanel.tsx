/**
 * Color / Swatches panel — **P3 / mockup Color panel**.
 * Hex chrome only (Spine Rule 2).
 */

import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { useSessionStore } from '@psyclone/ui-state';

import {
  listRecentColors,
  pushRecentColor,
} from '../../color/recentColors.js';
import { t } from '../../i18n/index.js';
import {
  addSwatch,
  loadSwatches,
  normalizeHex,
  removeSwatch,
  resetSwatches,
  saveSwatches,
} from '../../color/swatches.js';

export function ColorSwatchesPanel(): ReactNode {
  const fg = useSessionStore((s) => s.foregroundHex);
  const bg = useSessionStore((s) => s.backgroundHex);
  const setFg = useSessionStore((s) => s.setForegroundHex);
  const setBg = useSessionStore((s) => s.setBackgroundHex);
  const [swatches, setSwatches] = useState<string[]>(() => loadSwatches());
  const [recent, setRecent] = useState(() => [...listRecentColors()]);
  const [custom, setCustom] = useState(fg);

  useEffect(() => {
    setCustom(fg);
  }, [fg]);

  const persist = useCallback((next: string[]) => {
    setSwatches(next);
    saveSwatches(next);
  }, []);

  return (
    <div className="psy-color-panel" data-testid="color-swatches-panel">
      <h3 className="psy-panel-heading">{t('panel.color')}</h3>
      <div className="psy-prefs-row" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <button
          type="button"
          data-testid="color-fg"
          title={t('a11y.fgColor')}
          aria-label={t('a11y.fgColor')}
          style={{
            width: 36,
            height: 36,
            background: fg,
            border: '2px solid var(--psy-border-strong, #666)',
            cursor: 'pointer',
          }}
          onClick={() => {
            useSessionStore.getState().setStatusMessage(`Foreground ${fg}`);
          }}
        />
        <button
          type="button"
          data-testid="color-swap"
          className="psy-layer-blend"
          title={t('color.swapFgBg')}
          aria-label={t('color.swapFgBg')}
          onClick={() => {
            setFg(bg);
            setBg(fg);
            pushRecentColor(bg);
            setRecent([...listRecentColors()]);
          }}
        >
          ⇄
        </button>
        <button
          type="button"
          data-testid="color-bg"
          title={t('a11y.bgColor')}
          aria-label={t('a11y.bgColor')}
          style={{
            width: 28,
            height: 28,
            background: bg,
            border: '1px solid var(--psy-border, #555)',
            cursor: 'pointer',
          }}
          onClick={() => {
            useSessionStore.getState().setStatusMessage(`Background ${bg}`);
          }}
        />
        <button
          type="button"
          className="psy-layer-blend"
          data-testid="color-default"
          title={t('color.defaultBw')}
          aria-label={t('color.defaultBw')}
          onClick={() => {
            setFg('#000000');
            setBg('#ffffff');
          }}
        >
          D
        </button>
      </div>
      <label className="psy-prefs-row">
        Hex
        <input
          data-testid="color-hex-input"
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          onBlur={() => {
            const h = normalizeHex(custom);
            if (h) {
              setFg(h);
              pushRecentColor(h);
              setRecent([...listRecentColors()]);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              const h = normalizeHex(custom);
              if (h) {
                setFg(h);
                pushRecentColor(h);
                setRecent([...listRecentColors()]);
              }
            }
          }}
        />
      </label>
      <label className="psy-prefs-row">
        Picker
        <input
          type="color"
          data-testid="color-picker"
          value={normalizeHex(fg) ?? '#000000'}
          onChange={(e) => {
            const h = e.target.value;
            setFg(h);
            setCustom(h);
            pushRecentColor(h);
            setRecent([...listRecentColors()]);
          }}
        />
      </label>
      <h3 className="psy-panel-heading">Swatches</h3>
      <div
        data-testid="swatches-grid"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(8, 1fr)',
          gap: 3,
          marginBottom: 8,
        }}
      >
        {swatches.map((h) => (
          <button
            key={h}
            type="button"
            data-testid={`swatch-${h.slice(1)}`}
            title={`${h} · click FG · Alt-click remove`}
            style={{
              width: '100%',
              aspectRatio: '1',
              background: h,
              border:
                h === fg
                  ? '2px solid var(--psy-accent, #00cae3)'
                  : '1px solid var(--psy-border, #444)',
              cursor: 'pointer',
              padding: 0,
            }}
            onClick={(e) => {
              if (e.altKey) {
                persist(removeSwatch(h, swatches));
                useSessionStore
                  .getState()
                  .setStatusMessage(`Removed swatch ${h}`);
                return;
              }
              setFg(h);
              pushRecentColor(h);
              setRecent([...listRecentColors()]);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              setBg(h);
              useSessionStore.getState().setStatusMessage(`Background ${h}`);
            }}
          />
        ))}
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <button
          type="button"
          className="psy-layer-blend"
          data-testid="swatch-add-fg"
          onClick={() => {
            const next = addSwatch(fg, swatches);
            if (next) {
              persist(next);
              useSessionStore
                .getState()
                .setStatusMessage(`Added swatch ${fg}`);
            }
          }}
        >
          Add FG
        </button>
        <button
          type="button"
          className="psy-layer-blend"
          data-testid="swatch-reset"
          onClick={() => {
            const next = resetSwatches();
            persist(next);
            useSessionStore.getState().setStatusMessage('Swatches reset');
          }}
        >
          Reset
        </button>
      </div>
      {recent.length > 0 ? (
        <>
          <h3 className="psy-panel-heading">Recent</h3>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(8, 1fr)',
              gap: 3,
            }}
          >
            {recent.map((h) => (
              <button
                key={`r-${h}`}
                type="button"
                data-testid={`recent-swatch-${h.slice(1)}`}
                style={{
                  width: '100%',
                  aspectRatio: '1',
                  background: h,
                  border: '1px solid var(--psy-border, #444)',
                  cursor: 'pointer',
                  padding: 0,
                }}
                onClick={() => {
                  setFg(h);
                }}
              />
            ))}
          </div>
        </>
      ) : null}
      <p className="psy-panel-hint">
        Click swatch → FG · right-click → BG · Alt-click remove
      </p>
    </div>
  );
}
