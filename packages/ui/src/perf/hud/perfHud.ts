/**
 * The in-app performance HUD — **P0-31**.
 *
 * Spec: [`08-Performance-and-Tech-Decisions.md` §B.4.3] (the HUD's sections and their
 * contents), [`03-Architecture-Overview.md` §14.2] (the metric/source/threshold table
 * and the `Ctrl/⌘+Alt+P` toggle), `09` §4 Phase 0 **exit criterion 10**:
 *
 * > "The perf HUD (`Ctrl/⌘+Alt+P`) opens and shows a live frame-time sparkline, backend
 * > name, and boundary-crossing counts — all zero-workload, all non-zero counters."
 *
 * # This file is the reason CLAUDE.md Rule 2 exists
 *
 * `03` §14.2's closing line: *"The HUD is an overlay canvas, not a React tree — it is a
 * per-frame path and Spine Rule 2 applies to it too."* CLAUDE.md §9 names the failure
 * mode: *"a state update from a per-frame callback silently puts React in the render
 * loop."* A HUD that `setState`s its frame time sixty times a second re-renders a React
 * subtree sixty times a second **to display how slow things are**, and the measurement
 * becomes a cost centre in the thing it measures.
 *
 * So this module:
 *
 * - **imports no React**, and `.dependency-cruiser.cjs`'s `no-react-in-bindings-or-gpu`
 *   rule forbids it from ever doing so — the same rule that guards the imperative
 *   viewport overlay;
 * - builds its DOM **once**, in {@link createPerfHud}, and thereafter only mutates
 *   `Text.nodeValue` and canvas pixels;
 * - owns its own `requestAnimationFrame` loop, injectable so tests drive frames
 *   deterministically;
 * - allocates nothing per frame on the sparkline path and formats a string only when
 *   the value it would print has actually changed.
 *
 * `packages/ui/test/perfHud.test.tsx` asserts the property rather than trusting this
 * comment: a `React.Profiler` around the mounted shell records **zero** commits across
 * 120 driven frames while the HUD's own readouts change.
 *
 * # What it reads, and what is honestly zero in Phase 0
 *
 * Every number comes from instrumentation that already shipped — P0-17's frame ring,
 * P0-19's crossing counters, P0-25's GPU probe. Nothing here adds a new counter or a
 * new boundary call. Two of `08` §B.4.3's readouts have no producer yet and the HUD
 * says so in the readout itself rather than printing a confident `0`:
 *
 * | Readout | Source today | Real when |
 * |---|---|---|
 * | Frame sparkline, p50/p95/max | P0-17 `FrameRecorder`, driven by this loop | P1-22's present pipeline takes over the ring |
 * | Backend | P0-25 `probeGpu()` → `summarizeProbe()` | now |
 * | Crossings | P0-19 `frameCounters()` / `sessionCounters()` | now |
 * | Tile cache | `FrameRecord.cache` — no writer yet | **P1-04** wires `TileCache` |
 * | Job queue | `CoreClient` pending commands | **P1-24** wires the scheduler tiers |
 */

import type { FrameRecorder, FrameTimeStats } from '@psyclone/core-bindings';

import {
  drawSparkline,
  resolveSparklinePalette,
  SPARKLINE_FRAMES,
  type Sparkline2D,
  type SparklinePalette,
} from './sparkline.js';

/** `08` §B.4.5's three boundary classes, as the HUD reads them. */
export interface CrossingCounts {
  readonly jsWasm: number;
  readonly workerMessage: number;
  readonly mainIpc: number;
  readonly bytesIn: number;
  readonly bytesOut: number;
}

/** Tile-cache occupancy — `08` §B.4.3's Memory section, `04` §5.5's accounting. */
export interface TileCacheReadout {
  readonly residentBytes: number;
  readonly logicalBytes: number;
  readonly budgetBytes: number;
  readonly pinnedBytes: number;
  /** `false` while no `TileCache` writes the frame record (Phase 0). */
  readonly wired: boolean;
}

/**
 * Everything the HUD reads, injected.
 *
 * Injected rather than imported so the HUD has no opinion about where a number comes
 * from and so `10` §7.2's component tier can drive it with stubs. The production wiring
 * is `../hudSources.ts`.
 */
