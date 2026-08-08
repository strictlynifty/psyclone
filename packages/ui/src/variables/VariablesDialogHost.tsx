/**
 * Variables dialog host — **P6-08**.
 * Applies bindings to mirror layer names / visibility / type text (no React pixels).
 */

import { useEffect, useState, type ReactNode } from 'react';

import { asCommandId, runCommand, useSessionStore } from '@psyclone/ui-state';

import {
  VariablesDialog,
  substituteVariables,
  type VariableBinding,
  type VariableRow,
} from '../dialogs/Variables.js';
import {
  getVariableBindings,
  getVariableRows,
  setVariableBindings,
  setVariableRows,
} from './variablesSession.js';

export function VariablesDialogHost({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}): ReactNode {
  const [rows, setRows] = useState<VariableRow[]>([]);
  const [bindings, setBindings] = useState<VariableBinding[]>([]);

  useEffect(() => {
    if (!open) return;
    setRows([...getVariableRows()]);
    setBindings([...getVariableBindings()]);
  }, [open]);

  return (
    <VariablesDialog
      open={open}
      rows={rows}
      bindings={bindings}
      onRowsChange={(next) => {
        setRows(next);
        setVariableRows(next);
      }}
      onBindingsChange={(next) => {
        setBindings(next);
        setVariableBindings(next);
      }}
      onCancel={onClose}
      onExportLayers={() => {
        onClose();
        void runCommand(asCommandId('file.exportLayers'));
      }}
      onApply={() => {
        applyVariableBindings(rows, bindings);
        setVariableRows(rows);
        setVariableBindings(bindings);
        useSessionStore
          .getState()
          .setStatusMessage(
            `Variables applied (${rows.length} row(s), ${bindings.length} binding(s))`,
          );
        onClose();
      }}
    />
  );
}

function applyVariableBindings(
  rows: readonly VariableRow[],
  bindings: readonly VariableBinding[],
): void {
  const st = useSessionStore.getState();
  const d = st.document;
  let layers = { ...d.layers };
  for (const b of bindings) {
    const L = layers[b.layerId];
    if (!L) continue;
    const raw = rows.find((r) => r.name === b.variable)?.value ?? '';
    if (b.target === 'layerName') {
      const name = substituteVariables(raw || `{${b.variable}}`, rows);
      layers = { ...layers, [b.layerId]: { ...L, name } };
    } else if (b.target === 'visibility') {
      const hide =
        raw === '0' ||
        raw.toLowerCase() === 'false' ||
        raw.toLowerCase() === 'no';
      layers = {
        ...layers,
        [b.layerId]: { ...L, visible: !hide },
      };
    } else if (b.target === 'textContent' && L.typeMeta) {
      const text = substituteVariables(raw || L.typeMeta.text || '', rows);
      layers = {
        ...layers,
        [b.layerId]: {
          ...L,
          typeMeta: { ...L.typeMeta, text },
        },
      };
    }
  }
  st.setDocument({
    ...d,
    layers,
    revision: d.revision + 1,
    dirty: true,
  });
}
