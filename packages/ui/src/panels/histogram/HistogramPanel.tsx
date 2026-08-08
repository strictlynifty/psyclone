/**
 * Histogram panel — **P3 / 01 §6**.
 * Bins only in React state; source RGBA leased briefly from core (Rule 2).
 */

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

import { selectDocument, useSessionStore } from '@psyclone/ui-state';

import { t } from '../../i18n/index.js';
import {
  computeHistogram,
  computeRgbHistograms,
  paintHistogramCanvas,
  paintHistogramRgbCanvas,
  type HistogramChannel,
  type HistogramResult,
} from './histogramBins.js';

const CHANNEL_OPTS: {
  id: HistogramChannel;
  labelKey: string;
  color: string;
}[] = [
  { id: 'rgb', labelKey: 'hist.colors', color: 'rgba(220,220,220,0.95)' },
  { id: 'luma', labelKey: 'hist.luminosity', color: 'rgba(220,220,220,0.95)' },
  { id: 'r', labelKey: 'hist.red', color: 'rgba(255,80,80,0.9)' },
  { id: 'g', labelKey: 'hist.green', color: 'rgba(80,220,100,0.9)' },
  { id: 'b', labelKey: 'hist.blue', color: 'rgba(80,140,255,0.9)' },
  { id: 'a', labelKey: 'hist.alpha', color: 'rgba(180,180,255,0.85)' },
];

