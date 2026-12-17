/**
 * LayersPanel — **P2-02**, `02` §4.
 *
 * Tree from document mirror; thumbnails via ThumbnailService (2D only).
 */

import { useEffect, useRef, type ReactNode } from 'react';

import {
  asCommandId,
  runCommand,
  selectDocument,
  selectPaintTick,
  useSessionStore,
  type DocumentMirror,
  type MirrorLayer,
} from '@psyclone/ui-state';

import { t } from '../../i18n/index.js';

/** Pixel layer ids under a group (inclusive walk). */
function collectPixelDescendants(doc: DocumentMirror, groupId: string): string[] {
  const out: string[] = [];
  const walk = (id: string): void => {
    const L = doc.layers[id];
    if (!L) return;
    if (L.kind === 'group' && L.children) {
      for (const c of L.children) walk(c);
    } else if (
      L.kind === 'pixel' ||
      L.kind === 'smartObject' ||
      L.kind === 'type' ||
      L.kind === 'shape'
    ) {
      out.push(id);
    }
  };
  walk(groupId);
  return out;
}

import {
  coreDocumentHasPixels,
  coreFlattenToCanvas,
  coreRemoveLayer,
  coreReorderLayer,
  coreSetLayerBlend,
  coreSetLayerMaskParams,
  coreSetLayerVisible,
  isCorePaintAvailable,
} from '../../viewport/corePaint.js';
import {
  collectSelectableLayerIds,
  rangeSelectLayerIds,
} from '../../layers/selectLayers.js';
import { MockupIcon } from '../../icons/toolIcons.js';
import { paintLayerThumbnail } from '../../services/thumbnail.js';

/** Common PSD 4CC blend modes (Spine §6 wire form). */
const BLEND_OPTIONS: readonly { key: string; label: string }[] = [
  { key: 'norm', label: 'Normal' },
  { key: 'mul ', label: 'Multiply' },
  { key: 'scrn', label: 'Screen' },
  { key: 'over', label: 'Overlay' },
  { key: 'dark', label: 'Darken' },
  { key: 'lite', label: 'Lighten' },
  { key: 'sLit', label: 'Soft Light' },
  { key: 'hLit', label: 'Hard Light' },
  { key: 'diff', label: 'Difference' },
  { key: 'smud', label: 'Exclusion' },
  { key: 'hue ', label: 'Hue' },
  { key: 'sat ', label: 'Saturation' },
  { key: 'colr', label: 'Color' },
  { key: 'lum ', label: 'Luminosity' },
];

function presentActive(): void {
  if (!coreDocumentHasPixels()) return;
  const d = useSessionStore.getState().document;
  const canvas = document.querySelector<HTMLCanvasElement>(
    '[data-testid="document-canvas"]',
  );
  if (!canvas) return;
  const v = useSessionStore.getState().view;
  void coreFlattenToCanvas(canvas, d.width, d.height, v.zoom, v.panX, v.panY);
}

function LayerThumb({
  layerId,
  revision,
  paintTick,
}: {
  readonly layerId: string;
  readonly revision: number;
  readonly paintTick: number;
}): ReactNode {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current;
    if (c) paintLayerThumbnail(c, layerId, 28);
  }, [layerId, revision, paintTick]);
  return (
    <canvas
      ref={ref}
      className="psy-layer-thumb"
      width={28}
      height={28}
      aria-hidden
      data-testid={`layer-thumb-${layerId}`}
    />
  );
}

/** Last Actions-committed opacity/fill per layer — avoid pointerup+blur double steps. */
const lastCommittedOpacity = new Map<string, number>();
const lastCommittedFill = new Map<string, number>();
/** density:feather key for mask param commit (one step per value pair). */
const lastCommittedMaskParams = new Map<string, string>();

