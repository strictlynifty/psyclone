/**
 * The boundary-crossing counter, TypeScript half — `09` §4 **P0-19**.
 *
 * Spec: [`08-Performance-and-Tech-Decisions.md` §B.4.5], §B.3 cost centre 3;
 * [`10-Testing-Strategy.md` §10.1] (the counter gate is "the highest-signal gate in the
 * set").
 *
 * The Rust-side gate — "every `#[wasm_bindgen]` export routes through a counting
 * wrapper" — is `crates/psyclone-protocol/tests/boundary_instrumentation.rs`. What is
 * only checkable from here is the other direction: that the **generated manifest covers
 * the exports the artifact actually has**. A scanner that silently stopped matching
 * would leave the Rust test green and the manifest short, and this is the test that
 * notices.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import {
  BOUNDARY_SITES,
  PER_FRAME_CROSSING_BUDGET,
  UNINSTRUMENTED_SITES,
  BOUNDARY_SCAN_OK,
} from '@psyclone/shared-types';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  countCrossing,
  enableBudgetAssertions,
  frameCounters,
  frameRecorder,
  lastBudgetOffender,
  loadCoreFromBytes,
  PER_FRAME_BUDGET,
  resetCounters,
  sessionCounters,
  unknownCrossingSites,
  type WasmCore,
} from '../src/index.js';

const ARTIFACT = fileURLToPath(new URL('../wasm/psyclone_wasm_bg.wasm', import.meta.url));

/** Glue-module exports that are not core functions: the loader's own surface. */
const NOT_A_BINDING = new Set(['default', 'initSync', 'initSync_', '__wbg_init']);

let core: WasmCore;

beforeAll(async () => {
  core = await loadCoreFromBytes(readFileSync(ARTIFACT));
});

beforeEach(() => {
  resetCounters();
  enableBudgetAssertions(false);
  frameRecorder.reset();
});

describe('08 §B.4.5 — the generated manifest', () => {
  it('was produced from a real scan', () => {
    expect(BOUNDARY_SCAN_OK).toBe(true);
    expect(BOUNDARY_SITES.length).toBeGreaterThan(10);
  });

  it('reports no uninstrumented export', () => {
    // The same fact `boundary_instrumentation.rs` fails on, carried into TypeScript so
    // that a JS-only test run still sees it.
    expect(UNINSTRUMENTED_SITES).toEqual([]);
  });

  /**
   * **The test that catches an uninstrumented binding function from this side.**
   *
   * Every function the artifact exports must be in the manifest. If someone adds an
   * export the build script's scanner does not recognise — a macro-generated one, a
   * differently-spelled attribute — it lands in the artifact, is *not* in
   * `BOUNDARY_SITES`, and this fails naming it.
   */
  it('covers every function the wasm artifact exports', () => {
    const exported = Object.entries(core.exports)
      .filter(([name, v]) => typeof v === 'function' && !NOT_A_BINDING.has(name))
      .map(([name]) => name)
      .sort();
    const known = BOUNDARY_SITES.map((s) => s.name).sort();

    const missing = exported.filter((n) => !known.includes(n));
    expect(
      missing,
      `these exports are not in the generated boundary manifest, so nothing counts ` +
        `their crossings (08 §B.4.5): ${missing.join(', ')}`,
    ).toEqual([]);
    expect(known.filter((n) => !exported.includes(n))).toEqual([]);
  });

  it('exempts exactly the lifecycle hook', () => {
    expect(BOUNDARY_SITES.filter((s) => s.lifecycle).map((s) => s.name)).toEqual(['start']);
  });

  it('carries `08` §B.4.5’s budgets, generated rather than typed twice', () => {
    expect(PER_FRAME_CROSSING_BUDGET).toEqual({ jsWasm: 32, workerMessage: 8, mainIpc: 4 });
    expect(PER_FRAME_BUDGET).toBe(PER_FRAME_CROSSING_BUDGET);
  });
});

describe('08 §B.4.5 — the runtime counter', () => {
  it('counts per class into both the session counters and the frame record', () => {
    countCrossing('jsWasm', 'direct:psy_query', 128);
    countCrossing('jsWasm', 'direct:psy_submit', 64);
    countCrossing('workerMessage', 'worker:query', 32);

    expect(sessionCounters().jsWasm).toBe(2);
    expect(frameCounters().workerMessage).toBe(1);
    expect(frameCounters().bytesOut).toBe(224);
    expect(frameRecorder.current()?.crossingsJsWasm).toBe(2);
    expect(frameRecorder.current()?.crossingsWorker).toBe(1);
  });

  it('accepts a prefixed site and validates the export name behind it', () => {
    countCrossing('jsWasm', 'direct:psy_query');
    countCrossing('jsWasm', 'worker:psy_submit');
    countCrossing('jsWasm', 'memory_epoch');
    expect(unknownCrossingSites()).toEqual([]);
  });

  it('flags a site that is not an export at all — a typo names an innocent function', () => {
    countCrossing('jsWasm', 'direct:psy_qeury');
    expect(unknownCrossingSites()).toEqual(['psy_qeury']);
  });

  it('trips the per-frame budget in dev builds and names the offending site', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    enableBudgetAssertions(true);

    // `09` §5 day 9's exit condition: "adding a deliberate per-frame loop of 50 calls
    // trips the assertion and names the site."
    for (let i = 0; i < 50; i += 1) countCrossing('jsWasm', 'perLayerCallInTheCompositeLoop');

    expect(warn).toHaveBeenCalled();
    expect(lastBudgetOffender()).toBe('perLayerCallInTheCompositeLoop');
    const message = String(warn.mock.calls[0]?.[0]);
    expect(message).toContain('boundary budget exceeded');
    expect(message).toContain('perLayerCallInTheCompositeLoop');
    // The fix the message recommends is the architectural one, not a bigger number.
    expect(message).toContain('the fix is batching, not a bigger budget');
    warn.mockRestore();
  });

  it('stays silent while inside the budget', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    enableBudgetAssertions(true);
    for (let i = 0; i < PER_FRAME_BUDGET.jsWasm; i += 1) countCrossing('jsWasm', 'psy_query');
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('does not assert in a release build', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    enableBudgetAssertions(false);
    for (let i = 0; i < 100; i += 1) countCrossing('jsWasm', 'psy_query');
    expect(warn).not.toHaveBeenCalled();
    // …but the counting itself never stops: §B.4.1's counters ship.
    expect(sessionCounters().jsWasm).toBe(100);
    warn.mockRestore();
  });
});

describe('08 §B.4.5 — the Rust side counts what the TypeScript side cannot see', () => {
  it('counts every export call, including ones made without the TS helper', () => {
    const before = core.exports.psy_crossings();
    // Reaching past the transport entirely — which is what the document worker does.
    core.exports.psy_version_banner();
    core.exports.psy_protocol_version();
    core.exports.memory_epoch();
    const after = core.exports.psy_crossings();
    // Four: the three calls above, plus the second `psy_crossings` read — which counts
    // itself, deliberately (reading the counter is a crossing, and a counter that
    // excused its own reads would be wrong in the direction that flatters us). The
    // first read's own increment is already inside `before` for the same reason.
    expect(after - before).toBe(4);
  });
});
