/**
 * Script host — **P6-05/06**. Dispatches only recordable commands;
 * filesystem/network require explicit capabilities.
 */

import { ScriptSandbox, type Capability } from '../sandbox/index.ts';

export type CommandHandler = (
  commandId: string,
  params: Record<string, unknown>,
) => Promise<void> | void;

const RECORDABLE = new Set([
  'setLayerOpacity',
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
  'openDocument',
  'closeDocument',
]);

export class ScriptHost {
  #sandbox: ScriptSandbox;
  #handler: CommandHandler;
  #log: { commandId: string; params: Record<string, unknown> }[] = [];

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
    if (commandId === 'openDocument' || commandId === 'exportPng') {
      this.#sandbox.assertCapability('filesystem');
    }
    this.#log.push({ commandId, params });
    await this.#handler(commandId, params);
  }

  async tryFetch(url: string): Promise<void> {
    await this.#sandbox.fetch(url);
  }

  tryReadFile(path: string): void {
    this.#sandbox.readFile(path);
  }
}
