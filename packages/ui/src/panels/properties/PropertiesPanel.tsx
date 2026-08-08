/**
 * Properties panel — active layer chrome (**P3 / mockup Properties | Layer**).
 * Numbers and structure only — no pixels (Spine Rule 2).
 */

import type { ReactNode } from 'react';

import {
  selectDocument,
  useSessionStore,
} from '@psyclone/ui-state';

import { t } from '../../i18n/index.js';
import { ShapePropertiesPanel } from '../shape/ShapePropertiesPanel.js';

export function PropertiesPanel(): ReactNode {
  const doc = useSessionStore(selectDocument);
  const id = doc.activeLayerId;
  const layer = id ? doc.layers[id] : null;

  if (!layer) {
    return (
      <div className="psy-props-panel" data-testid="properties-panel">
        <p className="psy-panel-hint">{t('props.noLayer')}</p>
      </div>
    );
  }

  const isShape = layer.kind === 'shape';
  const isType = layer.kind === 'type';
  const tm = layer.typeMeta;
  const yes = t('common.yes');
  const no = t('common.no');

  return (
    <div className="psy-props-panel" data-testid="properties-panel">
      <h3 className="psy-panel-heading">{t('props.layerHeading')}</h3>
      <dl className="psy-info-grid">
        <dt>{t('common.name')}</dt>
        <dd data-testid="props-layer-name">{layer.name}</dd>
        <dt>{t('props.kind')}</dt>
        <dd data-testid="props-layer-kind">{layer.kind}</dd>
        <dt>{t('props.opacity')}</dt>
        <dd data-testid="props-layer-opacity">
          {Math.round((layer.opacity / 255) * 100)}%
        </dd>
        <dt>{t('props.fill')}</dt>
        <dd data-testid="props-layer-fill">
          {Math.round(((layer.fillOpacity ?? 255) / 255) * 100)}%
        </dd>
        <dt>{t('props.blend')}</dt>
        <dd data-testid="props-layer-blend">{layer.blendMode || 'norm'}</dd>
        <dt>{t('props.visible')}</dt>
        <dd data-testid="props-layer-visible">
          {layer.visible === false ? no : yes}
        </dd>
        <dt>{t('props.lock')}</dt>
        <dd data-testid="props-layer-locked">
          {layer.locked ? yes : no}
        </dd>
        {layer.clipping ? (
          <>
            <dt>{t('props.clip')}</dt>
            <dd data-testid="props-layer-clip">{yes}</dd>
          </>
        ) : null}
        {layer.hasLayerMask ? (
          <>
            <dt>{t('props.maskDens')}</dt>
            <dd data-testid="props-mask-density">
              {layer.maskDensity ?? 255}
            </dd>
          </>
        ) : null}
      </dl>
      {isType && tm ? (
        <>
          <hr />
          <h3 className="psy-panel-heading">{t('props.typeHeading')}</h3>
          <dl className="psy-info-grid" data-testid="props-type-meta">
            <dt>{t('props.family')}</dt>
            <dd data-testid="props-type-family">{tm.family}</dd>
            <dt>{t('props.size')}</dt>
            <dd data-testid="props-type-size">{tm.sizePx}px</dd>
            <dt>{t('props.leading')}</dt>
            <dd data-testid="props-type-leading">
              {tm.leading && tm.leading > 0 ? `${tm.leading}px` : 'auto'}
            </dd>
            <dt>{t('props.tracking')}</dt>
            <dd data-testid="props-type-tracking">{tm.tracking ?? 0}</dd>
            <dt>{t('props.baseline')}</dt>
            <dd data-testid="props-type-baseline">{tm.baselineShift ?? 0}px</dd>
            <dt>{t('props.scale')}</dt>
            <dd data-testid="props-type-scale">
              {tm.scaleX ?? 100}% / {tm.scaleY ?? 100}%
            </dd>
            <dt>{t('props.color')}</dt>
            <dd data-testid="props-type-color">{tm.fillHex ?? '—'}</dd>
            <dt>{t('props.align')}</dt>
            <dd data-testid="props-type-align">{tm.align ?? 'left'}</dd>
            <dt>{t('props.indentLR')}</dt>
            <dd data-testid="props-type-indent">
              {tm.leftIndent ?? 0} / {tm.rightIndent ?? 0}
            </dd>
            <dt>{t('props.aa')}</dt>
            <dd data-testid="props-type-aa">{tm.antiAlias ?? 'smooth'}</dd>
            {(tm.underline || tm.strikethrough || tm.smallCaps) && (
              <>
                <dt>{t('props.decor')}</dt>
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
                <dt>{t('props.warp')}</dt>
                <dd data-testid="props-type-warp">
                  {tm.warpStyle} {tm.warpBend ?? 50}%
                </dd>
              </>
            ) : null}
            <dt>{t('props.text')}</dt>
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
