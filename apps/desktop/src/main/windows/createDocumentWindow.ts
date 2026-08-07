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

import { join } from 'node:path';

import { BaseWindow, WebContentsView } from 'electron';

import { PSY_SCHEME } from '../protocol/psyScheme.js';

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

const PRIMARY_DOC_ID = 'primary';

/**
 * Create the main window.
 *
 * @param preloadPath absolute path to the built preload script.
 * @param devServerUrl when set, the renderer is loaded from the electron-vite dev
 *   server instead of `psy://`. Note that this **loses cross-origin isolation** —
 *   `09` §4 exit criterion 11 is a *packaged-mode* criterion for exactly this reason,
 *   and the boot log says which mode is active so the difference is never a surprise.
 */
export function createDocumentWindow(
  preloadPath: string,
  devServerUrl: string | null,
): DocumentWindowHandle {
  const window = new BaseWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 600,
    // 02 §2: a tool window. The real chrome is a WebContentsView (ADR-005) in Phase 2.
    backgroundColor: '#1b1b1e',
    show: false,
  });

  // chromeHeight 0: AppShell currently owns chrome inside the same view.
  const views = new DocumentViewManager({ chromeHeight: 0 });
  const documentViews = new Map<string, WebContentsView>();

  const makeView = (): WebContentsView =>
    new WebContentsView({
      webPreferences: {
        preload: preloadPath,
        // Non-negotiable (03 §4 C10). No Node in the renderer, ever.
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true,
        // Spine C6: the headers come from the psy:// handler; this only permits the
        // renderer to *use* the isolation it is granted.
        experimentalFeatures: false,
      },
    });

  const loadView = (view: WebContentsView): void => {
    if (devServerUrl !== null) {
      void view.webContents.loadURL(devServerUrl);
    } else {
      void view.webContents.loadURL(`${PSY_SCHEME}://app/index.html`);
    }
  };

  const applyLayout = (): void => {
    const { width, height } = window.getContentBounds();
    views.setContentSize({ width, height });
    const layout = views.layout();
    for (const [id, view] of documentViews) {
      const b = layout.get(id);
      if (b) view.setBounds(b);
    }
  };

  const documentView = makeView();
  window.contentView.addChildView(documentView);
  documentViews.set(PRIMARY_DOC_ID, documentView);
  views.open(PRIMARY_DOC_ID);
  applyLayout();
  window.on('resize', applyLayout);

  loadView(documentView);

  documentView.webContents.once('did-finish-load', () => {
    window.show();
  });

  const openDocumentView = (documentId: string): WebContentsView => {
    if (documentViews.has(documentId)) {
      views.open(documentId);
      applyLayout();
      return documentViews.get(documentId)!;
    }
    const view = makeView();
    window.contentView.addChildView(view);
    documentViews.set(documentId, view);
    views.open(documentId);
    loadView(view);
    applyLayout();
    return view;
  };

  const closeDocumentView = (documentId: string): void => {
    if (documentId === PRIMARY_DOC_ID && views.openCount <= 1) {
      return; // never tear down the last host view
    }
    const view = documentViews.get(documentId);
    if (!view) return;
    window.contentView.removeChildView(view);
    // Prefer close(); fall back if an older Electron build only has destroy.
    const wc = view.webContents as Electron.WebContents & { destroy?: () => void };
    if (typeof wc.close === 'function') {
      wc.close();
    } else {
      wc.destroy?.();
    }
    documentViews.delete(documentId);
    views.close(documentId);
    applyLayout();
  };

  const activateDocumentView = (documentId: string): void => {
    views.activate(documentId);
    applyLayout();
  };

  return {
    window,
    documentView,
    views,
    documentViews,
    openDocumentView,
    closeDocumentView,
    activateDocumentView,
  };
}

/** Where the packaged renderer bundle lives, relative to the built main entry. */
export function rendererRoot(mainDir: string): string {
  return join(mainDir, '../renderer');
}
