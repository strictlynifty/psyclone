/**
 * Grid + guides overlay — View ▸ Grid / Guides (`02` §6.4).
 * Chrome only (no document pixels in React).
 */

import { useEffect, useRef, type ReactNode } from 'react';

import {
  selectDocument,
  selectGridVisible,
  selectGuides,
  selectGuidesVisible,
  selectView,
  useSessionStore,
} from '@psyclone/ui-state';

import { fitDocumentScale } from './paintSurface.js';
import { gridLinePositions } from './guidesGrid.js';

export function GridGuidesOverlay(): ReactNode {
  const gridOn = useSessionStore(selectGridVisible);
  const guidesOn = useSessionStore(selectGuidesVisible);
  const guides = useSessionStore(selectGuides);
  const doc = useSessionStore(selectDocument);
  const view = useSessionStore(selectView);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!gridOn && !(guidesOn && guides.length > 0)) {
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

    if (gridOn) {
      const gx = gridLinePositions(doc.width);
      const gy = gridLinePositions(doc.height);
      ctx.strokeStyle = 'rgba(0, 200, 230, 0.18)';
      ctx.lineWidth = 1;
      for (const x of gx.minor) {
        const cx = ox + x * scale;
        ctx.beginPath();
        ctx.moveTo(cx + 0.5, oy);
        ctx.lineTo(cx + 0.5, oy + doc.height * scale);
        ctx.stroke();
      }
      for (const y of gy.minor) {
        const cy = oy + y * scale;
        ctx.beginPath();
        ctx.moveTo(ox, cy + 0.5);
        ctx.lineTo(ox + doc.width * scale, cy + 0.5);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(0, 200, 230, 0.35)';
      for (const x of gx.major) {
        const cx = ox + x * scale;
        ctx.beginPath();
        ctx.moveTo(cx + 0.5, oy);
        ctx.lineTo(cx + 0.5, oy + doc.height * scale);
        ctx.stroke();
      }
      for (const y of gy.major) {
        const cy = oy + y * scale;
        ctx.beginPath();
        ctx.moveTo(ox, cy + 0.5);
        ctx.lineTo(ox + doc.width * scale, cy + 0.5);
        ctx.stroke();
      }
    }

    if (guidesOn) {
      ctx.strokeStyle = 'rgba(0, 220, 255, 0.85)';
      ctx.lineWidth = 1;
      for (const g of guides) {
        if (g.orientation === 'v') {
          const cx = ox + g.position * scale;
          ctx.beginPath();
          ctx.moveTo(cx + 0.5, 0);
          ctx.lineTo(cx + 0.5, rect.height);
          ctx.stroke();
        } else {
          const cy = oy + g.position * scale;
          ctx.beginPath();
          ctx.moveTo(0, cy + 0.5);
          ctx.lineTo(rect.width, cy + 0.5);
          ctx.stroke();
        }
      }
    }
  }, [
    gridOn,
    guidesOn,
    guides,
    doc.width,
    doc.height,
    view.zoom,
    view.panX,
    view.panY,
  ]);

  if (!gridOn && !(guidesOn && guides.length > 0)) return null;

  return (
    <canvas
      ref={canvasRef}
      className="psy-grid-guides"
      data-testid="grid-guides-overlay"
      aria-hidden
    />
  );
}
