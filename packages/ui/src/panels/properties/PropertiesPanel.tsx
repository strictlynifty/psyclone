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
      {isShape ? (
        <>
          <hr />
          <ShapePropertiesPanel />
        </>
      ) : (
        <p className="psy-panel-hint">
          Select a shape layer for live shape stroke/fill controls.
        </p>
      )}
    </div>
  );
}
