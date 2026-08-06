/**
 * `@psyclone/core-bindings` — layer 3 of `03` §2's cake.
 *
 * The `CoreHandle` implementation, worker lifecycle, command codec, tile-view leases
 * and the protocol handshake. May depend on layers 2 and 1 only; **must not import
 * React** (`03` §2.2, enforced by `eslint-plugin-boundaries`), because it has to stay
 * usable from a CLI and from a test harness.
 */

export type {
  CoreCapabilities,
  CoreHandle,
  BatchId,
  InteractionId,
  JobId,
  Unsubscribe,
} from './CoreHandle.js';
export { CoreClient, ProtocolMismatchError } from './CoreClient.js';

export {
  coreError,
  decodeWireResult,
  formatCoreError,
  isCoreError,
  isPoison,
  isUserVisible,
} from './protocol/error.js';
export type { CoreError } from './protocol/error.js';
export { err, isErr, isOk, mapOk, ok, unwrapOrThrow } from './protocol/result.js';
export type { Err, Ok, Result } from './protocol/result.js';
export {
  beginFrame,
  budgetAssertionsEnabled,
  countCrossing,
  enableBudgetAssertions,
  frameCounters,
  lastBudgetOffender,
  PER_FRAME_BUDGET,
  resetCounters,
  sessionCounters,
  unknownCrossingSites,
} from './protocol/count.js';
export type { CrossingClass } from './protocol/count.js';

// P0-17 / P0-18 — the frame-timing harness and the dev `performance.mark` bridge
// (`08` §B.4.1, §B.4.2).
export {
  bridgeCoreFrame,
  clearMarkers,
  devMarkersEnabled,
  drainCoreFrames,
  FrameRecorder,
  frameRecorder,
  flushCoreFrame,
  inPhase,
  isDevBuild,
  markPhase,
  measurePhase,
  resetCoreFrames,
  setDevMarkers,
} from './perf/index.js';
export type { FrameTimeStats } from './perf/index.js';

// P0-20 — the structured logging bridge (`03` §14.1, ADR-022).
export {
  coreLogBridge,
  drainCoreLog,
  installConsoleSink,
  Logger,
  logger,
  mergeCoreLogJson,
  startCoreLogDrain,
} from './log.js';
export type { LogSink } from './log.js';

export {
  installHostBindings,
  loadCore,
  loadCoreFromBytes,
  missingArtifactError,
  wasmArtifactPath,
} from './wasm/loadCore.js';
export type { HostBindings, LogBatchSink, PanicSink, WasmCore } from './wasm/loadCore.js';

export { TileLeaseManager, TileViewStaleError, withTiles } from './tiles/TileLeaseManager.js';
export type { TileLease, TileLeaseRequest, TileView } from './tiles/TileLeaseManager.js';

export { DirectTransport, WorkerTransport } from './worker/transport.js';
export type {
  CoreCallKind,
  CoreTransport,
  WorkerRequest,
  WorkerResponse,
} from './worker/transport.js';

export { unavailableStateSerializer, WorkerHost } from './worker/WorkerHost.js';
export type {
  CoreStateSerializer,
  CoreStateSnapshot,
  ReloadReport,
  TransportFactory,
  WorkerHostOptions,
} from './worker/WorkerHost.js';
