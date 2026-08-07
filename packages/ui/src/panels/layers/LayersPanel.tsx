/**
 * LayersPanel — **P2-02**, `02` §4.
 *
 * Tree from document mirror; thumbnails via ThumbnailService (2D only).
 */

import { useEffect, useRef, type ReactNode } from 'react';

import {
  selectDocument,
  useSessionStore,
  type MirrorLayer,
} from '@psyclone/ui-state';

import {
  coreDocumentHasPixels,
  coreFlattenToCanvas,
  coreSetLayerVisible,
  isCorePaintAvailable,
} from '../../viewport/corePaint.js';
import { paintLayerThumbnail } from '../../services/thumbnail.js';

function LayerThumb({ layerId }: { readonly layerId: string }): ReactNode {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current;
    if (c) paintLayerThumbnail(c, layerId, 28);
  }, [layerId]);
  return <canvas ref={ref} className="psy-layer-thumb" width={28} height={28} aria-hidden />;
}

function LayerRow({
  layer,
  depth,
}: {
  readonly layer: MirrorLayer;
  readonly depth: number;
}): ReactNode {
  const doc = useSessionStore(selectDocument);
  const activeId = useSessionStore((s) => s.document.activeLayerId);
  const setActiveLayer = useSessionStore((s) => s.setActiveLayer);
  const setLayerVisible = useSessionStore((s) => s.setLayerVisible);
  const active = layer.id === activeId;
  const isGroup = layer.kind === 'group';
  const pad = 8 + depth * 12;

  return (
    <>
      <div
        className={active ? 'psy-layer-row psy-layer-row-active' : 'psy-layer-row'}
        data-testid={`layer-row-${layer.id}`}
        data-active={active ? '1' : '0'}
        data-kind={layer.kind}
        style={{ paddingLeft: pad }}
        onClick={() => {
          if (!isGroup) setActiveLayer(layer.id);
        }}
        role="option"
        aria-selected={active}
      >
        <button
          type="button"
          className="psy-layer-vis"
          aria-label={layer.visible ? 'Hide layer' : 'Show layer'}
          onClick={(e) => {
            e.stopPropagation();
            const next = !layer.visible;
            setLayerVisible(layer.id, next);
            if (isCorePaintAvailable() && !isGroup) {
              void coreSetLayerVisible(layer.id, next).then((ok) => {
                if (!ok || !coreDocumentHasPixels()) return;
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
              });
            }
          }}
        >
          {layer.visible ? '👁' : '—'}
        </button>
        {isGroup ? (
          <span className="psy-layer-thumb" aria-hidden style={{ width: 28, textAlign: 'center' }}>
            ▾
          </span>
        ) : (
          <LayerThumb layerId={layer.id} />
        )}
        <span className="psy-layer-name">
          {isGroup ? `📁 ${layer.name}` : layer.name}
          {layer.clipping ? ' ⤵' : ''}
        </span>
        <span className="psy-layer-meta">{layer.blendMode.trim()}</span>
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
  // Bottom-to-top display: reverse roots so top of stack is first in UI
  const order = [...doc.roots].reverse();

  return (
    <div className="psy-layers-panel" data-testid="layers-panel">
      <div className="psy-layers-header">
        <span>Layers</span>
        <span className="psy-layers-doc">{doc.title}</span>
      </div>
      <div className="psy-layers-list" role="listbox" aria-label="Layers">
        {order.map((id) => {
          const layer = doc.layers[id];
          return layer ? <LayerRow key={id} layer={layer} depth={0} /> : null;
        })}
      </div>
    </div>
  );
}