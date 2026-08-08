import { describe, expect, it } from 'vitest';

import {
  combineModeFromModifiers,
  quickSelectModeFromModifiers,
} from '../src/layers/selectionCombine.js';

describe('combineModeFromModifiers', () => {
  it('none → new', () => {
    expect(combineModeFromModifiers(false, false)).toBe('new');
  });
  it('Shift → add', () => {
    expect(combineModeFromModifiers(true, false)).toBe('add');
  });
  it('Alt → subtract', () => {
    expect(combineModeFromModifiers(false, true)).toBe('subtract');
  });
  it('Shift+Alt → intersect', () => {
    expect(combineModeFromModifiers(true, true)).toBe('intersect');
  });
});

describe('quickSelectModeFromModifiers', () => {
  it('default is add', () => {
    expect(quickSelectModeFromModifiers(false, false)).toBe('add');
    expect(quickSelectModeFromModifiers(true, false)).toBe('add');
  });
  it('Alt subtracts', () => {
    expect(quickSelectModeFromModifiers(false, true)).toBe('subtract');
  });
  it('Shift+Alt is new', () => {
    expect(quickSelectModeFromModifiers(true, true)).toBe('new');
  });
});
