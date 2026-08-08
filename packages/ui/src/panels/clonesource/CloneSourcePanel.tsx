/**
 * Clone Source panel — clone stamp sample point + offset (**P3 tool polish**).
 * P4-24 multi-source library is out of scope; one live source is enough.
 */

import { useEffect, useState, type ReactNode } from 'react';

import { useSessionStore } from '@psyclone/ui-state';

import { t } from '../../i18n/index.js';
import {
  CLONE_SOURCE_CHANGED,
  clearCloneSource,
  getCloneOffset,
  getCloneShowOverlay,
  getCloneSource,
  setCloneOffset,
  setCloneShowOverlay,
} from '../../viewport/cloneSource.js';

export function CloneSourcePanel(): ReactNode {
  const tool = useSessionStore((s) => s.activeToolId);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const sync = (): void => setTick((n) => n + 1);
    window.addEventListener(CLONE_SOURCE_CHANGED, sync);
    return () => window.removeEventListener(CLONE_SOURCE_CHANGED, sync);
  }, []);

  void tick;
  const src = getCloneSource();
  const off = getCloneOffset();
  const overlay = getCloneShowOverlay();

  return (
    <div className="psy-clone-source" data-testid="clone-source-panel">
      <h3 className="psy-panel-heading">{t('clone.heading')}</h3>
      <p className="psy-panel-hint">
        {t('clone.hint')}
        {tool === 'clone' ? ` · ${t('clone.toolActive')}` : ''}
      </p>
      <dl className="psy-info-grid">
        <dt>{t('clone.source')}</dt>
        <dd data-testid="clone-source-point">
          {src
            ? `${Math.round(src.x)}, ${Math.round(src.y)}`
            : t('clone.noSource')}
        </dd>
        <dt>{t('clone.offsetX')}</dt>
        <dd>
          <input
            type="number"
            data-testid="clone-offset-x"
            value={off.x}
            step={1}
            disabled={!src}
            onChange={(e) => {
              setCloneOffset(Number(e.target.value) || 0, off.y);
            }}
          />
        </dd>
        <dt>{t('clone.offsetY')}</dt>
        <dd>
          <input
            type="number"
            data-testid="clone-offset-y"
            value={off.y}
            step={1}
            disabled={!src}
            onChange={(e) => {
              setCloneOffset(off.x, Number(e.target.value) || 0);
            }}
          />
        </dd>
      </dl>
      <label className="psy-prefs-row">
        <input
          type="checkbox"
          data-testid="clone-show-overlay"
          checked={overlay}
          onChange={(e) => {
            setCloneShowOverlay(e.target.checked);
          }}
        />
        {t('clone.showMarker')}
      </label>
      <button
        type="button"
        className="psy-layer-blend"
        data-testid="clone-source-clear"
        disabled={!src}
        onClick={() => {
          clearCloneSource();
          useSessionStore.getState().setStatusMessage(t('clone.cleared'));
        }}
      >
        {t('clone.clear')}
      </button>
    </div>
  );
}
