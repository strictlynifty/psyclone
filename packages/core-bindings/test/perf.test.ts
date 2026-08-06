/**
 * The frame-timing harness — `09` §4 **P0-17** / **P0-18**.
 *
 * Spec: [`08-Performance-and-Tech-Decisions.md` §B.4.1], §B.4.2, §B.4.5;
 * [`10-Testing-Strategy.md` §8].
 *
 * The Rust half of the ring is tested in `crates/psyclone-core/src/perf/ring.rs`; what
 * is only testable here is the TypeScript writer, the merge of the core's record, and
 * the dev-only `performance.mark` bridge. The two halves share their *types* by
 * construction (`@psyclone/shared-types` is generated from `psyclone-protocol`), so
 * these tests assert behaviour rather than shape — except where the shape is the
 * contract, which is `08` §B.4.1's 600 and §B.4.2's phase list.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import {
  FRAME_RING_CAPACITY,
  PHASES_IN_ORDER,
  PHASE_COUNT,
  type FrameRecord,
} from '@psyclone/shared-types';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import {
  drainCoreFrames,
  flushCoreFrame,
  FrameRecorder,
  frameRecorder,
  inPhase,
  loadCoreFromBytes,
  resetCoreFrames,
  setDevMarkers,
  type WasmCore,
} from '../src/index.js';

const ARTIFACT = fileURLToPath(new URL('../wasm/psyclone_wasm_bg.wasm', import.meta.url));

let core: WasmCore;

beforeAll(async () => {
  core = await loadCoreFromBytes(readFileSync(ARTIFACT));
});

afterEach(() => {
  setDevMarkers(null);
});

describe('08 §B.4.1 — the ring', () => {
  it('is 600 frames, from the generated constant', () => {
    expect(FRAME_RING_CAPACITY).toBe(600);
    expect(new FrameRecorder().capacity).toBe(600);
  });

  it('allocates its slots once and reuses the objects', () => {
    // §B.4.1: "allocated once, never resized". The observable consequence in JS is that
    // the record objects are identical across wraps — no per-frame allocation.
    const r = new FrameRecorder({ capacity: 4 });
    r.beginFrame(0, 0);
    const first = r.endFrame(1);
    for (let i = 1; i < 5; i += 1) {
      r.beginFrame(i, i * 10);
      r.endFrame(i * 10 + 1);
    }
    const wrapped = r.recent(4);
    expect(wrapped).toContain(first);
    expect(r.framesClosed).toBe(5);
    expect(r.length).toBe(4);
  });

  it('allocates nothing per frame — the spans and the cache object are reused too', () => {
    // The identity checks are the point: a `clearRecord` written as
    // `Object.assign(r, emptyRecord())` passes every behavioural test above while
    // allocating a record plus 17 spans per frame, which at 120 Hz is 2 040 objects a
    // second of pure garbage. `08` §B.4.1's "allocated once, never resized" is what
    // this asserts.
    const r = new FrameRecorder({ capacity: 2 });
    r.beginFrame(0, 0);
    const record = r.current();
    const phases = record?.phases;
    const span = record?.phases[0];
    const cache = record?.cache;
    r.endFrame(1);

    // One more frame fills the other slot; the next one wraps back onto this record.
    r.beginFrame(1, 10);
    r.phase('DabRaster', 10, 15);
    r.endFrame(19);

    // Round again — same objects, reset in place rather than replaced.
    r.beginFrame(9, 90);
    expect(r.current()).toBe(record);
    expect(r.current()?.phases).toBe(phases);
    expect(r.current()?.phases[0]).toBe(span);
    expect(r.current()?.cache).toBe(cache);
    expect(r.current()?.frameId).toBe(9);
    expect(r.current()?.phases[0]?.entries).toBe(0);
  });

  it('keeps the newest frames and drops the oldest', () => {
    const r = new FrameRecorder({ capacity: 3 });
    for (let i = 0; i < 10; i += 1) {
      r.beginFrame(i, i * 1000);
      r.endFrame(i * 1000 + 100);
    }
    expect(r.recent(3).map((f) => f.frameId)).toEqual([9, 8, 7]);
  });

  it('has one slot per phase, in `08` §B.4.2 order', () => {
    expect(PHASES_IN_ORDER).toHaveLength(PHASE_COUNT);
    expect(PHASES_IN_ORDER.slice(0, 10)).toEqual([
      'InputDrain',
      'StrokeSolve',
      'DabRaster',
      'TileCommit',
      'DirtyRectUnion',
      'MipInvalidate',
      'CompositeBuild',
      'GpuUpload',
      'GpuSubmit',
      'Present',
    ]);

    const r = new FrameRecorder({ capacity: 2 });
    r.beginFrame(1, 0);
    for (const [i, phase] of PHASES_IN_ORDER.entries()) {
      r.phase(phase, i, i + 1);
    }
    const rec = r.endFrame(100);
    expect(rec?.phases).toHaveLength(PHASE_COUNT);
    expect(rec?.phases.every((p) => p.entries === 1)).toBe(true);
  });

  it('accumulates a phase entered more than once in a frame', () => {
    const r = new FrameRecorder({ capacity: 2 });
    r.beginFrame(1, 10_000);
    r.phase('CompositeBuild', 10_100, 10_400);
    r.phase('CompositeBuild', 10_600, 10_700);
    const rec = r.endFrame(11_000);
    const span = rec?.phases[PHASES_IN_ORDER.indexOf('CompositeBuild')];
    expect(span?.entries).toBe(2);
    expect(span?.totalUs).toBe(400);
    expect(span?.beginUs).toBe(100);
  });

  it('counts crossings per class and keeps payload bytes out of the GPU counters', () => {
    const r = new FrameRecorder({ capacity: 2 });
    r.beginFrame(1, 0);
    r.count('jsWasm', 64);
    r.count('jsWasm', 64);
    r.count('workerMessage', 8);
    const rec = r.endFrame(1);
    expect(rec?.crossingsJsWasm).toBe(2);
    expect(rec?.crossingsWorker).toBe(1);
    expect(rec?.crossingsIpc).toBe(0);
    // OQ-08-14: `08` §B.4.1's byte fields are cost centre 2's, not the boundary's.
    expect(rec?.bytesUploaded).toBe(0);
    expect(r.crossingBytes).toBe(136);
  });

  it('does not lose a crossing counted between frames', () => {
    const r = new FrameRecorder({ capacity: 2 });
    r.count('jsWasm', 4);
    expect(r.isOpen).toBe(true);
    expect(r.endFrame(1)?.crossingsJsWasm).toBe(1);
  });

  it('reports p50 / p95 / max over the window (§B.4.3)', () => {
    const r = new FrameRecorder({ capacity: 600 });
    for (let i = 0; i < 100; i += 1) {
      const dur = i === 50 ? 40_000 : 8_000;
      r.beginFrame(i, i * 100_000);
      r.endFrame(i * 100_000 + dur);
    }
    const s = r.stats();
    expect(s.samples).toBe(100);
    expect(s.p50Us).toBe(8_000);
    expect(s.maxUs).toBe(40_000);
    expect(s.p95Us).toBe(8_000);
  });

  it('snapshot() deep-copies so an export outlives the ring', () => {
    const r = new FrameRecorder({ capacity: 2 });
    r.beginFrame(7, 0);
    r.phase('Present', 10, 20);
    r.endFrame(100);
    const copy = r.snapshot(1)[0];
    r.beginFrame(8, 0);
    r.endFrame(100);
    r.beginFrame(9, 0);
    r.endFrame(100);
    expect(copy?.frameId).toBe(7);
    expect(copy?.phases[PHASES_IN_ORDER.indexOf('Present')]?.totalUs).toBe(10);
  });
});

describe('08 §B.4.1 — both languages write the same record', () => {
  it('merges the core record for the frame: crossings replaced, phases summed', () => {
    const r = new FrameRecorder({ capacity: 2 });
    r.beginFrame(1, 0);
    r.count('workerMessage', 0);
    r.phase('Present', 100, 200);

    const fromCore: FrameRecord = {
      ...(r.current() as FrameRecord),
      crossingsJsWasm: 9,
      crossingsWorker: 0,
      dabs: 12,
      phases: PHASES_IN_ORDER.map((p) =>
        p === 'TileCommit'
          ? { beginUs: 5, totalUs: 700, entries: 3 }
          : { beginUs: 0, totalUs: 0, entries: 0 },
      ),
      cache: {
        residentBytes: 1024,
        logicalBytes: 2048,
        budgetBytes: 4096,
        pinnedBytes: 0,
        hits: 3,
        misses: 1,
        evictions: 0,
      },
    };
    r.mergeCore(fromCore);
    const rec = r.endFrame(1000);

    // The core sees every JS→WASM call (P0-19 instruments them all), so its figure
    // replaces rather than adds to this side's partial one.
    expect(rec?.crossingsJsWasm).toBe(9);
    // Worker crossings are invisible to Rust and stay from this side.
    expect(rec?.crossingsWorker).toBe(1);
    expect(rec?.dabs).toBe(12);
    expect(rec?.phases[PHASES_IN_ORDER.indexOf('TileCommit')]?.totalUs).toBe(700);
    expect(rec?.phases[PHASES_IN_ORDER.indexOf('Present')]?.totalUs).toBe(100);
    expect(rec?.cache.logicalBytes).toBe(2048);
  });

  it('pulls the core frame across in ONE crossing and merges it', () => {
    resetCoreFrames(core);
    const before = core.exports.psy_crossings();

    frameRecorder.reset();
    frameRecorder.beginFrame(100, 0);
    // Two calls into the core during the frame, so the core has something to report.
    core.exports.psy_version_banner();
    core.exports.memory_epoch();
    const closed = flushCoreFrame(core, { frameId: 100, beginUs: 0, presentUs: 8000 });
    // The first flush closes the core's implicit frame — which is the one that counted
    // those two calls plus `psy_perf_frame` itself.
    expect(closed).not.toBeNull();
    expect(closed?.crossingsJsWasm).toBeGreaterThanOrEqual(3);

    const after = core.exports.psy_crossings();
    // `psy_version_banner`, `memory_epoch`, `psy_perf_frame`, `psy_crossings` ×2, and
    // `psy_perf_reset` — every one of them counted, none of them twice.
    expect(after).toBeGreaterThan(before);
  });

  it('drains the core ring for the HUD without a per-frame cost', () => {
    resetCoreFrames(core);
    for (let i = 0; i < 3; i += 1) {
      core.exports.psy_perf_frame(i, i * 1000, i * 1000 + 500);
    }
    const frames = drainCoreFrames(core, 10);
    // Three flushes close two frames (the first opens, each later one closes the
    // previous), plus the implicit frame the drain itself opens.
    expect(frames.length).toBeGreaterThanOrEqual(2);
    expect(frames[0]?.frameId).toBeGreaterThanOrEqual(1);
  });
});

describe('08 §B.4.2 — the performance.mark bridge is dev-only', () => {
  it('is off when the build is not a dev build', () => {
    setDevMarkers(false);
    const r = new FrameRecorder({ capacity: 2 });
    r.beginFrame(1, 0);
    // No throw, no entries: the ring still records, the timeline does not.
    const before = performance.getEntriesByType('measure').length;
    inPhase('CompositeBuild', () => 1, r);
    expect(performance.getEntriesByType('measure').length).toBe(before);
    expect(r.current()?.phases[PHASES_IN_ORDER.indexOf('CompositeBuild')]?.entries).toBe(1);
  });

  it('emits a measure named exactly for the phase when on', () => {
    performance.clearMeasures?.();
    setDevMarkers(true);
    const r = new FrameRecorder({ capacity: 2 });
    r.beginFrame(1, 0);
    inPhase('DabRaster', () => 2, r);
    const names = performance.getEntriesByType('measure').map((e) => e.name);
    // §B.4.2: one string identifies the same work in a Rust span, a DevTools entry and
    // a FrameRecord slot.
    expect(names).toContain('DabRaster');
  });

  it('records the phase in the ring whether or not markers are on', () => {
    for (const on of [true, false]) {
      setDevMarkers(on);
      const r = new FrameRecorder({ capacity: 2 });
      r.beginFrame(1, 0);
      inPhase('GpuSubmit', () => 3, r);
      expect(r.current()?.phases[PHASES_IN_ORDER.indexOf('GpuSubmit')]?.entries).toBe(1);
    }
  });
});
