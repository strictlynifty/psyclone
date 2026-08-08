/**
 * Character panel — **P3-18**.
 * Emits commands only; no font rasterization in React.
 */

import { useEffect, useState } from 'react';

import { listHostFontFamilies, type HostFontFamily } from '@psyclone/platform';
import { useSessionStore } from '@psyclone/ui-state';

import { t } from '../../i18n/index.js';
import {
  applyStyleToRange,
  coerceRunsForText,
  singleStyleRun,
} from '../../tools/type/typeStyleRuns.js';
import { typeToolSettings } from '../../viewport/useTypeTool.js';

export interface CharacterStyleVM {
  fontFamily: string;
  fontSize: number;
  leading: number;
  tracking: number;
  fauxBold: boolean;
  fauxItalic: boolean;
  allCaps: boolean;
  smallCaps: boolean;
  underline: boolean;
  strikethrough: boolean;
  /** Baseline shift px (positive = up). */
  baselineShift: number;
  /** Horizontal scale % (100 = normal). */
  scaleX: number;
  /** Vertical scale % (100 = normal). */
  scaleY: number;
  antiAlias: "none" | "sharp" | "crisp" | "strong" | "smooth";
  fill: string;
}

export const DEFAULT_CHARACTER: CharacterStyleVM = {
  fontFamily: "sans-serif",
  fontSize: 12,
  leading: 0,
  tracking: 0,
  fauxBold: false,
  fauxItalic: false,
  allCaps: false,
  smallCaps: false,
  underline: false,
  strikethrough: false,
  baselineShift: 0,
  scaleX: 100,
  scaleY: 100,
  antiAlias: "smooth",
  fill: "#000000",
};

export interface CharacterPanelProps {
  value: CharacterStyleVM;
  onChange: (next: CharacterStyleVM) => void;
}

