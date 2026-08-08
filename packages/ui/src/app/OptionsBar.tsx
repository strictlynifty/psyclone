/**
 * OptionsBar — **P2-03**, `02` §5.2 / mockup skin-modern OB.
 *
 * Brush / eraser / bucket / Type / Pen / Hand controls bound to session + tool settings.
 * Foreground colour drives brush, fill, and type stamp.
 */

import { useState, type ReactNode } from 'react';

import {
  selectActiveToolId,
  selectBackgroundHex,
  selectBrush,
  selectBucket,
  selectForegroundHex,
  useSessionStore,
} from '@psyclone/ui-state';

import { typeToolSettings } from '../viewport/useTypeTool.js';
import { shapeToolSettings } from '../viewport/useShapeTool.js';
import type { ShapeKind } from '../tools/shape/shapeRaster.js';
import {
  shapeKindFromToolId,
  toolIdFromShapeKind,
} from '../tools/shapeToolIds.js';
import { toolIdFromTypeSettings } from '../tools/typeToolIds.js';
import { rememberToolSelection } from '../tools/toolKeyboard.js';
import {
  listRecentColors,
  pushRecentColor,
} from '../color/recentColors.js';
import { moveToolSettings } from '../viewport/moveToolSettings.js';
import { ARTBOARD_PRESETS } from '../panels/artboards/artboardsSession.js';
import { eyedropperSettings } from '../viewport/eyedropperSettings.js';
import {
  setWandSampleSize,
  wandSampleSize,
  wandSettings,
} from '../viewport/wandSettings.js';
import { bucketSettings } from '../viewport/bucketSettings.js';
import {
  marqueeSettings,
  type MarqueeStyle,
} from '../viewport/marqueeSettings.js';
import { sampleScopeSettings } from '../viewport/sampleScope.js';
import {
  SAMPLE_SIZES,
  type SampleSize,
} from '../color/sampleAverage.js';
import { t } from '../i18n/index.js';

