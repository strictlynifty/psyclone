/**
 * Navigator panel — overview + view rect (`02` §4).
 * Draws from the document canvas via drawImage (no pixel buffers in React).
 */

import { useCallback, useEffect, useRef, type ReactNode } from 'react';

import {
  selectDocument,
  selectView,
  useSessionStore,
  zoomAt,
} from '@psyclone/ui-state';

import { t } from '../../i18n/index.js';
import {
  clampNavZoomPercent,
  computeNavLayout,
  panToNavPoint,
} from './navigatorMath.js';

const NAV_CSS = 180;

export function NavigatorPanel(): ReactNode {
  const doc = useSessionStore(selectDocument);
  const view = useSessionStore(selectView);
  const setView = useSessionStore((s) => s.setView);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const paint = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.floor(NAV_CSS * dpr);
    canvas.height = Math.floor(NAV_CSS * dpr);
    canvas.style.width = `${NAV_CSS}px`;
    canvas.style.height = `${NAV_CSS}px`;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = 'var(--bg-canvas-void, #111)';
    ctx.fillRect(0, 0, NAV_CSS, NAV_CSS);

    const docCanvas = document.querySelector<HTMLCanvasElement>(
      '[data-testid="document-canvas"]',
    );
    const viewCssW = docCanvas?.clientWidth ?? 800;
    const viewCssH = docCanvas?.clientHeight ?? 600;
    const layout = computeNavLayout(
      doc.width,
      doc.height,
      view.zoom,
      view.panX,
      view.panY,
      viewCssW,
      viewCssH,
      NAV_CSS,
      NAV_CSS,
    );
    if (!layout) return;

    // Proxy: scale document canvas into nav (imperative blit — not React state).
    if (docCanvas && docCanvas.width > 0) {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(
        docCanvas,
        0,
        0,
        docCanvas.width,
        docCanvas.height,
        layout.ox,
        layout.oy,
        doc.width * layout.scale,
        doc.height * layout.scale,
      );
    } else {
      ctx.strokeStyle = 'var(--psy-border, #444)';
      ctx.strokeRect(
        layout.ox,
        layout.oy,
        doc.width * layout.scale,
        doc.height * layout.scale,
      );
    }

    // View rect (red)
    ctx.strokeStyle = 'rgba(255, 64, 64, 0.95)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(
      layout.x + 0.5,
      layout.y + 0.5,
      Math.max(2, layout.width),
      Math.max(2, layout.height),
    );
  }, [doc.width, doc.height, view.zoom, view.panX, view.panY, doc.revision]);

  useEffect(() => {
    paint();
    const id = globalThis.setInterval(paint, 400);
    return () => globalThis.clearInterval(id);
  }, [paint]);

  const onPointer = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const navX = e.clientX - rect.left;
    const navY = e.clientY - rect.top;
    const docCanvas = document.querySelector<HTMLCanvasElement>(
      '[data-testid="document-canvas"]',
    );
    const viewCssW = docCanvas?.clientWidth ?? 800;
    const viewCssH = docCanvas?.clientHeight ?? 600;
    const layout = computeNavLayout(
      doc.width,
      doc.height,
      view.zoom,
      view.panX,
      view.panY,
      viewCssW,
      viewCssH,
      NAV_CSS,
      NAV_CSS,
    );
    if (!layout) return;
    const pan = panToNavPoint(
      navX,
      navY,
      layout,
      view.zoom,
      viewCssW,
      viewCssH,
      doc.width,
      doc.height,
    );
    setView({ ...view, panX: pan.panX, panY: pan.panY });
  };

  const zoomPct = Math.round(view.zoom * 100);

  return (
    <div className="psy-nav-panel" data-testid="navigator-panel">
      <div className="psy-layers-header">
        <span>{t('panel.navigator')}</span>
      </div>
      <canvas
        ref={canvasRef}
        data-testid="navigator-canvas"
        className="psy-nav-canvas"
        onPointerDown={(e) => {
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            /* ignore */
          }
          onPointer(e);
        }}
        onPointerMove={(e) => {
          if (e.buttons === 1) onPointer(e);
        }}
      />
      <div className="psy-nav-zoom-row">
        <button
          type="button"
          aria-label={t('a11y.zoomOut')}
          data-testid="nav-zoom-out"
          onClick={() => {
            setView(zoomAt(view, 1 / 1.25, doc.width / 2, doc.height / 2));
          }}
        >
          −
        </button>
        <input
          type="number"
          min={1}
          max={6400}
          value={zoomPct}
          data-testid="nav-zoom-pct"
          aria-label={t('a11y.zoomPercent')}
          onChange={(e) => {
            const pct = clampNavZoomPercent(Number(e.target.value));
            const next = pct / 100;
            const k = next / view.zoom;
            setView({
              ...view,
              zoom: next,
              panX: doc.width / 2 - (doc.width / 2 - view.panX) * k,
              panY: doc.height / 2 - (doc.height / 2 - view.panY) * k,
            });
          }}
        />
        <span>%</span>
        <button
          type="button"
          aria-label={t('a11y.zoomIn')}
          data-testid="nav-zoom-in"
          onClick={() => {
            setView(zoomAt(view, 1.25, doc.width / 2, doc.height / 2));
          }}
        >
          +
        </button>
      </div>
      <p className="psy-panel-hint">{t('navigator.panHint')}</p>
    </div>
  );
}
