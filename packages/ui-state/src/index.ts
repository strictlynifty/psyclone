/**
 * `@psyclone/ui-state` — layer 4 of `03` §2's cake.
 *
 * ADR-016: Zustand for session/UI state with **selector-based subscriptions only**;
 * XState for tool and gesture machines (Phase 1+). No pixel data, no tile data, no
 * `ArrayBuffer`, no core handle — ever.
 */

export {
  resetSessionStore,
  selectCoreBanner,
  selectCoreError,
  selectCoreProtocol,
  selectCoreStatus,
  selectCoreTopology,
  selectCrossOriginIsolated,
  selectPerfHudOpen,
  useSessionStore,
} from './session/sessionStore.js';
export type { CoreStatus, CoreTopology, SessionState } from './session/sessionStore.js';

export {
  acceleratorConflicts,
  allCommands,
  asCommandId,
  getCommand,
  registerCommand,
  resetCommandRegistry,
  runCommand,
} from './commands/commandRegistry.js';
export type { CommandDescriptor, CommandId } from './commands/commandRegistry.js';

export {
  DEFAULT_VIEW,
  MAX_ZOOM,
  MIN_ZOOM,
  clampZoom,
  fitToRect,
  mipLevelFromZoom,
  panBy,
  viewToDoc,
  zoomAt,
} from './session/view.js';
export type { ViewState } from './session/view.js';
