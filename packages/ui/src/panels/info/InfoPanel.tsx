/**
 * Info panel — **P3 / 02 §4**: live document readouts (no pixels in React).
 * Sample under pointer via core FlattenRgba 1×1 (throttled).
 * Colour Samplers: up to MAX pins (Eyedropper Shift-click / sampler tool).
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
  COLOR_SAMPLERS_CHANGED,
  addColorSampler,
  clearColorSamplers,
  listColorSamplers,
  MAX_COLOR_SAMPLERS,
  removeColorSampler,
  updateColorSamplerRgba,
  type ColorSampler,
} from '../../color/colorSamplers.js';
import { t } from '../../i18n/index.js';
import {
  coreSamplePixel,
  isCorePaintAvailable,
} from '../../viewport/corePaint.js';
import { formatHex, formatRgbLine } from './infoFormat.js';

function rgbaToHex(r: number, g: number, b: number): string {
  return formatHex(r, g, b);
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
  const [samplers, setSamplers] = useState<readonly ColorSampler[]>(() =>
    listColorSamplers(),
  );

  // Sync sampler list when pins change.
  useEffect(() => {
    const sync = (): void => setSamplers([...listColorSamplers()]);
    window.addEventListener(COLOR_SAMPLERS_CHANGED, sync);
    return () => window.removeEventListener(COLOR_SAMPLERS_CHANGED, sync);
  }, []);

  // Refresh sampler RGB on document revision (numbers only).
  useEffect(() => {
    if (!isCorePaintAvailable() || samplers.length === 0) return;
    let cancelled = false;
    void (async () => {
      for (const s of listColorSamplers()) {
        if (cancelled) return;
        const px = await coreSamplePixel(s.x, s.y);
        if (px) updateColorSamplerRgba(s.id, [px[0], px[1], px[2], px[3]]);
      }
      if (!cancelled) setSamplers([...listColorSamplers()]);
    })();
    return () => {
      cancelled = true;
    };
  }, [doc.revision, samplers.length]);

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
        <h3 className="psy-panel-heading">{t('info.document')}</h3>
        <dl className="psy-info-grid">
          <dt>{t('info.size')}</dt>
          <dd data-testid="info-doc-size">
            {doc.width} × {doc.height} px
          </dd>
          <dt>{t('info.mode')}</dt>
          <dd data-testid="info-mode">RGB / 8-bit</dd>
          <dt>{t('info.profile')}</dt>
          <dd data-testid="info-profile">
            {doc.colorSpace ?? 'srgb'}
          </dd>
          <dt>{t('panel.layers')}</dt>
          <dd data-testid="info-layer-count">{doc.roots.length}</dd>
          <dt>{t('info.active')}</dt>
          <dd data-testid="info-active-layer">{activeName}</dd>
          <dt>{t('info.zoom')}</dt>
          <dd data-testid="info-zoom">{zoomPct}%</dd>
          <dt>{t('info.title')}</dt>
          <dd data-testid="info-title">{doc.title || t('info.untitled')}</dd>
        </dl>
      </div>
      <div className="psy-panel-section">
        <h3 className="psy-panel-heading">{t('info.pointer')}</h3>
        <dl className="psy-info-grid">
          <dt>X</dt>
          <dd data-testid="info-x">{pointer ? pointer.x : '—'}</dd>
          <dt>Y</dt>
          <dd data-testid="info-y">{pointer ? pointer.y : '—'}</dd>
          <dt>RGB</dt>
          <dd data-testid="info-rgb">
            {sample
              ? formatRgbLine(sample.r, sample.g, sample.b, sample.a)
              : '—'}
          </dd>
          <dt>{t('a11y.hex')}</dt>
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
      <div className="psy-panel-section" data-testid="info-samplers">
        <h3 className="psy-panel-heading">
          {t('info.samplers')} ({samplers.length}/{MAX_COLOR_SAMPLERS})
        </h3>
        <p className="psy-panel-hint">
          {t('info.samplersHint', { max: MAX_COLOR_SAMPLERS })}
        </p>
        <button
          type="button"
          className="psy-layer-blend"
          data-testid="info-sampler-add-pointer"
          disabled={!pointer || !isCorePaintAvailable()}
          onClick={() => {
            if (!pointer || !isCorePaintAvailable()) return;
            void coreSamplePixel(pointer.x, pointer.y).then((px) => {
              if (!px) return;
              addColorSampler(pointer.x, pointer.y, [
                px[0],
                px[1],
                px[2],
                px[3],
              ]);
              setSamplers([...listColorSamplers()]);
              useSessionStore
                .getState()
                .setStatusMessage(
                  `Colour Sampler @ (${pointer.x},${pointer.y})`,
                );
            });
          }}
        >
          {t('info.addAtPointer')}
        </button>
        {samplers.length === 0 ? (
          <p className="psy-panel-hint">{t('info.noSamplers')}</p>
        ) : (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {samplers.map((s, i) => (
              <li
                key={s.id}
                data-testid={`info-sampler-${i}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  marginBottom: 4,
                  fontSize: 11,
                }}
              >
                <span
                  style={{
                    width: 12,
                    height: 12,
                    borderRadius: 2,
                    background: rgbaToHex(s.r, s.g, s.b),
                    border: '1px solid var(--psy-border, #555)',
                    flexShrink: 0,
                  }}
                />
                <span style={{ flex: 1 }}>
                  #{i + 1} ({s.x},{s.y}) {formatRgbLine(s.r, s.g, s.b, s.a)}{' '}
                  {rgbaToHex(s.r, s.g, s.b)}
                </span>
                <button
                  type="button"
                  className="psy-layer-blend"
                  data-testid={`info-sampler-remove-${i}`}
                  onClick={() => {
                    removeColorSampler(s.id);
                    setSamplers([...listColorSamplers()]);
                  }}
                  title={t('info.removeSampler')}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
        {samplers.length > 0 ? (
          <button
            type="button"
            className="psy-layer-blend"
            data-testid="info-samplers-clear"
            onClick={() => {
              clearColorSamplers();
              setSamplers([]);
            }}
          >
            Clear Samplers
          </button>
        ) : null}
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
