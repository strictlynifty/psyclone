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

import { join } from 'node:path';

import { BaseWindow, WebContentsView } from 'electron';

import { PSY_SCHEME } from '../protocol/psyScheme.js';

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

  const documentView = new WebContentsView({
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

  window.contentView.addChildView(documentView);

  const layout = (): void => {
    const { width, height } = window.getContentBounds();
    documentView.setBounds({ x: 0, y: 0, width, height });
  };
  layout();
  window.on('resize', layout);

  if (devServerUrl !== null) {
    void documentView.webContents.loadURL(devServerUrl);
  } else {
    void documentView.webContents.loadURL(`${PSY_SCHEME}://app/index.html`);
  }

  documentView.webContents.once('did-finish-load', () => {
    window.show();
  });

  return { window, documentView };
}

/** Where the packaged renderer bundle lives, relative to the built main entry. */
export function rendererRoot(mainDir: string): string {
  return join(mainDir, '../renderer');
}
