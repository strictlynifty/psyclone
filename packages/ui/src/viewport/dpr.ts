/**
 * HiDPI / multi-monitor backing store — **P2-37**, `08` §B.7.
 */

export interface BackingStoreSize {
  readonly cssWidth: number;
  readonly cssHeight: number;
  readonly dpr: number;
  readonly deviceWidth: number;
  readonly deviceHeight: number;
}

/** Compute device pixel backing store size. */
export function backingStoreSize(
  cssWidth: number,
  cssHeight: number,
  dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
): BackingStoreSize {
  return {
    cssWidth,
    cssHeight,
    dpr,
    deviceWidth: Math.max(1, Math.round(cssWidth * dpr)),
    deviceHeight: Math.max(1, Math.round(cssHeight * dpr)),
  };
}

/** Apply size to a canvas element. */
export function resizeCanvasBacking(
  canvas: HTMLCanvasElement,
  cssWidth: number,
  cssHeight: number,
  dpr?: number,
): BackingStoreSize {
  const s = backingStoreSize(cssWidth, cssHeight, dpr);
  canvas.width = s.deviceWidth;
  canvas.height = s.deviceHeight;
  canvas.style.width = `${cssWidth}px`;
  canvas.style.height = `${cssHeight}px`;
  return s;
}

/**
 * Subscribe to display metric changes (Electron `display-metrics-changed` is
 * forwarded as a window event by the shell; in browser use `matchMedia` / resize).
 */
export function onDisplayMetricsChanged(cb: () => void): () => void {
  const handler = (): void => {
    cb();
  };
  window.addEventListener('resize', handler);
  // visualViewport for mobile/browser zoom
  window.visualViewport?.addEventListener('resize', handler);
  return () => {
    window.removeEventListener('resize', handler);
    window.visualViewport?.removeEventListener('resize', handler);
  };
}
