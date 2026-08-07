/**
 * Left toolbar — **P2-01**, `02` §2.
 *
 * **No decorative tools.** Only list tools with a live pointer path.
 * Marquee/type/etc. return when their machines are wired (not as dead buttons).
 */

import type { ReactNode } from 'react';

import { selectActiveToolId, useSessionStore } from '@psyclone/ui-state';

/** Tools that currently have behaviour in the shell (viewport or paint). */
const LIVE_TOOLS = [
  { id: 'brush', label: 'Brush', cursor: 'crosshair' },
  { id: 'pencil', label: 'Pencil', cursor: 'crosshair' },
  { id: 'eraser', label: 'Eraser', cursor: 'cell' },
  { id: 'clone', label: 'Clone', cursor: 'crosshair' },
  { id: 'smudge', label: 'Smudge', cursor: 'cell' },
  { id: 'bucket', label: 'Bucket', cursor: 'cell' },
  { id: 'wand', label: 'Wand', cursor: 'cell' },
  { id: 'gradient', label: 'Gradient', cursor: 'crosshair' },
  { id: 'eyedropper', label: 'Eyedropper', cursor: 'crosshair' },
  { id: 'marquee', label: 'Marquee', cursor: 'crosshair' },
  { id: 'ellipse', label: 'Ellipse', cursor: 'crosshair' },
  { id: 'lasso', label: 'Lasso', cursor: 'crosshair' },
  { id: 'hand', label: 'Hand', cursor: 'grab' },
  { id: 'zoom', label: 'Zoom', cursor: 'zoom-in' },
] as const;

export function Toolbar(): ReactNode {
  const active = useSessionStore(selectActiveToolId);
  const setActiveTool = useSessionStore((s) => s.setActiveTool);

  return (
    <nav className="psy-toolbar" data-testid="toolbar" aria-label="Tools">
      {LIVE_TOOLS.map((t) => (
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