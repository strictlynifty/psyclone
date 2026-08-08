/**
 * `MenuController` — component **C03** (`03` §4). `09` §4 **P0-10**.
 *
 * Spec: [`03-Architecture-Overview.md` §4 C03], [`01` §9] (which places the native menu
 * bar in Phase 0 — the *only* Phase 0 product feature), `09` §5 day 6.
 *
 * # The rule that shapes this file
 *
 * > "One menu template; per-focus enable/check mutation, **never rebuild**"
 * > — `03` §4 C03, citing `R4` §2
 *
 * macOS `Menu` instances do not support dynamic add/remove, so the template is built
 * **once** and enablement is applied by mutating `MenuItem.enabled` on the live
 * instance. Rebuilding on focus change is the naive approach and it produces a menu
 * that flickers, loses its open state, and behaves differently on macOS than Windows.
 *
 * Command ids match `@psyclone/ui-state` `CommandRegistry` (verb-noun / dotted form).
 * Renderer `onMenuCommand` → `runCommand(asCommandId(id))`.
 */

import {
  app,
  Menu,
  type BrowserWindow,
  type MenuItemConstructorOptions,
  type WebContents,
} from 'electron';

/** Shell-owned ids (not all are dotted). */
export const MENU_COMMANDS = {
  quitApp: 'QuitApp',
  showAbout: 'ShowAbout',
  togglePerfHud: 'TogglePerformanceHud',
} as const;

/** Document / edit commands wired into the native menu (registry ids). */
export const MENU_DOC_COMMANDS = [
  'file.new',
  'file.open',
  'file.save',
  'file.saveAs',
  'file.exportAs',
  'edit.undo',
  'edit.redo',
  'edit.cut',
  'edit.copy',
  'edit.copyMerged',
  'edit.paste',
  'edit.freeTransform',
  'edit.flipLayerH',
  'edit.flipLayerV',
  'edit.rotateLayer90CW',
  'edit.rotateLayer90CCW',
  'image.imageSize',
  'image.canvasSize',
  'image.trim',
  'image.flipHorizontal',
  'image.flipVertical',
  'layer.new',
  'layer.duplicate',
  'layer.delete',
  'layer.viaCopy',
  'layer.viaCut',
  'layer.mergeDown',
  'layer.mergeVisible',
  'layer.stampVisible',
  'layer.opacity',
  'layer.fillOpacity',
  'select.all',
  'select.deselect',
  'select.inverse',
  'filter.gaussianBlur',
  'filter.unsharpMask',
  'view.zoomIn',
  'view.zoomOut',
  'view.fit',
  'view.rulers',
  'view.extras',
  'view.guides',
  'view.grid',
  'view.snap',
  'view.newGuide',
  'view.newGuideLayout',
  'view.lockGuides',
  'view.clearGuides',
  'window.info',
  'window.layers',
  'window.navigator',
  'window.history',
] as const;

let liveMenu: Menu | null = null;

/**
 * Build the one template.
 *
 * `02` §10 owns the full menu structure; the top-level set here is the one `09` §4's
 * demo script names: File / Edit / Image / Layer / Select / Filter / View / Window /
 * Help.
 */
