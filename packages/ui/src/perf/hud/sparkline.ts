/**
 * The frame-time sparkline — **P0-31**.
 *
 * Spec: [`08-Performance-and-Tech-Decisions.md` §B.4.3] Frame section ("p50 / p95 / max
 * frame time over the last 600 frames as a sparkline"), [`03` §14.2] ("Frame time (ms)
 * + a 120-frame sparkline … any frame > 33 ms").
 *
 * # Why this file imports nothing
 *
 * `03` §14.2: *"The HUD is an overlay canvas, not a React tree — it is a per-frame path
 * and Spine Rule 2 applies to it too."* This module is the drawing half of that. It
 * takes a 2D context and a number source and writes pixels; it holds no state, knows
 * nothing about the document, and cannot re-render anything.
 *
 * # No allocation in the draw path
 *
 * {@link drawSparkline} is called once per animation frame for the life of the session
 * the HUD is open. It allocates **nothing**: the sample buffer is owned and reused by
 * the caller, `fillRect` is used instead of a path so there is no `Path2D`, and the
 * colours arrive as an already-resolved {@link SparklinePalette} the caller holds. `08`
 * §B.4.1's "cheap enough to leave on permanently" applies to whatever the harness feeds,
 * and a HUD that GCs every frame measures its own garbage.
 *
 * # The colours are design tokens, resolved once
 *
 * ADR-024 and `12` §2: *"canvas overlays and DOM panels read the same token values, so a
 * selection marquee matches the panel accent by construction. That only holds if the
 * canvas reads these too — which is why they are custom properties rather than a TS
 * object"* (`packages/tokens/src/tokens.css`). A canvas cannot use `var(--psy-…)`, so the
 * palette is read out of the live computed style **once per HUD open** by
 * {@link resolveSparklinePalette} and passed in. Reading it per frame would put a forced
 * style recalculation inside the frame the HUD is measuring; hard-coding the hexes here
 * would make the HUD the one surface a theme swap does not reach.
 */

/** `03` §14.2's warning threshold: "any frame > 33 ms (Vision Phase 2)". */
export const FRAME_WARN_US = 33_000;

/** The 60 Hz budget line — `08` B.1's P3/P4/P6 budget is 16.7 ms. */
export const FRAME_BUDGET_US = 16_700;

/** `03` §14.2 asks for a **120-frame** sparkline, not the full 600-frame ring. */
export const SPARKLINE_FRAMES = 120;

/** The five `12` §2 tokens the sparkline draws with, resolved to colour strings. */
export interface SparklinePalette {
  /** `--psy-status-ok` — inside the 16.7 ms budget. */
  readonly ok: string;
  /** `--psy-status-warn` — over budget, under the 33 ms warning. */
  readonly warn: string;
  /** `--psy-status-error` — over 33 ms (`03` §14.2's threshold). */
  readonly bad: string;
  /** `--psy-border-subtle` — the baseline. */
  readonly grid: string;
  /** `--psy-accent` — the 16.7 ms budget line. */
  readonly budget: string;
}

/**
 * The token values as `packages/tokens/src/tokens.css` currently defines them.
 *
 * A **fallback**, not the source of truth: {@link resolveSparklinePalette} reads the live
 * custom properties and only falls back per key when one resolves empty — which is the
 * case in jsdom, where `getComputedStyle` does not resolve custom properties, and would
 * otherwise leave the unit tier asserting against `''`.
 */
export const DEFAULT_SPARKLINE_PALETTE: SparklinePalette = {
  ok: '#4ec27a',
  warn: '#e0a33e',
  bad: '#e05c5c',
  grid: '#35353b',
  budget: '#4d8dff',
};

/** The token name behind each palette key, so the mapping exists exactly once. */
const PALETTE_TOKENS: Readonly<Record<keyof SparklinePalette, string>> = {
  ok: '--psy-status-ok',
  warn: '--psy-status-warn',
  bad: '--psy-status-error',
  grid: '--psy-border-subtle',
  budget: '--psy-accent',
};

/**
 * Resolve the palette from the design tokens in effect on `element`.
 *
 * Called once, when the HUD is created. `element` rather than `:root` so a scoped theme
 * override (`12` §2.6's density/brightness variants set the properties on a subtree)
 * reaches the canvas the same way it reaches the DOM around it.
 */
