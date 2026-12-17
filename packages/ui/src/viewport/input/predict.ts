/**
 * Predicted pointer events — **P5-05**, `08` §B.6 entry 12.
 * Uses `getPredictedEvents()` when available; wrong predictions are visually retractable.
 * React never owns pixels (Rule 2) — predictions are overlay-only stroke previews.
 */

export interface PredictedPoint {
  readonly x: number;
  readonly y: number;
  readonly pressure: number;
  readonly predicted: boolean;
  readonly id: number;
}

export interface PredictionFrame {
  readonly committed: readonly PredictedPoint[];
  readonly predicted: readonly PredictedPoint[];
  readonly frameId: number;
}

let nextId = 1;
let frameId = 0;

/** Extract committed + predicted points from a PointerEvent. */
export function collectPrediction(ev: PointerEvent): PredictionFrame {
  frameId += 1;
  const committed: PredictedPoint[] = [];
  const predicted: PredictedPoint[] = [];

  const coalesced = typeof ev.getCoalescedEvents === 'function' ? ev.getCoalescedEvents() : [ev];
  for (const e of coalesced) {
    committed.push({
      x: e.clientX,
      y: e.clientY,
      pressure: e.pressure || 0.5,
      predicted: false,
      id: nextId++,
    });
  }

  if (typeof ev.getPredictedEvents === 'function') {
    try {
      for (const e of ev.getPredictedEvents()) {
        predicted.push({
          x: e.clientX,
          y: e.clientY,
          pressure: e.pressure || 0.5,
          predicted: true,
          id: nextId++,
        });
      }
    } catch {
      // Adversarial: some browsers throw if prediction unsupported mid-gesture
    }
  }

  return { committed, predicted, frameId };
}

/**
 * Retract predictions when the next real sample arrives.
 * Returns predicted IDs that should be erased from the overlay.
 */
export function retractPredictions(prev: PredictionFrame | null): readonly number[] {
  if (!prev) return [];
  return prev.predicted.map((p) => p.id);
}

/** Whether the environment claims prediction support. */
export function predictionSupported(): boolean {
  return (
    typeof PointerEvent !== 'undefined' &&
    typeof PointerEvent.prototype.getPredictedEvents === 'function'
  );
}
