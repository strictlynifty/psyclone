/**
 * Shell-environment probes.
 *
 * `02` §10 and `03` §3.2 place the native menu bar in the Electron shell
 * exclusively; the browser build adds its own menu bar. The UI can only tell
 * which host it's inside by probing `globalThis.psyclone` — the preload
 * bridge exposed in `apps/desktop/src/preload/index.ts` via `contextBridge`.
 */

export interface MinimalPsycloneBridge {
  readonly platform: string;
}

/** True when running inside the Electron renderer (preload bridge present). */
export function isElectronShell(): boolean {
  const g = globalThis as unknown as { psyclone?: MinimalPsycloneBridge };
  return typeof g.psyclone === 'object' && g.psyclone !== null;
}
