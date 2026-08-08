/**
 * Levels / Curves / Brightness-Contrast dialogs — **P3-19**.
 * Chrome only; apply via paint-host filter kernels (LUT path).
 */

import { useMemo, useState, type ReactNode } from 'react';

import {
  CurveEditor,
  pointsToLut,
  type CurvePoint,
} from '../widgets/CurveEditor.js';

/** Build 256-entry master curve 0..1 from editor LUT bytes. */
export function lutBytesToMaster(lut: Uint8Array): number[] {
  const out: number[] = [];
  for (let i = 0; i < 256; i++) {
    out.push((lut[i] ?? i) / 255);
  }
  return out;
}

export function levelsParamsJson(
  black: number,
  white: number,
  gamma: number,
): string {
  const b = Math.min(0.99, Math.max(0, black));
  const w = Math.min(1, Math.max(b + 0.01, white));
  const g = Math.min(10, Math.max(0.1, gamma));
  return JSON.stringify({ black: b, white: w, gamma: g });
}

export function brightnessContrastJson(
  brightness: number,
  contrast: number,
): string {
  return JSON.stringify({
    brightness: Math.min(150, Math.max(-150, brightness)),
    contrast: Math.min(100, Math.max(-100, contrast)),
  });
}

export function exposureJson(
  exposure: number,
  offset: number,
  gamma: number,
): string {
  return JSON.stringify({
    exposure: Math.min(5, Math.max(-5, exposure)),
    offset: Math.min(0.5, Math.max(-0.5, offset)),
    gamma: Math.min(10, Math.max(0.1, gamma)),
  });
}

const backdrop: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(0,0,0,0.55)',
  zIndex: 10002,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
};

const panel: React.CSSProperties = {
  width: 360,
  maxHeight: '85vh',
  overflow: 'auto',
  background: 'var(--psy-bg-panel, #1a1d21)',
  border: '1px solid var(--psy-border, #444)',
  borderRadius: 6,
  padding: 14,
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
};

export interface LevelsDialogProps {
  readonly open: boolean;
  readonly onCancel: () => void;
  readonly onApply: (extraJson: string) => void;
}

export function LevelsDialog({
  open,
  onCancel,
  onApply,
}: LevelsDialogProps): ReactNode {
  const [black, setBlack] = useState(0);
  const [white, setWhite] = useState(1);
  const [gamma, setGamma] = useState(1);
  if (!open) return null;
  return (
    <div
      style={backdrop}
      data-testid="levels-dialog"
      role="dialog"
      aria-label="Levels"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div style={panel}>
        <strong>Levels</strong>
        <label className="psy-prefs-row">
          Black
          <input
            type="range"
            min={0}
            max={0.9}
            step={0.01}
            value={black}
            data-testid="levels-black"
            onChange={(e) => setBlack(Number(e.target.value))}
          />
          <span>{black.toFixed(2)}</span>
        </label>
        <label className="psy-prefs-row">
          White
          <input
            type="range"
            min={0.1}
            max={1}
            step={0.01}
            value={white}
            data-testid="levels-white"
            onChange={(e) => setWhite(Number(e.target.value))}
          />
          <span>{white.toFixed(2)}</span>
        </label>
        <label className="psy-prefs-row">
          Gamma
          <input
            type="range"
            min={0.1}
            max={3}
            step={0.05}
            value={gamma}
            data-testid="levels-gamma"
            onChange={(e) => setGamma(Number(e.target.value))}
          />
          <span>{gamma.toFixed(2)}</span>
        </label>
        <footer style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" className="psy-layer-blend" onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            className="psy-layer-blend"
            data-testid="levels-apply"
            onClick={() => onApply(levelsParamsJson(black, white, gamma))}
          >
            OK
          </button>
        </footer>
      </div>
    </div>
  );
}

export interface BrightnessContrastDialogProps {
  readonly open: boolean;
  readonly onCancel: () => void;
  readonly onApply: (extraJson: string) => void;
}

