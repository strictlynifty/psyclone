/**
 * Ruler tick math — View ▸ Rulers (`02` §6.4). Pure; no DOM.
 * Ticks are in CSS px along the ruler edge, labeled in document px.
 */

export const RULER_SIZE_PX = 18;

export interface RulerTick {
  /** Offset along the ruler (CSS px from ruler start). */
  readonly pos: number;
  /** Document coordinate at this tick. */
  readonly doc: number;
  readonly major: boolean;
}

/**
 * Choose a “nice” document step so major ticks land roughly every 50–80 CSS px.
 */
export function niceDocStep(cssPerDoc: number): number {
  if (cssPerDoc <= 0 || !Number.isFinite(cssPerDoc)) return 100;
  const targetCss = 60;
  const raw = targetCss / cssPerDoc;
  const pow = Math.pow(10, Math.floor(Math.log10(Math.max(raw, 1e-9))));
  const n = raw / pow;
  let nice: number;
  if (n <= 1) nice = 1;
  else if (n <= 2) nice = 2;
  else if (n <= 5) nice = 5;
  else nice = 10;
  return nice * pow;
}

/**
 * Build ticks for one axis.
 * @param cssPerDoc scale: CSS pixels per document pixel (already includes zoom)
 * @param originCss where doc 0 maps on the ruler (CSS)
 * @param lengthCss ruler length
 * @param docMax document size (for clamping labels)
 */
export function buildRulerTicks(
  cssPerDoc: number,
  originCss: number,
  lengthCss: number,
  docMax: number,
): RulerTick[] {
  if (cssPerDoc <= 0 || lengthCss < 1) return [];
  const step = niceDocStep(cssPerDoc);
  const minor = step / 5;
  // First doc unit that might appear near the left of the ruler.
  const docAt0 = -originCss / cssPerDoc;
  const start = Math.floor(docAt0 / minor) * minor;
  const end = docAt0 + lengthCss / cssPerDoc + step;
  const out: RulerTick[] = [];
  for (let d = start; d <= end; d += minor) {
    const pos = originCss + d * cssPerDoc;
    if (pos < -1 || pos > lengthCss + 1) continue;
    const major = Math.abs(d / step - Math.round(d / step)) < 1e-6;
    if (d < -0.5 || d > docMax + 0.5) continue;
    out.push({
      pos,
      doc: Math.round(d),
      major,
    });
  }
  return out;
}
