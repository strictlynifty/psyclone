/**
 * `PreloadBridge` — component **C10** (`03` §4).
 *
 * Spec: [`03-Architecture-Overview.md` §3.2, §4 C10, §12.2], `09` §4 **P0-08**,
 * `09` §5 day 5.
 *
 * > "`src/preload/` — **contextBridge — the ONLY main↔renderer API**" — `03` §3.2
 * > "The only main↔renderer surface; `contextBridge`, **no Node in the renderer**"
 * > — `03` §4 C10
 *
 * # Why the surface is this small
 *
 * `contextIsolation: true` and `nodeIntegration: false` are non-negotiable (set in
 * `src/main/windows/`). Everything the renderer may do to the OS goes through this
 * object, which means every addition here is a security review. The Phase 0 surface is
 * what `09` §4's Phase 0 items actually need: the platform identity the UI branches on
 * (`02` §10.4's `Ctrl`→`⌘` mapping), the threading-mode report Spine C6 requires, and
 * the menu→command channel `09` §5 day 6 wires up.
 *
 * `12.2`'s full `PlatformServices` interface — dialogs, clipboard, scratch root,
 * display info — is **not** here. It lands in `packages/platform` with its per-shell
 * implementations, and this bridge becomes its Electron transport. Exposing a
 * half-implemented `PlatformServices` now would let the UI code against a shape that is
 * going to change.
 */

import { contextBridge, ipcRenderer } from 'electron';

/** The entire renderer-visible surface. Keep it auditable. */
export interface PsycloneBridge {
  /** `02` §10.4's platform keymap mapping depends on this. */
  readonly platform: NodeJS.Platform;
  /** Electron/Chromium/Node versions, for Help ▸ About and crash reports. */
  readonly versions: {
    readonly electron: string;
    readonly chrome: string;
    readonly node: string;
  };
  /**
   * Report the renderer's threading mode to the main process at boot.
   *
   * `09` §4 Phase 0 exit criterion 11: "`crossOriginIsolated === true` in the packaged
   * app under the `psy://` protocol, and the app **logs which threading mode it
   * selected**." The renderer is the only place that can observe this, and the main
   * process is the only place that can log it durably.
   */
  reportThreadingMode(isolated: boolean): void;
  /** Menu ▸ command dispatch (`03` §4 C03/C24, `09` §5 day 6). */
  onMenuCommand(handler: (commandId: string) => void): () => void;
  /**
   * Persist crash journal JSON under userData/journals (**P3-26 / P5-12**).
   * Returns absolute path written.
   */
  writeJournal(documentId: string, json: string): Promise<string>;
  /** Dual-write .psy checkpoint next to journal (**P3-26**). */
  writeCheckpoint(documentId: string, bytes: Uint8Array): Promise<string>;
  /** Read durable checkpoint bytes if present. */
  readCheckpoint(documentId: string): Promise<number[] | null>;
  /** Scan dirty journals on disk. */
  recoveryScan(): Promise<{
    needsRecovery: number;
    candidates: Array<{
      documentId: string;
      journalPath: string;
      revision: number;
      dirty: boolean;
    }>;
    skipped: string[];
  }>;
  /** Delete a recovered/dismissed journal file. */
  recoveryDelete(path: string): Promise<boolean>;
}

const bridge: PsycloneBridge = {
  platform: process.platform,
  versions: {
    electron: process.versions.electron ?? 'unknown',
    chrome: process.versions.chrome ?? 'unknown',
    node: process.versions.node ?? 'unknown',
  },
  reportThreadingMode: (isolated: boolean) => {
    ipcRenderer.send('psyclone:threading-mode', isolated);
  },
  onMenuCommand: (handler: (commandId: string) => void) => {
    const listener = (_event: unknown, commandId: string): void => {
      handler(commandId);
    };
    ipcRenderer.on('psyclone:menu-command', listener);
    return () => {
      ipcRenderer.off('psyclone:menu-command', listener);
    };
  },
  writeJournal: (documentId: string, json: string) =>
    ipcRenderer.invoke('psyclone:journal-write', documentId, json) as Promise<string>,
  writeCheckpoint: (documentId: string, bytes: Uint8Array) =>
    ipcRenderer.invoke('psyclone:checkpoint-write', documentId, bytes) as Promise<string>,
  readCheckpoint: (documentId: string) =>
    ipcRenderer.invoke('psyclone:checkpoint-read', documentId) as Promise<number[] | null>,
  recoveryScan: () =>
    ipcRenderer.invoke('psyclone:recovery-scan') as Promise<{
      needsRecovery: number;
      candidates: Array<{
        documentId: string;
        journalPath: string;
        revision: number;
        dirty: boolean;
      }>;
      skipped: string[];
    }>,
  recoveryDelete: (path: string) =>
    ipcRenderer.invoke('psyclone:recovery-delete', path) as Promise<boolean>,
};

// `exposeInMainWorld` rather than assigning to `window`: with contextIsolation on, the
// preload's `window` is a *different* realm from the renderer's, so a direct assignment
// silently does nothing.
contextBridge.exposeInMainWorld('psyclone', bridge);
