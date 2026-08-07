/**
 * Marching ants host — **P2-16**.
 * Polls SelectionContour when session.selection changes; animates on rAF.
 * Imperative overlay on document canvas (Rule 2).
 */

import { useEffect, useRef } from 'react';

import { useSessionStore } from '@psyclone/ui-state';

import { coreSelectionContour, isCorePaintAvailable } from './corePaint.js';
import { drawAnts, type AntSegment } from './overlay/ants.js';
import { fitDocumentScale } from './paintSurface.js';

export function useMarchingAnts(): void {
  const selection = useSessionStore((s) => s.selection);
  const width = useSessionStore((s) => s.document.width);
  const height = useSessionStore((s) => s.document.height);
  const zoom = useSessionStore((s) => s.view.zoom);
  const panX = useSessionStore((s) => s.view.panX);
  const panY = useSessionStore((s) => s.view.panY);
  const segsRef = useRef<AntSegment[]>([]);
  const phaseRef = useRef(0);
  const revRef = useRef(0);

  // Refresh contour when selection / doc geometry changes.
  useEffect(() => {
    if (!selection || !isCorePaintAvailable()) {
      segsRef.current = [];
      return;
    }
    let cancelled = false;
    const gen = ++revRef.current;
    void coreSelectionContour().then((r) => {
      if (cancelled || gen !== revRef.current) return;
      if (!r || r.emptyWarning || r.segments.length < 4) {
        segsRef.current = [];
        if (r?.emptyWarning) {
          useSessionStore
            .getState()
            .setStatusMessage('Selection: no pixels ≥50% (ants skipped)');
        }
        return;
      }
      const flat = r.segments;
      const segs: AntSegment[] = [];
      for (let i = 0; i + 3 < flat.length; i += 4) {
        segs.push({
          x0: flat[i]!,
          y0: flat[i + 1]!,
          x1: flat[i + 2]!,
          y1: flat[i + 3]!,
        });
      }
      segsRef.current = segs;
    });
    return () => {
      cancelled = true;
    };
  }, [selection, width, height]);

  // Animate.
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const tick = (now: number): void => {
      raf = requestAnimationFrame(tick);
      const canvas = document.querySelector<HTMLCanvasElement>(
        '[data-testid="document-canvas"]',
      );
      if (!canvas || segsRef.current.length === 0) return;
      const dt = now - last;
      last = now;
      phaseRef.current = (phaseRef.current + dt * 0.04) % 16;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const dpr = window.devicePixelRatio || 1;
      const { scale, ox, oy } = fitDocumentScale(
        canvas.width / dpr,
        canvas.height / dpr,
        width,
        height,
        zoom,
        24,
        panX,
        panY,
      );
      // Map document segs → CSS px on canvas (then drawAnts applies dpr).
      const viewSegs = segsRef.current.map((s) => ({
        x0: ox + s.x0 * scale,
        y0: oy + s.y0 * scale,
        x1: ox + s.x1 * scale,
        y1: oy + s.y1 * scale,
      }));
      // Soft re-present not required — ants drawn on top of existing frame.
      drawAnts(ctx, viewSegs, phaseRef.current, dpr);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
    };
  }, [width, height, zoom, panX, panY, selection]);
}
