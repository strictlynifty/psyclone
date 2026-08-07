/**
 * Script API surface types — **P6-05**. Generated d.ts lives in types/psyclone.d.ts.
 */
export interface PsycloneScriptApi {
  open(path: string): Promise<string>;
  setLayerOpacity(layerId: string, opacity: number): Promise<void>;
  exportPng(path: string): Promise<void>;
  close(): Promise<void>;
}

export type { PsycloneScriptApi as default };
