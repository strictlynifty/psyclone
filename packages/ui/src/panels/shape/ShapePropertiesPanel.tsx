/**
 * Shape Properties — **P3-13** live params for shape layers / tool defaults.
 * Chrome only; re-rasterize goes through paint host (Rule 2).
 */

import { useEffect, useState, type ReactNode } from 'react';

import { useSessionStore } from '@psyclone/ui-state';

import { t } from '../../i18n/index.js';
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
    void (async () => {
      if (!activeId || !layer || layer.kind !== 'shape' || !meta) {
        applyToTool();
        return;
      }
      applyToTool();
      const {
        coreClearLayerRect,
        coreEnsureLayer,
        coreFlattenToCanvas,
        coreLayerContentBounds,
        coreLoadLayerPixels,
        isCorePaintAvailable,
      } = await import('../../viewport/corePaint.js');
      const { rasterizeShape } = await import('../../tools/shape/shapeRaster.js');
      const fg = useSessionStore.getState().foregroundHex ?? '#00cae3';
      const baked = rasterizeShape(
        kind,
        meta.x,
        meta.y,
        meta.x + meta.width,
        meta.y + meta.height,
        { enabled: fill, color: fg },
        {
          enabled: stroke,
          width: strokeWidth,
          color: fg,
          dash,
          cap,
          join,
          align,
        },
      );
      if (!baked || !isCorePaintAvailable()) {
        // Meta-only fallback
        const d = useSessionStore.getState().document;
        const L = d.layers[activeId];
        if (L) {
          useSessionStore.getState().setDocument({
            ...d,
            layers: {
              ...d.layers,
              [activeId]: {
                ...L,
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
        }
        useSessionStore
          .getState()
          .setStatusMessage(
            baked
              ? 'Shape meta updated (core unavailable for re-bake)'
              : 'Shape re-bake failed (empty geometry)',
          );
        return;
      }
      await coreEnsureLayer(activeId, false);
      const b = await coreLayerContentBounds(activeId);
      if (b && b.width > 0) {
        await coreClearLayerRect(activeId, b.x, b.y, b.width, b.height);
      }
      const ok = await coreLoadLayerPixels(
        activeId,
        baked.x,
        baked.y,
        baked.width,
        baked.height,
        baked.pixels,
        { sourceOver: true },
      );
      const d = useSessionStore.getState().document;
      const L = d.layers[activeId];
      if (L) {
        useSessionStore.getState().setDocument({
          ...d,
          layers: {
            ...d.layers,
            [activeId]: {
              ...L,
              kind: 'shape',
              shapeMeta: {
                ...meta,
                shapeKind: kind,
                x: baked.x,
                y: baked.y,
                width: baked.width,
                height: baked.height,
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
      }
      const canvas = document.querySelector<HTMLCanvasElement>(
        '[data-testid="document-canvas"]',
      );
      const v = useSessionStore.getState().view;
      if (ok && canvas) {
        await coreFlattenToCanvas(
          canvas,
          d.width,
          d.height,
          v.zoom,
          v.panX,
          v.panY,
          { preferDirty: false },
        );
      }
      useSessionStore
        .getState()
        .setStatusMessage(
          ok
            ? `Shape re-baked “${layer.name}” · ${baked.width}×${baked.height}`
            : 'Shape re-bake load failed',
        );
    })();
  };

  return (
    <div className="psy-shape-props" data-testid="shape-properties-panel">
      <div className="psy-layers-header">
        <span>{t('shape.heading')}</span>
      </div>
      <p className="psy-panel-hint" style={{ fontSize: 11, opacity: 0.75 }}>
        {meta
          ? t('shape.live', {
              name: layer?.name ?? 'shape',
              w: meta.width,
              h: meta.height,
            })
          : t('shape.toolDefaults')}
      </p>
      <label className="psy-options-control" style={{ display: 'flex', gap: 8, marginBottom: 6 }}>
        <span className="psy-options-label" style={{ minWidth: 64 }}>
          {t('shape.kind')}
        </span>
        <select
          data-testid="shape-prop-kind"
          value={kind}
          onChange={(e) => setKind(e.target.value as ShapeKind)}
        >
          <option value="rect">{t('shape.rect')}</option>
          <option value="ellipse">{t('shape.ellipse')}</option>
          <option value="polygon">{t('shape.polygon')}</option>
          <option value="line">{t('shape.line')}</option>
        </select>
      </label>
      <label style={{ display: 'flex', gap: 6, fontSize: 12, marginBottom: 4 }}>
        <input
          type="checkbox"
          checked={fill}
          data-testid="shape-prop-fill"
          onChange={(e) => setFill(e.target.checked)}
        />
        {t('shape.fill')}
      </label>
      <label style={{ display: 'flex', gap: 6, fontSize: 12, marginBottom: 4 }}>
        <input
          type="checkbox"
          checked={stroke}
          data-testid="shape-prop-stroke"
          onChange={(e) => setStroke(e.target.checked)}
        />
        {t('shape.stroke')}
      </label>
      <label className="psy-options-control" style={{ display: 'flex', gap: 8, marginBottom: 6 }}>
        <span className="psy-options-label" style={{ minWidth: 64 }}>
          {t('shape.width')}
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
        {t('shape.apply')}
      </button>
    </div>
  );
}
