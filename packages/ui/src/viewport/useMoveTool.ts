/**
 * Move tool (V) — **P1-25** translate active / multi-selected paint layers.
 *
 * Drag: basemap without primary layer + LayerThumb overlay at offset.
 * Release: TranslatePaintLayer for primary + other multi-selected layers.
 */

import { useEffect, useRef } from 'react';

import { useSessionStore } from '@psyclone/ui-state';

import {
  coreDocumentHasPixels,
  coreFlattenToCanvas,
  coreLayerThumb,
  coreSetLayerVisible,
  coreSetSmartPlacementAndReeval,
  coreLayerContentBounds,
  coreTranslateLayer,
  isCorePaintAvailable,
} from './corePaint.js';
import { nudgeDelta } from '../layers/rotateLayer.js';
import { fitDocumentScale } from './paintSurface.js';
import { moveToolSettings } from './moveToolSettings.js';
import {
  snapTranslateDelta,
  SNAP_TOLERANCE_GRID_DEVICE,
  SNAP_TOLERANCE_GUIDE_DEVICE,
  toleranceDocFromDevice,
} from './guidesGrid.js';

let basemap: HTMLCanvasElement | null = null;
let thumb: HTMLCanvasElement | null = null;
let thumbDocW = 0;
let thumbDocH = 0;

function captureBasemap(canvas: HTMLCanvasElement): void {
  const snap = document.createElement('canvas');
  snap.width = canvas.width;
  snap.height = canvas.height;
  const ctx = snap.getContext('2d');
  if (!ctx) return;
  ctx.drawImage(canvas, 0, 0);
  basemap = snap;
}

function restoreBasemap(canvas: HTMLCanvasElement): void {
  if (!basemap) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(basemap, 0, 0);
}

function paintPreview(
  canvas: HTMLCanvasElement,
  docW: number,
  docH: number,
  zoom: number,
  panX: number,
  panY: number,
  dx: number,
  dy: number,
): void {
  restoreBasemap(canvas);
  if (!thumb || thumbDocW < 1) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const dpr = window.devicePixelRatio || 1;
  const pad = 24 * dpr;
  const { scale, ox, oy } = fitDocumentScale(
    canvas.width,
    canvas.height,
    docW,
    docH,
    zoom,
    pad,
    panX,
    panY,
  );
  // Thumb maps full document; draw shifted by dx,dy in doc space.
  const dw = docW * scale;
  const dh = docH * scale;
  ctx.save();
  ctx.globalAlpha = 0.92;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(
    thumb,
    0,
    0,
    thumb.width,
    thumb.height,
    ox + dx * scale,
    oy + dy * scale,
    dw,
    dh,
  );
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(0,230,255,0.8)';
  ctx.lineWidth = Math.max(1, dpr);
  ctx.setLineDash([4 * dpr, 3 * dpr]);
  ctx.strokeRect(
    ox + dx * scale + 0.5,
    oy + dy * scale + 0.5,
    dw - 1,
    dh - 1,
  );
  ctx.restore();
}

async function loadLayerThumb(mirrorId: string, docW: number, docH: number): Promise<boolean> {
  // Prefer large edge so preview looks decent when dragged.
  const maxEdge = Math.min(512, Math.max(docW, docH));
  const t = await coreLayerThumb(mirrorId, maxEdge);
  if (!t || t.width < 1) return false;
  const c = document.createElement('canvas');
  c.width = t.width;
  c.height = t.height;
  const ctx = c.getContext('2d');
  if (!ctx) return false;
  // t.pixels is RGBA
  const img = new ImageData(
    new Uint8ClampedArray(t.pixels),
    t.width,
    t.height,
  );
  ctx.putImageData(img, 0, 0);
  thumb = c;
  thumbDocW = docW;
  thumbDocH = docH;
  return true;
}

