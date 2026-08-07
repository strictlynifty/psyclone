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
});