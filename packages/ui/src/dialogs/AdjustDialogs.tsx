/**
 * Levels / Curves / Brightness-Contrast dialogs — **P3-19**.
 * Chrome only; apply via paint-host filter kernels (LUT path).
 */

import { useMemo, useState, type ReactNode } from 'react';

import { t } from '../i18n/index.js';
import {
  CurveEditor,
  pointsToLut,
  type CurvePoint,
} from '../widgets/CurveEditor.js';

/** Dialog aria-label: catalog key when present, else English fallback. */
function dlgLabel(key: string, fallback: string): string {
  const s = t(key);
  return s === key ? fallback : s;
}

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
      aria-label={dlgLabel('dialog.levels', 'Levels')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div style={panel}>
        <strong>{dlgLabel('dialog.levels', 'Levels')}</strong>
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
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="psy-layer-blend"
            data-testid="levels-apply"
            onClick={() => onApply(levelsParamsJson(black, white, gamma))}
          >
            {t('common.ok')}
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
      aria-label={dlgLabel('dialog.brightnessContrast', 'Brightness/Contrast')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div style={panel}>
        <strong>{dlgLabel('dialog.brightnessContrast', 'Brightness/Contrast')}</strong>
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
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="psy-layer-blend"
            data-testid="bc-apply"
            onClick={() =>
              onApply(brightnessContrastJson(brightness, contrast))
            }
          >
            {t('common.ok')}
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
      aria-label={dlgLabel('dialog.curves', 'Curves')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div style={{ ...panel, width: 320 }}>
        <strong>{dlgLabel('dialog.curves', 'Curves')}</strong>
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
            {t('common.cancel')}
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
            {t('common.ok')}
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
      aria-label={dlgLabel('dialog.exposure', 'Exposure')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div style={panel}>
        <strong>{dlgLabel('dialog.exposure', 'Exposure')}</strong>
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
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="psy-layer-blend"
            data-testid="exposure-apply"
            onClick={() => onApply(exposureJson(exposure, offset, gamma))}
          >
            {t('common.ok')}
          </button>
        </footer>
      </div>
    </div>
  );
}

export function hueSaturationJson(
  hue: number,
  saturation: number,
  lightness: number,
): string {
  return JSON.stringify({
    hue: Math.min(180, Math.max(-180, hue)),
    saturation: Math.min(100, Math.max(-100, saturation)),
    lightness: Math.min(100, Math.max(-100, lightness)),
  });
}

export function shadowsHighlightsJson(
  shadows: number,
  highlights: number,
): string {
  return JSON.stringify({
    shadows: Math.min(100, Math.max(0, shadows)),
    highlights: Math.min(100, Math.max(0, highlights)),
  });
}

export function colorBalanceJson(
  midR: number,
  midG: number,
  midB: number,
): string {
  const clamp = (v: number) => Math.min(100, Math.max(-100, v));
  return JSON.stringify({
    shadows: [0, 0, 0],
    midtones: [clamp(midR), clamp(midG), clamp(midB)],
    highlights: [0, 0, 0],
  });
}

export function smartSharpenJson(
  radius: number,
  amount: number,
  threshold: number,
): string {
  return JSON.stringify({
    radius: Math.min(20, Math.max(0.1, radius)),
    amount: Math.min(5, Math.max(0, amount)),
    threshold: Math.min(255, Math.max(0, threshold)),
  });
}

export function replaceColorJson(
  fuzziness: number,
  targetR: number,
  targetG: number,
  targetB: number,
  repR: number,
  repG: number,
  repB: number,
): string {
  const c = (v: number) => Math.min(255, Math.max(0, Math.round(v)));
  return JSON.stringify({
    fuzziness: Math.min(200, Math.max(1, fuzziness)),
    targetR: c(targetR),
    targetG: c(targetG),
    targetB: c(targetB),
    repR: c(repR),
    repG: c(repG),
    repB: c(repB),
  });
}

export function photoFilterJson(
  density: number,
  r: number,
  g: number,
  b: number,
  preserveLuminosity: boolean,
): string {
  return JSON.stringify({
    density: Math.min(100, Math.max(1, density)),
    r: Math.min(255, Math.max(0, Math.round(r))),
    g: Math.min(255, Math.max(0, Math.round(g))),
    b: Math.min(255, Math.max(0, Math.round(b))),
    preserveLuminosity,
  });
}

export function vibranceJson(vibrance: number, saturation: number): string {
  return JSON.stringify({
    vibrance: Math.min(100, Math.max(-100, vibrance)),
    saturation: Math.min(100, Math.max(-100, saturation)),
  });
}

/** Black & White weights as 0..200 percent (kernel maps >1.5 → /100). */
export function blackAndWhiteJson(
  red: number,
  green: number,
  blue: number,
): string {
  const c = (v: number) => Math.min(200, Math.max(0, v));
  return JSON.stringify({
    red: c(red),
    green: c(green),
    blue: c(blue),
  });
}

/** Channel Mixer monochrome source percentages (−200..200). */
export function channelMixerJson(
  red: number,
  green: number,
  blue: number,
  constant: number,
  monochrome: boolean,
): string {
  const c = (v: number) => Math.min(200, Math.max(-200, v));
  return JSON.stringify({
    red: c(red),
    green: c(green),
    blue: c(blue),
    constant: c(constant),
    monochrome,
  });
}

export function selectiveColorJson(
  cyan: number,
  magenta: number,
  yellow: number,
  black: number,
): string {
  const c = (v: number) => Math.min(100, Math.max(-100, v));
  return JSON.stringify({
    cyan: c(cyan),
    magenta: c(magenta),
    yellow: c(yellow),
    black: c(black),
  });
}

export interface HueSaturationDialogProps {
  readonly open: boolean;
  readonly onCancel: () => void;
  readonly onApply: (extraJson: string) => void;
}

export function HueSaturationDialog({
  open,
  onCancel,
  onApply,
}: HueSaturationDialogProps): ReactNode {
  const [hue, setHue] = useState(0);
  const [sat, setSat] = useState(0);
  const [light, setLight] = useState(0);
  if (!open) return null;
  return (
    <div
      style={backdrop}
      data-testid="hue-sat-dialog"
      role="dialog"
      aria-label={dlgLabel('dialog.hueSat', 'Hue/Saturation')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div style={panel}>
        <strong>{dlgLabel('dialog.hueSat', 'Hue/Saturation')}</strong>
        <label className="psy-prefs-row">
          Hue
          <input
            type="range"
            min={-180}
            max={180}
            step={1}
            value={hue}
            data-testid="hue-sat-hue"
            onChange={(e) => setHue(Number(e.target.value))}
          />
          <span>{hue}</span>
        </label>
        <label className="psy-prefs-row">
          Saturation
          <input
            type="range"
            min={-100}
            max={100}
            step={1}
            value={sat}
            data-testid="hue-sat-sat"
            onChange={(e) => setSat(Number(e.target.value))}
          />
          <span>{sat}</span>
        </label>
        <label className="psy-prefs-row">
          Lightness
          <input
            type="range"
            min={-100}
            max={100}
            step={1}
            value={light}
            data-testid="hue-sat-light"
            onChange={(e) => setLight(Number(e.target.value))}
          />
          <span>{light}</span>
        </label>
        <footer style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" className="psy-layer-blend" onClick={onCancel}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="psy-layer-blend"
            data-testid="hue-sat-apply"
            onClick={() => onApply(hueSaturationJson(hue, sat, light))}
          >
            {t('common.ok')}
          </button>
        </footer>
      </div>
    </div>
  );
}

export interface ShadowsHighlightsDialogProps {
  readonly open: boolean;
  readonly onCancel: () => void;
  readonly onApply: (extraJson: string) => void;
}

export function ShadowsHighlightsDialog({
  open,
  onCancel,
  onApply,
}: ShadowsHighlightsDialogProps): ReactNode {
  const [shadows, setShadows] = useState(35);
  const [highlights, setHighlights] = useState(25);
  if (!open) return null;
  return (
    <div
      style={backdrop}
      data-testid="sh-dialog"
      role="dialog"
      aria-label={dlgLabel('dialog.shadowsHighlights', 'Shadows/Highlights')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div style={panel}>
        <strong>{dlgLabel('dialog.shadowsHighlights', 'Shadows/Highlights')}</strong>
        <label className="psy-prefs-row">
          Shadows
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={shadows}
            data-testid="sh-shadows"
            onChange={(e) => setShadows(Number(e.target.value))}
          />
          <span>{shadows}</span>
        </label>
        <label className="psy-prefs-row">
          Highlights
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={highlights}
            data-testid="sh-highlights"
            onChange={(e) => setHighlights(Number(e.target.value))}
          />
          <span>{highlights}</span>
        </label>
        <footer style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" className="psy-layer-blend" onClick={onCancel}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="psy-layer-blend"
            data-testid="sh-apply"
            onClick={() => onApply(shadowsHighlightsJson(shadows, highlights))}
          >
            {t('common.ok')}
          </button>
        </footer>
      </div>
    </div>
  );
}

export interface ColorBalanceDialogProps {
  readonly open: boolean;
  readonly onCancel: () => void;
  readonly onApply: (extraJson: string) => void;
}

export function ColorBalanceDialog({
  open,
  onCancel,
  onApply,
}: ColorBalanceDialogProps): ReactNode {
  const [midR, setMidR] = useState(0);
  const [midG, setMidG] = useState(0);
  const [midB, setMidB] = useState(0);
  if (!open) return null;
  return (
    <div
      style={backdrop}
      data-testid="color-balance-dialog"
      role="dialog"
      aria-label={dlgLabel('dialog.colorBalance', 'Color Balance')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div style={panel}>
        <strong>{dlgLabel('dialog.colorBalance', 'Color Balance')}</strong>
        <label className="psy-prefs-row">
          Cyan — Red
          <input
            type="range"
            min={-100}
            max={100}
            step={1}
            value={midR}
            data-testid="cb-mid-r"
            onChange={(e) => setMidR(Number(e.target.value))}
          />
          <span>{midR}</span>
        </label>
        <label className="psy-prefs-row">
          Magenta — Green
          <input
            type="range"
            min={-100}
            max={100}
            step={1}
            value={midG}
            data-testid="cb-mid-g"
            onChange={(e) => setMidG(Number(e.target.value))}
          />
          <span>{midG}</span>
        </label>
        <label className="psy-prefs-row">
          Yellow — Blue
          <input
            type="range"
            min={-100}
            max={100}
            step={1}
            value={midB}
            data-testid="cb-mid-b"
            onChange={(e) => setMidB(Number(e.target.value))}
          />
          <span>{midB}</span>
        </label>
        <footer style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" className="psy-layer-blend" onClick={onCancel}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="psy-layer-blend"
            data-testid="cb-apply"
            onClick={() => onApply(colorBalanceJson(midR, midG, midB))}
          >
            {t('common.ok')}
          </button>
        </footer>
      </div>
    </div>
  );
}

export interface SmartSharpenDialogProps {
  readonly open: boolean;
  readonly onCancel: () => void;
  readonly onApply: (extraJson: string) => void;
}

export function SmartSharpenDialog({
  open,
  onCancel,
  onApply,
}: SmartSharpenDialogProps): ReactNode {
  const [radius, setRadius] = useState(1);
  const [amount, setAmount] = useState(0.9);
  const [threshold, setThreshold] = useState(6);
  if (!open) return null;
  return (
    <div
      style={backdrop}
      data-testid="smart-sharpen-dialog"
      role="dialog"
      aria-label={dlgLabel('dialog.smartSharpen', 'Smart Sharpen')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div style={panel}>
        <strong>{dlgLabel('dialog.smartSharpen', 'Smart Sharpen')}</strong>
        <label className="psy-prefs-row">
          Radius
          <input
            type="range"
            min={0.1}
            max={10}
            step={0.1}
            value={radius}
            data-testid="ss-radius"
            onChange={(e) => setRadius(Number(e.target.value))}
          />
          <span>{radius.toFixed(1)}</span>
        </label>
        <label className="psy-prefs-row">
          Amount
          <input
            type="range"
            min={0}
            max={5}
            step={0.05}
            value={amount}
            data-testid="ss-amount"
            onChange={(e) => setAmount(Number(e.target.value))}
          />
          <span>{amount.toFixed(2)}</span>
        </label>
        <label className="psy-prefs-row">
          Threshold
          <input
            type="range"
            min={0}
            max={50}
            step={1}
            value={threshold}
            data-testid="ss-threshold"
            onChange={(e) => setThreshold(Number(e.target.value))}
          />
          <span>{threshold}</span>
        </label>
        <footer style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" className="psy-layer-blend" onClick={onCancel}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="psy-layer-blend"
            data-testid="ss-apply"
            onClick={() => onApply(smartSharpenJson(radius, amount, threshold))}
          >
            {t('common.ok')}
          </button>
        </footer>
      </div>
    </div>
  );
}

export interface ReplaceColorDialogProps {
  readonly open: boolean;
  readonly onCancel: () => void;
  readonly onApply: (extraJson: string) => void;
}

export function ReplaceColorDialog({
  open,
  onCancel,
  onApply,
}: ReplaceColorDialogProps): ReactNode {
  const [fuzz, setFuzz] = useState(40);
  const [tR, setTR] = useState(255);
  const [tG, setTG] = useState(0);
  const [tB, setTB] = useState(0);
  const [rR, setRR] = useState(0);
  const [rG, setRG] = useState(255);
  const [rB, setRB] = useState(0);
  if (!open) return null;
  return (
    <div
      style={backdrop}
      data-testid="replace-color-dialog"
      role="dialog"
      aria-label={dlgLabel('dialog.replaceColor', 'Replace Color')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div style={panel}>
        <strong>{dlgLabel('dialog.replaceColor', 'Replace Color')}</strong>
        <label className="psy-prefs-row">
          Fuzziness
          <input
            type="range"
            min={1}
            max={200}
            step={1}
            value={fuzz}
            data-testid="rc-fuzz"
            onChange={(e) => setFuzz(Number(e.target.value))}
          />
          <span>{fuzz}</span>
        </label>
        <label className="psy-prefs-row">
          Target
          <input
            type="color"
            value={`#${[tR, tG, tB].map((v) => v.toString(16).padStart(2, '0')).join('')}`}
            data-testid="rc-target"
            onChange={(e) => {
              const hex = e.target.value.slice(1);
              setTR(parseInt(hex.slice(0, 2), 16));
              setTG(parseInt(hex.slice(2, 4), 16));
              setTB(parseInt(hex.slice(4, 6), 16));
            }}
          />
        </label>
        <label className="psy-prefs-row">
          Replacement
          <input
            type="color"
            value={`#${[rR, rG, rB].map((v) => v.toString(16).padStart(2, '0')).join('')}`}
            data-testid="rc-rep"
            onChange={(e) => {
              const hex = e.target.value.slice(1);
              setRR(parseInt(hex.slice(0, 2), 16));
              setRG(parseInt(hex.slice(2, 4), 16));
              setRB(parseInt(hex.slice(4, 6), 16));
            }}
          />
        </label>
        <footer style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" className="psy-layer-blend" onClick={onCancel}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="psy-layer-blend"
            data-testid="rc-apply"
            onClick={() =>
              onApply(replaceColorJson(fuzz, tR, tG, tB, rR, rG, rB))
            }
          >
            {t('common.ok')}
          </button>
        </footer>
      </div>
    </div>
  );
}

export interface PhotoFilterDialogProps {
  readonly open: boolean;
  readonly onCancel: () => void;
  readonly onApply: (extraJson: string) => void;
}

export function PhotoFilterDialog({
  open,
  onCancel,
  onApply,
}: PhotoFilterDialogProps): ReactNode {
  const [density, setDensity] = useState(25);
  const [r, setR] = useState(236);
  const [g, setG] = useState(138);
  const [b, setB] = useState(0);
  const [preserve, setPreserve] = useState(true);
  if (!open) return null;
  return (
    <div
      style={backdrop}
      data-testid="photo-filter-dialog"
      role="dialog"
      aria-label={dlgLabel('dialog.photoFilter', 'Photo Filter')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div style={panel}>
        <strong>{dlgLabel('dialog.photoFilter', 'Photo Filter')}</strong>
        <label className="psy-prefs-row">
          Filter color
          <input
            type="color"
            value={`#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`}
            data-testid="pf-color"
            onChange={(e) => {
              const hex = e.target.value.slice(1);
              setR(parseInt(hex.slice(0, 2), 16));
              setG(parseInt(hex.slice(2, 4), 16));
              setB(parseInt(hex.slice(4, 6), 16));
            }}
          />
        </label>
        <label className="psy-prefs-row">
          Density
          <input
            type="range"
            min={1}
            max={100}
            step={1}
            value={density}
            data-testid="pf-density"
            onChange={(e) => setDensity(Number(e.target.value))}
          />
          <span>{density}</span>
        </label>
        <label className="psy-prefs-row">
          <input
            type="checkbox"
            checked={preserve}
            data-testid="pf-preserve"
            onChange={(e) => setPreserve(e.target.checked)}
          />
          Preserve Luminosity
        </label>
        <footer style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" className="psy-layer-blend" onClick={onCancel}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="psy-layer-blend"
            data-testid="pf-apply"
            onClick={() =>
              onApply(photoFilterJson(density, r, g, b, preserve))
            }
          >
            {t('common.ok')}
          </button>
        </footer>
      </div>
    </div>
  );
}

export interface VibranceDialogProps {
  readonly open: boolean;
  readonly onCancel: () => void;
  readonly onApply: (extraJson: string) => void;
}

export function VibranceDialog({
  open,
  onCancel,
  onApply,
}: VibranceDialogProps): ReactNode {
  const [vibrance, setVibrance] = useState(30);
  const [saturation, setSaturation] = useState(15);
  if (!open) return null;
  return (
    <div
      style={backdrop}
      data-testid="vibrance-dialog"
      role="dialog"
      aria-label={dlgLabel('dialog.vibrance', 'Vibrance')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div style={panel}>
        <strong>{dlgLabel('dialog.vibrance', 'Vibrance')}</strong>
        <label className="psy-prefs-row">
          Vibrance
          <input
            type="range"
            min={-100}
            max={100}
            step={1}
            value={vibrance}
            data-testid="vib-vibrance"
            onChange={(e) => setVibrance(Number(e.target.value))}
          />
          <span>{vibrance}</span>
        </label>
        <label className="psy-prefs-row">
          Saturation
          <input
            type="range"
            min={-100}
            max={100}
            step={1}
            value={saturation}
            data-testid="vib-sat"
            onChange={(e) => setSaturation(Number(e.target.value))}
          />
          <span>{saturation}</span>
        </label>
        <footer style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" className="psy-layer-blend" onClick={onCancel}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="psy-layer-blend"
            data-testid="vib-apply"
            onClick={() => onApply(vibranceJson(vibrance, saturation))}
          >
            {t('common.ok')}
          </button>
        </footer>
      </div>
    </div>
  );
}

export interface BlackAndWhiteDialogProps {
  readonly open: boolean;
  readonly onCancel: () => void;
  readonly onApply: (extraJson: string) => void;
}

export function BlackAndWhiteDialog({
  open,
  onCancel,
  onApply,
}: BlackAndWhiteDialogProps): ReactNode {
  // Percent UI (kernel accepts percent when >1.5).
  const [red, setRed] = useState(30);
  const [green, setGreen] = useState(59);
  const [blue, setBlue] = useState(11);
  if (!open) return null;
  return (
    <div
      style={backdrop}
      data-testid="bw-dialog"
      role="dialog"
      aria-label={dlgLabel('dialog.blackWhite', 'Black and White')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div style={panel}>
        <strong>{dlgLabel('dialog.blackWhite', 'Black and White')}</strong>
        <label className="psy-prefs-row">
          Reds
          <input
            type="range"
            min={0}
            max={200}
            step={1}
            value={red}
            data-testid="bw-red"
            onChange={(e) => setRed(Number(e.target.value))}
          />
          <span>{red}%</span>
        </label>
        <label className="psy-prefs-row">
          Greens
          <input
            type="range"
            min={0}
            max={200}
            step={1}
            value={green}
            data-testid="bw-green"
            onChange={(e) => setGreen(Number(e.target.value))}
          />
          <span>{green}%</span>
        </label>
        <label className="psy-prefs-row">
          Blues
          <input
            type="range"
            min={0}
            max={200}
            step={1}
            value={blue}
            data-testid="bw-blue"
            onChange={(e) => setBlue(Number(e.target.value))}
          />
          <span>{blue}%</span>
        </label>
        <footer style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" className="psy-layer-blend" onClick={onCancel}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="psy-layer-blend"
            data-testid="bw-apply"
            onClick={() => onApply(blackAndWhiteJson(red, green, blue))}
          >
            {t('common.ok')}
          </button>
        </footer>
      </div>
    </div>
  );
}

export interface ChannelMixerDialogProps {
  readonly open: boolean;
  readonly onCancel: () => void;
  readonly onApply: (extraJson: string) => void;
}

export function ChannelMixerDialog({
  open,
  onCancel,
  onApply,
}: ChannelMixerDialogProps): ReactNode {
  const [red, setRed] = useState(40);
  const [green, setGreen] = useState(40);
  const [blue, setBlue] = useState(20);
  const [constant, setConstant] = useState(0);
  const [monochrome, setMonochrome] = useState(true);
  if (!open) return null;
  return (
    <div
      style={backdrop}
      data-testid="channel-mixer-dialog"
      role="dialog"
      aria-label={dlgLabel('dialog.channelMixer', 'Channel Mixer')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div style={panel}>
        <strong>{dlgLabel('dialog.channelMixer', 'Channel Mixer')}</strong>
        <label className="psy-prefs-row">
          <input
            type="checkbox"
            checked={monochrome}
            data-testid="cm-mono"
            onChange={(e) => setMonochrome(e.target.checked)}
          />
          Monochrome
        </label>
        <label className="psy-prefs-row">
          Red
          <input
            type="range"
            min={-200}
            max={200}
            step={1}
            value={red}
            data-testid="cm-red"
            onChange={(e) => setRed(Number(e.target.value))}
          />
          <span>{red}%</span>
        </label>
        <label className="psy-prefs-row">
          Green
          <input
            type="range"
            min={-200}
            max={200}
            step={1}
            value={green}
            data-testid="cm-green"
            onChange={(e) => setGreen(Number(e.target.value))}
          />
          <span>{green}%</span>
        </label>
        <label className="psy-prefs-row">
          Blue
          <input
            type="range"
            min={-200}
            max={200}
            step={1}
            value={blue}
            data-testid="cm-blue"
            onChange={(e) => setBlue(Number(e.target.value))}
          />
          <span>{blue}%</span>
        </label>
        <label className="psy-prefs-row">
          Constant
          <input
            type="range"
            min={-200}
            max={200}
            step={1}
            value={constant}
            data-testid="cm-constant"
            onChange={(e) => setConstant(Number(e.target.value))}
          />
          <span>{constant}%</span>
        </label>
        <footer style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" className="psy-layer-blend" onClick={onCancel}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="psy-layer-blend"
            data-testid="cm-apply"
            onClick={() =>
              onApply(channelMixerJson(red, green, blue, constant, monochrome))
            }
          >
            {t('common.ok')}
          </button>
        </footer>
      </div>
    </div>
  );
}

export interface SelectiveColorDialogProps {
  readonly open: boolean;
  readonly onCancel: () => void;
  readonly onApply: (extraJson: string) => void;
}

export function SelectiveColorDialog({
  open,
  onCancel,
  onApply,
}: SelectiveColorDialogProps): ReactNode {
  const [cyan, setCyan] = useState(0);
  const [magenta, setMagenta] = useState(0);
  const [yellow, setYellow] = useState(0);
  const [black, setBlack] = useState(0);
  if (!open) return null;
  return (
    <div
      style={backdrop}
      data-testid="selective-color-dialog"
      role="dialog"
      aria-label={dlgLabel('dialog.selectiveColor', 'Selective Color')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div style={panel}>
        <strong>{dlgLabel('dialog.selectiveColor', 'Selective Color')}</strong>
        {(
          [
            ['Cyan', cyan, setCyan, 'sc-cyan'],
            ['Magenta', magenta, setMagenta, 'sc-magenta'],
            ['Yellow', yellow, setYellow, 'sc-yellow'],
            ['Black', black, setBlack, 'sc-black'],
          ] as const
        ).map(([label, value, set, tid]) => (
          <label key={tid} className="psy-prefs-row">
            {label}
            <input
              type="range"
              min={-100}
              max={100}
              step={1}
              value={value}
              data-testid={tid}
              onChange={(e) => set(Number(e.target.value))}
            />
            <span>{value}</span>
          </label>
        ))}
        <footer style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" className="psy-layer-blend" onClick={onCancel}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="psy-layer-blend"
            data-testid="sc-apply"
            onClick={() =>
              onApply(selectiveColorJson(cyan, magenta, yellow, black))
            }
          >
            {t('common.ok')}
          </button>
        </footer>
      </div>
    </div>
  );
}

export function surfaceBlurJson(radius: number, threshold: number): string {
  return JSON.stringify({
    radius: Math.min(50, Math.max(0, radius)),
    threshold: Math.min(255, Math.max(1, threshold)),
  });
}

export function motionBlurJson(length: number, angle: number): string {
  return JSON.stringify({
    length: Math.min(500, Math.max(1, length)),
    angle: Math.min(360, Math.max(-360, angle)),
  });
}

export function unsharpMaskJson(radius: number, amount: number): string {
  return JSON.stringify({
    radius: Math.min(50, Math.max(0.1, radius)),
    amount: Math.min(5, Math.max(0, amount)),
  });
}

export function offsetFilterJson(dx: number, dy: number): string {
  return JSON.stringify({
    dx: Math.min(5000, Math.max(-5000, Math.round(dx))),
    dy: Math.min(5000, Math.max(-5000, Math.round(dy))),
  });
}

export function gradientMapJson(
  black: [number, number, number],
  white: [number, number, number],
): string {
  const c = (v: number) => Math.min(255, Math.max(0, Math.round(v)));
  return JSON.stringify({
    black: [c(black[0]), c(black[1]), c(black[2])],
    white: [c(white[0]), c(white[1]), c(white[2])],
  });
}

/** 3×3 custom convolution (k0..k8 row-major) + scale/offset. */
export function customFilterJson(
  k: readonly number[],
  scale: number,
  offset: number,
): string {
  const o: Record<string, number> = {
    scale: Math.min(999, Math.max(0.001, scale)),
    offset: Math.min(255, Math.max(-255, offset)),
  };
  for (let i = 0; i < 9; i++) {
    o[`k${i}`] = Math.min(100, Math.max(-100, k[i] ?? (i === 4 ? 1 : 0)));
  }
  return JSON.stringify(o);
}

/** Preset emboss-ish 3×3. */
export function customEmbossPreset(): number[] {
  return [-2, -1, 0, -1, 1, 1, 0, 1, 2];
}

/** Identity 3×3. */
export function customIdentityPreset(): number[] {
  return [0, 0, 0, 0, 1, 0, 0, 0, 0];
}

/** Sharpen 3×3. */
export function customSharpenPreset(): number[] {
  return [0, -1, 0, -1, 5, -1, 0, -1, 0];
}

export function addNoiseJson(amount: number, seed: number): string {
  return JSON.stringify({
    amount: Math.min(1, Math.max(0, amount)),
    seed: Math.min(2 ** 31 - 1, Math.max(1, Math.round(seed))),
  });
}

function DualOkFooter({
  onCancel,
  onApply,
  testId,
}: {
  onCancel: () => void;
  onApply: () => void;
  testId: string;
}): ReactNode {
  return (
    <footer style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
      <button type="button" className="psy-layer-blend" onClick={onCancel}>
        Cancel
      </button>
      <button
        type="button"
        className="psy-layer-blend"
        data-testid={testId}
        onClick={onApply}
      >
        {t('common.ok')}
      </button>
    </footer>
  );
}

export interface SurfaceBlurDialogProps {
  readonly open: boolean;
  readonly onCancel: () => void;
  readonly onApply: (extraJson: string) => void;
}

export function SurfaceBlurDialog({
  open,
  onCancel,
  onApply,
}: SurfaceBlurDialogProps): ReactNode {
  const [radius, setRadius] = useState(2);
  const [threshold, setThreshold] = useState(15);
  if (!open) return null;
  return (
    <div
      style={backdrop}
      data-testid="surface-blur-dialog"
      role="dialog"
      aria-label={dlgLabel('dialog.surfaceBlur', 'Surface Blur')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div style={panel}>
        <strong>{dlgLabel('dialog.surfaceBlur', 'Surface Blur')}</strong>
        <label className="psy-prefs-row">
          Radius
          <input
            type="range"
            min={0}
            max={20}
            step={1}
            value={radius}
            data-testid="sb-radius"
            onChange={(e) => setRadius(Number(e.target.value))}
          />
          <span>{radius}</span>
        </label>
        <label className="psy-prefs-row">
          Threshold
          <input
            type="range"
            min={1}
            max={100}
            step={1}
            value={threshold}
            data-testid="sb-threshold"
            onChange={(e) => setThreshold(Number(e.target.value))}
          />
          <span>{threshold}</span>
        </label>
        <DualOkFooter
          onCancel={onCancel}
          testId="sb-apply"
          onApply={() => onApply(surfaceBlurJson(radius, threshold))}
        />
      </div>
    </div>
  );
}

export interface MotionBlurDialogProps {
  readonly open: boolean;
  readonly onCancel: () => void;
  readonly onApply: (extraJson: string) => void;
}

export function MotionBlurDialog({
  open,
  onCancel,
  onApply,
}: MotionBlurDialogProps): ReactNode {
  const [length, setLength] = useState(10);
  const [angle, setAngle] = useState(0);
  if (!open) return null;
  return (
    <div
      style={backdrop}
      data-testid="motion-blur-dialog"
      role="dialog"
      aria-label={dlgLabel('dialog.motionBlur', 'Motion Blur')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div style={panel}>
        <strong>{dlgLabel('dialog.motionBlur', 'Motion Blur')}</strong>
        <label className="psy-prefs-row">
          Distance
          <input
            type="range"
            min={1}
            max={100}
            step={1}
            value={length}
            data-testid="mb-length"
            onChange={(e) => setLength(Number(e.target.value))}
          />
          <span>{length}</span>
        </label>
        <label className="psy-prefs-row">
          Angle
          <input
            type="range"
            min={-180}
            max={180}
            step={1}
            value={angle}
            data-testid="mb-angle"
            onChange={(e) => setAngle(Number(e.target.value))}
          />
          <span>{angle}°</span>
        </label>
        <DualOkFooter
          onCancel={onCancel}
          testId="mb-apply"
          onApply={() => onApply(motionBlurJson(length, angle))}
        />
      </div>
    </div>
  );
}

export interface UnsharpMaskDialogProps {
  readonly open: boolean;
  readonly onCancel: () => void;
  readonly onApply: (extraJson: string) => void;
}

export function UnsharpMaskDialog({
  open,
  onCancel,
  onApply,
}: UnsharpMaskDialogProps): ReactNode {
  const [radius, setRadius] = useState(1);
  const [amount, setAmount] = useState(0.6);
  if (!open) return null;
  return (
    <div
      style={backdrop}
      data-testid="unsharp-dialog"
      role="dialog"
      aria-label={dlgLabel('dialog.unsharpMask', 'Unsharp Mask')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div style={panel}>
        <strong>{dlgLabel('dialog.unsharpMask', 'Unsharp Mask')}</strong>
        <label className="psy-prefs-row">
          Radius
          <input
            type="range"
            min={0.1}
            max={20}
            step={0.1}
            value={radius}
            data-testid="usm-radius"
            onChange={(e) => setRadius(Number(e.target.value))}
          />
          <span>{radius.toFixed(1)}</span>
        </label>
        <label className="psy-prefs-row">
          Amount
          <input
            type="range"
            min={0}
            max={5}
            step={0.05}
            value={amount}
            data-testid="usm-amount"
            onChange={(e) => setAmount(Number(e.target.value))}
          />
          <span>{amount.toFixed(2)}</span>
        </label>
        <DualOkFooter
          onCancel={onCancel}
          testId="usm-apply"
          onApply={() => onApply(unsharpMaskJson(radius, amount))}
        />
      </div>
    </div>
  );
}

export interface OffsetFilterDialogProps {
  readonly open: boolean;
  readonly onCancel: () => void;
  readonly onApply: (extraJson: string) => void;
}

export function OffsetFilterDialog({
  open,
  onCancel,
  onApply,
}: OffsetFilterDialogProps): ReactNode {
  const [dx, setDx] = useState(16);
  const [dy, setDy] = useState(16);
  if (!open) return null;
  return (
    <div
      style={backdrop}
      data-testid="offset-filter-dialog"
      role="dialog"
      aria-label={dlgLabel('dialog.offset', 'Offset')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div style={panel}>
        <strong>{dlgLabel('dialog.offset', 'Offset')}</strong>
        <label className="psy-prefs-row">
          Horizontal
          <input
            type="range"
            min={-200}
            max={200}
            step={1}
            value={dx}
            data-testid="off-dx"
            onChange={(e) => setDx(Number(e.target.value))}
          />
          <span>{dx}</span>
        </label>
        <label className="psy-prefs-row">
          Vertical
          <input
            type="range"
            min={-200}
            max={200}
            step={1}
            value={dy}
            data-testid="off-dy"
            onChange={(e) => setDy(Number(e.target.value))}
          />
          <span>{dy}</span>
        </label>
        <DualOkFooter
          onCancel={onCancel}
          testId="off-apply"
          onApply={() => onApply(offsetFilterJson(dx, dy))}
        />
      </div>
    </div>
  );
}

export interface GradientMapDialogProps {
  readonly open: boolean;
  readonly onCancel: () => void;
  readonly onApply: (extraJson: string) => void;
}

export function GradientMapDialog({
  open,
  onCancel,
  onApply,
}: GradientMapDialogProps): ReactNode {
  const [black, setBlack] = useState('#000028');
  const [white, setWhite] = useState('#ffdcb4');
  if (!open) return null;
  const hexToRgb = (hex: string): [number, number, number] => {
    const h = hex.replace('#', '');
    return [
      parseInt(h.slice(0, 2), 16) || 0,
      parseInt(h.slice(2, 4), 16) || 0,
      parseInt(h.slice(4, 6), 16) || 0,
    ];
  };
  return (
    <div
      style={backdrop}
      data-testid="gradient-map-dialog"
      role="dialog"
      aria-label={dlgLabel('dialog.gradientMap', 'Gradient Map')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div style={panel}>
        <strong>{dlgLabel('dialog.gradientMap', 'Gradient Map')}</strong>
        <label className="psy-prefs-row">
          Shadows
          <input
            type="color"
            value={black}
            data-testid="gm-black"
            onChange={(e) => setBlack(e.target.value)}
          />
        </label>
        <label className="psy-prefs-row">
          Highlights
          <input
            type="color"
            value={white}
            data-testid="gm-white"
            onChange={(e) => setWhite(e.target.value)}
          />
        </label>
        <DualOkFooter
          onCancel={onCancel}
          testId="gm-apply"
          onApply={() =>
            onApply(gradientMapJson(hexToRgb(black), hexToRgb(white)))
          }
        />
      </div>
    </div>
  );
}

export interface CustomFilterDialogProps {
  readonly open: boolean;
  readonly onCancel: () => void;
  readonly onApply: (extraJson: string) => void;
}

export function CustomFilterDialog({
  open,
  onCancel,
  onApply,
}: CustomFilterDialogProps): ReactNode {
  const [k, setK] = useState<number[]>(() => customIdentityPreset());
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState(0);
  if (!open) return null;
  const setCell = (i: number, v: number): void => {
    setK((prev) => {
      const next = [...prev];
      next[i] = v;
      return next;
    });
  };
  return (
    <div
      style={backdrop}
      data-testid="custom-filter-dialog"
      role="dialog"
      aria-label={dlgLabel('dialog.customFilter', 'Custom Filter')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div style={{ ...panel, width: 400 }}>
        <strong>{dlgLabel('dialog.customFilter', 'Custom Filter')}</strong>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: 6,
          }}
        >
          {Array.from({ length: 9 }, (_, i) => (
            <label key={i} className="psy-prefs-row" style={{ flexDirection: 'column' }}>
              k{i}
              <input
                type="number"
                step={0.1}
                value={k[i] ?? 0}
                data-testid={`custom-k${i}`}
                style={{ width: '100%' }}
                onChange={(e) => setCell(i, Number(e.target.value))}
              />
            </label>
          ))}
        </div>
        <label className="psy-prefs-row">
          Scale
          <input
            type="range"
            min={0.1}
            max={20}
            step={0.1}
            value={scale}
            data-testid="custom-scale"
            onChange={(e) => setScale(Number(e.target.value))}
          />
          <span>{scale.toFixed(1)}</span>
        </label>
        <label className="psy-prefs-row">
          Offset
          <input
            type="range"
            min={-128}
            max={128}
            step={1}
            value={offset}
            data-testid="custom-offset"
            onChange={(e) => setOffset(Number(e.target.value))}
          />
          <span>{offset}</span>
        </label>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="psy-layer-blend"
            onClick={() => setK(customIdentityPreset())}
          >
            Identity
          </button>
          <button
            type="button"
            className="psy-layer-blend"
            onClick={() => setK(customSharpenPreset())}
          >
            Sharpen
          </button>
          <button
            type="button"
            className="psy-layer-blend"
            onClick={() => setK(customEmbossPreset())}
          >
            Emboss
          </button>
        </div>
        <DualOkFooter
          onCancel={onCancel}
          testId="custom-apply"
          onApply={() => onApply(customFilterJson(k, scale, offset))}
        />
      </div>
    </div>
  );
}

export interface AddNoiseDialogProps {
  readonly open: boolean;
  readonly onCancel: () => void;
  readonly onApply: (extraJson: string) => void;
}

export function AddNoiseDialog({
  open,
  onCancel,
  onApply,
}: AddNoiseDialogProps): ReactNode {
  const [amount, setAmount] = useState(0.15);
  const [seed, setSeed] = useState(1);
  if (!open) return null;
  return (
    <div
      style={backdrop}
      data-testid="add-noise-dialog"
      role="dialog"
      aria-label={dlgLabel('dialog.addNoise', 'Add Noise')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div style={panel}>
        <strong>{dlgLabel('dialog.addNoise', 'Add Noise')}</strong>
        <label className="psy-prefs-row">
          Amount
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={amount}
            data-testid="noise-amount"
            onChange={(e) => setAmount(Number(e.target.value))}
          />
          <span>{amount.toFixed(2)}</span>
        </label>
        <label className="psy-prefs-row">
          Seed
          <input
            type="number"
            min={1}
            max={999999}
            step={1}
            value={seed}
            data-testid="noise-seed"
            onChange={(e) => setSeed(Number(e.target.value))}
          />
        </label>
        <DualOkFooter
          onCancel={onCancel}
          testId="noise-apply"
          onApply={() => onApply(addNoiseJson(amount, seed))}
        />
      </div>
    </div>
  );
}
