/** Psyclone script API — **P6-05** generated shape. */
export interface Psyclone {
  open(path: string): Promise<DocumentHandle>;
}

export interface DocumentHandle {
  setLayerOpacity(layerId: string, opacity: number): Promise<void>;
  exportPng(path: string): Promise<void>;
  close(): Promise<void>;
}

declare const psyclone: Psyclone;
export default psyclone;
