/**
 * Preferences panel body — **P2-05**.
 */

import { useMemo, useState, type ReactNode } from 'react';

import { DEFAULT_PREFS, PrefsStore, type PrefsV1 } from '@psyclone/platform';

export function PreferencesPanel(): ReactNode {
  const store = useMemo(() => new PrefsStore('user', DEFAULT_PREFS), []);
  const [prefs, setPrefs] = useState<PrefsV1>(() => store.get());

  const update = (patch: Partial<PrefsV1>): void => {
    setPrefs(store.set(patch));
  };

  return (
    <div className="psy-prefs" data-testid="preferences-panel">
      <label className="psy-prefs-row">
        UI scale
        <input
          type="number"
          step={0.05}
          min={0.75}
          max={2}
          value={prefs.uiScale}
          onChange={(e) => {
            update({ uiScale: Number(e.target.value) });
          }}
        />
      </label>
      <label className="psy-prefs-row">
        <input
          type="checkbox"
          checked={prefs.optionsBarVisible}
          onChange={(e) => {
            update({ optionsBarVisible: e.target.checked });
          }}
        />
        Show options bar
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
    </div>
  );
}