export function useMoveTool(): void {
  const tool = useSessionStore((s) => s.activeToolId);
  // activeLayerId is read via getState() in handlers so auto-select on
  // pointerdown does not re-subscribe and tear down pointer listeners.
  const width = useSessionStore((s) => s.document.width);
  const height = useSessionStore((s) => s.document.height);
  const zoom = useSessionStore((s) => s.view.zoom);
  const panX = useSessionStore((s) => s.view.panX);
  const panY = useSessionStore((s) => s.view.panY);
  const dragging = useRef(false);
  /** Layer id being moved this gesture (survives auto-select). */
  const dragLayerId = useRef<string | null>(null);
  const startDoc = useRef({ x: 0, y: 0 });
  const lastDx = useRef(0);
  const lastDy = useRef(0);
  const raf = useRef(0);

  useEffect(() => {
    if (tool !== 'move') {
      basemap = null;
      thumb = null;
      return;
    }
    const canvas = document.querySelector<HTMLCanvasElement>(
      '[data-testid="document-canvas"]',
    );
    if (!canvas) return;

    useSessionStore
      .getState()
      .setStatusMessage('Move: drag active layer · release to commit');

    const mapEvent = (e: PointerEvent): { x: number; y: number } | null => {
      if (width <= 0 || height <= 0) return null;
      const rect = canvas.getBoundingClientRect();
      const { scale, ox, oy } = fitDocumentScale(
        rect.width,
        rect.height,
        width,
        height,
        zoom,
        24,
        panX,
        panY,
      );
      const x = (e.clientX - rect.left - ox) / scale;
      const y = (e.clientY - rect.top - oy) / scale;
      return { x, y };
    };

    const onDown = (e: PointerEvent): void => {
      if (!isCorePaintAvailable() || !coreDocumentHasPixels()) {
        useSessionStore
          .getState()
          .setStatusMessage('Move: need core ready');
        return;
      }
      const p = mapEvent(e);
      if (!p) return;
      e.preventDefault();
      void (async () => {
        // Optional auto-select: topmost layer under cursor (AABB, paint order).
        let layerId = useSessionStore.getState().document.activeLayerId;
        if (moveToolSettings.autoSelect) {
          const d0 = useSessionStore.getState().document;
          const hits: {
            id: string;
            x: number;
            y: number;
            width: number;
            height: number;
            z: number;
          }[] = [];
          const roots = d0.roots;
          for (let zi = 0; zi < roots.length; zi++) {
            const id = roots[zi]!;
            const L = d0.layers[id];
            if (!L || !L.visible || L.kind === 'group') continue;
            const b = await coreLayerContentBounds(id);
            if (b) hits.push({ id, ...b, z: zi });
          }
          const { hitTestLayerAabb } = await import('../layers/hitTestLayer.js');
          const hit = hitTestLayerAabb(p.x, p.y, hits);
          if (hit) {
            useSessionStore.getState().setActiveLayer(hit);
            layerId = hit;
          }
        }
        if (!layerId) {
          useSessionStore
            .getState()
            .setStatusMessage(
              moveToolSettings.autoSelect
                ? 'Move: no layer under cursor'
                : 'Move: no active layer',
            );
          return;
        }

        dragging.current = true;
        dragLayerId.current = layerId;
        startDoc.current = p;
        lastDx.current = 0;
        lastDy.current = 0;
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
        canvas.style.cursor = 'grabbing';

        // Hide layer, capture basemap of rest of stack, restore visibility.
        await coreSetLayerVisible(layerId, false);
        await coreFlattenToCanvas(canvas, width, height, zoom, panX, panY, {
          preferDirty: false,
        });
        captureBasemap(canvas);
        await coreSetLayerVisible(layerId, true);
        await loadLayerThumb(layerId, width, height);
        paintPreview(canvas, width, height, zoom, panX, panY, 0, 0);
        useSessionStore
          .getState()
          .setStatusMessage(
            `Move: dragging “${useSessionStore.getState().document.layers[layerId]?.name ?? layerId}”…`,
          );
      })();
    };

    const flushPreview = (): void => {
      raf.current = 0;
      if (!dragging.current) return;
      paintPreview(
        canvas,
        width,
        height,
        zoom,
        panX,
        panY,
        lastDx.current,
        lastDy.current,
      );
    };

    const onMove = (e: PointerEvent): void => {
      if (!dragging.current) return;
      const p = mapEvent(e);
      if (!p) return;
      lastDx.current = Math.round(p.x - startDoc.current.x);
      lastDy.current = Math.round(p.y - startDoc.current.y);
      if (raf.current === 0) raf.current = requestAnimationFrame(flushPreview);
    };

    const onUp = (e: PointerEvent): void => {
      if (!dragging.current) return;
      dragging.current = false;
      if (raf.current !== 0) {
        cancelAnimationFrame(raf.current);
        raf.current = 0;
      }
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      canvas.style.cursor = 'move';
      const dx = lastDx.current;
      const dy = lastDy.current;
      basemap = null;
      thumb = null;
      // Prefer the layer this gesture started on (auto-select may have
      // changed store.activeLayerId mid-async-down without tearing us down).
      const moveId =
        dragLayerId.current ??
        useSessionStore.getState().document.activeLayerId;
      if (!moveId || (dx === 0 && dy === 0)) {
        dragLayerId.current = null;
        void coreFlattenToCanvas(canvas, width, height, zoom, panX, panY, {
          preferDirty: false,
        });
        useSessionStore.getState().setStatusMessage('Move: cancelled (no delta)');
        return;
      }
      void (async () => {
        if (!moveId) return;
        await coreSetLayerVisible(moveId, true);
        const st = useSessionStore.getState();
        const d = st.document;
        const layer = d.layers[moveId];
        // Snap dx/dy when View ▸ Snap is on (hold Ctrl suspends — not held on mouseup).
        let fdx = dx;
        let fdy = dy;
        if (st.snapEnabled && !e.ctrlKey && !e.metaKey) {
          const b =
            layer?.kind === 'smartObject' && layer.smartPlacement
              ? {
                  x: layer.smartPlacement.x,
                  y: layer.smartPlacement.y,
                  width: layer.smartPlacement.width,
                  height: layer.smartPlacement.height,
                }
              : await coreLayerContentBounds(moveId);
          if (b) {
            const rect = canvas.getBoundingClientRect();
            const { scale } = fitDocumentScale(
              rect.width,
              rect.height,
              width,
              height,
              zoom,
              24,
              panX,
              panY,
            );
            const dpr = window.devicePixelRatio || 1;
            // Collect other visible layer edges for snap-to-layer + smart guides.
            const otherRects: {
              x: number;
              y: number;
              width: number;
              height: number;
            }[] = [];
            const { layerEdgeTargets } = await import('./guidesGrid.js');
            for (const id of Object.keys(d.layers)) {
              if (id === moveId) continue;
              const L = d.layers[id];
              if (!L || L.visible === false || L.kind === 'group') continue;
              const ob = await coreLayerContentBounds(id);
              if (ob) otherRects.push(ob);
            }
            const layerT = layerEdgeTargets(otherRects);
            const sn = snapTranslateDelta(b, dx, dy, {
              docW: width,
              docH: height,
              guides: st.guidesVisible ? st.guides : [],
              snapGuides: st.guidesVisible,
              snapGrid: st.gridVisible,
              snapBounds: true,
              snapLayers: true,
              layerTargetsX: layerT.x,
              layerTargetsY: layerT.y,
              toleranceGuideDoc: toleranceDocFromDevice(
                SNAP_TOLERANCE_GUIDE_DEVICE,
                scale,
                dpr,
              ),
              toleranceGridDoc: toleranceDocFromDevice(
                SNAP_TOLERANCE_GRID_DEVICE,
                scale,
                dpr,
              ),
            });
            fdx = sn.dx;
            fdy = sn.dy;
            // Brief smart-guide flash on the overlay (magenta).
            if (sn.smartV.length > 0 || sn.smartH.length > 0) {
              const g = globalThis as unknown as {
                __psySmartGuides?: {
                  v: number[];
                  h: number[];
                  until: number;
                };
              };
              g.__psySmartGuides = {
                v: sn.smartV,
                h: sn.smartH,
                until: performance.now() + 450,
              };
            }
          }
        }
        let ok = false;
        if (layer?.kind === 'smartObject') {
          // SO: move placement, re-render from source (P3-09).
          const place = layer.smartPlacement;
          const filters = (layer.smartFilters ?? [])
            .filter((f) => f.enabled)
            .map((f) => ({ filter: f.filterType, param: f.param }));
          let px: number;
          let py: number;
          let pw: number;
          let ph: number;
          let prot: number;
          if (place) {
            px = place.x + fdx;
            py = place.y + fdy;
            pw = place.width;
            ph = place.height;
            prot = place.rotationDeg;
          } else {
            const b = await coreLayerContentBounds(moveId);
            px = (b?.x ?? 0) + fdx;
            py = (b?.y ?? 0) + fdy;
            pw = b?.width ?? Math.max(1, width);
            ph = b?.height ?? Math.max(1, height);
            prot = 0;
          }
          ok = await coreSetSmartPlacementAndReeval(
            moveId,
            px,
            py,
            pw,
            ph,
            prot,
            filters,
          );
          if (ok) {
            const cur = useSessionStore.getState().document;
            const L = cur.layers[moveId];
            if (L) {
              useSessionStore.getState().setDocument({
                ...cur,
                layers: {
                  ...cur.layers,
                  [moveId]: {
                    ...L,
                    smartPlacement: {
                      x: Math.round(px),
                      y: Math.round(py),
                      width: Math.round(pw),
                      height: Math.round(ph),
                      rotationDeg: prot,
                    },
                  },
                },
                revision: cur.revision + 1,
                dirty: true,
              });
            }
          }
        } else {
          ok = await coreTranslateLayer(moveId, fdx, fdy);
        }
        // Multi-select: translate the rest of the selection by the same delta.
        const { moveTargetLayerIds } = await import('../layers/selectLayers.js');
        const peers = moveTargetLayerIds(
          moveId,
          useSessionStore.getState().selectedLayerIds,
        ).filter((id) => id !== moveId);
        let peerOk = 0;
        for (const pid of peers) {
          const pL = useSessionStore.getState().document.layers[pid];
          if (!pL || pL.kind === 'group') continue;
          if (pL.kind === 'smartObject') {
            const place = pL.smartPlacement;
            const filters = (pL.smartFilters ?? [])
              .filter((f) => f.enabled)
              .map((f) => ({ filter: f.filterType, param: f.param }));
            let px: number;
            let py: number;
            let pw: number;
            let ph: number;
            let prot: number;
            if (place) {
              px = place.x + fdx;
              py = place.y + fdy;
              pw = place.width;
              ph = place.height;
              prot = place.rotationDeg;
            } else {
              const b = await coreLayerContentBounds(pid);
              px = (b?.x ?? 0) + fdx;
              py = (b?.y ?? 0) + fdy;
              pw = b?.width ?? Math.max(1, width);
              ph = b?.height ?? Math.max(1, height);
              prot = 0;
            }
            if (
              await coreSetSmartPlacementAndReeval(
                pid,
                px,
                py,
                pw,
                ph,
                prot,
                filters,
              )
            ) {
              peerOk += 1;
              const cur = useSessionStore.getState().document;
              const L = cur.layers[pid];
              if (L) {
                useSessionStore.getState().setDocument({
                  ...cur,
                  layers: {
                    ...cur.layers,
                    [pid]: {
                      ...L,
                      smartPlacement: {
                        x: Math.round(px),
                        y: Math.round(py),
                        width: Math.round(pw),
                        height: Math.round(ph),
                        rotationDeg: prot,
                      },
                    },
                  },
                  revision: cur.revision + 1,
                  dirty: true,
                });
              }
            }
          } else if (await coreTranslateLayer(pid, fdx, fdy)) {
            peerOk += 1;
          }
        }
        dragLayerId.current = null;
        await coreFlattenToCanvas(canvas, width, height, zoom, panX, panY, {
          preferDirty: false,
        });
        if (ok) {
          useSessionStore.getState().markDirty();
          const n = 1 + peerOk;
          let nestNote = '';
          // P6-15: host membership + dual-write core Document.artboards when up.
          try {
            const { autoNestLayer, getArtboards, getLayerArtboard } =
              await import('../panels/artboards/artboardsSession.js');
            const b = await coreLayerContentBounds(id);
            if (b && b.width > 0) {
              const cx = Math.round(b.x + b.width / 2);
              const cy = Math.round(b.y + b.height / 2);
              const prevBoard = getLayerArtboard(id);
              const boardId = autoNestLayer(id, cx, cy);
              // Best-effort core sync (no-op when wasm lacks psy_artboard_op).
              try {
                const { coreArtboardAutoNest } = await import('./corePaint.js');
                await coreArtboardAutoNest(id, cx, cy);
              } catch {
                /* optional */
              }
              // P6-01: record membership change only (not every move).
              if ((prevBoard ?? null) !== (boardId ?? null)) {
                try {
                  const { isActionsRecording, recordActionStep } = await import(
                    '../panels/actions/actionsSession.js'
                  );
                  if (isActionsRecording()) {
                    recordActionStep(
                      'setArtboardMembership',
                      boardId
                        ? `Artboard membership → ${boardId}`
                        : 'Artboard membership clear',
                      { layerId: id, artboardId: boardId },
                    );
                  }
                } catch {
                  /* optional */
                }
              }
              if (boardId) {
                const name =
                  getArtboards().find((x) => x.id === boardId)?.name ?? boardId;
                nestNote = ` · nest→ ${name}`;
              }
            }
          } catch {
            /* optional */
          }
          useSessionStore
            .getState()
            .setStatusMessage(
              (n > 1
                ? `Move: ${n} layers by ${fdx}, ${fdy}`
                : layer?.kind === 'smartObject'
                  ? `Move SO placement by ${fdx}, ${fdy}`
                  : `Move: layer by ${fdx}, ${fdy}`) + nestNote,
            );
        } else {
          useSessionStore.getState().setStatusMessage('Move: translate failed');
        }
      })();
    };

    // Arrow-key nudge (1 px · Shift = 10) while Move tool is active.
    // Read activeLayerId from the store at key time so the effect does not
    // re-bind listeners when auto-select changes the active layer mid-drag.
    const onKey = (e: KeyboardEvent): void => {
      if (dragging.current) return;
      const t = e.target as HTMLElement | null;
      if (
        t &&
        (t.tagName === 'INPUT' ||
          t.tagName === 'TEXTAREA' ||
          t.isContentEditable)
      ) {
        return;
      }
      const st = useSessionStore.getState();
      const layerId = st.document.activeLayerId;
      if (!layerId || !isCorePaintAvailable()) return;
      const dlt = nudgeDelta(e.key, e.shiftKey);
      if (!dlt) return;
      e.preventDefault();
      void (async () => {
        const { moveTargetLayerIds } = await import('../layers/selectLayers.js');
        const ids = moveTargetLayerIds(layerId, st.selectedLayerIds);
        let okN = 0;
        for (const id of ids) {
          if (await coreTranslateLayer(id, dlt.dx, dlt.dy)) okN += 1;
        }
        await coreFlattenToCanvas(canvas, width, height, zoom, panX, panY, {
          preferDirty: false,
        });
        useSessionStore.getState().markDirty();
        useSessionStore
          .getState()
          .setStatusMessage(
            okN > 0
              ? okN > 1
                ? `Nudge ${okN} layers ${dlt.dx},${dlt.dy}`
                : `Nudge ${dlt.dx},${dlt.dy}`
              : 'Nudge failed',
          );
      })();
    };

    canvas.style.cursor = 'move';
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    globalThis.addEventListener('keydown', onKey);
    return () => {
      if (raf.current !== 0) cancelAnimationFrame(raf.current);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      globalThis.removeEventListener('keydown', onKey);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.style.cursor = '';
      basemap = null;
      thumb = null;
    };
    // Intentionally omit activeLayerId: auto-select updates it on pointerdown
    // and must not tear down pointer listeners mid-gesture (dragLayerId ref).
  }, [tool, width, height, zoom, panX, panY]);
}
