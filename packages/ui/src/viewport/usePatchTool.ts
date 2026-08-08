/**
 * Interactive Patch tool (**P3-22**, `06` §4.4 Normal ≈ heal over selection).
 *
 * Requires an active selection. Drag from the selection to the source region;
 * on pointerup, commits `PatchSelection` with heal/sample-all/feather from options.
 * React owns no pixels — only gesture + status.
 */

import { useEffect, useRef } from 'react';

import { useSessionStore } from '@psyclone/ui-state';

import {
  coreDocumentHasPixels,
  coreFlattenToCanvas,
  corePatchSelection,
  isCorePaintAvailable,
} from './corePaint.js';
import { fitDocumentScale } from './paintSurface.js';
import {
  getPatchDiffusion,
  getPatchFeather,
  getPatchHeal,
  getPatchMode,
  getPatchSampleAll,
  getPatchTransparent,
  getPatchUsePattern,
  patchOffsetFromDrag,
  patchStatusLabel,
} from './patchTool.js';

export function usePatchTool(): void {
  const tool = useSessionStore((s) => s.activeToolId);
  const activeLayerId = useSessionStore((s) => s.document.activeLayerId);
  const selection = useSessionStore((s) => s.selection);
  const width = useSessionStore((s) => s.document.width);
  const height = useSessionStore((s) => s.document.height);
  const zoom = useSessionStore((s) => s.view.zoom);
  const panX = useSessionStore((s) => s.view.panX);
  const panY = useSessionStore((s) => s.view.panY);

  const dragging = useRef(false);
  const dragEnd = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (tool !== 'patch') return;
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

    /** Rubber-band source rect + link line on ants overlay. */
    const paintOverlay = (): void => {
      const sel = useSessionStore.getState().selection;
      const end = dragEnd.current;
      const ov = document.getElementById(
        'psy-ants-overlay',
      ) as HTMLCanvasElement | null;
      if (!ov || !sel || !end || !dragging.current) return;
      const ctx = ov.getContext('2d');
      if (!ctx) return;
      const dpr = window.devicePixelRatio || 1;
      const { scale, ox, oy } = fitDocumentScale(
        ov.width / dpr,
        ov.height / dpr,
        width,
        height,
        zoom,
        24,
        panX,
        panY,
      );
      const sx = ox + end.x * scale;
      const sy = oy + end.y * scale;
      const dx = ox + sel.x * scale;
      const dy = oy + sel.y * scale;
      const sw = sel.width * scale;
      const sh = sel.height * scale;
      ctx.save();
      ctx.strokeStyle = 'rgba(0, 230, 255, 0.95)';
      ctx.lineWidth = 1.5 * dpr;
      ctx.setLineDash([4 * dpr, 3 * dpr]);
      // Source preview rect at drag end (same size as selection).
      ctx.strokeRect(sx, sy, sw, sh);
      ctx.beginPath();
      ctx.moveTo(dx + sw / 2, dy + sh / 2);
      ctx.lineTo(sx + sw / 2, sy + sh / 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(sx + sw / 2, sy + sh / 2, 5 * dpr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    };

    let raf = 0;
    const tick = (): void => {
      raf = requestAnimationFrame(tick);
      if (dragging.current) paintOverlay();
    };
    raf = requestAnimationFrame(tick);

    const onDown = (e: PointerEvent): void => {
      if (e.button !== 0) return;
      const sel = useSessionStore.getState().selection;
      if (!sel || sel.width < 1 || sel.height < 1) {
        useSessionStore
          .getState()
          .setStatusMessage('Patch: make a selection first');
        return;
      }
      if (!isCorePaintAvailable() || !activeLayerId) {
        useSessionStore
          .getState()
          .setStatusMessage('Patch: core paint not ready');
        return;
      }
      const p = map(e);
      if (!p) return;
      dragging.current = true;
      dragEnd.current = p;
      canvas.setPointerCapture(e.pointerId);
      useSessionStore
        .getState()
        .setStatusMessage('Patch: drag to source, release to commit');
      e.preventDefault();
    };

    const onMove = (e: PointerEvent): void => {
      if (!dragging.current) return;
      const p = map(e);
      if (!p) return;
      dragEnd.current = p;
    };

    const onUp = (e: PointerEvent): void => {
      if (!dragging.current) return;
      dragging.current = false;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        /* not captured */
      }
      const sel = useSessionStore.getState().selection;
      const end = dragEnd.current;
      dragEnd.current = null;
      if (!sel || !end || !activeLayerId) return;
      const { offX, offY } = patchOffsetFromDrag(
        { x: sel.x, y: sel.y },
        end,
      );
      const heal = getPatchHeal();
      const sampleAll = getPatchSampleAll();
      const feather = getPatchFeather();
      const destination = getPatchMode() === 'destination';
      const diffusion = getPatchDiffusion();
      const transparent = getPatchTransparent();
      const usePat = getPatchUsePattern();
      void (async () => {
        let patternId = '';
        if (usePat) {
          const {
            resolveFillPatternId,
            getPatternPixels,
            listPatterns,
          } = await import('../patterns/patternStore.js');
          const {
            coreDefinePaintPattern,
            isCorePaintAvailable,
          } = await import('./corePaint.js');
          const pid = resolveFillPatternId();
          if (!pid || !isCorePaintAvailable()) {
            useSessionStore
              .getState()
              .setStatusMessage('Patch Use Pattern: define a pattern first');
            return;
          }
          const px = getPatternPixels(pid);
          const meta = listPatterns().find((p) => p.id === pid);
          if (px && meta) {
            await coreDefinePaintPattern(
              pid,
              meta.name,
              meta.width,
              meta.height,
              px,
            );
          }
          patternId = pid;
        }
        const ok = await corePatchSelection(
          activeLayerId,
          offX,
          offY,
          feather,
          heal,
          sampleAll,
          destination,
          diffusion,
          transparent,
          usePat,
          patternId,
        );
        present();
        useSessionStore.getState().setStatusMessage(
          ok
            ? patchStatusLabel(offX, offY, heal, sampleAll, destination)
            : 'Patch failed — need selection in core (draw marquee first)',
        );
        if (ok) useSessionStore.getState().markDirty();
      });
    };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    return () => {
      cancelAnimationFrame(raf);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      dragging.current = false;
      dragEnd.current = null;
    };
  }, [tool, activeLayerId, selection, width, height, zoom, panX, panY]);
}
