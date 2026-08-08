/**
 * Eyedropper — sample composite colour into session.foregroundHex.
 * Click document → FlattenRgba 1×1 ROI → FG colour.
 */

import { useEffect } from 'react';

import { useSessionStore } from '@psyclone/ui-state';

import { coreSamplePixel, isCorePaintAvailable } from './corePaint.js';
import { fitDocumentScale } from './paintSurface.js';
import { pushRecentColor } from '../color/recentColors.js';

function toHex(r: number, g: number, b: number): string {
  const h = (n: number) => n.toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

export function useEyedropperTool(): void {
  const tool = useSessionStore((s) => s.activeToolId);
  const width = useSessionStore((s) => s.document.width);
  const height = useSessionStore((s) => s.document.height);
  const zoom = useSessionStore((s) => s.view.zoom);
  const panX = useSessionStore((s) => s.view.panX);
  const panY = useSessionStore((s) => s.view.panY);

  useEffect(() => {
    if (tool !== 'eyedropper') return;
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
      const x = (e.clientX - rect.left - ox) / scale;
      const y = (e.clientY - rect.top - oy) / scale;
      if (x < 0 || y < 0 || x >= width || y >= height) return null;
      return { x, y };
    };

    const onDown = (e: PointerEvent): void => {
      if (!isCorePaintAvailable()) {
        useSessionStore.getState().setStatusMessage('Eyedropper needs core');
        return;
      }
      const p = map(e);
      if (!p) return;
      e.preventDefault();
      // Alt/⌥-click samples into background (PS convention).
      const toBg = e.altKey;
      void coreSamplePixel(p.x, p.y).then((rgba) => {
        if (!rgba) {
          useSessionStore.getState().setStatusMessage('Sample failed');
          return;
        }
        const hex = toHex(rgba[0], rgba[1], rgba[2]);
        const st = useSessionStore.getState();
        if (toBg) st.setBackgroundHex(hex);
        else {
          st.setForegroundHex(hex);
          pushRecentColor(hex);
        }
        st.setStatusMessage(
          `Sampled ${toBg ? 'BG' : 'FG'} ${hex} @ (${Math.floor(p.x)},${Math.floor(p.y)})`,
        );
      });
    };

    canvas.style.cursor = 'crosshair';
    canvas.addEventListener('pointerdown', onDown);
    return () => {
      canvas.style.cursor = '';
      canvas.removeEventListener('pointerdown', onDown);
    };
  }, [tool, width, height, zoom, panX, panY]);
}
