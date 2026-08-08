/**
 * Type on path — **P3-18** plan (geometry handoff; full glyph-along-path is deeper).
 * Pure structure: sample baseline points along a polyline for type placement.
 */

export type TypeOnPathPlan = {
  readonly ok: boolean;
  readonly samples: readonly { x: number; y: number; angleDeg: number }[];
  readonly reason?: string;
};

/**
 * Sample `count` baseline positions along flat coords `[x0,y0,…]`.
 * Angles are degrees of the local segment tangent.
 */
export function planTypeOnPath(
  coords: readonly number[],
  count: number,
): TypeOnPathPlan {
  if (coords.length < 4 || coords.length % 2 !== 0) {
    return { ok: false, samples: [], reason: 'need a path with ≥2 points' };
  }
  if (count < 1) {
    return { ok: false, samples: [], reason: 'count < 1' };
  }
  // Build segment lengths
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i < coords.length; i += 2) {
    pts.push({ x: coords[i]!, y: coords[i + 1]! });
  }
  const seglen: number[] = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const dx = pts[i + 1]!.x - pts[i]!.x;
    const dy = pts[i + 1]!.y - pts[i]!.y;
    const L = Math.hypot(dx, dy);
    seglen.push(L);
    total += L;
  }
  if (total < 1e-6) {
    return { ok: false, samples: [], reason: 'path has zero length' };
  }
  const samples: { x: number; y: number; angleDeg: number }[] = [];
  for (let k = 0; k < count; k++) {
    const t = count === 1 ? 0 : k / (count - 1);
    let dist = t * total;
    let si = 0;
    while (si < seglen.length - 1 && dist > seglen[si]!) {
      dist -= seglen[si]!;
      si += 1;
    }
    const L = seglen[si]! || 1;
    const u = dist / L;
    const a = pts[si]!;
    const b = pts[si + 1]!;
    const x = a.x + (b.x - a.x) * u;
    const y = a.y + (b.y - a.y) * u;
    const angleDeg = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    samples.push({ x, y, angleDeg });
  }
  return { ok: true, samples };
}
