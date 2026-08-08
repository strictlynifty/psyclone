/**
 * Layer comps host session — **P6-14**.
 * Visibility capture only (pixel appearance stays on paint host). Rule 2: no pixels.
 */

import type { CompRow } from './CompsPanel.js';

export interface CompRecord {
  id: number;
  name: string;
  visibility: boolean;
  position: boolean;
  appearance: boolean;
  /** layerId → visible */
  states: Map<string, boolean>;
}

let nextId = 1;
let comps: CompRecord[] = [];
let lastApplied: number | null = null;

export function listComps(): readonly CompRow[] {
  return comps.map((c) => ({
    id: c.id,
    name: c.name,
    visibility: c.visibility,
    position: c.position,
    appearance: c.appearance,
  }));
}

export function compsLastApplied(): number | null {
  return lastApplied;
}

export function clearCompsSession(): void {
  comps = [];
  lastApplied = null;
  nextId = 1;
}

/** Capture visibility from a layer map (id → visible). */
export function newComp(
  name: string,
  layerVisibility: ReadonlyMap<string, boolean> | Record<string, boolean>,
): number {
  const id = nextId++;
  const states = new Map<string, boolean>();
  if (layerVisibility instanceof Map) {
    for (const [k, v] of layerVisibility) states.set(k, v);
  } else {
    for (const [k, v] of Object.entries(layerVisibility)) states.set(k, v);
  }
  comps.push({
    id,
    name: name || `Comp ${id}`,
    visibility: true,
    position: false,
    appearance: false,
    states,
  });
  return id;
}

export function updateComp(
  id: number,
  layerVisibility: ReadonlyMap<string, boolean> | Record<string, boolean>,
): boolean {
  const c = comps.find((x) => x.id === id);
  if (!c) return false;
  c.states = new Map();
  if (layerVisibility instanceof Map) {
    for (const [k, v] of layerVisibility) c.states.set(k, v);
  } else {
    for (const [k, v] of Object.entries(layerVisibility)) c.states.set(k, v);
  }
  return true;
}

export function deleteComp(id: number): boolean {
  const before = comps.length;
  comps = comps.filter((c) => c.id !== id);
  if (comps.length === before) return false;
  if (lastApplied === id) lastApplied = null;
  return true;
}

/** Returns visibility map to apply, or null if missing. */
export function applyComp(id: number): Map<string, boolean> | null {
  const c = comps.find((x) => x.id === id);
  if (!c) return null;
  lastApplied = id;
  return new Map(c.states);
}

/** Full records for PSD 1065+cmls export (**P6-14**). */
export function getCompsForExport(): readonly CompRecord[] {
  return comps.map((c) => ({
    ...c,
    states: new Map(c.states),
  }));
}

/**
 * Seed session from PSD IR 1065 (+ optional cmls enables) on open (**P6-14**).
 *
 * @param mirrorPixelIds pixel layer ids in the same order as
 *   `collectPixelLayers` / `layerCompEnables[].layerIndex`
 */
export function seedCompsFromIngest(
  rows: readonly {
    id: number;
    name: string;
    capturedInfo: number;
    comment?: string;
  }[],
  opts?: {
    readonly mirrorPixelIds?: readonly string[];
    readonly layerEnables?: readonly {
      readonly layerIndex: number;
      readonly enabledByComp: ReadonlyMap<number, boolean>;
    }[];
  },
): number {
  clearCompsSession();
  let maxId = 0;
  const ids = opts?.mirrorPixelIds ?? [];
  for (const row of rows) {
    if (row.id > maxId) maxId = row.id;
    const visibility = (row.capturedInfo & 1) !== 0;
    const position = (row.capturedInfo & 2) !== 0;
    const appearance = (row.capturedInfo & 4) !== 0;
    const states = new Map<string, boolean>();
    if (opts?.layerEnables && ids.length > 0) {
      for (const le of opts.layerEnables) {
        const lid = ids[le.layerIndex];
        if (!lid) continue;
        const en = le.enabledByComp.get(row.id);
        if (en !== undefined) states.set(lid, en);
      }
    }
    comps.push({
      id: row.id,
      name: row.name || `Comp ${row.id}`,
      visibility: visibility || true,
      position,
      appearance,
      states,
    });
  }
  nextId = maxId + 1;
  return comps.length;
}
