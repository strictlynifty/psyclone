/**
 * Left toolbar — **P2-01**, `02` §2.
 *
 * **No decorative tools.** Only list tools with a live pointer path.
 * Icons: design-mockup/icons.jpg sheet + original SVG (not letter stand-ins).
 */

import type { ReactNode } from 'react';

import { selectActiveToolId, useSessionStore } from '@psyclone/ui-state';

import { ToolIcon } from '../icons/toolIcons.js';

/** Tools that currently have behaviour in the shell (viewport or paint). */
const LIVE_TOOLS = [
  { id: 'move', label: 'Move', cursor: 'move' },
  { id: 'crop', label: 'Crop', cursor: 'crosshair' },
  { id: 'brush', label: 'Brush', cursor: 'crosshair' },
  { id: 'pencil', label: 'Pencil', cursor: 'crosshair' },
  { id: 'eraser', label: 'Eraser', cursor: 'cell' },
  { id: 'backgroundEraser', label: 'Background Eraser', cursor: 'cell' },
  { id: 'magicEraser', label: 'Magic Eraser', cursor: 'cell' },
  { id: 'clone', label: 'Clone', cursor: 'crosshair' },
  { id: 'spotHeal', label: 'Spot Healing', cursor: 'crosshair' },
  { id: 'heal', label: 'Healing Brush', cursor: 'crosshair' },
  { id: 'patch', label: 'Patch', cursor: 'crosshair' },
  { id: 'redEye', label: 'Red Eye', cursor: 'crosshair' },
  { id: 'smudge', label: 'Smudge', cursor: 'cell' },
  { id: 'bucket', label: 'Bucket', cursor: 'cell' },
  { id: 'wand', label: 'Wand', cursor: 'cell' },
  { id: 'quickSelect', label: 'Quick Selection', cursor: 'crosshair' },
  { id: 'gradient', label: 'Gradient', cursor: 'crosshair' },
  { id: 'eyedropper', label: 'Eyedropper', cursor: 'crosshair' },
  { id: 'colorSampler', label: 'Colour Sampler', cursor: 'crosshair' },
  { id: 'marquee', label: 'Marquee', cursor: 'crosshair' },
  { id: 'ellipse', label: 'Ellipse', cursor: 'crosshair' },
  { id: 'lasso', label: 'Lasso', cursor: 'crosshair' },
  { id: 'magneticLasso', label: 'Magnetic Lasso', cursor: 'crosshair' },
  { id: 'pen', label: 'Pen', cursor: 'crosshair' },
  { id: 'freeformPen', label: 'Freeform Pen', cursor: 'crosshair' },
  { id: 'curvaturePen', label: 'Curvature Pen', cursor: 'crosshair' },
  { id: 'addAnchor', label: 'Add Anchor', cursor: 'crosshair' },
  { id: 'deleteAnchor', label: 'Delete Anchor', cursor: 'crosshair' },
  { id: 'convertAnchor', label: 'Convert Anchor', cursor: 'crosshair' },
  { id: 'pathSelect', label: 'Direct Select', cursor: 'default' },
  { id: 'type', label: 'Type', cursor: 'text' },
  { id: 'shape', label: 'Shape', cursor: 'crosshair' },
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
          <ToolIcon id={t.id} label={t.label} />
        </button>
      ))}
    </nav>
  );
}