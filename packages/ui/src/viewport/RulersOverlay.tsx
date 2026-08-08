/**
 * Document rulers — View ▸ Rulers (`02` §6.4).
 * Chrome-only (no document pixels). Imperative tick paint on 2d canvases.
 */

import { useEffect, useRef, type ReactNode } from 'react';

import {
  selectDocument,
  selectRulersVisible,
  selectView,
  useSessionStore,
} from '@psyclone/ui-state';

import { fitDocumentScale } from './paintSurface.js';
import { buildRulerTicks, RULER_SIZE_PX } from './rulers.js';

function paintHorizontal(
  canvas: HTMLCanvasElement,
  originCss: number,
  cssPerDoc: number,
  docW: number,
): void {
  const dpr = window.devicePixelRatio || 1;
  const cssW = canvas.clientWidth;
  const cssH = canvas.clientHeight;
  canvas.width = Math.max(1, Math.floor(cssW * dpr));
  canvas.height = Math.max(1, Math.floor(cssH * dpr));
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = 'var(--psy-panel-bg, #2a2a2e)';
  ctx.fillRect(0, 0, cssW, cssH);
  ctx.strokeStyle = 'var(--psy-border, #555)';
  ctx.beginPath();
  ctx.moveTo(0, cssH - 0.5);
  ctx.lineTo(cssW, cssH - 0.5);
  ctx.stroke();
  const ticks = buildRulerTicks(cssPerDoc, originCss, cssW, docW);
  ctx.fillStyle = 'var(--psy-text-muted, #aaa)';
  ctx.strokeStyle = 'var(--psy-text-muted, #888)';
  ctx.font = '9px ui-sans-serif, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (const t of ticks) {
    const h = t.major ? cssH - 2 : cssH * 0.45;
    ctx.beginPath();
    ctx.moveTo(t.pos + 0.5, cssH);
    ctx.lineTo(t.pos + 0.5, cssH - h);
    ctx.stroke();
    if (t.major) {
      ctx.fillText(String(t.doc), t.pos, 2);
    }
  }
}

function paintVertical(
  canvas: HTMLCanvasElement,
  originCss: number,
  cssPerDoc: number,
  docH: number,
): void {
  const dpr = window.devicePixelRatio || 1;
  const cssW = canvas.clientWidth;
  const cssH = canvas.clientHeight;
  canvas.width = Math.max(1, Math.floor(cssW * dpr));
  canvas.height = Math.max(1, Math.floor(cssH * dpr));
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = 'var(--psy-panel-bg, #2a2a2e)';
  ctx.fillRect(0, 0, cssW, cssH);
  ctx.strokeStyle = 'var(--psy-border, #555)';
  ctx.beginPath();
  ctx.moveTo(cssW - 0.5, 0);
  ctx.lineTo(cssW - 0.5, cssH);
  ctx.stroke();
  const ticks = buildRulerTicks(cssPerDoc, originCss, cssH, docH);
  ctx.fillStyle = 'var(--psy-text-muted, #aaa)';
  ctx.strokeStyle = 'var(--psy-text-muted, #888)';
  ctx.font = '9px ui-sans-serif, system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (const t of ticks) {
    const w = t.major ? cssW - 2 : cssW * 0.45;
    ctx.beginPath();
    ctx.moveTo(cssW, t.pos + 0.5);
    ctx.lineTo(cssW - w, t.pos + 0.5);
    ctx.stroke();
    if (t.major) {
      ctx.save();
      ctx.translate(cssW - 4, t.pos);
      ctx.rotate(-Math.PI / 2);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(String(t.doc), 0, 0);
      ctx.restore();
    }
  }
}

export function RulersOverlay(): ReactNode {
  const visible = useSessionStore(selectRulersVisible);
  const doc = useSessionStore(selectDocument);
  const view = useSessionStore(selectView);
  const topRef = useRef<HTMLCanvasElement>(null);
  const leftRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!visible) return;
    const docCanvas = document.querySelector<HTMLCanvasElement>(
      '[data-testid="document-canvas"]',
    );
    if (!docCanvas || !topRef.current || !leftRef.current) return;
    const rect = docCanvas.getBoundingClientRect();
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
    paintHorizontal(topRef.current, ox, scale, doc.width);
    paintVertical(leftRef.current, oy, scale, doc.height);
  }, [visible, doc.width, doc.height, view.zoom, view.panX, view.panY]);

  if (!visible) return null;

  const s = RULER_SIZE_PX;
  return (
    <div className="psy-rulers" data-testid="rulers" aria-hidden>
      <div
        className="psy-ruler-corner"
        data-testid="ruler-corner"
        style={{ width: s, height: s }}
      />
      <canvas
        ref={topRef}
        className="psy-ruler-top"
        data-testid="ruler-top"
        style={{ height: s, left: s }}
      />
      <canvas
        ref={leftRef}
        className="psy-ruler-left"
        data-testid="ruler-left"
        style={{ width: s, top: s }}
      />
    </div>
  );
}
