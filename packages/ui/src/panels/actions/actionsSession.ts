/**
 * Actions session — **P6-02** host-side record/play state.
 * Rule 2: numbers and command ids only; no pixels.
 *
 * Play dispatches known recordable command ids via optional handlers.
 * Structural DocTree play lives in Rust (`play_action` / `play_action_with_paint`);
 * the UI path maps a subset onto existing shell/core commands.
 */

import { useSessionStore } from '@psyclone/ui-state';

import type { ActionSet, ActionStep } from './ActionsPanel.js';

export interface RecordedActionStep extends ActionStep {
  readonly commandId: string;
  readonly params: Record<string, unknown>;
}

export interface NamedAction {
  readonly name: string;
  readonly steps: RecordedActionStep[];
}

export interface ActionSetState {
  readonly name: string;
  readonly actions: NamedAction[];
}

export type ActionPlayHandler = (
  commandId: string,
  params: Record<string, unknown>,
) => Promise<void> | void;

let recording = false;
let sets: ActionSetState[] = [
  {
    name: 'Default',
    actions: [
      {
        name: 'Demo: Hide & show active layer',
        steps: [
          {
            id: 'demo-1',
            label: 'Set Layer Visible false',
            enabled: true,
            modal: false,
            commandId: 'setLayerVisible',
            params: { visible: false },
          },
          {
            id: 'demo-2',
            label: 'Set Layer Visible true',
            enabled: true,
            modal: false,
            commandId: 'setLayerVisible',
            params: { visible: true },
          },
        ],
      },
    ],
  },
];
let currentSet = 'Default';
let currentAction = 'Demo: Hide & show active layer';
let stepSeq = 100;
let playHandler: ActionPlayHandler | null = null;

export function setActionPlayHandler(h: ActionPlayHandler | null): void {
  playHandler = h;
}

export function isActionsRecording(): boolean {
  return recording;
}

export function toggleActionsRecording(): boolean {
  recording = !recording;
  return recording;
}

export function getActionSets(): readonly ActionSet[] {
  return sets.map((s) => ({
    name: s.name,
    actions: s.actions.map((a) => ({
      name: a.name,
      steps: a.steps.map((st) => ({
        id: st.id,
        label: st.label,
        enabled: st.enabled,
        modal: st.modal,
      })),
    })),
  }));
}

export function getActionSetsRaw(): readonly ActionSetState[] {
  return sets;
}

/** Current Actions panel selection (for Automate ▸ Play Current Action). */
export function getCurrentActionNames(): {
  setName: string;
  actionName: string;
} {
  return { setName: currentSet, actionName: currentAction };
}

export function setCurrentAction(setName: string, actionName: string): void {
  if (sets.some((s) => s.name === setName)) currentSet = setName;
  const set = sets.find((s) => s.name === currentSet);
  if (set?.actions.some((a) => a.name === actionName)) {
    currentAction = actionName;
  }
}

/** Append a step while recording (no-op when not recording). */
export function recordActionStep(
  commandId: string,
  label: string,
  params: Record<string, unknown> = {},
  modal = false,
): void {
  if (!recording) return;
  const set = sets.find((s) => s.name === currentSet);
  if (!set) return;
  let action = set.actions.find((a) => a.name === currentAction);
  if (!action) {
    action = { name: currentAction || 'Untitled', steps: [] };
    set.actions.push(action);
  }
  stepSeq += 1;
  action.steps.push({
    id: `step-${stepSeq}`,
    label: label || commandId,
    enabled: true,
    modal,
    commandId,
    params: { ...params },
  });
}

export function toggleActionStep(stepId: string, enabled: boolean): void {
  for (const s of sets) {
    for (const a of s.actions) {
      const st = a.steps.find((x) => x.id === stepId);
      if (st) {
        (st as { enabled: boolean }).enabled = enabled;
        return;
      }
    }
  }
}

export function ensureRecordingAction(name: string): void {
  currentAction = name || 'Untitled';
  const set = sets.find((s) => s.name === currentSet);
  if (!set) return;
  if (!set.actions.some((a) => a.name === currentAction)) {
    set.actions.push({ name: currentAction, steps: [] });
  }
}

