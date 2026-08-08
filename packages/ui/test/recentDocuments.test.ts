import { describe, expect, it } from 'vitest';

import {
  clearRecent,
  loadRecent,
  pushRecent,
  saveRecent,
  type RecentDocumentEntry,
} from '../src/file/recentDocuments.js';

function memStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear() {
      m.clear();
    },
    getItem(k: string) {
      return m.has(k) ? m.get(k)! : null;
    },
    key(i: number) {
      return [...m.keys()][i] ?? null;
    },
    removeItem(k: string) {
      m.delete(k);
    },
    setItem(k: string, v: string) {
      m.set(k, v);
    },
  };
}

describe('recentDocuments', () => {
  it('pushRecent dedupes by title+format and caps', () => {
    const s = memStorage();
    pushRecent({ title: 'A.psd', format: 'psd', width: 10, height: 10 }, s);
    pushRecent({ title: 'B.png', format: 'png', width: 20, height: 20 }, s);
    pushRecent({ title: 'A.psd', format: 'psd', width: 11, height: 11 }, s);
    const list = loadRecent(s);
    expect(list).toHaveLength(2);
    expect(list[0]!.title).toBe('A.psd');
    expect(list[0]!.width).toBe(11);
    expect(list[1]!.title).toBe('B.png');
  });

  it('clearRecent empties', () => {
    const s = memStorage();
    pushRecent({ title: 'X', format: 'psd', width: 1, height: 1 }, s);
    clearRecent(s);
    expect(loadRecent(s)).toEqual([]);
  });

  it('adversarial: corrupt JSON → empty', () => {
    const s = memStorage();
    s.setItem('psy.recent.v1', '{not json');
    expect(loadRecent(s)).toEqual([]);
    saveRecent(
      [
        {
          id: '1',
          title: 'ok',
          format: 'psd',
          width: 1,
          height: 1,
          openedAt: 1,
        } satisfies RecentDocumentEntry,
      ],
      s,
    );
    expect(loadRecent(s)).toHaveLength(1);
  });
});
