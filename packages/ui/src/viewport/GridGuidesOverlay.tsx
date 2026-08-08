/**
 * Grid + guides overlay — View ▸ Grid / Guides (`02` §6.4).
 * Chrome only (no document pixels in React).
 */

import { useEffect, useRef, useState, type ReactNode } from 'react';

import {
  selectDocument,
  selectExtrasVisible,
  selectGridVisible,
  selectGuides,
  selectGuidesVisible,
  selectView,
  useSessionStore,
} from '@psyclone/ui-state';

import { fitDocumentScale } from './paintSurface.js';
import { gridLinePositions } from './guidesGrid.js';

export function GridGuidesOverlay(): ReactNode {
  const extras = useSessionStore(selectExtrasVisible);
  const gridOn = useSessionStore(selectGridVisible) && extras;
  const guidesOn = useSessionStore(selectGuidesVisible) && extras;
  const guides = useSessionStore(selectGuides);
  const doc = useSessionStore(selectDocument);
  const view = useSessionStore(selectView);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Re-paint while smart-guide flash is live (module flag, not React state).
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = globalThis.setInterval(() => {
      const smart = (
        globalThis as unknown as {
          __psySmartGuides?: { until: number };
        }
      ).__psySmartGuides;
      if (smart && performance.now() < smart.until) {
        setTick((n) => n + 1);
      }
    }, 80);
    return () => globalThis.clearInterval(id);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!gridOn && !(guidesOn && guides.length > 0) && !(extras && view.zoom >= 6)) {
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

    // Pixel grid at ≥ 600 % zoom (`02` §6.4) — 1 device px lines, 25% alpha.
    if (extras && view.zoom >= 6) {
      const dprLocal = window.devicePixelRatio || 1;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 1 / dprLocal;
      const x0 = Math.max(0, Math.floor(-ox / scale));
      const y0 = Math.max(0, Math.floor(-oy / scale));
      const x1 = Math.min(doc.width, Math.ceil((rect.width - ox) / scale));
      const y1 = Math.min(doc.height, Math.ceil((rect.height - oy) / scale));
      // Cap density so huge zooms still paint.
      if ((x1 - x0) * (y1 - y0) < 250_000) {
        for (let x = x0; x <= x1; x++) {
          const cx = ox + x * scale;
          ctx.beginPath();
          ctx.moveTo(cx, oy + y0 * scale);
          ctx.lineTo(cx, oy + y1 * scale);
          ctx.stroke();
        }
        for (let y = y0; y <= y1; y++) {
          const cy = oy + y * scale;
          ctx.beginPath();
          ctx.moveTo(ox + x0 * scale, cy);
          ctx.lineTo(ox + x1 * scale, cy);
          ctx.stroke();
        }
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

    // Smart guides flash after Move snap (magenta, `02` §6.4).
    const smart = (
      globalThis as unknown as {
        __psySmartGuides?: { v: number[]; h: number[]; until: number };
      }
    ).__psySmartGuides;
    if (smart && performance.now() < smart.until) {
      ctx.strokeStyle = 'rgba(255, 0, 180, 0.9)';
      ctx.lineWidth = 1;
      for (const x of smart.v) {
        const cx = ox + x * scale;
        ctx.beginPath();
        ctx.moveTo(cx + 0.5, 0);
        ctx.lineTo(cx + 0.5, rect.height);
        ctx.stroke();
      }
      for (const y of smart.h) {
        const cy = oy + y * scale;
        ctx.beginPath();
        ctx.moveTo(0, cy + 0.5);
        ctx.lineTo(rect.width, cy + 0.5);
        ctx.stroke();
      }
    }
  }, [
    extras,
    gridOn,
    guidesOn,
    guides,
    doc.width,
    doc.height,
    view.zoom,
    view.panX,
    view.panY,
  ]);

  if (!extras) return null;
  if (!gridOn && !(guidesOn && guides.length > 0) && view.zoom < 6) return null;

  return (
    <canvas
      ref={canvasRef}
      className="psy-grid-guides"
      data-testid="grid-guides-overlay"
      aria-hidden
    />
  );
}
