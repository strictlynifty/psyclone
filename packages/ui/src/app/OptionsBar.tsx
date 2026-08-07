/**
 * OptionsBar — **P2-03**, `02` §5.2.
 *
 * Brush / eraser / bucket controls are live-bound to session state.
 * Foreground colour drives brush, fill, and paint bucket.
 */

import type { ReactNode } from 'react';

import {
  selectActiveToolId,
  selectBrush,
  selectBucket,
  selectForegroundHex,
  useSessionStore,
} from '@psyclone/ui-state';

export function OptionsBar(): ReactNode {
  const toolId = useSessionStore(selectActiveToolId);
  const brush = useSessionStore(selectBrush);
  const bucket = useSessionStore(selectBucket);
  const fg = useSessionStore(selectForegroundHex);
  const setBrush = useSessionStore((s) => s.setBrush);
  const setBucket = useSessionStore((s) => s.setBucket);
  const setForegroundHex = useSessionStore((s) => s.setForegroundHex);

  return (
    <div className="psy-options-bar" data-testid="options-bar" data-tool={toolId}>
      <span className="psy-options-tool">{toolId}</span>
      <label className="psy-options-control" data-control="foreground">
        <span className="psy-options-label">FG</span>
        <input
          type="color"
          value={fg}
          aria-label="Foreground colour"
          data-testid="foreground-color"
          onChange={(e) => {
            setForegroundHex(e.target.value);
          }}
        />
      </label>
      {toolId === 'brush' ||
      toolId === 'eraser' ||
      toolId === 'pencil' ||
      toolId === 'clone' ||
      toolId === 'smudge' ? (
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
      ) : toolId === 'bucket' ? (
        <label className="psy-options-control" data-control="tolerance">
          <span className="psy-options-label">Tolerance</span>
          <input
            type="number"
            min={0}
            max={255}
            value={bucket.tolerance}
            aria-label="Tolerance"
            className="psy-options-number"
            data-testid="bucket-tolerance"
            onChange={(e) => {
              setBucket({ tolerance: Number(e.target.value) || 0 });
            }}
          />
        </label>
      ) : toolId === 'marquee' ? (
        <span className="psy-options-label" style={{ opacity: 0.7 }}>
          Drag rect · Esc clear · Delete cuts · Enter crops canvas
        </span>
      ) : toolId === 'clone' ? (
        <span className="psy-options-label" style={{ opacity: 0.7 }}>
          Alt-click source · drag to paint clone
        </span>
      ) : toolId === 'smudge' ? (
        <span className="psy-options-label" style={{ opacity: 0.7 }}>
          Drag to smear · size/flow from options
        </span>
      ) : toolId === 'gradient' ? (
        <span className="psy-options-label" style={{ opacity: 0.7 }}>
          Drag FG→transparent · Shift = radial
        </span>
      ) : toolId === 'lasso' ? (
        <span className="psy-options-label" style={{ opacity: 0.7 }}>
          Click points · Enter/double-click close · Esc cancel
        </span>
      ) : toolId === 'ellipse' ? (
        <span className="psy-options-label" style={{ opacity: 0.7 }}>
          Drag elliptical selection
        </span>
      ) : toolId === 'wand' ? (
        <label className="psy-options-control" data-control="tolerance">
          <span className="psy-options-label">Tolerance</span>
          <input
            type="number"
            min={0}
            max={255}
            value={bucket.tolerance}
            aria-label="Wand tolerance"
            className="psy-options-number"
            data-testid="wand-tolerance"
            onChange={(e) => {
              setBucket({ tolerance: Number(e.target.value) || 0 });
            }}
          />
        </label>
      ) : toolId === 'eyedropper' ? (
        <span className="psy-options-label" style={{ opacity: 0.7 }}>
          Click to sample FG colour from composite
        </span>
      ) : (
        <span className="psy-options-label" style={{ opacity: 0.7 }}>
          No extra options for {toolId}
        </span>
      )}
    </div>
  );
}
