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

/** Tools that currently have behaviour in the shell (viewport or paint). Labels via P6-20. */
const LIVE_TOOLS = [
  { id: 'move', labelKey: 'tool.move' as const, cursor: 'move' },
  { id: 'crop', labelKey: 'tool.crop' as const, cursor: 'crosshair' },
  { id: 'brush', labelKey: 'tool.brush' as const, cursor: 'crosshair' },
  { id: 'pencil', labelKey: 'tool.pencil' as const, cursor: 'crosshair' },
  { id: 'eraser', labelKey: 'tool.eraser' as const, cursor: 'cell' },
  { id: 'backgroundEraser', labelKey: 'tool.backgroundEraser' as const, cursor: 'cell' },
  { id: 'magicEraser', labelKey: 'tool.magicEraser' as const, cursor: 'cell' },
  { id: 'clone', labelKey: 'tool.clone' as const, cursor: 'crosshair' },
  { id: 'spotHeal', labelKey: 'tool.spotHeal' as const, cursor: 'crosshair' },
  { id: 'heal', labelKey: 'tool.heal' as const, cursor: 'crosshair' },
  { id: 'patch', labelKey: 'tool.patch' as const, cursor: 'crosshair' },
  { id: 'redEye', labelKey: 'tool.redEye' as const, cursor: 'crosshair' },
  { id: 'smudge', labelKey: 'tool.smudge' as const, cursor: 'cell' },
  { id: 'bucket', labelKey: 'tool.bucket' as const, cursor: 'cell' },
  { id: 'wand', labelKey: 'tool.wand' as const, cursor: 'cell' },
  { id: 'quickSelect', labelKey: 'tool.quickSelect' as const, cursor: 'crosshair' },
  { id: 'gradient', labelKey: 'tool.gradient' as const, cursor: 'crosshair' },
  { id: 'eyedropper', labelKey: 'tool.eyedropper' as const, cursor: 'crosshair' },
  { id: 'colorSampler', labelKey: 'tool.colorSampler' as const, cursor: 'crosshair' },
  { id: 'marquee', labelKey: 'tool.marquee' as const, cursor: 'crosshair' },
  { id: 'ellipse', labelKey: 'tool.ellipse' as const, cursor: 'crosshair' },
  { id: 'lasso', labelKey: 'tool.lasso' as const, cursor: 'crosshair' },
  { id: 'magneticLasso', labelKey: 'tool.magneticLasso' as const, cursor: 'crosshair' },
  { id: 'pen', labelKey: 'tool.pen' as const, cursor: 'crosshair' },
  { id: 'freeformPen', labelKey: 'tool.freeformPen' as const, cursor: 'crosshair' },
  { id: 'curvaturePen', labelKey: 'tool.curvaturePen' as const, cursor: 'crosshair' },
  { id: 'addAnchor', labelKey: 'tool.addAnchor' as const, cursor: 'crosshair' },
  { id: 'deleteAnchor', labelKey: 'tool.deleteAnchor' as const, cursor: 'crosshair' },
  { id: 'convertAnchor', labelKey: 'tool.convertAnchor' as const, cursor: 'crosshair' },
  { id: 'pathSelect', labelKey: 'tool.pathSelect' as const, cursor: 'default' },
  { id: 'type', labelKey: 'tool.type' as const, cursor: 'text' },
  { id: 'shape', labelKey: 'tool.shape' as const, cursor: 'crosshair' },
  { id: 'hand', labelKey: 'tool.hand' as const, cursor: 'grab' },
  { id: 'zoom', labelKey: 'tool.zoom' as const, cursor: 'zoom-in' },
] as const;

function toolLabel(entry: (typeof LIVE_TOOLS)[number]): string {
  return i18n(entry.labelKey);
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
