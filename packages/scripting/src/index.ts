/**
 * Script API — **P6-05/06**.
 */
export {
  ScriptHost,
  ScriptDocumentHandle,
  isRecordableCommand,
  listRecordableCommands,
} from './host.js';
export type { CommandHandler } from './host.js';
export {
  ScriptSandbox,
  runHostileScriptChecks,
  type Capability,
  type SandboxPolicy,
} from '../sandbox/index.js';

export interface PsycloneScriptApi {
  open(path: string): Promise<string>;
  setLayerOpacity(layerId: string, opacity: number): Promise<void>;
  setLayerVisible(layerId: string, visible: boolean): Promise<void>;
  setLayerName(layerId: string, name: string): Promise<void>;
  applyFilter(name: string, params?: Record<string, unknown>): Promise<void>;
  applyLayerComp(compId: number): Promise<void>;
  exportPng(path: string): Promise<void>;
  close(): Promise<void>;
  runCommand(commandId: string, params?: Record<string, unknown>): Promise<void>;
}