export function HistogramPanel(): ReactNode {
  const doc = useSessionStore(selectDocument);
  const [channel, setChannel] = useState<HistogramChannel>('luma');
  const [source, setSource] = useState<'composite' | 'layer'>('composite');
  const [cacheLevel, setCacheLevel] = useState(0);
  const [result, setResult] = useState<HistogramResult | null>(null);
  const [rgbBins, setRgbBins] = useState<{
    r: Uint32Array;
    g: Uint32Array;
    b: Uint32Array;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lastRev = useRef(-1);

  const refresh = useCallback(async () => {
    if (doc.width < 1 || doc.height < 1) {
      setResult(null);
      setRgbBins(null);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const {
        coreFlattenRgbaBytes,
        coreLayerRgba,
        isCorePaintAvailable,
      } = await import('../../viewport/corePaint.js');
      if (!isCorePaintAvailable()) {
        setError(t('hist.offline'));
        setResult(null);
        setRgbBins(null);
        return;
      }
      let rgba: Uint8Array | Uint8ClampedArray | null = null;
      if (source === 'layer' && doc.activeLayerId) {
        const exp = await coreLayerRgba(doc.activeLayerId, false);
        if (exp && exp.rgba.length >= 4) {
          rgba = exp.rgba;
        }
      }
      if (!rgba) {
        rgba = await coreFlattenRgbaBytes(doc.width, doc.height);
      }
      if (!rgba || rgba.length < 4) {
        setError(
          source === 'layer' ? t('hist.noLayerPixels') : t('hist.noComposite'),
        );
        setResult(null);
        setRgbBins(null);
        return;
      }
      // Adversarial: drop the buffer after binning — only bins stay in React.
      if (channel === 'rgb') {
        const triple = computeRgbHistograms(rgba, true, cacheLevel);
        setRgbBins({
          r: triple.r.bins,
          g: triple.g.bins,
          b: triple.b.bins,
        });
        // Stats from luminosity for the readout.
        setResult(computeHistogram(rgba, 'luma', true, cacheLevel));
      } else {
        setRgbBins(null);
        setResult(computeHistogram(rgba, channel, true, cacheLevel));
      }
      lastRev.current = doc.revision;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setResult(null);
      setRgbBins(null);
    } finally {
      setBusy(false);
    }
  }, [
    channel,
    source,
    cacheLevel,
    doc.width,
    doc.height,
    doc.revision,
    doc.activeLayerId,
  ]);

  // Auto-refresh when document revision advances (debounced).
  useEffect(() => {
    if (doc.revision === lastRev.current && result) return;
    const t = globalThis.setTimeout(() => {
      void refresh();
    }, 120);
    return () => globalThis.clearTimeout(t);
  }, [doc.revision, channel, cacheLevel, refresh, result]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    if (channel === 'rgb' && rgbBins) {
      paintHistogramRgbCanvas(c, rgbBins.r, rgbBins.g, rgbBins.b);
      return;
    }
    if (!result) return;
    const opt = CHANNEL_OPTS.find((o) => o.id === channel);
    paintHistogramCanvas(c, result.bins, opt?.color ?? 'rgba(200,200,200,0.9)');
  }, [result, channel, rgbBins]);

  const stale = result != null && lastRev.current !== doc.revision;

  return (
    <div className="psy-histogram-panel" data-testid="histogram-panel">
      <p className="psy-panel-hint">
        {t('hist.hint')}
        {stale ? ` · ${t('hist.uncached')}` : ''}
      </p>
      <div className="psy-channels-toolbar">
        <select
          className="psy-layer-blend"
          data-testid="histogram-source"
          value={source}
          onChange={(e) =>
            setSource(e.target.value === 'layer' ? 'layer' : 'composite')
          }
          title={t('hist.sourceTitle')}
        >
          <option value="composite">{t('hist.entireImage')}</option>
          <option value="layer">{t('hist.activeLayer')}</option>
        </select>
        <select
          className="psy-layer-blend"
          data-testid="histogram-channel"
          value={channel}
          onChange={(e) => setChannel(e.target.value as HistogramChannel)}
        >
          {CHANNEL_OPTS.map((o) => (
            <option key={o.id} value={o.id}>
              {t(o.labelKey)}
            </option>
          ))}
        </select>
        <select
          className="psy-layer-blend"
          data-testid="histogram-cache"
          value={cacheLevel}
          onChange={(e) => setCacheLevel(Number(e.target.value) || 0)}
          title={t('hist.cacheTitle')}
        >
          <option value={0}>{t('hist.cache0')}</option>
          <option value={1}>{t('hist.cache1')}</option>
          <option value={2}>{t('hist.cache2')}</option>
          <option value={3}>{t('hist.cache3')}</option>
        </select>
        <button
          type="button"
          className="psy-layer-blend"
          data-testid="histogram-refresh"
          onClick={() => void refresh()}
          disabled={busy}
        >
          {busy ? '…' : t('hist.refresh')}
        </button>
      </div>
      <canvas
        ref={canvasRef}
        className="psy-histogram-canvas"
        data-testid="histogram-canvas"
        width={256}
        height={96}
        style={{
          width: '100%',
          height: 96,
          display: 'block',
          marginTop: 6,
          borderRadius: 4,
          border: '1px solid var(--psy-border-subtle, #333)',
        }}
      />
      {error ? (
        <p className="psy-panel-hint" data-testid="histogram-error">
          {error}
        </p>
      ) : null}
      {result && result.total > 0 ? (
        <dl className="psy-info-grid" data-testid="histogram-stats" style={{ marginTop: 8 }}>
          <dt>{t('hist.mean')}</dt>
          <dd>{result.mean.toFixed(1)}</dd>
          <dt>{t('hist.median')}</dt>
          <dd>{result.median}</dd>
          <dt>{t('hist.stdDev')}</dt>
          <dd>{result.stdDev.toFixed(1)}</dd>
          <dt>{t('hist.range')}</dt>
          <dd>
            {result.min}–{result.max}
          </dd>
          <dt>Samples</dt>
          <dd>{result.total.toLocaleString()}</dd>
          <dt>Cache</dt>
          <dd>
            level {result.cacheLevel}
            {result.cacheLevel === 0 ? ' (full)' : ' (approx)'}
          </dd>
        </dl>
      ) : (
        !busy &&
        !error && (
          <p className="psy-panel-hint">No opaque samples</p>
        )
      )}
    </div>
  );
}
