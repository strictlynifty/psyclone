/**
 * The renderer entry.
 *
 * Spec: [`03-Architecture-Overview.md` §3.2] — "`src/renderer/` — **~200 lines: mounts
 * `@psyclone/ui`, nothing else**".
 *
 * That line is a constraint, not a description. `03` §2.1: "React components may not
 * import from `apps/desktop`. The UI cannot know it is inside Electron." The corollary
 * is that everything Electron-specific has to live *here*, in the shell's own entry,
 * and reach the UI through `@psyclone/platform` — which is why the bridge is read here
 * and not inside `AppShell`.
 */

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { AppShell, coreGeneration, reloadCore } from '@psyclone/ui';
import { runCommand, asCommandId } from '@psyclone/ui-state';

import '@psyclone/tokens/tokens.css';
import '@psyclone/ui/app.css';

/** The preload surface (`apps/desktop/src/preload`). Absent in a plain browser, which
 * is exactly how the headless renderer verification runs. */
interface PsycloneBridge {
  readonly platform: string;
  readonly versions: { readonly electron: string; readonly chrome: string; readonly node: string };
  reportThreadingMode(isolated: boolean): void;
  onMenuCommand(handler: (commandId: string) => void): () => void;
}

const bridge = (globalThis as unknown as { psyclone?: PsycloneBridge }).psyclone;

if (bridge !== undefined) {
  // 09 §4 Phase 0 exit criterion 11 — the renderer is the only place that can observe
  // this, so it reports it to the main process, which logs it durably.
  bridge.reportThreadingMode(
    (globalThis as unknown as { crossOriginIsolated?: boolean }).crossOriginIsolated === true,
  );

  // 09 §5 day 6: the menu dispatches into the same CommandRegistry the palette and the
  // keymap use. Three real commands in Phase 0; everything else is disabled in the
  // template rather than failing here.
  bridge.onMenuCommand((commandId) => {
    void runCommand(asCommandId(commandId));
  });
} else {
  console.info(
    '[psyclone] no preload bridge — running outside the Electron shell. ' +
      'This is the supported mode for renderer-only verification.',
  );
}

/**
 * **P0-26's entry point into the running renderer.**
 *
 * Two callers, and neither is a debugging convenience:
 *
 * 1. `03` §13.1's dev loop — `cargo watch` → `build:wasm:fast` writes a new `.wasm`,
 *    and the watcher asks the renderer to swap the core with the React tree intact.
 * 2. `03` §6.6's Poison path — "`WorkerHost` tears down the worker, spawns a fresh
 *    one". After a wasm trap the *only* way back to a usable app is a respawn, so this
 *    must exist in a packaged build too, not just under `import.meta.env.DEV`.
 *
 * It lives here rather than in `@psyclone/ui` because a global is a shell affordance
 * and `03` §2.1 keeps the UI ignorant of its host.
 */
(globalThis as unknown as { psycloneDev?: unknown }).psycloneDev = {
  reloadCore,
  coreGeneration,
};

const container = document.getElementById('psyclone-root');
if (container === null) {
  throw new Error('renderer: #psyclone-root is missing from index.html');
}

createRoot(container).render(
  <StrictMode>
    <AppShell />
  </StrictMode>,
);
