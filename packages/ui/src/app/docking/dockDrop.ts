/**
 * Pointer dock drop hit-test — **P3-25** / `02` §3.3.
 * Not HTML5 DnD — fixed proxy + client coordinates (spec).
 *
 * Priority:
 * 1. tab-insert within a dock tab strip (optional stack)
 * 2. group-edge split (outer 28% of stack body) → new stack
 * 2b. group center (inner body) → append as tab in that stack
 * 5. column-edge (24 px of column body outer sides) → new column
 * 6. dock edge (32 px)
 * 8. tear-off float
 * + Ctrl/⌘ force tear-off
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
  | {
      kind: 'tab-insert';
      zone: DockEdgeZone;
      index: number;
      stack: number;
      column: number;
    }
  | { kind: 'zone'; zone: DockEdgeZone; stack: number; column: number }
  | {
      kind: 'stack-split';
      zone: DockEdgeZone;
      /** Insert new stack at this index (existing stacks at ≥ shift up). */
      insertBeforeStack: number;
      column: number;
    }
  | {
      kind: 'column-split';
      zone: 'left' | 'right';
      /** Insert new column at this index. */
      insertBeforeColumn: number;
    }
  | {
      /** Drop onto collapsed icon rail (`02` §3.3 p7). */
      kind: 'rail';
      zone: DockEdgeZone;
    }
  | { kind: 'float'; x: number; y: number };

/** Stack seam hit band (`02` §3.3 p4 = 8 px). */
export const STACK_SEAM_PX = 8;

/** Edge band in CSS px (`02` §3.3 dock edge = 32 px). */
export const DOCK_EDGE_PX = 32;

/** Column outer-edge band (`02` §3.3 p5 = 24 px). */
export const COLUMN_EDGE_PX = 24;

/** Drag threshold before a tab drag starts (`02` §3.3). */
export const DOCK_DRAG_THRESHOLD_PX = 4;

/** Tab strip vertical slop for insert hit (`02` §3.3 ±12 px). */
export const TAB_STRIP_SLOP_PX = 12;

/** Outer band of group body for edge split (`02` §3.3 28%). */
export const GROUP_EDGE_FRAC = 0.28;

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

/**
 * Classify pointer within a stack body: edge split or center append.
 * Pure geometry for tests.
 */
export function classifyStackBodyHit(
  clientY: number,
  bodyTop: number,
  bodyBottom: number,
  stackIndex: number,
):
  | { kind: 'stack-split'; insertBeforeStack: number }
  | { kind: 'center' } {
  const h = bodyBottom - bodyTop;
  if (h <= 0) return { kind: 'center' };
  const rel = (clientY - bodyTop) / h;
  if (rel < GROUP_EDGE_FRAC) {
    return { kind: 'stack-split', insertBeforeStack: stackIndex };
  }
  if (rel > 1 - GROUP_EDGE_FRAC) {
    return { kind: 'stack-split', insertBeforeStack: stackIndex + 1 };
  }
  return { kind: 'center' };
}

export type TabStripHit = {
  readonly zone: DockEdgeZone;
  readonly stack: number;
  readonly column: number;
  /** Top/bottom of the tab strip (client coords). */
  readonly top: number;
  readonly bottom: number;
  /** Tabs left→right with midpoints. */
  readonly tabs: readonly { readonly id: string; readonly midX: number }[];
};

export type StackBodyHit = {
  readonly zone: DockEdgeZone;
  readonly stack: number;
  readonly column: number;
  /** When set, this hit is a horizontal seam at clientY ≈ seamY (`02` §3.3 p4). */
  readonly seamY?: number;
  /** Collapsed icon rail hit target (`02` §3.3 p7). */
  readonly rail?: boolean;
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
};

/**
 * Hit-test drop target for a panel tab drag.
 * @param forceTearOff when true (Ctrl/⌘), always tear-off float.
 */
