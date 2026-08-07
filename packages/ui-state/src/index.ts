/**
 * `@psyclone/ui-state` — layer 4 of `03` §2's cake.
 */

export {
  resetSessionStore,
  selectActiveToolId,
  selectCoreBanner,
  selectCoreError,
  selectCoreProtocol,
  selectCoreStatus,
  selectCoreTopology,
  selectCrossOriginIsolated,
  selectDocument,
  selectOptionsBarVisible,
  selectPerfHudOpen,
  selectRightDockPx,
  selectView,
  useSessionStore,
  EMPTY_MIRROR,
  demoMirror,
} from './session/sessionStore.js';
export type {
  CoreStatus,
  CoreTopology,
  SessionState,
  DocumentMirror,
  MirrorLayer,
  MirrorLayerId,
} from './session/sessionStore.js';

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