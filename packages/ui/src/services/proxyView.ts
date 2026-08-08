/**
 * Proxy Mode / Proxy View — **P5-08**, mirrors `composite/proxy.rs` and `08` §B.2.3.
 *
 * Pure numbers only (Spine Rule 2). Engagement is a rendering decision, not an error.
 */

/** OQ-08-06 default until measured: engage when pinned_set > 0.8 × budget. */
export const DEFAULT_PROXY_VIEW_THRESHOLD = 0.8;

/** Document-level proxy working resolution (gate 3). */
export type ProxyMode = 'full' | 'half' | 'quarter';

/** Viewport proxy-view engagement (gate 4; ephemeral). */
export interface ProxyViewState {
  readonly engaged: boolean;
  /** pinned_bytes / budget (0..1+). */
  readonly pressure: number;
  /** Threshold that triggered engagement. */
  readonly threshold: number;
}

export function proxyViewBadgeText(): string {
  return 'Proxy View — viewport at reduced fidelity';
}

export function fullResolutionActionLabel(): string {
  return 'Render this viewport at full resolution';
}

export function proxyModeScale(mode: ProxyMode): number {
  switch (mode) {
    case 'full':
      return 1;
    case 'half':
      return 0.5;
    case 'quarter':
      return 0.25;
    default: {
      const _exhaustive: never = mode;
      return _exhaustive;
    }
  }
}

export function proxyModeIsProxy(mode: ProxyMode): boolean {
  return mode !== 'full';
}

/**
 * Evaluate Proxy View engagement from cache accounting.
 * Matches Rust `evaluate_proxy_view` (threshold clamped 0.05..0.99).
 */
export function evaluateProxyView(
  pinnedBytes: number,
  budgetBytes: number,
  threshold: number = DEFAULT_PROXY_VIEW_THRESHOLD,
): ProxyViewState {
  const thr = Math.min(0.99, Math.max(0.05, threshold));
  const pinned = Math.max(0, pinnedBytes);
  const budget = Math.max(0, budgetBytes);
  const pressure = budget === 0 ? 1 : pinned / budget;
  return {
    engaged: pressure > thr,
    pressure,
    threshold: thr,
  };
}

/**
 * Suggest Proxy Mode when opening a document that would exceed budget.
 * Matches Rust `suggest_proxy_mode`.
 */
export function suggestProxyMode(
  estimatedWorkingSet: number,
  budget: number,
): ProxyMode {
  if (budget <= 0) return 'quarter';
  if (estimatedWorkingSet <= budget) return 'full';
  if (estimatedWorkingSet / 4 <= budget) return 'half';
  return 'quarter';
}

/**
 * Host-side estimate of pinned set at current zoom when TileCache is not wired.
 * Uses document pixel footprint at zoom × layer count (Rule 2: numbers only).
 *
 * Not a substitute for core TileCache accounting — only bridges the badge until
 * frame-ring cache fields are populated by the paint host.
 */
export function estimatePinnedAtZoom(args: {
  readonly docW: number;
  readonly docH: number;
  readonly zoom: number;
  readonly layerCount: number;
  readonly bytesPerPixel?: number;
}): number {
  const bpp = args.bytesPerPixel ?? 4;
  const w = Math.max(0, args.docW);
  const h = Math.max(0, args.docH);
  const z = Math.max(0.01, args.zoom);
  // Visible mip-ish footprint: linear dims scale with zoom, floored at full doc.
  const scale = Math.min(1, z);
  const layers = Math.max(1, Math.floor(args.layerCount));
  return Math.floor(w * h * scale * scale * bpp * layers);
}
