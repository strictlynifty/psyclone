/**
 * Default keymap — **P2-04**, `02` §10.
 *
 * Accelerators in Electron-ish syntax. Conflicts detected via
 * `acceleratorConflicts()` at registration.
 */

import { asCommandId, registerCommand, type CommandDescriptor } from '@psyclone/ui-state';

export interface KeyBinding {
  readonly commandId: string;
  readonly accelerator: string;
  readonly label: string;
  readonly menuPath: readonly string[];
}

/** Built-in bindings for Phase 2 essentials. */
export const DEFAULT_KEYMAP: readonly KeyBinding[] = [
  { commandId: 'file.new', accelerator: 'CmdOrCtrl+N', label: 'New…', menuPath: ['File'] },
  { commandId: 'file.open', accelerator: 'CmdOrCtrl+O', label: 'Open…', menuPath: ['File'] },
  { commandId: 'file.save', accelerator: 'CmdOrCtrl+S', label: 'Save', menuPath: ['File'] },
  { commandId: 'edit.undo', accelerator: 'CmdOrCtrl+Z', label: 'Undo', menuPath: ['Edit'] },
  { commandId: 'edit.redo', accelerator: 'CmdOrCtrl+Shift+Z', label: 'Redo', menuPath: ['Edit'] },
  {
    commandId: 'edit.deselect',
    accelerator: 'CmdOrCtrl+D',
    label: 'Deselect',
    menuPath: ['Select'],
  },
  {
    commandId: 'edit.selectAll',
    accelerator: 'CmdOrCtrl+A',
    label: 'Select All',
    menuPath: ['Select'],
  },
  { commandId: 'view.zoomIn', accelerator: 'CmdOrCtrl+=', label: 'Zoom In', menuPath: ['View'] },
  { commandId: 'view.zoomOut', accelerator: 'CmdOrCtrl+-', label: 'Zoom Out', menuPath: ['View'] },
  { commandId: 'view.fit', accelerator: 'CmdOrCtrl+0', label: 'Fit on Screen', menuPath: ['View'] },
  { commandId: 'tool.move', accelerator: 'V', label: 'Move Tool', menuPath: ['Tools'] },
  { commandId: 'tool.hand', accelerator: 'H', label: 'Hand Tool', menuPath: ['Tools'] },
  { commandId: 'tool.zoom', accelerator: 'Z', label: 'Zoom Tool', menuPath: ['Tools'] },
  { commandId: 'tool.brush', accelerator: 'B', label: 'Brush Tool', menuPath: ['Tools'] },
  { commandId: 'tool.marquee', accelerator: 'M', label: 'Marquee Tool', menuPath: ['Tools'] },
  { commandId: 'tool.pen', accelerator: 'P', label: 'Pen Tool', menuPath: ['Tools'] },
  {
    commandId: 'tool.pathSelect',
    accelerator: 'A',
    label: 'Direct Selection',
    menuPath: ['Tools'],
  },
  { commandId: 'tool.type', accelerator: 'T', label: 'Type Tool', menuPath: ['Tools'] },
  {
    commandId: 'edit.freeTransform',
    accelerator: 'CmdOrCtrl+T',
    label: 'Free Transform',
    menuPath: ['Edit'],
  },
  {
    commandId: 'window.perfHud',
    accelerator: 'CmdOrCtrl+Alt+P',
    label: 'Toggle Perf HUD',
    menuPath: ['Window'],
  },
];

export type CommandHandler = () => void | Promise<void>;

/** Register default keymap into the command registry. */
export function registerDefaultKeymap(
  handlers: Partial<Record<string, CommandHandler>> = {},
): void {
  for (const b of DEFAULT_KEYMAP) {
    const id = asCommandId(b.commandId);
    const run = handlers[b.commandId] ?? (() => undefined);
    const desc: CommandDescriptor = {
      id,
      label: b.label,
      menuPath: b.menuPath,
      accelerator: b.accelerator,
      isEnabled: () => true,
      run,
    };
    try {
      registerCommand(desc);
    } catch {
      // already registered in tests
    }
  }
}

/** Normalize for conflict maps. */
export function normalizeAccelerator(accel: string): string {
  return accel.replace(/CommandOrControl|CmdOrCtrl/gi, 'CmdOrCtrl').toLowerCase();
}
