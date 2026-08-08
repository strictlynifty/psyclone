/**
 * Preferences ▸ Performance — memory/cache budget — **P5-07** + Proxy View **P5-08**.
 * Live usage is host-supplied (core TileCache snapshot); React holds numbers only (Rule 2).
 */

import type { ReactNode } from 'react';

import { t } from '../../i18n/index.js';
import {
  DEFAULT_PROXY_VIEW_THRESHOLD,
  evaluateProxyView,
} from '../../services/proxyView.js';

export interface MemoryPrefsProps {
  /** User-configured budget (desktop only). */
  budgetBytes: number;
  /** Live resident bytes from core HUD. */
  residentBytes: number;
  /** Live pinned bytes. */
  pinnedBytes: number;
  /** Platform: iPad budget is not raisable. */
  isIpad: boolean;
  /** Min/max for slider. */
  minBytes?: number;
  maxBytes?: number;
  onBudgetChange: (bytes: number) => void;
  /** Proxy View threshold (OQ-08-06 default 0.8). */
  proxyThreshold?: number;
}

function fmtMiB(n: number): string {
  return `${(n / (1024 * 1024)).toFixed(0)} MiB`;
}

export function MemoryPrefs({
  budgetBytes,
  residentBytes,
  pinnedBytes,
  isIpad,
  minBytes = 256 * 1024 * 1024,
  maxBytes = 8 * 1024 * 1024 * 1024,
  onBudgetChange,
  proxyThreshold = DEFAULT_PROXY_VIEW_THRESHOLD,
}: MemoryPrefsProps): ReactNode {
  const pressure = budgetBytes > 0 ? residentBytes / budgetBytes : 0;
  const proxy = evaluateProxyView(pinnedBytes, budgetBytes, proxyThreshold);
  return (
    <section data-testid="prefs-memory" aria-label={t('prefs.memoryAria')}>
      <h3>{t('prefs.memory')}</h3>
      <p>
        Resident {fmtMiB(residentBytes)} / budget {fmtMiB(budgetBytes)} (
        {(pressure * 100).toFixed(0)}%)
      </p>
      <p>Pinned {fmtMiB(pinnedBytes)}</p>
      <p data-testid="prefs-proxy-pressure" role="status">
        Proxy View pressure {(proxy.pressure * 100).toFixed(0)}% (threshold{' '}
        {(proxy.threshold * 100).toFixed(0)}%)
        {proxy.engaged ? ' — engaged' : ' — idle'}
      </p>
      {isIpad ? (
        <p role="status">
          iPad tile budget is fixed at 400 MiB and cannot be raised (Spine C3).
        </p>
      ) : (
        <label>
          Cache budget
          <input
            type="range"
            min={minBytes}
            max={maxBytes}
            step={64 * 1024 * 1024}
            value={budgetBytes}
            onChange={(e) => onBudgetChange(Number(e.target.value))}
            data-testid="prefs-cache-budget"
          />
          <span>{fmtMiB(budgetBytes)}</span>
        </label>
      )}
    </section>
  );
}