export function hitTestDockDrop(
  clientX: number,
  clientY: number,
  shell: ShellRect,
  forceTearOff = false,
  strips: readonly TabStripHit[] = [],
  stackBodies: readonly StackBodyHit[] = [],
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
      return {
        kind: 'tab-insert',
        zone: strip.zone,
        index,
        stack: strip.stack,
        column: strip.column ?? 0,
      };
    }
  }

  // 4. Stack seams (8 px band between groups) — insert stack at seam index.
  for (const body of stackBodies) {
    if (
      body.seamY !== undefined &&
      clientX >= body.left &&
      clientX <= body.right &&
      Math.abs(clientY - body.seamY) <= STACK_SEAM_PX
    ) {
      return {
        kind: 'stack-split',
        zone: body.zone,
        insertBeforeStack: body.stack,
        column: body.column ?? 0,
      };
    }
  }

  // 7. Collapsed icon rail.
  for (const body of stackBodies) {
    if (
      body.rail &&
      clientX >= body.left &&
      clientX <= body.right &&
      clientY >= body.top &&
      clientY <= body.bottom
    ) {
      return { kind: 'rail', zone: body.zone };
    }
  }

  // 2–3 + 5. Stack body: column-edge (24 px L/R), then V edge split / center.
  for (const body of stackBodies) {
    if (body.rail) continue;
    if (
      clientX >= body.left &&
      clientX <= body.right &&
      clientY >= body.top &&
      clientY <= body.bottom
    ) {
      const col = body.column ?? 0;
      // p5: column edge on left/right zones only.
      if (body.zone === 'left' || body.zone === 'right') {
        const w = body.right - body.left;
        if (w > COLUMN_EDGE_PX * 2) {
          if (clientX - body.left <= COLUMN_EDGE_PX) {
            return {
              kind: 'column-split',
              zone: body.zone,
              insertBeforeColumn: col,
            };
          }
          if (body.right - clientX <= COLUMN_EDGE_PX) {
            return {
              kind: 'column-split',
              zone: body.zone,
              insertBeforeColumn: col + 1,
            };
          }
        }
      }
      const hit = classifyStackBodyHit(
        clientY,
        body.top,
        body.bottom,
        body.stack,
      );
      if (hit.kind === 'stack-split') {
        return {
          kind: 'stack-split',
          zone: body.zone,
          insertBeforeStack: hit.insertBeforeStack,
          column: col,
        };
      }
      return {
        kind: 'zone',
        zone: body.zone,
        stack: body.stack,
        column: col,
      };
    }
  }

  // Outside shell → float.
  if (x < 0 || y < 0 || x > shell.width || y > shell.height) {
    return floatAt();
  }

  // 6. Dock edges (empty-dock create → stack 0, column 0).
  if (y >= shell.height - DOCK_EDGE_PX) {
    return { kind: 'zone', zone: 'bottom', stack: 0, column: 0 };
  }
  if (x <= DOCK_EDGE_PX) {
    return { kind: 'zone', zone: 'left', stack: 0, column: 0 };
  }
  if (x >= shell.width - DOCK_EDGE_PX) {
    return { kind: 'zone', zone: 'right', stack: 0, column: 0 };
  }
  return floatAt();
}

/**
 * Collect tab strips + stack bodies from the live DOM for hit-testing.
 */
export function collectDockGeometry(
  root: ParentNode | null = typeof document !== 'undefined' ? document : null,
): {
  strips: TabStripHit[];
  bodies: StackBodyHit[];
} {
  const strips: TabStripHit[] = [];
  const bodies: StackBodyHit[] = [];
  if (!root) return { strips, bodies };

  const zones: DockEdgeZone[] = ['left', 'right', 'bottom'];
  for (const zone of zones) {
    // Multi-column: each DockColumn has data-dock-zone + data-dock-column.
    const hosts = root.querySelectorAll(`[data-dock-zone="${zone}"]`);
    hosts.forEach((host) => {
      const column = Number(host.getAttribute('data-dock-column') ?? '0');
      const col = Number.isFinite(column) ? column : 0;
      // Collapsed icon rail → full host as drop target (p7).
      if (host.getAttribute('data-rail') === 'true') {
        const hr = host.getBoundingClientRect();
        bodies.push({
          zone,
          stack: 0,
          column: col,
          rail: true,
          left: hr.left,
          top: hr.top,
          right: hr.right,
          bottom: hr.bottom,
        });
        return;
      }
      host.querySelectorAll('[data-dock-stack]').forEach((stackEl) => {
        const stack = Number(stackEl.getAttribute('data-dock-stack') ?? '0');
        const stripEl = stackEl.querySelector('[data-dock-tabstrip]');
        if (stripEl) {
          const sr = stripEl.getBoundingClientRect();
          const tabs: { id: string; midX: number }[] = [];
          stripEl.querySelectorAll('[data-dock-tab-id]').forEach((el) => {
            const id = el.getAttribute('data-dock-tab-id');
            if (!id) return;
            const r = el.getBoundingClientRect();
            tabs.push({ id, midX: r.left + r.width / 2 });
          });
          tabs.sort((a, b) => a.midX - b.midX);
          strips.push({
            zone,
            stack: Number.isFinite(stack) ? stack : 0,
            column: col,
            top: sr.top,
            bottom: sr.bottom,
            tabs,
          });
        }
        const bodyEl = stackEl.querySelector('[data-dock-body]');
        if (bodyEl) {
          const br = bodyEl.getBoundingClientRect();
          bodies.push({
            zone,
            stack: Number.isFinite(stack) ? stack : 0,
            column: col,
            left: br.left,
            top: br.top,
            right: br.right,
            bottom: br.bottom,
          });
        }
        // Seam chrome above this stack (stackPos > 0) — p4.
        const seamEl = stackEl.querySelector('.psy-dock-stack-seam');
        if (seamEl) {
          const sr = seamEl.getBoundingClientRect();
          bodies.push({
            zone,
            stack: Number.isFinite(stack) ? stack : 0,
            column: col,
            seamY: sr.top + sr.height / 2,
            left: sr.left,
            top: sr.top - STACK_SEAM_PX,
            right: sr.right,
            bottom: sr.bottom + STACK_SEAM_PX,
          });
        }
      });
    });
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
  if (t.kind === 'tab-insert') {
    return `Insert in ${t.zone} c${t.column} s${t.stack} (#${t.index})`;
  }
  if (t.kind === 'zone') return `Dock ${t.zone} c${t.column} s${t.stack}`;
  if (t.kind === 'stack-split') {
    return `New stack in ${t.zone} c${t.column} @${t.insertBeforeStack}`;
  }
  if (t.kind === 'column-split') {
    return `New column in ${t.zone} @${t.insertBeforeColumn}`;
  }
  if (t.kind === 'rail') return `Dock rail ${t.zone}`;
  return 'Float';
}
