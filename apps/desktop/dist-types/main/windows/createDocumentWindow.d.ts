/**
 * `WindowManager` — component **C02** (`03` §4).
 *
 * Spec: [`03-Architecture-Overview.md` §5.1], **ADR-005**, `09` §4 **P0-08**,
 * `09` §5 day 5, **P2-36**.
 *
 * **ADR-005**: tabbed multi-document in **one window** via `BaseWindow` +
 * one `WebContentsView` per document plus one for the chrome — *not* N `BrowserWindow`s.
 * Spine §4: "One document = one renderer process."
 *
 * P2-36: {@link DocumentViewManager} owns open-tab order, active focus, and
 * {@link MemoryBroker} grants. Today the shell still loads the full AppShell
 * (chrome + canvas) in the primary document view (`chromeHeight: 0`); a future
 * shell-renderer split sets chrome height and parks inactive views at 0×0.
 */
import { BaseWindow, WebContentsView } from 'electron';
import { DocumentViewManager } from './DocumentViewManager.js';
export interface DocumentWindowHandle {
    readonly window: BaseWindow;
    /** Primary / active document view (backward-compat for menu targeting). */
    readonly documentView: WebContentsView;
    /** P2-36 multi-doc session + MemoryBroker grants. */
    readonly views: DocumentViewManager;
    /** WebContentsView keyed by document id (includes primary). */
    readonly documentViews: ReadonlyMap<string, WebContentsView>;
    /** Open another document process and activate it. */
    readonly openDocumentView: (documentId: string) => WebContentsView;
    /** Close a document process (cannot close the last remaining view). */
    readonly closeDocumentView: (documentId: string) => void;
    /** Activate an open document and re-layout. */
    readonly activateDocumentView: (documentId: string) => void;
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
export declare function createDocumentWindow(preloadPath: string, devServerUrl: string | null): DocumentWindowHandle;
/** Where the packaged renderer bundle lives, relative to the built main entry. */
export declare function rendererRoot(mainDir: string): string;
//# sourceMappingURL=createDocumentWindow.d.ts.map