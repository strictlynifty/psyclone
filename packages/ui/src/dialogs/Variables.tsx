/**
 * Variables / data-driven graphics — **P6-08**.
 * Maps spreadsheet-like variables onto layer names / text / visibility.
 * No pixels in React state (Rule 2).
 */

import type { ReactNode } from 'react';

import { t } from '../i18n/index.js';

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
    <div
      role="dialog"
      aria-label={t('variables.title')}
      data-testid="variables-dialog"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 80,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0,0,0,0.45)',
      }}
    >
      <div
        style={{
          background: 'var(--psy-panel-bg, #2a2a2a)',
          padding: 16,
          minWidth: 360,
          maxWidth: 520,
          maxHeight: '80vh',
          overflow: 'auto',
          borderRadius: 6,
        }}
      >
        <h2>{t('variables.title')}</h2>
        <table>
          <thead>
            <tr>
              <th scope="col">{t('common.name')}</th>
              <th scope="col">{t('variables.value')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.name + i}>
                <td>
                  <input
                    aria-label={`${t('common.name')} ${i + 1}`}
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
                    aria-label={`${t('variables.value')} ${i + 1}`}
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
          onClick={() =>
            onRowsChange([...rows, { name: `var${rows.length + 1}`, value: '' }])
          }
        >
          {t('variables.add')}
        </button>
        <h3>
          {t('variables.bindings')} ({bindings.length})
        </h3>
        <ul>
          {bindings.map((b, i) => (
            <li key={`${b.layerId}-${b.variable}-${i}`}>
              {b.variable} → {b.target} on {b.layerId}
              <button
                type="button"
                aria-label={`${t('variables.removeBinding')} ${i + 1}`}
                onClick={() =>
                  onBindingsChange(bindings.filter((_, j) => j !== i))
                }
              >
                {t('common.delete')}
              </button>
            </li>
          ))}
        </ul>
        <footer style={{ display: 'flex', gap: 8, marginTop: 12 }}>
          <button type="button" onClick={onExportLayers}>
            {t('variables.exportLayers')}
          </button>
          <button type="button" onClick={onCancel}>
            {t('common.cancel')}
          </button>
          <button type="button" onClick={onApply}>
            {t('variables.apply')}
          </button>
        </footer>
      </div>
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