export interface PerfHudSources {
  /** P0-17's ring. The HUD reads it; it never owns the records. */
  readonly recorder: FrameRecorder;
  /** P0-19, this frame. */
  frameCrossings(): CrossingCounts;
  /** P0-19, cumulative since load — the counters `09` §4 criterion 10 wants non-zero. */
  sessionCrossings(): CrossingCounts;
  /**
   * P0-19's `beginFrame()` — *"call once per `requestAnimationFrame`, before the
   * frame's work"*. Nothing in Phase 0 calls it, so without this the per-frame counters
   * would silently accumulate into session totals and `08` §B.4.5's budget assertion
   * would never re-arm. Called only when {@link PerfHudOptions.driveFrameRing} is on,
   * for the same reason and by the same owner.
   */
  beginFrameCounters(): void;
  /** P0-25's `summarizeProbe()`, or `null` until the probe resolves. */
  backendName(): string | null;
  /** `03` §14.2's "Job queue depth per tier"; one untiered number until P1-24. */
  jobQueueDepth(): number;
  /** `08` §B.4.3's tile-cache block. */
  tileCache(): TileCacheReadout;
}

export interface PerfHudOptions {
  /**
   * Frame scheduler. Defaults to `requestAnimationFrame`; a test passes its own so
   * frames are driven by the assertion rather than by a timer.
   */
  readonly requestFrame?: (cb: (timeMs: number) => void) => number;
  readonly cancelFrame?: (handle: number) => void;
  /** `performance.now()` in ms. Injectable for the same reason. */
  readonly nowMs?: () => number;
  /**
   * Open and close a {@link FrameRecorder} frame around each tick.
   *
   * **Phase 0 has no present pipeline.** `03` §14.2 sources the frame time from
   * `PresentPipeline`, which is P1-22, so in Phase 0 the only thing that knows when a
   * frame began and ended is this loop — and a HUD reading an unwritten ring is `09`
   * §4's own risk-table entry, *"the perf harness is built but nothing writes to it, so
   * it is decorative"*. The interval between two `requestAnimationFrame` callbacks is a
   * real frame time, not a synthetic one.
   *
   * **Set this to `false` the day P1-22 lands**, or the two will fight over the ring.
   */
  readonly driveFrameRing?: boolean;
  /**
   * How often the text readouts are re-formatted, ms. The sparkline redraws every
   * frame; nine numbers do not need to.
   */
  readonly textRefreshMs?: number;
}

export interface PerfHud {
  /** Stop the loop and remove the DOM. Idempotent. */
  destroy(): void;
  /** Run one tick synchronously. Tests; the loop calls it internally. */
  tick(timeMs: number): void;
  /** The HUD's root element, for tests. */
  readonly element: HTMLElement;
}

const MS_PER_US = 1 / 1000;