export function buildApplicationMenu(
  send: (target: WebContents, commandId: string) => void,
  getTarget: () => WebContents | null,
): Menu {
  const dispatch = (commandId: string) => () => {
    const target = getTarget();
    if (target !== null) send(target, commandId);
  };

  const live = (
    label: string,
    commandId: string,
    accelerator?: string,
  ): MenuItemConstructorOptions => ({
    id: commandId,
    label,
    accelerator,
    // Enabled optimistically; applyMenuState mutates when document focus changes.
    enabled: true,
    click: dispatch(commandId),
  });

  const isMac = process.platform === 'darwin';

  const template: MenuItemConstructorOptions[] = [
    ...(isMac
      ? ([
          {
            label: app.name,
            submenu: [
              {
                id: MENU_COMMANDS.showAbout,
                label: 'About Psyclone',
                click: dispatch(MENU_COMMANDS.showAbout),
              },
              { type: 'separator' },
              { role: 'services' },
              { type: 'separator' },
              { role: 'hide' },
              { role: 'hideOthers' },
              { role: 'unhide' },
              { type: 'separator' },
              { id: MENU_COMMANDS.quitApp, role: 'quit' },
            ],
          },
        ] satisfies MenuItemConstructorOptions[])
      : []),
    {
      label: '&File',
      submenu: [
        live('New…', 'file.new', 'CommandOrControl+N'),
        live('Open…', 'file.open', 'CommandOrControl+O'),
        { type: 'separator' },
        live('Save', 'file.save', 'CommandOrControl+S'),
        live('Save As…', 'file.saveAs', 'CommandOrControl+Shift+S'),
        { type: 'separator' },
        live('Export As…', 'file.exportAs', 'CommandOrControl+Alt+Shift+W'),
        ...(isMac
          ? []
          : ([
              { type: 'separator' },
              { id: MENU_COMMANDS.quitApp, role: 'quit', label: 'E&xit' },
            ] satisfies MenuItemConstructorOptions[])),
      ],
    },
    {
      label: '&Edit',
      submenu: [
        live('Undo', 'edit.undo', 'CommandOrControl+Z'),
        live('Redo', 'edit.redo', 'CommandOrControl+Shift+Z'),
        { type: 'separator' },
        live('Cut', 'edit.cut', 'CommandOrControl+X'),
        live('Copy', 'edit.copy', 'CommandOrControl+C'),
        live('Copy Merged', 'edit.copyMerged', 'CommandOrControl+Shift+C'),
        live('Paste', 'edit.paste', 'CommandOrControl+V'),
        { type: 'separator' },
        live('Free Transform', 'edit.freeTransform', 'CommandOrControl+T'),
        live('Flip Layer Horizontal', 'edit.flipLayerH'),
        live('Flip Layer Vertical', 'edit.flipLayerV'),
        live('Rotate Layer 90° Clockwise', 'edit.rotateLayer90CW'),
        live('Rotate Layer 90° Counter Clockwise', 'edit.rotateLayer90CCW'),
      ],
    },
    {
      label: '&Image',
      submenu: [
        live('Image Size…', 'image.imageSize'),
        live('Canvas Size…', 'image.canvasSize'),
        live('Trim…', 'image.trim'),
        { type: 'separator' },
        live('Flip Horizontal', 'image.flipHorizontal'),
        live('Flip Vertical', 'image.flipVertical'),
      ],
    },
    {
      label: '&Layer',
      submenu: [
        live('New Layer', 'layer.new', 'CommandOrControl+Shift+N'),
        live('Duplicate Layer', 'layer.duplicate'),
        live('Delete Layer', 'layer.delete'),
        live('Layer via Copy', 'layer.viaCopy', 'CommandOrControl+J'),
        live('Layer via Cut', 'layer.viaCut', 'CommandOrControl+Shift+J'),
        { type: 'separator' },
        live('Merge Down', 'layer.mergeDown', 'CommandOrControl+E'),
        live('Merge Visible', 'layer.mergeVisible'),
        live('Stamp Visible', 'layer.stampVisible'),
        { type: 'separator' },
        live('Layer Opacity…', 'layer.opacity'),
        live('Layer Fill Opacity…', 'layer.fillOpacity'),
      ],
    },
    {
      label: '&Select',
      submenu: [
        live('All', 'select.all', 'CommandOrControl+A'),
        live('Deselect', 'select.deselect', 'CommandOrControl+D'),
        live('Inverse', 'select.inverse', 'CommandOrControl+Shift+I'),
      ],
    },
    {
      label: 'Fi&lter',
      submenu: [
        live('Gaussian Blur…', 'filter.gaussianBlur'),
        live('Unsharp Mask…', 'filter.unsharpMask'),
      ],
    },
    {
      label: '&View',
      submenu: [
        live('Zoom In', 'view.zoomIn', 'CommandOrControl+='),
        live('Zoom Out', 'view.zoomOut', 'CommandOrControl+-'),
        live('Fit on Screen', 'view.fit', 'CommandOrControl+0'),
        live('Rulers', 'view.rulers', 'CommandOrControl+R'),
        live('Extras', 'view.extras', 'CommandOrControl+H'),
        live('Guides', 'view.guides', 'CommandOrControl+;'),
        live('Grid', 'view.grid', "CommandOrControl+'"),
        live('Snap', 'view.snap', 'CommandOrControl+Shift+;'),
        live('New Guide…', 'view.newGuide'),
        live('New Guide Layout…', 'view.newGuideLayout'),
        live('Lock Guides', 'view.lockGuides', 'CommandOrControl+Alt+;'),
        live('Clear Guides', 'view.clearGuides'),
        { type: 'separator' },
        {
          id: MENU_COMMANDS.togglePerfHud,
          label: 'Performance HUD',
          accelerator: 'CommandOrControl+Alt+P',
          click: dispatch(MENU_COMMANDS.togglePerfHud),
        },
        { type: 'separator' },
        { role: 'reload' },
        { role: 'toggleDevTools' },
      ],
    },
    {
      label: '&Window',
      submenu: [
        live('Layers', 'window.layers', 'F7'),
        live('Info', 'window.info', 'F8'),
        live('Navigator', 'window.navigator'),
        live('History', 'window.history', 'Alt+F10'),
        { type: 'separator' },
        { role: 'minimize' },
        { role: 'zoom' },
      ],
    },
    {
      label: '&Help',
      submenu: isMac
        ? [live('Psyclone Help', 'help.about')]
        : [
            live('Psyclone Help', 'help.about'),
            { type: 'separator' },
            {
              id: MENU_COMMANDS.showAbout,
              label: 'About Psyclone',
              click: dispatch(MENU_COMMANDS.showAbout),
            },
          ],
    },
  ];

  liveMenu = Menu.buildFromTemplate(template);
  return liveMenu;
}

/**
 * Apply enablement by **mutating the live menu**, never rebuilding (`03` §4 C03).
 *
 * Shell-owned items always on; document-scoped items follow `hasDocument`.
 * Phase 3: enable doc items when a document is open (main may still pass false at boot).
 */
export function applyMenuState(state: { readonly hasDocument: boolean }): void {
  if (liveMenu === null) return;
  for (const id of [MENU_COMMANDS.showAbout, MENU_COMMANDS.togglePerfHud, MENU_COMMANDS.quitApp]) {
    const item = liveMenu.getMenuItemById(id);
    if (item !== null) item.enabled = true;
  }
  // Always-available file openers stay on even with no document.
  for (const id of ['file.new', 'file.open'] as const) {
    const item = liveMenu.getMenuItemById(id);
    if (item !== null) item.enabled = true;
  }
  for (const id of MENU_DOC_COMMANDS) {
    if (id === 'file.new' || id === 'file.open') continue;
    const item = liveMenu.getMenuItemById(id);
    if (item !== null) item.enabled = state.hasDocument;
  }
}

/** Install the menu. On Windows/Linux this also sets the per-window menu bar. */
export function installApplicationMenu(menu: Menu, window: BrowserWindow | null): void {
  Menu.setApplicationMenu(menu);
  void window;
}
