/**
 * UI bridge for `@psyclone/scripting` — **P6-05**.
 * Maps allow-listed script commands onto session + best-effort core/UI ops.
 * No arbitrary eval; no React pixels (Rule 2).
 */

import { useSessionStore } from '@psyclone/ui-state';

import type { CommandHandler } from '@psyclone/scripting';

/**
 * Build a ScriptHost handler bound to the live session.
 * Unknown allow-listed commands log and no-op when no paint host is required.
 */
export function createUiScriptHandler(): CommandHandler {
  return async (commandId, params) => {
    const st = useSessionStore.getState();
    const d = st.document;
    const str = (k: string): string => String(params[k] ?? '');
    const num = (k: string, fallback = 0): number => {
      const v = Number(params[k]);
      return Number.isFinite(v) ? v : fallback;
    };
    const bool = (k: string): boolean => Boolean(params[k]);

    switch (commandId) {
      case 'setLayerOpacity': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('setLayerOpacity: layerId required');
        const opacity = Math.max(0, Math.min(255, Math.round(num('opacity', 255))));
        st.setLayerOpacity(id, opacity);
        let coreRecorded = false;
        try {
          const { coreSetLayerBlend, isCorePaintAvailable } = await import(
            '../viewport/corePaint.js'
          );
          if (isCorePaintAvailable()) {
            // coreSetLayerBlend records when Record is on.
            coreRecorded = await coreSetLayerBlend(id, { opacity });
          }
        } catch {
          /* core optional */
        }
        if (!coreRecorded) {
          try {
            const { isActionsRecording, recordActionStep } = await import(
              '../panels/actions/actionsSession.js'
            );
            if (isActionsRecording()) {
              recordActionStep('setLayerOpacity', `Opacity ${opacity}`, {
                layerId: id,
                opacity,
              });
            }
          } catch {
            /* optional */
          }
        }
        return;
      }
      case 'setLayerFillOpacity': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('setLayerFillOpacity: layerId required');
        const fillOpacity = Math.max(
          0,
          Math.min(255, Math.round(num('fillOpacity', 255))),
        );
        st.setLayerFillOpacity(id, fillOpacity);
        let coreRecorded = false;
        try {
          const { coreSetLayerBlend, isCorePaintAvailable } = await import(
            '../viewport/corePaint.js'
          );
          if (isCorePaintAvailable()) {
            coreRecorded = await coreSetLayerBlend(id, { fillOpacity });
          }
        } catch {
          /* core optional */
        }
        if (!coreRecorded) {
          try {
            const { isActionsRecording, recordActionStep } = await import(
              '../panels/actions/actionsSession.js'
            );
            if (isActionsRecording()) {
              recordActionStep(
                'setLayerFillOpacity',
                `Fill opacity ${fillOpacity}`,
                {
                  layerId: id,
                  fillOpacity,
                },
              );
            }
          } catch {
            /* optional */
          }
        }
        return;
      }
      case 'setLayerClipping': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('setLayerClipping: layerId required');
        const clipping =
          params.clipping === undefined ? true : Boolean(params.clipping);
        st.setLayerClipping(id, clipping);
        let coreRecorded = false;
        try {
          const { coreSetLayerBlend, isCorePaintAvailable } = await import(
            '../viewport/corePaint.js'
          );
          if (isCorePaintAvailable()) {
            coreRecorded = await coreSetLayerBlend(id, { clipping });
          }
        } catch {
          /* core optional */
        }
        if (!coreRecorded) {
          try {
            const { isActionsRecording, recordActionStep } = await import(
              '../panels/actions/actionsSession.js'
            );
            if (isActionsRecording()) {
              recordActionStep(
                'setLayerClipping',
                clipping ? 'Clip to layer below' : 'Unclip from below',
                { layerId: id, clipping },
              );
            }
          } catch {
            /* optional */
          }
        }
        return;
      }
      case 'setLayerMaskParams': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('setLayerMaskParams: layerId required');
        const density =
          params.density === undefined
            ? undefined
            : Math.max(0, Math.min(255, Math.round(num('density', 255))));
        const feather =
          params.feather === undefined ? undefined : num('feather', 0);
        if (density !== undefined || feather !== undefined) {
          st.setLayerMaskMeta(id, {
            hasLayerMask: true,
            maskDensity: density ?? st.document.layers[id]?.maskDensity ?? 255,
            maskFeather: feather ?? st.document.layers[id]?.maskFeather ?? 0,
          });
        }
        let coreRecorded = false;
        try {
          const { coreSetLayerMaskParams, isCorePaintAvailable } = await import(
            '../viewport/corePaint.js'
          );
          if (isCorePaintAvailable()) {
            coreRecorded = await coreSetLayerMaskParams(id, {
              density,
              feather,
            });
          }
        } catch {
          /* core optional */
        }
        if (!coreRecorded) {
          try {
            const { isActionsRecording, recordActionStep } = await import(
              '../panels/actions/actionsSession.js'
            );
            if (isActionsRecording()) {
              const p: Record<string, unknown> = { layerId: id };
              if (density !== undefined) p.density = density;
              if (feather !== undefined) p.feather = feather;
              recordActionStep(
                'setLayerMaskParams',
                `Mask density/feather ${density ?? '—'} / ${feather ?? '—'}`,
                p,
              );
            }
          } catch {
            /* optional */
          }
        }
        return;
      }
      case 'setLayerVisible': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('setLayerVisible: layerId required');
        const visible =
          params.visible === undefined ? true : Boolean(params.visible);
        st.setLayerVisible(id, visible);
        let coreRecorded = false;
        try {
          const { coreSetLayerVisible, isCorePaintAvailable } = await import(
            '../viewport/corePaint.js'
          );
          if (isCorePaintAvailable()) {
            coreRecorded = await coreSetLayerVisible(id, visible);
          }
        } catch {
          /* core optional */
        }
        if (!coreRecorded) {
          try {
            const { isActionsRecording, recordActionStep } = await import(
              '../panels/actions/actionsSession.js'
            );
            if (isActionsRecording()) {
              recordActionStep('setLayerVisible', `Visible ${visible}`, {
                layerId: id,
                visible,
              });
            }
          } catch {
            /* optional */
          }
        }
        return;
      }
      case 'setLayerName': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('setLayerName: layerId required');
        const name = str('name') || 'Layer';
        st.renameLayer(id, name);
        try {
          const { isActionsRecording, recordActionStep } = await import(
            '../panels/actions/actionsSession.js'
          );
          if (isActionsRecording()) {
            recordActionStep('setLayerName', `Rename “${name}”`, {
              layerId: id,
              name,
            });
          }
        } catch {
          /* optional */
        }
        return;
      }
      case 'setBlendMode': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('setBlendMode: layerId required');
        const mode = (str('blendMode') || 'norm').padEnd(4, ' ').slice(0, 4);
        const L = st.document.layers[id];
        if (!L) throw new Error('setBlendMode: missing layer');
        const doc = st.document;
        st.setDocument({
          ...doc,
          layers: {
            ...doc.layers,
            [id]: { ...L, blendMode: mode },
          },
          revision: doc.revision + 1,
          dirty: true,
        });
        let coreRecorded = false;
        try {
          const { coreSetLayerBlend, isCorePaintAvailable } = await import(
            '../viewport/corePaint.js'
          );
          if (isCorePaintAvailable()) {
            coreRecorded = await coreSetLayerBlend(id, { blendMode: mode });
          }
        } catch {
          /* optional */
        }
        if (!coreRecorded) {
          try {
            const { isActionsRecording, recordActionStep } = await import(
              '../panels/actions/actionsSession.js'
            );
            if (isActionsRecording()) {
              recordActionStep('setBlendMode', `Blend ${mode}`, {
                layerId: id,
                blendMode: mode,
              });
            }
          } catch {
            /* optional */
          }
        }
        return;
      }
      case 'reorderLayer': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('reorderLayer: layerId required');
        const towardTop =
          params.towardTop === undefined ? true : Boolean(params.towardTop);
        st.reorderLayer(id, towardTop);
        let coreRecorded = false;
        try {
          const { coreReorderLayer, isCorePaintAvailable } = await import(
            '../viewport/corePaint.js'
          );
          if (isCorePaintAvailable()) {
            coreRecorded = await coreReorderLayer(id, towardTop);
          }
        } catch {
          /* optional */
        }
        if (!coreRecorded) {
          try {
            const { isActionsRecording, recordActionStep } = await import(
              '../panels/actions/actionsSession.js'
            );
            if (isActionsRecording()) {
              recordActionStep(
                'reorderLayer',
                towardTop ? 'Bring layer forward' : 'Send layer backward',
                { layerId: id, towardTop },
              );
            }
          } catch {
            /* optional */
          }
        }
        return;
      }
      case 'setLayerLocked': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('setLayerLocked: layerId required');
        const locked =
          params.locked === undefined ? true : Boolean(params.locked);
        st.setLayerLocked(id, locked);
        try {
          const { isActionsRecording, recordActionStep } = await import(
            '../panels/actions/actionsSession.js'
          );
          if (isActionsRecording()) {
            recordActionStep(
              'setLayerLocked',
              locked ? 'Lock layer' : 'Unlock layer',
              { layerId: id, locked },
            );
          }
        } catch {
          /* optional */
        }
        return;
      }
      case 'translateLayer': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('translateLayer: layerId required');
        const dx = Math.round(num('dx', 0));
        const dy = Math.round(num('dy', 0));
        if (dx === 0 && dy === 0) return;
        const {
          coreTranslateLayer,
          isCorePaintAvailable,
          coreFlattenToCanvas,
        } = await import('../viewport/corePaint.js');
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script translateLayer: core not ready');
          return;
        }
        const ok = await coreTranslateLayer(id, dx, dy);
        if (!ok) throw new Error('script translateLayer failed');
        const doc = useSessionStore.getState().document;
        const canvas = document.querySelector<HTMLCanvasElement>(
          '[data-testid="document-canvas"]',
        );
        if (canvas) {
          const v = useSessionStore.getState().view;
          await coreFlattenToCanvas(
            canvas,
            doc.width,
            doc.height,
            v.zoom,
            v.panX,
            v.panY,
          );
        }
        st.markDirty();
        return;
      }
      case 'setLayerColorLabel': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('setLayerColorLabel: layerId required');
        const colorLabel = Math.max(
          0,
          Math.min(7, Math.round(num('colorLabel', 0))),
        );
        st.setLayerColorLabel(id, colorLabel);
        try {
          const { isActionsRecording, recordActionStep } = await import(
            '../panels/actions/actionsSession.js'
          );
          if (isActionsRecording()) {
            recordActionStep(
              'setLayerColorLabel',
              `Colour label ${colorLabel}`,
              { layerId: id, colorLabel },
            );
          }
        } catch {
          /* optional */
        }
        return;
      }
      case 'newLayer': {
        const name = str('name') || `Layer ${d.roots.length}`;
        const previewColor = str('previewColor') || '#888888';
        const fixedId = str('layerId') || undefined;
        if (fixedId && st.document.layers[fixedId]) {
          st.setActiveLayer(fixedId);
        } else if (fixedId) {
          st.setDocument({
            ...st.document,
            roots: [...st.document.roots, fixedId],
            layers: {
              ...st.document.layers,
              [fixedId]: {
                id: fixedId,
                name,
                visible: true,
                locked: false,
                kind: 'pixel',
                opacity: 255,
                blendMode: 'norm',
                clipping: false,
                parent: null,
                colorLabel: 0,
                previewColor,
              },
            },
            activeLayerId: fixedId,
            revision: st.document.revision + 1,
            dirty: true,
          });
        } else {
          st.addLayer(name, previewColor);
        }
        const id = useSessionStore.getState().document.activeLayerId;
        if (id) {
          try {
            const { coreEnsureLayer, isCorePaintAvailable } = await import(
              '../viewport/corePaint.js'
            );
            if (isCorePaintAvailable()) {
              await coreEnsureLayer(id, false);
            }
          } catch {
            /* optional */
          }
          try {
            const { isActionsRecording, recordActionStep } = await import(
              '../panels/actions/actionsSession.js'
            );
            if (isActionsRecording()) {
              recordActionStep('newLayer', `New Layer “${name}”`, {
                layerId: id,
                name,
                previewColor,
              });
            }
          } catch {
            /* optional */
          }
        }
        return;
      }
      case 'newGroup': {
        const name = str('name') || 'Group';
        const fixedId = str('groupId') || str('layerId') || undefined;
        if (fixedId && st.document.layers[fixedId]) {
          st.setActiveLayer(fixedId);
        } else if (fixedId) {
          st.setDocument({
            ...st.document,
            roots: [...st.document.roots, fixedId],
            layers: {
              ...st.document.layers,
              [fixedId]: {
                id: fixedId,
                name,
                visible: true,
                locked: false,
                kind: 'group',
                opacity: 255,
                blendMode: 'pass',
                clipping: false,
                parent: null,
                colorLabel: 0,
                children: [],
              },
            },
            activeLayerId: fixedId,
            revision: st.document.revision + 1,
            dirty: true,
          });
        } else {
          st.addGroup(name);
        }
        try {
          const { isActionsRecording, recordActionStep } = await import(
            '../panels/actions/actionsSession.js'
          );
          const id = useSessionStore.getState().document.activeLayerId;
          if (isActionsRecording() && id) {
            recordActionStep('newGroup', `New Group “${name}”`, {
              groupId: id,
              name,
            });
          }
        } catch {
          /* optional */
        }
        return;
      }
      case 'fillLayer': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('fillLayer: layerId required');
        const r = Math.round(num('r', 0)) & 255;
        const g = Math.round(num('g', 0)) & 255;
        const b = Math.round(num('b', 0)) & 255;
        const a = Math.round(num('a', 255)) & 255;
        const {
          coreFillLayer,
          isCorePaintAvailable,
          coreFlattenToCanvas,
        } = await import('../viewport/corePaint.js');
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script fillLayer: core not ready');
          return;
        }
        const ok = await coreFillLayer(id, r, g, b, a);
        if (!ok) throw new Error('script fillLayer failed');
        const doc = useSessionStore.getState().document;
        const canvas = document.querySelector<HTMLCanvasElement>(
          '[data-testid="document-canvas"]',
        );
        if (canvas) {
          const v = useSessionStore.getState().view;
          await coreFlattenToCanvas(
            canvas,
            doc.width,
            doc.height,
            v.zoom,
            v.panX,
            v.panY,
          );
        }
        st.markDirty();
        return;
      }
      case 'floodFill': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('floodFill: layerId required');
        const x = Math.floor(num('x', 0));
        const y = Math.floor(num('y', 0));
        const r = Math.round(num('r', 0)) & 255;
        const g = Math.round(num('g', 0)) & 255;
        const b = Math.round(num('b', 0)) & 255;
        const a = Math.round(num('a', 255)) & 255;
        const tolerance = Math.round(num('tolerance', 32));
        const contiguous =
          params.contiguous === undefined ? true : Boolean(params.contiguous);
        const sampleAllLayers = Boolean(params.sampleAllLayers);
        const sampleSize = Math.round(num('sampleSize', 1));
        const {
          coreFloodFill,
          isCorePaintAvailable,
          coreFlattenToCanvas,
        } = await import('../viewport/corePaint.js');
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script floodFill: core not ready');
          return;
        }
        const ok = await coreFloodFill(
          id,
          x,
          y,
          r,
          g,
          b,
          a,
          tolerance,
          contiguous,
          sampleAllLayers,
          sampleSize,
        );
        if (!ok) throw new Error('script floodFill failed');
        const doc = useSessionStore.getState().document;
        const canvas = document.querySelector<HTMLCanvasElement>(
          '[data-testid="document-canvas"]',
        );
        if (canvas) {
          const v = useSessionStore.getState().view;
          await coreFlattenToCanvas(
            canvas,
            doc.width,
            doc.height,
            v.zoom,
            v.panX,
            v.panY,
          );
        }
        st.markDirty();
        return;
      }
      case 'cropDocument': {
        const x = Math.floor(num('x', 0));
        const y = Math.floor(num('y', 0));
        const width = Math.max(1, Math.floor(num('width', d.width)));
        const height = Math.max(1, Math.floor(num('height', d.height)));
        const {
          coreCropWorkspace,
          isCorePaintAvailable,
          coreFlattenToCanvas,
        } = await import('../viewport/corePaint.js');
        if (isCorePaintAvailable()) {
          const ok = await coreCropWorkspace(x, y, width, height);
          if (!ok) throw new Error('script cropDocument failed');
        }
        st.setDocument({
          ...useSessionStore.getState().document,
          width,
          height,
          revision: useSessionStore.getState().document.revision + 1,
          dirty: true,
        });
        st.setSelection(null);
        const doc = useSessionStore.getState().document;
        const canvas = document.querySelector<HTMLCanvasElement>(
          '[data-testid="document-canvas"]',
        );
        if (canvas && isCorePaintAvailable()) {
          const v = useSessionStore.getState().view;
          await coreFlattenToCanvas(
            canvas,
            doc.width,
            doc.height,
            v.zoom,
            v.panX,
            v.panY,
          );
        }
        return;
      }
      case 'flipDocument': {
        const horizontal = Boolean(params.horizontal);
        const vertical = Boolean(params.vertical);
        const {
          coreFlip,
          isCorePaintAvailable,
          coreFlattenToCanvas,
        } = await import('../viewport/corePaint.js');
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script flipDocument: core not ready');
          return;
        }
        const ok = await coreFlip(horizontal, vertical);
        if (!ok) throw new Error('script flipDocument failed');
        st.setDocument({
          ...useSessionStore.getState().document,
          revision: useSessionStore.getState().document.revision + 1,
          dirty: true,
        });
        {
          const doc = useSessionStore.getState().document;
          const canvas = document.querySelector<HTMLCanvasElement>(
            '[data-testid="document-canvas"]',
          );
          if (canvas) {
            const v = useSessionStore.getState().view;
            await coreFlattenToCanvas(
              canvas,
              doc.width,
              doc.height,
              v.zoom,
              v.panX,
              v.panY,
            );
          }
        }
        return;
      }
      case 'selectAll': {
        const w = Math.max(1, d.width);
        const h = Math.max(1, d.height);
        st.setSelection({ x: 0, y: 0, width: w, height: h });
        const {
          coreSetSelectionRect,
          isCorePaintAvailable,
        } = await import('../viewport/corePaint.js');
        if (isCorePaintAvailable()) {
          await coreSetSelectionRect(0, 0, w, h, 'new', { record: false });
        }
        try {
          const { isActionsRecording, recordActionStep } = await import(
            '../panels/actions/actionsSession.js'
          );
          if (isActionsRecording()) {
            recordActionStep('selectAll', 'Select All', {
              width: w,
              height: h,
            });
          }
        } catch {
          /* optional */
        }
        return;
      }
      case 'deselect': {
        st.setSelection(null);
        const { coreClearSelection, isCorePaintAvailable } = await import(
          '../viewport/corePaint.js'
        );
        if (isCorePaintAvailable()) {
          await coreClearSelection({ record: false });
        }
        try {
          const { isActionsRecording, recordActionStep } = await import(
            '../panels/actions/actionsSession.js'
          );
          if (isActionsRecording()) {
            recordActionStep('deselect', 'Deselect', {});
          }
        } catch {
          /* optional */
        }
        return;
      }
      case 'selectRect': {
        const x = Math.floor(num('x', 0));
        const y = Math.floor(num('y', 0));
        const width = Math.max(0, Math.floor(num('width', 0)));
        const height = Math.max(0, Math.floor(num('height', 0)));
        if (width < 1 || height < 1) {
          st.setSelection(null);
          return;
        }
        st.setSelection({ x, y, width, height });
        const {
          coreSetSelectionRect,
          isCorePaintAvailable,
        } = await import('../viewport/corePaint.js');
        if (isCorePaintAvailable()) {
          await coreSetSelectionRect(x, y, width, height, 'new');
        }
        return;
      }
      case 'selectInverse': {
        const {
          coreModifySelection,
          isCorePaintAvailable,
          coreSelectionBounds,
        } = await import('../viewport/corePaint.js');
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script selectInverse: core not ready');
          return;
        }
        const ok = await coreModifySelection('invert', 0);
        if (!ok) throw new Error('script selectInverse failed');
        const b = await coreSelectionBounds();
        if (b?.has && b.bounds) {
          st.setSelection(b.bounds);
        } else {
          st.setSelection(null);
        }
        return;
      }
      case 'selectModify': {
        const op = String(params.op ?? params.mode ?? 'expand');
        const param = num('param', num('px', 1));
        const atCanvasBounds =
          params.atCanvasBounds === undefined
            ? true
            : Boolean(params.atCanvasBounds);
        const {
          coreModifySelection,
          isCorePaintAvailable,
          coreSelectionBounds,
        } = await import('../viewport/corePaint.js');
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script selectModify: core not ready');
          return;
        }
        const ok = await coreModifySelection(op, param, atCanvasBounds);
        if (!ok) throw new Error(`script selectModify ${op} failed`);
        const b = await coreSelectionBounds();
        if (b?.has && b.bounds) {
          st.setSelection(b.bounds);
        } else {
          st.setSelection(null);
        }
        return;
      }
      case 'selectMagicWand': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('selectMagicWand: layerId required');
        const x = Math.floor(num('x', 0));
        const y = Math.floor(num('y', 0));
        const tolerance = Math.round(num('tolerance', 32));
        const contiguous =
          params.contiguous === undefined ? true : Boolean(params.contiguous);
        const sampleAllLayers = Boolean(params.sampleAllLayers);
        const antiAlias =
          params.antiAlias === undefined ? true : Boolean(params.antiAlias);
        const sampleSize = Math.round(num('sampleSize', 1));
        const {
          coreMagicWand,
          isCorePaintAvailable,
          coreSelectionBounds,
        } = await import('../viewport/corePaint.js');
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script selectMagicWand: core not ready');
          return;
        }
        const ok = await coreMagicWand(
          id,
          x,
          y,
          tolerance,
          contiguous,
          'new',
          sampleAllLayers,
          antiAlias,
          sampleSize,
        );
        if (!ok) throw new Error('script selectMagicWand failed');
        const b = await coreSelectionBounds();
        if (b?.has && b.bounds) {
          st.setSelection(b.bounds);
        } else {
          st.setSelection(null);
        }
        return;
      }
      case 'selectTransparency': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('selectTransparency: layerId required');
        const {
          coreSelectTransparency,
          isCorePaintAvailable,
          coreSelectionBounds,
        } = await import('../viewport/corePaint.js');
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script selectTransparency: core not ready');
          return;
        }
        const ok = await coreSelectTransparency(id);
        if (!ok) throw new Error('script selectTransparency failed');
        const b = await coreSelectionBounds();
        if (b?.has && b.bounds) {
          st.setSelection(b.bounds);
        } else {
          st.setSelection({
            x: 0,
            y: 0,
            width: d.width,
            height: d.height,
          });
        }
        return;
      }
      case 'selectEllipse': {
        const x = Math.floor(num('x', 0));
        const y = Math.floor(num('y', 0));
        const width = Math.max(0, Math.floor(num('width', 0)));
        const height = Math.max(0, Math.floor(num('height', 0)));
        if (width < 1 || height < 1) {
          st.setSelection(null);
          return;
        }
        st.setSelection({ x, y, width, height });
        const {
          coreSetSelectionEllipse,
          isCorePaintAvailable,
        } = await import('../viewport/corePaint.js');
        if (isCorePaintAvailable()) {
          await coreSetSelectionEllipse(x, y, width, height, 'new');
        }
        return;
      }
      case 'selectPolygon': {
        const raw = params.coords;
        const coords = Array.isArray(raw)
          ? raw.map((v) => Math.floor(Number(v))).filter((n) => Number.isFinite(n))
          : [];
        if (coords.length < 6) {
          throw new Error('selectPolygon: need ≥3 points in coords');
        }
        const {
          coreSetSelectionPolygon,
          isCorePaintAvailable,
          coreSelectionBounds,
        } = await import('../viewport/corePaint.js');
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script selectPolygon: core not ready');
          return;
        }
        const ok = await coreSetSelectionPolygon(coords, 'new');
        if (!ok) throw new Error('script selectPolygon failed');
        const b = await coreSelectionBounds();
        if (b?.has && b.bounds) {
          st.setSelection(b.bounds);
        }
        return;
      }
      case 'applyGradient': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('applyGradient: layerId required');
        const x0 = num('x0', 0);
        const y0 = num('y0', 0);
        const x1 = num('x1', d.width);
        const y1 = num('y1', 0);
        const asRgba = (key: string, def: [number, number, number, number]) => {
          const a = params[key];
          if (!Array.isArray(a) || a.length < 3) return def;
          return [
            Math.round(Number(a[0])) & 255,
            Math.round(Number(a[1])) & 255,
            Math.round(Number(a[2])) & 255,
            a[3] === undefined ? 255 : Math.round(Number(a[3])) & 255,
          ] as [number, number, number, number];
        };
        const c0 = asRgba('c0', [0, 0, 0, 255]);
        const c1 = asRgba('c1', [255, 255, 255, 0]);
        const radial = Boolean(params.radial);
        const {
          coreApplyGradient,
          isCorePaintAvailable,
          coreFlattenToCanvas,
        } = await import('../viewport/corePaint.js');
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script applyGradient: core not ready');
          return;
        }
        const ok = await coreApplyGradient(id, x0, y0, x1, y1, c0, c1, radial);
        if (!ok) throw new Error('script applyGradient failed');
        st.markDirty();
        const doc = useSessionStore.getState().document;
        const canvas = document.querySelector<HTMLCanvasElement>(
          '[data-testid="document-canvas"]',
        );
        if (canvas) {
          const v = useSessionStore.getState().view;
          await coreFlattenToCanvas(
            canvas,
            doc.width,
            doc.height,
            v.zoom,
            v.panX,
            v.panY,
          );
        }
        return;
      }
      case 'strokeSelection': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('strokeSelection: layerId required');
        const x = Math.floor(num('x', 0));
        const y = Math.floor(num('y', 0));
        const width = Math.max(1, Math.floor(num('width', 1)));
        const height = Math.max(1, Math.floor(num('height', 1)));
        const strokeWidth = Math.max(1, Math.floor(num('strokeWidth', 1)));
        const r = Math.round(num('r', 0)) & 255;
        const g = Math.round(num('g', 0)) & 255;
        const b = Math.round(num('b', 0)) & 255;
        const a = Math.round(num('a', 255)) & 255;
        const { strokeSelectionRgba } = await import(
          '../clipboard/pixelClipboard.js'
        );
        const frame = strokeSelectionRgba(width, height, strokeWidth, r, g, b, a);
        const {
          coreEnsureLayer,
          coreLoadLayerPixels,
          isCorePaintAvailable,
          coreFlattenToCanvas,
        } = await import('../viewport/corePaint.js');
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script strokeSelection: core not ready');
          return;
        }
        await coreEnsureLayer(id, false);
        const ok = await coreLoadLayerPixels(id, x, y, width, height, frame, {
          sourceOver: true,
        });
        if (!ok) throw new Error('script strokeSelection failed');
        try {
          const { isActionsRecording, recordActionStep } = await import(
            '../panels/actions/actionsSession.js'
          );
          if (isActionsRecording()) {
            recordActionStep('strokeSelection', `Stroke ${strokeWidth}px`, {
              layerId: id,
              x,
              y,
              width,
              height,
              strokeWidth,
              r,
              g,
              b,
              a,
            });
          }
        } catch {
          /* optional */
        }
        st.markDirty();
        {
          const doc = useSessionStore.getState().document;
          const canvas = document.querySelector<HTMLCanvasElement>(
            '[data-testid="document-canvas"]',
          );
          if (canvas) {
            const v = useSessionStore.getState().view;
            await coreFlattenToCanvas(
              canvas,
              doc.width,
              doc.height,
              v.zoom,
              v.panX,
              v.panY,
            );
          }
        }
        return;
      }
      case 'transformLayer': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('transformLayer: layerId required');
        const x = Math.floor(num('x', 0));
        const y = Math.floor(num('y', 0));
        const width = Math.max(1, Math.floor(num('width', 1)));
        const height = Math.max(1, Math.floor(num('height', 1)));
        const rotationDeg = num('rotationDeg', 0);
        const {
          coreTransformLayer,
          isCorePaintAvailable,
          coreFlattenToCanvas,
        } = await import('../viewport/corePaint.js');
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script transformLayer: core not ready');
          return;
        }
        const ok = await coreTransformLayer(
          id,
          x,
          y,
          width,
          height,
          rotationDeg,
        );
        if (!ok) throw new Error('script transformLayer failed');
        st.markDirty();
        {
          const doc = useSessionStore.getState().document;
          const canvas = document.querySelector<HTMLCanvasElement>(
            '[data-testid="document-canvas"]',
          );
          if (canvas) {
            const v = useSessionStore.getState().view;
            await coreFlattenToCanvas(
              canvas,
              doc.width,
              doc.height,
              v.zoom,
              v.panX,
              v.panY,
            );
          }
        }
        return;
      }
      case 'selectionToWorkPath': {
        const {
          coreSelectionToWorkPath,
          isCorePaintAvailable,
        } = await import('../viewport/corePaint.js');
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script selectionToWorkPath: core not ready');
          return;
        }
        const ok = await coreSelectionToWorkPath();
        if (!ok) throw new Error('script selectionToWorkPath failed');
        st.setStatusMessage('Selection → Work Path');
        return;
      }
      case 'workPathToSelection': {
        const soft = Math.max(0, num('soft', 0));
        const {
          coreWorkPathToSelection,
          isCorePaintAvailable,
          coreSelectionBounds,
        } = await import('../viewport/corePaint.js');
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script workPathToSelection: core not ready');
          return;
        }
        const ok = await coreWorkPathToSelection(soft);
        if (!ok) throw new Error('script workPathToSelection failed');
        const b = await coreSelectionBounds();
        if (b?.has && b.bounds) {
          st.setSelection(b.bounds);
        }
        return;
      }
      case 'fadeLastOp': {
        const amount = Math.max(0, Math.min(100, Math.round(num('amount', 50))));
        const {
          coreFadeLastOp,
          isCorePaintAvailable,
          coreFlattenToCanvas,
        } = await import('../viewport/corePaint.js');
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script fadeLastOp: core not ready');
          return;
        }
        const ok = await coreFadeLastOp(amount);
        if (!ok) {
          st.setStatusMessage('script fadeLastOp: no prior op');
          return;
        }
        st.markDirty();
        {
          const doc = useSessionStore.getState().document;
          const canvas = document.querySelector<HTMLCanvasElement>(
            '[data-testid="document-canvas"]',
          );
          if (canvas) {
            const v = useSessionStore.getState().view;
            await coreFlattenToCanvas(
              canvas,
              doc.width,
              doc.height,
              v.zoom,
              v.panX,
              v.panY,
            );
          }
        }
        return;
      }
      case 'setWorkPathRect': {
        const x = Math.floor(num('x', 0));
        const y = Math.floor(num('y', 0));
        const width = Math.max(1, Math.floor(num('width', 1)));
        const height = Math.max(1, Math.floor(num('height', 1)));
        const { coreSetWorkPathRect, isCorePaintAvailable } = await import(
          '../viewport/corePaint.js'
        );
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script setWorkPathRect: core not ready');
          return;
        }
        const ok = await coreSetWorkPathRect(x, y, width, height);
        if (!ok) throw new Error('script setWorkPathRect failed');
        return;
      }
      case 'setWorkPathPolyline': {
        const raw = params.coords;
        const coords = Array.isArray(raw)
          ? raw.map((v) => Number(v)).filter((n) => Number.isFinite(n))
          : [];
        if (coords.length < 6) {
          throw new Error('setWorkPathPolyline: need ≥3 points');
        }
        const closed =
          params.closed === undefined ? true : Boolean(params.closed);
        const { coreSetWorkPathPolyline, isCorePaintAvailable } = await import(
          '../viewport/corePaint.js'
        );
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script setWorkPathPolyline: core not ready');
          return;
        }
        const ok = await coreSetWorkPathPolyline(coords, closed);
        if (!ok) throw new Error('script setWorkPathPolyline failed');
        return;
      }
      case 'workPathBoolean': {
        const raw = params.otherCoords ?? params.coords;
        const coords = Array.isArray(raw)
          ? raw.map((v) => Number(v)).filter((n) => Number.isFinite(n))
          : [];
        if (coords.length < 6) {
          throw new Error('workPathBoolean: need ≥3 other points');
        }
        const otherClosed =
          params.otherClosed === undefined
            ? true
            : Boolean(params.otherClosed);
        const booleanOp = String(
          params.booleanOp ?? params.op ?? 'combine',
        ) as 'combine' | 'subtract' | 'intersect' | 'exclude';
        const { coreWorkPathBoolean, isCorePaintAvailable } = await import(
          '../viewport/corePaint.js'
        );
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script workPathBoolean: core not ready');
          return;
        }
        const ok = await coreWorkPathBoolean(coords, otherClosed, booleanOp);
        if (!ok) throw new Error('script workPathBoolean failed');
        return;
      }
      case 'selectQuick': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('selectQuick: layerId required');
        const x = Math.floor(num('x', 0));
        const y = Math.floor(num('y', 0));
        const fuzziness = num('fuzziness', 32);
        const radius = Math.max(1, Math.floor(num('radius', 16)));
        const mode = str('mode') || 'add';
        const sampleAllLayers = Boolean(params.sampleAllLayers);
        const {
          coreQuickSelect,
          isCorePaintAvailable,
          coreSelectionBounds,
        } = await import('../viewport/corePaint.js');
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script selectQuick: core not ready');
          return;
        }
        const ok = await coreQuickSelect(
          id,
          x,
          y,
          fuzziness,
          radius,
          mode,
          sampleAllLayers,
        );
        if (!ok) throw new Error('script selectQuick failed');
        const b = await coreSelectionBounds();
        if (b?.has && b.bounds) st.setSelection(b.bounds);
        return;
      }
      case 'selectLayerChannel': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('selectLayerChannel: layerId required');
        const channel = Math.max(
          0,
          Math.min(4, Math.floor(num('channel', 0))),
        ) as 0 | 1 | 2 | 3 | 4;
        const invert = Boolean(params.invert);
        const {
          coreSelectLayerChannel,
          isCorePaintAvailable,
          coreSelectionBounds,
        } = await import('../viewport/corePaint.js');
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script selectLayerChannel: core not ready');
          return;
        }
        const ok = await coreSelectLayerChannel(id, channel, invert);
        if (!ok) throw new Error('script selectLayerChannel failed');
        const b = await coreSelectionBounds();
        if (b?.has && b.bounds) st.setSelection(b.bounds);
        return;
      }
      case 'patchSelection': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('patchSelection: layerId required');
        const offX = Math.round(num('offX', num('off_x', 0)));
        const offY = Math.round(num('offY', num('off_y', 0)));
        const feather = Math.max(0, Math.round(num('feather', 2)));
        const heal = Boolean(params.heal);
        const sampleAllLayers = Boolean(params.sampleAllLayers);
        const destination = Boolean(params.destination);
        const diffusion = Math.max(
          0,
          Math.min(255, Math.round(num('diffusion', 5))),
        );
        const transparent = Boolean(params.transparent);
        const usePattern = Boolean(params.usePattern);
        const patternId = str('patternId') || str('pattern_id') || '';
        const { corePatchSelection, isCorePaintAvailable } = await import(
          '../viewport/corePaint.js'
        );
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script patchSelection: core not ready');
          return;
        }
        const ok = await corePatchSelection(
          id,
          offX,
          offY,
          feather,
          heal,
          sampleAllLayers,
          destination,
          diffusion,
          transparent,
          usePattern,
          patternId,
        );
        if (!ok) throw new Error('script patchSelection failed');
        return;
      }
      case 'setGlobalLight': {
        const angleDeg = num('angleDeg', num('angle_deg', 120));
        const altitudeDeg = num('altitudeDeg', num('altitude_deg', 30));
        const { coreSetGlobalLight, isCorePaintAvailable } = await import(
          '../viewport/corePaint.js'
        );
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script setGlobalLight: core not ready');
          return;
        }
        const ok = await coreSetGlobalLight(angleDeg, altitudeDeg);
        if (!ok) throw new Error('script setGlobalLight failed');
        return;
      }
      case 'rasterizeLayerStyle': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('rasterizeLayerStyle: layerId required');
        const { coreRasterizeLayerStyle, isCorePaintAvailable } = await import(
          '../viewport/corePaint.js'
        );
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script rasterizeLayerStyle: core not ready');
          return;
        }
        const ok = await coreRasterizeLayerStyle(id);
        if (!ok) throw new Error('script rasterizeLayerStyle failed');
        return;
      }
      case 'cloneStamp': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('cloneStamp: layerId required');
        const raw = Array.isArray(params.dabs) ? params.dabs : [];
        const dabs = raw
          .map((d) => {
            const o = d as Record<string, unknown>;
            return {
              dx: Number(o.dx) || 0,
              dy: Number(o.dy) || 0,
              sx: Number(o.sx) || Number(o.dx) || 0,
              sy: Number(o.sy) || Number(o.dy) || 0,
              radius: Number(o.radius) || 8,
              hardness: Number(o.hardness) || 0.8,
              flow: Number(o.flow) || 1,
            };
          })
          .filter((d) => Number.isFinite(d.dx) && Number.isFinite(d.dy));
        const { coreCloneStampDabs, isCorePaintAvailable } = await import(
          '../viewport/corePaint.js'
        );
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script cloneStamp: core not ready');
          return;
        }
        const ok = await coreCloneStampDabs(
          id,
          dabs,
          Boolean(params.sampleAllLayers),
        );
        if (!ok) throw new Error('script cloneStamp failed');
        return;
      }
      case 'healBrush': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('healBrush: layerId required');
        const raw = Array.isArray(params.dabs) ? params.dabs : [];
        const dabs = raw
          .map((d) => {
            const o = d as Record<string, unknown>;
            return {
              dx: Number(o.dx) || 0,
              dy: Number(o.dy) || 0,
              sx: Number(o.sx) || Number(o.dx) || 0,
              sy: Number(o.sy) || Number(o.dy) || 0,
              radius: Number(o.radius) || 8,
            };
          })
          .filter((d) => Number.isFinite(d.dx) && Number.isFinite(d.dy));
        const { coreHealDabs, isCorePaintAvailable } = await import(
          '../viewport/corePaint.js'
        );
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script healBrush: core not ready');
          return;
        }
        const ok = await coreHealDabs(
          id,
          dabs,
          Boolean(params.sampleAllLayers),
          Math.max(0, Math.min(255, Math.round(num('diffusion', 5)))),
          Boolean(params.usePattern),
          str('patternId') || '',
        );
        if (!ok) throw new Error('script healBrush failed');
        return;
      }
      case 'spotHeal': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('spotHeal: layerId required');
        const raw = Array.isArray(params.dabs) ? params.dabs : [];
        const dabs = raw
          .map((d) => {
            const o = d as Record<string, unknown>;
            return {
              x: Number(o.x) || 0,
              y: Number(o.y) || 0,
              radius: Number(o.radius) || 8,
            };
          })
          .filter((d) => Number.isFinite(d.x) && Number.isFinite(d.y));
        const { coreSpotHealDabs, isCorePaintAvailable } = await import(
          '../viewport/corePaint.js'
        );
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script spotHeal: core not ready');
          return;
        }
        const ok = await coreSpotHealDabs(
          id,
          dabs,
          Boolean(params.createTexture),
          Math.max(0, Math.min(255, Math.round(num('diffusion', 5)))),
        );
        if (!ok) throw new Error('script spotHeal failed');
        return;
      }
      case 'smudge': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('smudge: layerId required');
        const { coreSmudgeSegment, isCorePaintAvailable } = await import(
          '../viewport/corePaint.js'
        );
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script smudge: core not ready');
          return;
        }
        const ok = await coreSmudgeSegment(
          id,
          num('x0', 0),
          num('y0', 0),
          num('x1', 0),
          num('y1', 0),
          Math.max(0.5, num('radius', 8)),
          Math.max(0, Math.min(1, num('strength', 0.5))),
        );
        if (!ok) throw new Error('script smudge failed');
        return;
      }
      case 'redEye': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('redEye: layerId required');
        const raw = Array.isArray(params.dabs) ? params.dabs : [];
        const dabs = raw
          .map((d) => {
            const o = d as Record<string, unknown>;
            return {
              x: Number(o.x) || 0,
              y: Number(o.y) || 0,
              radius: Number(o.radius) || 8,
              strength: Number(o.strength) || 0.8,
            };
          })
          .filter((d) => Number.isFinite(d.x) && Number.isFinite(d.y));
        const { coreRedEyeDabs, isCorePaintAvailable } = await import(
          '../viewport/corePaint.js'
        );
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script redEye: core not ready');
          return;
        }
        const ok = await coreRedEyeDabs(id, dabs);
        if (!ok) throw new Error('script redEye failed');
        return;
      }
      case 'backgroundEraser': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('backgroundEraser: layerId required');
        const raw = Array.isArray(params.dabs) ? params.dabs : [];
        const dabs = raw
          .map((d) => {
            const o = d as Record<string, unknown>;
            return {
              x: Number(o.x) || 0,
              y: Number(o.y) || 0,
              radius: Number(o.radius) || 8,
              tolerance: Number(o.tolerance) || 32,
            };
          })
          .filter((d) => Number.isFinite(d.x) && Number.isFinite(d.y));
        const { coreBackgroundEraserDabs, isCorePaintAvailable } = await import(
          '../viewport/corePaint.js'
        );
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script backgroundEraser: core not ready');
          return;
        }
        const ok = await coreBackgroundEraserDabs(id, dabs);
        if (!ok) throw new Error('script backgroundEraser failed');
        return;
      }
      case 'dodgeBurn': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('dodgeBurn: layerId required');
        const burn = Boolean(params.burn);
        const amount = Math.max(0, Math.min(1, num('amount', 0.35)));
        const { coreDodgeBurn, isCorePaintAvailable } = await import(
          '../viewport/corePaint.js'
        );
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script dodgeBurn: core not ready');
          return;
        }
        const ok = await coreDodgeBurn(id, burn, amount);
        if (!ok) throw new Error('script dodgeBurn failed');
        return;
      }
      case 'definePaintPattern': {
        const patternId = str('patternId') || str('pattern_id');
        if (!patternId) throw new Error('definePaintPattern: patternId required');
        const name = str('name') || str('patternName') || patternId;
        const tileW = Math.max(
          1,
          Math.floor(num('tileWidth', num('width', 0))),
        );
        const tileH = Math.max(
          1,
          Math.floor(num('tileHeight', num('height', 0))),
        );
        const rgbaB64 = str('rgbaB64') || str('rgba_b64');
        if (!rgbaB64) throw new Error('definePaintPattern: rgbaB64 required');
        const { coreDefinePaintPattern, isCorePaintAvailable } = await import(
          '../viewport/corePaint.js'
        );
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script definePaintPattern: core not ready');
          return;
        }
        let bytes: Uint8Array;
        try {
          const bin = atob(rgbaB64);
          bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        } catch {
          throw new Error('definePaintPattern: invalid base64');
        }
        const ok = await coreDefinePaintPattern(
          patternId,
          name,
          tileW,
          tileH,
          bytes,
        );
        if (!ok) throw new Error('script definePaintPattern failed');
        return;
      }
      case 'snapshotSmartSource':
      case 'clearSmartSource':
      case 'restoreSmartSource':
      case 'setSmartFilterMask':
      case 'clearSmartFilterMask': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error(`${commandId}: layerId required`);
        const {
          coreSnapshotSmartSource,
          coreClearSmartSource,
          coreRestoreSmartSource,
          coreSetSmartFilterMaskFromSelection,
          coreClearSmartFilterMask,
          isCorePaintAvailable,
        } = await import('../viewport/corePaint.js');
        if (!isCorePaintAvailable()) {
          st.setStatusMessage(`script ${commandId}: core not ready`);
          return;
        }
        let ok = false;
        if (commandId === 'snapshotSmartSource') {
          ok = await coreSnapshotSmartSource(id);
        } else if (commandId === 'clearSmartSource') {
          ok = await coreClearSmartSource(id);
        } else if (commandId === 'restoreSmartSource') {
          ok = await coreRestoreSmartSource(id);
        } else if (commandId === 'setSmartFilterMask') {
          ok = await coreSetSmartFilterMaskFromSelection(id);
        } else {
          ok = await coreClearSmartFilterMask(id);
        }
        if (!ok) throw new Error(`script ${commandId} failed`);
        return;
      }
      case 'reevalSmartFilters': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('reevalSmartFilters: layerId required');
        const raw = Array.isArray(params.filters) ? params.filters : [];
        const entries = raw
          .map((e) => {
            const o = e as Record<string, unknown>;
            return {
              filter: String(o.filter ?? o.name ?? ''),
              param: Number(o.param ?? o.amount ?? 1),
            };
          })
          .filter((e) => e.filter.length > 0);
        const { coreReevalSmartFilters, isCorePaintAvailable } = await import(
          '../viewport/corePaint.js'
        );
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script reevalSmartFilters: core not ready');
          return;
        }
        const ok = await coreReevalSmartFilters(id, entries);
        if (!ok) throw new Error('script reevalSmartFilters failed');
        return;
      }
      case 'selectionToExtraChannel': {
        const channelId = str('channelId') || str('id');
        if (!channelId) throw new Error('selectionToExtraChannel: channelId required');
        const name = str('name') || channelId;
        const kind = (str('kind') === 'spot' ? 'spot' : 'alpha') as 'alpha' | 'spot';
        const {
          coreSelectionToExtraChannel,
          isCorePaintAvailable,
        } = await import('../viewport/corePaint.js');
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script selectionToExtraChannel: core not ready');
          return;
        }
        const ok = await coreSelectionToExtraChannel(channelId, name, kind);
        if (!ok) throw new Error('script selectionToExtraChannel failed');
        return;
      }
      case 'extraChannelToSelection': {
        const channelId = str('channelId') || str('id');
        if (!channelId) throw new Error('extraChannelToSelection: channelId required');
        const invert = Boolean(params.invert);
        const {
          coreExtraChannelToSelection,
          isCorePaintAvailable,
          coreSelectionBounds,
        } = await import('../viewport/corePaint.js');
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script extraChannelToSelection: core not ready');
          return;
        }
        const ok = await coreExtraChannelToSelection(channelId, invert);
        if (!ok) throw new Error('script extraChannelToSelection failed');
        const b = await coreSelectionBounds();
        if (b?.has && b.bounds) st.setSelection(b.bounds);
        return;
      }
      case 'setLayerStyle': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('setLayerStyle: layerId required');
        const effect = (str('effect') || 'none') as import(
          '../viewport/corePaint.js'
        ).PaintLayerStyleEffect;
        const enabled = params.enabled !== false && effect !== 'none';
        const colorArr = Array.isArray(params.color)
          ? (params.color as number[])
          : null;
        const styleParams: import('../viewport/corePaint.js').PaintLayerStyleParams =
          {
            merge: Boolean(params.merge),
            distance:
              params.distance !== undefined
                ? num('distance', 0)
                : undefined,
            size: params.size !== undefined ? num('size', 0) : undefined,
            opacity:
              params.opacity !== undefined
                ? Math.round(num('opacity', 255))
                : undefined,
            color:
              colorArr && colorArr.length >= 3
                ? [
                    Math.round(colorArr[0]!) & 255,
                    Math.round(colorArr[1]!) & 255,
                    Math.round(colorArr[2]!) & 255,
                  ]
                : params.colorR !== undefined
                  ? [
                      Math.round(num('colorR', 0)) & 255,
                      Math.round(num('colorG', 0)) & 255,
                      Math.round(num('colorB', 0)) & 255,
                    ]
                  : undefined,
            patternId: str('patternId') || undefined,
            spread:
              params.spread !== undefined ? num('spread', 0) : undefined,
            choke: params.choke !== undefined ? num('choke', 0) : undefined,
            noise: params.noise !== undefined ? num('noise', 0) : undefined,
            angleDeg:
              params.angleDeg !== undefined
                ? num('angleDeg', 120)
                : params.angle_deg !== undefined
                  ? num('angle_deg', 120)
                  : undefined,
            useGlobalLight:
              params.useGlobalLight !== undefined
                ? Boolean(params.useGlobalLight)
                : params.use_global_light !== undefined
                  ? Boolean(params.use_global_light)
                  : undefined,
          };
        const {
          coreSetPaintLayerStyle,
          coreDefinePaintPattern,
          isCorePaintAvailable,
        } = await import('../viewport/corePaint.js');
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script setLayerStyle: core not ready');
          return;
        }
        const patternId = str('patternId');
        const tileW = Math.floor(num('tileWidth', 0));
        const tileH = Math.floor(num('tileHeight', 0));
        const rgbaB64 = str('rgbaB64');
        if (patternId && tileW > 0 && tileH > 0 && rgbaB64) {
          try {
            const bin = atob(rgbaB64);
            const bytes = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
            await coreDefinePaintPattern(
              patternId,
              str('patternName') || patternId,
              tileW,
              tileH,
              bytes,
            );
          } catch {
            /* best-effort */
          }
        }
        const ok = await coreSetPaintLayerStyle(
          id,
          effect,
          enabled,
          styleParams,
        );
        if (!ok) throw new Error('script setLayerStyle failed');
        return;
      }
      case 'fillPaintPattern': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('fillPaintPattern: layerId required');
        const patternId = str('patternId') || str('pattern_id');
        if (!patternId) throw new Error('fillPaintPattern: patternId required');
        const x = Math.round(num('x', 0));
        const y = Math.round(num('y', 0));
        const width = Math.max(1, Math.round(num('width', 1)));
        const height = Math.max(1, Math.round(num('height', 1)));
        const {
          coreDefinePaintPattern,
          coreFillPaintPattern,
          isCorePaintAvailable,
        } = await import('../viewport/corePaint.js');
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script fillPaintPattern: core not ready');
          return;
        }
        const tileW = Math.floor(num('tileWidth', 0));
        const tileH = Math.floor(num('tileHeight', 0));
        const rgbaB64 = str('rgbaB64');
        if (tileW > 0 && tileH > 0 && rgbaB64) {
          try {
            const bin = atob(rgbaB64);
            const bytes = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
            await coreDefinePaintPattern(
              patternId,
              str('patternName') || patternId,
              tileW,
              tileH,
              bytes,
            );
          } catch {
            /* best-effort define */
          }
        }
        const ok = await coreFillPaintPattern(
          id,
          patternId,
          x,
          y,
          width,
          height,
        );
        if (!ok) throw new Error('script fillPaintPattern failed');
        return;
      }
      case 'selectColourRange': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('selectColourRange: layerId required');
        const r = Math.round(num('r', 0)) & 255;
        const g = Math.round(num('g', 0)) & 255;
        const b = Math.round(num('b', 0)) & 255;
        const fuzziness = num('fuzziness', 40);
        const {
          coreColourRange,
          isCorePaintAvailable,
          coreSelectionBounds,
        } = await import('../viewport/corePaint.js');
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script selectColourRange: core not ready');
          return;
        }
        const ok = await coreColourRange(id, r, g, b, fuzziness, {
          invert: Boolean(params.invert),
          preset: str('preset') || undefined,
          localizedRange: num('localizedRange', 0),
        });
        if (!ok) throw new Error('script selectColourRange failed');
        const bounds = await coreSelectionBounds();
        if (bounds?.has && bounds.bounds) st.setSelection(bounds.bounds);
        return;
      }
      case 'addLayerMask':
      case 'revealAllLayerMask':
      case 'hideAllLayerMask':
      case 'applyLayerMask':
      case 'deleteLayerMask': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error(`${commandId}: layerId required`);
        const {
          coreSelectionToLayerMask,
          coreRevealAllLayerMask,
          coreHideAllLayerMask,
          coreApplyLayerMask,
          coreClearLayerMask,
          isCorePaintAvailable,
          coreFlattenToCanvas,
        } = await import('../viewport/corePaint.js');
        if (!isCorePaintAvailable()) {
          st.setStatusMessage(`script ${commandId}: core not ready`);
          return;
        }
        let ok = false;
        if (commandId === 'addLayerMask') {
          ok = await coreSelectionToLayerMask(id);
          if (ok) st.setLayerMaskMeta(id, { hasLayerMask: true });
        } else if (commandId === 'revealAllLayerMask') {
          ok = await coreRevealAllLayerMask(id);
          if (ok) st.setLayerMaskMeta(id, { hasLayerMask: true });
        } else if (commandId === 'hideAllLayerMask') {
          ok = await coreHideAllLayerMask(id);
          if (ok) st.setLayerMaskMeta(id, { hasLayerMask: true });
        } else if (commandId === 'applyLayerMask') {
          ok = await coreApplyLayerMask(id);
          if (ok) st.setLayerMaskMeta(id, { hasLayerMask: false });
        } else {
          ok = await coreClearLayerMask(id);
          if (ok) st.setLayerMaskMeta(id, { hasLayerMask: false });
        }
        if (!ok) throw new Error(`script ${commandId} failed`);
        const doc = useSessionStore.getState().document;
        const canvas = document.querySelector<HTMLCanvasElement>(
          '[data-testid="document-canvas"]',
        );
        if (canvas) {
          const v = useSessionStore.getState().view;
          await coreFlattenToCanvas(
            canvas,
            doc.width,
            doc.height,
            v.zoom,
            v.panX,
            v.panY,
          );
        }
        return;
      }
      case 'clearLayerRect': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('clearLayerRect: layerId required');
        const x = Math.floor(num('x', 0));
        const y = Math.floor(num('y', 0));
        const width = Math.max(1, Math.floor(num('width', 1)));
        const height = Math.max(1, Math.floor(num('height', 1)));
        const {
          coreClearLayerRect,
          isCorePaintAvailable,
          coreFlattenToCanvas,
        } = await import('../viewport/corePaint.js');
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script clearLayerRect: core not ready');
          return;
        }
        const ok = await coreClearLayerRect(id, x, y, width, height);
        if (!ok) throw new Error('script clearLayerRect failed');
        st.setDocument({
          ...useSessionStore.getState().document,
          revision: useSessionStore.getState().document.revision + 1,
          dirty: true,
        });
        {
          const doc = useSessionStore.getState().document;
          const canvas = document.querySelector<HTMLCanvasElement>(
            '[data-testid="document-canvas"]',
          );
          if (canvas) {
            const v = useSessionStore.getState().view;
            await coreFlattenToCanvas(
              canvas,
              doc.width,
              doc.height,
              v.zoom,
              v.panX,
              v.panY,
            );
          }
        }
        return;
      }
      case 'flipLayer': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('flipLayer: layerId required');
        const horizontal = Boolean(params.horizontal);
        const vertical = Boolean(params.vertical);
        const {
          isCorePaintAvailable,
          coreLayerRgba,
          coreClearLayerRect,
          coreLoadLayerPixels,
          coreFlattenToCanvas,
        } = await import('../viewport/corePaint.js');
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script flipLayer: core not ready');
          return;
        }
        const { flipRgbaBuffer } = await import('../layers/flipLayer.js');
        const exp = await coreLayerRgba(id, true);
        if (!exp || exp.width < 1 || !exp.rgba) {
          throw new Error('flipLayer: empty layer');
        }
        const flipped = flipRgbaBuffer(
          exp.width,
          exp.height,
          exp.rgba,
          horizontal,
          vertical,
        );
        await coreClearLayerRect(id, exp.left, exp.top, exp.width, exp.height, {
          record: false,
        });
        const ok = await coreLoadLayerPixels(
          id,
          exp.left,
          exp.top,
          exp.width,
          exp.height,
          flipped,
          { sourceOver: false },
        );
        if (!ok) throw new Error('script flipLayer failed');
        try {
          const { isActionsRecording, recordActionStep } = await import(
            '../panels/actions/actionsSession.js'
          );
          if (isActionsRecording()) {
            recordActionStep('flipLayer', 'Flip Layer', {
              layerId: id,
              horizontal,
              vertical,
            });
          }
        } catch {
          /* optional */
        }
        st.setDocument({
          ...useSessionStore.getState().document,
          revision: useSessionStore.getState().document.revision + 1,
          dirty: true,
        });
        {
          const doc = useSessionStore.getState().document;
          const canvas = document.querySelector<HTMLCanvasElement>(
            '[data-testid="document-canvas"]',
          );
          if (canvas) {
            const v = useSessionStore.getState().view;
            await coreFlattenToCanvas(
              canvas,
              doc.width,
              doc.height,
              v.zoom,
              v.panX,
              v.panY,
            );
          }
        }
        return;
      }
      case 'rotateDocument': {
        let quarters = Math.round(num('quarters', 1));
        const {
          coreRotate90,
          isCorePaintAvailable,
          coreFlattenToCanvas,
          coreWorkspaceInfo,
        } = await import('../viewport/corePaint.js');
        if (!isCorePaintAvailable()) {
          st.setStatusMessage('script rotateDocument: core not ready');
          return;
        }
        const ok = await coreRotate90(quarters);
        if (!ok) throw new Error('script rotateDocument failed');
        const info = await coreWorkspaceInfo();
        if (info) {
          const cur = useSessionStore.getState().document;
          st.setDocument({
            ...cur,
            width: info.width,
            height: info.height,
            revision: cur.revision + 1,
            dirty: true,
          });
        } else {
          quarters = ((quarters % 4) + 4) % 4;
          const cur = useSessionStore.getState().document;
          let { width, height } = cur;
          if (quarters % 2 === 1) {
            const t = width;
            width = height;
            height = t;
          }
          st.setDocument({
            ...cur,
            width,
            height,
            revision: cur.revision + 1,
            dirty: true,
          });
        }
        {
          const doc = useSessionStore.getState().document;
          const canvas = document.querySelector<HTMLCanvasElement>(
            '[data-testid="document-canvas"]',
          );
          if (canvas) {
            const v = useSessionStore.getState().view;
            await coreFlattenToCanvas(
              canvas,
              doc.width,
              doc.height,
              v.zoom,
              v.panX,
              v.panY,
            );
          }
        }
        return;
      }
      case 'setSmartPlacement': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('setSmartPlacement: layerId required');
        const x = Math.round(num('x', 0));
        const y = Math.round(num('y', 0));
        const width = Math.max(1, Math.round(num('width', 1)));
        const height = Math.max(1, Math.round(num('height', 1)));
        const rotationDeg = num('rotationDeg', 0);
        const L = st.document.layers[id];
        if (L) {
          st.setDocument({
            ...st.document,
            layers: {
              ...st.document.layers,
              [id]: {
                ...L,
                smartPlacement: { x, y, width, height, rotationDeg },
              },
            },
            revision: st.document.revision + 1,
            dirty: true,
          });
        }
        try {
          const {
            coreSetSmartPlacementAndReeval,
            isCorePaintAvailable,
            coreFlattenToCanvas,
          } = await import('../viewport/corePaint.js');
          if (isCorePaintAvailable()) {
            const filters = (L?.smartFilters ?? [])
              .filter((f) => f.enabled)
              .map((f) => ({ filter: f.filterType, param: f.param }));
            await coreSetSmartPlacementAndReeval(
              id,
              x,
              y,
              width,
              height,
              rotationDeg,
              filters,
            );
            const doc = useSessionStore.getState().document;
            const canvas = document.querySelector<HTMLCanvasElement>(
              '[data-testid="document-canvas"]',
            );
            if (canvas) {
              const v = useSessionStore.getState().view;
              await coreFlattenToCanvas(
                canvas,
                doc.width,
                doc.height,
                v.zoom,
                v.panX,
                v.panY,
              );
            }
          }
        } catch {
          /* core optional */
        }
        return;
      }
      case 'deleteLayer': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('deleteLayer: layerId required');
        // Prefer command registry when present.
        try {
          const { runCommand, asCommandId } = await import('@psyclone/ui-state');
          st.setActiveLayer(id);
          await runCommand(asCommandId('layer.delete'));
        } catch {
          st.setStatusMessage(`script deleteLayer skipped: ${id}`);
        }
        return;
      }
      case 'duplicateLayer': {
        try {
          const { runCommand, asCommandId } = await import('@psyclone/ui-state');
          await runCommand(asCommandId('layer.duplicate'));
        } catch {
          st.setStatusMessage('script duplicateLayer: command unavailable');
        }
        return;
      }
      case 'mergeDown': {
        try {
          const { runCommand, asCommandId } = await import('@psyclone/ui-state');
          await runCommand(asCommandId('layer.mergeDown'));
        } catch {
          st.setStatusMessage('script mergeDown: command unavailable');
        }
        return;
      }
      case 'flattenVisible': {
        try {
          const { runCommand, asCommandId } = await import('@psyclone/ui-state');
          await runCommand(asCommandId('layer.mergeVisible'));
        } catch {
          st.setStatusMessage('script flattenVisible: command unavailable');
        }
        return;
      }
      case 'applyFilter':
      case 'galleryFilter': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error(`${commandId}: layerId required`);
        const filter =
          str('filterId') ||
          str('filter') ||
          str('name') ||
          'gaussianBlur';
        const nested = params.params as { radius?: number; amount?: number } | undefined;
        const amount = num(
          'amount',
          nested?.radius ?? nested?.amount ?? num('param', 2),
        );
        const {
          coreApplyPaintFilter,
          isCorePaintAvailable,
          coreFlattenToCanvas,
        } = await import('../viewport/corePaint.js');
        if (!isCorePaintAvailable()) {
          st.setStatusMessage(
            `script ${commandId}: core not ready (${filter})`,
          );
          return;
        }
        const ok = await coreApplyPaintFilter(
          id,
          filter as import('../viewport/corePaint.js').PaintFilterName,
          amount,
          null,
          commandId === 'galleryFilter' ? 'galleryFilter' : 'applyFilter',
        );
        if (!ok) throw new Error(`script ${commandId}: filter ${filter} failed`);
        const doc = st.document;
        const canvas = document.querySelector<HTMLCanvasElement>(
          '[data-testid="document-canvas"]',
        );
        if (canvas) {
          const v = st.view;
          await coreFlattenToCanvas(
            canvas,
            doc.width,
            doc.height,
            v.zoom,
            v.panX,
            v.panY,
          );
        }
        st.setStatusMessage(`script ${commandId}: ${filter} @ ${amount}`);
        return;
      }
      case 'resizeDocument': {
        const width = Math.max(1, Math.round(num('width', d.width)));
        const height = Math.max(1, Math.round(num('height', d.height)));
        const {
          coreResize,
          isCorePaintAvailable,
          coreFlattenToCanvas,
        } = await import('../viewport/corePaint.js');
        if (!isCorePaintAvailable()) {
          // Session chrome only when no paint host.
          st.setDocument({
            ...d,
            width,
            height,
            revision: d.revision + 1,
            dirty: true,
          });
          st.setStatusMessage(
            `script resizeDocument: session ${width}×${height} (no core)`,
          );
          return;
        }
        const ok = await coreResize(width, height, 'bilinear');
        if (!ok) throw new Error('script resizeDocument: core resize failed');
        st.setDocument({
          ...st.document,
          width,
          height,
          revision: st.document.revision + 1,
          dirty: true,
        });
        const canvas = document.querySelector<HTMLCanvasElement>(
          '[data-testid="document-canvas"]',
        );
        if (canvas) {
          const v = st.view;
          await coreFlattenToCanvas(canvas, width, height, v.zoom, v.panX, v.panY);
        }
        st.setStatusMessage(`script resizeDocument: ${width}×${height}`);
        return;
      }
      case 'applyLayerComp': {
        const id = num('compId');
        const { applyComp } = await import('../panels/comps/compsSession.js');
        const map = applyComp(id);
        if (!map) throw new Error(`applyLayerComp: unknown ${id}`);
        try {
          const {
            coreSetLayerVisible,
            isCorePaintAvailable,
            coreFlattenToCanvas,
          } = await import('../viewport/corePaint.js');
          const coreUp = isCorePaintAvailable();
          for (const [layerId, visible] of map) {
            st.setLayerVisible(layerId, visible);
            if (coreUp) {
              await coreSetLayerVisible(layerId, visible);
            }
          }
          const doc = useSessionStore.getState().document;
          const v = useSessionStore.getState().view;
          const canvas = document.querySelector<HTMLCanvasElement>(
            '[data-testid="document-canvas"]',
          );
          if (canvas && coreUp && doc.width > 0) {
            await coreFlattenToCanvas(
              canvas,
              doc.width,
              doc.height,
              v.zoom,
              v.panX,
              v.panY,
              { preferDirty: false },
            );
          }
        } catch {
          // Session visibility still applied above on the host path.
          for (const [layerId, visible] of map) {
            st.setLayerVisible(layerId, visible);
          }
        }
        st.setStatusMessage(`script applied Layer Comp #${id}`);
        globalThis.dispatchEvent(new CustomEvent('psy:comps-changed'));
        try {
          const { isActionsRecording, recordActionStep } = await import(
            '../panels/actions/actionsSession.js'
          );
          // Play does not re-record (recording is off during playNamedAction host path).
          if (isActionsRecording()) {
            recordActionStep('applyLayerComp', `Apply Comp #${id}`, {
              compId: id,
            });
          }
        } catch {
          /* optional */
        }
        return;
      }
      case 'newLayerComp': {
        const { newComp } = await import('../panels/comps/compsSession.js');
        const vis = new Map<string, boolean>();
        for (const [id, L] of Object.entries(st.document.layers)) {
          vis.set(id, L.visible !== false);
        }
        const name = str('name') || `Comp ${Date.now()}`;
        const cid = newComp(name, vis);
        st.setStatusMessage(`script newLayerComp #${cid} “${name}”`);
        globalThis.dispatchEvent(new CustomEvent('psy:comps-changed'));
        try {
          const { isActionsRecording, recordActionStep } = await import(
            '../panels/actions/actionsSession.js'
          );
          // Avoid double-record when this handler is the Actions play path itself:
          // recording only applies to live UI; play does not re-enter record.
          if (isActionsRecording()) {
            recordActionStep('newLayerComp', `New Comp “${name}”`, {
              name,
              compId: cid,
            });
          }
        } catch {
          /* optional */
        }
        return;
      }
      case 'exportPng':
      case 'exportJpeg':
      case 'exportTiff': {
        try {
          const { runCommand, asCommandId } = await import('@psyclone/ui-state');
          const cmd =
            commandId === 'exportJpeg'
              ? 'file.exportJpeg'
              : commandId === 'exportTiff'
                ? 'file.exportTiff'
                : 'file.exportPng';
          await runCommand(asCommandId(cmd));
          st.setStatusMessage(
            `script ${commandId}: host export started (path ${str('path') || '(download)'})`,
          );
        } catch (e) {
          throw new Error(
            `script ${commandId}: ${e instanceof Error ? e.message : String(e)}`,
          );
        }
        return;
      }
      case 'openDocument': {
        try {
          const { runCommand, asCommandId } = await import('@psyclone/ui-state');
          await runCommand(asCommandId('file.open'));
          st.setStatusMessage(
            `script openDocument: File ▸ Open (hint ${str('path') || ''})`,
          );
        } catch (e) {
          throw new Error(
            `script openDocument: ${e instanceof Error ? e.message : String(e)}`,
          );
        }
        return;
      }
      case 'closeDocument': {
        try {
          const { runCommand, asCommandId } = await import('@psyclone/ui-state');
          await runCommand(asCommandId('file.close'));
        } catch {
          st.setStatusMessage('script closeDocument: use File ▸ Close');
        }
        return;
      }
      case 'newArtboard': {
        const { newArtboard, getArtboards } = await import(
          '../panels/artboards/artboardsSession.js'
        );
        const name = str('name') || undefined;
        const width = num('width', 800) || undefined;
        const height = num('height', 600) || undefined;
        // Prefer recorded artboardId/id so Action play is idempotent with core.
        const fixedId = str('artboardId') || str('id') || undefined;
        const id = newArtboard({
          id: fixedId,
          name,
          width,
          height,
          x: num('x', 0) || undefined,
          y: num('y', 0) || undefined,
        });
        const full = getArtboards().find((b) => b.id === id);
        // Dual-write core DocTree when wasm is up (**P6-15**).
        // When core already played this step, artboardOp new is best-effort.
        if (full) {
          try {
            const { coreArtboardOp } = await import('../viewport/corePaint.js');
            await coreArtboardOp({
              op: 'new',
              artboardId: id,
              name: full.name,
              x: full.x,
              y: full.y,
              width: full.width,
              height: full.height,
            });
          } catch {
            /* optional */
          }
        }
        st.setStatusMessage(`script newArtboard ${id}`);
        globalThis.dispatchEvent(new CustomEvent('psy:artboards-changed'));
        try {
          const { isActionsRecording, recordActionStep } = await import(
            '../panels/actions/actionsSession.js'
          );
          if (isActionsRecording()) {
            recordActionStep('newArtboard', `New Artboard “${name ?? id}”`, {
              artboardId: id,
              name: name ?? 'Artboard',
              width,
              height,
            });
          }
        } catch {
          /* optional */
        }
        return;
      }
      case 'setArtboardMembership': {
        const { setLayerArtboardMembership } = await import(
          '../panels/artboards/artboardsSession.js'
        );
        const lid = str('layerId') || d.activeLayerId;
        if (!lid) throw new Error('setArtboardMembership: layerId required');
        const bid = str('artboardId');
        setLayerArtboardMembership(lid, bid || null);
        try {
          const { coreArtboardOp } = await import('../viewport/corePaint.js');
          // Empty string / omit clears (wasm filters empty → None).
          await coreArtboardOp({
            op: 'setMembership',
            layerId: lid,
            artboardId: bid || '',
          });
        } catch {
          /* optional */
        }
        st.setStatusMessage(
          `script membership ${lid} → ${bid || '(clear)'}`,
        );
        try {
          const { isActionsRecording, recordActionStep } = await import(
            '../panels/actions/actionsSession.js'
          );
          if (isActionsRecording()) {
            recordActionStep(
              'setArtboardMembership',
              `Membership ${lid} → ${bid || '(clear)'}`,
              { layerId: lid, artboardId: bid || null },
            );
          }
        } catch {
          /* optional */
        }
        return;
      }
      case 'convertProfile': {
        // Host path: tag working space (assign) — full pixel convert is menu Edit ▸ Convert.
        // Scripts accept profileId aliases matching WorkingSpace / seed name.
        const raw = (str('profileId') || str('to') || 'srgb').toLowerCase();
        const space =
          raw === 'adobergb' || raw === 'adobe' || raw === 'adobe_rgb'
            ? 'adobeRgb'
            : raw === 'displayp3' || raw === 'p3' || raw === 'display_p3'
              ? 'displayP3'
              : raw === 'untagged'
                ? 'untagged'
                : 'srgb';
        try {
          const { assignProfile, profileStatusLine } = await import(
            '../color/profileSession.js'
          );
          assignProfile(space);
          st.setDocument({
            ...st.document,
            colorSpace: space,
            revision: st.document.revision + 1,
            dirty: true,
          });
          st.setStatusMessage(
            `script convertProfile: ${space} · ${profileStatusLine()}`,
          );
        } catch {
          st.setDocument({
            ...st.document,
            colorSpace: space,
            revision: st.document.revision + 1,
            dirty: true,
          });
          st.setStatusMessage(`script convertProfile: tagged ${space}`);
        }
        try {
          const { isActionsRecording, recordActionStep } = await import(
            '../panels/actions/actionsSession.js'
          );
          if (isActionsRecording()) {
            recordActionStep('convertProfile', `Convert Profile ${space}`, {
              profileId: space,
            });
          }
        } catch {
          /* optional */
        }
        return;
      }
      case 'paintStroke':
      case 'liquifyCommit': {
        // Full dab/mesh replay is core play_action_with_paint; host path is honest.
        const dabs = params.dabs;
        const n = Array.isArray(dabs) ? dabs.length : 0;
        st.setStatusMessage(
          `script ${commandId}: accepted (${n} dab(s)/mesh — pixel replay via core Actions when available)`,
        );
        return;
      }
      default:
        throw new Error(`uiScriptBridge: unhandled ${commandId}`);
    }
  };
}

