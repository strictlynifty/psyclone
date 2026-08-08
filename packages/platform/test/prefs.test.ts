import { describe, expect, it } from 'vitest';

import { DEFAULT_PREFS, PrefsStore, validatePrefs } from '../src/index.js';

describe('prefs P2-05', () => {
  it('defaults validate', () => {
    expect(validatePrefs(DEFAULT_PREFS).schemaVersion).toBe(1);
  });

  it('clamps uiScale', () => {
    expect(validatePrefs({ schemaVersion: 1, uiScale: 99 }).uiScale).toBe(2);
  });

  it('store round-trips JSON', () => {
    const s = new PrefsStore('user');
    s.set({ theme: 'dark' });
    const s2 = PrefsStore.fromJSON('user', s.toJSON());
    expect(s2.get().theme).toBe('dark');
  });

  it('validates brightness and historyStates', () => {
    const p = validatePrefs({
      schemaVersion: 1,
      brightness: 'lightest',
      historyStates: 200,
    });
    expect(p.brightness).toBe('lightest');
    expect(p.theme).toBe('light');
    expect(p.historyStates).toBe(200);
    expect(validatePrefs({ schemaVersion: 1, historyStates: 9999 }).historyStates).toBe(
      1000,
    );
  });

  it('validates density tiers', () => {
    expect(validatePrefs({ schemaVersion: 1, density: 'compact' }).density).toBe(
      'compact',
    );
    expect(validatePrefs({ schemaVersion: 1, density: 'nope' }).density).toBe(
      'default',
    );
    expect(DEFAULT_PREFS.density).toBe('default');
  });
});