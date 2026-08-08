import { describe, expect, it } from 'vitest';

import {
  applyWorkspace,
  captureWorkspace,
  DEFAULT_DOCK,
  deleteWorkspace,
  deserializeDock,
  findWorkspace,
  listWorkspacesNewestFirst,
  movePanel,
  panelsInZone,
  renameWorkspace,
  serializeDock,
  setPanelCollapsed,
} from '../src/app/docking/DockModel.js';

describe('DockModel P3-25', () => {
  it('moves a panel to float and back', () => {
    let m = DEFAULT_DOCK;
    m = movePanel(m, 'layers', 'float', 0);
    const layers = m.panels.find((p) => p.id === 'layers');
    expect(layers?.zone).toBe('float');
    expect(layers?.floatX).toBeDefined();
    m = movePanel(m, 'layers', 'right', 0);
    expect(m.panels.find((p) => p.id === 'layers')?.zone).toBe('right');
  });

  it('captures and applies a workspace', () => {
    let m = DEFAULT_DOCK;
    m = movePanel(m, 'type', 'left', 0);
    m = captureWorkspace(m, 'ws1', 'Editing', 1_700_000_000_000);
    expect(m.workspaces).toHaveLength(1);
    m = movePanel(m, 'type', 'right', 9);
    m = applyWorkspace(m, 'ws1');
    expect(m.panels.find((p) => p.id === 'type')?.zone).toBe('left');
    expect(m.activeWorkspaceId).toBe('ws1');
  });

  it('lists right-zone panels in order', () => {
    const right = panelsInZone(DEFAULT_DOCK, 'right');
    expect(right.length).toBeGreaterThanOrEqual(4);
    expect(right[0]?.order).toBeLessThanOrEqual(right[1]?.order ?? 99);
  });

  it('serializes round-trip', () => {
    const json = serializeDock(DEFAULT_DOCK);
    const back = deserializeDock(json);
    expect(back?.panels.length).toBe(DEFAULT_DOCK.panels.length);
  });

  it('collapses a panel out of zone listing', () => {
    let m = setPanelCollapsed(DEFAULT_DOCK, 'channels', true);
    expect(panelsInZone(m, 'right').some((p) => p.id === 'channels')).toBe(
      false,
    );
  });

  it('capture options can re-dock floats', () => {
    let m = movePanel(DEFAULT_DOCK, 'layers', 'float', 0);
    m = captureWorkspace(m, 'ws-d', 'Docked only', 100, {
      includeFloating: false,
    });
    const captured = m.workspaces.find((w) => w.id === 'ws-d');
    expect(captured?.panels.find((p) => p.id === 'layers')?.zone).toBe('right');
  });

  it('delete and rename workspaces', () => {
    let m = captureWorkspace(DEFAULT_DOCK, 'a', 'A', 1);
    m = captureWorkspace(m, 'b', 'B', 2);
    m = renameWorkspace(m, 'a', 'Alpha');
    expect(m.workspaces.find((w) => w.id === 'a')?.name).toBe('Alpha');
    const newest = listWorkspacesNewestFirst(m);
    expect(newest[0]?.id).toBe('b');
    m = deleteWorkspace(m, 'b');
    expect(m.workspaces).toHaveLength(1);
    expect(m.activeWorkspaceId).toBeNull();
  });

  it('findWorkspace matches id, exact name, or substring', () => {
    let m = captureWorkspace(DEFAULT_DOCK, 'ws-paint', 'Painting', 1);
    m = captureWorkspace(m, 'ws-type', 'Typography', 2);
    expect(findWorkspace(m, 'ws-paint')?.name).toBe('Painting');
    expect(findWorkspace(m, 'typography')?.id).toBe('ws-type');
    expect(findWorkspace(m, 'paint')?.id).toBe('ws-paint');
    expect(findWorkspace(m, 'zzz')).toBeNull();
  });
});
