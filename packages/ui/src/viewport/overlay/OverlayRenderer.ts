/**
 * OverlayRenderer — **P1-26**, C19 (`03` §4), `02` §7–§8.
 *
 * Imperative 2D only — **no React**. Draws layer bounds, cursors, guides on a
 * transparent canvas above the document surface.
 */

export interface OverlayBounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly selected?: boolean;
}

export interface OverlayScene {
  readonly layerBounds: readonly OverlayBounds[];
  readonly cursorCss?: string;
}

/**
 * Imperative overlay. Call {@link OverlayRenderer.draw} from rAF / present path,
 * never from a React render function.
 */
export class OverlayRenderer {
  readonly canvas: HTMLCanvasElement;
  #ctx: CanvasRenderingContext2D | null;
  #dpr = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.#ctx = canvas.getContext('2d');
  }

  resize(cssW: number, cssH: number, dpr: number): void {
    this.#dpr = dpr;
    this.canvas.width = Math.max(1, Math.round(cssW * dpr));
    this.canvas.height = Math.max(1, Math.round(cssH * dpr));
    this.canvas.style.width = `${cssW}px`;
    this.canvas.style.height = `${cssH}px`;
  }

  clear(): void {
    const ctx = this.#ctx;
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  /**
   * Draw scene in **view CSS pixels** (scaled by DPR internally).
   * `toView` maps document rects → view CSS space.
   */
  draw(
    scene: OverlayScene,
    toView: (r: OverlayBounds) => OverlayBounds,
  ): void {
    const ctx = this.#ctx;
    if (!ctx) return;
    this.clear();
    ctx.setTransform(this.#dpr, 0, 0, this.#dpr, 0, 0);
    for (const b of scene.layerBounds) {
      const v = toView(b);
      ctx.strokeStyle = b.selected ? 'rgba(0,160,255,0.95)' : 'rgba(0,0,0,0.35)';
      ctx.lineWidth = b.selected ? 1.5 : 1;
      ctx.setLineDash(b.selected ? [] : [4, 3]);
      ctx.strokeRect(v.x + 0.5, v.y + 0.5, Math.max(0, v.width - 1), Math.max(0, v.height - 1));
    }
    if (scene.cursorCss) {
      this.canvas.style.cursor = scene.cursorCss;
    }
  }
}