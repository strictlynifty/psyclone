/**
 * Single-parameter filter dialog — **P3-20** (Gaussian Blur etc.).
 * Live radius control; Apply / Cancel. No pixels in React.
 */

import { useEffect, useState, type ReactNode } from 'react';

import { t } from '../i18n/index.js';

export interface FilterParamDialogProps {
  readonly open: boolean;
  readonly title: string;
  readonly paramLabel: string;
  readonly initial: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly onCancel: () => void;
  readonly onApply: (param: number) => void;
}

export function FilterParamDialog({
  open,
  title,
  paramLabel,
  initial,
  min,
  max,
  step,
  onCancel,
  onApply,
}: FilterParamDialogProps): ReactNode {
  const [value, setValue] = useState(initial);
  useEffect(() => {
    if (open) setValue(initial);
  }, [open, initial, title]);
  if (!open) return null;

  return (
    <div
      className="psy-modal-backdrop"
      data-testid="filter-param-dialog"
      role="dialog"
      aria-label={title}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.5)',
        zIndex: 10001,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div
        style={{
          width: 320,
          background: 'var(--psy-bg-panel, #1a1d21)',
          border: '1px solid var(--psy-border, #444)',
          borderRadius: 6,
          padding: 14,
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
      >
        <strong data-testid="filter-param-title">{title}</strong>
        <label className="psy-prefs-row">
          {paramLabel}
          <input
            type="range"
            min={min}
            max={max}
            step={step}
            value={value}
            data-testid="filter-param-range"
            onChange={(e) => setValue(Number(e.target.value))}
          />
          <input
            type="number"
            min={min}
            max={max}
            step={step}
            value={value}
            data-testid="filter-param-number"
            onChange={(e) => setValue(Number(e.target.value))}
          />
        </label>
        <footer style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" className="psy-layer-blend" onClick={onCancel}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="psy-layer-blend"
            data-testid="filter-param-apply"
            onClick={() => onApply(value)}
          >
            {t('common.ok')}
          </button>
        </footer>
      </div>
    </div>
  );
}

/** Clamp filter param for dialogs. */
export function clampFilterParam(
  n: number,
  min: number,
  max: number,
  fallback: number,
): number {
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}
