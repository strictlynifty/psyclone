/**
 * Navigator panel pure geometry — `02` §4 Info/Navigator.
 * Maps document view into a fixed nav thumbnail CSS rect.
 */

export interface NavViewRect {
  /** View rectangle in nav CSS pixels (red box). */
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** Doc→nav scale (uniform). */
  readonly scale: number;
  /** Offset of doc (0,0) in nav CSS. */
  readonly ox: number;
  readonly oy: number;
}

/**
 * Fit document into navigator widget and compute visible viewport rect.
 * @param viewCssW / viewCssH — main document viewport size (CSS px)
 */
export function computeNavLayout(
  docW: number,
  docH: number,
  zoom: number,
  panX: number,
  panY: number,
  viewCssW: number,
  viewCssH: number,
  navW: number,
  navH: number,
  pad = 4,
): NavViewRect | null {
  if (docW < 1 || docH < 1 || navW < 8 || navH < 8) return null;
  const availW = Math.max(1, navW - pad * 2);
  const availH = Math.max(1, navH - pad * 2);
  const scale = Math.min(availW / docW, availH / docH);
  const ox = pad + (availW - docW * scale) / 2;
  const oy = pad + (availH - docH * scale) / 2;

  // Visible doc rect from pan/zoom (same model as fitDocumentScale pan).
  const visW = zoom > 0 ? viewCssW / zoom : docW;
  const visH = zoom > 0 ? viewCssH / zoom : docH;
  const vx = panX;
  const vy = panY;

  return {
    scale,
    ox,
    oy,
    x: ox + vx * scale,
    y: oy + vy * scale,
    width: Math.max(2, visW * scale),
    height: Math.max(2, visH * scale),
  };
}

/**
 * Convert a nav-space click into a new pan that centres the view on that doc point.
 */
export function panToNavPoint(
  navX: number,
  navY: number,
  layout: NavViewRect,
  zoom: number,
  viewCssW: number,
  viewCssH: number,
  docW: number,
  docH: number,
): { panX: number; panY: number } {
  const docX = (navX - layout.ox) / layout.scale;
  const docY = (navY - layout.oy) / layout.scale;
  const visW = zoom > 0 ? viewCssW / zoom : docW;
  const visH = zoom > 0 ? viewCssH / zoom : docH;
  let panX = docX - visW / 2;
  let panY = docY - visH / 2;
  // Soft clamp so view stays near document
  const maxPanX = Math.max(0, docW - visW * 0.25);
  const maxPanY = Math.max(0, docH - visH * 0.25);
  const minPanX = Math.min(0, -visW * 0.25);
  const minPanY = Math.min(0, -visH * 0.25);
  panX = Math.min(maxPanX, Math.max(minPanX, panX));
  panY = Math.min(maxPanY, Math.max(minPanY, panY));
  return { panX, panY };
}

/** Clamp nav zoom percent 1–6400. */
export function clampNavZoomPercent(pct: number): number {
  if (!Number.isFinite(pct)) return 100;
  return Math.max(1, Math.min(6400, Math.round(pct)));
}