export function resolveSparklinePalette(element: Element): SparklinePalette {
  const view = element.ownerDocument.defaultView;
  if (view?.getComputedStyle === undefined) return DEFAULT_SPARKLINE_PALETTE;
  const style = view.getComputedStyle(element);
  const read = (key: keyof SparklinePalette): string => {
    const value = style.getPropertyValue(PALETTE_TOKENS[key]).trim();
    return value === '' ? DEFAULT_SPARKLINE_PALETTE[key] : value;
  };
  return {
    ok: read('ok'),
    warn: read('warn'),
    bad: read('bad'),
    grid: read('grid'),
    budget: read('budget'),
  };
}

/**
 * The minimal 2D-context surface {@link drawSparkline} uses.
 *
 * Declared structurally rather than as `CanvasRenderingContext2D` for one reason that
 * is not stylistic: jsdom returns `null` from `getContext('2d')` unless the `canvas`
 * native package is installed, and `10` §7 does not want a native build dependency in
 * the unit tier. A structural type lets the test drive the exact same code path with a
 * recording stub and assert *what was drawn*, which is stronger than asserting that a
 * canvas exists.
 */
export interface Sparkline2D {
  fillStyle: string;
  clearRect(x: number, y: number, w: number, h: number): void;
  fillRect(x: number, y: number, w: number, h: number): void;
}

export interface SparklineOptions {
  /** Device-pixel width of the canvas backing store. */
  readonly width: number;
  /** Device-pixel height of the canvas backing store. */
  readonly height: number;
  /**
   * Frame durations in µs, **oldest first**, at most {@link SPARKLINE_FRAMES} of them.
   * A live, caller-owned buffer; this function does not retain it.
   */
  readonly samplesUs: readonly number[];
  /** How many entries of `samplesUs` are valid. Lets the caller reuse a fixed array. */
  readonly count: number;
  /**
   * The resolved design tokens. Owned by the caller and resolved once — see
   * {@link resolveSparklinePalette}. Defaults to {@link DEFAULT_SPARKLINE_PALETTE}.
   */
  readonly palette?: SparklinePalette;
}

/**
 * Draw the sparkline.
 *
 * One bar per frame, height proportional to duration against a scale that is the larger
 * of the worst sample and {@link FRAME_WARN_US} — so the warning threshold is always on
 * screen and a run of good frames does not silently rescale itself into looking bad.
 * Bars are coloured by `03` §14.2's threshold, which is the whole diagnostic value: a
 * red comb is visible from across a room and a number is not.
 */
export function drawSparkline(ctx: Sparkline2D, options: SparklineOptions): void {
  const { width, height, samplesUs, count } = options;
  const palette = options.palette ?? DEFAULT_SPARKLINE_PALETTE;
  ctx.clearRect(0, 0, width, height);

  // Baseline, so an empty ring still reads as "a sparkline with no data" rather than as
  // a broken component.
  ctx.fillStyle = palette.grid;
  ctx.fillRect(0, height - 1, width, 1);

  const n = Math.max(0, Math.min(count, samplesUs.length, SPARKLINE_FRAMES));
  if (n === 0) return;

  let scaleUs = FRAME_WARN_US;
  for (let i = 0; i < n; i += 1) {
    const v = samplesUs[i] ?? 0;
    if (v > scaleUs) scaleUs = v;
  }

  // The 16.7 ms budget line, drawn under the bars.
  ctx.fillStyle = palette.budget;
  const budgetY = height - Math.round((FRAME_BUDGET_US / scaleUs) * height);
  if (budgetY >= 0 && budgetY < height) ctx.fillRect(0, budgetY, width, 1);

  const slot = width / SPARKLINE_FRAMES;
  const barWidth = Math.max(1, Math.floor(slot) - 1);

  for (let i = 0; i < n; i += 1) {
    const us = samplesUs[i] ?? 0;
    const barHeight = Math.max(1, Math.round((us / scaleUs) * height));
    ctx.fillStyle =
      us > FRAME_WARN_US ? palette.bad : us > FRAME_BUDGET_US ? palette.warn : palette.ok;
    ctx.fillRect(Math.floor(i * slot), height - barHeight, barWidth, barHeight);
  }
}
