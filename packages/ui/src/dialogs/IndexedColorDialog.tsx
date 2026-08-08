/**
 * Indexed Color + Bitmap mode dialogs — **P6-13** palette editor residual.
 * Chrome only (Spine Rule 2): no pixels in React.
 */

import { useEffect, useMemo, useState, type ReactNode } from 'react';

import { t } from '../i18n/index.js';
import {
  buildGrayPalette,
  clampColors,
  getLastBitmapOptions,
  getLastIndexedOptions,
  hexToRgb,
  rgbToHex,
  type BitmapMethod,
  type BitmapOptions,
  type HostPalette,
  type IndexedDither,
  type IndexedOptions,
  type PaletteSource,
  type Rgb,
} from '../color/indexedHost.js';

export interface IndexedColorDialogProps {
  readonly open: boolean;
  readonly onCancel: () => void;
  readonly onApply: (opts: IndexedOptions) => void;
}

export function IndexedColorDialog({
  open,
  onCancel,
  onApply,
}: IndexedColorDialogProps): ReactNode {
  const last = getLastIndexedOptions();
  const [colors, setColors] = useState(last.colors);
  const [dither, setDither] = useState<IndexedDither>(last.dither);
  const [source, setSource] = useState<PaletteSource>(
    last.source === 'custom' ? 'custom' : last.source,
  );
  const [table, setTable] = useState<HostPalette>(() =>
    last.custom && last.custom.length > 0
      ? last.custom
      : buildGrayPalette(last.colors),
  );

  useEffect(() => {
    if (!open) return;
    const L = getLastIndexedOptions();
    setColors(L.colors);
    setDither(L.dither);
    setSource(L.source === 'custom' ? 'custom' : L.source);
    setTable(
      L.custom && L.custom.length > 0
        ? L.custom
        : buildGrayPalette(L.colors),
    );
  }, [open]);

  const preview = useMemo(() => {
    const n = clampColors(colors);
    if (source === 'custom') {
      const base = table.slice(0, n);
      while (base.length < n) base.push(base[base.length - 1] ?? [0, 0, 0]);
      return base;
    }
    // Gray preview for non-custom (adaptive built at apply from pixels).
    return buildGrayPalette(n);
  }, [colors, source, table]);

  if (!open) return null;

  const setCell = (i: number, hex: string): void => {
    const rgb = hexToRgb(hex);
    setTable((prev) => {
      const n = clampColors(colors);
      const next: Rgb[] = [];
      for (let j = 0; j < n; j++) {
        next.push(j === i ? rgb : (prev[j] ?? [0, 0, 0]));
      }
      return next;
    });
    setSource('custom');
  };

  return (
    <div
      className="psy-modal-backdrop"
      data-testid="indexed-color-dialog"
      role="dialog"
      aria-label={t('dialog.indexedColor')}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.5)',
        zIndex: 10001,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div
        style={{
          width: 420,
          maxHeight: '90vh',
          overflow: 'auto',
          background: 'var(--psy-bg-panel, #1a1d21)',
          border: '1px solid var(--psy-border, #444)',
          borderRadius: 6,
          padding: 14,
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
      >
        <strong data-testid="indexed-color-title">{t('dialog.indexedColor')}</strong>
        <p style={{ margin: 0, fontSize: 12, opacity: 0.8 }}>{t('indexed.hint')}</p>

        <label className="psy-prefs-row">
          {t('indexed.colors')}
          <input
            type="number"
            min={2}
            max={256}
            value={colors}
            data-testid="indexed-colors"
            onChange={(e) => setColors(clampColors(Number(e.target.value)))}
          />
        </label>

        <label className="psy-prefs-row">
          {t('indexed.palette')}
          <select
            data-testid="indexed-source"
            value={source === 'custom' ? 'custom' : source}
            onChange={(e) => {
              const v = e.target.value as PaletteSource;
              setSource(v);
              if (v === 'gray') setTable(buildGrayPalette(colors));
            }}
          >
            <option value="adaptive">{t('indexed.adaptive')}</option>
            <option value="gray">{t('indexed.gray')}</option>
            <option value="custom">{t('indexed.custom')}</option>
          </select>
        </label>

        <label className="psy-prefs-row">
          {t('indexed.dither')}
          <select
            data-testid="indexed-dither"
            value={dither}
            onChange={(e) => setDither(e.target.value as IndexedDither)}
          >
            <option value="none">{t('indexed.ditherNone')}</option>
            <option value="floydSteinberg">{t('indexed.ditherFs')}</option>
          </select>
        </label>

        <div>
          <div style={{ fontSize: 12, marginBottom: 6 }}>{t('indexed.colorTable')}</div>
          <div
            data-testid="indexed-color-table"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(16, 1fr)',
              gap: 2,
              maxHeight: 160,
              overflow: 'auto',
            }}
          >
            {preview.map((c, i) => (
              <label
                key={i}
                title={`${i}: ${rgbToHex(c)}`}
                style={{
                  width: 18,
                  height: 18,
                  background: rgbToHex(c),
                  border: '1px solid var(--psy-border, #555)',
                  cursor: 'pointer',
                  padding: 0,
                  display: 'block',
                  position: 'relative',
                }}
              >
                <input
                  type="color"
                  value={rgbToHex(c)}
                  data-testid={`indexed-swatch-${i}`}
                  style={{
                    opacity: 0,
                    position: 'absolute',
                    inset: 0,
                    width: '100%',
                    height: '100%',
                    cursor: 'pointer',
                  }}
                  onChange={(e) => setCell(i, e.target.value)}
                />
              </label>
            ))}
          </div>
        </div>

        <footer style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" className="psy-layer-blend" onClick={onCancel}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="psy-layer-blend"
            data-testid="indexed-color-apply"
            onClick={() => {
              const n = clampColors(colors);
              const opts: IndexedOptions = {
                colors: n,
                dither,
                source,
                custom:
                  source === 'custom'
                    ? preview
                    : source === 'gray'
                      ? buildGrayPalette(n)
                      : undefined,
              };
              onApply(opts);
            }}
          >
            {t('common.ok')}
          </button>
        </footer>
      </div>
    </div>
  );
}

