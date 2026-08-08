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
        st.setLayerOpacity(id, Math.max(0, Math.min(255, Math.round(num('opacity', 255)))));
        return;
      }
      case 'setLayerVisible': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('setLayerVisible: layerId required');
        st.setLayerVisible(id, bool('visible'));
        try {
          const { coreSetLayerVisible, isCorePaintAvailable } = await import(
            '../viewport/corePaint.js'
          );
          if (isCorePaintAvailable()) {
            await coreSetLayerVisible(id, bool('visible'));
          }
        } catch {
          /* core optional */
        }
        return;
      }
      case 'setLayerName': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('setLayerName: layerId required');
        st.renameLayer(id, str('name') || 'Layer');
        return;
      }
      case 'setBlendMode': {
        const id = str('layerId') || d.activeLayerId;
        if (!id) throw new Error('setBlendMode: layerId required');
        const mode = str('blendMode') || 'norm';
        const L = d.layers[id];
        if (!L) throw new Error('setBlendMode: missing layer');
        st.setDocument({
          ...d,
          layers: {
            ...d.layers,
            [id]: { ...L, blendMode: mode.padEnd(4, ' ').slice(0, 4) },
          },
          revision: d.revision + 1,
          dirty: true,
        });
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
      case 'applyFilter': {
        const name = str('name') || str('filterId') || 'gaussianBlur';
        st.setStatusMessage(`script applyFilter: ${name} (param accepted; play via Filter menu)`);
        return;
      }
      case 'resizeDocument': {
        try {
          const { runCommand, asCommandId } = await import('@psyclone/ui-state');
          // Image size command prompts; set status with intended size.
          st.setStatusMessage(
            `script resizeDocument: ${num('width')}×${num('height')} — use Image ▸ Image Size for interactive resize`,
          );
          void runCommand;
          void asCommandId;
        } catch {
          /* */
        }
        return;
      }
      case 'applyLayerComp': {
        const id = num('compId');
        const { applyComp } = await import('../panels/comps/compsSession.js');
        const map = applyComp(id);
        if (!map) throw new Error(`applyLayerComp: unknown ${id}`);
        for (const [layerId, visible] of map) {
          st.setLayerVisible(layerId, visible);
        }
        st.setStatusMessage(`script applied Layer Comp #${id}`);
        globalThis.dispatchEvent(new CustomEvent('psy:comps-changed'));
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
        const { newArtboard } = await import('../panels/artboards/artboardsSession.js');
        const id = newArtboard({
          name: str('name') || undefined,
          width: num('width', 800) || undefined,
          height: num('height', 600) || undefined,
        });
        st.setStatusMessage(`script newArtboard ${id}`);
        globalThis.dispatchEvent(new CustomEvent('psy:artboards-changed'));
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
        st.setStatusMessage(
          `script membership ${lid} → ${bid || '(clear)'}`,
        );
        return;
      }
      case 'convertProfile': {
        st.setStatusMessage(
          `script convertProfile: ${str('profileId') || 'srgb'} (use Edit ▸ Convert to Profile)`,
        );
        return;
      }
      case 'paintStroke':
      case 'liquifyCommit':
      case 'galleryFilter': {
        st.setStatusMessage(
          `script ${commandId}: accepted (pixel path is paint-host / modal; not headless)`,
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
