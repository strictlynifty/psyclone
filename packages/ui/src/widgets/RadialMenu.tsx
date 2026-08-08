/**
 * Radial menu — **P5-18**, `02` §13.3. Touch-first, desktop-optional.
 */

import type { ReactNode } from 'react';

import { t } from '../i18n/index.js';

export interface RadialItem {
  readonly id: string;
  readonly label: string;
  readonly angleDeg: number;
}

export interface RadialMenuProps {
  open: boolean;
  x: number;
  y: number;
  items: readonly RadialItem[];
  onSelect: (id: string) => void;
  onClose: () => void;
}

export function RadialMenu({ open, x, y, items, onSelect, onClose }: RadialMenuProps): ReactNode {
  if (!open) return null;
  const r = 88;
  return (
    <div
      role="menu"
      data-testid="radial-menu"
      style={{
        position: 'fixed',
        left: x,
        top: y,
        width: 0,
        height: 0,
        zIndex: 1000,
      }}
    >
      <button
        type="button"
        aria-label={t('a11y.closeRadial')}
        style={{
          position: 'absolute',
          left: -22,
          top: -22,
          width: 44,
          height: 44,
          borderRadius: 22,
        }}
        onClick={onClose}
      >
        ×
      </button>
      {items.map((it) => {
        const rad = (it.angleDeg * Math.PI) / 180;
        const lx = Math.cos(rad) * r - 22;
        const ly = Math.sin(rad) * r - 22;
        return (
          <button
            key={it.id}
            type="button"
            role="menuitem"
            style={{
              position: 'absolute',
              left: lx,
              top: ly,
              minWidth: 44,
              minHeight: 44,
              borderRadius: 22,
            }}
            onClick={() => onSelect(it.id)}
          >
            {it.label}
          </button>
        );
      })}
    </div>
  );
}
