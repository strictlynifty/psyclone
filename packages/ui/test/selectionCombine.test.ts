import { describe, expect, it } from 'vitest';

import { combineModeFromModifiers } from '../src/layers/selectionCombine.js';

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
