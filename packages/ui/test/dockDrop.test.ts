import { describe, expect, it } from 'vitest';

import {
  DOCK_EDGE_PX,
  dropTargetHint,
  hitTestDockDrop,
  pastDragThreshold,
  tabInsertIndexFromMids,
} from '../src/app/docking/dockDrop.js';
import {
  DEFAULT_DOCK,
  isRailCollapsed,
  placePanelAt,
  setLockDocking,
  setRailCollapsed,
  panelsForRail,
  panelsInZone,
} from '../src/app/docking/DockModel.js';

describe('dockDrop P3-25 edge hit-test', () => {
  const shell = { left: 0, top: 0, width: 1000, height: 800 };

  it('left edge band → left zone', () => {
    const t = hitTestDockDrop(DOCK_EDGE_PX - 1, 400, shell, false);
    expect(t).toEqual({ kind: 'zone', zone: 'left' });
  });

  it('right edge band → right zone', () => {
    const t = hitTestDockDrop(1000 - DOCK_EDGE_PX + 1, 400, shell, false);
    expect(t).toEqual({ kind: 'zone', zone: 'right' });
  });

  it('bottom edge band → bottom zone', () => {
    const t = hitTestDockDrop(500, 800 - 2, shell, false);
    expect(t).toEqual({ kind: 'zone', zone: 'bottom' });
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
        top: 10,
        bottom: 40,
        tabs: [
          { id: 'layers', midX: 900 },
          { id: 'color', midX: 950 },
        ],
      },
    ];
    // Near right edge but on strip → tab-insert
    const t = hitTestDockDrop(920, 25, shell, false, strips, []);
    expect(t.kind).toBe('tab-insert');
    if (t.kind === 'tab-insert') {
      expect(t.zone).toBe('right');
      expect(t.index).toBe(1);
    }
  });

  it('dock body hit → zone append', () => {
    const bodies = [
      { zone: 'left' as const, left: 40, top: 50, right: 280, bottom: 700 },
    ];
    const t = hitTestDockDrop(100, 300, shell, false, [], bodies);
    expect(t).toEqual({ kind: 'zone', zone: 'left' });
  });

  it('dropTargetHint covers kinds', () => {
    expect(dropTargetHint({ kind: 'float', x: 1, y: 2 })).toMatch(/Float/i);
    expect(
      dropTargetHint({ kind: 'tab-insert', zone: 'right', index: 2 }),
    ).toMatch(/Insert/);
  });
});

describe('DockModel rail + lock + placePanelAt P3-25', () => {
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

  it('placePanelAt reorders within zone', () => {
    let m = DEFAULT_DOCK;
    const right = panelsInZone(m, 'right');
    const first = right[0]!.id;
    const second = right[1]!.id;
    // Move first to index 1 → second becomes first
    m = placePanelAt(m, first, 'right', 1);
    const next = panelsInZone(m, 'right');
    expect(next[0]?.id).toBe(second);
    expect(next[1]?.id).toBe(first);
  });

  it('placePanelAt moves across zones', () => {
    let m = placePanelAt(DEFAULT_DOCK, 'info', 'left', 0);
    expect(m.panels.find((p) => p.id === 'info')?.zone).toBe('left');
    expect(panelsInZone(m, 'left').some((p) => p.id === 'info')).toBe(true);
  });
});
