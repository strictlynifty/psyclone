/**
 * The perf HUD — **P0-31**, `09` §4 Phase 0 **exit criterion 10**.
 *
 * Spec: [`08-Performance-and-Tech-Decisions.md` §B.4.3], [`03` §14.2],
 * [`10-Testing-Strategy.md` §7.2] (RTL for components with *behaviour*).
 *
 * # The test this file exists for
 *
 * `03` §14.2: *"The HUD is an overlay canvas, not a React tree — it is a per-frame path
 * and Spine Rule 2 applies to it too."* CLAUDE.md §9 names the way that is lost: *"a
 * state update from a per-frame callback silently puts React in the render loop."*
 *
 * A `useState<FrameStats>` HUD would pass every functional test in this file — it would
 * show the right numbers, update live, and look identical in a screenshot. What it would
 * do differently is commit a React subtree sixty to a hundred and twenty times a second
 * in order to display how slow things are. That is unobservable in review and
 * unobservable in a screenshot, so it is asserted here:
 * {@link https://react.dev/reference/react/Profiler | `<Profiler>`} counts **commits**,
 * and `no React commit while the HUD is running` is the whole point.
 *
 * The complementary structural guards are in `eslint.config.js` and
 * `.dependency-cruiser.cjs` — `packages/ui/src/perf/hud/**` may not import `react` at
 * all — and both were proven to fail on a deliberate violation on 2026-08-06.
 */

import { Profiler, StrictMode, useSyncExternalStore, type ReactNode } from 'react';
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FrameRecorder } from '@psyclone/core-bindings';

import {
  createPerfHud,
  type CrossingCounts,
  type PerfHudSources,
} from '../src/perf/hud/perfHud.js';
import {
  DEFAULT_SPARKLINE_PALETTE,
  drawSparkline,
  resolveSparklinePalette,
  SPARKLINE_FRAMES,
} from '../src/perf/hud/sparkline.js';

/* -------------------------------------------------------------------------- */
/* A frame driver the test owns                                               */
/* -------------------------------------------------------------------------- */

/**
 * A deterministic `requestAnimationFrame`.
 *
 * The HUD takes its scheduler as an option precisely so this exists: a test that waits
 * on real rAF is a test that measures the CI runner's vsync, and `10` §12.3 wants
 * determinism. Frames are advanced by the assertion, one at a time, at an exact
 * interval.
 */
class FrameDriver {
  #next = 1;
  #pending = new Map<number, (t: number) => void>();
  timeMs = 0;

  readonly requestFrame = (cb: (t: number) => void): number => {
    const handle = this.#next;
    this.#next += 1;
    this.#pending.set(handle, cb);
    return handle;
  };

  readonly cancelFrame = (handle: number): void => {
    this.#pending.delete(handle);
  };

  readonly nowMs = (): number => this.timeMs;

  /** Advance `count` frames, each `stepMs` after the last. */
  advance(count: number, stepMs = 16.7): void {
    for (let i = 0; i < count; i += 1) {
      this.timeMs += stepMs;
      const due = [...this.#pending.entries()];
      this.#pending.clear();
      for (const [, cb] of due) cb(this.timeMs);
    }
  }

  get pendingCount(): number {
    return this.#pending.size;
  }
}

function zeroCrossings(): CrossingCounts {
  return { jsWasm: 0, workerMessage: 0, mainIpc: 0, bytesIn: 0, bytesOut: 0 };
}

function makeSources(overrides: Partial<PerfHudSources> = {}): PerfHudSources {
  const recorder = new FrameRecorder();
  return {
    recorder,
    frameCrossings: zeroCrossings,
    sessionCrossings: () => ({
      jsWasm: 41,
      workerMessage: 7,
      mainIpc: 2,
      bytesIn: 2048,
      bytesOut: 512,
    }),
    beginFrameCounters: () => {},
    backendName: () => 'WebGL2 — ANGLE (SwiftShader)',
    jobQueueDepth: () => 3,
    tileCache: () => ({
      residentBytes: 0,
      logicalBytes: 0,
      budgetBytes: 0,
      pinnedBytes: 0,
      wired: false,
    }),
    ...overrides,
  };
}

let host: HTMLDivElement | null = null;

beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
});

afterEach(() => {
  host?.remove();
  host = null;
  vi.restoreAllMocks();
});

