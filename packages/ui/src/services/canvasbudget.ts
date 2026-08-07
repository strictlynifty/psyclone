/**
 * iPad canvas memory accounting — **P5-19**, `08` §B.7.
 * Separate 224 MB canvas cap; thumbnails share one canvas.
 */

export const IPAD_CANVAS_CAP_BYTES = 224 * 1024 * 1024;

export interface CanvasLease {
  readonly id: string;
  readonly width: number;
  readonly height: number;
  readonly bytes: number;
}

export class CanvasBudget {
  readonly capBytes: number;
  #leases = new Map<string, CanvasLease>();
  /** Shared thumbnail canvas dimensions (one canvas for all thumbs). */
  thumbW = 128;
  thumbH = 128;

  constructor(capBytes = IPAD_CANVAS_CAP_BYTES) {
    this.capBytes = capBytes;
  }

  usedBytes(): number {
    let t = 0;
    for (const l of this.#leases.values()) t += l.bytes;
    // one shared thumb canvas
    t += this.thumbW * this.thumbH * 4;
    return t;
  }

  /** Try to lease a canvas. Fails if over cap. */
  tryLease(id: string, width: number, height: number): CanvasLease | null {
    const bytes = Math.max(0, width) * Math.max(0, height) * 4;
    const prev = this.#leases.get(id)?.bytes ?? 0;
    const next = this.usedBytes() - prev + bytes;
    if (next > this.capBytes) return null;
    const lease: CanvasLease = { id, width, height, bytes };
    this.#leases.set(id, lease);
    return lease;
  }

  release(id: string): void {
    this.#leases.delete(id);
  }

  /** Thumbnail path always reuses one canvas — never per-layer canvases. */
  thumbnailCanvasBytes(): number {
    return this.thumbW * this.thumbH * 4;
  }
}
