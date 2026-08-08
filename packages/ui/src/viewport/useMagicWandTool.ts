/**
 * Magic wand — click → MagicWandSelect on active layer; bounds → session selection.
 * Shift=add · Alt=subtract · Shift+Alt=intersect (`06` §3.3).
 */

import { useEffect } from 'react';

import { useSessionStore } from '@psyclone/ui-state';

import {
  coreMagicWand,
  coreSelectionBounds,
  isCorePaintAvailable,
} from './corePaint.js';
import { fitDocumentScale } from './paintSurface.js';
import { wandSampleSize, wandSettings } from './wandSettings.js';
import { sampleScopeSettings } from './sampleScope.js';
import {
  combineModeFromModifiers,
  combineModeLabel,
} from '../layers/selectionCombine.js';

export function useMagicWandTool(): void {
  const tool = useSessionStore((s) => s.activeToolId);
  const activeLayerId = useSessionStore((s) => s.document.activeLayerId);
  const width = useSessionStore((s) => s.document.width);
  const height = useSessionStore((s) => s.document.height);
  const zoom = useSessionStore((s) => s.view.zoom);
  const panX = useSessionStore((s) => s.view.panX);
  const panY = useSessionStore((s) => s.view.panY);

  useEffect(() => {
    if (tool !== 'wand') return;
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
      if (!activeLayerId || !isCorePaintAvailable()) {
        useSessionStore.getState().setStatusMessage('Wand needs core + active layer');
        return;
      }
      const p = map(e);
      if (!p) return;
      e.preventDefault();
      const tol = useSessionStore.getState().bucket.tolerance;
      const contiguous = wandSettings.contiguous;
      const sampleAll = sampleScopeSettings.sampleAllLayers;
      const antiAlias = wandSettings.antiAlias;
      const sampleSize = wandSampleSize();
      const mode = combineModeFromModifiers(e.shiftKey, e.altKey);
      void coreMagicWand(
        activeLayerId,
        Math.floor(p.x),
        Math.floor(p.y),
        tol,
        contiguous,
        mode,
        sampleAll,
        antiAlias,
        sampleSize,
      ).then(async (ok) => {
        if (!ok) {
          useSessionStore.getState().setStatusMessage('Magic wand failed');
          return;
        }
        const bounds = await coreSelectionBounds();
        if (bounds?.has && bounds.bounds) {
          useSessionStore.getState().setSelection(bounds.bounds);
          useSessionStore
            .getState()
            .setStatusMessage(
              `Wand ${bounds.bounds.width}×${bounds.bounds.height} @ (${bounds.bounds.x},${bounds.bounds.y}) · ${combineModeLabel(mode)} · ${contiguous ? 'contiguous' : 'global'}${sampleAll ? ' · all layers' : ''}${antiAlias ? ' · AA' : ''} · ${sampleSize}×${sampleSize}`,
            );
        } else {
          useSessionStore.getState().setSelection(null);
          useSessionStore.getState().setStatusMessage('Wand: empty selection');
        }
      });
    };

    canvas.style.cursor = 'cell';
    canvas.addEventListener('pointerdown', onDown);
    useSessionStore
      .getState()
      .setStatusMessage(
        'Wand: click · Shift add · Alt subtract · Shift+Alt intersect',
      );
    return () => {
      canvas.style.cursor = '';
      canvas.removeEventListener('pointerdown', onDown);
    };
  }, [tool, activeLayerId, width, height, zoom, panX, panY]);
}
