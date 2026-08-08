/** Psyclone script API — **P6-05** typed surface (closed plugin channel). */
export interface Psyclone {
  /** Open a document path (requires `filesystem` capability). */
  open(path: string): Promise<DocumentHandle>;
  /**
   * Dispatch a recordable command by id (allow-list only).
   * Prefer named DocumentHandle methods when available.
   */
  runCommand(commandId: string, params?: Record<string, unknown>): Promise<void>;
}

export interface DocumentHandle {
  readonly id: string;
  setLayerOpacity(layerId: string, opacity: number): Promise<void>;
  /** 0–255 fill opacity (pixels only; styles unscaled). */
  setLayerFillOpacity(layerId: string, fillOpacity: number): Promise<void>;
  setLayerClipping(layerId: string, clipping: boolean): Promise<void>;
  setLayerVisible(layerId: string, visible: boolean): Promise<void>;
  setLayerName(layerId: string, name: string): Promise<void>;
  setBlendMode(layerId: string, blendMode: string): Promise<void>;
  deleteLayer(layerId: string): Promise<void>;
  mergeDown(): Promise<void>;
  flattenVisible(): Promise<void>;
  applyFilter(name: string, params?: Record<string, unknown>): Promise<void>;
  resizeDocument(width: number, height: number): Promise<void>;
  applyLayerComp(compId: number): Promise<void>;
  newLayerComp(name: string): Promise<void>;
  /** Export flattened PNG (requires `filesystem`). */
  exportPng(path: string): Promise<void>;
  close(): Promise<void>;
}

/**
 * Commands allowed in scripts (must stay aligned with `ScriptHost` RECORDABLE).
 * Anything else is rejected — scripts are not a plugin/marketplace channel.
 */
export type ScriptCommandId =
  | 'setLayerOpacity'
  | 'setLayerFillOpacity'
  | 'setLayerClipping'
  | 'setLayerVisible'
  | 'setLayerName'
  | 'deleteLayer'
  | 'mergeDown'
  | 'flattenVisible'
  | 'paintStroke'
  | 'setBlendMode'
  | 'applyFilter'
  | 'resizeDocument'
  | 'convertProfile'
  | 'applyLayerComp'
  | 'newLayerComp'
  | 'liquifyCommit'
  | 'galleryFilter'
  | 'exportPng'
  | 'exportJpeg'
  | 'exportTiff'
  | 'openDocument'
  | 'closeDocument'
  | 'duplicateLayer'
  | 'newArtboard'
  | 'setArtboardMembership'
  | 'setLayerMaskParams'
  | 'reorderLayer'
  | 'setLayerLocked'
  | 'translateLayer'
  | 'setLayerColorLabel'
  | 'setSmartPlacement'
  | 'newLayer'
  | 'newGroup'
  | 'fillLayer'
  | 'floodFill'
  | 'cropDocument'
  | 'flipDocument'
  | 'rotateDocument'
  | 'flipLayer'
  | 'clearLayerRect'
  | 'selectAll'
  | 'deselect'
  | 'selectRect'
  | 'selectInverse'
  | 'selectModify'
  | 'selectMagicWand'
  | 'selectTransparency'
  | 'selectEllipse'
  | 'selectPolygon'
  | 'addLayerMask'
  | 'revealAllLayerMask'
  | 'hideAllLayerMask'
  | 'applyLayerMask'
  | 'deleteLayerMask'
  | 'applyGradient'
  | 'strokeSelection'
  | 'transformLayer'
  | 'selectionToWorkPath'
  | 'workPathToSelection'
  | 'setWorkPathRect'
  | 'setWorkPathPolyline'
  | 'fadeLastOp'
  | 'selectQuick'
  | 'selectColourRange'
  | 'workPathBoolean'
  | 'selectLayerChannel'
  | 'patchSelection'
  | 'setGlobalLight'
  | 'fillPaintPattern'
  | 'setLayerStyle'
  | 'rasterizeLayerStyle'
  | 'selectionToExtraChannel'
  | 'extraChannelToSelection'
  | 'cloneStamp'
  | 'healBrush'
  | 'spotHeal'
  | 'smudge'
  | 'redEye'
  | 'backgroundEraser'
  | 'dodgeBurn'
  | 'definePaintPattern'
  | 'snapshotSmartSource'
  | 'clearSmartSource'
  | 'restoreSmartSource'
  | 'reevalSmartFilters'
  | 'setSmartFilterMask'
  | 'clearSmartFilterMask';

declare const psyclone: Psyclone;
export default psyclone;
