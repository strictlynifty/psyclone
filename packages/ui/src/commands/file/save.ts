/**
 * Save / Export commands — **P2-35**, `01` §10.
 */

import { asCommandId, registerCommand } from '@psyclone/ui-state';

export type FileCommandHandlers = {
  save: () => void | Promise<void>;
  saveAs: () => void | Promise<void>;
  saveACopy: () => void | Promise<void>;
  revert: () => void | Promise<void>;
  close: () => void | Promise<void>;
  exportAs: () => void | Promise<void>;
  quickExport: () => void | Promise<void>;
};

export function registerFileCommands(h: FileCommandHandlers): void {
  const rows: Array<{
    id: string;
    label: string;
    accel: string | null;
    run: () => void | Promise<void>;
  }> = [
    { id: 'file.save', label: 'Save', accel: 'CmdOrCtrl+S', run: h.save },
    { id: 'file.saveAs', label: 'Save As…', accel: 'CmdOrCtrl+Shift+S', run: h.saveAs },
    { id: 'file.saveACopy', label: 'Save a Copy…', accel: null, run: h.saveACopy },
    { id: 'file.revert', label: 'Revert', accel: 'F12', run: h.revert },
    { id: 'file.close', label: 'Close', accel: 'CmdOrCtrl+W', run: h.close },
    { id: 'file.exportAs', label: 'Export As…', accel: 'CmdOrCtrl+Alt+Shift+W', run: h.exportAs },
    {
      id: 'file.quickExport',
      label: 'Quick Export as PNG',
      accel: 'CmdOrCtrl+Shift+Alt+W',
      run: h.quickExport,
    },
  ];
  for (const r of rows) {
    try {
      registerCommand({
        id: asCommandId(r.id),
        label: r.label,
        menuPath: ['File'],
        accelerator: r.accel,
        isEnabled: () => true,
        run: r.run,
      });
    } catch {
      /* already registered */
    }
  }
}
