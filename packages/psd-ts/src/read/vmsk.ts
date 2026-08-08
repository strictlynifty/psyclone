/**
 * Minimal vmsk / vsms path block codec — **P3-28** partial.
 * Photoshop path records: 8-byte header + N × 26-byte records.
 * We only encode/decode closed rect paths for round-trip structure tests.
 */

export type VmskRect = {
  readonly top: number;
  readonly left: number;
  readonly bottom: number;
  readonly right: number;
};

function pushPathRecord(records: number[], type: number, y: number, x: number): void {
  // 26-byte path record: type u16 BE + y/x int32 BE (document * 256 stand-in).
  const buf = new Array(26).fill(0) as number[];
  buf[0] = (type >> 8) & 0xff;
  buf[1] = type & 0xff;
  const yi = Math.round(y * 256) | 0;
  const xi = Math.round(x * 256) | 0;
  buf[2] = (yi >> 24) & 0xff;
  buf[3] = (yi >> 16) & 0xff;
  buf[4] = (yi >> 8) & 0xff;
  buf[5] = yi & 0xff;
  buf[6] = (xi >> 24) & 0xff;
  buf[7] = (xi >> 16) & 0xff;
  buf[8] = (xi >> 8) & 0xff;
  buf[9] = xi & 0xff;
  records.push(...buf);
}

function packVmskBody(records: number[], future = 1): Uint8Array {
  const body = new Uint8Array(4 + records.length);
  body[0] = (future >> 8) & 0xff;
  body[1] = future & 0xff;
  body[2] = 0;
  body[3] = 0;
  body.set(records, 4);
  return body;
}

/** Build a vmsk payload for a closed rectangle (4 knot records + close). */
export function encodeVmskRect(rect: VmskRect, future = 1): Uint8Array {
  const records: number[] = [];
  // Subpath length record: type 0, knotted count in y field as fixed
  pushPathRecord(records, 0, 4, 0); // 4 knots closed
  const corners: [number, number][] = [
    [rect.left, rect.top],
    [rect.right, rect.top],
    [rect.right, rect.bottom],
    [rect.left, rect.bottom],
  ];
  for (const [x, y] of corners) {
    pushPathRecord(records, 1, y, x); // linked corner
  }
  return packVmskBody(records, future);
}

/**
 * Encode a closed polyline as vmsk (**P3-28**).
 * `coords` is flat `[x0,y0,x1,y1,…]` in document space (≥3 points).
 */
export function encodeVmskPolyline(
  coords: readonly number[],
  future = 1,
): Uint8Array | null {
  if (coords.length < 6 || coords.length % 2 !== 0) return null;
  const n = coords.length / 2;
  if (n > 32_000) return null;
  const records: number[] = [];
  pushPathRecord(records, 0, n, 0);
  for (let i = 0; i < n; i++) {
    const x = coords[i * 2]!;
    const y = coords[i * 2 + 1]!;
    pushPathRecord(records, 1, y, x);
  }
  return packVmskBody(records, future);
}

/** AABB of a flat polyline (for mask ROI / shape bounds). */
export function polylineBounds(
  coords: readonly number[],
): VmskRect | null {
  if (coords.length < 2) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < coords.length; i += 2) {
    const x = coords[i]!;
    const y = coords[i + 1]!;
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  if (!Number.isFinite(minX)) return null;
  return { top: minY, left: minX, bottom: maxY, right: maxX };
}

/** Count 26-byte records after 4-byte header (matches tier3 pathRecordCount shape). */
export function vmskRecordCount(raw: Uint8Array): number | null {
  if (raw.byteLength < 4) return null;
  const body = raw.byteLength - 4;
  if (body % 26 !== 0) {
    // Also accept 8-byte header style from tier3
    if (raw.byteLength >= 8) {
      const b2 = raw.byteLength - 8;
      if (b2 % 26 === 0) return Math.floor(b2 / 26);
    }
    return Math.floor(body / 26);
  }
  return body / 26;
}

/** Adversarial: encode then count must be ≥ 5 (length + 4 knots). */
export function vmskRoundTripOk(rect: VmskRect): boolean {
  const raw = encodeVmskRect(rect);
  const n = vmskRecordCount(raw);
  return n !== null && n >= 5;
}

/**
 * Axis-aligned bounds from any vmsk body that has ≥4 knot records with integer coords.
 * Used for ingest → selection/mask ROI hints (**P3-28**).
 */
export function vmskAxisBounds(raw: Uint8Array): VmskRect | null {
  if (raw.byteLength < 4 + 26) return null;
  let header = 4;
  if ((raw.byteLength - 8) % 26 === 0 && raw.byteLength >= 8 + 26) {
    // Prefer 8-byte Photoshop header when it aligns.
    header = 8;
  }
  const body = raw.byteLength - header;
  const nRec = Math.floor(body / 26);
  if (nRec < 1) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let knots = 0;
  for (let i = 0; i < nRec; i++) {
    const base = header + i * 26;
    const type = ((raw[base]! << 8) | raw[base + 1]!) & 0xffff;
    // Knot types: 1 closed linked, 2 closed unlinked, 4 open linked, 5 open unlinked (common).
    if (type !== 1 && type !== 2 && type !== 4 && type !== 5) continue;
    const y =
      ((raw[base + 2]! << 24) |
        (raw[base + 3]! << 16) |
        (raw[base + 4]! << 8) |
        raw[base + 5]!) |
      0;
    const x =
      ((raw[base + 6]! << 24) |
        (raw[base + 7]! << 16) |
        (raw[base + 8]! << 8) |
        raw[base + 9]!) |
      0;
    const yf = y / 256;
    const xf = x / 256;
    minX = Math.min(minX, xf);
    minY = Math.min(minY, yf);
    maxX = Math.max(maxX, xf);
    maxY = Math.max(maxY, yf);
    knots += 1;
  }
  if (knots < 2 || !Number.isFinite(minX)) return null;
  return { top: minY, left: minX, bottom: maxY, right: maxX };
}

/**
 * Decode a rect-style vmsk produced by `encodeVmskRect` (test/round-trip helper).
 * Returns null when layout is not our simplified encoder shape.
 */
export function decodeVmskRect(raw: Uint8Array): VmskRect | null {
  if (raw.byteLength < 4 + 26 * 5) return null;
  const header = 4;
  // Skip length record (first 26 bytes); read 4 knot records.
  const readFixed = (recOff: number, field: 0 | 1): number => {
    // field 0 = y (bytes 2..5), field 1 = x (bytes 6..9) as int32 BE / 256
    const base = header + recOff * 26 + 2 + field * 4;
    if (base + 4 > raw.byteLength) return 0;
    const v =
      ((raw[base]! << 24) |
        (raw[base + 1]! << 16) |
        (raw[base + 2]! << 8) |
        raw[base + 3]!) |
      0;
    return v / 256;
  };
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 1; i <= 4; i++) {
    ys.push(readFixed(i, 0));
    xs.push(readFixed(i, 1));
  }
  if (xs.length !== 4) return null;
  return {
    top: Math.min(...ys),
    left: Math.min(...xs),
    bottom: Math.max(...ys),
    right: Math.max(...xs),
  };
}
