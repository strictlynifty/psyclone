/**
 * Script host — **P6-05/06**. Dispatches only recordable commands;
 * filesystem/network require explicit capabilities.
 */

import { ScriptSandbox, type Capability } from '../sandbox/index.js';

export type CommandHandler = (
  commandId: string,
  params: Record<string, unknown>,
) => Promise<void> | void;

/** Allow-list must match `types/psyclone.d.ts` ScriptCommandId (adversarial: no plugin escape). */
const RECORDABLE = new Set([
  'setLayerOpacity',
  'setLayerFillOpacity',
  'setLayerClipping',
  'setLayerVisible',
  'setLayerName',
  'deleteLayer',
  'mergeDown',
  'flattenVisible',
  'paintStroke',
  'setBlendMode',
  'applyFilter',
  'resizeDocument',
  'convertProfile',
  'applyLayerComp',
  'newLayerComp',
  'liquifyCommit',
  'galleryFilter',
  'exportPng',
  'exportJpeg',
  'exportTiff',
  'openDocument',
  'closeDocument',
  'duplicateLayer',
  'newArtboard',
  'setArtboardMembership',
  'setLayerMaskParams',
  'reorderLayer',
  'setLayerLocked',
  'translateLayer',
  'setLayerColorLabel',
  'setSmartPlacement',
  'newLayer',
  'newGroup',
  'fillLayer',
  'floodFill',
  'cropDocument',
  'flipDocument',
  'rotateDocument',
  'flipLayer',
  'clearLayerRect',
  'selectAll',
  'deselect',
  'selectRect',
  'selectInverse',
  'selectModify',
  'selectMagicWand',
  'selectTransparency',
  'selectEllipse',
  'selectPolygon',
  'addLayerMask',
  'revealAllLayerMask',
  'hideAllLayerMask',
  'applyLayerMask',
  'deleteLayerMask',
  'applyGradient',
  'strokeSelection',
  'transformLayer',
  'selectionToWorkPath',
  'workPathToSelection',
  'setWorkPathRect',
  'setWorkPathPolyline',
  'fadeLastOp',
  'selectQuick',
  'selectColourRange',
  'workPathBoolean',
  'selectLayerChannel',
  'patchSelection',
  'setGlobalLight',
  'fillPaintPattern',
  'setLayerStyle',
  'rasterizeLayerStyle',
  'selectionToExtraChannel',
  'extraChannelToSelection',
  'cloneStamp',
  'healBrush',
  'spotHeal',
  'smudge',
  'redEye',
  'backgroundEraser',
  'dodgeBurn',
  'definePaintPattern',
  'snapshotSmartSource',
  'clearSmartSource',
  'restoreSmartSource',
  'reevalSmartFilters',
  'setSmartFilterMask',
  'clearSmartFilterMask',
]);

const FS_COMMANDS = new Set([
  'openDocument',
  'exportPng',
  'exportJpeg',
  'exportTiff',
]);

export function isRecordableCommand(commandId: string): boolean {
  return RECORDABLE.has(commandId);
}

export function listRecordableCommands(): readonly string[] {
  return [...RECORDABLE].sort();
}

export class ScriptHost {
  #sandbox: ScriptSandbox;
  #handler: CommandHandler;
  #log: { commandId: string; params: Record<string, unknown> }[] = [];
  #docSerial = 0;

  constructor(handler: CommandHandler, capabilities: readonly Capability[] = []) {
    this.#handler = handler;
    this.#sandbox = new ScriptSandbox({ granted: [...capabilities] });
  }

  get log() {
    return this.#log.slice();
  }

  async runCommand(commandId: string, params: Record<string, unknown> = {}): Promise<void> {
    if (!RECORDABLE.has(commandId)) {
      throw new Error(`command not allowed in scripts: ${commandId}`);
    }
    if (FS_COMMANDS.has(commandId)) {
      this.#sandbox.assertCapability('filesystem');
    }
    this.#log.push({ commandId, params });
    await this.#handler(commandId, params);
  }

  /**
   * Open path and return a handle that only exposes allow-listed ops
   * (coarse batch boundary — Spine Rule 3).
   */
  async openDocument(path: string): Promise<ScriptDocumentHandle> {
    await this.runCommand('openDocument', { path });
    this.#docSerial += 1;
    const id = `doc-${this.#docSerial}`;
    return new ScriptDocumentHandle(this, id);
  }

  async tryFetch(url: string): Promise<void> {
    await this.#sandbox.fetch(url);
  }

  tryReadFile(path: string): void {
    this.#sandbox.readFile(path);
  }
}

/** Typed document facade used by scripts (mirrors psyclone.d.ts DocumentHandle). */
export class ScriptDocumentHandle {
  readonly id: string;
  #host: ScriptHost;

  constructor(host: ScriptHost, id: string) {
    this.#host = host;
    this.id = id;
  }

  setLayerOpacity(layerId: string, opacity: number): Promise<void> {
    return this.#host.runCommand('setLayerOpacity', { layerId, opacity });
  }

  setLayerFillOpacity(layerId: string, fillOpacity: number): Promise<void> {
    return this.#host.runCommand('setLayerFillOpacity', {
      layerId,
      fillOpacity,
    });
  }

  setLayerClipping(layerId: string, clipping: boolean): Promise<void> {
    return this.#host.runCommand('setLayerClipping', { layerId, clipping });
  }

  setLayerVisible(layerId: string, visible: boolean): Promise<void> {
    return this.#host.runCommand('setLayerVisible', { layerId, visible });
  }

  setLayerName(layerId: string, name: string): Promise<void> {
    return this.#host.runCommand('setLayerName', { layerId, name });
  }

  setBlendMode(layerId: string, blendMode: string): Promise<void> {
    return this.#host.runCommand('setBlendMode', { layerId, blendMode });
  }

  deleteLayer(layerId: string): Promise<void> {
    return this.#host.runCommand('deleteLayer', { layerId });
  }

  mergeDown(): Promise<void> {
    return this.#host.runCommand('mergeDown', {});
  }

  flattenVisible(): Promise<void> {
    return this.#host.runCommand('flattenVisible', {});
  }

  applyFilter(name: string, params: Record<string, unknown> = {}): Promise<void> {
    return this.#host.runCommand('applyFilter', { name, ...params });
  }

  resizeDocument(width: number, height: number): Promise<void> {
    return this.#host.runCommand('resizeDocument', { width, height });
  }

  applyLayerComp(compId: number): Promise<void> {
    return this.#host.runCommand('applyLayerComp', { compId });
  }

  newLayerComp(name: string): Promise<void> {
    return this.#host.runCommand('newLayerComp', { name });
  }

  exportPng(path: string): Promise<void> {
    return this.#host.runCommand('exportPng', { path });
  }

  close(): Promise<void> {
    return this.#host.runCommand('closeDocument', {});
  }
}
