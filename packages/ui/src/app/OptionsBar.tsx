/**
 * OptionsBar — **P2-03**, `02` §5.2.
 *
 * Brush controls are live-bound to session `brush` and drive BeginStroke BrushSpec.
 */

import type { ReactNode } from 'react';

import {
  selectActiveToolId,
  selectBrush,
  useSessionStore,
} from '@psyclone/ui-state';

export function OptionsBar(): ReactNode {
  const toolId = useSessionStore(selectActiveToolId);
  const brush = useSessionStore(selectBrush);
  const setBrush = useSessionStore((s) => s.setBrush);

  return (
    <div className="psy-options-bar" data-testid="options-bar" data-tool={toolId}>
      <span className="psy-options-tool">{toolId}</span>
      {toolId === 'brush' || toolId === 'eraser' ? (
        <>
          <label className="psy-options-control" data-control="size">
            <span className="psy-options-label">Size</span>
            <input
              type="number"
              min={1}
              max={500}
              value={brush.sizePx}
              aria-label="Size"
              className="psy-options-number"
              data-testid="brush-size"
              onChange={(e) => {
                setBrush({ sizePx: Number(e.target.value) || 1 });
              }}
            />
          </label>
          <label className="psy-options-control" data-control="hardness">
            <span className="psy-options-label">Hardness</span>
            <input
              type="number"
              min={0}
              max={100}
              value={brush.hardness}
              aria-label="Hardness"
              className="psy-options-number"
              data-testid="brush-hardness"
              onChange={(e) => {
                setBrush({ hardness: Number(e.target.value) || 0 });
              }}
            />
          </label>
          <label className="psy-options-control" data-control="opacity">
            <span className="psy-options-label">Opacity</span>
            <input
              type="number"
              min={0}
              max={100}
              value={brush.opacity}
              aria-label="Opacity"
              className="psy-options-number"
              data-testid="brush-opacity"
              onChange={(e) => {
                setBrush({ opacity: Number(e.target.value) || 0 });
              }}
            />
          </label>
          <label className="psy-options-control" data-control="flow">
            <span className="psy-options-label">Flow</span>
            <input
              type="number"
              min={1}
              max={100}
              value={brush.flow}
              aria-label="Flow"
              className="psy-options-number"
              data-testid="brush-flow"
              onChange={(e) => {
                setBrush({ flow: Number(e.target.value) || 1 });
              }}
            />
          </label>
        </>
      ) : (
        <span className="psy-options-label" style={{ opacity: 0.7 }}>
          No options for {toolId}
        </span>
      )}
    </div>
  );
}