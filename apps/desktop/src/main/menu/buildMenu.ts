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

import { t } from '@psyclone/ui';

/** Localize with English fallback when catalog key missing. */
function ml(key: string, fallback: string): string {
  const s = t(key);
  return s === key ? fallback : s;
}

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
  'file.openRecent',
  'file.clearRecent',
  'file.save',
  'file.saveAs',
  'file.exportAs',
  'file.exportPng',
  'file.exportJpeg',
  'file.exportWebp',
  'file.exportTiff',
  'file.exportBmp',
  'file.exportTga',
  'file.exportIco',
  'file.exportHdr',
  'file.exportSvg',
  'file.exportLayers',
  'file.exportPsd',
  'file.batch',
  'file.imageProcessor',
  'file.variables',
  'file.runScript',
  'file.playCurrentAction',
  'edit.undo',
  'edit.redo',
  'edit.commandPalette',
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
  'image.modeRgb',
  'image.modeGrayscale',
  'image.mode8Bits',
  'image.mode16Bits',
  'image.mode32Bits',
  'image.modeIndexed',
  'image.modeBitmap',
  'layer.new',
  'layer.newGroup',
  'layer.newSolidFill',
  'layer.newGradientFill',
  'layer.newPatternFill',
  'layer.groupLayers',
  'layer.ungroup',
  'layer.duplicate',
  'layer.delete',
  'layer.viaCopy',
  'layer.viaCut',
  'layer.mergeDown',
  'layer.mergeVisible',
  'layer.stampVisible',
  'layer.flatten',
  'layer.opacity',
  'layer.fillOpacity',
  'layer.newArtboard',
  'layer.addLayerMask',
  'layer.rename',
  'select.all',
  'select.deselect',
  'select.reselect',
  'select.inverse',
  'select.expand',
  'select.contract',
  'select.feather',
  'select.border',
  'select.smooth',
  'select.grow',
  'select.similar',
  'select.colourRange',
  'select.transformSelection',
  'select.quickMask',
  'select.saveSelection',
  'select.loadSelection',
  'select.allLayers',
  'select.deselectLayers',
  'image.assignProfileSrgb',
  'image.assignProfileAdobe',
  'image.assignProfileP3',
  'image.convertToSrgb',
  'image.convertToAdobe',
  'image.convertToP3',
  'filter.gaussianBlur',
  'filter.unsharpMask',
  'filter.liquify',
  'filter.blurGallery',
  'filter.gallery',
  'view.zoomIn',
  'view.zoomOut',
  'view.fit',
  'view.actualPixels',
  'view.rulers',
  'view.extras',
  'view.guides',
  'view.grid',
  'view.snap',
  'view.newGuide',
  'view.newGuideLayout',
  'view.lockGuides',
  'view.clearGuides',
  'view.proofColors',
  'view.gamutWarning',
  'view.simulatePaperWhite',
  'view.displayProfileStatus',
  'window.info',
  'window.layers',
  'window.navigator',
  'window.history',
  'window.actions',
  'window.comps',
  'window.artboards',
  'window.properties',
  'window.color',
  'window.channels',
  'window.preferences',
  'help.humanRequired',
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
      label: `&${ml('menu.file', 'File')}`,
      submenu: [
        live(ml('cmd.file.new', 'New…'), 'file.new', 'CommandOrControl+N'),
        live(ml('cmd.file.open', 'Open…'), 'file.open', 'CommandOrControl+O'),
        live('Open Recent…', 'file.openRecent'),
        live('Clear Recent', 'file.clearRecent'),
        { type: 'separator' },
        live(ml('cmd.file.save', 'Save'), 'file.save', 'CommandOrControl+S'),
        live(ml('cmd.file.saveAs', 'Save As…'), 'file.saveAs', 'CommandOrControl+Shift+S'),
        { type: 'separator' },
        live(
          ml('cmd.file.exportAs', 'Export As…'),
          'file.exportAs',
          'CommandOrControl+Alt+Shift+W',
        ),
        {
          label: 'Export',
          submenu: [
            live('Export as PNG…', 'file.exportPng'),
            live('Export as JPEG…', 'file.exportJpeg'),
            live('Export as WebP…', 'file.exportWebp'),
            live('Export as TIFF…', 'file.exportTiff'),
            live('Export as BMP…', 'file.exportBmp'),
            live('Export as TGA…', 'file.exportTga'),
            live('Export as ICO…', 'file.exportIco'),
            live('Export as HDR…', 'file.exportHdr'),
            live('Export as SVG…', 'file.exportSvg'),
            { type: 'separator' },
            live(ml('cmd.file.exportPsd', 'Export as PSD…'), 'file.exportPsd'),
            live('Export Layers as PNG…', 'file.exportLayers'),
          ],
        },
        {
          label: 'Automate',
          submenu: [
            live('Batch…', 'file.batch'),
            live('Image Processor…', 'file.imageProcessor'),
            live(ml('variables.title', 'Variables…'), 'file.variables'),
            live('Run Script (JSON)…', 'file.runScript'),
            live('Play Current Action', 'file.playCurrentAction'),
          ],
        },
        ...(isMac
          ? []
          : ([
              { type: 'separator' },
              {
                id: MENU_COMMANDS.quitApp,
                role: 'quit',
                label: ml('cmd.file.exit', 'E&xit'),
              },
            ] satisfies MenuItemConstructorOptions[])),
      ],
    },
    {
      label: `&${ml('menu.edit', 'Edit')}`,
      submenu: [
        live(ml('cmd.edit.undo', 'Undo'), 'edit.undo', 'CommandOrControl+Z'),
        live(ml('cmd.edit.redo', 'Redo'), 'edit.redo', 'CommandOrControl+Shift+Z'),
        { type: 'separator' },
        live(ml('cmd.palette', 'Command Palette…'), 'edit.commandPalette', 'CommandOrControl+P'),
        { type: 'separator' },
        live(ml('cmd.edit.cut', 'Cut'), 'edit.cut', 'CommandOrControl+X'),
        live(ml('cmd.edit.copy', 'Copy'), 'edit.copy', 'CommandOrControl+C'),
        live('Copy Merged', 'edit.copyMerged', 'CommandOrControl+Shift+C'),
        live(ml('cmd.edit.paste', 'Paste'), 'edit.paste', 'CommandOrControl+V'),
        { type: 'separator' },
        live(
          ml('cmd.edit.freeTransform', 'Free Transform'),
          'edit.freeTransform',
          'CommandOrControl+T',
        ),
        live(ml('cmd.edit.flipLayerH', 'Flip Layer Horizontal'), 'edit.flipLayerH'),
        live(ml('cmd.edit.flipLayerV', 'Flip Layer Vertical'), 'edit.flipLayerV'),
        live(ml('cmd.edit.rotateLayer90CW', 'Rotate Layer 90° Clockwise'), 'edit.rotateLayer90CW'),
        live(
          ml('cmd.edit.rotateLayer90CCW', 'Rotate Layer 90° Counter Clockwise'),
          'edit.rotateLayer90CCW',
        ),
        { type: 'separator' },
        {
          label: 'Assign Profile',
          submenu: [
            live('sRGB', 'image.assignProfileSrgb'),
            live('Adobe RGB', 'image.assignProfileAdobe'),
            live('Display P3', 'image.assignProfileP3'),
          ],
        },
        {
          label: 'Convert to Profile',
          submenu: [
            live('sRGB', 'image.convertToSrgb'),
            live('Adobe RGB', 'image.convertToAdobe'),
            live('Display P3', 'image.convertToP3'),
          ],
        },
      ],
    },
    {
      label: `&${ml('menu.image', 'Image')}`,
      submenu: [
        live(ml('cmd.image.imageSize', 'Image Size…'), 'image.imageSize'),
        live(ml('cmd.image.canvasSize', 'Canvas Size…'), 'image.canvasSize'),
        live(ml('cmd.image.trim', 'Trim…'), 'image.trim'),
        { type: 'separator' },
        {
          label: 'Mode',
          submenu: [
            live('RGB Color', 'image.modeRgb'),
            live('Grayscale', 'image.modeGrayscale'),
            { type: 'separator' },
            live('8 Bits/Channel', 'image.mode8Bits'),
            live('16 Bits/Channel', 'image.mode16Bits'),
            live('32 Bits/Channel', 'image.mode32Bits'),
            { type: 'separator' },
            live(ml('cmd.image.modeIndexed', 'Indexed Color…'), 'image.modeIndexed'),
            live(ml('cmd.image.modeBitmap', 'Bitmap…'), 'image.modeBitmap'),
          ],
        },
        { type: 'separator' },
        live(ml('cmd.image.flipH', 'Flip Horizontal'), 'image.flipHorizontal'),
        live(ml('cmd.image.flipV', 'Flip Vertical'), 'image.flipVertical'),
      ],
    },
    {
      label: `&${ml('menu.layer', 'Layer')}`,
      submenu: [
        live(ml('cmd.layer.new', 'New Layer'), 'layer.new', 'CommandOrControl+Shift+N'),
        live('New Group', 'layer.newGroup'),
        {
          label: 'New Fill Layer',
          submenu: [
            live('Solid Color…', 'layer.newSolidFill'),
            live('Gradient…', 'layer.newGradientFill'),
            live('Pattern…', 'layer.newPatternFill'),
          ],
        },
        live('Group Layers', 'layer.groupLayers'),
        live('Ungroup Layers', 'layer.ungroup'),
        live(ml('cmd.layer.duplicate', 'Duplicate Layer'), 'layer.duplicate'),
        live(ml('cmd.layer.delete', 'Delete Layer'), 'layer.delete'),
        live('Rename Layer…', 'layer.rename'),
        live(ml('cmd.layer.viaCopy', 'Layer via Copy'), 'layer.viaCopy', 'CommandOrControl+J'),
        live(ml('cmd.layer.viaCut', 'Layer via Cut'), 'layer.viaCut', 'CommandOrControl+Shift+J'),
        { type: 'separator' },
        live(ml('cmd.layer.mergeDown', 'Merge Down'), 'layer.mergeDown', 'CommandOrControl+E'),
        live(ml('cmd.layer.mergeVisible', 'Merge Visible'), 'layer.mergeVisible'),
        live(ml('cmd.layer.stampVisible', 'Stamp Visible'), 'layer.stampVisible'),
        live('Flatten Image', 'layer.flatten'),
        { type: 'separator' },
        live(ml('cmd.layer.opacity', 'Layer Opacity…'), 'layer.opacity'),
        live(ml('cmd.layer.fillOpacity', 'Layer Fill Opacity…'), 'layer.fillOpacity'),
        { type: 'separator' },
        live('Artboard…', 'layer.newArtboard'),
        live('Add Layer Mask', 'layer.addLayerMask'),
      ],
    },
    {
      label: `&${ml('menu.select', 'Select')}`,
      submenu: [
        live(ml('cmd.select.all', 'All'), 'select.all', 'CommandOrControl+A'),
        live(ml('cmd.select.deselect', 'Deselect'), 'select.deselect', 'CommandOrControl+D'),
        live('Reselect', 'select.reselect', 'CommandOrControl+Shift+D'),
        live(ml('cmd.select.inverse', 'Inverse'), 'select.inverse', 'CommandOrControl+Shift+I'),
        { type: 'separator' },
        live('Expand…', 'select.expand'),
        live('Contract…', 'select.contract'),
        live('Feather…', 'select.feather', 'Shift+F6'),
        live('Border…', 'select.border'),
        live('Smooth…', 'select.smooth'),
        live('Grow', 'select.grow'),
        live('Similar…', 'select.similar'),
        { type: 'separator' },
        live('Color Range…', 'select.colourRange'),
        live('Transform Selection', 'select.transformSelection'),
        live('Edit in Quick Mask Mode', 'select.quickMask'),
        { type: 'separator' },
        live('Save Selection…', 'select.saveSelection'),
        live('Load Selection…', 'select.loadSelection'),
        live('All Layers', 'select.allLayers'),
        live('Deselect Layers', 'select.deselectLayers'),
      ],
    },
    {
      label: ml('menu.filter', 'Fi&lter'),
      submenu: [
        live(ml('cmd.filter.gaussianBlur', 'Gaussian Blur…'), 'filter.gaussianBlur'),
        live(ml('cmd.filter.unsharpMask', 'Unsharp Mask…'), 'filter.unsharpMask'),
        { type: 'separator' },
        live('Filter Gallery…', 'filter.gallery'),
        live('Blur Gallery…', 'filter.blurGallery'),
        live('Liquify…', 'filter.liquify'),
      ],
    },
    {
      label: `&${ml('menu.view', 'View')}`,
      submenu: [
        live(ml('cmd.view.zoomIn', 'Zoom In'), 'view.zoomIn', 'CommandOrControl+='),
        live(ml('cmd.view.zoomOut', 'Zoom Out'), 'view.zoomOut', 'CommandOrControl+-'),
        live(ml('cmd.view.fit', 'Fit on Screen'), 'view.fit', 'CommandOrControl+0'),
        live('100%', 'view.actualPixels', 'CommandOrControl+1'),
        live(ml('cmd.view.rulers', 'Rulers'), 'view.rulers', 'CommandOrControl+R'),
        live(ml('cmd.view.extras', 'Extras'), 'view.extras', 'CommandOrControl+H'),
        live(ml('cmd.view.guides', 'Guides'), 'view.guides', 'CommandOrControl+;'),
        live(ml('cmd.view.grid', 'Grid'), 'view.grid', "CommandOrControl+'"),
        live(ml('cmd.view.snap', 'Snap'), 'view.snap', 'CommandOrControl+Shift+;'),
        live(ml('cmd.view.newGuide', 'New Guide…'), 'view.newGuide'),
        live(ml('cmd.view.newGuideLayout', 'New Guide Layout…'), 'view.newGuideLayout'),
        live(ml('cmd.view.lockGuides', 'Lock Guides'), 'view.lockGuides', 'CommandOrControl+Alt+;'),
        live(ml('cmd.view.clearGuides', 'Clear Guides'), 'view.clearGuides'),
        { type: 'separator' },
        live('Proof Colors', 'view.proofColors'),
        live('Gamut Warning', 'view.gamutWarning'),
        live('Simulate Paper White', 'view.simulatePaperWhite'),
        live('Display Profile Status', 'view.displayProfileStatus'),
        { type: 'separator' },
        {
          id: MENU_COMMANDS.togglePerfHud,
          label: ml('cmd.view.perfHud', 'Performance HUD'),
          accelerator: 'CommandOrControl+Alt+P',
          click: dispatch(MENU_COMMANDS.togglePerfHud),
        },
        { type: 'separator' },
        { role: 'reload' },
        { role: 'toggleDevTools' },
      ],
    },
    {
      label: `&${ml('menu.window', 'Window')}`,
      submenu: [
        live(ml('panel.layers', 'Layers'), 'window.layers', 'F7'),
        live(ml('panel.info', 'Info'), 'window.info', 'F8'),
        live(ml('panel.navigator', 'Navigator'), 'window.navigator'),
        live(ml('panel.history', 'History'), 'window.history', 'Alt+F10'),
        live(ml('panel.actions', 'Actions'), 'window.actions', 'Alt+F9'),
        live(ml('panel.comps', 'Layer Comps'), 'window.comps'),
        live(ml('panel.artboards', 'Artboards'), 'window.artboards'),
        live(ml('panel.properties', 'Properties'), 'window.properties'),
        live(ml('panel.color', 'Color'), 'window.color'),
        live('Channels', 'window.channels'),
        { type: 'separator' },
        live(ml('panel.preferences', 'Preferences'), 'window.preferences'),
        { type: 'separator' },
        { role: 'minimize' },
        { role: 'zoom' },
      ],
    },
    {
      label: `&${ml('menu.help', 'Help')}`,
      submenu: isMac
        ? [
            live(ml('cmd.help.help', 'Psyclone Help'), 'help.about'),
            live('Human-required gates…', 'help.humanRequired'),
          ]
        : [
            live(ml('cmd.help.help', 'Psyclone Help'), 'help.about'),
            live('Human-required gates…', 'help.humanRequired'),
            { type: 'separator' },
            {
              id: MENU_COMMANDS.showAbout,
              label: ml('cmd.help.about', 'About Psyclone'),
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
  // Always-available openers / automate stay on even with no document.
  const alwaysOn = [
    'file.new',
    'file.open',
    'file.openRecent',
    'file.clearRecent',
    'file.batch',
    'file.imageProcessor',
    'file.runScript',
    'file.playCurrentAction',
    'edit.commandPalette',
    'view.proofColors',
    'view.gamutWarning',
    'view.simulatePaperWhite',
    'view.displayProfileStatus',
    'window.preferences',
    'help.humanRequired',
  ] as const;
  for (const id of alwaysOn) {
    const item = liveMenu.getMenuItemById(id);
    if (item !== null) item.enabled = true;
  }
  for (const id of MENU_DOC_COMMANDS) {
    if ((alwaysOn as readonly string[]).includes(id)) continue;
    const item = liveMenu.getMenuItemById(id);
    if (item !== null) item.enabled = state.hasDocument;
  }
}

/** Install the menu. On Windows/Linux this also sets the per-window menu bar. */
export function installApplicationMenu(menu: Menu, window: BrowserWindow | null): void {
  Menu.setApplicationMenu(menu);
  void window;
}
