import { describe, expect, it } from 'vitest';

import {
  applyWorkspace,
  BUILTIN_WORKSPACES,
  DEFAULT_DOCK,
  ensureBuiltinWorkspaces,
  findWorkspace,
  resetToBuiltinWorkspace,
  type DockModel,
} from '../src/app/docking/DockModel.js';

describe('builtin workspaces P3-25', () => {
  it('DEFAULT_DOCK includes Essentials Painting Typography Photography', () => {
    const names = DEFAULT_DOCK.workspaces.map((w) => w.name);
    expect(names).toContain('Essentials (Default)');
    expect(names).toContain('Painting');
    expect(names).toContain('Typography');
    expect(names).toContain('Photography');
    expect(BUILTIN_WORKSPACES).toHaveLength(4);
  });

  it('ensureBuiltinWorkspaces is idempotent and fills missing', () => {
    const empty: DockModel = {
      panels: DEFAULT_DOCK.panels,
      workspaces: [],
      activeWorkspaceId: null,
    };
    const once = ensureBuiltinWorkspaces(empty);
    expect(once.workspaces).toHaveLength(4);
    const twice = ensureBuiltinWorkspaces(once);
    expect(twice.workspaces).toHaveLength(4);
  });

  it('apply Painting collapses non-painting panels', () => {
    const m = applyWorkspace(DEFAULT_DOCK, 'ws-builtin-painting');
    const layers = m.panels.find((p) => p.id === 'layers');
    const type = m.panels.find((p) => p.id === 'type');
    expect(layers?.collapsed).toBe(false);
    expect(type?.collapsed).toBe(true);
    expect(m.activeWorkspaceId).toBe('ws-builtin-painting');
  });

  it('findWorkspace by name', () => {
    expect(findWorkspace(DEFAULT_DOCK, 'painting')?.id).toBe(
      'ws-builtin-painting',
    );
  });

  it('resetToBuiltinWorkspace', () => {
    const painted = applyWorkspace(DEFAULT_DOCK, 'ws-builtin-painting');
    const reset = resetToBuiltinWorkspace(painted);
    expect(reset.activeWorkspaceId).toBe('ws-builtin-essentials');
  });
});
