/**
 * Production wiring for the perf HUD — **P0-31**.
 *
 * Spec: [`08-Performance-and-Tech-Decisions.md` §B.4.3], [`03` §14.2].
 *
 * This is the only file that knows *where* each of the HUD's numbers comes from, which
 * is why it is separate from `perfHud.ts`: the HUD renders a
 * {@link PerfHudSources | source object} and nothing else, so the component tier can
 * drive it with stubs and this module can be replaced wholesale when P1-04's `TileCache`
 * and P1-24's scheduler have real numbers to give.
 *
 * **No new instrumentation is added here.** Every reader below is an export that
 * P0-17 / P0-19 / P0-25 already shipped:
 *
 * | Readout | Export | Item |
 * |---|---|---|
 * | Frame ring | `frameRecorder` | P0-17 |
 * | Crossings | `frameCounters()`, `sessionCounters()`, `beginFrame()` | P0-19 |
 * | Backend | `probeGpu()` → `summarizeProbe()` | P0-25 |
 * | Tile cache | the newest `FrameRecord.cache` | P0-17 (no writer until P1-04) |
 *
 * React is not importable from this directory — `.dependency-cruiser.cjs`'s
 * `no-react-in-bindings-or-gpu` rule covers `packages/ui/src/perf/hud/`, because
 * `03` §14.2 puts the HUD on a per-frame path and Spine Rule 2 applies to it.
 */

import { beginFrame, frameCounters, frameRecorder, sessionCounters } from '@psyclone/core-bindings';
import { probeGpu, summarizeProbe } from '@psyclone/gpu';

import {
  presentSessionInfo,
  presentSessionLabel,
} from '../../viewport/presentSession.js';
import type { CrossingCounts, PerfHudSources, TileCacheReadout } from './perfHud.js';

const NO_CACHE: TileCacheReadout = {
  residentBytes: 0,
  logicalBytes: 0,
  budgetBytes: 0,
  pinnedBytes: 0,
  wired: false,
};

/**
 * The GPU backend name, probed **once** per session and cached.
 *
 * `05` §9.3 runs the probe once at app start and the probe costs adapter acquisition —
 * doing it per HUD open, let alone per frame, would be a hitch you could see. The
 * promise is created lazily so an app that never opens the HUD never probes.
 */
let backendPromise: Promise<string> | null = null;
let backendLabel: string | null = null;

function startBackendProbe(): void {
  if (backendPromise !== null) return;
  // `requestDevice: false` — the HUD needs the backend *name*, not the measured format
  // matrix, and acquiring a `GPUDevice` from a HUD toggle is a hitch nobody asked for.
  // ADR-004's format matrix is recorded once by `pnpm probe:gpu`, not here.
  backendPromise = probeGpu({ requestDevice: false })
    .then((r) => summarizeProbe(r))
    .catch(
      // ADR-021 rule 3: the probe answering "no GPU" is a value, not an exception, but a
      // rejection here must still not take the HUD with it.
      (cause: unknown) => `probe failed: ${String(cause)}`,
    );
  void backendPromise.then((label) => {
    backendLabel = label;
  });
}

/** Reset the cached probe. Tests only. */
export function resetBackendProbe(): void {
  backendPromise = null;
  backendLabel = null;
}

/**
 * Build the real source object.
 *
 * @param jobQueueDepth how many jobs are outstanding. Supplied by the caller because
 *   `03` §2.1 keeps this package from reaching into the shell, and because the Phase 0
 *   answer (`CoreClient`'s pending command count) is replaced wholesale by P1-24's
 *   per-tier scheduler depths.
 */
export function createHudSources(jobQueueDepth: () => number): PerfHudSources {
  startBackendProbe();
  return {
    recorder: frameRecorder,
    frameCrossings: (): CrossingCounts => frameCounters(),
    sessionCrossings: (): CrossingCounts => sessionCounters(),
    beginFrameCounters: beginFrame,
    backendName: (): string | null => {
      // Prefer live present session once P1-22 is running; probe is fallback.
      const session = presentSessionInfo();
      if (session.frames > 0) {
        const base = presentSessionLabel();
        return backendLabel ? `${base} · ${backendLabel}` : base;
      }
      return backendLabel;
    },
    jobQueueDepth,
    tileCache: (): TileCacheReadout => {
      let out: TileCacheReadout = NO_CACHE;
      frameRecorder.forEachRecent(1, (r) => {
        // `04` §5.5 / `08` §B.4.3: a cache that has never been written reports every
        // field zero, and printing `0 B / 0 B (0%)` as though it were a measurement is
        // exactly the "decorative harness" `09` §4's risk table warns about. `wired`
        // carries the difference, and the HUD prints the owning task instead.
        const wired = r.cache.budgetBytes > 0 || r.cache.residentBytes > 0;
        out = {
          residentBytes: r.cache.residentBytes,
          logicalBytes: r.cache.logicalBytes,
          budgetBytes: r.cache.budgetBytes,
          pinnedBytes: r.cache.pinnedBytes,
          wired,
        };
      });
      return out;
    },
  };
}
