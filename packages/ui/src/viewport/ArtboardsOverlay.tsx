/**
 * Artboard frames overlay — **P6-15**.
 * Imperative 2D chrome over the document canvas (Rule 2: no pixels in React state).
 */

import { useEffect, useRef, type ReactNode } from 'react';

import {
  selectDocument,
  selectView,
  useSessionStore,
} from '@psyclone/ui-state';

import {
  activeArtboardId,
  getArtboards,
} from '../panels/artboards/artboardsSession.js';
import { fitDocumentScale } from './paintSurface.js';

/** Subscribe tick when host mutates artboards (module event). */
let overlayEpoch = 0;
const listeners = new Set<() => void>();

export function notifyArtboardsOverlay(): void {
  overlayEpoch += 1;
  for (const l of listeners) l();
}

export function ArtboardsOverlay(): ReactNode {
  const doc = useSessionStore(selectDocument);
  const view = useSessionStore(selectView);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const epochRef = useRef(overlayEpoch);

  useEffect(() => {
    const bump = (): void => {
      epochRef.current = overlayEpoch;
      paint();
    };
    listeners.add(bump);
    return () => {
      listeners.delete(bump);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- paint closes over latest doc/view
  }, [doc.width, doc.height, view.zoom, view.panX, view.panY]);

  const paint = (): void => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const boards = getArtboards();
    if (boards.length === 0) {
      canvas.width = 0;
      canvas.height = 0;
      return;
    }
    const host = document.querySelector<HTMLCanvasElement>(
      '[data-testid="document-canvas"]',
    );
    if (!host) return;
    const rect = host.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    canvas.style.width = `${rect.width}px`;
    canvas.style.height = `${rect.height}px`;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);

    const { scale, ox, oy } = fitDocumentScale(
      rect.width,
      rect.height,
      doc.width,
      doc.height,
      view.zoom,
      24,
      view.panX,
      view.panY,
    );

    const active = activeArtboardId();
    for (const b of boards) {
      const x = ox + b.x * scale;
      const y = oy + b.y * scale;
      const w = b.width * scale;
      const h = b.height * scale;
      // Subtle fill for non-transparent backgrounds (chrome only — not document pixels).
      if (b.background !== 'transparent' && w > 0 && h > 0) {
        if (b.background === 'white') ctx.fillStyle = 'rgba(255,255,255,0.04)';
        else if (b.background === 'black') ctx.fillStyle = 'rgba(0,0,0,0.08)';
        else
          ctx.fillStyle = `rgba(${b.backgroundRgba[0]},${b.backgroundRgba[1]},${b.backgroundRgba[2]},0.06)`;
        ctx.fillRect(x, y, w, h);
      }
      ctx.strokeStyle =
        b.id === active ? 'rgba(100,180,255,0.95)' : 'rgba(180,180,180,0.65)';
      ctx.lineWidth = b.id === active ? 2 : 1;
      ctx.setLineDash(b.id === active ? [] : [4, 3]);
      ctx.strokeRect(x + 0.5, y + 0.5, Math.max(0, w - 1), Math.max(0, h - 1));
      ctx.setLineDash([]);
      // Label above frame
      ctx.font = '11px system-ui, sans-serif';
      ctx.fillStyle =
        b.id === active ? 'rgba(140,200,255,0.95)' : 'rgba(200,200,200,0.85)';
      const label = `${b.name}  ${b.width}×${b.height}`;
      ctx.fillText(label, x, Math.max(12, y - 4));
    }
  };

  useEffect(() => {
    paint();
  }, [doc.width, doc.height, view.zoom, view.panX, view.panY, overlayEpoch]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="artboards-overlay"
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 3,
      }}
    />
  );
}
