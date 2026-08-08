/**
 * Colour Range session samples — module singleton (Rule 2: no pixels).
 * Primary sample is always current FG at apply time; extras accumulate here.
 */

export type RgbSample = readonly [number, number, number];

const extras: [number, number, number][] = [];
let invert = false;
let lastFuzz = 48;

export function listColourRangeExtras(): readonly RgbSample[] {
  return extras;
}

export function addColourRangeSample(rgb: RgbSample): void {
  if (extras.length >= 16) extras.shift();
  extras.push([rgb[0] & 255, rgb[1] & 255, rgb[2] & 255]);
}

export function clearColourRangeSamples(): void {
  extras.length = 0;
}

export function removeLastColourRangeSample(): boolean {
  if (extras.length === 0) return false;
  extras.pop();
  return true;
}

export function getColourRangeInvert(): boolean {
  return invert;
}

export function setColourRangeInvert(v: boolean): void {
  invert = v;
}

export function getColourRangeFuzz(): number {
  return lastFuzz;
}

export function setColourRangeFuzz(f: number): void {
  lastFuzz = Math.max(0, Math.min(200, f));
}

export function packColourRangeExtras(): number[] {
  const out: number[] = [];
  for (const s of extras) {
    out.push(s[0], s[1], s[2]);
  }
  return out;
}
