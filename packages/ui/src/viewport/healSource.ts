/**
 * Shared heal-source sample point for Healing Brush (**P3-22**).
 * Module singleton — not React state (Rule 2 path).
 */

export type HealSourcePoint = { readonly x: number; readonly y: number };

let healSource: HealSourcePoint | null = null;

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

/** Healing Brush Aligned — keep source Δ across strokes (`06` §4.4). Default on. */
let healAligned = true;
let healLockedDelta: { x: number; y: number } | null = null;

export function getHealAligned(): boolean {
  return healAligned;
}

export function setHealAligned(v: boolean): void {
  healAligned = v;
  if (!v) healLockedDelta = null;
}

export function getHealLockedDelta(): { x: number; y: number } | null {
  return healLockedDelta;
}

export function setHealLockedDelta(
  d: { x: number; y: number } | null,
): void {
  healLockedDelta = d;
}

export function setHealSource(p: HealSourcePoint | null): void {
  healSource = p;
  healLockedDelta = null;
}

/** Spot Healing type: proximity (false) vs create texture (true). */
let spotCreateTexture = false;

export function getSpotCreateTexture(): boolean {
  return spotCreateTexture;
}

export function setSpotCreateTexture(v: boolean): void {
  spotCreateTexture = v;
}

/** Red Eye pupil size scale 0.5..=2.0 applied to brush radius. */
let redEyePupilScale = 1.0;

export function getRedEyePupilScale(): number {
  return redEyePupilScale;
}

export function setRedEyePupilScale(s: number): void {
  redEyePupilScale = Math.max(0.5, Math.min(2, s));
}

/**
 * Diffusion 1..=7 for heal family (`06` §4.4: σ = diffusion/2 on BC).
 * Shared default for Spot / Heal / Patch.
 */
let healDiffusion = 5;

export function getHealDiffusion(): number {
  return healDiffusion;
}

export function setHealDiffusion(d: number): void {
  healDiffusion = Math.max(1, Math.min(7, Math.round(d)));
}

/** Healing Brush Source: Sampled | Pattern (`06` §4.4). */
export type HealSourceMode = 'sampled' | 'pattern';

let healSourceMode: HealSourceMode = 'sampled';

export function getHealSourceMode(): HealSourceMode {
  return healSourceMode;
}

export function setHealSourceMode(m: HealSourceMode): void {
  healSourceMode = m;
}

/** Pattern id for Heal Source: Pattern (must exist in core + host store). */
let healPatternId: string | null = null;

export function getHealPatternId(): string | null {
  return healPatternId;
}

export function setHealPatternId(id: string | null): void {
  healPatternId = id;
}
