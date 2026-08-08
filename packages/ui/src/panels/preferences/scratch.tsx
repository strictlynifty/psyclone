/**
 * Preferences ▸ Scratch disks — **P5-06**.
 */

import type { ReactNode } from 'react';

import { t } from '../../i18n/index.js';

export interface ScratchDiskInfo {
  readonly path: string;
  readonly freeBytes: number;
  readonly usedBytes: number;
  readonly primary: boolean;
}

export interface ScratchPrefsProps {
  disks: readonly ScratchDiskInfo[];
  fsyncPolicy: 'batch' | 'everyPut' | 'never';
  onFsyncPolicy: (p: 'batch' | 'everyPut' | 'never') => void;
  onSetPrimary: (path: string) => void;
}

function fmtGiB(n: number): string {
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GiB`;
}

export function ScratchPrefs({
  disks,
  fsyncPolicy,
  onFsyncPolicy,
  onSetPrimary,
}: ScratchPrefsProps): ReactNode {
  return (
    <section data-testid="prefs-scratch" aria-label={t('prefs.scratchAria')}>
      <h3>{t('prefs.scratchTitle')}</h3>
      <ul>
        {disks.map((d) => (
          <li key={d.path}>
            <button type="button" onClick={() => onSetPrimary(d.path)} disabled={d.primary}>
              {d.primary ? t('prefs.scratchPrimary') : t('prefs.scratchMakePrimary')}
            </button>{' '}
            <code>{d.path}</code> — free {fmtGiB(d.freeBytes)}, scratch used{' '}
            {fmtGiB(d.usedBytes)}
          </li>
        ))}
      </ul>
      <label>
        Fsync policy
        <select
          value={fsyncPolicy}
          onChange={(e) =>
            onFsyncPolicy(e.target.value as 'batch' | 'everyPut' | 'never')
          }
        >
          <option value="batch">Batch (default)</option>
          <option value="everyPut">Every write</option>
          <option value="never">Never (tests)</option>
        </select>
      </label>
    </section>
  );
}