export function newBlankAction(name = 'New Action'): void {
  const set = sets.find((s) => s.name === currentSet) ?? sets[0];
  if (!set) return;
  let n = name;
  let i = 1;
  while (set.actions.some((a) => a.name === n)) {
    i += 1;
    n = `${name} ${i}`;
  }
  set.actions.push({ name: n, steps: [] });
  currentAction = n;
}

/** Export current action as Automate JSON script (`{ steps: [...] }`). */
export function exportActionJson(
  setName: string,
  actionName: string,
): string | null {
  const set = sets.find((s) => s.name === setName);
  const action = set?.actions.find((a) => a.name === actionName);
  if (!action) return null;
  return JSON.stringify(
    {
      name: action.name,
      steps: action.steps
        .filter((st) => st.enabled)
        .map((st) => ({
          commandId: st.commandId,
          params: st.params,
        })),
    },
    null,
    2,
  );
}

/** Import JSON steps into a new action (or replace empty current). */
export function importActionJson(
  jsonText: string,
  nameHint = 'Imported Action',
): { ok: boolean; message: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch (e) {
    return {
      ok: false,
      message: `JSON: ${e instanceof Error ? e.message : String(e)}`,
    };
  }
  const obj = parsed as { name?: string; steps?: unknown };
  if (!Array.isArray(obj.steps) || obj.steps.length === 0) {
    return { ok: false, message: 'Need non-empty "steps" array' };
  }
  const steps: RecordedActionStep[] = [];
  for (const raw of obj.steps) {
    if (!raw || typeof raw !== 'object') continue;
    const commandId = String(
      (raw as { commandId?: string }).commandId ?? '',
    );
    if (!commandId) continue;
    stepSeq += 1;
    steps.push({
      id: `step-${stepSeq}`,
      label: commandId,
      enabled: true,
      modal: false,
      commandId,
      params: {
        ...(((raw as { params?: Record<string, unknown> }).params as Record<
          string,
          unknown
        >) ?? {}),
      },
    });
  }
  if (steps.length === 0) {
    return { ok: false, message: 'No valid steps' };
  }
  const set = sets.find((s) => s.name === currentSet) ?? sets[0];
  if (!set) return { ok: false, message: 'No action set' };
  let n = (obj.name && String(obj.name).trim()) || nameHint;
  let i = 1;
  while (set.actions.some((a) => a.name === n)) {
    i += 1;
    n = `${nameHint} ${i}`;
  }
  set.actions.push({ name: n, steps });
  currentAction = n;
  return { ok: true, message: `Imported “${n}” (${steps.length} steps)` };
}

export function deleteAction(setName: string, actionName: string): boolean {
  const set = sets.find((s) => s.name === setName);
  if (!set) return false;
  const before = set.actions.length;
  set.actions = set.actions.filter((a) => a.name !== actionName);
  if (set.actions.length === before) return false;
  if (currentAction === actionName) {
    currentAction = set.actions[0]?.name ?? '';
  }
  return true;
}

export function clearActionSteps(setName: string, actionName: string): boolean {
  const set = sets.find((s) => s.name === setName);
  const action = set?.actions.find((a) => a.name === actionName);
  if (!action) return false;
  action.steps = [];
  return true;
}

/**
 * Apply structural Action steps to the React session mirror only.
 *
 * Adversarial: `corePlayAction` mutates wasm DocTree + paint but never touches
 * Zustand — Layers panel and status chrome stayed stale after Play. Call this
 * after a successful core play (does not re-hit core; does not re-record).
 */