const value = (testId: string): string =>
  document.querySelector(`[data-testid="${testId}"]`)?.textContent?.trim() ?? '';

/* -------------------------------------------------------------------------- */
/* Spine Rule 2 — the assertion this file is for                              */
/* -------------------------------------------------------------------------- */

describe('perf HUD — Spine Rule 2 (CLAUDE.md §3, 03 §14.2)', () => {
  it('does not trigger a single React render across 120 driven frames', () => {
    const driver = new FrameDriver();
    let commits = 0;

    /**
     * A component that subscribes to something changing every frame, so the Profiler is
     * demonstrably able to see a per-frame commit if one happens. Without this the test
     * would prove only that a static tree does not re-render, which proves nothing.
     */
    let tick = 0;
    const listeners = new Set<() => void>();
    const Canary = (): ReactNode => {
      const v = useSyncExternalStore(
        (cb) => {
          listeners.add(cb);
          return () => listeners.delete(cb);
        },
        () => tick,
      );
      return <span data-testid="canary">{v}</span>;
    };

    render(
      <Profiler
        id="hud-host"
        onRender={() => {
          commits += 1;
        }}
      >
        <Canary />
      </Profiler>,
    );

    // The Profiler really does count commits — proven, not assumed, before it is used
    // as evidence of absence.
    const initialCommits = commits;
    act(() => {
      tick += 1;
      for (const l of listeners) l();
    });
    expect(commits).toBeGreaterThan(initialCommits);

    const baseline = commits;

    const hud = createPerfHud(host!, makeSources(), {
      requestFrame: driver.requestFrame,
      cancelFrame: driver.cancelFrame,
      nowMs: driver.nowMs,
      // Every frame formats text, so the strictest version of the assertion is under
      // test rather than the throttled one.
      textRefreshMs: 0,
    });

    driver.advance(120);

    // The HUD really ran: 120 frames closed and the readouts moved off their placeholder.
    expect(value('perf-hud-frames')).toContain('120');
    expect(value('perf-hud-frame-time')).toMatch(/\d+\.\d\d ms \/ \d+\.\d\d ms \/ \d+\.\d\d ms/);

    // …and React committed nothing while it did.
    expect(commits).toBe(baseline);

    hud.destroy();
    expect(commits).toBe(baseline);
  });

  it('mutates existing Text nodes rather than replacing DOM structure per frame', () => {
    const driver = new FrameDriver();
    const hud = createPerfHud(host!, makeSources(), {
      requestFrame: driver.requestFrame,
      cancelFrame: driver.cancelFrame,
      nowMs: driver.nowMs,
      textRefreshMs: 0,
    });

    driver.advance(3);
    const el = document.querySelector('[data-testid="perf-hud-frame-time"]');
    const textNode = el?.firstChild;
    const before = textNode?.nodeValue;

    driver.advance(30, 40); // slow frames — the value must change
    expect(el?.firstChild).toBe(textNode); // same node, mutated in place
    expect(textNode?.nodeValue).not.toBe(before);
    expect(el?.childNodes.length).toBe(1);

    hud.destroy();
  });

  it('stops its loop on destroy and leaves no DOM behind', () => {
    const driver = new FrameDriver();
    const hud = createPerfHud(host!, makeSources(), {
      requestFrame: driver.requestFrame,
      cancelFrame: driver.cancelFrame,
      nowMs: driver.nowMs,
    });
    driver.advance(5);
    expect(driver.pendingCount).toBe(1);

    hud.destroy();
    expect(driver.pendingCount).toBe(0);
    expect(document.querySelector('[data-testid="perf-hud"]')).toBeNull();

    // Idempotent — `03` §13.1's reload path can call this twice.
    expect(() => hud.destroy()).not.toThrow();
  });
});

/* -------------------------------------------------------------------------- */
/* 09 §4 exit criterion 10 — what the HUD must show                           */
/* -------------------------------------------------------------------------- */

