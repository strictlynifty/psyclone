/**
 * Pulling the core's frame record across the boundary — `09` §4 **P0-17** / **P0-18**.
 *
 * Spec: [`08-Performance-and-Tech-Decisions.md` §B.4.1] ("written from both Rust and
 * TypeScript into the same shared record"), §B.4.2 (the dev `performance.measure`
 * bridge), §B.4.5 (the crossing budget this must live inside).
 *
 * # One crossing per frame, and that is the whole design
 *
 * `psy_perf_frame` closes the core's open frame and opens the next in a single call, so
 * a frame's instrumentation costs **one** of `08` §B.4.5's 32 JS↔WASM crossings. Two
 * calls (close, then open) would cost two; a call per phase would cost seventeen and
 * would be exactly the per-object chatter Spine Rule 3 forbids — instrumentation that
 * consumes the budget it exists to police.
 */

import { PHASES_IN_ORDER, type FrameRecord } from '@psyclone/shared-types';

import { decodeWireResult } from '../protocol/error.js';
import type { WasmCore } from '../wasm/loadCore.js';
import { frameRecorder, type FrameRecorder } from './frameRing.js';
import { bridgeCoreFrame } from './markers.js';

/**
 * Close the core's frame, merge its counters into the local record, and open the next.
 *
 * Call once per `requestAnimationFrame`, at the **top** of the callback: the record that
 * comes back is the frame that just ended, which is exactly what the local ring is about
 * to close too.
 *
 * Returns the core's record for the closed frame, or `null` on the first call of a
 * session (nothing to close) or if the core answered with an error — an error here is
 * diagnostics failing, which must never take a frame with it.
 */
export function flushCoreFrame(
  core: WasmCore,
  options: {
    frameId?: number;
    beginUs?: number;
    presentUs?: number;
    recorder?: FrameRecorder;
  } = {},
): FrameRecord | null {
  const recorder = options.recorder ?? frameRecorder;
  const current = recorder.current();
  const nowUs = (globalThis.performance?.now() ?? 0) * 1000;
  const frameId = options.frameId ?? (current?.frameId ?? 0) + 1;
  const beginUs = options.beginUs ?? nowUs;
  const presentUs = options.presentUs ?? nowUs;

  const frame = core.exports.psy_perf_frame(frameId, beginUs, presentUs);
  const decoded = decodeWireResult<FrameRecord | null>(frame);
  if (!decoded.ok || decoded.value === null) return null;

  recorder.mergeCore(decoded.value);
  // §B.4.2: in dev, the core's phases join Chromium's own timeline. This is what makes a
  // Rust span visible in DevTools next to the GC that preempted it.
  bridgeCoreFrame(decoded.value, PHASES_IN_ORDER);
  return decoded.value;
}

/**
 * Drain up to `maxFrames` of the core's ring, newest first.
 *
 * For the HUD, `Help > Export Performance Trace` and ADR-022's diagnostic bundle — not
 * for a frame path. Returns `[]` rather than throwing if the core refuses: a trace
 * export that fails is an inconvenience, and ADR-021 rule 3 keeps it out of the
 * exception channel.
 */
export function drainCoreFrames(core: WasmCore, maxFrames = 600): FrameRecord[] {
  const decoded = decodeWireResult<FrameRecord[]>(core.exports.psy_perf_drain(maxFrames));
  return decoded.ok ? decoded.value : [];
}

/** Clear the core's ring. Tests, and `Help > Reset counters`. */
export function resetCoreFrames(core: WasmCore): void {
  core.exports.psy_perf_reset();
}
