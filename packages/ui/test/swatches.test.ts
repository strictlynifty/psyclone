import { describe, expect, it } from 'vitest';

import {
  addSwatch,
  DEFAULT_SWATCHES,
  loadSwatches,
  normalizeHex,
  removeSwatch,
  resetSwatches,
  saveSwatches,
} from '../src/color/swatches.js';

function mem(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => (m.has(k) ? m.get(k)! : null),
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => {
      m.delete(k);
    },
    setItem: (k, v) => {
      m.set(k, v);
    },
  };
}

describe('swatches', () => {
  it('normalizeHex', () => {
    expect(normalizeHex('#AbCdEf')).toBe('#abcdef');
    expect(normalizeHex('ff0000')).toBe('#ff0000');
    expect(normalizeHex('bad')).toBeNull();
  });

  it('add/remove/dedupe', () => {
    let s = resetSwatches();
    s = addSwatch('#00cae3', s)!;
    expect(s[0]).toBe('#00cae3');
    s = addSwatch('#00cae3', s)!;
    expect(s.filter((x) => x === '#00cae3')).toHaveLength(1);
    s = removeSwatch('#00cae3', s);
    expect(s.includes('#00cae3')).toBe(false);
  });

  it('persist round-trip', () => {
    const storage = mem();
    saveSwatches(['#111111', '#222222'], storage);
    expect(loadSwatches(storage)).toEqual(['#111111', '#222222']);
  });

  it('defaults when empty storage', () => {
    expect(loadSwatches(mem())[0]).toBe(DEFAULT_SWATCHES[0]);
  });
});
