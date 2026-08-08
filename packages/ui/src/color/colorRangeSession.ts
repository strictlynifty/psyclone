/**
 * Colour Range session samples — module singleton (Rule 2: no pixels).
 * Primary sample is always current FG at apply time; extras accumulate here.
 */

export type RgbSample = readonly [number, number, number];

const extras: [number, number, number][] = [];
/** Doc-space positions for extras (and optional primary for localized). */
const extraXy: [number, number][] = [];
let primaryXy: [number, number] | null = null;
let invert = false;
let lastFuzz = 48;
let localized = false;
let localizedRange = 50;

export function listColourRangeExtras(): readonly RgbSample[] {
  return extras;
}

export function addColourRangeSample(
  rgb: RgbSample,
  xy?: readonly [number, number],
): void {
  if (extras.length >= 16) {
    extras.shift();
    extraXy.shift();
  }
  extras.push([rgb[0] & 255, rgb[1] & 255, rgb[2] & 255]);
  extraXy.push([xy?.[0] ?? 0, xy?.[1] ?? 0]);
}

export function clearColourRangeSamples(): void {
  extras.length = 0;
  extraXy.length = 0;
  primaryXy = null;
}

export function removeLastColourRangeSample(): boolean {
  if (extras.length === 0) return false;
  extras.pop();
  extraXy.pop();
  return true;
}

export function setPrimarySampleXy(x: number, y: number): void {
  primaryXy = [x, y];
}

export function getPrimarySampleXy(): readonly [number, number] | null {
  return primaryXy;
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

export function getLocalizedEnabled(): boolean {
  return localized;
}

export function setLocalizedEnabled(v: boolean): void {
  localized = v;
}

export function getLocalizedRange(): number {
  return localizedRange;
}

export function setLocalizedRange(r: number): void {
  localizedRange = Math.max(0, Math.min(100, r));
}

export function packColourRangeExtras(): number[] {
  const out: number[] = [];
  for (const s of extras) {
    out.push(s[0], s[1], s[2]);
  }
  return out;
}

/** Packed [x0,y0,…] for primary + extras (used when localized). */
export function packSampleXy(): number[] {
  const out: number[] = [];
  if (primaryXy) {
    out.push(primaryXy[0], primaryXy[1]);
  }
  for (const p of extraXy) {
    out.push(p[0], p[1]);
  }
  return out;
}
