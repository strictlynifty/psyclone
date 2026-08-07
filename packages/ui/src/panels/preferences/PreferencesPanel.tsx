/**
 * Preferences panel body — **P2-05** + Phase 5 Performance sections.
 */

import { useMemo, useState, type ReactNode } from 'react';

import { DEFAULT_PREFS, PrefsStore, type PrefsV1 } from '@psyclone/platform';

import { MemoryPrefs } from './memory.js';
import { ScratchPrefs } from './scratch.js';

export function PreferencesPanel(): ReactNode {
  const store = useMemo(() => new PrefsStore('user', DEFAULT_PREFS), []);
  const [prefs, setPrefs] = useState<PrefsV1>(() => store.get());
  const [budgetBytes, setBudgetBytes] = useState(1024 * 1024 * 1024);
  const [fsyncPolicy, setFsyncPolicy] = useState<'batch' | 'everyPut' | 'never'>('batch');
  const [dabPrecision, setDabPrecision] = useState(3);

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
      <hr />
      <MemoryPrefs
        budgetBytes={budgetBytes}
        residentBytes={0}
        pinnedBytes={0}
        isIpad={false}
        onBudgetChange={setBudgetBytes}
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