export interface BitmapDialogProps {
  readonly open: boolean;
  readonly onCancel: () => void;
  readonly onApply: (opts: BitmapOptions) => void;
}

export function BitmapDialog({
  open,
  onCancel,
  onApply,
}: BitmapDialogProps): ReactNode {
  const last = getLastBitmapOptions();
  const [threshold, setThreshold] = useState(last.threshold);
  const [method, setMethod] = useState<BitmapMethod>(last.method);
  const [cellSize, setCellSize] = useState(last.cellSize ?? 8);
  const [angleDeg, setAngleDeg] = useState(last.angleDeg ?? 45);

  useEffect(() => {
    if (!open) return;
    const L = getLastBitmapOptions();
    setThreshold(L.threshold);
    setMethod(L.method);
    setCellSize(L.cellSize ?? 8);
    setAngleDeg(L.angleDeg ?? 45);
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="psy-modal-backdrop"
      data-testid="bitmap-dialog"
      role="dialog"
      aria-label={t('dialog.bitmap')}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.5)',
        zIndex: 10001,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div
        style={{
          width: 320,
          background: 'var(--psy-bg-panel, #1a1d21)',
          border: '1px solid var(--psy-border, #444)',
          borderRadius: 6,
          padding: 14,
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
      >
        <strong data-testid="bitmap-title">{t('dialog.bitmap')}</strong>
        <p style={{ margin: 0, fontSize: 12, opacity: 0.8 }}>{t('bitmap.hint')}</p>
        <label className="psy-prefs-row">
          {t('bitmap.method')}
          <select
            data-testid="bitmap-method"
            value={method}
            onChange={(e) => setMethod(e.target.value as BitmapMethod)}
          >
            <option value="threshold">{t('bitmap.methodThreshold')}</option>
            <option value="bayer">{t('bitmap.methodBayer')}</option>
            <option value="halftone">{t('bitmap.methodHalftone')}</option>
          </select>
        </label>
        <label className="psy-prefs-row">
          {t('bitmap.threshold')}
          <input
            type="range"
            min={0}
            max={255}
            value={threshold}
            data-testid="bitmap-threshold"
            onChange={(e) => setThreshold(Number(e.target.value))}
          />
          <input
            type="number"
            min={0}
            max={255}
            value={threshold}
            onChange={(e) => setThreshold(Number(e.target.value))}
          />
        </label>
        {method === 'halftone' ? (
          <>
            <label className="psy-prefs-row">
              Cell size
              <input
                type="number"
                min={2}
                max={64}
                value={cellSize}
                data-testid="bitmap-cell-size"
                onChange={(e) => setCellSize(Number(e.target.value))}
              />
            </label>
            <label className="psy-prefs-row">
              Angle °
              <input
                type="number"
                min={0}
                max={90}
                step={1}
                value={angleDeg}
                data-testid="bitmap-angle"
                onChange={(e) => setAngleDeg(Number(e.target.value))}
              />
            </label>
          </>
        ) : null}
        <footer style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" className="psy-layer-blend" onClick={onCancel}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="psy-layer-blend"
            data-testid="bitmap-apply"
            onClick={() =>
              onApply({ threshold, method, cellSize, angleDeg })
            }
          >
            {t('common.ok')}
          </button>
        </footer>
      </div>
    </div>
  );
}
