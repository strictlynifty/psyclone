import { describe, expect, it } from 'vitest';

import { DEFAULT_PREFS } from '@psyclone/platform';

import {
  chromeAttrsFromPrefs,
  clampHistoryStates,
  rowHeightForDensity,
  themeFromBrightness,
} from '../src/prefs/applyChromePrefs.js';

describe('applyChromePrefs', () => {
  it('maps brightness rungs to theme', () => {
    expect(themeFromBrightness('darkest')).toBe('dark');
    expect(themeFromBrightness('dark')).toBe('dark');
    expect(themeFromBrightness('light')).toBe('light');
    expect(themeFromBrightness('lightest')).toBe('light');
  });

  it('chromeAttrsFromPrefs includes scale and density', () => {
    const a = chromeAttrsFromPrefs({
      ...DEFAULT_PREFS,
      brightness: 'lightest',
      uiScale: 1.25,
      density: 'comfortable',
    });
    expect(a.theme).toBe('light');
    expect(a.brightness).toBe('lightest');
    expect(a.uiScale).toBe('1.25');
    expect(a.density).toBe('comfortable');
    expect(a.rowHeightPx).toBe(28);
  });

  it('clampHistoryStates bounds', () => {
    expect(clampHistoryStates(50)).toBe(50);
    expect(clampHistoryStates(1)).toBe(5);
    expect(clampHistoryStates(9999)).toBe(1000);
    expect(clampHistoryStates(Number.NaN)).toBe(50);
  });

  it('rowHeightForDensity matches 02 §12.3', () => {
    expect(rowHeightForDensity('compact')).toBe(20);
    expect(rowHeightForDensity('default')).toBe(24);
    expect(rowHeightForDensity('comfortable')).toBe(28);
  });
});
