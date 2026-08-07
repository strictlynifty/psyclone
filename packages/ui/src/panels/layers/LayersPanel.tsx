/**
 * LayersPanel — **P2-02**, `02` §4.
 *
 * Tree from document mirror; thumbnails via ThumbnailService (2D only).
 */

import { useEffect, useRef, type ReactNode } from 'react';

import {
  selectDocument,
  useSessionStore,
  type DocumentMirror,
  type MirrorLayer,
} from '@psyclone/ui-state';

/** Pixel layer ids under a group (inclusive walk). */
function collectPixelDescendants(doc: DocumentMirror, groupId: string): string[] {
  const out: string[] = [];
  const walk = (id: string): void => {
    const L = doc.layers[id];
    if (!L) return;
    if (L.kind === 'group' && L.children) {
      for (const c of L.children) walk(c);
    } else if (L.kind === 'pixel') {
      out.push(id);
    }
  };
  walk(groupId);
  return out;
}

import {
  coreDocumentHasPixels,
  coreFlattenToCanvas,
  coreSetLayerBlend,
  coreSetLayerVisible,
  isCorePaintAvailable,
} from '../../viewport/corePaint.js';
import { paintLayerThumbnail } from '../../services/thumbnail.js';

function LayerThumb({
  layerId,
  revision,
}: {
  readonly layerId: string;
  readonly revision: number;
}): ReactNode {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current;
    if (c) paintLayerThumbnail(c, layerId, 28);
  }, [layerId, revision]);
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
  const setLayerOpacity = useSessionStore((s) => s.setLayerOpacity);
  const active = layer.id === activeId;
  const isGroup = layer.kind === 'group';
  const pad = 8 + depth * 12;
  const opacityPct = Math.round((layer.opacity / 255) * 100);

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
          {layer.visible ? '👁' : '—'}
        </button>
        {isGroup ? (
          <span className="psy-layer-thumb" aria-hidden style={{ width: 28, textAlign: 'center' }}>
            ▾
          </span>
        ) : (
          <LayerThumb layerId={layer.id} revision={doc.revision} />
        )}
        <span className="psy-layer-name">
          {isGroup ? `📁 ${layer.name}` : layer.name}
          {layer.clipping ? ' ⤵' : ''}
        </span>
        {!isGroup ? (
          <label
            className="psy-layer-opacity"
            title="Layer opacity"
            onClick={(e) => {
              e.stopPropagation();
            }}
          >
            <input
              type="range"
              min={0}
              max={100}
              value={opacityPct}
              aria-label={`Opacity ${layer.name}`}
              data-testid={`layer-opacity-${layer.id}`}
              style={{ width: 48 }}
              onChange={(e) => {
                const pct = Number(e.target.value);
                const op = Math.round((pct / 100) * 255);
                setLayerOpacity(layer.id, op);
                if (isCorePaintAvailable()) {
                  void coreSetLayerBlend(layer.id, { opacity: op }).then((ok) => {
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
            />
            <span className="psy-layer-meta">{opacityPct}%</span>
          </label>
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