import { describe, expect, it } from 'vitest';

import {
  classifyStackBodyHit,
  COLUMN_EDGE_PX,
  DOCK_EDGE_PX,
  dropTargetHint,
  hitTestDockDrop,
  pastDragThreshold,
  tabInsertIndexFromMids,
} from '../src/app/docking/dockDrop.js';
import {
  columnsInZone,
  DEFAULT_DOCK,
  getStackWeight,
  isRailCollapsed,
  placePanelAt,
  placePanelInNewColumn,
  placePanelInNewStack,
  resizeAdjacentStacks,
  setLockDocking,
  setRailCollapsed,
  panelsForRail,
  panelsInZone,
  panelsInStack,
  stacksInZone,
  transferStackWeight,
} from '../src/app/docking/DockModel.js';

describe('dockDrop P3-25 hit-test', () => {
  const shell = { left: 0, top: 0, width: 1000, height: 800 };

  it('left edge band → left zone stack 0', () => {
    const t = hitTestDockDrop(DOCK_EDGE_PX - 1, 400, shell, false);
    expect(t).toEqual({ kind: 'zone', zone: 'left', stack: 0, column: 0 });
  });

  it('right edge band → right zone', () => {
    const t = hitTestDockDrop(1000 - DOCK_EDGE_PX + 1, 400, shell, false);
    expect(t).toEqual({ kind: 'zone', zone: 'right', stack: 0, column: 0 });
  });

  it('bottom edge band → bottom zone', () => {
    const t = hitTestDockDrop(500, 800 - 2, shell, false);
    expect(t).toEqual({ kind: 'zone', zone: 'bottom', stack: 0, column: 0 });
  });

  it('center → float tear-off', () => {
    const t = hitTestDockDrop(500, 400, shell, false);
    expect(t.kind).toBe('float');
  });

  it('Ctrl force tear-off even on edge', () => {
    const t = hitTestDockDrop(2, 400, shell, true);
    expect(t.kind).toBe('float');
  });

  it('pastDragThreshold is adversarial', () => {
    expect(pastDragThreshold(0, 0, 1, 1)).toBe(false);
    expect(pastDragThreshold(0, 0, 4, 0)).toBe(true);
  });

  it('tab insert index from midpoints', () => {
    expect(tabInsertIndexFromMids(50, [100, 200, 300])).toBe(0);
    expect(tabInsertIndexFromMids(150, [100, 200, 300])).toBe(1);
    expect(tabInsertIndexFromMids(400, [100, 200, 300])).toBe(3);
  });

  it('tab strip hit wins over edge', () => {
    const strips = [
      {
        zone: 'right' as const,
        stack: 0,
        column: 0,
        top: 10,
        bottom: 40,
        tabs: [
          { id: 'layers', midX: 900 },
          { id: 'color', midX: 950 },
        ],
      },
    ];
    const t = hitTestDockDrop(920, 25, shell, false, strips, []);
    expect(t.kind).toBe('tab-insert');
    if (t.kind === 'tab-insert') {
      expect(t.zone).toBe('right');
      expect(t.stack).toBe(0);
      expect(t.column).toBe(0);
      expect(t.index).toBe(1);
    }
  });

  it('dock body center → zone append on stack', () => {
    const bodies = [
      {
        zone: 'left' as const,
        stack: 0,
        column: 0,
        left: 40,
        top: 50,
        right: 280,
        bottom: 700,
      },
    ];
    const t = hitTestDockDrop(160, 375, shell, false, [], bodies);
    expect(t).toEqual({ kind: 'zone', zone: 'left', stack: 0, column: 0 });
  });

  it('dock body top edge → stack-split before', () => {
    const bodies = [
      {
        zone: 'right' as const,
        stack: 1,
        column: 0,
        left: 700,
        top: 100,
        right: 980,
        bottom: 500,
      },
    ];
    const t = hitTestDockDrop(840, 120, shell, false, [], bodies);
    expect(t.kind).toBe('stack-split');
    if (t.kind === 'stack-split') {
      expect(t.insertBeforeStack).toBe(1);
      expect(t.column).toBe(0);
    }
  });

  it('dock body left column edge → column-split', () => {
    const bodies = [
      {
        zone: 'right' as const,
        stack: 0,
        column: 0,
        left: 700,
        top: 100,
        right: 980,
        bottom: 500,
      },
    ];
    const t = hitTestDockDrop(700 + COLUMN_EDGE_PX - 2, 300, shell, false, [], bodies);
    expect(t.kind).toBe('column-split');
    if (t.kind === 'column-split') {
      expect(t.zone).toBe('right');
      expect(t.insertBeforeColumn).toBe(0);
    }
  });

  it('classifyStackBodyHit pure bands', () => {
    expect(classifyStackBodyHit(105, 100, 200, 0)).toEqual({
      kind: 'stack-split',
      insertBeforeStack: 0,
    });
    expect(classifyStackBodyHit(150, 100, 200, 0)).toEqual({ kind: 'center' });
    expect(classifyStackBodyHit(195, 100, 200, 2)).toEqual({
      kind: 'stack-split',
      insertBeforeStack: 3,
    });
  });

  it('dropTargetHint covers kinds', () => {
    expect(dropTargetHint({ kind: 'float', x: 1, y: 2 })).toMatch(/Float/i);
    expect(
      dropTargetHint({
        kind: 'tab-insert',
        zone: 'right',
        index: 2,
        stack: 0,
        column: 0,
      }),
    ).toMatch(/Insert/);
    expect(
      dropTargetHint({
        kind: 'stack-split',
        zone: 'left',
        insertBeforeStack: 1,
        column: 0,
      }),
    ).toMatch(/stack/i);
    expect(
      dropTargetHint({
        kind: 'column-split',
        zone: 'right',
        insertBeforeColumn: 1,
      }),
    ).toMatch(/column/i);
    expect(dropTargetHint({ kind: 'rail', zone: 'left' })).toMatch(/rail/i);
  });

  it('icon rail hit → rail target', () => {
    const bodies = [
      {
        zone: 'right' as const,
        stack: 0,
        column: 0,
        rail: true,
        left: 960,
        top: 40,
        right: 1000,
        bottom: 700,
      },
    ];
    const t = hitTestDockDrop(980, 200, shell, false, [], bodies);
    expect(t).toEqual({ kind: 'rail', zone: 'right' });
  });

  it('stack seam hit → stack-split', () => {
    const bodies = [
      {
        zone: 'right' as const,
        stack: 1,
        column: 0,
        seamY: 300,
        left: 700,
        top: 290,
        right: 980,
        bottom: 310,
      },
    ];
    const t = hitTestDockDrop(840, 302, shell, false, [], bodies);
    expect(t.kind).toBe('stack-split');
    if (t.kind === 'stack-split') {
      expect(t.insertBeforeStack).toBe(1);
    }
  });
});

