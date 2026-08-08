/**
 * Native menu template — wires live command ids (not notYet stubs).
 */
import { describe, expect, it, vi } from 'vitest';

// Electron Menu is not available in vitest node env — unit-test the command lists
// and pure enablement policy helpers instead of building a real Menu.
import {
  MENU_COMMANDS,
  MENU_DOC_COMMANDS,
} from '../src/main/menu/buildMenu.js';

describe('native menu command map (C03)', () => {
  it('exports shell-owned command ids', () => {
    expect(MENU_COMMANDS.showAbout).toBe('ShowAbout');
    expect(MENU_COMMANDS.togglePerfHud).toBe('TogglePerformanceHud');
    expect(MENU_COMMANDS.quitApp).toBe('QuitApp');
  });

  it('lists dotted registry ids for document menus', () => {
    expect(MENU_DOC_COMMANDS).toContain('file.new');
    expect(MENU_DOC_COMMANDS).toContain('edit.copy');
    expect(MENU_DOC_COMMANDS).toContain('image.canvasSize');
    expect(MENU_DOC_COMMANDS).toContain('layer.stampVisible');
    expect(MENU_DOC_COMMANDS).toContain('select.inverse');
    expect(MENU_DOC_COMMANDS).toContain('view.fit');
    // P6 Automate + export matrix on native menu
    expect(MENU_DOC_COMMANDS).toContain('file.batch');
    expect(MENU_DOC_COMMANDS).toContain('file.variables');
    expect(MENU_DOC_COMMANDS).toContain('file.exportSvg');
    expect(MENU_DOC_COMMANDS).toContain('file.exportHdr');
    expect(MENU_DOC_COMMANDS).toContain('window.actions');
    expect(MENU_DOC_COMMANDS).toContain('window.artboards');
    expect(MENU_DOC_COMMANDS).toContain('window.comps');
    expect(MENU_DOC_COMMANDS).toContain('view.proofColors');
    expect(MENU_DOC_COMMANDS).toContain('filter.liquify');
    expect(MENU_DOC_COMMANDS).toContain('file.openRecent');
    expect(MENU_DOC_COMMANDS).toContain('file.runScript');
    expect(MENU_DOC_COMMANDS).toContain('image.mode16Bits');
    expect(MENU_DOC_COMMANDS).toContain('select.feather');
    expect(MENU_DOC_COMMANDS).toContain('layer.newGroup');
    expect(MENU_DOC_COMMANDS).toContain('image.convertToSrgb');
    expect(MENU_DOC_COMMANDS).toContain('file.exportPsd');
    expect(MENU_DOC_COMMANDS).toContain('layer.newSolidFill');
    expect(MENU_DOC_COMMANDS).toContain('select.saveSelection');
    expect(MENU_DOC_COMMANDS).toContain('window.preferences');
    expect(MENU_DOC_COMMANDS).toContain('help.humanRequired');
    expect(MENU_DOC_COMMANDS).toContain('edit.commandPalette');
    // No legacy disabled-only stubs left as the only path.
    expect(MENU_DOC_COMMANDS.length).toBeGreaterThanOrEqual(75);
  });

  it('doc list has unique ids', () => {
    const set = new Set(MENU_DOC_COMMANDS);
    expect(set.size).toBe(MENU_DOC_COMMANDS.length);
  });
});

// Silence unused import if tree-shaken differently.
void vi;
