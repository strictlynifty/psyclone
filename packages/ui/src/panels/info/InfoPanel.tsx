/**
 * Info panel — **P3 / 02 §4**: live document readouts (no pixels in React).
 * Sample under pointer via core FlattenRgba 1×1 (throttled).
 */

import { useEffect, useState, type ReactNode } from 'react';

import {
  selectDocument,
  selectPointerDoc,
  selectSelection,
  selectView,
  useSessionStore,
} from '@psyclone/ui-state';

import {
  coreSamplePixel,
  isCorePaintAvailable,
} from '../../viewport/corePaint.js';

function rgbaToHex(r: number, g: number, b: number): string {
  const h = (n: number) => n.toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

export function InfoPanel(): ReactNode {
  const doc = useSessionStore(selectDocument);
  const view = useSessionStore(selectView);
  const pointer = useSessionStore(selectPointerDoc);
  const selection = useSessionStore(selectSelection);
  const tool = useSessionStore((s) => s.activeToolId);
  const status = useSessionStore((s) => s.statusMessage);
  const [sample, setSample] = useState<{
    r: number;
    g: number;
    b: number;
    a: number;
  } | null>(null);

  // Throttled sample under pointer (chrome numbers only — Rule 2).
  useEffect(() => {
    if (!pointer || !isCorePaintAvailable()) {
      setSample(null);
      return;
    }
    let cancelled = false;
    const t = globalThis.setTimeout(() => {
      void coreSamplePixel(pointer.x, pointer.y).then((px) => {
        if (cancelled || !px) return;
        setSample({ r: px[0], g: px[1], b: px[2], a: px[3] });
      });
    }, 80);
    return () => {
      cancelled = true;
      globalThis.clearTimeout(t);
    };
  }, [pointer?.x, pointer?.y, doc.revision]);

  const activeName =
    doc.layers[doc.activeLayerId ?? '']?.name ?? '—';
  const zoomPct = Math.round(view.zoom * 100);

  return (
    <div className="psy-info-panel" data-testid="info-panel">
      <div className="psy-panel-section">
        <h3 className="psy-panel-heading">Document</h3>
        <dl className="psy-info-grid">
          <dt>Size</dt>
          <dd data-testid="info-doc-size">
            {doc.width} × {doc.height} px
          </dd>
          <dt>Zoom</dt>
          <dd data-testid="info-zoom">{zoomPct}%</dd>
          <dt>Title</dt>
          <dd data-testid="info-title">{doc.title || 'Untitled'}</dd>
        </dl>
      </div>
      <div className="psy-panel-section">
        <h3 className="psy-panel-heading">Pointer</h3>
        <dl className="psy-info-grid">
          <dt>X</dt>
          <dd data-testid="info-x">{pointer ? pointer.x : '—'}</dd>
          <dt>Y</dt>
          <dd data-testid="info-y">{pointer ? pointer.y : '—'}</dd>
          <dt>RGB</dt>
          <dd data-testid="info-rgb">
            {sample
              ? `${sample.r}, ${sample.g}, ${sample.b}`
              : '—'}
          </dd>
          <dt>Hex</dt>
          <dd data-testid="info-hex">
            {sample ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span
                  data-testid="info-swatch"
                  style={{
                    width: 14,
                    height: 14,
                    borderRadius: 2,
                    background: rgbaToHex(sample.r, sample.g, sample.b),
                    border: '1px solid var(--psy-border, #555)',
                    display: 'inline-block',
                  }}
                />
                {rgbaToHex(sample.r, sample.g, sample.b)}
                {sample.a < 255 ? ` · α${sample.a}` : ''}
              </span>
            ) : (
              '—'
            )}
          </dd>
        </dl>
      </div>
      <div className="psy-panel-section">
        <h3 className="psy-panel-heading">Selection</h3>
        <dl className="psy-info-grid">
          <dt>Bounds</dt>
          <dd data-testid="info-sel">
            {selection && selection.width > 0
              ? `${selection.x}, ${selection.y} · ${selection.width}×${selection.height}`
              : 'None'}
          </dd>
        </dl>
      </div>
      <div className="psy-panel-section">
        <h3 className="psy-panel-heading">Context</h3>
        <dl className="psy-info-grid">
          <dt>Tool</dt>
          <dd data-testid="info-tool">{tool}</dd>
          <dt>Layer</dt>
          <dd data-testid="info-layer">{activeName}</dd>
          <dt>Hint</dt>
          <dd data-testid="info-hint" className="psy-info-hint">
            {status || '—'}
          </dd>
        </dl>
      </div>
    </div>
  );
}
