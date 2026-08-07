import { describe, expect, it, beforeEach } from 'vitest';

import {
  clearPaintSnapshots,
  formatSnapshotSize,
  getPaintSnapshotBytes,
  listPaintSnapshots,
  paintSnapshotCount,
  pinPaintSnapshot,
  unpinPaintSnapshot,
} from '../src/history/paintSnapshots.js';

describe('paintSnapshots P3-26', () => {
  beforeEach(() => {
    clearPaintSnapshots();
  });

  it('pins and lists snapshots without React', () => {
    const bytes = new Uint8Array([1, 2, 3, 4, 5]);
    const meta = pinPaintSnapshot('Test', bytes, 1_700_000_000_000);
    expect(meta.label).toBe('Test');
    expect(meta.byteLength).toBe(5);
    expect(paintSnapshotCount()).toBe(1);
    expect(listPaintSnapshots()).toHaveLength(1);
    expect(getPaintSnapshotBytes(meta.id)).toEqual(bytes);
  });

  it('unpins and caps at 12', () => {
    for (let i = 0; i < 15; i++) {
      pinPaintSnapshot(`S${i}`, new Uint8Array([i]), i);
    }
    expect(paintSnapshotCount()).toBe(12);
    const first = listPaintSnapshots()[0]!;
    expect(unpinPaintSnapshot(first.id)).toBe(true);
    expect(paintSnapshotCount()).toBe(11);
  });

  it('formats sizes', () => {
    expect(formatSnapshotSize(500)).toBe('500 B');
    expect(formatSnapshotSize(2048)).toContain('KB');
  });
});
