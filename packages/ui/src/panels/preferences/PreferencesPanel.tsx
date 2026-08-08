/**
 * Preferences panel body — **P2-05** + Phase 3 interface polish + Phase 5 Performance.
 */

import { useEffect, useMemo, useState, type ReactNode } from 'react';

import {
  DEFAULT_PREFS,
  PrefsStore,
  type InterfaceBrightness,
  type PrefsV1,
  type UiDensity,
} from '@psyclone/platform';
import { useSessionStore } from '@psyclone/ui-state';

import {
  applyChromePrefs,
  loadPrefsJson,
} from '../../prefs/applyChromePrefs.js';
import { createHudSources } from '../../perf/hud/hudSources.js';
import {
  getProxySession,
  setProxyBudgetBytes,
  subscribeProxySession,
} from '../../services/proxySession.js';
import {
  getLocale,
  initLocale,
  setLocale,
  SUPPORTED_LOCALES,
  t,
  type LocaleId,
} from '../../i18n/index.js';
import { MemoryPrefs } from './memory.js';
import { ScratchPrefs } from './scratch.js';

const BRIGHTNESS: { id: InterfaceBrightness; labelKey: string }[] = [
  { id: 'darkest', labelKey: 'prefs.brightDarkest' },
  { id: 'dark', labelKey: 'prefs.brightDark' },
  { id: 'light', labelKey: 'prefs.brightLight' },
  { id: 'lightest', labelKey: 'prefs.brightLightest' },
];

const DENSITY: { id: UiDensity; labelKey: string }[] = [
  { id: 'compact', labelKey: 'prefs.densityCompact' },
  { id: 'default', labelKey: 'prefs.densityDefault' },
  { id: 'comfortable', labelKey: 'prefs.densityComfortable' },
];

