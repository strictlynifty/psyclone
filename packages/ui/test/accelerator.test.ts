/**
 * Accelerator parsing + browser keydown dispatch.
 *
 * Covers item 7 of the release-prep brief: `Ctrl+Shift+S` (Save As) must
 * fire in the browser, the generic dispatcher routes every registered
 * accelerator to its command, and parsing is tolerant of common variants.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  asCommandId,
  registerCommand,
  resetCommandRegistry,
} from '@psyclone/ui-state';

import {
  formatAccelerator,
  matchesAccelerator,
  parseAccelerator,
} from '../src/keymap/accelerator.js';
import { findMatchingCommand } from '../src/keymap/useAcceleratorDispatcher.js';

beforeEach(() => {
  resetCommandRegistry();
});

afterEach(() => {
  resetCommandRegistry();
});

describe('parseAccelerator', () => {
  it('parses CmdOrCtrl+Shift+S as ctrl+meta (platform-folded) shift s', () => {
    const p = parseAccelerator('CmdOrCtrl+Shift+S');
    expect(p).not.toBeNull();
    expect(p?.ctrl).toBe(true);
    expect(p?.meta).toBe(true);
    expect(p?.shift).toBe(true);
    expect(p?.alt).toBe(false);
    expect(p?.key).toBe('s');
  });

  it('parses CommandOrControl as an alias of CmdOrCtrl', () => {
    expect(parseAccelerator('CommandOrControl+O')).toEqual(
      parseAccelerator('CmdOrCtrl+O'),
    );
  });

  it('parses function keys preserving case', () => {
    expect(parseAccelerator('F12')?.key).toBe('F12');
    expect(parseAccelerator('Alt+F10')?.alt).toBe(true);
    expect(parseAccelerator('Alt+F10')?.key).toBe('F10');
  });

  it('rejects garbage', () => {
    expect(parseAccelerator('')).toBeNull();
    expect(parseAccelerator('Ctrl')).toBeNull(); // no key
    expect(parseAccelerator('A+B')).toBeNull(); // two keys
  });
});

describe('matchesAccelerator', () => {
  const ev = (partial: Partial<KeyboardEvent>): Pick<
    KeyboardEvent,
    'key' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'
  > => ({
    key: partial.key ?? '',
    ctrlKey: partial.ctrlKey ?? false,
    altKey: partial.altKey ?? false,
    shiftKey: partial.shiftKey ?? false,
    metaKey: partial.metaKey ?? false,
  });

  it('matches Ctrl+Shift+S on Windows (ctrl, no meta)', () => {
    expect(
      matchesAccelerator(
        ev({ key: 'S', ctrlKey: true, shiftKey: true }),
        'CmdOrCtrl+Shift+S',
      ),
    ).toBe(true);
  });

  it('matches ⌘⇧S on macOS (meta, no ctrl)', () => {
    expect(
      matchesAccelerator(
        ev({ key: 'S', metaKey: true, shiftKey: true }),
        'CmdOrCtrl+Shift+S',
      ),
    ).toBe(true);
  });

  it('does not match Ctrl+S against Ctrl+Shift+S', () => {
    expect(
      matchesAccelerator(
        ev({ key: 's', ctrlKey: true }),
        'CmdOrCtrl+Shift+S',
      ),
    ).toBe(false);
  });

  it('does not match Ctrl+Shift+S against Ctrl+S (subset safety)', () => {
    expect(
      matchesAccelerator(
        ev({ key: 'S', ctrlKey: true, shiftKey: true }),
        'CmdOrCtrl+S',
      ),
    ).toBe(false);
  });

  it('matches the letter case-insensitively', () => {
    expect(matchesAccelerator(ev({ key: 'z', ctrlKey: true }), 'CmdOrCtrl+Z')).toBe(
      true,
    );
    expect(matchesAccelerator(ev({ key: 'Z', ctrlKey: true }), 'CmdOrCtrl+Z')).toBe(
      true,
    );
  });
});

describe('formatAccelerator', () => {
  it('uses symbols on mac and words elsewhere', () => {
    expect(formatAccelerator('CmdOrCtrl+Shift+S', false)).toBe('Ctrl+Shift+S');
    expect(formatAccelerator('CmdOrCtrl+Shift+S', true)).toBe('⌘⇧S');
  });
});

describe('findMatchingCommand', () => {
  it('finds file.saveAs for Ctrl+Shift+S', () => {
    const run = vi.fn();
    registerCommand({
      id: asCommandId('file.saveAs'),
      label: 'Save As…',
      menuPath: ['File'],
      accelerator: 'CmdOrCtrl+Shift+S',
      isEnabled: () => true,
      run,
    });
    registerCommand({
      id: asCommandId('file.save'),
      label: 'Save',
      menuPath: ['File'],
      accelerator: 'CmdOrCtrl+S',
      isEnabled: () => true,
      run: vi.fn(),
    });
    const m = findMatchingCommand({
      key: 'S',
      ctrlKey: true,
      altKey: false,
      shiftKey: true,
      metaKey: false,
    });
    expect(m?.id).toBe(asCommandId('file.saveAs'));
  });

  it('returns null when no command matches', () => {
    registerCommand({
      id: asCommandId('file.save'),
      label: 'Save',
      menuPath: ['File'],
      accelerator: 'CmdOrCtrl+S',
      isEnabled: () => true,
      run: vi.fn(),
    });
    expect(
      findMatchingCommand({
        key: 'q',
        ctrlKey: false,
        altKey: false,
        shiftKey: false,
        metaKey: false,
      }),
    ).toBeNull();
  });
});
