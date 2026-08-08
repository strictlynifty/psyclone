/**
 * Guides from layer/shape bounds — **P3 / 01 §1**.
 * Pure geometry: four guides (L/R/T/B) from a DocRect.
 * Orientation matches session store: `v` | `h`.
 */

export interface DocRectLike {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface GuideSpec {
  readonly orientation: 'v' | 'h';
  readonly position: number;
}

/**
 * Build guide specs from content bounds.
 * Empty/invalid rect → empty list.
 */
export function guidesFromBounds(b: DocRectLike | null | undefined): GuideSpec[] {
  if (!b || b.width < 1 || b.height < 1) return [];
  const left = Math.round(b.x);
  const top = Math.round(b.y);
  const right = Math.round(b.x + b.width);
  const bottom = Math.round(b.y + b.height);
  return [
    { orientation: 'v', position: left },
    { orientation: 'v', position: right },
    { orientation: 'h', position: top },
    { orientation: 'h', position: bottom },
  ];
}

/** Merge new guides into existing, deduping identical orientation+position. */
export function mergeGuides(
  existing: readonly GuideSpec[],
  added: readonly GuideSpec[],
): GuideSpec[] {
  const key = (g: GuideSpec) => `${g.orientation}:${g.position}`;
  const seen = new Set(existing.map(key));
  const out = [...existing];
  for (const g of added) {
    const k = key(g);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(g);
  }
  return out;
}