export function OptionsBar(): ReactNode {
  const toolId = useSessionStore(selectActiveToolId);
  const brush = useSessionStore(selectBrush);
  const bucket = useSessionStore(selectBucket);
  const fg = useSessionStore(selectForegroundHex);
  const bg = useSessionStore(selectBackgroundHex);
  const setBrush = useSessionStore((s) => s.setBrush);
  const setBucket = useSessionStore((s) => s.setBucket);
  const setForegroundHex = useSessionStore((s) => s.setForegroundHex);
  const setBackgroundHex = useSessionStore((s) => s.setBackgroundHex);
  const swapFgBg = useSessionStore((s) => s.swapForegroundBackground);
  const resetColors = useSessionStore((s) => s.resetDefaultColors);
  // Local tick so recent swatches re-render after push.
  const [recentTick, setRecentTick] = useState(0);
  const recent = listRecentColors();
  void recentTick;
  const [moveAutoSelect, setMoveAutoSelect] = useState(
    moveToolSettings.autoSelect,
  );
  const [eyeSample, setEyeSample] = useState(eyedropperSettings.sampleSize);
  const [wandContiguous, setWandContiguous] = useState(wandSettings.contiguous);
  const [wandAntiAlias, setWandAntiAlias] = useState(wandSettings.antiAlias);
  const [wandSample, setWandSample] = useState(wandSampleSize());
  const [bucketContiguous, setBucketContiguous] = useState(
    bucketSettings.contiguous,
  );
  const [marqueeStyle, setMarqueeStyle] = useState(marqueeSettings.style);
  const [sampleAllLayers, setSampleAllLayers] = useState(
    sampleScopeSettings.sampleAllLayers,
  );

  const sampleAllCheckbox = (
    <label
      className="psy-options-control"
      data-control="sample-all-layers"
      style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
    >
      <input
        type="checkbox"
        checked={sampleAllLayers}
        data-testid="sample-all-layers"
        aria-label={t('a11y.sampleAllLayers')}
        onChange={(e) => {
          const v = e.target.checked;
          sampleScopeSettings.sampleAllLayers = v;
          setSampleAllLayers(v);
        }}
      />
      <span className="psy-options-label">{t('a11y.sampleAllLayers')}</span>
    </label>
  );
  // Local mirrors for type settings (module singleton is not React state).
  const [typeFamily, setTypeFamily] = useState(typeToolSettings.family);
  const [typeSize, setTypeSize] = useState(typeToolSettings.sizePx);
  const [typeSample, setTypeSample] = useState(typeToolSettings.sample);
  const [typeMask, setTypeMask] = useState(typeToolSettings.typeMask);
  const [typeVertical, setTypeVertical] = useState(typeToolSettings.vertical);
  const [typeWarp, setTypeWarp] = useState(typeToolSettings.warpStyle);
  const [typeWarpBend, setTypeWarpBend] = useState(typeToolSettings.warpBend);
  const [typeWarpH, setTypeWarpH] = useState(typeToolSettings.warpDistortH);
  const [typeWarpV, setTypeWarpV] = useState(typeToolSettings.warpDistortV);
  const [shapeKind, setShapeKind] = useState<ShapeKind>(() => {
    const t = useSessionStore.getState().activeToolId;
    if (
      t === 'shape' ||
      t === 'shapeEllipse' ||
      t === 'shapePolygon' ||
      t === 'shapeLine'
    ) {
      return shapeKindFromToolId(t);
    }
    return shapeToolSettings.kind;
  });
  const [shapeFill, setShapeFill] = useState(shapeToolSettings.fill);
  const [shapeStroke, setShapeStroke] = useState(shapeToolSettings.stroke);
  const [shapeWidth, setShapeWidth] = useState(shapeToolSettings.strokeWidth);
  const [shapeDash, setShapeDash] = useState(shapeToolSettings.dash);
  const [shapeCap, setShapeCap] = useState(shapeToolSettings.cap);
  const [shapeJoin, setShapeJoin] = useState(shapeToolSettings.join);
  const [shapeAlign, setShapeAlign] = useState(shapeToolSettings.align);

  const toolTitle = (() => {
    const key = `tool.${toolId}` as const;
    const translated = t(key);
    // i18n falls back to raw key when missing — keep id readable.
    return translated === key ? toolId : translated;
  })();

  return (
    <div className="psy-options-bar" data-testid="options-bar" data-tool={toolId}>
      <span className="psy-options-tool" title={toolId}>
        {toolTitle}
      </span>
      <label className="psy-options-control" data-control="foreground">
        <span className="psy-options-label">FG</span>
        <input
          type="color"
          value={fg}
          aria-label={t('a11y.fgColor')}
          data-testid="foreground-color"
          onChange={(e) => {
            setForegroundHex(e.target.value);
            pushRecentColor(e.target.value);
            setRecentTick((n) => n + 1);
          }}
        />
      </label>
      <label className="psy-options-control" data-control="background">
        <span className="psy-options-label">BG</span>
        <input
          type="color"
          value={bg}
          aria-label={t('a11y.bgColor')}
          data-testid="background-color"
          onChange={(e) => {
            setBackgroundHex(e.target.value);
          }}
        />
      </label>
      <button
        type="button"
        className="psy-options-control"
        data-testid="swap-fg-bg"
        title={t('color.swapFgBg')}
        aria-label={t('color.swapFgBg')}
        onClick={() => {
          swapFgBg();
        }}
        style={{ fontSize: 11, padding: '2px 6px' }}
      >
        ⇄
      </button>
      <button
        type="button"
        className="psy-options-control"
        data-testid="default-colors"
        title={t('color.defaultBw')}
        aria-label={t('color.defaultBw')}
        onClick={() => {
          resetColors();
        }}
        style={{ fontSize: 11, padding: '2px 6px' }}
      >
        D
      </button>
      {recent.length > 0 ? (
        <span
          className="psy-options-control"
          data-testid="recent-colors"
          title={t('color.recentFg')}
          style={{ display: 'inline-flex', gap: 3, alignItems: 'center' }}
        >
          {recent.slice(0, 8).map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`FG ${c}`}
              data-testid={`recent-color-${c.slice(1)}`}
              onClick={() => {
                setForegroundHex(c);
                pushRecentColor(c);
                setRecentTick((n) => n + 1);
              }}
              style={{
                width: 14,
                height: 14,
                padding: 0,
                border: c === fg ? '2px solid var(--psy-accent, #00cae3)' : '1px solid #555',
                borderRadius: 2,
                background: c,
                cursor: 'pointer',
              }}
            />
          ))}
        </span>
      ) : null}
      {(toolId === 'brush' || toolId === 'pencil' || toolId === 'eraser') && (
        <span className="psy-options-hint" data-testid="brush-line-hint" style={{ fontSize: 10, opacity: 0.75 }}>
          {t('options.shiftClickLine')}
        </span>
      )}
      {toolId === 'brush' ||
      toolId === 'eraser' ||
      toolId === 'pencil' ||
      toolId === 'backgroundEraser' ||
      toolId === 'magicEraser' ||
      toolId === 'clone' ||
      toolId === 'spotHeal' ||
      toolId === 'heal' ||
      toolId === 'redEye' ||
      toolId === 'quickSelect' ||
      toolId === 'smudge' ? (
        <>
          <label className="psy-options-control" data-control="size">
            <span className="psy-options-label">{t('a11y.brushSize')}</span>
            <input
              type="number"
              min={1}
              max={500}
              value={brush.sizePx}
              aria-label={t('a11y.brushSize')}
              className="psy-options-number"
              data-testid="brush-size"
              onChange={(e) => {
                setBrush({ sizePx: Number(e.target.value) || 1 });
              }}
            />
          </label>
          <label className="psy-options-control" data-control="hardness">
            <span className="psy-options-label">{t('a11y.brushHardness')}</span>
            <input
              type="number"
              min={0}
              max={100}
              value={brush.hardness}
              aria-label={t('a11y.brushHardness')}
              className="psy-options-number"
              data-testid="brush-hardness"
              onChange={(e) => {
                setBrush({ hardness: Number(e.target.value) || 0 });
              }}
            />
          </label>
          <label className="psy-options-control" data-control="opacity">
            <span className="psy-options-label">{t('a11y.opacity')}</span>
            <input
              type="number"
              min={0}
              max={100}
              value={brush.opacity}
              aria-label={t('a11y.opacity')}
              className="psy-options-number"
              data-testid="brush-opacity"
              onChange={(e) => {
                setBrush({ opacity: Number(e.target.value) || 0 });
              }}
            />
          </label>
          <label className="psy-options-control" data-control="flow">
            <span className="psy-options-label">{t('a11y.flow')}</span>
            <input
              type="number"
              min={1}
              max={100}
              value={brush.flow}
              aria-label={t('a11y.flow')}
              className="psy-options-number"
              data-testid="brush-flow"
              onChange={(e) => {
                setBrush({ flow: Number(e.target.value) || 1 });
              }}
            />
          </label>
        </>
      ) : toolId === 'type' ||
        toolId === 'typeVertical' ||
        toolId === 'typeMask' ||
        toolId === 'typeVerticalMask' ? (
        <>
          <label className="psy-options-control" data-control="type-family">
            <span className="psy-options-label">{t('a11y.typeFamily')}</span>
            <input
              type="text"
              value={typeFamily}
              aria-label={t('a11y.typeFamily')}
              className="psy-options-number"
              style={{ width: 120, textAlign: 'left' }}
              data-testid="options-type-family"
              onChange={(e) => {
                const v = e.target.value;
                setTypeFamily(v);
                typeToolSettings.family = v;
              }}
            />
          </label>
          <label className="psy-options-control" data-control="type-size">
            <span className="psy-options-label">{t('a11y.typeSize')}</span>
            <input
              type="number"
              min={4}
              max={512}
              value={typeSize}
              aria-label={t('a11y.typeSize')}
              className="psy-options-number"
              data-testid="options-type-size"
              onChange={(e) => {
                const v = Number(e.target.value) || 12;
                setTypeSize(v);
                typeToolSettings.sizePx = v;
              }}
            />
          </label>
          <label className="psy-options-control" data-control="type-sample">
            <span className="psy-options-label">{t('options.seed')}</span>
            <input
              type="text"
              value={typeSample}
              aria-label={t('a11y.typeSeed')}
              className="psy-options-number"
              style={{ width: 100, textAlign: 'left' }}
              data-testid="options-type-sample"
              onChange={(e) => {
                const v = e.target.value;
                setTypeSample(v);
                typeToolSettings.sample = v;
              }}
            />
          </label>
          <label className="psy-options-control" data-control="type-mask">
            <span className="psy-options-label">
              <input
                type="checkbox"
                checked={typeMask}
                data-testid="options-type-mask"
                onChange={(e) => {
                  const mask = e.target.checked;
                  setTypeMask(mask);
                  typeToolSettings.typeMask = mask;
                  const id = toolIdFromTypeSettings(typeToolSettings.vertical, mask);
                  rememberToolSelection(id);
                  useSessionStore.getState().setActiveTool(id);
                }}
              />{' '}
              Mask
            </span>
          </label>
          <label className="psy-options-control" data-control="type-vertical">
            <span className="psy-options-label">
              <input
                type="checkbox"
                checked={typeVertical}
                data-testid="options-type-vertical"
                onChange={(e) => {
                  const vert = e.target.checked;
                  setTypeVertical(vert);
                  typeToolSettings.vertical = vert;
                  const id = toolIdFromTypeSettings(vert, typeToolSettings.typeMask);
                  rememberToolSelection(id);
                  useSessionStore.getState().setActiveTool(id);
                }}
              />{' '}
              Vertical
            </span>
          </label>
          <label className="psy-options-control" data-control="type-warp">
            <span className="psy-options-label">{t('options.warp')}</span>
            <select
              className="psy-layer-blend"
              data-testid="options-type-warp"
              value={typeWarp}
              onChange={(e) => {
                const v = e.target.value as typeof typeToolSettings.warpStyle;
                setTypeWarp(v);
                typeToolSettings.warpStyle = v;
                if (v !== 'none' && typeToolSettings.warpBend === 0) {
                  typeToolSettings.warpBend = 50;
                  setTypeWarpBend(50);
                }
              }}
            >
              {(
                [
                  'none',
                  'arc',
                  'arcLower',
                  'arcUpper',
                  'arch',
                  'bulge',
                  'shellLower',
                  'shellUpper',
                  'flag',
                  'wave',
                  'fish',
                  'rise',
                  'fisheye',
                  'inflate',
                  'squeeze',
                  'twist',
                ] as const
              ).map((id) => (
                <option key={id} value={id}>
                  {id === 'none'
                    ? 'None'
                    : id.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase())}
                </option>
              ))}
            </select>
          </label>
          <label className="psy-options-control" data-control="type-warp-bend">
            <span className="psy-options-label">{t('options.bend')}</span>
            <input
              type="number"
              className="psy-options-number"
              min={-100}
              max={100}
              data-testid="options-type-warp-bend"
              value={typeWarpBend}
              disabled={typeWarp === 'none'}
              onChange={(e) => {
                const n = Math.max(
                  -100,
                  Math.min(100, Number(e.target.value) || 0),
                );
                setTypeWarpBend(n);
                typeToolSettings.warpBend = n;
              }}
            />
          </label>
          <label className="psy-options-control" data-control="type-warp-dh">
            <span className="psy-options-label">H%</span>
            <input
              type="number"
              className="psy-options-number"
              min={-100}
              max={100}
              data-testid="options-type-warp-h"
              value={typeWarpH}
              onChange={(e) => {
                const n = Math.max(
                  -100,
                  Math.min(100, Number(e.target.value) || 0),
                );
                setTypeWarpH(n);
                typeToolSettings.warpDistortH = n;
              }}
            />
          </label>
          <label className="psy-options-control" data-control="type-warp-dv">
            <span className="psy-options-label">V%</span>
            <input
              type="number"
              className="psy-options-number"
              min={-100}
              max={100}
              data-testid="options-type-warp-v"
              value={typeWarpV}
              onChange={(e) => {
                const n = Math.max(
                  -100,
                  Math.min(100, Number(e.target.value) || 0),
                );
                setTypeWarpV(n);
                typeToolSettings.warpDistortV = n;
              }}
            />
          </label>
          <span className="psy-options-label" style={{ opacity: 0.7 }}>
            Click · type · Ctrl+Enter commit
          </span>
        </>
      ) : toolId === 'pen' ? (
        <span className="psy-options-label" style={{ opacity: 0.7 }}>
          Click anchors · drag Bézier · Enter/dbl-click close · Esc clear
        </span>
      ) : toolId === 'pathSelect' ? (
        <span className="psy-options-label" style={{ opacity: 0.7 }}>
          Drag anchors · Enter update path · Ctrl+Enter stroke FG
        </span>
      ) : toolId === 'move' ? (
        <>
          <label
            className="psy-options-control"
            data-control="auto-select"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <input
              type="checkbox"
              checked={moveAutoSelect}
              data-testid="move-auto-select"
              aria-label={t('a11y.autoSelect')}
              onChange={(e) => {
                const v = e.target.checked;
                moveToolSettings.autoSelect = v;
                setMoveAutoSelect(v);
              }}
            />
            <span className="psy-options-label">{t('a11y.autoSelect')}</span>
          </label>
          <span className="psy-options-label" style={{ opacity: 0.7 }}>
            {moveAutoSelect
              ? t('options.moveAutoHint')
              : t('options.moveManualHint')}
          </span>
          {/* P6-15 Artboard sub-tool residual (mockup): presets on Move options */}
          <label className="psy-options-control" data-control="artboard-preset">
            <span className="psy-options-label">{t('panel.artboards')}</span>
            <select
              data-testid="move-artboard-preset"
              defaultValue=""
              aria-label={t('a11y.artboardPreset')}
              onChange={(e) => {
                const v = e.target.value;
                if (!v) return;
                void import('../panels/artboards/artboardsSession.js').then(
                  ({ newArtboard, getArtboards }) => {
                    const id = newArtboard({
                      presetName: v,
                      name: v,
                    });
                    const full = getArtboards().find((b) => b.id === id);
                    if (full) {
                      void import('../viewport/corePaint.js').then(
                        ({ coreArtboardOp }) => {
                          void coreArtboardOp({
                            op: 'new',
                            artboardId: id,
                            name: full.name,
                            x: full.x,
                            y: full.y,
                            width: full.width,
                            height: full.height,
                          });
                        },
                      );
                    }
                    try {
                      void import('../panels/actions/actionsSession.js').then(
                        ({ isActionsRecording, recordActionStep }) => {
                          if (isActionsRecording()) {
                            recordActionStep(
                              'newArtboard',
                              `Artboard preset “${v}”`,
                              {
                                artboardId: id,
                                name: v,
                                presetName: v,
                              },
                            );
                          }
                        },
                      );
                    } catch {
                      /* optional */
                    }
                    useSessionStore
                      .getState()
                      .setStatusMessage(`Artboard “${v}” (${id})`);
                    globalThis.dispatchEvent(
                      new CustomEvent('psy:artboards-changed'),
                    );
                  },
                );
                e.target.value = '';
              }}
            >
              <option value="">Size…</option>
              {ARTBOARD_PRESETS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </label>
        </>
      ) : toolId === 'hand' ? (
        <span className="psy-options-label" style={{ opacity: 0.7 }}>
          Drag pan (cached — no re-flatten) · double-click Fit on Screen
        </span>
      ) : toolId === 'zoom' ? (
        <span className="psy-options-label" style={{ opacity: 0.7 }}>
          Click in · Alt out · drag marquee · double-click Fit
        </span>
      ) : toolId === 'bucket' ? (
        <>
          <label className="psy-options-control" data-control="tolerance">
            <span className="psy-options-label">{t('a11y.tolerance')}</span>
            <input
              type="number"
              min={0}
              max={255}
              value={bucket.tolerance}
              aria-label={t('a11y.tolerance')}
              className="psy-options-number"
              data-testid="bucket-tolerance"
              onChange={(e) => {
                setBucket({ tolerance: Number(e.target.value) || 0 });
              }}
            />
          </label>
          <label
            className="psy-options-control"
            data-control="bucket-contiguous"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <input
              type="checkbox"
              checked={bucketContiguous}
              data-testid="bucket-contiguous"
              aria-label={t('a11y.contiguous')}
              onChange={(e) => {
                const v = e.target.checked;
                bucketSettings.contiguous = v;
                setBucketContiguous(v);
              }}
            />
            <span className="psy-options-label">{t('a11y.contiguous')}</span>
          </label>
          {sampleAllCheckbox}
        </>
      ) : toolId === 'marquee' ? (
        <>
          <label className="psy-options-control" data-control="marquee-style">
            <span className="psy-options-label">{t('options.style')}</span>
            <select
              className="psy-layer-blend"
              data-testid="marquee-style"
              value={marqueeStyle}
              aria-label={t('a11y.marqueeStyle')}
              onChange={(e) => {
                const v = e.target.value as MarqueeStyle;
                marqueeSettings.style = v;
                setMarqueeStyle(v);
              }}
            >
              <option value="rect">{t('options.marqueeNormal')}</option>
              <option value="singleRow">{t('options.singleRow')}</option>
              <option value="singleColumn">{t('options.singleColumn')}</option>
            </select>
          </label>
          <span className="psy-options-label" style={{ opacity: 0.7 }}>
            {marqueeStyle === 'rect'
              ? 'Drag · Shift 1:1 · Alt centre · start+Shift add · Alt sub'
              : marqueeStyle === 'singleRow'
                ? t('options.marqueeRowHint')
                : t('options.marqueeColHint')}
          </span>
        </>
      ) : toolId === 'ellipse' ? (
        <span className="psy-options-label" style={{ opacity: 0.7 }}>
          Drag · Shift 1:1 · Alt centre · start+Shift add · Alt sub
        </span>
      ) : toolId === 'clone' ? (
        <>
          <label className="psy-options-control" data-control="clone-aligned">
            <input
              type="checkbox"
              defaultChecked={true}
              onChange={(e) => {
                void import('../viewport/cloneSource.js').then(
                  ({ setCloneAligned }) => {
                    setCloneAligned(e.target.checked);
                  },
                );
              }}
            />
            <span className="psy-options-label">{t('options.aligned')}</span>
          </label>
          <label className="psy-options-control" data-control="clone-sample-all">
            <input
              type="checkbox"
              defaultChecked={false}
              onChange={(e) => {
                void import('../viewport/cloneSource.js').then(
                  ({ setCloneSampleAll }) => {
                    setCloneSampleAll(e.target.checked);
                  },
                );
              }}
            />
            <span className="psy-options-label">{t('a11y.sampleAllLayers')}</span>
          </label>
          <span className="psy-options-label" style={{ opacity: 0.7 }}>
            Alt-click source · drag to paint clone
          </span>
        </>
      ) : toolId === 'spotHeal' ? (
        <>
          <label className="psy-options-control" data-control="spot-heal-type">
            <span className="psy-options-label">{t('options.type')}</span>
            <select
              className="psy-options-select"
              defaultValue="proximity"
              onChange={(e) => {
                void import('../viewport/healSource.js').then(
                  ({ setSpotCreateTexture }) => {
                    setSpotCreateTexture(e.target.value === 'texture');
                  },
                );
              }}
            >
              <option value="proximity">{t('options.proximityMatch')}</option>
              <option value="texture">{t('options.createTexture')}</option>
            </select>
          </label>
          <label className="psy-options-control" data-control="spot-heal-diffusion">
            <span className="psy-options-label">{t('options.diffusion')}</span>
            <input
              type="range"
              min={1}
              max={7}
              defaultValue={5}
              onChange={(e) => {
                void import('../viewport/healSource.js').then(
                  ({ setHealDiffusion }) => {
                    setHealDiffusion(Number(e.target.value));
                  },
                );
              }}
            />
          </label>
          <span className="psy-options-label" style={{ opacity: 0.7 }}>
            Drag to heal · size from brush
          </span>
        </>
      ) : toolId === 'heal' ? (
        <>
          <label className="psy-options-control" data-control="heal-source-mode">
            <span className="psy-options-label">{t('options.source')}</span>
            <select
              className="psy-options-select"
              defaultValue="sampled"
              onChange={(e) => {
                void import('../viewport/healSource.js').then(
                  async ({ setHealSourceMode, setHealPatternId }) => {
                    const mode =
                      e.target.value === 'pattern' ? 'pattern' : 'sampled';
                    setHealSourceMode(mode);
                    if (mode === 'pattern') {
                      const {
                        resolveFillPatternId,
                        getPatternPixels,
                        listPatterns,
                      } = await import('../patterns/patternStore.js');
                      const { coreDefinePaintPattern, isCorePaintAvailable } =
                        await import('../viewport/corePaint.js');
                      const pid = resolveFillPatternId();
                      if (!pid) {
                        useSessionStore
                          .getState()
                          .setStatusMessage(
                            'Heal Source Pattern: define a pattern first (Edit ▸ Define Pattern)',
                          );
                        setHealSourceMode('sampled');
                        e.target.value = 'sampled';
                        return;
                      }
                      setHealPatternId(pid);
                      const px = getPatternPixels(pid);
                      const meta = listPatterns().find((p) => p.id === pid);
                      if (
                        px &&
                        meta &&
                        isCorePaintAvailable() &&
                        meta.width > 0 &&
                        meta.height > 0
                      ) {
                        await coreDefinePaintPattern(
                          pid,
                          meta.name,
                          meta.width,
                          meta.height,
                          px,
                        );
                      }
                      useSessionStore
                        .getState()
                        .setStatusMessage(`Heal Source: Pattern “${meta?.name ?? pid}”`);
                    }
                  },
                );
              }}
            >
              <option value="sampled">{t('options.sampled')}</option>
              <option value="pattern">{t('options.pattern')}</option>
            </select>
          </label>
          <label className="psy-options-control" data-control="heal-aligned">
            <input
              type="checkbox"
              defaultChecked={true}
              onChange={(e) => {
                void import('../viewport/healSource.js').then(
                  ({ setHealAligned }) => {
                    setHealAligned(e.target.checked);
                  },
                );
              }}
            />
            <span className="psy-options-label">{t('options.aligned')}</span>
          </label>
          <label className="psy-options-control" data-control="heal-sample-all">
            <input
              type="checkbox"
              defaultChecked={false}
              onChange={(e) => {
                void import('../viewport/healSource.js').then(
                  ({ setHealSampleAll }) => {
                    setHealSampleAll(e.target.checked);
                  },
                );
              }}
            />
            <span className="psy-options-label">{t('a11y.sampleAllLayers')}</span>
          </label>
          <label className="psy-options-control" data-control="heal-diffusion">
            <span className="psy-options-label">{t('options.diffusion')}</span>
            <input
              type="range"
              min={1}
              max={7}
              defaultValue={5}
              onChange={(e) => {
                void import('../viewport/healSource.js').then(
                  ({ setHealDiffusion }) => {
                    setHealDiffusion(Number(e.target.value));
                  },
                );
              }}
            />
          </label>
          <span className="psy-options-label" style={{ opacity: 0.7 }}>
            Alt-click source · or Pattern · drag seamless heal
          </span>
        </>
      ) : toolId === 'patch' ? (
        <>
          <label className="psy-options-control" data-control="patch-mode">
            <span className="psy-options-label">{t('options.patch')}</span>
            <select
              className="psy-options-select"
              defaultValue="source"
              onChange={(e) => {
                void import('../viewport/patchTool.js').then(
                  ({ setPatchMode }) => {
                    setPatchMode(
                      e.target.value === 'destination'
                        ? 'destination'
                        : 'source',
                    );
                  },
                );
              }}
            >
              <option value="source">{t('options.source')}</option>
              <option value="destination">{t('options.destination')}</option>
            </select>
          </label>
          <label className="psy-options-control" data-control="patch-heal">
            <input
              type="checkbox"
              defaultChecked={true}
              onChange={(e) => {
                void import('../viewport/patchTool.js').then(
                  ({ setPatchHeal }) => {
                    setPatchHeal(e.target.checked);
                  },
                );
              }}
            />
            <span className="psy-options-label">{t('options.heal')}</span>
          </label>
          <label className="psy-options-control" data-control="patch-sample-all">
            <input
              type="checkbox"
              defaultChecked={false}
              onChange={(e) => {
                void import('../viewport/patchTool.js').then(
                  ({ setPatchSampleAll }) => {
                    setPatchSampleAll(e.target.checked);
                  },
                );
              }}
            />
            <span className="psy-options-label">{t('a11y.sampleAllLayers')}</span>
          </label>
          <label className="psy-options-control" data-control="patch-feather">
            <span className="psy-options-label">{t('options.feather')}</span>
            <input
              type="range"
              min={0}
              max={32}
              defaultValue={4}
              onChange={(e) => {
                void import('../viewport/patchTool.js').then(
                  ({ setPatchFeather }) => {
                    setPatchFeather(Number(e.target.value));
                  },
                );
              }}
            />
          </label>
          <label className="psy-options-control" data-control="patch-diffusion">
            <span className="psy-options-label">{t('options.diffusion')}</span>
            <input
              type="range"
              min={1}
              max={7}
              defaultValue={5}
              onChange={(e) => {
                void import('../viewport/patchTool.js').then(
                  ({ setPatchDiffusion }) => {
                    setPatchDiffusion(Number(e.target.value));
                  },
                );
              }}
            />
          </label>
          <label className="psy-options-control" data-control="patch-transparent">
            <input
              type="checkbox"
              defaultChecked={false}
              onChange={(e) => {
                void import('../viewport/patchTool.js').then(
                  ({ setPatchTransparent }) => {
                    setPatchTransparent(e.target.checked);
                  },
                );
              }}
            />
            <span className="psy-options-label">{t('options.transparent')}</span>
          </label>
          <label className="psy-options-control" data-control="patch-use-pattern">
            <input
              type="checkbox"
              defaultChecked={false}
              onChange={(e) => {
                void import('../viewport/patchTool.js').then(
                  ({ setPatchUsePattern }) => {
                    setPatchUsePattern(e.target.checked);
                  },
                );
              }}
            />
            <span className="psy-options-label">{t('options.usePattern')}</span>
          </label>
          <span className="psy-options-label" style={{ opacity: 0.7 }}>
            Select · drag to source (or dest) · Normal heal blend
          </span>
        </>
      ) : toolId === 'redEye' ? (
        <>
          <label className="psy-options-control" data-control="redeye-pupil">
            <span className="psy-options-label">{t('options.pupilSize')}</span>
            <input
              type="range"
              min={50}
              max={200}
              defaultValue={100}
              onChange={(e) => {
                void import('../viewport/healSource.js').then(
                  ({ setRedEyePupilScale }) => {
                    setRedEyePupilScale(Number(e.target.value) / 100);
                  },
                );
              }}
            />
          </label>
          <label className="psy-options-control" data-control="redeye-strength">
            <span className="psy-options-label">{t('options.darken')}</span>
            <input
              type="range"
              min={5}
              max={100}
              defaultValue={85}
              onChange={(e) => {
                void import('../viewport/healSource.js').then(
                  ({ setRedEyeStrength }) => {
                    setRedEyeStrength(Number(e.target.value) / 100);
                  },
                );
              }}
            />
          </label>
          <span className="psy-options-label" style={{ opacity: 0.7 }}>
            Click pupil · connected red component · brush size × pupil
          </span>
        </>
      ) : toolId === 'smudge' ? (
        <span className="psy-options-label" style={{ opacity: 0.7 }}>
          Drag to smear · size/flow from options
        </span>
      ) : toolId === 'gradient' ? (
        <span className="psy-options-label" style={{ opacity: 0.7 }}>
          Drag FG→transparent · Shift = radial
        </span>
      ) : toolId === 'lasso' ? (
        <span className="psy-options-label" style={{ opacity: 0.7 }}>
          Drag freehand · click polygonal · start+Shift add · Alt sub · Enter
          close
        </span>
      ) : toolId === 'magneticLasso' ? (
        <span className="psy-options-label" style={{ opacity: 0.7 }}>
          Drag edges · start+Shift add · Alt sub · Enter close
        </span>
      ) : toolId === 'quickSelect' ? (
        <>
          {sampleAllCheckbox}
          <span className="psy-options-label" style={{ opacity: 0.7 }}>
            Drag grow · Alt subtract · Shift+Alt new · size + tolerance = fuzz
          </span>
        </>
      ) : toolId === 'backgroundEraser' ? (
        <span className="psy-options-label" style={{ opacity: 0.7 }}>
          Drag · erase colour under brush · tolerance from bucket
        </span>
      ) : toolId === 'magicEraser' ? (
        <>
          <label className="psy-options-control" data-control="tolerance">
            <span className="psy-options-label">{t('a11y.tolerance')}</span>
            <input
              type="number"
              min={0}
              max={255}
              value={bucket.tolerance}
              aria-label={t('a11y.magicEraserTolerance')}
              className="psy-options-number"
              data-testid="magic-eraser-tolerance"
              onChange={(e) => {
                setBucket({ tolerance: Number(e.target.value) || 0 });
              }}
            />
          </label>
          <label
            className="psy-options-control"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <input
              type="checkbox"
              checked={bucketContiguous}
              data-testid="magic-eraser-contiguous"
              aria-label={t('a11y.contiguous')}
              onChange={(e) => {
                const v = e.target.checked;
                bucketSettings.contiguous = v;
                setBucketContiguous(v);
              }}
            />
            <span className="psy-options-label">{t('a11y.contiguous')}</span>
          </label>
          {sampleAllCheckbox}
          <span className="psy-options-label" style={{ opacity: 0.7 }}>
            Click erases similar region to transparent
          </span>
        </>
      ) : toolId === 'shape' ||
        toolId === 'shapeEllipse' ||
        toolId === 'shapePolygon' ||
        toolId === 'shapeLine' ? (
        <>
          <label className="psy-options-control">
            <span className="psy-options-label">{t('options.kind')}</span>
            <select
              className="psy-layer-blend"
              value={shapeKind}
              data-testid="shape-kind"
              onChange={(e) => {
                const k = e.target.value as ShapeKind;
                setShapeKind(k);
                shapeToolSettings.kind = k;
                // Keep toolbar flyout member in sync with kind dropdown.
                const id = toolIdFromShapeKind(k);
                rememberToolSelection(id);
                useSessionStore.getState().setActiveTool(id);
              }}
            >
              <option value="rect">{t('shape.rect')}</option>
              <option value="ellipse">{t('shape.ellipse')}</option>
              <option value="polygon">{t('shape.polygon')}</option>
              <option value="line">{t('shape.line')}</option>
            </select>
          </label>
          <label className="psy-options-control">
            <input
              type="checkbox"
              checked={shapeFill}
              onChange={(e) => {
                setShapeFill(e.target.checked);
                shapeToolSettings.fill = e.target.checked;
              }}
            />
            <span className="psy-options-label">{t('shape.fill')}</span>
          </label>
          <label className="psy-options-control">
            <input
              type="checkbox"
              checked={shapeStroke}
              onChange={(e) => {
                setShapeStroke(e.target.checked);
                shapeToolSettings.stroke = e.target.checked;
              }}
            />
            <span className="psy-options-label">{t('shape.stroke')}</span>
          </label>
          <label className="psy-options-control">
            <span className="psy-options-label">W</span>
            <input
              type="number"
              className="psy-options-number"
              min={1}
              max={64}
              value={shapeWidth}
              onChange={(e) => {
                const n = Number(e.target.value) || 1;
                setShapeWidth(n);
                shapeToolSettings.strokeWidth = n;
              }}
            />
          </label>
          <label className="psy-options-control">
            <input
              type="checkbox"
              checked={shapeDash}
              onChange={(e) => {
                setShapeDash(e.target.checked);
                shapeToolSettings.dash = e.target.checked;
              }}
            />
            <span className="psy-options-label">{t('shape.dash')}</span>
          </label>
          <label className="psy-options-control" title={t('shape.strokeCap')}>
            <span className="psy-options-label">{t('shape.cap')}</span>
            <select
              data-testid="shape-stroke-cap"
              className="psy-options-number"
              value={shapeCap}
              onChange={(e) => {
                const v = e.target.value as 'butt' | 'round' | 'square';
                setShapeCap(v);
                shapeToolSettings.cap = v;
              }}
            >
              <option value="butt">{t('shape.capButt')}</option>
              <option value="round">{t('shape.capRound')}</option>
              <option value="square">{t('shape.capSquare')}</option>
            </select>
          </label>
          <label className="psy-options-control" title={t('shape.strokeJoin')}>
            <span className="psy-options-label">{t('shape.join')}</span>
            <select
              data-testid="shape-stroke-join"
              className="psy-options-number"
              value={shapeJoin}
              onChange={(e) => {
                const v = e.target.value as 'miter' | 'round' | 'bevel';
                setShapeJoin(v);
                shapeToolSettings.join = v;
              }}
            >
              <option value="miter">{t('shape.joinMiter')}</option>
              <option value="round">{t('shape.joinRound')}</option>
              <option value="bevel">{t('shape.joinBevel')}</option>
            </select>
          </label>
          <label className="psy-options-control" title={t('shape.strokeAlign')}>
            <span className="psy-options-label">{t('shape.align')}</span>
            <select
              data-testid="shape-stroke-align"
              className="psy-options-number"
              value={shapeAlign}
              onChange={(e) => {
                const v = e.target.value as 'center' | 'inside' | 'outside';
                setShapeAlign(v);
                shapeToolSettings.align = v;
              }}
            >
              <option value="center">{t('shape.alignCenter')}</option>
              <option value="inside">{t('shape.alignInside')}</option>
              <option value="outside">{t('shape.alignOutside')}</option>
            </select>
          </label>
        </>
      ) : toolId === 'wand' ? (
        <>
          <label className="psy-options-control" data-control="tolerance">
            <span className="psy-options-label">{t('a11y.tolerance')}</span>
            <input
              type="number"
              min={0}
              max={255}
              value={bucket.tolerance}
              aria-label={t('a11y.wandTolerance')}
              className="psy-options-number"
              data-testid="wand-tolerance"
              onChange={(e) => {
                setBucket({ tolerance: Number(e.target.value) || 0 });
              }}
            />
          </label>
          <label
            className="psy-options-control"
            data-control="contiguous"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <input
              type="checkbox"
              checked={wandContiguous}
              data-testid="wand-contiguous"
              aria-label={t('a11y.contiguous')}
              onChange={(e) => {
                const v = e.target.checked;
                wandSettings.contiguous = v;
                setWandContiguous(v);
              }}
            />
            <span className="psy-options-label">{t('a11y.contiguous')}</span>
          </label>
          <label
            className="psy-options-control"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <input
              type="checkbox"
              checked={wandAntiAlias}
              data-testid="wand-anti-alias"
              aria-label={t('a11y.antiAlias')}
              onChange={(e) => {
                const v = e.target.checked;
                wandSettings.antiAlias = v;
                setWandAntiAlias(v);
              }}
            />
            <span className="psy-options-label">{t('a11y.antiAlias')}</span>
          </label>
          <label className="psy-options-control" data-control="wand-sample-size">
            <span className="psy-options-label">{t('options.sampleSize')}</span>
            <select
              className="psy-layer-blend"
              data-testid="wand-sample-size"
              value={wandSample}
              aria-label={t('a11y.wandSampleSize')}
              onChange={(e) => {
                const v = Number(e.target.value) as SampleSize;
                setWandSampleSize(v);
                setWandSample(v);
                setEyeSample(v);
              }}
            >
              {SAMPLE_SIZES.map((n) => (
                <option key={n} value={n}>
                  {n === 1 ? 'Point Sample' : `${n} by ${n} Average`}
                </option>
              ))}
            </select>
          </label>
          {sampleAllCheckbox}
          <span className="psy-options-label" style={{ opacity: 0.7 }}>
            Shift add · Alt sub · Shift+Alt intersect
          </span>
        </>
      ) : toolId === 'crop' ? (
        <span className="psy-options-hint" data-testid="crop-hint">
          Drag crop · Enter commit · Esc cancel
        </span>
      ) : toolId === 'colorSampler' ? (
        <span className="psy-options-label" style={{ opacity: 0.7 }}>
          Click place pin · Alt remove nearest · max 10 · Info panel readouts
        </span>
      ) : toolId === 'eyedropper' ? (
        <>
          <label className="psy-options-control" data-control="sample-size">
            <span className="psy-options-label">{t('options.sampleSize')}</span>
            <select
              className="psy-layer-blend"
              data-testid="eyedropper-sample-size"
              value={eyeSample}
              aria-label={t('a11y.eyedropperSample')}
              onChange={(e) => {
                const v = Number(e.target.value) as SampleSize;
                eyedropperSettings.sampleSize = v;
                setEyeSample(v);
                setWandSample(v);
              }}
            >
              {SAMPLE_SIZES.map((n) => (
                <option key={n} value={n}>
                  {n === 1 ? 'Point Sample' : `${n} by ${n} Average`}
                </option>
              ))}
            </select>
          </label>
          <span className="psy-options-hint" data-testid="eyedropper-hint">
            Click = FG · Alt+click = BG · size shared with Wand
          </span>
        </>
      ) : (
        <span className="psy-options-label" style={{ opacity: 0.7 }}>
          No extra options for {toolId}
        </span>
      )}
    </div>
  );
}