function formatMs(us: number): string {
  return `${(us * MS_PER_US).toFixed(2)} ms`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GiB`;
}

/**
 * One `label: value` row, with the value's `Text` node kept so updating it is a
 * `nodeValue` write and not a DOM tree edit.
 */
interface Row {
  readonly node: Text;
  last: string;
}

function addRow(parent: HTMLElement, label: string, testId: string): Row {
  const doc = parent.ownerDocument;
  const row = doc.createElement('div');
  row.className = 'psy-hud-row';

  const key = doc.createElement('span');
  key.className = 'psy-hud-key';
  key.textContent = label;

  const value = doc.createElement('span');
  value.className = 'psy-hud-value';
  value.setAttribute('data-testid', testId);
  const node = doc.createTextNode('—');
  value.appendChild(node);

  row.append(key, value);
  parent.appendChild(row);
  return { node, last: '—' };
}

function setRow(row: Row, text: string): void {
  // Guarded because assigning an identical string still dirties the node and can cost a
  // style recalculation. At 120 Hz with nine rows that is 1,080 needless invalidations
  // a second, all of them inside the frame the HUD is measuring.
  if (row.last === text) return;
  row.last = text;
  row.node.nodeValue = text;
}

function addSection(parent: HTMLElement, title: string): HTMLElement {
  const doc = parent.ownerDocument;
  const section = doc.createElement('section');
  section.className = 'psy-hud-section';
  const heading = doc.createElement('h2');
  heading.className = 'psy-hud-heading';
  heading.textContent = title;
  section.appendChild(heading);
  parent.appendChild(section);
  return section;
}

/**
 * Build the HUD into `container` and start its loop.
 *
 * The returned handle is the only way to stop it. Nothing about this function touches
 * React, and the element it creates is a sibling of the React root's subtree rather
 * than a child of any component's output.
 */
export function createPerfHud(
  container: HTMLElement,
  sources: PerfHudSources,
  options: PerfHudOptions = {},
): PerfHud {
  const doc = container.ownerDocument;
  const view = doc.defaultView;
  const requestFrame =
    options.requestFrame ??
    ((cb: (t: number) => void) =>
      view?.requestAnimationFrame !== undefined ? view.requestAnimationFrame(cb) : 0);
  const cancelFrame =
    options.cancelFrame ??
    ((h: number) => {
      view?.cancelAnimationFrame?.(h);
    });
  const nowMs = options.nowMs ?? (() => view?.performance?.now() ?? 0);
  const driveFrameRing = options.driveFrameRing ?? true;
  const textRefreshMs = options.textRefreshMs ?? 200;

  const root = doc.createElement('aside');
  root.className = 'psy-hud';
  root.setAttribute('data-testid', 'perf-hud');
  root.setAttribute('role', 'complementary');
  root.setAttribute('aria-label', 'Performance HUD');

  const header = doc.createElement('header');
  header.className = 'psy-hud-title';
  header.textContent = 'Performance';
  root.appendChild(header);

  // --- Frame (08 §B.4.3 Frame section) ---------------------------------------
  const frameSection = addSection(root, 'Frame');
  const canvas = doc.createElement('canvas');
  canvas.className = 'psy-hud-sparkline';
  canvas.setAttribute('data-testid', 'perf-hud-sparkline');
  // A fixed backing-store size. The HUD is a diagnostic overlay at a fixed CSS size, so
  // there is no DPR-driven resize path to get wrong, and resizing a canvas reallocates
  // its backing store — not something to do inside a frame callback.
  canvas.width = SPARKLINE_FRAMES * 2;
  canvas.height = 48;
  frameSection.appendChild(canvas);
  const frameTimeRow = addRow(frameSection, 'p50 / p95 / max', 'perf-hud-frame-time');
  const framesRow = addRow(frameSection, 'frames closed', 'perf-hud-frames');
  const backendRow = addRow(frameSection, 'backend', 'perf-hud-backend');
  // Default until first refreshText — e2e waits for this to leave 'probing…'.
  setRow(backendRow, 'probing…');

  // --- Boundary (08 §B.4.5) --------------------------------------------------
  //
  // "this realm" is not a hedge. `08` §B.4.5's counters are per-JS-realm module state,
  // and the wasm instance lives in the document worker (`03` §5.2) — so the renderer's
  // own `jsWasm` count is legitimately 0 while its `workerMessage` count is not. A HUD
  // that showed a merged figure would have to make a boundary crossing per frame to
  // fetch the worker's counters, which is the thing being measured.
  const boundarySection = addSection(root, 'Boundary — this realm');
  const crossingsRow = addRow(boundarySection, 'crossings (session)', 'perf-hud-crossings');
  const crossingsFrameRow = addRow(
    boundarySection,
    'crossings (frame)',
    'perf-hud-crossings-frame',
  );
  const crossingBytesRow = addRow(boundarySection, 'payload bytes', 'perf-hud-crossing-bytes');

  // --- Memory + scheduler (08 §B.4.3 Memory; 03 §14.2 job queue) -------------
  const memorySection = addSection(root, 'Memory & jobs');
  const tileCacheRow = addRow(memorySection, 'tile cache', 'perf-hud-tile-cache');
  const pinnedRow = addRow(memorySection, 'pinned / sharing', 'perf-hud-tile-sharing');
  const jobQueueRow = addRow(memorySection, 'job queue depth', 'perf-hud-job-queue');

  container.appendChild(root);

  const ctx = canvas.getContext('2d') as Sparkline2D | null;

  // ADR-024: the canvas reads the same `12` §2 tokens the panel around it does. Resolved
  // once, here, because `getComputedStyle` forces a style recalculation and a per-frame
  // one would land inside the frame this HUD exists to measure.
  const palette: SparklinePalette = resolveSparklinePalette(root);

  // Allocated once. `08` §B.4.1's "allocated once, never resized", applied to the HUD's
  // own read path: `recorder.recent(n)` would allocate an array of live records every
  // frame, so the samples are pulled through `forEachRecent`, which allocates nothing.
  const samplesUs: number[] = new Array<number>(SPARKLINE_FRAMES).fill(0);

  let handle: number | null = null;
  let destroyed = false;
  let lastTextMs = -Infinity;

  const refreshText = (stats: FrameTimeStats): void => {
    setRow(
      frameTimeRow,
      `${formatMs(stats.p50Us)} / ${formatMs(stats.p95Us)} / ${formatMs(stats.maxUs)}`,
    );
    setRow(framesRow, `${sources.recorder.framesClosed} (${stats.samples} in window)`);
    // `09` §4 criterion 10 asks for the *backend name*. Until the probe resolves the
    // honest answer is that it is still being probed, not `none`.
    setRow(backendRow, sources.backendName() ?? 'probing…');

    const session = sources.sessionCrossings();
    const frame = sources.frameCrossings();
    setRow(
      crossingsRow,
      `${session.jsWasm} js↔wasm · ${session.workerMessage} worker · ${session.mainIpc} ipc`,
    );
    setRow(
      crossingsFrameRow,
      `${frame.jsWasm} / ${frame.workerMessage} / ${frame.mainIpc} (budget 32 / 8 / 4)`,
    );
    setRow(
      crossingBytesRow,
      `${formatBytes(session.bytesOut)} out · ${formatBytes(session.bytesIn)} in`,
    );

    const cache = sources.tileCache();
    if (cache.wired) {
      const pct =
        cache.budgetBytes > 0 ? Math.round((cache.residentBytes / cache.budgetBytes) * 100) : 0;
      setRow(
        tileCacheRow,
        `${formatBytes(cache.residentBytes)} / ${formatBytes(cache.budgetBytes)} (${pct}%)`,
      );
      // `08` §B.4.3: "the ratio between them is the COW sharing factor, and a sharing
      // factor that collapses toward 1.0 during a stroke means COW is not working".
      const sharing =
        cache.residentBytes > 0 ? (cache.logicalBytes / cache.residentBytes).toFixed(2) : '—';
      setRow(pinnedRow, `${formatBytes(cache.pinnedBytes)} pinned · ×${sharing} shared`);
    } else {
      setRow(tileCacheRow, '0 B / 0 B — no TileCache yet (P1-04)');
      setRow(pinnedRow, '0 B pinned · ×— shared');
    }

    setRow(jobQueueRow, `${sources.jobQueueDepth()} pending`);
  };

  const tick = (timeMs: number): void => {
    if (destroyed) return;
    const nowUs = timeMs * 1000;

    // 1. Close the frame that just ended, so its duration is the real interval between
    //    two presents rather than the time the HUD spent drawing.
    if (driveFrameRing && sources.recorder.isOpen) {
      sources.recorder.endFrame(nowUs);
    }

    // 2. Pull the window. `forEachRecent` walks newest-first; the samples are written
    //    back-to-front so the sparkline reads left-to-right like every other timeline.
    const n = Math.min(sources.recorder.length, SPARKLINE_FRAMES);
    let i = 0;
    sources.recorder.forEachRecent(n, (r) => {
      samplesUs[n - 1 - i] = Math.max(0, r.presentTsUs - r.beginTsUs);
      i += 1;
    });
    if (ctx !== null) {
      drawSparkline(ctx, {
        width: canvas.width,
        height: canvas.height,
        samplesUs,
        count: n,
        palette,
      });
    }

    // 3. Text, throttled. Reading the stats is O(window) and formatting allocates.
    if (timeMs - lastTextMs >= textRefreshMs) {
      lastTextMs = timeMs;
      refreshText(sources.recorder.stats(SPARKLINE_FRAMES));
    }

    // 4. Open the next frame last, so nothing above lands in it.
    if (driveFrameRing) {
      sources.beginFrameCounters();
      sources.recorder.beginFrame(undefined, nowUs);
    }
  };

  const loop = (timeMs: number): void => {
    tick(timeMs);
    if (!destroyed) handle = requestFrame(loop);
  };

  // Seed the first frame so the very first tick has something to close and the HUD is
  // never blank for a frame.
  if (driveFrameRing) {
    sources.recorder.beginFrame(undefined, nowMs() * 1000);
  } else {
    // P1-22 present session owns the ring. Paint once immediately so shell/e2e
    // reads never race the first rAF (Electron opens HUD and asserts same-turn).
    tick(nowMs());
  }
  handle = requestFrame(loop);

  return {
    element: root,
    tick,
    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      if (handle !== null) cancelFrame(handle);
      handle = null;
      if (driveFrameRing && sources.recorder.isOpen) sources.recorder.endFrame(nowMs() * 1000);
      root.remove();
    },
  };
}
