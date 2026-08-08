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

/** Min CSS-px drag size before a Zoom-tool drag is treated as marquee zoom. */
export const ZOOM_MARQUEE_MIN_CSS_PX = 8;

/**
 * Normalize a CSS drag into a document-space rect for Zoom-tool marquee.
 * Returns null when the drag is too small (treat as click zoom instead).
 */
export function zoomMarqueeDocRect(
  startCssX: number,
  startCssY: number,
  endCssX: number,
  endCssY: number,
  mapCssToDoc: (cssX: number, cssY: number) => { x: number; y: number },
  minCssPx: number = ZOOM_MARQUEE_MIN_CSS_PX,
): { x: number; y: number; width: number; height: number } | null {
  const w = Math.abs(endCssX - startCssX);
  const h = Math.abs(endCssY - startCssY);
  if (w < minCssPx && h < minCssPx) return null;
  const a = mapCssToDoc(startCssX, startCssY);
  const b = mapCssToDoc(endCssX, endCssY);
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  const width = Math.max(1e-6, Math.abs(b.x - a.x));
  const height = Math.max(1e-6, Math.abs(b.y - a.y));
  return { x, y, width, height };
}