describe('perf HUD — 09 §4 Phase 0 exit criterion 10', () => {
  it('shows a sparkline, the backend name and non-zero crossing counts at zero workload', () => {
    const driver = new FrameDriver();
    const hud = createPerfHud(host!, makeSources(), {
      requestFrame: driver.requestFrame,
      cancelFrame: driver.cancelFrame,
      nowMs: driver.nowMs,
      textRefreshMs: 0,
    });

    driver.advance(30);

    const canvas = document.querySelector('[data-testid="perf-hud-sparkline"]');
    expect(canvas?.tagName).toBe('CANVAS');
    expect((canvas as HTMLCanvasElement).width).toBe(SPARKLINE_FRAMES * 2);

    expect(value('perf-hud-backend')).toBe('WebGL2 — ANGLE (SwiftShader)');
    // "all zero-workload, all non-zero counters" — the session totals are what the
    // criterion means; the per-frame line is legitimately zero with nothing running.
    expect(value('perf-hud-crossings')).toBe('41 js↔wasm · 7 worker · 2 ipc');
    expect(value('perf-hud-crossings-frame')).toBe('0 / 0 / 0 (budget 32 / 8 / 4)');
    expect(value('perf-hud-crossing-bytes')).toBe('512 B out · 2.0 KiB in');
    expect(value('perf-hud-job-queue')).toBe('3 pending');

    hud.destroy();
  });

  it('names the owning task instead of printing a confident zero for an unwired cache', () => {
    const driver = new FrameDriver();
    const hud = createPerfHud(host!, makeSources(), {
      requestFrame: driver.requestFrame,
      cancelFrame: driver.cancelFrame,
      nowMs: driver.nowMs,
      textRefreshMs: 0,
    });
    driver.advance(2);
    expect(value('perf-hud-tile-cache')).toContain('P1-04');

    hud.destroy();
  });

  it('reports real occupancy once a TileCache writes the frame record', () => {
    const driver = new FrameDriver();
    const hud = createPerfHud(
      host!,
      makeSources({
        tileCache: () => ({
          residentBytes: 512 * 1024 * 1024,
          logicalBytes: 1536 * 1024 * 1024,
          budgetBytes: 1024 * 1024 * 1024,
          pinnedBytes: 64 * 1024 * 1024,
          wired: true,
        }),
      }),
      {
        requestFrame: driver.requestFrame,
        cancelFrame: driver.cancelFrame,
        nowMs: driver.nowMs,
        textRefreshMs: 0,
      },
    );
    driver.advance(2);

    expect(value('perf-hud-tile-cache')).toBe('512.0 MiB / 1.00 GiB (50%)');
    // `08` §B.4.3's COW sharing factor: logical / resident.
    expect(value('perf-hud-tile-sharing')).toBe('64.0 MiB pinned · ×3.00 shared');

    hud.destroy();
  });

  it('drives the P0-17 frame ring so the harness is not decorative', () => {
    const driver = new FrameDriver();
    const sources = makeSources();
    const beginFrameCounters = vi.fn();
    const hud = createPerfHud(
      host!,
      { ...sources, beginFrameCounters },
      {
        requestFrame: driver.requestFrame,
        cancelFrame: driver.cancelFrame,
        nowMs: driver.nowMs,
      },
    );

    driver.advance(10, 16.7);
    expect(sources.recorder.framesClosed).toBe(10);
    // P0-19's per-frame counters are reset once per frame, as `08` §B.4.5 requires.
    expect(beginFrameCounters).toHaveBeenCalledTimes(10);

    const stats = sources.recorder.stats();
    // 16.7 ms steps, in µs, allowing for float error in the driver's accumulator.
    expect(stats.p50Us).toBeGreaterThan(16_600);
    expect(stats.p50Us).toBeLessThan(16_800);

    hud.destroy();
  });

  it('leaves the ring alone when driveFrameRing is off (the P1-22 hand-over)', () => {
    const driver = new FrameDriver();
    const sources = makeSources();
    const hud = createPerfHud(host!, sources, {
      requestFrame: driver.requestFrame,
      cancelFrame: driver.cancelFrame,
      nowMs: driver.nowMs,
      driveFrameRing: false,
    });

    driver.advance(10);
    expect(sources.recorder.framesClosed).toBe(0);

    hud.destroy();
  });
});

/* -------------------------------------------------------------------------- */
/* The sparkline itself                                                       */
/* -------------------------------------------------------------------------- */

