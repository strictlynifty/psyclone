/**
 * File commands that mutate session state — testable shell actions.
 */

import {
  asCommandId,
  mirrorFromPsdIngest,
  registerCommand,
  useSessionStore,
} from '@psyclone/ui-state';
import type { IngestedNode } from '@psyclone/psd-ts';

import { openBySignature } from './open.js';
import { registerFileCommands } from './save.js';

function pickFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => {
      resolve(input.files?.[0] ?? null);
    };
    input.click();
  });
}

function collectNames(nodes: readonly IngestedNode[], out: string[] = []): string[] {
  for (const n of nodes) {
    out.push(n.name);
    if (n.kind === 'group') collectNames(n.children, out);
  }
  return out;
}

export function registerShellFileCommands(): void {
  const run = () => useSessionStore.getState();

  try {
    registerCommand({
      id: asCommandId('file.new'),
      label: 'New…',
      menuPath: ['File'],
      accelerator: 'CmdOrCtrl+N',
      isEnabled: () => true,
      run: () => {
        run().newDocument(800, 600, 'Untitled');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('file.open'),
      label: 'Open…',
      menuPath: ['File'],
      accelerator: 'CmdOrCtrl+O',
      isEnabled: () => true,
      run: async () => {
        const file = await pickFile('.psd,.psb,.png,.jpg,.jpeg');
        if (!file) return;
        const buf = new Uint8Array(await file.arrayBuffer());
        const result = openBySignature(buf);
        if (result.format === 'psd' && result.psd) {
          const layerNames = collectNames(result.psd.roots);
          const doc = mirrorFromPsdIngest({
            title: file.name,
            width: result.psd.width || 800,
            height: result.psd.height || 600,
            layerNames: layerNames.length ? layerNames : ['Background'],
          });
          run().openDocument(doc);
          run().setStatusMessage(
            `Opened PSD: ${file.name} (${result.psd.width}×${result.psd.height}, ${layerNames.length} layers)`,
          );
          return;
        }
        if (result.format === 'png') {
          const blob = new Blob([buf], { type: 'image/png' });
          const bmp = await createImageBitmap(blob);
          const doc = mirrorFromPsdIngest({
            title: file.name,
            width: bmp.width,
            height: bmp.height,
            layerNames: ['Background'],
          });
          run().openDocument(doc);
          run().setStatusMessage(`Opened PNG: ${file.name} (${bmp.width}×${bmp.height})`);
          bmp.close();
          return;
        }
        run().setStatusMessage(result.error ?? 'Could not open file');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.new'),
      label: 'New Layer',
      menuPath: ['Layer'],
      accelerator: 'CmdOrCtrl+Shift+N',
      isEnabled: () => true,
      run: () => {
        const colors = ['#e74c3c', '#3498db', '#2ecc71', '#f1c40f', '#9b59b6'];
        const n = run().document.roots.length;
        run().addLayer(`Layer ${n}`, colors[n % colors.length]!);
      },
    });
  } catch {
    /* already */
  }

  registerFileCommands({
    save: () => {
      run().setStatusMessage('Save: core package_psy ready; OS dialog bind next');
      run().markDirty();
    },
    saveAs: () => {
      run().setStatusMessage('Save As… not wired to OS dialog yet');
    },
    saveACopy: () => {
      run().setStatusMessage('Save a Copy… not wired yet');
    },
    revert: () => {
      run().setStatusMessage('Revert not wired yet');
    },
    close: () => {
      run().closeActiveDocument();
    },
    exportAs: () => {
      run().setStatusMessage('Export As… not wired yet');
    },
    quickExport: () => {
      run().setStatusMessage('Quick Export not wired yet');
    },
  });
}