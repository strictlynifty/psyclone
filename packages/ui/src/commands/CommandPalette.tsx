/**
 * Command palette — **P6 residual / `02` § keyboard-first**.
 * Searchable list of registered commands (chrome only; Rule 2).
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import {
  allCommands,
  runCommand,
  type CommandDescriptor,
} from '@psyclone/ui-state';

import { t } from '../i18n/index.js';

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

function scoreMatch(query: string, label: string, id: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return 1;
  const L = label.toLowerCase();
  const I = id.toLowerCase();
  if (L === q || I === q) return 100;
  if (L.startsWith(q) || I.startsWith(q)) return 80;
  if (L.includes(q) || I.includes(q)) return 50;
  // Token AND match
  const parts = q.split(/\s+/).filter(Boolean);
  if (parts.every((p) => L.includes(p) || I.includes(p))) return 30;
  return 0;
}

export function CommandPalette({ open, onClose }: CommandPaletteProps): ReactNode {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const rows = useMemo(() => {
    const list = allCommands()
      .map((c) => ({
        c,
        score: scoreMatch(query, c.label, c.id),
        enabled: (() => {
          try {
            return c.isEnabled();
          } catch {
            return false;
          }
        })(),
      }))
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score || a.c.label.localeCompare(b.c.label))
      .slice(0, 40);
    return list;
  }, [query, open]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActive(0);
    const t = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.clearTimeout(t);
  }, [open]);

  useEffect(() => {
    setActive(0);
  }, [query]);

  if (!open) return null;

  const run = async (c: CommandDescriptor): Promise<void> => {
    onClose();
    try {
      await runCommand(c.id);
    } catch {
      /* command threw */
    }
  };

  return (
    <div
      role="dialog"
      aria-label={t('cmd.palette') === 'cmd.palette' ? 'Command palette' : t('cmd.palette')}
      data-testid="command-palette"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 90,
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        paddingTop: '12vh',
        background: 'rgba(0,0,0,0.45)',
      }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          width: 'min(520px, 92vw)',
          background: 'var(--psy-panel-bg, #2a2a2a)',
          borderRadius: 8,
          boxShadow: '0 12px 40px rgba(0,0,0,0.45)',
          overflow: 'hidden',
          border: '1px solid var(--psy-border, #444)',
        }}
      >
        <input
          ref={inputRef}
          data-testid="command-palette-input"
          type="search"
          placeholder="Type a command…"
          value={query}
          aria-autocomplete="list"
          aria-controls="command-palette-list"
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              onClose();
              return;
            }
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActive((i) => Math.min(rows.length - 1, i + 1));
              return;
            }
            if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActive((i) => Math.max(0, i - 1));
              return;
            }
            if (e.key === 'Enter') {
              e.preventDefault();
              const row = rows[active];
              if (row?.enabled) void run(row.c);
            }
          }}
          style={{
            width: '100%',
            boxSizing: 'border-box',
            padding: '12px 14px',
            border: 'none',
            borderBottom: '1px solid var(--psy-border, #444)',
            background: 'transparent',
            color: 'inherit',
            fontSize: 15,
            outline: 'none',
          }}
        />
        <ul
          id="command-palette-list"
          role="listbox"
          style={{
            listStyle: 'none',
            margin: 0,
            padding: 4,
            maxHeight: 320,
            overflow: 'auto',
          }}
        >
          {rows.length === 0 ? (
            <li style={{ padding: 12, opacity: 0.7, fontSize: 13 }}>No matching commands</li>
          ) : (
            rows.map((row, i) => (
              <li key={row.c.id} role="option" aria-selected={i === active}>
                <button
                  type="button"
                  data-testid={`command-palette-item-${row.c.id}`}
                  disabled={!row.enabled}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => {
                    if (row.enabled) void run(row.c);
                  }}
                  style={{
                    display: 'flex',
                    width: '100%',
                    textAlign: 'left',
                    gap: 8,
                    padding: '8px 10px',
                    border: 'none',
                    borderRadius: 4,
                    background:
                      i === active
                        ? 'var(--psy-bg-selected, rgba(80,120,200,0.25))'
                        : 'transparent',
                    color: 'inherit',
                    opacity: row.enabled ? 1 : 0.45,
                    cursor: row.enabled ? 'pointer' : 'not-allowed',
                    fontSize: 13,
                  }}
                >
                  <span style={{ flex: 1 }}>{row.c.label}</span>
                  <span style={{ opacity: 0.55, fontSize: 11 }}>
                    {row.c.accelerator ?? row.c.menuPath.join(' ▸ ')}
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}