describe('DockModel stacks + placePanelAt P3-25', () => {
  it('setRailCollapsed toggles icon rail flag', () => {
    let m = setRailCollapsed(DEFAULT_DOCK, 'right', true);
    expect(isRailCollapsed(m, 'right')).toBe(true);
    m = setRailCollapsed(m, 'right', false);
    expect(isRailCollapsed(m, 'right')).toBe(false);
  });

  it('setLockDocking persists flag', () => {
    const m = setLockDocking(DEFAULT_DOCK, true);
    expect(m.lockDocking).toBe(true);
  });

  it('panelsForRail includes zone members', () => {
    const rail = panelsForRail(DEFAULT_DOCK, 'right');
    expect(rail.length).toBeGreaterThan(0);
    expect(rail.every((p) => p.zone === 'right')).toBe(true);
  });

  it('photography builtin exists', () => {
    const photo = DEFAULT_DOCK.workspaces.find(
      (w) => w.id === 'ws-builtin-photography',
    );
    expect(photo?.name).toMatch(/Photo/i);
    expect(photo?.panels.some((p) => p.id === 'histogram' && !p.collapsed)).toBe(
      true,
    );
  });

  it('placePanelAt reorders within zone stack 0', () => {
    let m = DEFAULT_DOCK;
    const right = panelsInZone(m, 'right');
    const first = right[0]!.id;
    const second = right[1]!.id;
    m = placePanelAt(m, first, 'right', 1, 0);
    const next = panelsInStack(m, 'right', 0);
    expect(next[0]?.id).toBe(second);
    expect(next[1]?.id).toBe(first);
  });

  it('placePanelAt moves across zones', () => {
    let m = placePanelAt(DEFAULT_DOCK, 'info', 'left', 0, 0);
    expect(m.panels.find((p) => p.id === 'info')?.zone).toBe('left');
    expect(panelsInZone(m, 'left').some((p) => p.id === 'info')).toBe(true);
  });

  it('placePanelInNewStack creates second accordion stack', () => {
    let m = placePanelInNewStack(DEFAULT_DOCK, 'info', 'right', 1);
    expect(stacksInZone(m, 'right').length).toBeGreaterThanOrEqual(2);
    const info = m.panels.find((p) => p.id === 'info');
    expect(info?.stack).toBe(1);
    expect(panelsInStack(m, 'right', 1).some((p) => p.id === 'info')).toBe(
      true,
    );
  });

  it('placePanelInNewColumn creates second dock column', () => {
    let m = placePanelInNewColumn(DEFAULT_DOCK, 'info', 'right', 1);
    expect(columnsInZone(m, 'right').length).toBeGreaterThanOrEqual(2);
    const info = m.panels.find((p) => p.id === 'info');
    expect(info?.column).toBe(1);
    expect(info?.zone).toBe('right');
  });

  it('transferStackWeight grows upper on positive frac', () => {
    const r = transferStackWeight(1, 1, 0.25, 0.15);
    expect(r.upper).toBeGreaterThan(1);
    expect(r.lower).toBeLessThan(1);
    expect(r.upper + r.lower).toBeCloseTo(2, 5);
  });

  it('transferStackWeight clamps to minWeight', () => {
    const r = transferStackWeight(1, 1, 0.9, 0.15);
    expect(r.lower).toBeGreaterThanOrEqual(0.15 - 1e-9);
    expect(r.upper).toBeGreaterThan(r.lower);
  });

  it('resizeAdjacentStacks persists pair weights on model', () => {
    let m = placePanelInNewStack(DEFAULT_DOCK, 'info', 'right', 1);
    expect(getStackWeight(m, 'right', 0)).toBe(1);
    m = resizeAdjacentStacks(m, 'right', 0, 1, 40, 200);
    expect(getStackWeight(m, 'right', 0)).toBeGreaterThan(1);
    expect(getStackWeight(m, 'right', 1)).toBeLessThan(1);
    const sum =
      getStackWeight(m, 'right', 0) + getStackWeight(m, 'right', 1);
    expect(sum).toBeCloseTo(2, 5);
  });
});
