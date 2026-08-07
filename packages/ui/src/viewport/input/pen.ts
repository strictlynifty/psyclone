/**
 * Pen / Windows Ink helpers — **P2-22**, `06` §6, `08` §B.7.
 *
 * Detect the classic "pressure stuck at 0.5" Ink misconfiguration.
 */

export interface PenSample {
  readonly pointerType: string;
  readonly pressure: number;
  readonly tiltX: number;
  readonly tiltY: number;
  readonly twist: number;
}

export interface InkHealth {
  readonly suspectInkCheckbox: boolean;
  readonly message: string | null;
}

/**
 * If we see pen samples with pressure exactly 0.5 repeatedly, surface the
 * Windows Ink checkbox dialog (`08` §B.7).
 */
export function assessInkHealth(samples: readonly PenSample[]): InkHealth {
  const pen = samples.filter((s) => s.pointerType === 'pen');
  if (pen.length < 8) {
    return { suspectInkCheckbox: false, message: null };
  }
  const stuck = pen.every((s) => Math.abs(s.pressure - 0.5) < 1e-6);
  if (!stuck) {
    return { suspectInkCheckbox: false, message: null };
  }
  return {
    suspectInkCheckbox: true,
    message:
      'Pen pressure appears stuck at 50%. On Windows, enable "Use Windows Ink" in your tablet driver properties (or disable it if already on and broken), then restart Psyclone.',
  };
}

/** Expand a PointerEvent into coalesced samples when available. */
export function coalescedSamples(e: PointerEvent): PenSample[] {
  const list =
    typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [e];
  return list.map((ev) => ({
    pointerType: ev.pointerType,
    pressure: ev.pressure,
    tiltX: 'tiltX' in ev ? (ev as PointerEvent & { tiltX: number }).tiltX : 0,
    tiltY: 'tiltY' in ev ? (ev as PointerEvent & { tiltY: number }).tiltY : 0,
    twist: 'twist' in ev ? (ev as PointerEvent & { twist: number }).twist : 0,
  }));
}