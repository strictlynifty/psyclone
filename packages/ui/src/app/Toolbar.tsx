/**
 * Left toolbar — **P2-01**, `02` §2.
 *
 * **No decorative tools.** Only list tools with a live pointer path.
 * Icons: design-mockup/icons.jpg sheet + original SVG (not letter stand-ins).
 */

import type { ReactNode } from 'react';

import { selectActiveToolId, useSessionStore } from '@psyclone/ui-state';

import { t as i18n } from '../i18n/index.js';
import { ToolIcon } from '../icons/toolIcons.js';

/** Tools that currently have behaviour in the shell (viewport or paint). */
const LIVE_TOOLS = [
  { id: 'move', labelKey: 'tool.move' as const, fallback: 'Move', cursor: 'move' },
  { id: 'crop', labelKey: null, fallback: 'Crop', cursor: 'crosshair' },
  { id: 'brush', labelKey: 'tool.brush' as const, fallback: 'Brush', cursor: 'crosshair' },
  { id: 'pencil', labelKey: null, fallback: 'Pencil', cursor: 'crosshair' },
  { id: 'eraser', labelKey: 'tool.eraser' as const, fallback: 'Eraser', cursor: 'cell' },
  { id: 'backgroundEraser', labelKey: null, fallback: 'Background Eraser', cursor: 'cell' },
  { id: 'magicEraser', labelKey: null, fallback: 'Magic Eraser', cursor: 'cell' },
  { id: 'clone', labelKey: null, fallback: 'Clone', cursor: 'crosshair' },
  { id: 'spotHeal', labelKey: null, fallback: 'Spot Healing', cursor: 'crosshair' },
  { id: 'heal', labelKey: null, fallback: 'Healing Brush', cursor: 'crosshair' },
  { id: 'patch', labelKey: null, fallback: 'Patch', cursor: 'crosshair' },
  { id: 'redEye', labelKey: null, fallback: 'Red Eye', cursor: 'crosshair' },
  { id: 'smudge', labelKey: null, fallback: 'Smudge', cursor: 'cell' },
  { id: 'bucket', labelKey: null, fallback: 'Bucket', cursor: 'cell' },
  { id: 'wand', labelKey: null, fallback: 'Wand', cursor: 'cell' },
  { id: 'quickSelect', labelKey: null, fallback: 'Quick Selection', cursor: 'crosshair' },
  { id: 'gradient', labelKey: null, fallback: 'Gradient', cursor: 'crosshair' },
  { id: 'eyedropper', labelKey: null, fallback: 'Eyedropper', cursor: 'crosshair' },
  { id: 'colorSampler', labelKey: null, fallback: 'Colour Sampler', cursor: 'crosshair' },
  { id: 'marquee', labelKey: null, fallback: 'Marquee', cursor: 'crosshair' },
  { id: 'ellipse', labelKey: null, fallback: 'Ellipse', cursor: 'crosshair' },
  { id: 'lasso', labelKey: null, fallback: 'Lasso', cursor: 'crosshair' },
  { id: 'magneticLasso', labelKey: null, fallback: 'Magnetic Lasso', cursor: 'crosshair' },
  { id: 'pen', labelKey: null, fallback: 'Pen', cursor: 'crosshair' },
  { id: 'freeformPen', labelKey: null, fallback: 'Freeform Pen', cursor: 'crosshair' },
  { id: 'curvaturePen', labelKey: null, fallback: 'Curvature Pen', cursor: 'crosshair' },
  { id: 'addAnchor', labelKey: null, fallback: 'Add Anchor', cursor: 'crosshair' },
  { id: 'deleteAnchor', labelKey: null, fallback: 'Delete Anchor', cursor: 'crosshair' },
  { id: 'convertAnchor', labelKey: null, fallback: 'Convert Anchor', cursor: 'crosshair' },
  { id: 'pathSelect', labelKey: null, fallback: 'Direct Select', cursor: 'default' },
  { id: 'type', labelKey: null, fallback: 'Type', cursor: 'text' },
  { id: 'shape', labelKey: null, fallback: 'Shape', cursor: 'crosshair' },
  { id: 'hand', labelKey: 'tool.hand' as const, fallback: 'Hand', cursor: 'grab' },
  { id: 'zoom', labelKey: 'tool.zoom' as const, fallback: 'Zoom', cursor: 'zoom-in' },
] as const;

function toolLabel(entry: (typeof LIVE_TOOLS)[number]): string {
  if (entry.labelKey) {
    const s = i18n(entry.labelKey);
    if (s !== entry.labelKey) return s;
  }
  return entry.fallback;
}

export function Toolbar(): ReactNode {
  const active = useSessionStore(selectActiveToolId);
  const setActiveTool = useSessionStore((s) => s.setActiveTool);

  return (
    <nav className="psy-toolbar" data-testid="toolbar" aria-label={i18n('a11y.tools')}>
      {LIVE_TOOLS.map((tool) => {
        const label = toolLabel(tool);
        return (
          <button
            key={tool.id}
            type="button"
            title={label}
            aria-label={label}
            aria-pressed={active === tool.id}
            className={
              active === tool.id ? 'psy-tool-btn psy-tool-btn-active' : 'psy-tool-btn'
            }
            data-testid={`tool-${tool.id}`}
            onClick={() => {
              setActiveTool(tool.id);
            }}
          >
            <ToolIcon id={tool.id} label={label} />
          </button>
        );
      })}
    </nav>
  );
}
