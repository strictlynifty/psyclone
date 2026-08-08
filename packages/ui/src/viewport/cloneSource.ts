/**
 * Clone Stamp source sample — **P2/P3 tool polish**.
 * Module singleton (not React state — Spine Rule 2).
 */

export type CloneSourcePoint = { readonly x: number; readonly y: number };

export const CLONE_SOURCE_CHANGED = 'psy:clone-source-changed';

let source: CloneSourcePoint | null = null;
let showOverlay = true;
let offsetX = 0;
let offsetY = 0;
/** Photoshop Aligned — keep source Δ across strokes (`06` §4.5). Default on. */
let aligned = true;
/** Locked Δ = firstStrokeDest − sample when aligned. Cleared on Alt-set source. */
let lockedDelta: { x: number; y: number } | null = null;

function emit(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(CLONE_SOURCE_CHANGED));
}

export function setCloneSource(p: CloneSourcePoint | null): void {
  source = p;
  if (p) {
    offsetX = 0;
    offsetY = 0;
  }
  lockedDelta = null;
  emit();
}

export function getCloneAligned(): boolean {
  return aligned;
}

export function setCloneAligned(v: boolean): void {
  aligned = v;
  if (!v) lockedDelta = null;
  emit();
}

export function getCloneLockedDelta(): { x: number; y: number } | null {
  return lockedDelta;
}

export function setCloneLockedDelta(
  d: { x: number; y: number } | null,
): void {
  lockedDelta = d;
}

export function getCloneSource(): CloneSourcePoint | null {
  return source;
}

export function setCloneShowOverlay(v: boolean): void {
  showOverlay = v;
  emit();
}

export function getCloneShowOverlay(): boolean {
  return showOverlay;
}

export function setCloneOffset(dx: number, dy: number): void {
  offsetX = Math.round(dx);
  offsetY = Math.round(dy);
  emit();
}

export function getCloneOffset(): { readonly x: number; readonly y: number } {
  return { x: offsetX, y: offsetY };
}

/** Effective sample point after panel offset. */
export function getCloneSamplePoint(): CloneSourcePoint | null {
  if (!source) return null;
  return { x: source.x + offsetX, y: source.y + offsetY };
}

export function clearCloneSource(): void {
  source = null;
  offsetX = 0;
  offsetY = 0;
  lockedDelta = null;
  emit();
}

/** Sample All Layers for Clone Stamp (`06` §4.5). */
let cloneSampleAll = false;

export function getCloneSampleAll(): boolean {
  return cloneSampleAll;
}

export function setCloneSampleAll(v: boolean): void {
  cloneSampleAll = v;
  emit();
}