export function applyActionStepsToSessionMirror(
  steps: readonly RecordedActionStep[],
): number {
  let n = 0;
  for (const step of steps) {
    if (!step.enabled) continue;
    // Re-read store each step — prior mutations must not be overwritten by a
    // stale snapshot (adversarial: label then smartPlacement in one play).
    const st = useSessionStore.getState();
    const p = step.params;
    const str = (k: string): string => String(p[k] ?? '');
    const num = (k: string, fallback = 0): number => {
      const v = Number(p[k]);
      return Number.isFinite(v) ? v : fallback;
    };
    const layerId = (): string | null =>
      str('layerId') || st.document.activeLayerId;

    switch (step.commandId) {
      case 'setLayerVisible': {
        const id = layerId();
        if (!id) break;
        const visible =
          p.visible === undefined ? true : Boolean(p.visible);
        st.setLayerVisible(id, visible);
        n += 1;
        break;
      }
      case 'setLayerOpacity': {
        const id = layerId();
        if (!id) break;
        st.setLayerOpacity(
          id,
          Math.max(0, Math.min(255, Math.round(num('opacity', 255)))),
        );
        n += 1;
        break;
      }
      case 'setLayerFillOpacity': {
        const id = layerId();
        if (!id) break;
        st.setLayerFillOpacity(
          id,
          Math.max(0, Math.min(255, Math.round(num('fillOpacity', 255)))),
        );
        n += 1;
        break;
      }
      case 'setBlendMode': {
        const id = layerId();
        if (!id) break;
        const mode = (str('blendMode') || 'norm').padEnd(4, ' ').slice(0, 4);
        st.setLayerBlendMode(id, mode);
        n += 1;
        break;
      }
      case 'setLayerClipping': {
        const id = layerId();
        if (!id) break;
        const clipping =
          p.clipping === undefined ? true : Boolean(p.clipping);
        st.setLayerClipping(id, clipping);
        n += 1;
        break;
      }
      case 'setLayerMaskParams': {
        const id = layerId();
        if (!id) break;
        const density =
          p.density === undefined
            ? undefined
            : Math.max(0, Math.min(255, Math.round(num('density', 255))));
        const feather =
          p.feather === undefined ? undefined : num('feather', 0);
        if (density === undefined && feather === undefined) break;
        const L = st.document.layers[id];
        st.setLayerMaskMeta(id, {
          hasLayerMask: true,
          maskDensity: density ?? L?.maskDensity ?? 255,
          maskFeather: feather ?? L?.maskFeather ?? 0,
        });
        n += 1;
        break;
      }
      case 'setLayerName': {
        const id = layerId();
        if (!id) break;
        const name = str('name') || 'Layer';
        st.renameLayer(id, name);
        n += 1;
        break;
      }
      case 'deleteLayer': {
        const id = layerId();
        if (!id) break;
        if (st.removeLayer(id)) n += 1;
        break;
      }
      case 'mergeDown': {
        const id = layerId();
        if (!id) break;
        if (st.mergeDownLayer(id)) n += 1;
        break;
      }
      case 'duplicateLayer': {
        const src = layerId();
        if (!src) break;
        const dest = str('destLayerId') || str('newLayerId') || undefined;
        if (st.duplicateLayerStructure(src, dest || undefined)) n += 1;
        break;
      }
      case 'reorderLayer': {
        const id = layerId();
        if (!id) break;
        const towardTop =
          p.towardTop === undefined ? true : Boolean(p.towardTop);
        if (st.reorderLayer(id, towardTop)) n += 1;
        break;
      }
      case 'flattenVisible': {
        // Keep dest (or first visible non-group root); drop other roots.
        const roots = st.document.roots;
        const dest =
          str('destLayerId') ||
          roots.find((id) => {
            const L = st.document.layers[id];
            return !!L && L.visible !== false && L.kind !== 'group';
          }) ||
          roots[0] ||
          null;
        if (!dest) break;
        for (const id of roots) {
          if (id === dest) continue;
          st.removeLayer(id);
        }
        st.setActiveLayer(dest);
        n += 1;
        break;
      }
      case 'setLayerLocked': {
        const id = layerId();
        if (!id) break;
        const locked =
          p.locked === undefined ? true : Boolean(p.locked);
        st.setLayerLocked(id, locked);
        n += 1;
        break;
      }
      case 'setLayerColorLabel': {
        const id = layerId();
        if (!id) break;
        const colorLabel = Math.max(
          0,
          Math.min(7, Math.round(num('colorLabel', 0))),
        );
        st.setLayerColorLabel(id, colorLabel);
        n += 1;
        break;
      }
      case 'setSmartPlacement': {
        const id = layerId();
        if (!id) break;
        const L = st.document.layers[id];
        if (!L) break;
        const x = Math.round(num('x', L.smartPlacement?.x ?? 0));
        const y = Math.round(num('y', L.smartPlacement?.y ?? 0));
        const width = Math.max(
          1,
          Math.round(num('width', L.smartPlacement?.width ?? 1)),
        );
        const height = Math.max(
          1,
          Math.round(num('height', L.smartPlacement?.height ?? 1)),
        );
        const rotationDeg = num(
          'rotationDeg',
          L.smartPlacement?.rotationDeg ?? 0,
        );
        st.setDocument({
          ...st.document,
          layers: {
            ...st.document.layers,
            [id]: {
              ...L,
              smartPlacement: {
                x,
                y,
                width,
                height,
                rotationDeg,
              },
            },
          },
          revision: st.document.revision + 1,
          dirty: true,
        });
        n += 1;
        break;
      }
      case 'newLayer': {
        // Prefer fixed layerId from record so re-play is idempotent.
        const id = str('layerId');
        const name = str('name') || 'Layer';
        const previewColor = str('previewColor') || '#888888';
        if (id && st.document.layers[id]) {
          st.setActiveLayer(id);
          n += 1;
          break;
        }
        if (id) {
          // Insert with recorded id (Action re-play / dual-write paint ensure).
          const layer = {
            id,
            name,
            visible: true,
            locked: false,
            kind: 'pixel' as const,
            opacity: 255,
            blendMode: 'norm',
            clipping: false,
            parent: null,
            colorLabel: 0,
            previewColor,
          };
          st.setDocument({
            ...st.document,
            roots: [...st.document.roots, id],
            layers: { ...st.document.layers, [id]: layer },
            activeLayerId: id,
            revision: st.document.revision + 1,
            dirty: true,
          });
        } else {
          st.addLayer(name, previewColor);
        }
        n += 1;
        break;
      }
      case 'newGroup': {
        const id = str('groupId') || str('layerId');
        const name = str('name') || 'Group';
        if (id && st.document.layers[id]) {
          st.setActiveLayer(id);
          n += 1;
          break;
        }
        if (id) {
          const layer = {
            id,
            name,
            visible: true,
            locked: false,
            kind: 'group' as const,
            opacity: 255,
            blendMode: 'pass',
            clipping: false,
            parent: null,
            colorLabel: 0,
            children: [] as string[],
          };
          st.setDocument({
            ...st.document,
            roots: [...st.document.roots, id],
            layers: { ...st.document.layers, [id]: layer },
            activeLayerId: id,
            revision: st.document.revision + 1,
            dirty: true,
          });
        } else {
          st.addGroup(name);
        }
        n += 1;
        break;
      }
      case 'cropDocument': {
        const width = Math.max(1, Math.round(num('width', st.document.width)));
        const height = Math.max(
          1,
          Math.round(num('height', st.document.height)),
        );
        st.setDocument({
          ...st.document,
          width,
          height,
          revision: st.document.revision + 1,
          dirty: true,
        });
        st.setSelection(null);
        n += 1;
        break;
      }
      case 'selectAll': {
        const w = Math.max(1, st.document.width);
        const h = Math.max(1, st.document.height);
        st.setSelection({ x: 0, y: 0, width: w, height: h });
        n += 1;
        break;
      }
      case 'deselect': {
        st.setSelection(null);
        n += 1;
        break;
      }
      case 'selectRect': {
        const x = Math.round(num('x', 0));
        const y = Math.round(num('y', 0));
        const width = Math.max(0, Math.round(num('width', 0)));
        const height = Math.max(0, Math.round(num('height', 0)));
        if (width < 1 || height < 1) {
          st.setSelection(null);
        } else {
          st.setSelection({ x, y, width, height });
        }
        n += 1;
        break;
      }
      case 'selectInverse': {
        // Soft masks live in paint; for AABB session chrome invert within canvas.
        const sel = st.selection;
        const dw = st.document.width;
        const dh = st.document.height;
        if (!sel || sel.width < 1 || sel.height < 1) {
          st.setSelection({ x: 0, y: 0, width: dw, height: dh });
        } else if (
          sel.x <= 0 &&
          sel.y <= 0 &&
          sel.width >= dw &&
          sel.height >= dh
        ) {
          st.setSelection(null);
        } else {
          // Honest partial: keep selection AABB (paint invert is source of truth).
          st.setSelection({ ...sel });
        }
        n += 1;
        break;
      }
      case 'selectModify': {
        // AABB chrome for expand/contract only; soft ops leave AABB unchanged.
        const op = String(p.op ?? p.mode ?? 'expand').toLowerCase();
        const param = Math.max(0, Math.round(num('param', num('px', 1))));
        const sel = st.selection;
        if (sel && (op === 'expand' || op === 'contract')) {
          const dw = st.document.width;
          const dh = st.document.height;
          if (op === 'expand') {
            const x = Math.max(0, sel.x - param);
            const y = Math.max(0, sel.y - param);
            const x1 = Math.min(dw, sel.x + sel.width + param);
            const y1 = Math.min(dh, sel.y + sel.height + param);
            st.setSelection({
              x,
              y,
              width: Math.max(1, x1 - x),
              height: Math.max(1, y1 - y),
            });
          } else {
            const half = Math.min(
              param,
              Math.floor(sel.width / 2),
              Math.floor(sel.height / 2),
            );
            st.setSelection({
              x: sel.x + half,
              y: sel.y + half,
              width: Math.max(1, sel.width - half * 2),
              height: Math.max(1, sel.height - half * 2),
            });
          }
        }
        // feather/grow/smooth/border: paint owns mask; leave chrome AABB.
        n += 1;
        break;
      }
      case 'selectMagicWand': {
        // Seed-only chrome: paint owns the soft mask; mark a 1×1 seed AABB.
        const x = Math.round(num('x', 0));
        const y = Math.round(num('y', 0));
        st.setSelection({ x, y, width: 1, height: 1 });
        n += 1;
        break;
      }
      case 'selectTransparency': {
        // Soft alpha mask is paint-side; full-canvas AABB as honest chrome.
        st.setSelection({
          x: 0,
          y: 0,
          width: Math.max(1, st.document.width),
          height: Math.max(1, st.document.height),
        });
        n += 1;
        break;
      }
      case 'selectEllipse': {
        const x = Math.round(num('x', 0));
        const y = Math.round(num('y', 0));
        const width = Math.max(0, Math.round(num('width', 0)));
        const height = Math.max(0, Math.round(num('height', 0)));
        if (width < 1 || height < 1) {
          st.setSelection(null);
        } else {
          // AABB chrome for elliptical selection (paint owns soft disk).
          st.setSelection({ x, y, width, height });
        }
        n += 1;
        break;
      }
      case 'selectPolygon': {
        // Bounding box of vertices for chrome; paint owns polygon mask.
        const raw = p.coords;
        const coords = Array.isArray(raw)
          ? raw.map((v) => Math.round(Number(v))).filter((n) => Number.isFinite(n))
          : [];
        if (coords.length >= 6) {
          let minX = coords[0]!;
          let minY = coords[1]!;
          let maxX = minX;
          let maxY = minY;
          for (let i = 0; i + 1 < coords.length; i += 2) {
            const cx = coords[i]!;
            const cy = coords[i + 1]!;
            minX = Math.min(minX, cx);
            minY = Math.min(minY, cy);
            maxX = Math.max(maxX, cx);
            maxY = Math.max(maxY, cy);
          }
          st.setSelection({
            x: minX,
            y: minY,
            width: Math.max(1, maxX - minX),
            height: Math.max(1, maxY - minY),
          });
        }
        n += 1;
        break;
      }
      case 'addLayerMask':
      case 'revealAllLayerMask':
      case 'hideAllLayerMask': {
        const id = layerId();
        if (id) {
          st.setLayerMaskMeta(id, { hasLayerMask: true });
        }
        n += 1;
        break;
      }
      case 'applyLayerMask':
      case 'deleteLayerMask': {
        const id = layerId();
        if (id) {
          st.setLayerMaskMeta(id, { hasLayerMask: false });
        }
        n += 1;
        break;
      }
      case 'flipDocument':
      case 'flipLayer': {
        // Canvas size unchanged; paint dual-write owns pixels.
        st.setDocument({
          ...st.document,
          revision: st.document.revision + 1,
          dirty: true,
        });
        n += 1;
        break;
      }
      case 'rotateDocument': {
        let quarters = Math.round(num('quarters', 1));
        quarters = ((quarters % 4) + 4) % 4;
        let { width, height } = st.document;
        if (quarters % 2 === 1) {
          const t = width;
          width = height;
          height = t;
        }
        st.setDocument({
          ...st.document,
          width,
          height,
          revision: st.document.revision + 1,
          dirty: true,
        });
        st.setSelection(null);
        n += 1;
        break;
      }
      case 'resizeDocument': {
        const width = Math.max(1, Math.round(num('width', st.document.width)));
        const height = Math.max(
          1,
          Math.round(num('height', st.document.height)),
        );
        st.setDocument({
          ...st.document,
          width,
          height,
          revision: st.document.revision + 1,
          dirty: true,
        });
        n += 1;
        break;
      }
      case 'convertProfile': {
        const profileId = str('profileId') || 'srgb';
        const space =
          /display.?p3|p3/i.test(profileId)
            ? 'displayP3'
            : /adobe/i.test(profileId)
              ? 'adobeRgb'
              : 'srgb';
        st.setDocument({
          ...st.document,
          colorSpace: space,
          revision: st.document.revision + 1,
          dirty: true,
        });
        n += 1;
        break;
      }
      default:
        break;
    }
  }
  return n;
}

