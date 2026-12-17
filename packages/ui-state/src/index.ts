/**
 * `@psyclone/ui-state` — layer 4 of `03` §2's cake.
 */

export {
  resetSessionStore,
  selectActiveToolId,
  selectActiveTabId,
  selectBrush,
  selectBucket,
  selectForegroundHex,
  selectBackgroundHex,
  selectCoreBanner,
  selectCoreError,
  selectCoreProtocol,
  selectCoreStatus,
  selectCoreTopology,
  selectCrossOriginIsolated,
  selectDocument,
  selectSelectedLayerIds,
  selectOptionsBarVisible,
  selectRulersVisible,
  selectGridVisible,
  selectGuidesVisible,
  selectSnapEnabled,
  selectGuidesLocked,
  selectExtrasVisible,
  selectGuides,
  selectPointerDoc,
  selectSelection,
  selectPerfHudOpen,
  selectRightDockPx,
  selectStatusMessage,
  selectPaintTick,
  selectTabs,
  selectView,
  useSessionStore,
  DEFAULT_BRUSH,
  DEFAULT_BUCKET,
  EMPTY_MIRROR,
  demoMirror,
  newDocumentMirror,
  addPixelLayer,
  addGroupLayer,
  groupActiveLayer,
  renameLayer,
  removeLayerById,
  mergeDownLayer,
  duplicateLayerStructure,
  reorderLayerInRoots,
  ungroupActiveLayer,
  setLayerLocked,
  setLayerColorLabel,
  soloLayerVisibility,
  showAllLayers,
  bringActiveToFront,
  sendActiveToBack,
  parseDimensionPair,
} from './session/sessionStore.js';
export type {
  BrushToolOptions,
  BucketToolOptions,
  CoreStatus,
  CoreTopology,
  SessionState,
  DocumentTab,
  DocumentGuide,
} from './session/sessionStore.js';
export type {
  DocumentMirror,
  MirrorLayer,
  MirrorLayerId,
  MirrorShapeMeta,
  MirrorSmartFilter,
  MirrorTypeMeta,
  MirrorTypeStyleRun,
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
  registerOrReplaceCommand,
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

export { idSuffix } from './idSuffix.js';
