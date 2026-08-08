/**
 * Pointer dock drop hit-test — **P3-25** / `02` §3.3.
 * Not HTML5 DnD — fixed proxy + client coordinates (spec).
 *
 * Priority (this slice):
 * 1. tab-insert within a dock tab strip
 * 2. dock body (group center) → append as tab
 * 6. dock edge (32 px) when no strip/body hit
 * 8. tear-off float
 * + Ctrl/⌘ force tear-off
 *
 * Group-edge split / stack-seam remain future work.
 */

import type { DockZone } from './DockModel.js';

export type ShellRect = {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
};

export type DockEdgeZone = Exclude<DockZone, 'float'>;

export type DockDropTarget =
  | { kind: 'tab-insert'; zone: DockEdgeZone; index: number }
  | { kind: 'zone'; zone: DockEdgeZone }
  | { kind: 'float'; x: number; y: number };

/** Edge band in CSS px (`02` §3.3 dock edge = 32 px). */
export const DOCK_EDGE_PX = 32;

/** Drag threshold before a tab drag starts (`02` §3.3). */
export const DOCK_DRAG_THRESHOLD_PX = 4;

/** Tab strip vertical slop for insert hit (`02` §3.3 ±12 px). */
export const TAB_STRIP_SLOP_PX = 12;

/**
 * Compute insert index among tabs: insert before first tab whose midX > clientX.
 * Empty strip → 0. Used by tab-insert hit-test and unit tests.
 */
export function tabInsertIndexFromMids(
  clientX: number,
  tabMidXs: readonly number[],
): number {
  for (let i = 0; i < tabMidXs.length; i++) {
    if (clientX < (tabMidXs[i] ?? 0)) return i;
  }
  return tabMidXs.length;
}

export type TabStripHit = {
  readonly zone: DockEdgeZone;
  /** Top/bottom of the tab strip (client coords). */
  readonly top: number;
  readonly bottom: number;
  /** Tabs left→right with midpoints. */
  readonly tabs: readonly { readonly id: string; readonly midX: number }[];
};

/**
 * Hit-test drop target for a panel tab drag.
 * @param forceTearOff when true (Ctrl/⌘), always tear-off float.
 * @param strips optional tab-strip geometry (priority 1).
 * @param zoneBodies optional dock body rects for append (priority 2).
 */
export function hitTestDockDrop(
  clientX: number,
  clientY: number,
  shell: ShellRect,
  forceTearOff = false,
  strips: readonly TabStripHit[] = [],
  zoneBodies: readonly {
    zone: DockEdgeZone;
    left: number;
    top: number;
    right: number;
    bottom: number;
  }[] = [],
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

  // 1. Tab insert within any strip (± slop).
  for (const strip of strips) {
    if (
      clientY >= strip.top - TAB_STRIP_SLOP_PX &&
      clientY <= strip.bottom + TAB_STRIP_SLOP_PX
    ) {
      const mids = strip.tabs.map((t) => t.midX);
      const index = tabInsertIndexFromMids(clientX, mids);
      return { kind: 'tab-insert', zone: strip.zone, index };
    }
  }

  // 2. Dock body (group center) → append as last tab.
  for (const body of zoneBodies) {
    if (
      clientX >= body.left &&
      clientX <= body.right &&
      clientY >= body.top &&
      clientY <= body.bottom
    ) {
      return { kind: 'zone', zone: body.zone };
    }
  }

  // Outside shell → float.
  if (x < 0 || y < 0 || x > shell.width || y > shell.height) {
    return floatAt();
  }

  // 6. Dock edges.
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

/**
 * Collect tab strips + dock bodies from the live DOM for hit-testing.
 * Pure regarding React — may read document only.
 */
export function collectDockGeometry(
  root: ParentNode | null = typeof document !== 'undefined' ? document : null,
): {
  strips: TabStripHit[];
  bodies: {
    zone: DockEdgeZone;
    left: number;
    top: number;
    right: number;
    bottom: number;
  }[];
} {
  const strips: TabStripHit[] = [];
  const bodies: {
    zone: DockEdgeZone;
    left: number;
    top: number;
    right: number;
    bottom: number;
  }[] = [];
  if (!root) return { strips, bodies };

  const zones: DockEdgeZone[] = ['left', 'right', 'bottom'];
  for (const zone of zones) {
    const host = root.querySelector(`[data-dock-zone="${zone}"]`);
    if (!host) continue;
    const stripEl = host.querySelector('[data-dock-tabstrip]');
    if (stripEl) {
      const sr = stripEl.getBoundingClientRect();
      const tabs: { id: string; midX: number }[] = [];
      stripEl.querySelectorAll('[data-dock-tab-id]').forEach((el) => {
        const id = el.getAttribute('data-dock-tab-id');
        if (!id) return;
        const r = el.getBoundingClientRect();
        tabs.push({ id, midX: r.left + r.width / 2 });
      });
      // left-to-right order
      tabs.sort((a, b) => a.midX - b.midX);
      strips.push({
        zone,
        top: sr.top,
        bottom: sr.bottom,
        tabs,
      });
    }
    const bodyEl = host.querySelector('[data-dock-body]');
    if (bodyEl) {
      const br = bodyEl.getBoundingClientRect();
      bodies.push({
        zone,
        left: br.left,
        top: br.top,
        right: br.right,
        bottom: br.bottom,
      });
    }
  }
  return { strips, bodies };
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

/** Human hint for drag proxy. */
export function dropTargetHint(t: DockDropTarget): string {
  if (t.kind === 'tab-insert') return `Insert in ${t.zone} (#${t.index})`;
  if (t.kind === 'zone') return `Dock ${t.zone}`;
  return 'Float';
}
