/**
 * Select ▸ Modify options — **P3-21** (`06` §3.10 Apply at canvas bounds).
 * Module singleton (not React state).
 */

/** When true, Expand/Contract treat the canvas edge as a selection boundary. */
let atCanvasBounds = true;

export function getAtCanvasBounds(): boolean {
  return atCanvasBounds;
}

export function setAtCanvasBounds(v: boolean): void {
  atCanvasBounds = v;
}
