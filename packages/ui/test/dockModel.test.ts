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
  redockPanel,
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
    let m = { ...DEFAULT_DOCK, workspaces: [] as typeof DEFAULT_DOCK.workspaces };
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

  it('painting workspace puts cloneSource on left dock', () => {
    const paint = DEFAULT_DOCK.workspaces.find((w) => w.id === 'ws-builtin-painting');
    expect(paint).toBeDefined();
    const clone = paint!.panels.find((p) => p.id === 'cloneSource');
    expect(clone?.zone).toBe('left');
    expect(clone?.collapsed).toBe(false);
  });

  it('redockPanel targets left and bottom', () => {
    let m = movePanel(DEFAULT_DOCK, 'info', 'float', 0);
    m = redockPanel(m, 'info', 'left');
    expect(m.panels.find((p) => p.id === 'info')?.zone).toBe('left');
    m = redockPanel(m, 'info', 'bottom');
    expect(m.panels.find((p) => p.id === 'info')?.zone).toBe('bottom');
    expect(panelsInZone(m, 'bottom').some((p) => p.id === 'info')).toBe(true);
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
    let m = { ...DEFAULT_DOCK, workspaces: [] as typeof DEFAULT_DOCK.workspaces };
    m = captureWorkspace(m, 'a', 'A', 1);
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
    let m = { ...DEFAULT_DOCK, workspaces: [] as typeof DEFAULT_DOCK.workspaces };
    m = captureWorkspace(m, 'ws-paint', 'Painting Custom', 1);
    m = captureWorkspace(m, 'ws-type', 'Type Lab', 2);
    expect(findWorkspace(m, 'ws-paint')?.name).toBe('Painting Custom');
    expect(findWorkspace(m, 'type lab')?.id).toBe('ws-type');
    expect(findWorkspace(m, 'paint')?.id).toBe('ws-paint');
    expect(findWorkspace(m, 'zzz')).toBeNull();
  });
});
