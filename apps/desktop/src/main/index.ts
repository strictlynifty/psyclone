/**
 * `ShellMain` — component **C01** (`03` §4). The Electron main entry.
 *
 * Spec: [`03-Architecture-Overview.md` §5.1], `09` §4 **P0-08 / P0-09 / P0-10**,
 * `09` §5 day 5–6.
 *
 * Order matters here and the ordering bugs are all silent:
 *
 * 1. `registerPsySchemePrivileges()` **before** `app.whenReady()` — Electron reads the
 *    privileged-scheme table during protocol setup and ignores a later call.
 * 2. `registerPsySchemeHandler()` **after** ready, before the first `loadURL`.
 * 3. The menu is built **once** (`03` §4 C03) and mutated thereafter.
 */

import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { app, BrowserWindow, ipcMain, type WebContents } from 'electron';

import { applyMenuState, buildApplicationMenu, installApplicationMenu } from './menu/buildMenu.js';
import { NativeAddonHost } from './native/NativeAddonHost.js';
import { registerPsySchemeHandler, registerPsySchemePrivileges } from './protocol/psyScheme.js';
import {
  createFsRecoveryStore,
  readCheckpointFile,
  scanRecoveryOnLaunch,
  writeCheckpointFile,
  writeJournalFile,
} from './services/recovery.js';
import {
  createDocumentWindow,
  rendererRoot,
  type DocumentWindowHandle,
} from './windows/createDocumentWindow.js';

const MAIN_DIR = dirname(fileURLToPath(import.meta.url));

/** electron-vite sets this in dev. `null` in a packaged build. */
const DEV_SERVER_URL: string | null = process.env['ELECTRON_RENDERER_URL'] ?? null;

let mainWindow: DocumentWindowHandle | null = null;

/** C07 (`03` §4). Started after ready; absence is a supported state, not a failure. */
const nativeHost = new NativeAddonHost();

// (1) Must happen at module scope, before `whenReady`.
registerPsySchemePrivileges();

// 03 §5.1 / ADR-005: one window holds every document, so a second instance must focus
// the first rather than open its own.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    mainWindow?.window.focus();
  });
}