/**
 * Run a JSON script document: `{ "steps": [ { "commandId", "params"? } ] }`.
 * Filesystem-capable host for export/open steps.
 */
export async function runUiScriptJson(
  jsonText: string,
): Promise<{ ok: number; failed: number; log: readonly string[] }> {
  const { ScriptHost } = await import('@psyclone/scripting');
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch (e) {
    throw new Error(`script JSON: ${e instanceof Error ? e.message : String(e)}`);
  }
  const steps = (parsed as { steps?: unknown }).steps;
  if (!Array.isArray(steps) || steps.length === 0) {
    throw new Error('script JSON needs non-empty "steps" array');
  }
  const host = new ScriptHost(createUiScriptHandler(), ['filesystem']);
  let ok = 0;
  let failed = 0;
  const log: string[] = [];
  for (const step of steps) {
    if (!step || typeof step !== 'object') {
      failed += 1;
      log.push('skip: bad step');
      continue;
    }
    const commandId = String((step as { commandId?: string }).commandId ?? '');
    const params =
      ((step as { params?: Record<string, unknown> }).params as Record<
        string,
        unknown
      >) ?? {};
    try {
      await host.runCommand(commandId, params);
      ok += 1;
      log.push(`ok ${commandId}`);
    } catch (e) {
      failed += 1;
      log.push(
        `fail ${commandId}: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }
  return { ok, failed, log };
}
