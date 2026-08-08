/**
 * View command pure helpers — zoom fit / actual / selection.
 */

import {
  clampZoom,
  fitToRect,
  type ViewState,
  zoomAt,
} from '@psyclone/ui-state';

export function zoomInView(view: ViewState, cx: number, cy: number): ViewState {
  return zoomAt(view, 1.25, cx, cy);
}

export function zoomOutView(view: ViewState, cx: number, cy: number): ViewState {
  return zoomAt(view, 1 / 1.25, cx, cy);
}

export function actualPixelsView(view: ViewState, cx: number, cy: number): ViewState {
  const k = 1 / view.zoom;
  return zoomAt(view, k, cx, cy);
}

export function fitDocumentView(
  docW: number,
  docH: number,
  viewW: number,
  viewH: number,
): ViewState {
  return fitToRect(docW, docH, viewW, viewH, 0.05);
}

/** Zoom so selection fills most of the viewport. */
export function zoomToSelectionView(
  view: ViewState,
  sel: { x: number; y: number; width: number; height: number },
  viewW: number,
  viewH: number,
): ViewState {
  if (sel.width < 1 || sel.height < 1 || viewW < 1 || viewH < 1) return view;
  const pad = 0.1;
  const sx = (viewW * (1 - pad * 2)) / sel.width;
  const sy = (viewH * (1 - pad * 2)) / sel.height;
  const zoom = clampZoom(Math.min(sx, sy));
  const panX = sel.x - (viewW / zoom - sel.width) / 2;
  const panY = sel.y - (viewH / zoom - sel.height) / 2;
  return { zoom, panX, panY, rotationDeg: view.rotationDeg };
}

/**
 * Zoom so a document-space rect (e.g. union of selected layers) fits with pad.
 * Same math as Zoom to Selection — kept named for View ▸ Fit Layer(s).
 */
export function fitLayersView(
  view: ViewState,
  bounds: { x: number; y: number; width: number; height: number },
  viewW: number,
  viewH: number,
): ViewState {
  return zoomToSelectionView(view, bounds, viewW, viewH);
}