app
  .whenReady()
  .then(() => {
    // (2) The scheme handler, before any load.
    if (DEV_SERVER_URL === null) {
      registerPsySchemeHandler(rendererRoot(MAIN_DIR));
    } else {
      console.warn(
        '[psyclone] dev server mode: the renderer is served over http, NOT psy://. ' +
          'crossOriginIsolated will be false and SharedArrayBuffer unavailable ' +
          '(Spine C6 degradation). 09 §4 exit criterion 11 is a packaged-mode criterion.',
      );
    }

    // 09 §4 exit criterion 11: log which threading mode the renderer selected.
    ipcMain.on('psyclone:threading-mode', (_event, isolated: boolean) => {
      console.info(
        `[psyclone] renderer threading mode: ${isolated ? 'shared (crossOriginIsolated)' : 'message-passing'}`,
      );
    });

    // P0-13 / ADR-012: fork the native addon's host. This is deliberately NOT awaited
    // — the addon is optional by construction (`03` §6.2 reports it as a capability),
    // and blocking window creation on an optional child would make a missing `.node`
    // look like a hang. The report is logged when it arrives.
    void nativeHost.start(join(MAIN_DIR, 'nativeHostEntry.js')).then((status) => {
      console.info(
        status.kind === 'ready'
          ? `[psyclone] native addon ready: ${status.caps.addonVersion} ` +
              `(core ${status.caps.coreVersion}, ${status.caps.target}, ` +
              `panic containment ${status.caps.panicContainment ? 'on' : 'OFF'})` +
              (status.caps.displayProfileNote
                ? ` · ${status.caps.displayProfileNote}`
                : '')
          : `[psyclone] native addon unavailable (${status.reason}): ${status.detail}`,
      );
      // P5-11: push display-profile probe into renderers for soft-proof honesty (P6-19).
      if (status.kind === 'ready') {
        void (async () => {
          try {
            const lenRes = await nativeHost.call({ kind: 'displayProfileIccByteLen' });
            const stRes = await nativeHost.call({ kind: 'displayProfileStatus' });
            const byteLen =
              lenRes.ok && typeof lenRes.value.value === 'number'
                ? lenRes.value.value
                : 0;
            const note =
              stRes.ok && typeof stRes.value.value === 'string'
                ? stRes.value.value
                : (status.caps.displayProfileNote ??
                  'Display profile status from native addon.');
            const available = byteLen > 0 || note.startsWith('available:');
            const payload = JSON.stringify({
              available,
              note,
              byteLen: available ? byteLen : 0,
            });
            console.info(
              `[psyclone] display ICC: ${available ? `${byteLen} bytes` : 'unavailable'} · ${note}`,
            );
            for (const win of BrowserWindow.getAllWindows()) {
              void win.webContents
                .executeJavaScript(
                  `globalThis.__psyDisplayProfile = ${payload};`,
                )
                .catch(() => undefined);
            }
          } catch (err: unknown) {
            console.warn('[psyclone] display profile probe failed:', err);
          }
        })();
      }
    });

    // **P5-12 / P3-26** crash journal scan (OPFS-less: Node userData).
    void scanRecoveryOnLaunch(app.getPath('userData')).then((r) => {
      if (r.needsRecovery > 0) {
        console.warn(
          `[psyclone] recovery: ${r.needsRecovery} dirty journal(s) under userData/journals`,
          r.candidates.map((c) => c.documentId),
        );
      } else {
        console.info('[psyclone] recovery: no dirty journals');
      }
      if (r.skipped.length) {
        console.warn('[psyclone] recovery skipped:', r.skipped);
      }
    });

    ipcMain.handle('psyclone:recovery-scan', async () => {
      return scanRecoveryOnLaunch(app.getPath('userData'));
    });
    ipcMain.handle(
      'psyclone:journal-write',
      async (_e, documentId: string, json: string) => {
        return writeJournalFile(app.getPath('userData'), documentId, json);
      },
    );
    ipcMain.handle(
      'psyclone:checkpoint-write',
      async (_e, documentId: string, bytes: Uint8Array | number[]) => {
        const u8 =
          bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes as number[]);
        return writeCheckpointFile(app.getPath('userData'), documentId, u8);
      },
    );
    ipcMain.handle(
      'psyclone:checkpoint-read',
      async (_e, documentId: string) => {
        const data = readCheckpointFile(app.getPath('userData'), documentId);
        return data ? Array.from(data) : null;
      },
    );
    ipcMain.handle('psyclone:recovery-delete', async (_e, path: string) => {
      const store = createFsRecoveryStore(app.getPath('userData'));
      await store.deleteJournal(path);
      return true;
    });

    // `.cjs`, not `.mjs`: a sandboxed preload (`03` §4 C10) must be CommonJS. See the
    // comment on `preload.build.rollupOptions` in `electron.vite.config.ts`.
    const preloadPath = join(MAIN_DIR, '../preload/index.cjs');
    mainWindow = createDocumentWindow(preloadPath, DEV_SERVER_URL);

    // (3) One template, built once.
    const send = (target: WebContents, commandId: string): void => {
      target.send('psyclone:menu-command', commandId);
    };
    const menu = buildApplicationMenu(send, () => mainWindow?.documentView.webContents ?? null);
    installApplicationMenu(menu, null);
    // Demo / new tab always present after AppShell mounts — enable doc menu items.
    applyMenuState({ hasDocument: true });

    app.on('activate', () => {
      // macOS convention (Spine §4: "honours macOS window conventions").
      if (mainWindow === null) {
        mainWindow = createDocumentWindow(preloadPath, DEV_SERVER_URL);
      }
    });
  })
  .catch((cause: unknown) => {
    console.error('[psyclone] main process failed to start:', cause);
    app.quit();
  });

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// The utility process does not die with the last window on macOS, and an orphaned
// child holding an mmap'd scratch file is exactly the kind of leak that only shows up
// after a long session.
app.on('before-quit', () => {
  nativeHost.dispose();
});
