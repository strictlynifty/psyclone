/**
 * Colour Range dialog — **P3-21**, `06` §3.8.
 * Preview is imperative on a canvas (Rule 2: no pixel buffers in React state).
 */

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

import { useSessionStore } from '@psyclone/ui-state';

import {
  COLOUR_RANGE_PRESETS,
  hexToRgbTriple,
} from '../color/colourRangePresets.js';
import { t } from '../i18n/index.js';
import { renderColourRangePreview } from '../color/colorRangePreview.js';
import * as sess from '../color/colorRangeSession.js';
import {
  coreColourRange,
  coreFlattenRgbaBytes,
  coreSelectionBounds,
  isCorePaintAvailable,
} from '../viewport/corePaint.js';

export interface ColourRangeDialogProps {
  open: boolean;
  onClose: () => void;
}

const PREVIEW_MAX = 160;

export function ColourRangeDialog({
  open,
  onClose,
}: ColourRangeDialogProps): ReactNode {
  const [fuzz, setFuzz] = useState(sess.getColourRangeFuzz());
  const [invert, setInvert] = useState(sess.getColourRangeInvert());
  const [localized, setLocalized] = useState(sess.getLocalizedEnabled());
  const [locRange, setLocRange] = useState(sess.getLocalizedRange());
  const [preset, setPreset] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const srcRef = useRef<{
    rgba: Uint8Array;
    w: number;
    h: number;
  } | null>(null);
  const fg = useSessionStore((s) => s.foregroundHex);
  const activeLayerId = useSessionStore((s) => s.document.activeLayerId);
  const docW = useSessionStore((s) => s.document.width);
  const docH = useSessionStore((s) => s.document.height);

  const paintPreview = useCallback((): void => {
    const canvas = canvasRef.current;
    const src = srcRef.current;
    if (!canvas || !src) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { w, h, rgba } = src;
    const out = new Uint8ClampedArray(w * h * 4);
    const [r, g, b] = hexToRgbTriple(fg);
    const extras = sess.listColourRangeExtras();
    const samples: [number, number, number][] = [[r, g, b], ...extras.map((e) => [e[0], e[1], e[2]] as [number, number, number])];
    const xyPacked = sess.packSampleXy();
    const sampleXy: [number, number][] = [];
    for (let i = 0; i + 1 < xyPacked.length; i += 2) {
      // Scale doc coords into preview space.
      const sx = (xyPacked[i]! / Math.max(1, docW)) * w;
      const sy = (xyPacked[i + 1]! / Math.max(1, docH)) * h;
      sampleXy.push([sx, sy]);
    }
    renderColourRangePreview(rgba, w, h, out, {
      samples,
      fuzziness: fuzz,
      invert,
      preset: preset || undefined,
      sampleXy,
      localizedRange: localized ? locRange : 0,
    });
    const img = new ImageData(out, w, h);
    canvas.width = w;
    canvas.height = h;
    ctx.putImageData(img, 0, 0);
  }, [fg, fuzz, invert, localized, locRange, preset, docW, docH]);

  // Load downscaled flatten when opened.
  useEffect(() => {
    if (!open) return;
    setFuzz(sess.getColourRangeFuzz());
    setInvert(sess.getColourRangeInvert());
    setLocalized(sess.getLocalizedEnabled());
    setLocRange(sess.getLocalizedRange());
    setStatus('Loading preview…');
    void (async () => {
      if (!isCorePaintAvailable() || docW < 1 || docH < 1) {
        setStatus('Core not ready');
        return;
      }
      const full = await coreFlattenRgbaBytes(docW, docH);
      if (!full) {
        setStatus('Flatten failed');
        return;
      }
      // Downscale for thumbnail (nearest-neighbor).
      const scale = Math.min(1, PREVIEW_MAX / Math.max(docW, docH));
      const w = Math.max(1, Math.round(docW * scale));
      const h = Math.max(1, Math.round(docH * scale));
      const rgba = new Uint8Array(w * h * 4);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const sx = Math.min(docW - 1, Math.floor((x / w) * docW));
          const sy = Math.min(docH - 1, Math.floor((y / h) * docH));
          const si = (sy * docW + sx) * 4;
          const di = (y * w + x) * 4;
          rgba[di] = full[si]!;
          rgba[di + 1] = full[si + 1]!;
          rgba[di + 2] = full[si + 2]!;
          rgba[di + 3] = full[si + 3]!;
        }
      }
      srcRef.current = { rgba, w, h };
      setStatus('Preview ready');
      // paint after state settles
      requestAnimationFrame(() => paintPreview());
    })();
  }, [open, docW, docH, paintPreview]);

  useEffect(() => {
    if (open && srcRef.current) paintPreview();
  }, [open, paintPreview]);

  if (!open) return null;

  const apply = (): void => {
    if (!activeLayerId || !isCorePaintAvailable()) {
      setStatus('Need active layer + core');
      return;
    }
    setBusy(true);
    sess.setColourRangeFuzz(fuzz);
    sess.setColourRangeInvert(invert);
    sess.setLocalizedEnabled(localized);
    sess.setLocalizedRange(locRange);
    const [r, g, b] = hexToRgbTriple(fg);
    void coreColourRange(activeLayerId, r, g, b, fuzz, {
      extraRgb: sess.packColourRangeExtras(),
      invert,
      preset: preset || undefined,
      sampleXy: sess.packSampleXy(),
      localizedRange: localized ? locRange : 0,
    }).then(async (ok) => {
      setBusy(false);
      if (!ok) {
        setStatus('Apply failed');
        return;
      }
      const b = await coreSelectionBounds();
      if (b?.has && b.bounds) {
        useSessionStore.getState().setSelection(b.bounds);
      }
      useSessionStore
        .getState()
        .setStatusMessage(
          `Color Range applied · fuzz ${fuzz}` +
            (preset ? ` · ${preset}` : '') +
            (invert ? ' · invert' : '') +
            (localized ? ` · localized ${locRange}%` : ''),
        );
      onClose();
    });
  };

  return (
    <div
      role="dialog"
      aria-label={t('dialog.colourRange')}
      data-testid="colour-range-dialog"
      style={{
        position: 'fixed',
        top: '12%',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 80,
        background: 'var(--psy-panel-bg, #2a2a2a)',
        color: 'var(--psy-text, #e8e8e8)',
        border: '1px solid var(--psy-border, #555)',
        borderRadius: 6,
        padding: 12,
        minWidth: 320,
        boxShadow: '0 8px 32px rgba(0,0,0,0.45)',
      }}
    >
      <h2 style={{ margin: '0 0 8px', fontSize: 14 }}>{t('dialog.colourRange')}</h2>
      <p style={{ fontSize: 11, opacity: 0.75, margin: '0 0 8px' }}>
        {t('colourRange.hint')}
      </p>
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        <canvas
          ref={canvasRef}
          data-testid="colour-range-preview"
          style={{
            border: '1px solid #444',
            maxWidth: PREVIEW_MAX,
            maxHeight: PREVIEW_MAX,
            imageRendering: 'pixelated',
            background: '#111',
          }}
        />
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <label style={{ fontSize: 11 }}>
            {t('colourRange.fuzziness')} {fuzz}
            <input
              type="range"
              min={0}
              max={200}
              value={fuzz}
              data-testid="colour-range-fuzz"
              onChange={(e) => setFuzz(Number(e.target.value))}
              style={{ width: '100%' }}
            />
          </label>
          <label style={{ fontSize: 11 }}>
            {t('colourRange.preset')}
            <select
              data-testid="colour-range-preset"
              value={preset}
              onChange={(e) => setPreset(e.target.value)}
              style={{ width: '100%', marginTop: 2 }}
            >
              <option value="">{t('colourRange.sampledFg')}</option>
              {COLOUR_RANGE_PRESETS.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
          <label style={{ fontSize: 11, display: 'flex', gap: 6, alignItems: 'center' }}>
            <input
              type="checkbox"
              checked={invert}
              data-testid="colour-range-invert"
              onChange={(e) => setInvert(e.target.checked)}
            />
            {t('colourRange.invert')}
          </label>
          <label style={{ fontSize: 11, display: 'flex', gap: 6, alignItems: 'center' }}>
            <input
              type="checkbox"
              checked={localized}
              data-testid="colour-range-localized"
              onChange={(e) => setLocalized(e.target.checked)}
            />
            {t('colourRange.localized')}
          </label>
          {localized ? (
            <label style={{ fontSize: 11 }}>
              {t('colourRange.range')} {locRange}%
              <input
                type="range"
                min={1}
                max={100}
                value={locRange}
                data-testid="colour-range-loc-range"
                onChange={(e) => setLocRange(Number(e.target.value))}
                style={{ width: '100%' }}
              />
            </label>
          ) : null}
          <span style={{ fontSize: 10, opacity: 0.7 }}>
            FG {fg} · extras {sess.listColourRangeExtras().length} · {status}
          </span>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 12, justifyContent: 'flex-end' }}>
        <button type="button" data-testid="colour-range-cancel" onClick={onClose}>
          {t('common.cancel')}
        </button>
        <button
          type="button"
          data-testid="colour-range-apply"
          disabled={busy}
          onClick={apply}
        >
          {t('common.ok')}
        </button>
      </div>
    </div>
  );
}
