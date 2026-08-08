/**
 * Character / Type panel — **P3-18**.
 * Settings feed the Type **tool** (toolbar “T”): click canvas → modal edit →
 * Ctrl+Enter commits a new raster type layer (P3-17).
 */

import { useEffect, useState, type ReactNode } from 'react';

import {
  canLoadHostFontData,
  listHostFontFamilies,
  type HostFontFamily,
} from '@psyclone/platform';
import { useSessionStore } from '@psyclone/ui-state';

import {
  isWarpStyle,
  typeBendInputTestId,
  typeMaskToggleTestId,
  typeWarpSelectTestId,
  WARP_STYLES,
  warpStyleLabel,
  type WarpStyle,
} from '../../tools/type/textWarp.js';
import { typeToolSettings } from '../../viewport/useTypeTool.js';
import {
  CharacterPanel,
  DEFAULT_CHARACTER,
  type CharacterStyleVM,
} from './CharacterPanel.js';
import {
  DEFAULT_PARAGRAPH,
  ParagraphPanel,
  type ParagraphStyleVM,
} from './ParagraphPanel.js';

function syncCharFromSettings(): CharacterStyleVM {
  return {
    ...DEFAULT_CHARACTER,
    fontFamily: typeToolSettings.family,
    fontSize: typeToolSettings.sizePx,
    leading: typeToolSettings.leading,
    tracking: typeToolSettings.tracking,
    fauxBold: typeToolSettings.fauxBold,
    fauxItalic: typeToolSettings.fauxItalic,
    allCaps: typeToolSettings.allCaps,
    smallCaps: typeToolSettings.smallCaps,
    underline: typeToolSettings.underline,
    strikethrough: typeToolSettings.strikethrough,
    baselineShift: typeToolSettings.baselineShift,
    scaleX: typeToolSettings.scaleX,
    scaleY: typeToolSettings.scaleY,
    antiAlias: typeToolSettings.antiAlias,
    fill:
      typeToolSettings.fillHex ??
      useSessionStore.getState().foregroundHex ??
      '#000000',
  };
}

function syncParaFromSettings(): ParagraphStyleVM {
  return {
    ...DEFAULT_PARAGRAPH,
    align: typeToolSettings.align,
    firstLineIndent: typeToolSettings.firstLineIndent,
    leftIndent: typeToolSettings.leftIndent,
    rightIndent: typeToolSettings.rightIndent,
    spaceBefore: typeToolSettings.spaceBefore,
    spaceAfter: typeToolSettings.spaceAfter,
    hyphenate: typeToolSettings.hyphenate,
  };
}