export function BrightnessContrastDialog({
  open,
  onCancel,
  onApply,
}: BrightnessContrastDialogProps): ReactNode {
  const [brightness, setBrightness] = useState(0);
  const [contrast, setContrast] = useState(0);
  if (!open) return null;
  return (
    <div
      style={backdrop}
      data-testid="bc-dialog"
      role="dialog"
      aria-label="Brightness/Contrast"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div style={panel}>
        <strong>Brightness / Contrast</strong>
        <label className="psy-prefs-row">
          Brightness
          <input
            type="range"
            min={-150}
            max={150}
            step={1}
            value={brightness}
            data-testid="bc-brightness"
            onChange={(e) => setBrightness(Number(e.target.value))}
          />
          <span>{brightness}</span>
        </label>
        <label className="psy-prefs-row">
          Contrast
          <input
            type="range"
            min={-100}
            max={100}
            step={1}
            value={contrast}
            data-testid="bc-contrast"
            onChange={(e) => setContrast(Number(e.target.value))}
          />
          <span>{contrast}</span>
        </label>
        <footer style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" className="psy-layer-blend" onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            className="psy-layer-blend"
            data-testid="bc-apply"
            onClick={() =>
              onApply(brightnessContrastJson(brightness, contrast))
            }
          >
            OK
          </button>
        </footer>
      </div>
    </div>
  );
}

export interface CurvesDialogProps {
  readonly open: boolean;
  readonly onCancel: () => void;
  readonly onApply: (extraJson: string) => void;
}

export function CurvesDialog({
  open,
  onCancel,
  onApply,
}: CurvesDialogProps): ReactNode {
  const [points, setPoints] = useState<CurvePoint[]>([
    { x: 0, y: 0 },
    { x: 1, y: 1 },
  ]);
  const lut = useMemo(() => pointsToLut(points), [points]);
  if (!open) return null;
  return (
    <div
      style={backdrop}
      data-testid="curves-dialog"
      role="dialog"
      aria-label="Curves"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div style={{ ...panel, width: 320 }}>
        <strong>Curves</strong>
        <CurveEditor
          width={256}
          height={256}
          points={points}
          onChange={(_lut, pts) => {
            setPoints([...pts]);
          }}
        />
        <footer style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" className="psy-layer-blend" onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            className="psy-layer-blend"
            data-testid="curves-apply"
            onClick={() => {
              const master = lutBytesToMaster(lut);
              onApply(JSON.stringify({ master }));
            }}
          >
            OK
          </button>
        </footer>
      </div>
    </div>
  );
}

export interface ExposureDialogProps {
  readonly open: boolean;
  readonly onCancel: () => void;
  readonly onApply: (extraJson: string) => void;
}

export function ExposureDialog({
  open,
  onCancel,
  onApply,
}: ExposureDialogProps): ReactNode {
  const [exposure, setExposure] = useState(0);
  const [offset, setOffset] = useState(0);
  const [gamma, setGamma] = useState(1);
  if (!open) return null;
  return (
    <div
      style={backdrop}
      data-testid="exposure-dialog"
      role="dialog"
      aria-label="Exposure"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div style={panel}>
        <strong>Exposure</strong>
        <label className="psy-prefs-row">
          Exposure
          <input
            type="range"
            min={-5}
            max={5}
            step={0.05}
            value={exposure}
            data-testid="exposure-ev"
            onChange={(e) => setExposure(Number(e.target.value))}
          />
          <span>{exposure.toFixed(2)}</span>
        </label>
        <label className="psy-prefs-row">
          Offset
          <input
            type="range"
            min={-0.5}
            max={0.5}
            step={0.01}
            value={offset}
            data-testid="exposure-offset"
            onChange={(e) => setOffset(Number(e.target.value))}
          />
          <span>{offset.toFixed(2)}</span>
        </label>
        <label className="psy-prefs-row">
          Gamma
          <input
            type="range"
            min={0.1}
            max={3}
            step={0.05}
            value={gamma}
            data-testid="exposure-gamma"
            onChange={(e) => setGamma(Number(e.target.value))}
          />
          <span>{gamma.toFixed(2)}</span>
        </label>
        <footer style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" className="psy-layer-blend" onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            className="psy-layer-blend"
            data-testid="exposure-apply"
            onClick={() => onApply(exposureJson(exposure, offset, gamma))}
          >
            OK
          </button>
        </footer>
      </div>
    </div>
  );
}
