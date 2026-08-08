/**
 * Pointer dock drop hit-test — **P3-25** / `02` §3.3 (edge slice).
 * Not HTML5 DnD — fixed proxy + client coordinates (spec).
 * Full 8-zone table (tab insert / group edge / stack seam) is later; this covers
 * dock-edge (6) + tear-off fallback (8) + Ctrl force tear-off.
 */

import type { DockZone } from './DockModel.js';

export type ShellRect = {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
};

export type DockDropTarget =
  | { kind: 'zone'; zone: Exclude<DockZone, 'float'> }
  | { kind: 'float'; x: number; y: number };

/** Edge band in CSS px (`02` §3.3 dock edge = 32 px). */
export const DOCK_EDGE_PX = 32;

/** Drag threshold before a tab drag starts (`02` §3.3). */
export const DOCK_DRAG_THRESHOLD_PX = 4;

/**
 * Hit-test drop target for a panel tab drag.
 * @param forceTearOff when true (Ctrl/⌘), always tear-off float.
 */
export function hitTestDockDrop(
  clientX: number,
  clientY: number,
  shell: ShellRect,
  forceTearOff = false,
): DockDropTarget {
  const x = clientX - shell.left;
  const y = clientY - shell.top;
  const floatAt = (): DockDropTarget => ({
    kind: 'float',
    x: Math.max(0, Math.floor(x - 40)),
    y: Math.max(0, Math.floor(y - 12)),
  });

  if (forceTearOff || shell.width <= 0 || shell.height <= 0) {
    return floatAt();
  }

  // Outside shell → float.
  if (x < 0 || y < 0 || x > shell.width || y > shell.height) {
    return floatAt();
  }

  // Priority: bottom edge, then left, then right (toolbar eats left of shell —
  // left dock edge is still the window's left band for empty-dock create).
  if (y >= shell.height - DOCK_EDGE_PX) {
    return { kind: 'zone', zone: 'bottom' };
  }
  if (x <= DOCK_EDGE_PX) {
    return { kind: 'zone', zone: 'left' };
  }
  if (x >= shell.width - DOCK_EDGE_PX) {
    return { kind: 'zone', zone: 'right' };
  }
  return floatAt();
}

/** True when pointer moved past drag threshold from origin. */
export function pastDragThreshold(
  originX: number,
  originY: number,
  clientX: number,
  clientY: number,
  threshold = DOCK_DRAG_THRESHOLD_PX,
): boolean {
  const dx = clientX - originX;
  const dy = clientY - originY;
  return dx * dx + dy * dy >= threshold * threshold;
}

/** Resolve shell rect from `.psy-app` or viewport fallback. */
export function measureShellRect(
  root: Element | null = typeof document !== 'undefined'
    ? document.querySelector('.psy-app')
    : null,
): ShellRect {
  if (root) {
    const r = root.getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height };
  }
  return {
    left: 0,
    top: 0,
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 800,
  };
}