async function commitLayerMaskParams(
  layerId: string,
  density: number,
  feather: number,
  presentActive: () => void,
): Promise<void> {
  const key = `${density}:${feather}`;
  if (lastCommittedMaskParams.get(layerId) === key) return;
  lastCommittedMaskParams.set(layerId, key);
  if (isCorePaintAvailable()) {
    const ok = await coreSetLayerMaskParams(layerId, {
      density,
      feather,
    });
    if (ok) presentActive();
    return;
  }
  try {
    const { isActionsRecording, recordActionStep } = await import(
      '../actions/actionsSession.js'
    );
    if (isActionsRecording()) {
      recordActionStep('setLayerMaskParams', `Mask density/feather ${density} / ${feather}`, {
        layerId,
        density,
        feather,
      });
    }
  } catch {
    /* optional */
  }
}

async function commitLayerOpacity(
  layerId: string,
  op: number,
  presentActive: () => void,
): Promise<void> {
  if (lastCommittedOpacity.get(layerId) === op) return;
  lastCommittedOpacity.set(layerId, op);
  if (isCorePaintAvailable()) {
    const ok = await coreSetLayerBlend(layerId, { opacity: op });
    if (ok) presentActive();
    return;
  }
  try {
    const { isActionsRecording, recordActionStep } = await import(
      '../actions/actionsSession.js'
    );
    if (isActionsRecording()) {
      recordActionStep('setLayerOpacity', `Opacity ${op}`, {
        layerId,
        opacity: op,
      });
    }
  } catch {
    /* optional */
  }
}

async function commitLayerFill(
  layerId: string,
  fo: number,
  presentActive: () => void,
): Promise<void> {
  if (lastCommittedFill.get(layerId) === fo) return;
  lastCommittedFill.set(layerId, fo);
  if (isCorePaintAvailable()) {
    // coreSetLayerBlend records setLayerFillOpacity when Record is on.
    const ok = await coreSetLayerBlend(layerId, { fillOpacity: fo });
    if (ok) presentActive();
    return;
  }
  try {
    const { isActionsRecording, recordActionStep } = await import(
      '../actions/actionsSession.js'
    );
    if (isActionsRecording()) {
      recordActionStep('setLayerFillOpacity', `Fill opacity ${fo}`, {
        layerId,
        fillOpacity: fo,
      });
    }
  } catch {
    /* optional */
  }
}

