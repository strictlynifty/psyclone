/**
 * `WindowManager` — component **C02** (`03` §4).
 *
 * Spec: [`03-Architecture-Overview.md` §5.1], **ADR-005**, `09` §4 **P0-08**,
 * `09` §5 day 5.
 *
 * **ADR-005**: tabbed multi-document in **one window** via `BaseWindow` +
 * one `WebContentsView` per document plus one for the chrome — *not* N `BrowserWindow`s.
 * Spine §4: "One document = one renderer process."
 *
 * Phase 0 builds the structure with a single document view and no tab strip, because
 * `09` §4 Phase 0's scope-out list has no multi-document features in it. What matters
 * now is that the *shape* is `BaseWindow` + `WebContentsView`, so that adding the
 * second view in Phase 2 is an addition rather than a rewrite of the window layer.
 */
import { BaseWindow, WebContentsView } from 'electron';
export interface DocumentWindowHandle {
  readonly window: BaseWindow;
  readonly documentView: WebContentsView;
}
/**
 * Create the main window.
 *
 * @param preloadPath absolute path to the built preload script.
 * @param devServerUrl when set, the renderer is loaded from the electron-vite dev
 *   server instead of `psy://`. Note that this **loses cross-origin isolation** —
 *   `09` §4 exit criterion 11 is a *packaged-mode* criterion for exactly this reason,
 *   and the boot log says which mode is active so the difference is never a surprise.
 */
export declare function createDocumentWindow(
  preloadPath: string,
  devServerUrl: string | null,
): DocumentWindowHandle;
/** Where the packaged renderer bundle lives, relative to the built main entry. */
export declare function rendererRoot(mainDir: string): string;
//# sourceMappingURL=createDocumentWindow.d.ts.map
