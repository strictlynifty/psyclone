/**
 * GPU context-loss recovery — **P1-34**, `05` §9.4, `03` §15 R2.
 *
 * Authoritative pixels never live only on the GPU. Recovery rebuilds atlas pages
 * from the TileStore after device recreation.
 */

import type { GpuBackend, LostReason } from './backend.js';

export type RecoverPhase = 'idle' | 'lost' | 'recreating' | 'restored' | 'failed';

export interface RecoverState {
  phase: RecoverPhase;
  reason: LostReason | null;
  attempts: number;
  lastError: string | null;
}

const BACKOFF_MS = [250, 500, 1000, 2000, 4000, 8000] as const;

/**
 * Register loss/restored callbacks and drive exponential backoff recreation.
 * `recreate` is provided by the host (re-init backend + re-upload atlas).
 */
export function installRecovery(
  backend: GpuBackend,
  recreate: () => Promise<void>,
): { state: RecoverState; dispose: () => void } {
  const state: RecoverState = {
    phase: 'idle',
    reason: null,
    attempts: 0,
    lastError: null,
  };
  let timer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;

  const schedule = (): void => {
    if (disposed) return;
    if (state.attempts >= BACKOFF_MS.length) {
      state.phase = 'failed';
      return;
    }
    const delay = BACKOFF_MS[state.attempts] ?? 8000;
    state.attempts += 1;
    state.phase = 'recreating';
    timer = setTimeout(() => {
      void recreate()
        .then(() => {
          if (disposed) return;
          state.phase = 'restored';
          state.attempts = 0;
          state.lastError = null;
        })
        .catch((e: unknown) => {
          state.lastError = e instanceof Error ? e.message : String(e);
          schedule();
        });
    }, delay);
  };

  backend.onContextLost((reason) => {
    state.phase = 'lost';
    state.reason = reason;
    schedule();
  });
  backend.onContextRestored(() => {
    state.phase = 'restored';
    state.attempts = 0;
  });

  return {
    state,
    dispose: () => {
      disposed = true;
      if (timer) clearTimeout(timer);
    },
  };
}

/**
 * Full recovery path after device loss (`05` §9.4): dispose backend resources,
 * re-init on the same surface, re-upload atlas from CPU tiles (caller provides hooks).
 */
export async function recreateEverything(opts: {
  backend: GpuBackend;
  surface: HTMLCanvasElement | OffscreenCanvas;
  reupload: () => Promise<void> | void;
}): Promise<void> {
  opts.backend.dispose();
  await opts.backend.init(opts.surface);
  if (opts.backend.isLost()) {
    throw new Error('recreateEverything: backend still lost after init');
  }
  await opts.reupload();
}