/** Present paint after core Action play (viewport canvas). */
async function presentAfterCorePlay(): Promise<void> {
  try {
    const { coreDocumentHasPixels, coreFlattenToCanvas } = await import(
      '../../viewport/corePaint.js'
    );
    if (!coreDocumentHasPixels()) return;
    const d = useSessionStore.getState().document;
    const canvas = globalThis.document?.querySelector?.<HTMLCanvasElement>(
      '[data-testid="document-canvas"]',
    );
    if (!canvas) return;
    const v = useSessionStore.getState().view;
    await coreFlattenToCanvas(canvas, d.width, d.height, v.zoom, v.panX, v.panY);
  } catch {
    /* optional present */
  }
}

export async function playNamedAction(
  setName: string,
  actionName: string,
): Promise<{ ok: boolean; message: string }> {
  const set = sets.find((s) => s.name === setName);
  const action = set?.actions.find((a) => a.name === actionName);
  if (!action) {
    return { ok: false, message: `Action not found: ${setName}/${actionName}` };
  }
  // Adversarial: never re-record while playing (even if Record is still on).
  const wasRecording = recording;
  recording = false;
  try {
    // Prefer wasm DocTree + paint play when core exposes playAction (**P6-02**).
    try {
      const { corePlayAction, isCorePaintAvailable } = await import(
        '../../viewport/corePaint.js'
      );
      if (isCorePaintAvailable()) {
        const ok = await corePlayAction({
          name: action.name,
          steps: action.steps.map((st) => ({
            commandId: st.commandId,
            params: st.params,
            enabled: st.enabled,
            modal: st.modal,
          })),
        });
        if (ok) {
          // Sync Layers/chrome mirror + viewport (core does not touch Zustand).
          applyActionStepsToSessionMirror(action.steps);
          await presentAfterCorePlay();
          // Host session residual (comps / artboards chrome) without re-applying
          // core-owned pixel/structural steps (those would double-mutate paint).
          if (playHandler) {
            for (const st of action.steps) {
              if (!st.enabled) continue;
              if (!needsHostSessionAfterCore(st.commandId)) continue;
              try {
                await playHandler(st.commandId, st.params);
              } catch {
                /* host residual best-effort */
              }
            }
          }
          const n = action.steps.filter((s) => s.enabled).length;
          return { ok: true, message: `Played ${n} step(s) via core` };
        }
      }
    } catch {
      /* fall through to host handler */
    }
    if (!playHandler) {
      return { ok: false, message: 'No action play handler registered' };
    }
    let n = 0;
    for (const st of action.steps) {
      if (!st.enabled) continue;
      try {
        await playHandler(st.commandId, st.params);
        n += 1;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        return { ok: false, message: `Step “${st.label}” failed: ${msg}` };
      }
    }
    return { ok: true, message: `Played ${n} step(s)` };
  } finally {
    recording = wasRecording;
  }
}

/**
 * Host chrome sessions that core DocTree play does not drive (UI comps/artboards).
 * Must not re-run core-owned blend/visibility/paint steps after core play.
 */
function needsHostSessionAfterCore(commandId: string): boolean {
  // Host chrome residual after core paint/DocTree play.
  // - applyLayerComp: re-apply host-captured visibility onto Zustand (and re-sync core).
  // - newArtboard / membership: ensureArtboard is idempotent on recorded id.
  // - newLayerComp: skip — host already holds comps created at record time;
  //   re-running would mint a second host-only id.
  switch (commandId) {
    case 'applyLayerComp':
    case 'newArtboard':
    case 'setArtboardMembership':
      return true;
    default:
      return false;
  }
}