export function CharacterPanel({ value, onChange }: CharacterPanelProps) {
  const [fonts, setFonts] = useState<HostFontFamily[]>([]);
  useEffect(() => {
    let cancelled = false;
    void listHostFontFamilies().then((list) => {
      if (!cancelled) setFonts(list);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="psy-character-panel" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <label>
        {t('char.font')}
        {fonts.length > 0 ? (
          <select
            data-testid="char-font-family"
            value={value.fontFamily}
            onChange={(e) => onChange({ ...value, fontFamily: e.target.value })}
          >
            {/* Keep current value even if not in host list. */}
            {!fonts.some((f) => f.family === value.fontFamily) ? (
              <option value={value.fontFamily}>{value.fontFamily}</option>
            ) : null}
            {fonts.map((f) => (
              <option key={f.family + (f.postscriptName ?? '')} value={f.family}>
                {f.family}
              </option>
            ))}
          </select>
        ) : (
          <input
            data-testid="char-font-family"
            value={value.fontFamily}
            onChange={(e) => onChange({ ...value, fontFamily: e.target.value })}
          />
        )}
      </label>
      <label>
        {t('char.size')}
        <input
          type="number"
          value={value.fontSize}
          onChange={(e) => onChange({ ...value, fontSize: Number(e.target.value) || 12 })}
        />
      </label>
      <label>
        {t('char.leading')}
        <input
          type="number"
          value={value.leading}
          onChange={(e) => onChange({ ...value, leading: Number(e.target.value) || 0 })}
        />
      </label>
      <label>
        {t('char.tracking')}
        <input
          type="number"
          value={value.tracking}
          onChange={(e) => onChange({ ...value, tracking: Number(e.target.value) || 0 })}
        />
      </label>
      <label>
        <input
          type="checkbox"
          checked={value.fauxBold}
          onChange={(e) => onChange({ ...value, fauxBold: e.target.checked })}
        />
        {t('char.fauxBold')}
      </label>
      <label>
        <input
          type="checkbox"
          checked={value.fauxItalic}
          onChange={(e) => onChange({ ...value, fauxItalic: e.target.checked })}
        />
        {t('char.fauxItalic')}
      </label>
      <label>
        <input
          type="checkbox"
          data-testid="char-all-caps"
          checked={value.allCaps}
          onChange={(e) => onChange({ ...value, allCaps: e.target.checked })}
        />
        {t('char.allCaps')}
      </label>
      <label>
        <input
          type="checkbox"
          data-testid="char-small-caps"
          checked={value.smallCaps}
          onChange={(e) => onChange({ ...value, smallCaps: e.target.checked })}
        />
        {t('char.smallCaps')}
      </label>
      <label>
        <input
          type="checkbox"
          data-testid="char-underline"
          checked={value.underline}
          onChange={(e) => onChange({ ...value, underline: e.target.checked })}
        />
        {t('char.underline')}
      </label>
      <label>
        <input
          type="checkbox"
          data-testid="char-strikethrough"
          checked={value.strikethrough}
          onChange={(e) =>
            onChange({ ...value, strikethrough: e.target.checked })
          }
        />
        {t('char.strikethrough')}
      </label>
      <label>
        {t('char.baselineShift')}
        <input
          type="number"
          data-testid="char-baseline-shift"
          value={value.baselineShift}
          onChange={(e) =>
            onChange({
              ...value,
              baselineShift: Number(e.target.value) || 0,
            })
          }
        />
      </label>
      <label>
        {t('char.scaleX')}
        <input
          type="number"
          data-testid="char-scale-x"
          min={1}
          max={400}
          value={value.scaleX}
          onChange={(e) =>
            onChange({
              ...value,
              scaleX: Math.max(1, Number(e.target.value) || 100),
            })
          }
        />
      </label>
      <label>
        {t('char.scaleY')}
        <input
          type="number"
          data-testid="char-scale-y"
          min={1}
          max={400}
          value={value.scaleY}
          onChange={(e) =>
            onChange({
              ...value,
              scaleY: Math.max(1, Number(e.target.value) || 100),
            })
          }
        />
      </label>
      <label>
        {t('char.antiAlias')}
        <select
          data-testid="char-antialias"
          value={value.antiAlias}
          onChange={(e) =>
            onChange({
              ...value,
              antiAlias: e.target.value as CharacterStyleVM["antiAlias"],
            })
          }
        >
          <option value="none">{t('char.aaNone')}</option>
          <option value="sharp">{t('char.aaSharp')}</option>
          <option value="crisp">{t('char.aaCrisp')}</option>
          <option value="strong">{t('char.aaStrong')}</option>
          <option value="smooth">{t('char.aaSmooth')}</option>
        </select>
      </label>
      <label>
        {t('shape.fill')}
        <input
          type="color"
          data-testid="char-fill"
          value={value.fill?.startsWith('#') ? value.fill.slice(0, 7) : '#000000'}
          onChange={(e) => onChange({ ...value, fill: e.target.value })}
        />
      </label>
      <p style={{ fontSize: 11, opacity: 0.7, margin: 0 }}>
        {t('char.vectorHint')}
      </p>
      <button
        type="button"
        data-testid="char-apply-range"
        style={{ marginTop: 6, fontSize: 12 }}
        onClick={() => {
          // Multi-style: apply Character fields to the live type selection range.
          const g = globalThis as unknown as {
            __psyTypeEditText?: string;
            __psyTypeSelStart?: number;
            __psyTypeSelEnd?: number;
          };
          const full = g.__psyTypeEditText || typeToolSettings.sample || 'A';
          const base = coerceRunsForText(
            full,
            typeToolSettings.styleRuns ?? undefined,
            typeToolSettings.family,
            typeToolSettings.sizePx,
          );
          const a = g.__psyTypeSelStart ?? 0;
          const b =
            g.__psyTypeSelEnd ??
            Math.min(full.length, Math.max(1, Math.floor(full.length / 2)));
          const next = applyStyleToRange(full, base, a, b, {
            family: value.fontFamily,
            sizePx: value.fontSize,
            bold: value.fauxBold,
            italic: value.fauxItalic,
          });
          typeToolSettings.styleRuns =
            next.length > 0
              ? next
              : singleStyleRun(full, value.fontFamily, value.fontSize);
          typeToolSettings.family = value.fontFamily;
          typeToolSettings.sizePx = value.fontSize;
          typeToolSettings.fauxBold = value.fauxBold;
          typeToolSettings.fauxItalic = value.fauxItalic;
          typeToolSettings.leading = value.leading;
          typeToolSettings.tracking = value.tracking;
          typeToolSettings.allCaps = value.allCaps;
          typeToolSettings.smallCaps = value.smallCaps;
          typeToolSettings.underline = value.underline;
          typeToolSettings.strikethrough = value.strikethrough;
          typeToolSettings.baselineShift = value.baselineShift;
          typeToolSettings.scaleX = value.scaleX;
          typeToolSettings.scaleY = value.scaleY;
          typeToolSettings.antiAlias = value.antiAlias;
          useSessionStore
            .getState()
            .setStatusMessage(
              `Character applied to range ${a}–${b} · ${next.length} style run(s)`,
            );
        }}
      >
        Apply to selection range
      </button>
    </div>
  );
}