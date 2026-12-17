/**
 * `MenuBar` — renders an in-page menu bar for the web shell by reading the
 * shared `CommandRegistry`. Covers item 7 of the release-prep brief.
 */

import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  asCommandId,
  registerCommand,
  resetCommandRegistry,
  type CommandDescriptor,
} from '@psyclone/ui-state';

import { MenuBar } from '../src/app/MenuBar.js';

const mkCmd = (
  id: string,
  label: string,
  menuPath: readonly string[],
  accelerator: string | null,
  run: () => void = () => undefined,
): CommandDescriptor => ({
  id: asCommandId(id),
  label,
  menuPath,
  accelerator,
  isEnabled: () => true,
  run,
});

beforeEach(() => {
  resetCommandRegistry();
});

afterEach(() => {
  resetCommandRegistry();
});

describe('MenuBar', () => {
  it('renders registered top-level menus in canonical order', () => {
    registerCommand(mkCmd('file.save', 'Save', ['File'], 'CmdOrCtrl+S'));
    registerCommand(
      mkCmd('file.saveAs', 'Save As…', ['File'], 'CmdOrCtrl+Shift+S'),
    );
    registerCommand(mkCmd('edit.undo', 'Undo', ['Edit'], 'CmdOrCtrl+Z'));
    registerCommand(mkCmd('view.fit', 'Fit on Screen', ['View'], 'CmdOrCtrl+0'));
    render(<MenuBar />);
    const bar = screen.getByTestId('menu-bar');
    expect(bar).toBeTruthy();
    const tops = Array.from(bar.querySelectorAll('[data-testid^="menu-top-"]')).map(
      (el) => el.textContent,
    );
    // File before Edit before View, regardless of registration order.
    expect(tops).toEqual(['File', 'Edit', 'View']);
  });

  it('opens a dropdown and lists a command with its accelerator', () => {
    const run = vi.fn();
    registerCommand(mkCmd('file.saveAs', 'Save As…', ['File'], 'CmdOrCtrl+Shift+S', run));
    render(<MenuBar />);
    fireEvent.click(screen.getByTestId('menu-top-file'));
    const drop = screen.getByTestId('menu-dropdown-file');
    expect(drop).toBeTruthy();
    const item = screen.getByTestId('menu-item-file.saveAs');
    expect(item.textContent).toContain('Save As');
    // Accelerator label visible (platform-specific — accept either form).
    expect(item.textContent).toMatch(/Shift|⇧/);
    fireEvent.click(item);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('hides non-menu top levels (Tools/History)', () => {
    registerCommand(mkCmd('tool.brush', 'Brush Tool', ['Tools'], 'B'));
    registerCommand(mkCmd('history.step', 'Step', ['History'], null));
    registerCommand(mkCmd('file.open', 'Open…', ['File'], 'CmdOrCtrl+O'));
    render(<MenuBar />);
    expect(screen.queryByTestId('menu-top-tools')).toBeNull();
    expect(screen.queryByTestId('menu-top-history')).toBeNull();
    expect(screen.getByTestId('menu-top-file')).toBeTruthy();
  });

  it('accepts an explicit commands prop (does not depend on module state)', () => {
    const run = vi.fn();
    render(
      <MenuBar
        commands={[mkCmd('image.imageSize', 'Image Size…', ['Image'], null, run)]}
      />,
    );
    fireEvent.click(screen.getByTestId('menu-top-image'));
    fireEvent.click(screen.getByTestId('menu-item-image.imageSize'));
    expect(run).toHaveBeenCalledTimes(1);
  });
});
