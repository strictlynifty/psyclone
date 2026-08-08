/**
 * Lasso — freehand drag (release closes) + polygonal click points (Enter/dbl-click).
 * **P2-14 / P3-21** selection depth.
 */

import { useEffect, useRef } from 'react';

import { useSessionStore } from '@psyclone/ui-state';

import {
  coreSelectionBounds,
  coreSetSelectionPolygon,
  isCorePaintAvailable,
} from './corePaint.js';
import { fitDocumentScale } from './paintSurface.js';
import {
  combineModeFromModifiers,
  combineModeLabel,
  type SelectionCombineMode,
} from '../layers/selectionCombine.js';

/** Min freehand doc-space travel before a drag is freehand (not a poly click). */
const FREEHAND_MIN_TRAVEL = 4;
/** Min spacing between freehand samples in document pixels. */
const FREEHAND_SPACING = 2;

export function useLassoTool(): void {
  const tool = useSessionStore((s) => s.activeToolId);
  const width = useSessionStore((s) => s.document.width);
  const height = useSessionStore((s) => s.document.height);
  const zoom = useSessionStore((s) => s.view.zoom);
  const panX = useSessionStore((s) => s.view.panX);
  const panY = useSessionStore((s) => s.view.panY);
  /** Polygonal click points (flat x,y,…). */
  const pts = useRef<number[]>([]);
  /** Freehand stroke in progress. */
  const freehand = useRef<number[]>([]);
  const dragging = useRef(false);
  const startX = useRef(0);
  const startY = useRef(0);
  const travel = useRef(0);
  /** Combine mode latched at first point / freehand start. */
  const combineMode = useRef<SelectionCombineMode>('new');

  useEffect(() => {
    if (tool !== 'lasso') {
      pts.current = [];
      freehand.current = [];
      dragging.current = false;
      return;
    }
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

    const commitPolygon = (coords: number[]): void => {
      if (coords.length < 6 || !isCorePaintAvailable()) return;
      const mode = combineMode.current;
      void coreSetSelectionPolygon(coords, mode).then(async (ok) => {
        if (!ok) return;
        const b = await coreSelectionBounds();
        if (b?.has && b.bounds) {
          useSessionStore.getState().setSelection(b.bounds);
          useSessionStore
            .getState()
            .setStatusMessage(
              `Lasso ${b.bounds.width}×${b.bounds.height} (${coords.length / 2} pts) · ${combineModeLabel(mode)}`,
            );
        }
        combineMode.current = 'new';
      });
    };

    const closePolygonal = (): void => {
      if (pts.current.length < 6) {
        pts.current = [];
        return;
      }
      const coords = pts.current.slice();
      pts.current = [];
      commitPolygon(coords);
    };

    const pushSample = (arr: number[], x: number, y: number): void => {
      if (arr.length >= 2) {
        const lx = arr[arr.length - 2]!;
        const ly = arr[arr.length - 1]!;
        const dx = x - lx;
        const dy = y - ly;
        if (dx * dx + dy * dy < FREEHAND_SPACING * FREEHAND_SPACING) return;
      }
      arr.push(Math.floor(x), Math.floor(y));
    };

    const onDown = (e: PointerEvent): void => {
      const p = map(e);
      if (!p) return;
      if (e.detail >= 2) {
        closePolygonal();
        return;
      }
      // Latch combine on first point / freehand start (Shift add · Alt sub).
      if (pts.current.length === 0 && freehand.current.length === 0) {
        combineMode.current = combineModeFromModifiers(e.shiftKey, e.altKey);
      }
      dragging.current = true;
      travel.current = 0;
      startX.current = p.x;
      startY.current = p.y;
      freehand.current = [Math.floor(p.x), Math.floor(p.y)];
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    };

    const onMove = (e: PointerEvent): void => {
      if (!dragging.current) return;
      const p = map(e);
      if (!p) return;
      const dx = p.x - startX.current;
      const dy = p.y - startY.current;
      travel.current = Math.max(travel.current, Math.hypot(dx, dy));
      pushSample(freehand.current, p.x, p.y);
    };

    const onUp = (e: PointerEvent): void => {
      if (!dragging.current) return;
      dragging.current = false;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      const p = map(e);
      if (p) pushSample(freehand.current, p.x, p.y);

      if (travel.current >= FREEHAND_MIN_TRAVEL) {
        // Freehand: close on release.
        const coords = freehand.current.slice();
        freehand.current = [];
        // Abandon any in-progress polygonal path.
        pts.current = [];
        commitPolygon(coords);
        return;
      }

      // Click (minimal travel): polygonal point.
      freehand.current = [];
      pts.current.push(Math.floor(startX.current), Math.floor(startY.current));
      useSessionStore
        .getState()
        .setStatusMessage(
          `Lasso point ${pts.current.length / 2} · drag freehand · Enter/dbl-click close`,
        );
    };

    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Enter') {
        e.preventDefault();
        closePolygonal();
      }
      if (e.key === 'Escape') {
        pts.current = [];
        freehand.current = [];
        dragging.current = false;
        useSessionStore.getState().setStatusMessage('Lasso cancelled');
      }
      // Backspace removes last polygonal point.
      if (e.key === 'Backspace' && pts.current.length >= 2) {
        e.preventDefault();
        pts.current.splice(pts.current.length - 2, 2);
        useSessionStore
          .getState()
          .setStatusMessage(
            pts.current.length === 0
              ? 'Lasso cleared'
              : `Lasso point ${pts.current.length / 2}`,
          );
      }
    };

    canvas.style.cursor = 'crosshair';
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    globalThis.addEventListener('keydown', onKey);
    useSessionStore
      .getState()
      .setStatusMessage(
        'Lasso: drag freehand · click polygonal · Shift add · Alt sub · Enter close',
      );
    return () => {
      canvas.style.cursor = '';
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      globalThis.removeEventListener('keydown', onKey);
    };
  }, [tool, width, height, zoom, panX, panY]);
}
