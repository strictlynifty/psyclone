/**
 * The `performance.mark` / `performance.measure` bridge — `09` §4 **P0-18**.
 *
 * Spec: [`08-Performance-and-Tech-Decisions.md` §B.4.2]:
 *
 * > "One enum, used by both languages, so a Rust span and a JS mark share a vocabulary
 * > and a timeline … **In development**, phases also emit
 * > `performance.mark`/`performance.measure` so Chrome DevTools' timeline shows our
 * > phases inline with Chromium's own — which is how a stall gets attributed to *their*
 * > GC rather than *our* compositor, or vice versa."
 *
 * # Development only, and why that is not laziness
 *
 * The {@link FrameRecorder} ring is always on: §B.4.1 is explicit that "the harness is
 * not a debug build feature". The *marks* are different. `performance.mark` writes into
 * the User Timing buffer, which is unbounded until cleared and is read by DevTools
 * rather than by us; 17 phases × 120 Hz is 2 040 entries per second of memory nobody
 * looks at in production. So the ring ships and the marks do not — and the flag is
 * checked once per call rather than compiled out, because a build-time constant would
 * make it impossible to turn the marks on in a packaged build to diagnose a field
 * report.
 *
 * # The names are the enum
 *
 * A mark is named exactly `Phase` — `CompositeBuild`, not `psyclone:composite-build` —
 * because §B.4.2's whole point is that one string identifies the same work in a Rust
 * `tracing` span, a DevTools timeline entry and a `FrameRecord` slot.
 */

import type { FrameRecord, Phase } from '@psyclone/shared-types';

import { frameRecorder, type FrameRecorder } from './frameRing.js';

/** The User Timing surface we use, feature-detected rather than assumed. */
interface UserTiming {
  now(): number;
  mark?(name: string, options?: { startTime?: number }): unknown;
  measure?(
    name: string,
    startOrOptions?: string | { start?: number; end?: number; detail?: unknown },
    end?: string,
  ): unknown;
  clearMarks?(name?: string): void;
  clearMeasures?(name?: string): void;
}

function userTiming(): UserTiming | undefined {
  const perf = (globalThis as { performance?: UserTiming }).performance;
  return typeof perf?.now === 'function' ? perf : undefined;
}

/**
 * Whether this looks like a development build.
 *
 * Three sources, in order: an explicit `globalThis.__PSYCLONE_DEV__` (what the Electron
 * dev shell and the tests set), `process.env.NODE_ENV` where a `process` exists, and
 * otherwise **off**. Off is the right default for an unknown host: a packaged app that
 * silently accumulates User Timing entries is a leak, while a dev build that has to opt
 * in is a one-line inconvenience.
 */
export function isDevBuild(): boolean {
  const flag = (globalThis as { __PSYCLONE_DEV__?: boolean }).__PSYCLONE_DEV__;
  if (typeof flag === 'boolean') return flag;
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
    ?.env?.NODE_ENV;
  return env !== undefined && env !== 'production';
}

let enabled: boolean | null = null;

/** Whether the bridge is currently emitting. */
export function devMarkersEnabled(): boolean {
  enabled ??= isDevBuild();
  return enabled && userTiming()?.measure !== undefined;
}

/**
 * Turn the bridge on or off explicitly. `null` restores the automatic decision.
 *
 * Exists so a packaged build can be asked for marks while diagnosing a field report —
 * §B.4.2's value is highest exactly when the machine is not yours.
 */
export function setDevMarkers(on: boolean | null): void {
  enabled = on;
}

/** `performance.mark(phase)`, at an optional explicit time in µs. */
export function markPhase(phase: Phase, atUs?: number): void {
  if (!devMarkersEnabled()) return;
  const perf = userTiming();
  if (perf?.mark === undefined) return;
  perf.mark(phase, atUs === undefined ? undefined : { startTime: atUs / 1000 });
}

/**
 * `performance.measure(phase, { start, end })` over an explicit µs interval.
 *
 * Explicit times rather than a start mark and an end mark: the interval frequently comes
 * from the *core*, which has its own clock reading and no access to the User Timing
 * buffer, and a measure built from two marks cannot express that.
 */
export function measurePhase(phase: Phase, beginUs: number, endUs: number): void {
  if (!devMarkersEnabled()) return;
  const perf = userTiming();
  if (perf?.measure === undefined) return;
  try {
    perf.measure(phase, { start: beginUs / 1000, end: Math.max(beginUs, endUs) / 1000 });
  } catch {
    // A host with a partial User Timing implementation (jsdom, some WebViews) throws
    // rather than no-opping. Instrumentation must never be the thing that breaks a
    // frame — CLAUDE.md §9's rule about the per-frame path applies to the profiler too.
  }
}

/**
 * Time `fn` as a phase: record it in the ring **and**, in dev, emit the measure.
 *
 * The one call a caller should need. Synchronous by design — a phase that spans an
 * `await` is not a phase, it is two, and `03` §6.5's rule that a `TileView` never
 * crosses an `await` has the same shape and the same reason.
 */
export function inPhase<T>(phase: Phase, fn: () => T, recorder: FrameRecorder = frameRecorder): T {
  const perf = userTiming();
  const begin = (perf?.now() ?? 0) * 1000;
  try {
    return fn();
  } finally {
    const end = (perf?.now() ?? 0) * 1000;
    recorder.phase(phase, begin, end);
    measurePhase(phase, begin, end);
  }
}

/**
 * Emit `performance.measure` entries for the phases in a record drained from the core.
 *
 * This is what puts a **Rust** span on Chrome's timeline: the core records its phases
 * into its own ring with its own `performance.now()`-derived clock, the record crosses
 * once per frame, and the intervals are replayed into User Timing here. Both languages,
 * one timeline (§B.4.2).
 */
export function bridgeCoreFrame(record: FrameRecord, phases: readonly Phase[]): void {
  if (!devMarkersEnabled()) return;
  for (let i = 0; i < phases.length; i += 1) {
    const span = record.phases[i];
    const phase = phases[i];
    if (span === undefined || phase === undefined || span.entries === 0) continue;
    const begin = record.beginTsUs + span.beginUs;
    measurePhase(phase, begin, begin + span.totalUs);
  }
}

/** Drop everything the bridge has written. The HUD's "clear timeline" affordance. */
export function clearMarkers(): void {
  const perf = userTiming();
  perf?.clearMarks?.();
  perf?.clearMeasures?.();
}
