/**
 * Touch shell layout — **P5-15**, `02` §13.1.
 * 44 pt hit targets, one 320 pt right dock as pinnable sheet, ☰ menu with search.
 * No drag-docking on touch.
 */

import type { ReactNode } from 'react';

import { t } from '../../i18n/index.js';

export interface TouchShellProps {
  menuOpen: boolean;
  dockPinned: boolean;
  menuSearch: string;
  onToggleMenu: () => void;
  onToggleDockPin: () => void;
  onMenuSearch: (q: string) => void;
  canvas: ReactNode;
  dock: ReactNode;
  menuItems: readonly { id: string; label: string }[];
  onMenuItem: (id: string) => void;
}

const HIT = 44; // pt minimum

export function TouchShell({
  menuOpen,
  dockPinned,
  menuSearch,
  onToggleMenu,
  onToggleDockPin,
  onMenuSearch,
  canvas,
  dock,
  menuItems,
  onMenuItem,
}: TouchShellProps): ReactNode {
  const filtered = menuItems.filter((m) =>
    m.label.toLowerCase().includes(menuSearch.toLowerCase()),
  );
  return (
    <div className="psy-touch-shell" data-testid="touch-shell" style={{ minHeight: '100%' }}>
      <header style={{ display: 'flex', gap: 8, minHeight: HIT }}>
        <button
          type="button"
          aria-label={t('a11y.touchMenu')}
          data-testid="touch-menu-btn"
          style={{ minWidth: HIT, minHeight: HIT }}
          onClick={onToggleMenu}
        >
          ☰
        </button>
        <button
          type="button"
          aria-label={dockPinned ? 'Unpin panels' : 'Pin panels'}
          style={{ minWidth: HIT, minHeight: HIT }}
          onClick={onToggleDockPin}
        >
          {dockPinned ? 'Unpin' : 'Pin'}
        </button>
      </header>
      <div style={{ display: 'flex', flex: 1 }}>
        <main style={{ flex: 1 }}>{canvas}</main>
        {(dockPinned || true) && (
          <aside
            data-testid="touch-dock"
            style={{
              width: 320,
              maxWidth: '100%',
              minHeight: HIT,
              borderLeft: '1px solid var(--psy-border, #333)',
            }}
          >
            {dock}
          </aside>
        )}
      </div>
      {menuOpen && (
        <div role="dialog" data-testid="touch-menu-sheet" aria-label={t('a11y.appMenu')}>
          <input
            type="search"
            placeholder={t('touch.searchMenu')}
            value={menuSearch}
            onChange={(e) => onMenuSearch(e.target.value)}
            style={{ minHeight: HIT, width: '100%' }}
          />
          <ul>
            {filtered.map((m) => (
              <li key={m.id}>
                <button
                  type="button"
                  style={{ minHeight: HIT, width: '100%', textAlign: 'left' }}
                  onClick={() => onMenuItem(m.id)}
                >
                  {m.label}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
