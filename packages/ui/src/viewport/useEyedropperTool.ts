/**
 * Eyedropper — sample composite colour into session.foregroundHex.
 * Click document → FlattenRgba ROI (sample size) → average opaque RGB → FG/BG.
 */

import { useEffect } from 'react';

import { useSessionStore } from '@psyclone/ui-state';

import {
  coreSampleAverage,
  coreSamplePixel,
  isCorePaintAvailable,
} from './corePaint.js';
import { fitDocumentScale } from './paintSurface.js';
import { pushRecentColor } from '../color/recentColors.js';
import { sampleRoi } from '../color/sampleAverage.js';
import { eyedropperSettings } from './eyedropperSettings.js';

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
      // Shift+click places a Colour Sampler pin (Info panel) — **P3**.
      // Alt/⌥-click samples into background (PS convention).
      const placeSampler = e.shiftKey;
      const toBg = e.altKey && !placeSampler;
      const size = eyedropperSettings.sampleSize;
      void (async () => {
        let rgba4: [number, number, number, number] | null = null;
        let rgb: [number, number, number] | null = null;
        if (size <= 1) {
          const rgba = await coreSamplePixel(p.x, p.y);
          if (rgba) {
            rgba4 = [rgba[0], rgba[1], rgba[2], rgba[3]];
            rgb = [rgba[0], rgba[1], rgba[2]];
          }
        } else {
          const roi = sampleRoi(p.x, p.y, size, width, height);
          rgb = await coreSampleAverage(roi);
          if (rgb) rgba4 = [rgb[0], rgb[1], rgb[2], 255];
        }
        if (!rgb || !rgba4) {
          useSessionStore.getState().setStatusMessage('Sample failed');
          return;
        }
        const hex = toHex(rgb[0], rgb[1], rgb[2]);
        const st = useSessionStore.getState();
        if (placeSampler) {
          const { addColorSampler, listColorSamplers, MAX_COLOR_SAMPLERS } =
            await import('../color/colorSamplers.js');
          addColorSampler(p.x, p.y, rgba4);
          const n = listColorSamplers().length;
          st.setStatusMessage(
            `Colour Sampler #${n}/${MAX_COLOR_SAMPLERS} ${hex} @ (${Math.floor(p.x)},${Math.floor(p.y)})`,
          );
          return;
        }
        if (toBg) st.setBackgroundHex(hex);
        else {
          st.setForegroundHex(hex);
          pushRecentColor(hex);
        }
        st.setStatusMessage(
          `Sampled ${toBg ? 'BG' : 'FG'} ${hex} · ${size}×${size} @ (${Math.floor(p.x)},${Math.floor(p.y)})`,
        );
      })();
    };

    canvas.style.cursor = 'crosshair';
    canvas.addEventListener('pointerdown', onDown);
    useSessionStore
      .getState()
      .setStatusMessage(
        `Eyedropper: click FG · Alt BG · Shift = sampler · ${eyedropperSettings.sampleSize}×${eyedropperSettings.sampleSize}`,
      );
    return () => {
      canvas.style.cursor = '';
      canvas.removeEventListener('pointerdown', onDown);
    };
  }, [tool, width, height, zoom, panX, panY]);
}
