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
 * `09` §5 day 6 wires three real commands and leaves the rest disabled: "most items
 * disabled because there is no document" is literally what the demo script points at.
 */

import {
  app,
  Menu,
  type BrowserWindow,
  type MenuItemConstructorOptions,
  type WebContents,
} from 'electron';

/** Commands the menu can dispatch. Ids are Spine §6 verb-noun and match
 * `@psyclone/ui-state`'s `CommandRegistry`. */
export const MENU_COMMANDS = {
  quitApp: 'QuitApp',
  showAbout: 'ShowAbout',
  togglePerfHud: 'TogglePerformanceHud',
} as const;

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

  /** Everything with no implementation yet is disabled, visibly and honestly. */
  const notYet = (label: string): MenuItemConstructorOptions => ({
    label,
    enabled: false,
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
        notYet('New…'),
        notYet('Open…'),
        { type: 'separator' },
        notYet('Save'),
        notYet('Save As…'),
        { type: 'separator' },
        notYet('Export As…'),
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
        notYet('Undo'),
        notYet('Redo'),
        { type: 'separator' },
        notYet('Cut'),
        notYet('Copy'),
        notYet('Paste'),
      ],
    },
    { label: '&Image', submenu: [notYet('Image Size…'), notYet('Canvas Size…')] },
    {
      label: '&Layer',
      submenu: [notYet('New Layer'), notYet('Duplicate Layer'), notYet('Delete Layer')],
    },
    { label: '&Select', submenu: [notYet('All'), notYet('Deselect'), notYet('Inverse')] },
    { label: 'Fi&lter', submenu: [notYet('Blur'), notYet('Sharpen')] },
    {
      label: '&View',
      submenu: [
        notYet('Zoom In'),
        notYet('Zoom Out'),
        notYet('Fit on Screen'),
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
    { label: '&Window', submenu: [{ role: 'minimize' }, { role: 'zoom' }] },
    {
      label: '&Help',
      submenu: isMac
        ? [notYet('Psyclone Help')]
        : [
            notYet('Psyclone Help'),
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
 * Called on focus change and on every core state transition that changes what is
 * possible. In Phase 0 that is only "is there a document", and the answer is always no.
 */
export function applyMenuState(state: { readonly hasDocument: boolean }): void {
  if (liveMenu === null) return;
  for (const id of [MENU_COMMANDS.showAbout, MENU_COMMANDS.togglePerfHud, MENU_COMMANDS.quitApp]) {
    const item = liveMenu.getMenuItemById(id);
    if (item !== null) item.enabled = true;
  }
  // Everything document-scoped stays disabled until there is a document. Phase 2 adds
  // the per-command predicates; the mutation path is what Phase 0 proves.
  void state.hasDocument;
}

/** Install the menu. On Windows/Linux this also sets the per-window menu bar. */
export function installApplicationMenu(menu: Menu, window: BrowserWindow | null): void {
  Menu.setApplicationMenu(menu);
  void window;
}
