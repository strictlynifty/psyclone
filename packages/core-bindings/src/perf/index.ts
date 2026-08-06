/**
 * The frame-timing harness — `09` §4 **P0-17** / **P0-18**.
 *
 * Spec: [`08-Performance-and-Tech-Decisions.md` §B.4.1], §B.4.2.
 *
 * | Module | What it is |
 * |---|---|
 * | `frameRing.ts` | The 600-frame ring, allocated once, written from TypeScript |
 * | `markers.ts` | `performance.mark`/`measure` in dev builds only (P0-18) |
 * | `coreFrames.ts` | One crossing per frame that pulls the core's record and merges it |
 *
 * The record type, the phase enum, the ring capacity and the phase order are **generated**
 * from `crates/psyclone-protocol` into `@psyclone/shared-types` — neither language
 * declares its own copy (`03` §6.7, CLAUDE.md §10).
 */

export { FrameRecorder, frameRecorder } from './frameRing.js';
export type { FrameTimeStats } from './frameRing.js';
export {
  bridgeCoreFrame,
  clearMarkers,
  devMarkersEnabled,
  inPhase,
  isDevBuild,
  markPhase,
  measurePhase,
  setDevMarkers,
} from './markers.js';
export { drainCoreFrames, flushCoreFrame, resetCoreFrames } from './coreFrames.js';
