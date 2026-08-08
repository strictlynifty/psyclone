/**
 * Colour Sampler pins — **P3 / 01 §3**: up to 10 persistent readouts (Info panel).
 * Positions + RGB numbers only — never pixel buffers (Rule 2).
 */

export const MAX_COLOR_SAMPLERS = 10;

export interface ColorSampler {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  /** Last sampled RGB (chrome numbers). */
  readonly r: number;
  readonly g: number;
  readonly b: number;
  readonly a: number;
}

let samplers: ColorSampler[] = [];
let nextId = 1;
let version = 0;

export function getColorSamplersVersion(): number {
  return version;
}

export function listColorSamplers(): readonly ColorSampler[] {
  return samplers;
}

/**
 * Add or replace sampler at doc point. When at capacity, oldest is dropped.
 * Returns new list (copy).
 */
export function addColorSampler(
  x: number,
  y: number,
  rgba: readonly [number, number, number, number],
): readonly ColorSampler[] {
  const id = `cs-${nextId++}`;
  const pin: ColorSampler = {
    id,
    x: Math.round(x),
    y: Math.round(y),
    r: rgba[0] ?? 0,
    g: rgba[1] ?? 0,
    b: rgba[2] ?? 0,
    a: rgba[3] ?? 255,
  };
  const next = [...samplers, pin];
  while (next.length > MAX_COLOR_SAMPLERS) next.shift();
  samplers = next;
  version += 1;
  notifySamplersChanged();
  return samplers;
}

/** Update RGB at existing id (after revision refresh). */
export function updateColorSamplerRgba(
  id: string,
  rgba: readonly [number, number, number, number],
): readonly ColorSampler[] {
  samplers = samplers.map((s) =>
    s.id === id
      ? {
          ...s,
          r: rgba[0] ?? 0,
          g: rgba[1] ?? 0,
          b: rgba[2] ?? 0,
          a: rgba[3] ?? 255,
        }
      : s,
  );
  version += 1;
  notifySamplersChanged();
  return samplers;
}

export function removeColorSampler(id: string): readonly ColorSampler[] {
  samplers = samplers.filter((s) => s.id !== id);
  version += 1;
  notifySamplersChanged();
  return samplers;
}

export function clearColorSamplers(): readonly ColorSampler[] {
  samplers = [];
  version += 1;
  notifySamplersChanged();
  return samplers;
}

export const COLOR_SAMPLERS_CHANGED = 'psy:color-samplers-changed';

function notifySamplersChanged(): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(COLOR_SAMPLERS_CHANGED));
  } catch {
    /* ignore */
  }
}

/** Pure: whether another pin can be added without dropping. */
export function canAddColorSampler(count: number): boolean {
  return count < MAX_COLOR_SAMPLERS;
}