function LayerRow({
  layer,
  depth,
}: {
  readonly layer: MirrorLayer;
  readonly depth: number;
}): ReactNode {
  const doc = useSessionStore(selectDocument);
  const paintTick = useSessionStore(selectPaintTick);
  const activeId = useSessionStore((s) => s.document.activeLayerId);
  const selectedIds = useSessionStore((s) => s.selectedLayerIds);
  const setActiveLayer = useSessionStore((s) => s.setActiveLayer);
  const toggleLayerSelected = useSessionStore((s) => s.toggleLayerSelected);
  const setLayerVisible = useSessionStore((s) => s.setLayerVisible);
  const setLayerOpacity = useSessionStore((s) => s.setLayerOpacity);
  const setLayerFillOpacity = useSessionStore((s) => s.setLayerFillOpacity);
  const setLayerBlendMode = useSessionStore((s) => s.setLayerBlendMode);
  const setLayerClipping = useSessionStore((s) => s.setLayerClipping);
  const active = layer.id === activeId;
  const multiSelected = selectedIds.includes(layer.id);
  const isGroup = layer.kind === 'group';
  const isSmart = layer.kind === 'smartObject';
  const isType = layer.kind === 'type';
  const isShape = layer.kind === 'shape';
  const pad = 8 + depth * 12;
  const opacityPct = Math.round((layer.opacity / 255) * 100);
  const fillPct = Math.round(((layer.fillOpacity ?? 255) / 255) * 100);
  const blendKey = layer.blendMode.padEnd(4, ' ').slice(0, 4);

  const rowClass = [
    'psy-layer-row',
    active ? 'psy-layer-row-active' : '',
    multiSelected ? 'psy-layer-row-selected' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <>
      <div
        className={rowClass}
        data-testid={`layer-row-${layer.id}`}
        data-active={active ? '1' : '0'}
        data-selected={multiSelected ? '1' : '0'}
        data-kind={layer.kind}
        title={
          isType
            ? 'Double-click to re-edit type'
            : isShape
              ? 'Shape layer (raster bake + live meta)'
              : undefined
        }
        style={{ paddingLeft: pad }}
        onClick={(e) => {
          if (isGroup) return;
          // Shift-range / Ctrl-toggle multi-select (**P3-24** Layers panel).
          // Static import keeps the plain-click path synchronous (tests + no flash).
          const st = useSessionStore.getState();
          const d = st.document;
          if (e.shiftKey) {
            const ordered = collectSelectableLayerIds(d.roots, d.layers);
            const anchor = st.selectedLayerIds[st.selectedLayerIds.length - 1] ?? activeId;
            const next = rangeSelectLayerIds(
              ordered,
              anchor,
              layer.id,
              st.selectedLayerIds,
              e.ctrlKey || e.metaKey,
            );
            st.setSelectedLayerIds(next);
            return;
          }
          if (e.ctrlKey || e.metaKey) {
            toggleLayerSelected(layer.id);
            return;
          }
          setActiveLayer(layer.id);
        }}
        onDoubleClick={(e) => {
          if (isGroup) return;
          e.stopPropagation();
          if (layer.kind === 'type' && layer.typeMeta) {
            void import('../../viewport/useTypeTool.js').then(({ beginTypeReedit }) => {
              void beginTypeReedit(layer.id);
            });
          } else if (layer.kind === 'shape' && layer.shapeMeta) {
            void import('../../viewport/useShapeTool.js').then(({ beginShapeReedit }) => {
              void beginShapeReedit(layer.id);
            });
          } else {
            // Pixel / fill / SO: rename (PS double-click name region).
            const raw =
              typeof window !== 'undefined'
                ? window.prompt('Layer name', layer.name)
                : null;
            if (raw == null) return;
            const name = raw.trim();
            if (!name) {
              useSessionStore.getState().setStatusMessage('Rename cancelled (empty)');
              return;
            }
            useSessionStore.getState().renameLayer(layer.id, name);
            // P6-01: panel rename is recordable (same as layer.rename command).
            try {
              void import('../actions/actionsSession.js').then(
                ({ isActionsRecording, recordActionStep }) => {
                  if (isActionsRecording()) {
                    recordActionStep('setLayerName', `Rename “${name}”`, {
                      layerId: layer.id,
                      name,
                    });
                  }
                },
              );
            } catch {
              /* optional */
            }
            useSessionStore.getState().setStatusMessage(`Renamed “${name}”`);
          }
        }}
        role="option"
        aria-selected={active || multiSelected}
      >
        <button
          type="button"
          className="psy-layer-vis"
          aria-label={
            layer.visible ? t('layers.hide') : t('layers.show')
          }
          title={layer.visible ? t('layers.hide') : t('layers.show')}
          onClick={(e) => {
            e.stopPropagation();
            const next = !layer.visible;
            // Group eye: cascade to pixel descendants so paint flatten matches panel.
            const ids = isGroup
              ? collectPixelDescendants(doc, layer.id)
              : [layer.id];
            for (const id of ids) {
              setLayerVisible(id, next);
            }
            setLayerVisible(layer.id, next);
            if (isCorePaintAvailable()) {
              void (async () => {
                for (const id of ids) {
                  await coreSetLayerVisible(id, next);
                }
                if (!coreDocumentHasPixels()) return;
                const d = useSessionStore.getState().document;
                const canvas = document.querySelector<HTMLCanvasElement>(
                  '[data-testid="document-canvas"]',
                );
                if (canvas) {
                  const v = useSessionStore.getState().view;
                  void coreFlattenToCanvas(
                    canvas,
                    d.width,
                    d.height,
                    v.zoom,
                    v.panX,
                    v.panY,
                  );
                }
              })();
            }
          }}
        >
          {layer.visible ? (
            <MockupIcon id="eye" size={14} />
          ) : (
            <span style={{ opacity: 0.35 }}>—</span>
          )}
        </button>
        {isGroup ? (
          <span className="psy-layer-thumb" aria-hidden style={{ width: 28, textAlign: 'center' }}>
            ▾
          </span>
        ) : (
          <LayerThumb
            layerId={layer.id}
            revision={doc.revision}
            paintTick={paintTick}
          />
        )}
        <span className="psy-layer-name">
          {isGroup
            ? `📁 ${layer.name}`
            : isSmart
              ? `▣ ${layer.name}`
              : isType
                ? `T ${layer.name}`
                : isShape
                  ? `◇ ${layer.name}`
                  : layer.name}
          {layer.clipping ? ' ⤵' : ''}
          {layer.locked ? ' 🔒' : ''}
          {layer.colorLabel > 0 ? (
            <span
              title={`Colour label ${layer.colorLabel}`}
              data-testid={`layer-color-label-${layer.id}`}
              style={{
                display: 'inline-block',
                width: 8,
                height: 8,
                borderRadius: 2,
                marginLeft: 4,
                verticalAlign: 'middle',
                background: [
                  'transparent',
                  '#e74c3c',
                  '#e67e22',
                  '#f1c40f',
                  '#2ecc71',
                  '#3498db',
                  '#9b59b6',
                  '#95a5a6',
                ][layer.colorLabel] ?? '#95a5a6',
              }}
            />
          ) : null}
          {isSmart && (layer.smartFilters?.length ?? 0) > 0
            ? ` · fx${layer.smartFilters!.length}`
            : ''}
          {isType && layer.typeMeta ? ' · live' : ''}
          {isShape && layer.shapeMeta ? ' · live' : ''}
          {layer.hasLayerMask ? (
            <span
              className="psy-layer-mask-chip"
              title={`User mask · density ${layer.maskDensity ?? 255} · feather ${layer.maskFeather ?? 0}px`}
              data-testid={`layer-mask-chip-${layer.id}`}
              style={{
                marginLeft: 4,
                fontSize: 10,
                opacity: 0.85,
                color: 'var(--psy-accent, #00cae3)',
              }}
            >
              ▦
            </span>
          ) : null}
        </span>
        {layer.hasLayerMask && active && !isGroup ? (
          <span
            className="psy-layer-mask-params"
            data-testid={`layer-mask-params-${layer.id}`}
            title={t('layers.maskDensityFeather')}
            onClick={(e) => e.stopPropagation()}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginLeft: 4 }}
          >
            <label style={{ fontSize: 10, opacity: 0.8 }} title={t('layers.maskDensity')}>
              D
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(((layer.maskDensity ?? 255) / 255) * 100)}
                aria-label={`${t('layers.maskDensity')} ${layer.name}`}
                data-testid={`layer-mask-density-${layer.id}`}
                style={{ width: 40, verticalAlign: 'middle' }}
                onChange={(e) => {
                  const pct = Number(e.target.value);
                  const density = Math.round((pct / 100) * 255);
                  useSessionStore.getState().setLayerMaskMeta(layer.id, {
                    hasLayerMask: true,
                    maskDensity: density,
                    maskFeather: layer.maskFeather ?? 0,
                  });
                  if (isCorePaintAvailable()) {
                    // Live scrub: no Actions spam; commit on pointerup/blur.
                    void coreSetLayerMaskParams(layer.id, {
                      density,
                      record: false,
                    }).then((ok) => {
                      if (ok) presentActive();
                    });
                  }
                }}
                onPointerUp={(e) => {
                  const pct = Number((e.target as HTMLInputElement).value);
                  const density = Math.round((pct / 100) * 255);
                  void commitLayerMaskParams(
                    layer.id,
                    density,
                    layer.maskFeather ?? 0,
                    presentActive,
                  );
                }}
                onBlur={(e) => {
                  const pct = Number(e.target.value);
                  const density = Math.round((pct / 100) * 255);
                  void commitLayerMaskParams(
                    layer.id,
                    density,
                    layer.maskFeather ?? 0,
                    presentActive,
                  );
                }}
              />
            </label>
            <label style={{ fontSize: 10, opacity: 0.8 }} title={t('layers.maskFeather')}>
              F
              <input
                type="range"
                min={0}
                max={16}
                step={0.5}
                value={layer.maskFeather ?? 0}
                aria-label={`${t('layers.maskFeather')} ${layer.name}`}
                data-testid={`layer-mask-feather-${layer.id}`}
                style={{ width: 36, verticalAlign: 'middle' }}
                onChange={(e) => {
                  const feather = Number(e.target.value);
                  useSessionStore.getState().setLayerMaskMeta(layer.id, {
                    hasLayerMask: true,
                    maskDensity: layer.maskDensity ?? 255,
                    maskFeather: feather,
                  });
                  if (isCorePaintAvailable()) {
                    void coreSetLayerMaskParams(layer.id, {
                      feather,
                      record: false,
                    }).then((ok) => {
                      if (ok) presentActive();
                    });
                  }
                }}
                onPointerUp={(e) => {
                  const feather = Number((e.target as HTMLInputElement).value);
                  void commitLayerMaskParams(
                    layer.id,
                    layer.maskDensity ?? 255,
                    feather,
                    presentActive,
                  );
                }}
                onBlur={(e) => {
                  const feather = Number(e.target.value);
                  void commitLayerMaskParams(
                    layer.id,
                    layer.maskDensity ?? 255,
                    feather,
                    presentActive,
                  );
                }}
              />
            </label>
          </span>
        ) : null}
        {!isGroup ? (
          <>
            <select
              className="psy-layer-blend"
              aria-label={`${t('layers.blendMode')} ${layer.name}`}
              data-testid={`layer-blend-${layer.id}`}
              value={blendKey}
              title={t('layers.blendMode')}
              onClick={(e) => {
                e.stopPropagation();
              }}
              onChange={(e) => {
                const mode = e.target.value;
                setLayerBlendMode(layer.id, mode);
                // Drive A6 GPU composite IR blend mode (05 §2.1 index).
                void import('../../viewport/presentSession.js').then(
                  ({ setPresentCompositeBlendMode }) => {
                    setPresentCompositeBlendMode(mode);
                  },
                );
                if (isCorePaintAvailable()) {
                  void coreSetLayerBlend(layer.id, { blendMode: mode }).then((ok) => {
                    if (ok) presentActive();
                  });
                } else {
                  try {
                    void import('../actions/actionsSession.js').then(
                      ({ isActionsRecording, recordActionStep }) => {
                        if (isActionsRecording()) {
                          recordActionStep('setBlendMode', `Blend ${mode}`, {
                            layerId: layer.id,
                            blendMode: mode,
                          });
                        }
                      },
                    );
                  } catch {
                    /* optional */
                  }
                }
              }}
            >
              {BLEND_OPTIONS.map((o) => (
                <option key={o.key} value={o.key}>
                  {o.label}
                </option>
              ))}
              {!BLEND_OPTIONS.some((o) => o.key === blendKey) ? (
                <option value={blendKey}>{blendKey.trim()}</option>
              ) : null}
            </select>
            <label
              className="psy-layer-opacity"
              title={t('layers.opacity')}
              onClick={(e) => {
                e.stopPropagation();
              }}
            >
              <span className="psy-layer-meta" style={{ fontSize: 9 }}>
                O
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={opacityPct}
                aria-label={`${t('layers.opacity')} ${layer.name}`}
                data-testid={`layer-opacity-${layer.id}`}
                style={{ width: 40 }}
                onChange={(e) => {
                  const pct = Number(e.target.value);
                  const op = Math.round((pct / 100) * 255);
                  setLayerOpacity(layer.id, op);
                  // Live scrub: no Actions record; commit on pointerup/blur/keyup.
                  if (isCorePaintAvailable()) {
                    void coreSetLayerBlend(layer.id, {
                      opacity: op,
                      record: false,
                    }).then((ok) => {
                      if (ok) presentActive();
                    });
                  }
                }}
                onPointerUp={(e) => {
                  const pct = Number((e.target as HTMLInputElement).value);
                  const op = Math.round((pct / 100) * 255);
                  void commitLayerOpacity(layer.id, op, presentActive);
                }}
                onBlur={(e) => {
                  const pct = Number(e.target.value);
                  const op = Math.round((pct / 100) * 255);
                  void commitLayerOpacity(layer.id, op, presentActive);
                }}
                onKeyUp={(e) => {
                  if (
                    e.key === 'ArrowLeft' ||
                    e.key === 'ArrowRight' ||
                    e.key === 'Home' ||
                    e.key === 'End'
                  ) {
                    const pct = Number((e.target as HTMLInputElement).value);
                    const op = Math.round((pct / 100) * 255);
                    void commitLayerOpacity(layer.id, op, presentActive);
                  }
                }}
              />
              <span className="psy-layer-meta">{opacityPct}%</span>
            </label>
            <label
              className="psy-layer-opacity"
              title={t('layers.fillOpacity')}
              onClick={(e) => {
                e.stopPropagation();
              }}
            >
              <span className="psy-layer-meta" style={{ fontSize: 9 }}>
                F
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={fillPct}
                aria-label={`${t('layers.fillOpacity')} ${layer.name}`}
                data-testid={`layer-fill-${layer.id}`}
                style={{ width: 40 }}
                onChange={(e) => {
                  const pct = Number(e.target.value);
                  const fo = Math.round((pct / 100) * 255);
                  setLayerFillOpacity(layer.id, fo);
                  if (isCorePaintAvailable()) {
                    void coreSetLayerBlend(layer.id, {
                      fillOpacity: fo,
                      record: false,
                    }).then((ok) => {
                      if (ok) presentActive();
                    });
                  }
                }}
                onPointerUp={(e) => {
                  const pct = Number((e.target as HTMLInputElement).value);
                  const fo = Math.round((pct / 100) * 255);
                  void commitLayerFill(layer.id, fo, presentActive);
                }}
                onBlur={(e) => {
                  const pct = Number(e.target.value);
                  const fo = Math.round((pct / 100) * 255);
                  void commitLayerFill(layer.id, fo, presentActive);
                }}
                onKeyUp={(e) => {
                  if (
                    e.key === 'ArrowLeft' ||
                    e.key === 'ArrowRight' ||
                    e.key === 'Home' ||
                    e.key === 'End'
                  ) {
                    const pct = Number((e.target as HTMLInputElement).value);
                    const fo = Math.round((pct / 100) * 255);
                    void commitLayerFill(layer.id, fo, presentActive);
                  }
                }}
              />
              <span className="psy-layer-meta">{fillPct}%</span>
            </label>
            <button
              type="button"
              className="psy-layer-clip"
              title={layer.clipping ? t('layers.unclip') : t('layers.clip')}
              aria-pressed={layer.clipping}
              data-testid={`layer-clip-${layer.id}`}
              onClick={(e) => {
                e.stopPropagation();
                const next = !layer.clipping;
                setLayerClipping(layer.id, next);
                if (isCorePaintAvailable()) {
                  // coreSetLayerBlend records setLayerClipping when Record is on.
                  void coreSetLayerBlend(layer.id, { clipping: next }).then((ok) => {
                    if (ok) presentActive();
                  });
                } else {
                  void import('../actions/actionsSession.js').then(
                    ({ isActionsRecording, recordActionStep }) => {
                      if (isActionsRecording()) {
                        recordActionStep(
                          'setLayerClipping',
                          next ? 'Clip to layer below' : 'Unclip from below',
                          { layerId: layer.id, clipping: next },
                        );
                      }
                    },
                  );
                }
              }}
            >
              {layer.clipping ? '⤵' : '☐'}
            </button>
          </>
        ) : (
          <span className="psy-layer-meta">{layer.blendMode.trim()}</span>
        )}
      </div>
      {isGroup && layer.children
        ? [...layer.children].reverse().map((cid) => {
            const child = doc.layers[cid];
            return child ? (
              <LayerRow key={cid} layer={child} depth={depth + 1} />
            ) : null;
          })
        : null}
    </>
  );
}

