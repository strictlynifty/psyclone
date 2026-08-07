/**
 * Left toolbar — **P2-01**, `02` §2.
 */

import type { ReactNode } from 'react';

import { selectActiveToolId, useSessionStore } from '@psyclone/ui-state';

import { BUILTIN_TOOLS } from '../tools/framework.js';

const EXTRA = [
  { id: 'brush', label: 'Brush', cursor: 'crosshair' },
  { id: 'marquee', label: 'Marquee', cursor: 'crosshair' },
] as const;

export function Toolbar(): ReactNode {
  const active = useSessionStore(selectActiveToolId);
  const setActiveTool = useSessionStore((s) => s.setActiveTool);
  const tools = [
    ...BUILTIN_TOOLS.map((t) => ({ id: t.id, label: t.label })),
    ...EXTRA,
  ];

  return (
    <nav className="psy-toolbar" data-testid="toolbar" aria-label="Tools">
      {tools.map((t) => (
        <button
          key={t.id}
          type="button"
          title={t.label}
          aria-label={t.label}
          aria-pressed={active === t.id}
          className={active === t.id ? 'psy-tool-btn psy-tool-btn-active' : 'psy-tool-btn'}
          data-testid={`tool-${t.id}`}
          onClick={() => {
            setActiveTool(t.id);
          }}
        >
          {t.label.slice(0, 1)}
        </button>
      ))}
    </nav>
  );
}