export function PreferencesPanel(): ReactNode {
  const store = useMemo(() => {
    const raw = loadPrefsJson();
    return raw
      ? PrefsStore.fromJSON('user', raw)
      : new PrefsStore('user', DEFAULT_PREFS);
  }, []);
  const [prefs, setPrefs] = useState<PrefsV1>(() => store.get());
  const [budgetBytes, setBudgetBytes] = useState(
    () => getProxySession().budgetBytes || 1024 * 1024 * 1024,
  );
  const [residentBytes, setResidentBytes] = useState(0);
  const [pinnedBytes, setPinnedBytes] = useState(0);
  const [fsyncPolicy, setFsyncPolicy] = useState<'batch' | 'everyPut' | 'never'>(
    'batch',
  );
  const [dabPrecision, setDabPrecision] = useState(3);
  const [locale, setLocaleUi] = useState<LocaleId>(() => initLocale());

  // Apply chrome on mount (reload restore).
  useEffect(() => {
    applyChromePrefs(store.get());
  }, [store]);

  useEffect(() => {
    const onLoc = (): void => setLocaleUi(getLocale());
    globalThis.addEventListener('psy:locale-changed', onLoc);
    return () => globalThis.removeEventListener('psy:locale-changed', onLoc);
  }, []);

  // P5-07/P5-08: live TileCache + proxy session budget (numbers only).
  useEffect(() => {
    const sources = createHudSources(() => 0);
    const tick = (): void => {
      const cache = sources.tileCache();
      if (cache.wired) {
        setResidentBytes(cache.residentBytes);
        setPinnedBytes(cache.pinnedBytes);
        if (cache.budgetBytes > 0) {
          setBudgetBytes(cache.budgetBytes);
        }
      } else {
        const snap = getProxySession();
        setPinnedBytes(snap.pinnedBytes);
        setResidentBytes(Math.max(snap.pinnedBytes, cache.residentBytes));
      }
    };
    tick();
    const id = window.setInterval(tick, 750);
    const unsub = subscribeProxySession(() => {
      const snap = getProxySession();
      setPinnedBytes(snap.pinnedBytes);
    });
    return () => {
      window.clearInterval(id);
      unsub();
    };
  }, []);

  const update = (patch: Partial<PrefsV1>): void => {
    const next = store.set(patch);
    setPrefs(next);
    applyChromePrefs(next);
    if (patch.optionsBarVisible !== undefined) {
      useSessionStore.getState().setOptionsBarVisible(next.optionsBarVisible);
    }
    if (patch.rightDockPx !== undefined) {
      useSessionStore.getState().setRightDockPx(next.rightDockPx);
    }
    if (patch.historyStates !== undefined) {
      void import('../../viewport/corePaint.js').then(({ coreSetPaintUndoMax }) => {
        void coreSetPaintUndoMax(next.historyStates);
      });
    }
  };

  return (
    <div className="psy-prefs" data-testid="preferences-panel">
      <h3 className="psy-panel-heading" id="prefs-general">
        {t('prefs.general')}
      </h3>
      <p className="psy-panel-hint" data-testid="prefs-general-hint">
        {t('prefs.generalHint')}
      </p>
      <h3 className="psy-panel-heading" id="prefs-interface">
        {t('prefs.interface')}
      </h3>
      <label className="psy-prefs-row">
        {t('prefs.language')}
        <select
          data-testid="prefs-language"
          value={locale}
          aria-label={t('prefs.language')}
          onChange={(e) => {
            const next = setLocale(e.target.value);
            setLocaleUi(next);
            useSessionStore
              .getState()
              .setStatusMessage(`${t('prefs.language')}: ${next}`);
          }}
        >
          {SUPPORTED_LOCALES.map((l) => (
            <option key={l.id} value={l.id}>
              {l.label}
            </option>
          ))}
        </select>
      </label>
      <p className="psy-panel-hint" data-testid="prefs-language-hint">
        {t('prefs.language.hint')}
      </p>
      <label className="psy-prefs-row">
        {t('prefs.brightness')}
        <select
          data-testid="prefs-brightness"
          value={prefs.brightness}
          onChange={(e) => {
            update({
              brightness: e.target.value as InterfaceBrightness,
            });
          }}
        >
          {BRIGHTNESS.map((b) => (
            <option key={b.id} value={b.id}>
              {t(b.labelKey)}
            </option>
          ))}
        </select>
      </label>
      <label className="psy-prefs-row">
        {t('prefs.uiScale')}
        <input
          type="number"
          step={0.05}
          min={0.75}
          max={2}
          data-testid="prefs-ui-scale"
          value={prefs.uiScale}
          onChange={(e) => {
            update({ uiScale: Number(e.target.value) });
          }}
        />
      </label>
      <label className="psy-prefs-row">
        {t('prefs.uiDensity')}
        <select
          data-testid="prefs-density"
          value={prefs.density}
          onChange={(e) => {
            update({ density: e.target.value as UiDensity });
          }}
        >
          {DENSITY.map((d) => (
            <option key={d.id} value={d.id}>
              {t(d.labelKey)}
            </option>
          ))}
        </select>
      </label>
      <label className="psy-prefs-row">
        <input
          type="checkbox"
          checked={prefs.optionsBarVisible}
          onChange={(e) => {
            update({ optionsBarVisible: e.target.checked });
          }}
        />
        {t('prefs.showOptionsBar')}
      </label>
      <label className="psy-prefs-row">
        {t('prefs.rightDock')}
        <input
          type="number"
          min={200}
          max={640}
          step={10}
          data-testid="prefs-right-dock"
          value={prefs.rightDockPx}
          onChange={(e) => {
            update({ rightDockPx: Number(e.target.value) });
          }}
        />
      </label>
      <label className="psy-prefs-row">
        {t('prefs.historyStates')}
        <input
          type="number"
          min={5}
          max={1000}
          step={1}
          data-testid="prefs-history-states"
          value={prefs.historyStates}
          onChange={(e) => {
            update({ historyStates: Number(e.target.value) });
          }}
        />
      </label>
      <label className="psy-prefs-row">
        GPU backend
        <select
          value={prefs.gpuBackend}
          onChange={(e) => {
            update({ gpuBackend: e.target.value as PrefsV1['gpuBackend'] });
          }}
        >
          <option value="auto">Auto</option>
          <option value="webgpu">WebGPU</option>
          <option value="webgl2">WebGL2</option>
          <option value="cpu">CPU</option>
        </select>
      </label>
      <p className="psy-panel-hint">
        Brightness maps to dark/light chrome (mockup four rungs). Prefs persist
        in localStorage.
      </p>
      <hr />
      <h3 className="psy-panel-heading" id="prefs-performance">
        Performance
      </h3>
      <MemoryPrefs
        budgetBytes={budgetBytes}
        residentBytes={residentBytes}
        pinnedBytes={pinnedBytes}
        isIpad={false}
        onBudgetChange={(bytes) => {
          setBudgetBytes(bytes);
          setProxyBudgetBytes(bytes);
        }}
      />
      <label className="psy-prefs-row">
        Dab cache precision (1–5)
        <input
          type="range"
          min={1}
          max={5}
          value={dabPrecision}
          onChange={(e) => setDabPrecision(Number(e.target.value))}
        />
        <span>{dabPrecision}</span>
      </label>
      <ScratchPrefs
        disks={[
          {
            path: 'C:\\Scratch',
            freeBytes: 50 * 1024 * 1024 * 1024,
            usedBytes: 0,
            primary: true,
          },
        ]}
        fsyncPolicy={fsyncPolicy}
        onFsyncPolicy={setFsyncPolicy}
        onSetPrimary={() => undefined}
      />
    </div>
  );
}