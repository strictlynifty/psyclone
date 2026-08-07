/**
 * Script API — **P6-05/06**.
 */
export { ScriptHost } from './host.js';
export type { CommandHandler } from './host.js';

export interface PsycloneScriptApi {
  open(path: string): Promise<string>;
  setLayerOpacity(layerId: string, opacity: number): Promise<void>;
  exportPng(path: string): Promise<void>;
  close(): Promise<void>;
}
