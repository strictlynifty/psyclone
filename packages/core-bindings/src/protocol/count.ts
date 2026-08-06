/**
 * The boundary-crossing counter.
 *
 * Spec: [`08-Performance-and-Tech-Decisions.md` §B.4.5], `09` §4 **P0-19**,
 * `09` §5 day 9.
 *
 * `03` §6.1 is a bet: that a coarse, batched boundary is cheap enough and a
 * fine-grained one is not. `10` §10.1 calls the counter gate "the highest-signal gate
 * in the set" because "an extra composite pass, a lost batch, a bypassed atlas are
 * *algorithmic* regressions that timing noise hides entirely and that compound" — and
 * it is the only perf gate that can run on a shared cloud runner, because it does not
 * measure time.
 *
 * # What is generated and what is not
 *
 * The budgets and the site table are **generated**: `PER_FRAME_CROSSING_BUDGET` and
 * `BOUNDARY_SITES` come from `@psyclone/shared-types`, which
 * `crates/psyclone-protocol/build.rs` fills by scanning every `#[wasm_bindgen]` export
 * out of `crates/psyclone-wasm/src/lib.rs`. So a new export appears in this module's
 * validation with no edit here, and an export that forgot its Rust-side counter fails
 * `psyclone-protocol`'s `boundary_instrumentation` test.
 *
 * This module is the runtime half: the per-frame budget, the development-build
 * assertion, and the merge into the frame ring (`08` §B.4.1).
 */

import {
  BOUNDARY_SITES,
  PER_FRAME_CROSSING_BUDGET,
  type BoundaryClass,
} from '@psyclone/shared-types';

import { frameRecorder } from '../perf/frameRing.js';

/**
 * `08` §B.4.5's per-frame budgets, by boundary class — **generated** from
 * `psyclone_protocol::perf::BoundaryClass::per_frame_budget`.
 *
 * Re-exported under the name the rest of the package already uses. Whether these
 * numbers are achievable with the API as designed is **OQ-08-07**, answered by
 * `bench/boundary-crossing-census` in Phase 1.
 */
export const PER_FRAME_BUDGET = PER_FRAME_CROSSING_BUDGET;

/** A boundary class. Generated from the Rust enum. */
export type { BoundaryClass as CrossingClass };

interface Counters {
  jsWasm: number;
  workerMessage: number;
  mainIpc: number;
  bytesIn: number;
  bytesOut: number;
}

const zero = (): Counters => ({
  jsWasm: 0,
  workerMessage: 0,
  mainIpc: 0,
  bytesIn: 0,
  bytesOut: 0,
});

let frame: Counters = zero();
let session: Counters = zero();
let assertionsEnabled = false;
let lastOffender: string | null = null;
let unknownSites: string[] = [];

/** The wasm exports that are legitimate `jsWasm` sites, from the generated manifest. */
const KNOWN_WASM_SITES: ReadonlySet<string> = new Set(
  BOUNDARY_SITES.filter((s) => !s.lifecycle).map((s) => s.name),
);

/**
 * Record one crossing.
 *
 * `site` is the call site — a function name, not a stack. `08` §B.4.5 wants the
 * assertion to *name the offending call site*, and a string the caller passes is both
 * cheaper and more accurate than anything derivable at runtime.
 *
 * For a `jsWasm` crossing the site may be prefixed (`direct:psy_query`,
 * `worker:psy_query`) to say *how* it was reached; the suffix after the last colon is
 * validated against the generated manifest, so a typo or a call to an export that does
 * not exist is caught by {@link unknownCrossingSites} and by the test suite rather than
 * silently counted.
 */
export function countCrossing(cls: BoundaryClass, site: string, bytesOut = 0, bytesIn = 0): void {
  frame[cls] += 1;
  session[cls] += 1;
  frame.bytesOut += bytesOut;
  frame.bytesIn += bytesIn;
  session.bytesOut += bytesOut;
  session.bytesIn += bytesIn;

  // `08` §B.4.1's record is the durable home of these counts; the module-level
  // `Counters` above are the cheap read for the budget assertion and the HUD.
  frameRecorder.count(cls, bytesOut + bytesIn);

  if (cls === 'jsWasm') {
    const name = site.slice(site.lastIndexOf(':') + 1);
    if (!KNOWN_WASM_SITES.has(name) && !unknownSites.includes(name)) {
      unknownSites.push(name);
    }
  }

  if (assertionsEnabled && frame[cls] > PER_FRAME_BUDGET[cls]) {
    lastOffender = site;
    // 08 §B.4.5: log, do not throw. A dev-build assertion that kills the frame makes
    // the symptom harder to observe than the disease.
    console.warn(
      `[psyclone] boundary budget exceeded: ${frame[cls]} ${cls} crossings this frame ` +
        `(budget ${PER_FRAME_BUDGET[cls]}). Offending site: ${site}. ` +
        `See 08 §B.4.5 and 03 §6.1 — the fix is batching, not a bigger budget.`,
    );
  }
}

/** Call once per `requestAnimationFrame`, before the frame's work. */
export function beginFrame(): void {
  frame = zero();
  lastOffender = null;
}

/** This frame's counts, for the perf HUD (`09` §4 Phase 0 exit criterion 10). */
export function frameCounters(): Readonly<Counters> {
  return { ...frame };
}

/** Cumulative counts since load. */
export function sessionCounters(): Readonly<Counters> {
  return { ...session };
}

/** The site that last tripped a budget, or `null`. */
export function lastBudgetOffender(): string | null {
  return lastOffender;
}

/**
 * `jsWasm` sites counted that are **not** in the generated manifest.
 *
 * Non-empty means one of two things, both worth failing a test over: a typo in a site
 * string (so `08` §B.4.5's assertion would name a function that does not exist), or a
 * call into an export the build script never saw — which is the case P0-19 exists to
 * make impossible.
 */
export function unknownCrossingSites(): readonly string[] {
  return unknownSites;
}

/** Enable the per-frame budget assertion. Development builds only. */
export function enableBudgetAssertions(enabled: boolean): void {
  assertionsEnabled = enabled;
}

/** Whether the per-frame budget assertion is armed. */
export function budgetAssertionsEnabled(): boolean {
  return assertionsEnabled;
}

/** Reset everything. Tests only. */
export function resetCounters(): void {
  frame = zero();
  session = zero();
  lastOffender = null;
  unknownSites = [];
}
