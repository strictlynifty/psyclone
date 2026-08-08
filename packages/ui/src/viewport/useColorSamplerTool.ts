/**
 * Colour Sampler tool — click places a pin (max 10) for Info panel (**P3**).
 * Alt-click removes nearest pin within hit radius.
 */

import { useEffect } from 'react';

import { useSessionStore } from '@psyclone/ui-state';

import {
  addColorSampler,
  listColorSamplers,
  MAX_COLOR_SAMPLERS,
  removeColorSampler,
} from '../color/colorSamplers.js';
import {
  coreSamplePixel,
  isCorePaintAvailable,
} from './corePaint.js';
import { fitDocumentScale } from './paintSurface.js';

const HIT_PX = 12;

export function useColorSamplerTool(): void {
  const tool = useSessionStore((s) => s.activeToolId);
  const width = useSessionStore((s) => s.document.width);
  const height = useSessionStore((s) => s.document.height);
  const zoom = useSessionStore((s) => s.view.zoom);
  const panX = useSessionStore((s) => s.view.panX);
  const panY = useSessionStore((s) => s.view.panY);

  useEffect(() => {
    if (tool !== 'colorSampler') return;
    const canvas = document.querySelector<HTMLCanvasElement>(
      '[data-testid="document-canvas"]',
    );
    if (!canvas) return;

    const map = (e: PointerEvent): { x: number; y: number; scale: number } | null => {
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
      return { x, y, scale };
    };

    const onDown = (e: PointerEvent): void => {
      if (!isCorePaintAvailable()) {
        useSessionStore.getState().setStatusMessage('Colour Sampler needs core');
        return;
      }
      const p = map(e);
      if (!p) return;
      e.preventDefault();

      // Alt: remove nearest sampler within hit radius (doc px).
      if (e.altKey) {
        const pins = listColorSamplers();
        const hitDoc = HIT_PX / Math.max(p.scale, 1e-6);
        let best: { id: string; d: number } | null = null;
        for (const s of pins) {
          const d = Math.hypot(s.x - p.x, s.y - p.y);
          if (d <= hitDoc && (!best || d < best.d)) best = { id: s.id, d };
        }
        if (best) {
          removeColorSampler(best.id);
          useSessionStore
            .getState()
            .setStatusMessage(
              `Removed Colour Sampler · ${listColorSamplers().length}/${MAX_COLOR_SAMPLERS}`,
            );
        } else {
          useSessionStore
            .getState()
            .setStatusMessage('No sampler near click (Alt removes)');
        }
        return;
      }

      void coreSamplePixel(p.x, p.y).then((rgba) => {
        if (!rgba) {
          useSessionStore.getState().setStatusMessage('Sample failed');
          return;
        }
        addColorSampler(p.x, p.y, [rgba[0], rgba[1], rgba[2], rgba[3]]);
        const n = listColorSamplers().length;
        useSessionStore
          .getState()
          .setStatusMessage(
            `Colour Sampler #${n}/${MAX_COLOR_SAMPLERS} @ (${Math.floor(p.x)},${Math.floor(p.y)})`,
          );
      });
    };

    canvas.style.cursor = 'crosshair';
    canvas.addEventListener('pointerdown', onDown);
    useSessionStore
      .getState()
      .setStatusMessage(
        `Colour Sampler: click place · Alt remove · max ${MAX_COLOR_SAMPLERS}`,
      );
    return () => {
      canvas.style.cursor = '';
      canvas.removeEventListener('pointerdown', onDown);
    };
  }, [tool, width, height, zoom, panX, panY]);
}
