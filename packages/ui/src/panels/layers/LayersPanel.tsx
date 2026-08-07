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

function LayerRow({ layer }: { readonly layer: MirrorLayer }): ReactNode {
  const activeId = useSessionStore((s) => s.document.activeLayerId);
  const setActiveLayer = useSessionStore((s) => s.setActiveLayer);
  const setLayerVisible = useSessionStore((s) => s.setLayerVisible);
  const active = layer.id === activeId;

  return (
    <div
      className={active ? 'psy-layer-row psy-layer-row-active' : 'psy-layer-row'}
      data-testid={`layer-row-${layer.id}`}
      data-active={active ? '1' : '0'}
      onClick={() => {
        setActiveLayer(layer.id);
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
          // Present path: core FlattenRgba respects paint-host visibility.
          if (isCorePaintAvailable()) {
            void coreSetLayerVisible(layer.id, next).then((ok) => {
              if (!ok || !coreDocumentHasPixels()) return;
              const doc = useSessionStore.getState().document;
              const canvas = document.querySelector<HTMLCanvasElement>(
                '[data-testid="document-canvas"]',
              );
              if (canvas) {
                const v = useSessionStore.getState().view;
                void coreFlattenToCanvas(
                  canvas,
                  doc.width,
                  doc.height,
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
      <LayerThumb layerId={layer.id} />
      <span className="psy-layer-name">{layer.name}</span>
      <span className="psy-layer-meta">{layer.blendMode.trim()}</span>
    </div>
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
          return layer ? <LayerRow key={id} layer={layer} /> : null;
        })}
      </div>
    </div>
  );
}