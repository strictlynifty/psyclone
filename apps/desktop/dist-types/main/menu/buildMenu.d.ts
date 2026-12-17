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
import { Menu, type BrowserWindow, type WebContents } from 'electron';
/** Shell-owned ids (not all are dotted). */
export declare const MENU_COMMANDS: {
    readonly quitApp: "QuitApp";
    readonly showAbout: "ShowAbout";
    readonly togglePerfHud: "TogglePerformanceHud";
};
/** Document / edit commands wired into the native menu (registry ids). */
export declare const MENU_DOC_COMMANDS: readonly ["file.new", "file.open", "file.openRecent", "file.clearRecent", "file.save", "file.saveAs", "file.exportAs", "file.exportPng", "file.exportJpeg", "file.exportWebp", "file.exportTiff", "file.exportBmp", "file.exportTga", "file.exportIco", "file.exportHdr", "file.exportSvg", "file.exportLayers", "file.exportPsd", "file.batch", "file.imageProcessor", "file.variables", "file.runScript", "file.playCurrentAction", "edit.undo", "edit.redo", "edit.commandPalette", "edit.cut", "edit.copy", "edit.copyMerged", "edit.paste", "edit.freeTransform", "edit.flipLayerH", "edit.flipLayerV", "edit.rotateLayer90CW", "edit.rotateLayer90CCW", "image.imageSize", "image.canvasSize", "image.trim", "image.flipHorizontal", "image.flipVertical", "image.modeRgb", "image.modeGrayscale", "image.mode8Bits", "image.mode16Bits", "image.mode32Bits", "image.modeIndexed", "image.modeBitmap", "layer.new", "layer.newGroup", "layer.newSolidFill", "layer.newGradientFill", "layer.newPatternFill", "layer.groupLayers", "layer.ungroup", "layer.duplicate", "layer.delete", "layer.viaCopy", "layer.viaCut", "layer.mergeDown", "layer.mergeVisible", "layer.stampVisible", "layer.flatten", "layer.opacity", "layer.fillOpacity", "layer.newArtboard", "layer.addLayerMask", "layer.rename", "select.all", "select.deselect", "select.reselect", "select.inverse", "select.expand", "select.contract", "select.feather", "select.border", "select.smooth", "select.grow", "select.similar", "select.colourRange", "select.transformSelection", "select.quickMask", "select.saveSelection", "select.loadSelection", "select.allLayers", "select.deselectLayers", "image.assignProfileSrgb", "image.assignProfileAdobe", "image.assignProfileP3", "image.convertToSrgb", "image.convertToAdobe", "image.convertToP3", "filter.gaussianBlur", "filter.unsharpMask", "filter.liquify", "filter.blurGallery", "filter.gallery", "view.zoomIn", "view.zoomOut", "view.fit", "view.actualPixels", "view.rulers", "view.extras", "view.guides", "view.grid", "view.snap", "view.newGuide", "view.newGuideLayout", "view.lockGuides", "view.clearGuides", "view.proofColors", "view.gamutWarning", "view.simulatePaperWhite", "view.displayProfileStatus", "window.info", "window.layers", "window.navigator", "window.history", "window.actions", "window.comps", "window.artboards", "window.properties", "window.color", "window.channels", "window.preferences", "help.humanRequired"];
/**
 * Build the one template.
 *
 * `02` §10 owns the full menu structure; the top-level set here is the one `09` §4's
 * demo script names: File / Edit / Image / Layer / Select / Filter / View / Window /
 * Help.
 */
export declare function buildApplicationMenu(send: (target: WebContents, commandId: string) => void, getTarget: () => WebContents | null): Menu;
/**
 * Apply enablement by **mutating the live menu**, never rebuilding (`03` §4 C03).
 *
 * Shell-owned items always on; document-scoped items follow `hasDocument`.
 * Phase 3: enable doc items when a document is open (main may still pass false at boot).
 */
export declare function applyMenuState(state: {
    readonly hasDocument: boolean;
}): void;
/** Install the menu. On Windows/Linux this also sets the per-window menu bar. */
export declare function installApplicationMenu(menu: Menu, window: BrowserWindow | null): void;
//# sourceMappingURL=buildMenu.d.ts.map