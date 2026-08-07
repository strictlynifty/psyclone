/**
 * Multi-layer distribute math — **P1-25** align cluster.
 * Pure helpers for unit tests (no React).
 */

export type LayerCenter = {
  readonly id: string;
  readonly cx: number;
  readonly cy: number;
};

/**
 * Compute translation deltas to distribute centers evenly between first and last
 * along the given axis. First/last stay fixed.
 */
export function distributeCenterDeltas(
  items: readonly LayerCenter[],
  axis: 'h' | 'v',
): Array<{ id: string; dx: number; dy: number }> {
  if (items.length < 3) return [];
  const sorted = [...items].sort((a, b) =>
    axis === 'h' ? a.cx - b.cx : a.cy - b.cy,
  );
  const first = sorted[0]!;
  const last = sorted[sorted.length - 1]!;
  const span = axis === 'h' ? last.cx - first.cx : last.cy - first.cy;
  const out: Array<{ id: string; dx: number; dy: number }> = [];
  for (let i = 1; i < sorted.length - 1; i++) {
    const e = sorted[i]!;
    const target =
      axis === 'h'
        ? first.cx + (span * i) / (sorted.length - 1)
        : first.cy + (span * i) / (sorted.length - 1);
    if (axis === 'h') {
      out.push({ id: e.id, dx: Math.round(target - e.cx), dy: 0 });
    } else {
      out.push({ id: e.id, dx: 0, dy: Math.round(target - e.cy) });
    }
  }
  return out.filter((d) => d.dx !== 0 || d.dy !== 0);
}
