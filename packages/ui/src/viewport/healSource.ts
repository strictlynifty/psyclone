/**
 * Shared heal-source sample point for Healing Brush (**P3-22**).
 * Module singleton — not React state (Rule 2 path).
 */

export type HealSourcePoint = { readonly x: number; readonly y: number };

let healSource: HealSourcePoint | null = null;

export function setHealSource(p: HealSourcePoint | null): void {
  healSource = p;
}

export function getHealSource(): HealSourcePoint | null {
  return healSource;
}

/** Red-eye strength 0..1 (options bar). */
let redEyeStrength = 0.85;

export function getRedEyeStrength(): number {
  return redEyeStrength;
}

export function setRedEyeStrength(s: number): void {
  redEyeStrength = Math.max(0.05, Math.min(1, s));
}

/** Healing Brush: sample source from all visible layers. */
let healSampleAll = false;

export function getHealSampleAll(): boolean {
  return healSampleAll;
}

export function setHealSampleAll(v: boolean): void {
  healSampleAll = v;
}
