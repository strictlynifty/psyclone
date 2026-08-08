/**
 * vmsk encode/count — P3-28 partial.
 */
import { describe, expect, it } from 'vitest';

import {
  decodeVmskRect,
  encodeVmskPolyline,
  encodeVmskRect,
  polylineBounds,
  vmskAxisBounds,
  vmskRecordCount,
  vmskRoundTripOk,
} from '../src/read/vmsk.js';

describe('vmsk codec P3-28', () => {
  it('encodes rect with ≥5 path records', () => {
    const raw = encodeVmskRect({ top: 0, left: 0, bottom: 100, right: 80 });
    expect(raw.byteLength).toBeGreaterThan(4 + 26);
    const n = vmskRecordCount(raw);
    expect(n).toBeGreaterThanOrEqual(5);
    expect(vmskRoundTripOk({ top: 10, left: 10, bottom: 50, right: 50 })).toBe(
      true,
    );
  });

  it('round-trips rect corners via encode/decode', () => {
    const rect = { top: 10, left: 20, bottom: 110, right: 90 };
    const raw = encodeVmskRect(rect);
    const back = decodeVmskRect(raw);
    expect(back).not.toBeNull();
    expect(back!.top).toBeCloseTo(rect.top, 5);
    expect(back!.left).toBeCloseTo(rect.left, 5);
    expect(back!.bottom).toBeCloseTo(rect.bottom, 5);
    expect(back!.right).toBeCloseTo(rect.right, 5);
    const bounds = vmskAxisBounds(raw);
    expect(bounds).not.toBeNull();
    expect(bounds!.left).toBeCloseTo(rect.left, 5);
    expect(bounds!.right).toBeCloseTo(rect.right, 5);
  });

  it('adversarial empty buffer', () => {
    expect(vmskRecordCount(new Uint8Array(0))).toBeNull();
    expect(vmskRecordCount(new Uint8Array(3))).toBeNull();
    expect(decodeVmskRect(new Uint8Array(10))).toBeNull();
  });

  it('encodes polyline with ≥3 knots', () => {
    const coords = [0, 0, 40, 0, 40, 30, 0, 30];
    const raw = encodeVmskPolyline(coords);
    expect(raw).not.toBeNull();
    expect(vmskRecordCount(raw!)).toBeGreaterThanOrEqual(5);
    const b = polylineBounds(coords);
    expect(b?.right).toBe(40);
    expect(b?.bottom).toBe(30);
    expect(encodeVmskPolyline([0, 0])).toBeNull();
  });
});
