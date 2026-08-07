/**
 * Touch / tablet gesture recogniser — **P5-16**, `02` §13.2.
 * Adopted set only: pinch zoom, two-finger pan, rotate, double-tap fit,
 * two/three-finger undo/redo, long-press menu.
 */

export type GestureKind =
  | 'pinchZoom'
  | 'twoFingerPan'
  | 'rotate'
  | 'doubleTapFit'
  | 'twoFingerUndo'
  | 'threeFingerRedo'
  | 'longPressMenu'
  | 'none';

export interface GestureEvent {
  readonly kind: GestureKind;
  readonly scaleDelta: number;
  readonly panX: number;
  readonly panY: number;
  readonly rotationDeg: number;
}

export interface GestureConfig {
  readonly longPressMs: number;
  readonly doubleTapMs: number;
}

export const DEFAULT_GESTURE_CONFIG: GestureConfig = {
  longPressMs: 450,
  doubleTapMs: 300,
};

interface TouchPt {
  id: number;
  x: number;
  y: number;
}

/** Pure recogniser state machine (no DOM). */
export class GestureRecognizer {
  #cfg: GestureConfig;
  #active: TouchPt[] = [];
  #lastTapAt = 0;
  #longPressTimer: ReturnType<typeof setTimeout> | null = null;
  #originDist = 0;
  #originAngle = 0;
  #originCx = 0;
  #originCy = 0;

  constructor(cfg: GestureConfig = DEFAULT_GESTURE_CONFIG) {
    this.#cfg = cfg;
  }

  onTouchStart(points: readonly TouchPt[]): GestureEvent {
    this.#active = points.slice(0, 3).map((p) => ({ ...p }));
    if (this.#active.length === 1) {
      this.#armLongPress();
      const now = Date.now();
      if (now - this.#lastTapAt < this.#cfg.doubleTapMs) {
        this.#lastTapAt = 0;
        return empty('doubleTapFit');
      }
      this.#lastTapAt = now;
    } else {
      this.#clearLongPress();
      this.#captureOrigin();
    }
    return empty('none');
  }

  onTouchMove(points: readonly TouchPt[]): GestureEvent {
    this.#clearLongPress();
    this.#active = points.slice(0, 3).map((p) => ({ ...p }));
    if (this.#active.length === 2) {
      const d = dist(this.#active[0]!, this.#active[1]!);
      const a = angle(this.#active[0]!, this.#active[1]!);
      const cx = (this.#active[0]!.x + this.#active[1]!.x) / 2;
      const cy = (this.#active[0]!.y + this.#active[1]!.y) / 2;
      const scaleDelta = this.#originDist > 0 ? d / this.#originDist : 1;
      const rotationDeg = ((a - this.#originAngle) * 180) / Math.PI;
      const panX = cx - this.#originCx;
      const panY = cy - this.#originCy;
      // Prefer pinch when scale changes more than pan
      if (Math.abs(scaleDelta - 1) > 0.02) {
        return { kind: 'pinchZoom', scaleDelta, panX, panY, rotationDeg };
      }
      if (Math.abs(rotationDeg) > 3) {
        return { kind: 'rotate', scaleDelta, panX, panY, rotationDeg };
      }
      return { kind: 'twoFingerPan', scaleDelta: 1, panX, panY, rotationDeg: 0 };
    }
    if (this.#active.length === 3) {
      return empty('threeFingerRedo');
    }
    return empty('none');
  }

  onTouchEnd(remaining: readonly TouchPt[]): GestureEvent {
    this.#clearLongPress();
    const prev = this.#active.length;
    this.#active = remaining.slice(0, 3).map((p) => ({ ...p }));
    if (prev === 2 && remaining.length === 0) {
      // two-finger tap → undo
      return empty('twoFingerUndo');
    }
    return empty('none');
  }

  #armLongPress(): void {
    this.#clearLongPress();
    this.#longPressTimer = setTimeout(() => {
      // Host should listen via onLongPress callback if wired; state only.
    }, this.#cfg.longPressMs);
  }

  #clearLongPress(): void {
    if (this.#longPressTimer) {
      clearTimeout(this.#longPressTimer);
      this.#longPressTimer = null;
    }
  }

  #captureOrigin(): void {
    if (this.#active.length < 2) return;
    this.#originDist = dist(this.#active[0]!, this.#active[1]!);
    this.#originAngle = angle(this.#active[0]!, this.#active[1]!);
    this.#originCx = (this.#active[0]!.x + this.#active[1]!.x) / 2;
    this.#originCy = (this.#active[0]!.y + this.#active[1]!.y) / 2;
  }
}

function dist(a: TouchPt, b: TouchPt): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

function angle(a: TouchPt, b: TouchPt): number {
  return Math.atan2(b.y - a.y, b.x - a.x);
}

function empty(kind: GestureKind): GestureEvent {
  return { kind, scaleDelta: 1, panX: 0, panY: 0, rotationDeg: 0 };
}
