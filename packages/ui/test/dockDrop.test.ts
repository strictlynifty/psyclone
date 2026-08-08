import { describe, expect, it } from 'vitest';

import {
  DOCK_EDGE_PX,
  hitTestDockDrop,
  pastDragThreshold,
} from '../src/app/docking/dockDrop.js';
import {
  DEFAULT_DOCK,
  isRailCollapsed,
  setLockDocking,
  setRailCollapsed,
  panelsForRail,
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
});

describe('DockModel rail + lock P3-25', () => {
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
});
