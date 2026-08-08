/**
 * Paint snapshot store — P3-26 adversarial.
 */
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

beforeEach(() => {
  clearPaintSnapshots();
});

describe('paintSnapshots P3-26', () => {
  it('pins and lists without putting bytes in meta shape for React', () => {
    const meta = pinPaintSnapshot('A', new Uint8Array([1, 2, 3]), 1000);
    expect(meta.byteLength).toBe(3);
    expect(listPaintSnapshots()).toHaveLength(1);
    expect(getPaintSnapshotBytes(meta.id)).toEqual(new Uint8Array([1, 2, 3]));
  });

  it('soft-caps at 12 pins (memory budget)', () => {
    for (let i = 0; i < 15; i++) {
      pinPaintSnapshot(`S${i}`, new Uint8Array([i]), 1000 + i);
    }
    expect(paintSnapshotCount()).toBe(12);
    const labels = listPaintSnapshots().map((m) => m.label);
    expect(labels[0]).toBe('S3');
    expect(labels[labels.length - 1]).toBe('S14');
  });

  it('unpin removes bytes', () => {
    const m = pinPaintSnapshot('X', new Uint8Array([9]), 1);
    expect(unpinPaintSnapshot(m.id)).toBe(true);
    expect(getPaintSnapshotBytes(m.id)).toBeNull();
    expect(paintSnapshotCount()).toBe(0);
  });

  it('formatSnapshotSize adversarial boundaries', () => {
    expect(formatSnapshotSize(500)).toMatch(/B/);
    expect(formatSnapshotSize(2048)).toMatch(/KB/);
    expect(formatSnapshotSize(2 * 1024 * 1024)).toMatch(/MB/);
  });
});
