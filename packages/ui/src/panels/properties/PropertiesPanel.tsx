/**
 * Properties panel — active layer chrome (**P3 / mockup Properties | Layer**).
 * Numbers and structure only — no pixels (Spine Rule 2).
 */

import type { ReactNode } from 'react';

import {
  selectDocument,
  useSessionStore,
} from '@psyclone/ui-state';

import { ShapePropertiesPanel } from '../shape/ShapePropertiesPanel.js';

export function PropertiesPanel(): ReactNode {
  const doc = useSessionStore(selectDocument);
  const id = doc.activeLayerId;
  const layer = id ? doc.layers[id] : null;

  if (!layer) {
    return (
      <div className="psy-props-panel" data-testid="properties-panel">
        <p className="psy-panel-hint">No active layer</p>
      </div>
    );
  }

  const isShape = layer.kind === 'shape';
  const isType = layer.kind === 'type';
  const tm = layer.typeMeta;

  return (
    <div className="psy-props-panel" data-testid="properties-panel">
      <h3 className="psy-panel-heading">Layer</h3>
      <dl className="psy-info-grid">
        <dt>Name</dt>
        <dd data-testid="props-layer-name">{layer.name}</dd>
        <dt>Kind</dt>
        <dd data-testid="props-layer-kind">{layer.kind}</dd>
        <dt>Opacity</dt>
        <dd data-testid="props-layer-opacity">
          {Math.round((layer.opacity / 255) * 100)}%
        </dd>
        <dt>Fill</dt>
        <dd data-testid="props-layer-fill">
          {Math.round(((layer.fillOpacity ?? 255) / 255) * 100)}%
        </dd>
        <dt>Blend</dt>
        <dd data-testid="props-layer-blend">{layer.blendMode || 'norm'}</dd>
        <dt>Visible</dt>
        <dd data-testid="props-layer-visible">
          {layer.visible === false ? 'No' : 'Yes'}
        </dd>
        <dt>Lock</dt>
        <dd data-testid="props-layer-locked">
          {layer.locked ? 'Yes' : 'No'}
        </dd>
        {layer.clipping ? (
          <>
            <dt>Clip</dt>
            <dd data-testid="props-layer-clip">Yes</dd>
          </>
        ) : null}
        {layer.hasLayerMask ? (
          <>
            <dt>Mask dens</dt>
            <dd data-testid="props-mask-density">
              {layer.maskDensity ?? 255}
            </dd>
          </>
        ) : null}
      </dl>
      {isType && tm ? (
        <>
          <hr />
          <h3 className="psy-panel-heading">Type</h3>
          <dl className="psy-info-grid" data-testid="props-type-meta">
            <dt>Family</dt>
            <dd data-testid="props-type-family">{tm.family}</dd>
            <dt>Size</dt>
            <dd data-testid="props-type-size">{tm.sizePx}px</dd>
            <dt>Leading</dt>
            <dd data-testid="props-type-leading">
              {tm.leading && tm.leading > 0 ? `${tm.leading}px` : 'auto'}
            </dd>
            <dt>Tracking</dt>
            <dd data-testid="props-type-tracking">{tm.tracking ?? 0}</dd>
            <dt>Baseline</dt>
            <dd data-testid="props-type-baseline">{tm.baselineShift ?? 0}px</dd>
            <dt>Scale</dt>
            <dd data-testid="props-type-scale">
              {tm.scaleX ?? 100}% / {tm.scaleY ?? 100}%
            </dd>
            <dt>Color</dt>
            <dd data-testid="props-type-color">{tm.fillHex ?? '—'}</dd>
            <dt>Align</dt>
            <dd data-testid="props-type-align">{tm.align ?? 'left'}</dd>
            <dt>Indent L/R</dt>
            <dd data-testid="props-type-indent">
              {tm.leftIndent ?? 0} / {tm.rightIndent ?? 0}
            </dd>
            <dt>AA</dt>
            <dd data-testid="props-type-aa">{tm.antiAlias ?? 'smooth'}</dd>
            {(tm.underline || tm.strikethrough || tm.smallCaps) && (
              <>
                <dt>Decor</dt>
                <dd data-testid="props-type-decor">
                  {[
                    tm.smallCaps ? 'SC' : null,
                    tm.underline ? 'U' : null,
                    tm.strikethrough ? 'S' : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </dd>
              </>
            )}
            {tm.warpStyle && tm.warpStyle !== 'none' ? (
              <>
                <dt>Warp</dt>
                <dd data-testid="props-type-warp">
                  {tm.warpStyle} {tm.warpBend ?? 50}%
                </dd>
              </>
            ) : null}
            <dt>Text</dt>
            <dd data-testid="props-type-text">
              {(tm.text ?? '').slice(0, 48)}
              {(tm.text?.length ?? 0) > 48 ? '…' : ''}
            </dd>
          </dl>
          <p className="psy-panel-hint">
            Double-click the type layer to re-edit · Character/Paragraph panels
            edit chrome for the next commit.
          </p>
        </>
      ) : null}
      {isShape ? (
        <>
          <hr />
          <ShapePropertiesPanel />
        </>
      ) : !isType ? (
        <p className="psy-panel-hint">
          Select a shape or type layer for live controls.
        </p>
      ) : null}
    </div>
  );
}
