// GENERATED FILE — DO NOT EDIT.
// Source: crates/psyclone-protocol. Regenerate with `pnpm codegen:types`.
// Spec: 03-Architecture-Overview.md §6.7. CI fails if this file differs from a
// fresh generation, exactly like a checked-in lockfile.

import type { Phase } from './Phase';

/** 08 §B.4.1: "a fixed-size ring buffer of the last **600 frames** (5 s at
 *  120 Hz), allocated once, never resized". */
export const FRAME_RING_CAPACITY = 600;

/** The width of `FrameRecord.phases`. */
export const PHASE_COUNT = 17;

/** How many of them are on the frame path (`InputDrain` … `Present`). */
export const FRAME_PATH_PHASE_COUNT = 10;

/** ADR-022's bounded core ring, in bytes. */
export const LOG_RING_BUDGET_BYTES = 4194304;

/** 03 §14.1: the core ring is drained on a 250 ms timer. */
export const LOG_DRAIN_INTERVAL_MS = 250;

/** 03 §14.1: the merged host-side ring the user can export. */
export const LOG_HOST_RING_RECORDS = 5000;

/**
 * 08 §B.4.2's phases in order. Index into this array IS the index into
 * `FrameRecord.phases`, and the first `FRAME_PATH_PHASE_COUNT` entries are
 * the frame path in execution order.
 */
export const PHASES_IN_ORDER: readonly Phase[] = [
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
  'FilterEval',
  'ScratchWrite',
  'ScratchRead',
  'CodecDecode',
  'CodecEncode',
  'ThumbnailRefresh',
  'ShaderCompile',
];
