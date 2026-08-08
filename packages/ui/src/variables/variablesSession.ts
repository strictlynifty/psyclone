/**
 * Variables host session — **P6-08**.
 * Spreadsheet-like name/value rows + layer bindings (chrome only; Rule 2).
 */

import type { VariableBinding, VariableRow } from '../dialogs/Variables.js';

let rows: VariableRow[] = [];
let bindings: VariableBinding[] = [];

export function getVariableRows(): readonly VariableRow[] {
  return rows.map((r) => ({ ...r }));
}

export function setVariableRows(next: readonly VariableRow[]): void {
  rows = next.map((r) => ({ name: r.name, value: r.value }));
}

export function getVariableBindings(): readonly VariableBinding[] {
  return bindings.map((b) => ({ ...b }));
}

export function setVariableBindings(next: readonly VariableBinding[]): void {
  bindings = next.map((b) => ({ ...b }));
}

export function clearVariablesSession(): void {
  rows = [];
  bindings = [];
}

/** Add a binding for active layer if not duplicate. */
export function addVariableBinding(b: VariableBinding): void {
  if (
    bindings.some(
      (x) =>
        x.layerId === b.layerId &&
        x.variable === b.variable &&
        x.target === b.target,
    )
  ) {
    return;
  }
  bindings = [...bindings, b];
}