export function LayersPanel(): ReactNode {
  const doc = useSessionStore(selectDocument);
  const moveActiveLayer = useSessionStore((s) => s.moveActiveLayer);
  const removeActiveLayer = useSessionStore((s) => s.removeActiveLayer);
  // Bottom-to-top display: reverse roots so top of stack is first in UI
  const order = [...doc.roots].reverse();

  return (
    <div className="psy-layers-panel" data-testid="layers-panel">
      <div className="psy-layers-header">
        <span>{t('panel.layers')}</span>
        <span className="psy-layers-doc">{doc.title}</span>
      </div>
      <div className="psy-layers-list" role="listbox" aria-label={t('a11y.layersList')}>
        {order.map((id) => {
          const layer = doc.layers[id];
          return layer ? <LayerRow key={id} layer={layer} depth={0} /> : null;
        })}
      </div>
      <div className="psy-layers-footer" data-testid="layers-footer">
        <button
          type="button"
          title={t('layers.addMask')}
          data-testid="layer-add-mask"
          onClick={(e) => {
            void runCommand(
              asCommandId(e.altKey ? 'layer.hideAllMask' : 'layer.revealAllMask'),
            );
          }}
        >
          <MockupIcon id="layers" size={14} label={t('layers.addMask')} />
        </button>
        <button
          type="button"
          title={t('layers.maskPaint')}
          data-testid="layer-mask-paint"
          onClick={() => {
            void runCommand(asCommandId('layer.toggleMaskPaint'));
          }}
        >
          <span className="psy-layer-foot-label">{t('layers.msk')}</span>
        </button>
        <button
          type="button"
          title={t('layers.bringForward')}
          data-testid="layer-move-up"
          onClick={() => {
            const before = useSessionStore.getState().document;
            const id = before.activeLayerId;
            const name = id ? before.layers[id]?.name : null;
            moveActiveLayer('up');
            if (id && isCorePaintAvailable()) {
              // coreReorderLayer records reorderLayer when Record is on.
              void import('../../history/structuralHistory.js')
                .then(({ withStructuralSnapshot }) =>
                  withStructuralSnapshot('Bring Forward', before, () =>
                    coreReorderLayer(id, true),
                  ),
                )
                .then((ok) => {
                  presentActive();
                  useSessionStore
                    .getState()
                    .setStatusMessage(
                      ok
                        ? `Brought “${name ?? id}” forward`
                        : `Mirror moved “${name}”; core reorder failed`,
                    );
                });
            } else {
              if (id) {
                void import('../actions/actionsSession.js').then(
                  ({ isActionsRecording, recordActionStep }) => {
                    if (isActionsRecording()) {
                      recordActionStep('reorderLayer', 'Bring layer forward', {
                        layerId: id,
                        towardTop: true,
                      });
                    }
                  },
                );
              }
              presentActive();
            }
          }}
        >
          <span className="psy-layer-foot-label">{t('layers.fwd')}</span>
        </button>
        <button
          type="button"
          title={t('layers.sendBackward')}
          data-testid="layer-move-down"
          onClick={() => {
            const before = useSessionStore.getState().document;
            const id = before.activeLayerId;
            const name = id ? before.layers[id]?.name : null;
            moveActiveLayer('down');
            if (id && isCorePaintAvailable()) {
              void import('../../history/structuralHistory.js')
                .then(({ withStructuralSnapshot }) =>
                  withStructuralSnapshot('Send Backward', before, () =>
                    coreReorderLayer(id, false),
                  ),
                )
                .then((ok) => {
                  presentActive();
                  useSessionStore
                    .getState()
                    .setStatusMessage(
                      ok
                        ? `Sent “${name ?? id}” backward`
                        : `Mirror moved “${name}”; core reorder failed`,
                    );
                });
            } else {
              if (id) {
                void import('../actions/actionsSession.js').then(
                  ({ isActionsRecording, recordActionStep }) => {
                    if (isActionsRecording()) {
                      recordActionStep('reorderLayer', 'Send layer backward', {
                        layerId: id,
                        towardTop: false,
                      });
                    }
                  },
                );
              }
              presentActive();
            }
          }}
        >
          <span className="psy-layer-foot-label">{t('layers.back')}</span>
        </button>
        <button
          type="button"
          title={t('layers.delete')}
          data-testid="layer-delete"
          onClick={() => {
            const before = useSessionStore.getState().document;
            const id = removeActiveLayer();
            if (id && isCorePaintAvailable()) {
              void import('../../history/structuralHistory.js')
                .then(({ withStructuralSnapshot }) =>
                  withStructuralSnapshot('Delete Layer', before, () =>
                    coreRemoveLayer(id),
                  ),
                )
                .then(() => {
                  presentActive();
                });
            }
          }}
        >
          <MockupIcon id="close" size={14} label={t('layers.delete')} />
        </button>
      </div>
    </div>
  );
}