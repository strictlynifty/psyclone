/**
 * Viewport model — **P1-23**, `02` §6, `05` §8.5 mip selection.
 *
 * Pure session-side zoom/pan/rotate. Mip level selection uses the same formula
 * as the core (`tiles::mip`) so UI and composite agree.
 */

export interface ViewState {
  /** Zoom scale: 1 = 100%. */
  readonly zoom: number;
  /** Pan in document pixels (top-left of viewport in doc space). */
  readonly panX: number;
  readonly panY: number;
  /** View rotation in degrees (display only). */
  readonly rotationDeg: number;
}

export const DEFAULT_VIEW: ViewState = {
  zoom: 1,
  panX: 0,
  panY: 0,
  rotationDeg: 0,
};

export const MIN_ZOOM = 0.01;
export const MAX_ZOOM = 64;

export function clampZoom(z: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
}

export function zoomAt(
  view: ViewState,
  factor: number,
  anchorDocX: number,
  anchorDocY: number,
): ViewState {
  const next = clampZoom(view.zoom * factor);
  const k = next / view.zoom;
  return {
    ...view,
    zoom: next,
    // Keep anchor fixed in view: pan' = anchor - (anchor - pan) * k
    panX: anchorDocX - (anchorDocX - view.panX) * k,
    panY: anchorDocY - (anchorDocY - view.panY) * k,
  };
}

export function panBy(view: ViewState, dxDoc: number, dyDoc: number): ViewState {
  return {
    ...view,
    panX: view.panX + dxDoc,
    panY: view.panY + dyDoc,
  };
}

export function fitToRect(
  canvasW: number,
  canvasH: number,
  viewW: number,
  viewH: number,
  padding = 0.05,
): ViewState {
  if (canvasW <= 0 || canvasH <= 0 || viewW <= 0 || viewH <= 0) {
    return DEFAULT_VIEW;
  }
  const sx = (viewW * (1 - padding * 2)) / canvasW;
  const sy = (viewH * (1 - padding * 2)) / canvasH;
  const zoom = clampZoom(Math.min(sx, sy));
  const panX = (canvasW - viewW / zoom) / 2;
  const panY = (canvasH - viewH / zoom) / 2;
  return { zoom, panX, panY, rotationDeg: 0 };
}

/**
 * Mip level from zoom (`05` §8.5): level 0 at ≥ 1:1, coarser when zoomed out.
 * `level = max(0, floor(-log2(zoom)))` clamped to `maxLevel`.
 */
export function mipLevelFromZoom(zoom: number, maxLevel: number): number {
  if (zoom >= 1 || maxLevel <= 0) return 0;
  const level = Math.floor(-Math.log2(zoom));
  return Math.min(maxLevel, Math.max(0, level));
}

/** Document point under a CSS pixel of the viewport. */
export function viewToDoc(
  view: ViewState,
  cssX: number,
  cssY: number,
): { x: number; y: number } {
  return {
    x: view.panX + cssX / view.zoom,
    y: view.panY + cssY / view.zoom,
  };
}