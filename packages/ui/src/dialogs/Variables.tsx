/**
 * Variables / data-driven graphics — **P6-08**.
 * Maps spreadsheet-like variables onto layer names / text / visibility.
 * No pixels in React state (Rule 2).
 */

import type { ReactNode } from 'react';

export interface VariableRow {
  readonly name: string;
  readonly value: string;
}

export interface VariableBinding {
  readonly variable: string;
  /** layer name, text content, or visibility */
  readonly target: 'layerName' | 'textContent' | 'visibility';
  readonly layerId: string;
}

export interface VariablesDialogProps {
  open: boolean;
  rows: readonly VariableRow[];
  bindings: readonly VariableBinding[];
  onRowsChange: (rows: VariableRow[]) => void;
  onBindingsChange: (b: VariableBinding[]) => void;
  onApply: () => void;
  onCancel: () => void;
  onExportLayers: () => void;
}

export function VariablesDialog({
  open,
  rows,
  bindings,
  onRowsChange,
  onBindingsChange,
  onApply,
  onCancel,
  onExportLayers,
}: VariablesDialogProps): ReactNode {
  if (!open) return null;
  return (
    <div role="dialog" aria-label="Variables" data-testid="variables-dialog">
      <h2>Variables</h2>
      <table>
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">Value</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.name + i}>
              <td>
                <input
                  aria-label={`Variable name ${i}`}
                  value={r.name}
                  onChange={(e) => {
                    const next = rows.slice();
                    next[i] = { name: e.target.value, value: r.value };
                    onRowsChange(next);
                  }}
                />
              </td>
              <td>
                <input
                  aria-label={`Variable value ${i}`}
                  value={r.value}
                  onChange={(e) => {
                    const next = rows.slice();
                    next[i] = { name: r.name, value: e.target.value };
                    onRowsChange(next);
                  }}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button
        type="button"
        onClick={() => onRowsChange([...rows, { name: `var${rows.length + 1}`, value: '' }])}
      >
        Add variable
      </button>
      <h3>Bindings ({bindings.length})</h3>
      <ul>
        {bindings.map((b, i) => (
          <li key={`${b.layerId}-${b.variable}-${i}`}>
            {b.variable} → {b.target} on {b.layerId}
            <button
              type="button"
              aria-label={`Remove binding ${i}`}
              onClick={() => onBindingsChange(bindings.filter((_, j) => j !== i))}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
      <footer>
        <button type="button" onClick={onExportLayers}>
          Export Layers to Files…
        </button>
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
        <button type="button" onClick={onApply}>
          Apply
        </button>
      </footer>
    </div>
  );
}

/** Pure apply: substitute `{var}` tokens in a template (adversarial: unknown stays). */
export function substituteVariables(
  template: string,
  rows: readonly VariableRow[],
): string {
  let out = template;
  for (const r of rows) {
    if (!r.name) continue;
    const re = new RegExp(`\\{${escapeReg(r.name)}\\}`, 'g');
    out = out.replace(re, r.value);
  }
  return out;
}

function escapeReg(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Export Layers to Files naming plan (no I/O here).
 */
export function exportLayerFileNames(
  layerNames: readonly string[],
  pattern: string,
  rows: readonly VariableRow[],
): string[] {
  return layerNames.map((name, i) => {
    const withLayer = pattern
      .replace(/\{layer\}/gi, name)
      .replace(/\{index\}/gi, String(i + 1).padStart(3, '0'));
    return substituteVariables(withLayer, rows);
  });
}
