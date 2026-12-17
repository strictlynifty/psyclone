/**
 * Apple Pencil / stylus input — **P5-17**, `02` §13.4, closes OQ-02-12.
 */

export interface StylusSample {
  readonly x: number;
  readonly y: number;
  readonly force: number;
  readonly altitudeAngle: number;
  readonly azimuthAngle: number;
  readonly isStylus: boolean;
  readonly twist: number;
}

/** Read stylus fields from a Touch (iOS) or PointerEvent (desktop pen). */
export function sampleStylus(ev: Touch | PointerEvent): StylusSample {
  const t = ev as Touch & {
    force?: number;
    altitudeAngle?: number;
    azimuthAngle?: number;
    touchType?: string;
    twist?: number;
  };
  const p = ev as PointerEvent;
  const isStylus =
    (typeof t.touchType === 'string' && t.touchType === 'stylus') ||
    (typeof p.pointerType === 'string' && p.pointerType === 'pen');

  const force =
    typeof t.force === 'number' && t.force > 0
      ? t.force
      : typeof p.pressure === 'number'
        ? p.pressure
        : 0.5;

  return {
    x: 'clientX' in ev ? ev.clientX : 0,
    y: 'clientY' in ev ? ev.clientY : 0,
    force: Math.min(1, Math.max(0, force)),
    altitudeAngle: typeof t.altitudeAngle === 'number' ? t.altitudeAngle : Math.PI / 2,
    azimuthAngle: typeof t.azimuthAngle === 'number' ? t.azimuthAngle : 0,
    isStylus,
    twist: typeof t.twist === 'number' ? t.twist : 0,
  };
}

/** Map altitude/azimuth to brush oval axes (tilt). */
export function tiltToOval(
  altitude: number,
  azimuth: number,
): { scaleX: number; scaleY: number; rotation: number } {
  // altitude 0 = flat on glass, π/2 = perpendicular
  const flat = 1 - Math.sin(Math.max(0, Math.min(Math.PI / 2, altitude)));
  const scaleX = 1 + flat * 1.5;
  const scaleY = 1 - flat * 0.4;
  return { scaleX, scaleY, rotation: azimuth };
}