export function TypePanel(): ReactNode {
  const [fonts, setFonts] = useState<HostFontFamily[]>([]);
  const [family, setFamily] = useState(typeToolSettings.family);
  const [size, setSize] = useState(typeToolSettings.sizePx);
  const [sample, setSample] = useState(typeToolSettings.sample);
  const [status, setStatus] = useState('Loading fonts…');
  const [char, setChar] = useState<CharacterStyleVM>(syncCharFromSettings);
  const [para, setPara] = useState<ParagraphStyleVM>(syncParaFromSettings);
  const [warpStyle, setWarpStyle] = useState<WarpStyle>(typeToolSettings.warpStyle);
  const [warpBend, setWarpBend] = useState(typeToolSettings.warpBend);
  const [warpDistortH, setWarpDistortH] = useState(typeToolSettings.warpDistortH);
  const [warpDistortV, setWarpDistortV] = useState(typeToolSettings.warpDistortV);
  const [typeMask, setTypeMask] = useState(typeToolSettings.typeMask);
  const setActiveTool = useSessionStore((s) => s.setActiveTool);
  const setStatusMessage = useSessionStore((s) => s.setStatusMessage);

  useEffect(() => {
    let cancelled = false;
    void listHostFontFamilies().then((list) => {
      if (cancelled) return;
      setFonts(list);
      if (list[0] && !list.some((f) => f.family === family)) {
        setFamily(list[0].family);
        typeToolSettings.family = list[0].family;
      }
      const lfa = canLoadHostFontData();
      setStatus(
        lfa
          ? `${list.length} faces (Local Font Access)`
          : `${list.length} standard families`,
      );
    });
    return () => {
      cancelled = true;
    };
  }, [family]);

  const syncSettings = (next: {
    family?: string;
    size?: number;
    sample?: string;
  }): void => {
    if (next.family !== undefined) {
      setFamily(next.family);
      typeToolSettings.family = next.family;
    }
    if (next.size !== undefined) {
      setSize(next.size);
      typeToolSettings.sizePx = next.size;
    }
    if (next.sample !== undefined) {
      setSample(next.sample);
      typeToolSettings.sample = next.sample;
    }
  };

  const onChar = (next: CharacterStyleVM): void => {
    setChar(next);
    typeToolSettings.family = next.fontFamily;
    typeToolSettings.sizePx = next.fontSize;
    typeToolSettings.leading = next.leading;
    typeToolSettings.tracking = next.tracking;
    typeToolSettings.fauxBold = next.fauxBold;
    typeToolSettings.fauxItalic = next.fauxItalic;
    typeToolSettings.allCaps = next.allCaps;
    typeToolSettings.smallCaps = next.smallCaps;
    typeToolSettings.underline = next.underline;
    typeToolSettings.strikethrough = next.strikethrough;
    typeToolSettings.baselineShift = next.baselineShift;
    typeToolSettings.scaleX = next.scaleX;
    typeToolSettings.scaleY = next.scaleY;
    typeToolSettings.antiAlias = next.antiAlias;
    typeToolSettings.fillHex = next.fill || null;
    setFamily(next.fontFamily);
    setSize(next.fontSize);
  };

  const onPara = (next: ParagraphStyleVM): void => {
    setPara(next);
    typeToolSettings.align = next.align;
    typeToolSettings.firstLineIndent = next.firstLineIndent;
    typeToolSettings.leftIndent = next.leftIndent;
    typeToolSettings.rightIndent = next.rightIndent;
    typeToolSettings.spaceBefore = next.spaceBefore;
    typeToolSettings.spaceAfter = next.spaceAfter;
    typeToolSettings.hyphenate = next.hyphenate;
  };

  return (
    <div className="psy-type-panel" data-testid="type-panel">
      <div className="psy-layers-header">
        <span>Type</span>
        <span className="psy-layers-doc">{status}</span>
      </div>
      <div className="psy-type-body">
        <p className="psy-panel-hint">
          Character + Paragraph + Warp feed the Type tool. Click canvas · type ·{' '}
          <strong>Ctrl+Enter</strong> commits a raster layer (or Type Mask
          selection). Type ▸ Create Work Path outlines the last sample box.
        </p>
        <label className="psy-options-control">
          <span className="psy-options-label">
            <input
              type="checkbox"
              checked={typeMask}
              data-testid={typeMaskToggleTestId()}
              onChange={(e) => {
                setTypeMask(e.target.checked);
                typeToolSettings.typeMask = e.target.checked;
              }}
            />{' '}
            Type Mask (selection, no layer)
          </span>
        </label>
        <label className="psy-options-control">
          <span className="psy-options-label">Warp</span>
          <select
            className="psy-layer-blend"
            data-testid={typeWarpSelectTestId()}
            value={warpStyle}
            onChange={(e) => {
              const v = e.target.value;
              if (!isWarpStyle(v)) return;
              setWarpStyle(v);
              typeToolSettings.warpStyle = v;
            }}
          >
            {WARP_STYLES.map((s) => (
              <option key={s} value={s}>
                {warpStyleLabel(s)}
              </option>
            ))}
          </select>
        </label>
        <label className="psy-options-control">
          <span className="psy-options-label">Bend %</span>
          <input
            type="number"
            className="psy-options-number"
            min={-100}
            max={100}
            value={warpBend}
            data-testid={typeBendInputTestId()}
            disabled={warpStyle === 'none'}
            onChange={(e) => {
              const n = Math.max(-100, Math.min(100, Number(e.target.value) || 0));
              setWarpBend(n);
              typeToolSettings.warpBend = n;
            }}
          />
        </label>
        <label className="psy-options-control">
          <span className="psy-options-label">H Distort %</span>
          <input
            type="number"
            className="psy-options-number"
            min={-100}
            max={100}
            value={warpDistortH}
            data-testid="type-warp-distort-h"
            onChange={(e) => {
              const n = Math.max(-100, Math.min(100, Number(e.target.value) || 0));
              setWarpDistortH(n);
              typeToolSettings.warpDistortH = n;
            }}
          />
        </label>
        <label className="psy-options-control">
          <span className="psy-options-label">V Distort %</span>
          <input
            type="number"
            className="psy-options-number"
            min={-100}
            max={100}
            value={warpDistortV}
            data-testid="type-warp-distort-v"
            onChange={(e) => {
              const n = Math.max(-100, Math.min(100, Number(e.target.value) || 0));
              setWarpDistortV(n);
              typeToolSettings.warpDistortV = n;
            }}
          />
        </label>
        <label className="psy-options-control">
          <span className="psy-options-label">Family</span>
          <select
            className="psy-layer-blend"
            style={{ maxWidth: '100%', width: '100%' }}
            value={family}
            data-testid="type-family"
            onChange={(e) => {
              syncSettings({ family: e.target.value });
              onChar({ ...char, fontFamily: e.target.value });
            }}
          >
            {fonts.map((f) => (
              <option key={f.family + (f.postscriptName ?? '')} value={f.family}>
                {f.family}
              </option>
            ))}
          </select>
        </label>
        <label className="psy-options-control">
          <span className="psy-options-label">Size</span>
          <input
            type="number"
            className="psy-options-number"
            min={4}
            max={512}
            value={size}
            data-testid="type-size"
            onChange={(e) => {
              const n = Number(e.target.value) || 12;
              syncSettings({ size: n });
              onChar({ ...char, fontSize: n });
            }}
          />
        </label>
        <label
          className="psy-options-control"
          style={{ flexDirection: 'column', alignItems: 'stretch' }}
        >
          <span className="psy-options-label">Sample text</span>
          <input
            type="text"
            value={sample}
            data-testid="type-sample"
            style={{
              width: '100%',
              background: 'var(--psy-bg-control)',
              border: '1px solid var(--psy-border-subtle)',
              color: 'var(--psy-text-primary)',
              borderRadius: 'var(--psy-radius-sm)',
              padding: '4px 6px',
              fontFamily: family,
              fontSize: Math.min(18, size),
            }}
            onChange={(e) => {
              syncSettings({ sample: e.target.value });
            }}
          />
        </label>
        <details open data-testid="type-character-details">
          <summary style={{ cursor: 'pointer', marginBottom: 6 }}>Character</summary>
          <CharacterPanel value={char} onChange={onChar} />
        </details>
        <details open data-testid="type-paragraph-details">
          <summary style={{ cursor: 'pointer', marginBottom: 6 }}>Paragraph</summary>
          <ParagraphPanel value={para} onChange={onPara} />
        </details>
        <button
          type="button"
          className="psy-type-apply"
          data-testid="type-activate-tool"
          onClick={() => {
            syncSettings({});
            setActiveTool('type');
            setStatusMessage(
              `Type tool — click canvas · type · Ctrl+Enter (seed: “${typeToolSettings.sample}”)`,
            );
          }}
        >
          Activate Type tool
        </button>
      </div>
    </div>
  );
}
