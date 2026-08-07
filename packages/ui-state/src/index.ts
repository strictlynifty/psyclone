/**
 * `@psyclone/ui-state` — layer 4 of `03` §2's cake.
 */

export {
  resetSessionStore,
  selectActiveToolId,
  selectActiveTabId,
  selectBrush,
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
  selectStatusMessage,
  selectTabs,
  selectView,
  useSessionStore,
  DEFAULT_BRUSH,
  EMPTY_MIRROR,
  demoMirror,
  newDocumentMirror,
  addPixelLayer,
} from './session/sessionStore.js';
export type {
  BrushToolOptions,
  CoreStatus,
  CoreTopology,
  SessionState,
  DocumentTab,
} from './session/sessionStore.js';
export type {
  DocumentMirror,
  MirrorLayer,
  MirrorLayerId,
} from './session/documentMirror.js';
export {
  mirrorFromPsdIngest,
  mirrorFromCoreLayers,
  collectMirrorPixelIds,
} from './session/documentMirror.js';
export type { MirrorIngestLayer, MirrorIngestNode } from './session/documentMirror.js';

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