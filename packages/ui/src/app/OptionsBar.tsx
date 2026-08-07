/**
 * OptionsBar — **P2-03**, `02` §5.2.
 *
 * Declarative per-tool schema; overflow by collapsePriority later.
 */

import type { ReactNode } from 'react';

import { selectActiveToolId, useSessionStore } from '@psyclone/ui-state';

export type OptionControlKind = 'label' | 'enum' | 'percent' | 'toggle' | 'number';

export interface OptionControl {
  readonly id: string;
  readonly label: string;
  readonly kind: OptionControlKind;
  readonly collapsePriority: number;
  readonly value?: string | number | boolean;
  readonly options?: readonly string[];
}

export interface ToolOptionsSchema {
  readonly toolId: string;
  readonly controls: readonly OptionControl[];
}

/** Built-in schemas for Phase 1/2 tools. */
export const TOOL_OPTIONS: readonly ToolOptionsSchema[] = [
  {
    toolId: 'move',
    controls: [
      { id: 'autoSelect', label: 'Auto-Select', kind: 'toggle', collapsePriority: 1, value: true },
      { id: 'showTransform', label: 'Show Transform Controls', kind: 'toggle', collapsePriority: 2, value: false },
    ],
  },
  {
    toolId: 'brush',
    controls: [
      { id: 'size', label: 'Size', kind: 'number', collapsePriority: 0, value: 20 },
      { id: 'hardness', label: 'Hardness', kind: 'percent', collapsePriority: 0, value: 100 },
      { id: 'opacity', label: 'Opacity', kind: 'percent', collapsePriority: 0, value: 100 },
      { id: 'flow', label: 'Flow', kind: 'percent', collapsePriority: 1, value: 100 },
      {
        id: 'mode',
        label: 'Mode',
        kind: 'enum',
        collapsePriority: 1,
        value: 'Normal',
        options: ['Normal', 'Multiply', 'Screen', 'Overlay'],
      },
    ],
  },
  {
    toolId: 'hand',
    controls: [{ id: 'scroll', label: 'Scroll All Windows', kind: 'toggle', collapsePriority: 2, value: false }],
  },
  {
    toolId: 'zoom',
    controls: [
      { id: 'resizeWindows', label: 'Resize Windows to Fit', kind: 'toggle', collapsePriority: 2, value: false },
      { id: 'zoomAll', label: 'Zoom All Windows', kind: 'toggle', collapsePriority: 2, value: false },
    ],
  },
];

export function schemaForTool(toolId: string): ToolOptionsSchema {
  return (
    TOOL_OPTIONS.find((s) => s.toolId === toolId) ?? {
      toolId,
      controls: [{ id: 'none', label: toolId, kind: 'label', collapsePriority: 0 }],
    }
  );
}

export function OptionsBar(): ReactNode {
  const toolId = useSessionStore(selectActiveToolId);
  const schema = schemaForTool(toolId);

  return (
    <div className="psy-options-bar" data-testid="options-bar" data-tool={toolId}>
      <span className="psy-options-tool">{toolId}</span>
      {schema.controls.map((c) => (
        <label key={c.id} className="psy-options-control" data-control={c.id}>
          <span className="psy-options-label">{c.label}</span>
          {c.kind === 'enum' && c.options ? (
            <select defaultValue={String(c.value ?? '')} aria-label={c.label}>
              {c.options.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          ) : c.kind === 'toggle' ? (
            <input type="checkbox" defaultChecked={Boolean(c.value)} aria-label={c.label} />
          ) : c.kind === 'label' ? null : (
            <input
              type="number"
              defaultValue={typeof c.value === 'number' ? c.value : 0}
              aria-label={c.label}
              className="psy-options-number"
            />
          )}
        </label>
      ))}
    </div>
  );
}