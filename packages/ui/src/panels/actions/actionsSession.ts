/**
 * Actions session — **P6-02** host-side record/play state.
 * Rule 2: numbers and command ids only; no pixels.
 *
 * Play dispatches known recordable command ids via optional handlers.
 * Structural DocTree play lives in Rust (`play_action` / `play_action_with_paint`);
 * the UI path maps a subset onto existing shell/core commands.
 */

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
