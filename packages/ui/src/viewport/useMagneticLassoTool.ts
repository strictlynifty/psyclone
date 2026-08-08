/**
 * Magnetic Lasso — snap to edges while dragging, Enter closes (**P3-21**).
 */

import { useEffect, useRef } from 'react';

import { useSessionStore } from '@psyclone/ui-state';

import { magneticLassoSnap } from '../select/magnetic.js';
import {
  coreFlattenRgbaBytes,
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

export function useMagneticLassoTool(): void {
  const tool = useSessionStore((s) => s.activeToolId);
  const width = useSessionStore((s) => s.document.width);
  const height = useSessionStore((s) => s.document.height);
  const zoom = useSessionStore((s) => s.view.zoom);
  const panX = useSessionStore((s) => s.view.panX);
  const panY = useSessionStore((s) => s.view.panY);

  const pts = useRef<number[]>([]);
  const last = useRef<{ x: number; y: number } | null>(null);
  const painting = useRef(false);
  const rgba = useRef<Uint8Array | null>(null);
  const residual = useRef(0);
  const combineMode = useRef<SelectionCombineMode>('new');

  useEffect(() => {
    if (tool !== 'magneticLasso') {
      pts.current = [];
      last.current = null;
      painting.current = false;
      rgba.current = null;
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

    const ensureComposite = async (): Promise<boolean> => {
      if (rgba.current && rgba.current.length >= width * height * 4) return true;
      if (!isCorePaintAvailable()) return false;
      const bytes = await coreFlattenRgbaBytes(width, height);
      if (!bytes || bytes.length < width * height * 4) return false;
      rgba.current = bytes;
      return true;
    };

    const close = (): void => {
      if (pts.current.length < 6 || !isCorePaintAvailable()) {
        pts.current = [];
        return;
      }
      const coords = pts.current.slice();
      const mode = combineMode.current;
      pts.current = [];
      painting.current = false;
      last.current = null;
      residual.current = 0;
      void coreSetSelectionPolygon(coords, mode).then(async (ok) => {
        if (!ok) return;
        const b = await coreSelectionBounds();
        if (b?.has && b.bounds) {
          useSessionStore.getState().setSelection(b.bounds);
          useSessionStore
            .getState()
            .setStatusMessage(
              `Magnetic lasso ${b.bounds.width}×${b.bounds.height} (${coords.length / 2} pts) · ${combineModeLabel(mode)}`,
            );
        }
        combineMode.current = 'new';
      });
    };

    const pushSnap = (from: { x: number; y: number }, toward: { x: number; y: number }): void => {
      const buf = rgba.current;
      if (!buf) return;
      const snap = magneticLassoSnap(width, height, buf, from, toward, 6);
      const lx = pts.current[pts.current.length - 2];
      const ly = pts.current[pts.current.length - 1];
      if (
        lx !== undefined &&
        ly !== undefined &&
        Math.hypot(snap.x - lx, snap.y - ly) < 1.5
      ) {
        return;
      }
      pts.current.push(snap.x, snap.y);
    };

    const onDown = (e: PointerEvent): void => {
      if (e.button !== 0) return;
      const p = map(e);
      if (!p) return;
      void (async () => {
        const ok = await ensureComposite();
        if (!ok) {
          useSessionStore
            .getState()
            .setStatusMessage('Magnetic lasso: need document pixels');
          return;
        }
        painting.current = true;
        residual.current = 0;
        combineMode.current = combineModeFromModifiers(e.shiftKey, e.altKey);
        pts.current = [Math.floor(p.x), Math.floor(p.y)];
        last.current = { x: Math.floor(p.x), y: Math.floor(p.y) };
        canvas.setPointerCapture(e.pointerId);
        useSessionStore
          .getState()
          .setStatusMessage(
            `Magnetic lasso · ${combineModeLabel(combineMode.current)} · drag · Enter close`,
          );
      })();
    };

    const onMove = (e: PointerEvent): void => {
      if (!painting.current || !last.current || !rgba.current) return;
      const p = map(e);
      if (!p) return;
      const spacing = 4;
      const x0 = last.current.x;
      const y0 = last.current.y;
      const dx = p.x - x0;
      const dy = p.y - y0;
      const dist = Math.hypot(dx, dy);
      if (dist < 1e-6) return;
      let acc = residual.current;
      let traveled = 0;
      const ux = dx / dist;
      const uy = dy / dist;
      while (acc + spacing <= dist) {
        acc += spacing;
        traveled = acc;
        const toward = {
          x: x0 + ux * traveled,
          y: y0 + uy * traveled,
        };
        pushSnap(last.current, toward);
        const n = pts.current.length;
        if (n >= 2) {
          last.current = {
            x: pts.current[n - 2]!,
            y: pts.current[n - 1]!,
          };
        }
      }
      residual.current = dist - traveled;
    };

    const onUp = (e: PointerEvent): void => {
      if (!painting.current) return;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        /* */
      }
      // Keep path open until Enter (allows multi-segment drag).
      useSessionStore
        .getState()
        .setStatusMessage(
          `Magnetic lasso · ${pts.current.length / 2} pts · Enter to close · Esc cancel`,
        );
    };

    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Enter') {
        e.preventDefault();
        close();
      }
      if (e.key === 'Escape') {
        pts.current = [];
        painting.current = false;
        last.current = null;
        useSessionStore.getState().setStatusMessage('Magnetic lasso cancelled');
      }
    };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    window.addEventListener('keydown', onKey);
    return () => {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      window.removeEventListener('keydown', onKey);
    };
  }, [tool, width, height, zoom, panX, panY]);
}
