/**
 * Shape Properties — **P3-13** live params for shape layers / tool defaults.
 * Chrome only; re-rasterize goes through paint host (Rule 2).
 */

import { useEffect, useState, type ReactNode } from 'react';

import { useSessionStore } from '@psyclone/ui-state';

import type { ShapeKind } from '../../tools/shape/shapeRaster.js';
import { shapeToolSettings } from '../../viewport/useShapeTool.js';

export function ShapePropertiesPanel(): ReactNode {
  const activeId = useSessionStore((s) => s.document.activeLayerId);
  const layer = useSessionStore((s) =>
    s.document.activeLayerId
      ? s.document.layers[s.document.activeLayerId]
      : undefined,
  );
  const meta = layer?.kind === 'shape' ? layer.shapeMeta : undefined;

  const [kind, setKind] = useState<ShapeKind>(shapeToolSettings.kind);
  const [fill, setFill] = useState(shapeToolSettings.fill);
  const [stroke, setStroke] = useState(shapeToolSettings.stroke);
  const [strokeWidth, setStrokeWidth] = useState(shapeToolSettings.strokeWidth);
  const [dash, setDash] = useState(shapeToolSettings.dash);
  const [cap, setCap] = useState(shapeToolSettings.cap);
  const [join, setJoin] = useState(shapeToolSettings.join);
  const [align, setAlign] = useState(shapeToolSettings.align);
  const [cornerRadius, setCornerRadius] = useState(shapeToolSettings.cornerRadius);

  // Seed from active shape layer when selection changes.
  useEffect(() => {
    if (meta) {
      const k = (
        ['rect', 'ellipse', 'polygon', 'line'].includes(meta.shapeKind)
          ? meta.shapeKind
          : 'rect'
      ) as ShapeKind;
      setKind(k);
      setFill(meta.fill);
      setStroke(meta.stroke);
      setStrokeWidth(meta.strokeWidth ?? 2);
      setDash(meta.dash ?? false);
      setCap(meta.strokeCap ?? 'butt');
      setJoin(meta.strokeJoin ?? 'miter');
      setAlign(meta.strokeAlign ?? 'center');
    } else {
      setKind(shapeToolSettings.kind);
      setFill(shapeToolSettings.fill);
      setStroke(shapeToolSettings.stroke);
      setStrokeWidth(shapeToolSettings.strokeWidth);
      setDash(shapeToolSettings.dash);
      setCap(shapeToolSettings.cap);
      setJoin(shapeToolSettings.join);
      setAlign(shapeToolSettings.align);
      setCornerRadius(shapeToolSettings.cornerRadius);
    }
  }, [activeId, meta]);

  const applyToTool = (): void => {
    shapeToolSettings.kind = kind;
    shapeToolSettings.fill = fill;
    shapeToolSettings.stroke = stroke;
    shapeToolSettings.strokeWidth = strokeWidth;
    shapeToolSettings.dash = dash;
    shapeToolSettings.cap = cap;
    shapeToolSettings.join = join;
    shapeToolSettings.align = align;
    shapeToolSettings.cornerRadius = cornerRadius;
    useSessionStore
      .getState()
      .setStatusMessage(
        meta
          ? `Shape props applied to tool · re-edit “${layer?.name ?? 'shape'}” to re-bake tiles`
          : `Shape tool: ${kind} · stroke ${strokeWidth}px`,
      );
  };

  const applyMetaOnly = (): void => {
    if (!activeId || !layer || layer.kind !== 'shape' || !meta) {
      applyToTool();
      return;
    }
    const d = useSessionStore.getState().document;
    useSessionStore.getState().setDocument({
      ...d,
      layers: {
        ...d.layers,
        [activeId]: {
          ...layer,
          shapeMeta: {
            ...meta,
            shapeKind: kind,
            fill,
            stroke,
            strokeWidth,
            strokeCap: cap,
            strokeJoin: join,
            strokeAlign: align,
            dash,
          },
        },
      },
      revision: d.revision + 1,
      dirty: true,
    });
    applyToTool();
    useSessionStore
      .getState()
      .setStatusMessage(
        `Shape meta updated on “${layer.name}” · double-click shape or re-draw to re-bake`,
      );
  };

  return (
    <div className="psy-shape-props" data-testid="shape-properties-panel">
      <div className="psy-layers-header">
        <span>Shape</span>
      </div>
      <p className="psy-panel-hint" style={{ fontSize: 11, opacity: 0.75 }}>
        {meta
          ? `Live shape “${layer?.name}” ${meta.width}×${meta.height}`
          : 'Tool defaults (no shape layer selected)'}
      </p>
      <label className="psy-options-control" style={{ display: 'flex', gap: 8, marginBottom: 6 }}>
        <span className="psy-options-label" style={{ minWidth: 64 }}>
          Kind
        </span>
        <select
          data-testid="shape-prop-kind"
          value={kind}
          onChange={(e) => setKind(e.target.value as ShapeKind)}
        >
          <option value="rect">Rectangle</option>
          <option value="ellipse">Ellipse</option>
          <option value="polygon">Polygon</option>
          <option value="line">Line</option>
        </select>
      </label>
      <label style={{ display: 'flex', gap: 6, fontSize: 12, marginBottom: 4 }}>
        <input
          type="checkbox"
          checked={fill}
          data-testid="shape-prop-fill"
          onChange={(e) => setFill(e.target.checked)}
        />
        Fill
      </label>
      <label style={{ display: 'flex', gap: 6, fontSize: 12, marginBottom: 4 }}>
        <input
          type="checkbox"
          checked={stroke}
          data-testid="shape-prop-stroke"
          onChange={(e) => setStroke(e.target.checked)}
        />
        Stroke
      </label>
      <label className="psy-options-control" style={{ display: 'flex', gap: 8, marginBottom: 6 }}>
        <span className="psy-options-label" style={{ minWidth: 64 }}>
          Width
        </span>
        <input
          type="number"
          min={0}
          max={64}
          value={strokeWidth}
          data-testid="shape-prop-width"
          onChange={(e) => setStrokeWidth(Number(e.target.value) || 0)}
          style={{ width: 64 }}
        />
      </label>
      <label className="psy-options-control" style={{ display: 'flex', gap: 8, marginBottom: 6 }}>
        <span className="psy-options-label" style={{ minWidth: 64 }}>
          Cap
        </span>
        <select
          value={cap}
          data-testid="shape-prop-cap"
          onChange={(e) => setCap(e.target.value as typeof cap)}
        >
          <option value="butt">Butt</option>
          <option value="round">Round</option>
          <option value="square">Square</option>
        </select>
      </label>
      <label className="psy-options-control" style={{ display: 'flex', gap: 8, marginBottom: 6 }}>
        <span className="psy-options-label" style={{ minWidth: 64 }}>
          Join
        </span>
        <select
          value={join}
          data-testid="shape-prop-join"
          onChange={(e) => setJoin(e.target.value as typeof join)}
        >
          <option value="miter">Miter</option>
          <option value="round">Round</option>
          <option value="bevel">Bevel</option>
        </select>
      </label>
      <label className="psy-options-control" style={{ display: 'flex', gap: 8, marginBottom: 6 }}>
        <span className="psy-options-label" style={{ minWidth: 64 }}>
          Align
        </span>
        <select
          value={align}
          data-testid="shape-prop-align"
          onChange={(e) => setAlign(e.target.value as typeof align)}
        >
          <option value="center">Center</option>
          <option value="inside">Inside</option>
          <option value="outside">Outside</option>
        </select>
      </label>
      <label style={{ display: 'flex', gap: 6, fontSize: 12, marginBottom: 8 }}>
        <input
          type="checkbox"
          checked={dash}
          data-testid="shape-prop-dash"
          onChange={(e) => setDash(e.target.checked)}
        />
        Dashed stroke
      </label>
      <label className="psy-options-control" style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
        <span className="psy-options-label" style={{ minWidth: 64 }}>
          Radius
        </span>
        <input
          type="number"
          min={0}
          max={256}
          value={cornerRadius}
          data-testid="shape-prop-radius"
          onChange={(e) => setCornerRadius(Number(e.target.value) || 0)}
          style={{ width: 64 }}
        />
      </label>
      <button type="button" data-testid="shape-prop-apply" onClick={applyMetaOnly}>
        Apply
      </button>
    </div>
  );
}