describe('frame-time sparkline (08 §B.4.3, 03 §14.2)', () => {
  /** A recording 2D context — jsdom returns `null` from `getContext('2d')`. */
  function recorder2d() {
    const calls: { op: string; args: number[]; fill: string }[] = [];
    const ctx = {
      fillStyle: '#000',
      clearRect: (...args: number[]) => calls.push({ op: 'clear', args, fill: ctx.fillStyle }),
      fillRect: (...args: number[]) => calls.push({ op: 'fill', args, fill: ctx.fillStyle }),
    };
    return { ctx, calls };
  }

  it('draws one bar per sample and clears first', () => {
    const { ctx, calls } = recorder2d();
    drawSparkline(ctx, { width: 240, height: 48, samplesUs: [1000, 2000, 3000], count: 3 });

    expect(calls[0]?.op).toBe('clear');
    // baseline + budget line + three bars
    expect(calls.filter((c) => c.op === 'fill')).toHaveLength(5);
  });

  it('colours a frame over 33 ms as an error — 03 §14.2’s threshold', () => {
    const { ctx, calls } = recorder2d();
    drawSparkline(ctx, { width: 240, height: 48, samplesUs: [8_000, 20_000, 40_000], count: 3 });

    const bars = calls.filter((c) => c.op === 'fill').slice(2);
    expect(bars[0]?.fill).toBe('#4ec27a'); // ok, inside the 16.7 ms budget
    expect(bars[1]?.fill).toBe('#e0a33e'); // over budget, under the warning
    expect(bars[2]?.fill).toBe('#e05c5c'); // over 33 ms
  });

  it('paints with the design tokens in effect, not with baked-in hexes (ADR-024)', () => {
    // `12` §2 / ADR-024: "canvas overlays and DOM panels read the same token values, so
    // a selection marquee matches the panel accent by construction." The test that
    // property is real is a theme swap: change the custom property, and the bar the
    // canvas draws has to change with it.
    const themed = document.createElement('div');
    themed.style.setProperty('--psy-status-error', 'rgb(1, 2, 3)');
    document.body.appendChild(themed);
    try {
      const palette = resolveSparklinePalette(themed);
      expect(palette.bad).toBe('rgb(1, 2, 3)');
      // Unset properties fall back rather than resolving to '' and painting nothing.
      expect(palette.ok).toBe(DEFAULT_SPARKLINE_PALETTE.ok);

      const { ctx, calls } = recorder2d();
      drawSparkline(ctx, { width: 240, height: 48, samplesUs: [40_000], count: 1, palette });
      expect(calls.filter((c) => c.op === 'fill').at(-1)?.fill).toBe('rgb(1, 2, 3)');
    } finally {
      themed.remove();
    }
  });

  it('draws only the baseline when the ring is empty', () => {
    const { ctx, calls } = recorder2d();
    drawSparkline(ctx, { width: 240, height: 48, samplesUs: [], count: 0 });
    expect(calls.filter((c) => c.op === 'fill')).toHaveLength(1);
  });

  it('never scales below the 33 ms warning line, so good frames do not look bad', () => {
    const { ctx, calls } = recorder2d();
    drawSparkline(ctx, { width: 240, height: 48, samplesUs: [1_000, 1_000], count: 2 });
    const bars = calls.filter((c) => c.op === 'fill').slice(2);
    // 1 ms against a 33 ms scale over 48 px ≈ 1 px, not a full-height bar.
    expect(bars[0]?.args[3]).toBeLessThanOrEqual(2);
  });
});

/* -------------------------------------------------------------------------- */
/* The React shim                                                             */
/* -------------------------------------------------------------------------- */

describe('PerfHudHost — the React shim', () => {
  it('mounts nothing until the store says the HUD is open, and cleans up after', async () => {
    const { resetSessionStore, useSessionStore } = await import('@psyclone/ui-state');
    const { PerfHudHost } = await import('../src/perf/PerfHudHost.js');
    resetSessionStore();

    render(
      <StrictMode>
        <PerfHudHost />
      </StrictMode>,
    );
    expect(screen.getByTestId('perf-hud-host')).toBeTruthy();
    expect(document.querySelector('[data-testid="perf-hud"]')).toBeNull();

    act(() => {
      useSessionStore.getState().togglePerfHud();
    });
    expect(document.querySelector('[data-testid="perf-hud"]')).not.toBeNull();

    act(() => {
      useSessionStore.getState().togglePerfHud();
    });
    expect(document.querySelector('[data-testid="perf-hud"]')).toBeNull();

    resetSessionStore();
  });
});
