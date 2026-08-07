/**
 * Smudge tool — smear pixels along stroke.
 */

import { useEffect, useRef } from 'react';

import { useSessionStore } from '@psyclone/ui-state';

import {
  coreDocumentHasPixels,
  coreFlattenToCanvas,
  coreSmudgeSegment,
  isCorePaintAvailable,
} from './corePaint.js';
import { fitDocumentScale } from './paintSurface.js';

export function useSmudgeTool(): void {
  const tool = useSessionStore((s) => s.activeToolId);
  const activeLayerId = useSessionStore((s) => s.document.activeLayerId);
  const width = useSessionStore((s) => s.document.width);
  const height = useSessionStore((s) => s.document.height);
  const zoom = useSessionStore((s) => s.view.zoom);
  const panX = useSessionStore((s) => s.view.panX);
  const panY = useSessionStore((s) => s.view.panY);
  const painting = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const firstStroke = useRef(true);

  useEffect(() => {
    if (tool !== 'smudge') return;
    const canvas = document.querySelector<HTMLCanvasElement>(
      '[data-testid="document-canvas"]',
    );
    if (!canvas) return;

    const map = (e: PointerEvent): { x: number; y: number } | null => {
      if (width < 1 || height < 1) return null;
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
      return {
        x: (e.clientX - rect.left - ox) / scale,
        y: (e.clientY - rect.top - oy) / scale,
      };
    };

    const present = (): void => {
      if (!coreDocumentHasPixels()) return;
      const d = useSessionStore.getState().document;
      const v = useSessionStore.getState().view;
      void coreFlattenToCanvas(canvas, d.width, d.height, v.zoom, v.panX, v.panY);
    };

    const onDown = (e: PointerEvent): void => {
      const p = map(e);
      if (!p || !activeLayerId || !isCorePaintAvailable()) return;
      painting.current = true;
      last.current = p;
      firstStroke.current = true;
      canvas.setPointerCapture(e.pointerId);
    };

    const onMove = (e: PointerEvent): void => {
      if (!painting.current || !last.current || !activeLayerId) return;
      const p = map(e);
      if (!p) return;
      const dist = Math.hypot(p.x - last.current.x, p.y - last.current.y);
      if (dist < 1.5) return;
      const brush = useSessionStore.getState().brush;
      const a = last.current;
      last.current = p;
      void coreSmudgeSegment(
        activeLayerId,
        a.x,
        a.y,
        p.x,
        p.y,
        Math.max(0.5, brush.sizePx / 2),
        Math.min(1, brush.flow / 100),
      ).then((ok) => {
        if (ok) present();
      });
    };

    const onUp = (e: PointerEvent): void => {
      if (!painting.current) return;
      painting.current = false;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        /* */
      }
      last.current = null;
    };

    canvas.style.cursor = 'cell';
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    return () => {
      canvas.style.cursor = '';
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
    };
  }, [tool, activeLayerId, width, height, zoom, panX, panY]);
}
