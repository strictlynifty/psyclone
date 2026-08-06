/**
 * Token names, so a canvas overlay can read the same values the DOM does.
 *
 * Spec: [`02-UI-UX-Specification.md` §12], **ADR-024**.
 *
 * The values live in `tokens.css` and nowhere else. This module exports the *names* and
 * a resolver, because ADR-024's guarantee — "canvas overlays and DOM panels read the
 * same token values, so a selection marquee matches the panel accent by construction" —
 * fails the moment a second copy of a hex string exists in TypeScript.
 */

/** The Phase 0 token vocabulary. `02` §12 owns the full set. */
export const TOKENS = {
  bgApp: '--psy-bg-app',
  bgPanel: '--psy-bg-panel',
  bgCanvas: '--psy-bg-canvas',
  bgRaised: '--psy-bg-raised',
  borderSubtle: '--psy-border-subtle',
  borderStrong: '--psy-border-strong',
  textPrimary: '--psy-text-primary',
  textSecondary: '--psy-text-secondary',
  textDisabled: '--psy-text-disabled',
  accent: '--psy-accent',
  accentHover: '--psy-accent-hover',
  statusOk: '--psy-status-ok',
  statusWarn: '--psy-status-warn',
  statusError: '--psy-status-error',
} as const;

/** A token key. */
export type TokenName = keyof typeof TOKENS;

/**
 * Resolve a token to its computed value — for the imperative 2D overlay, which cannot
 * use a CSS variable directly (`02` §7, `03` §4 C19).
 *
 * Returns an empty string outside a DOM, which is what a headless test sees.
 */
export function resolveToken(name: TokenName, element?: Element): string {
  // Guarded rather than assumed: `@psyclone/tokens` is imported by the overlay renderer,
  // which also runs under Vitest's node environment and inside a worker.
  const g = globalThis as {
    getComputedStyle?: (e: Element) => CSSStyleDeclaration;
    document?: Document;
  };
  if (typeof g.getComputedStyle !== 'function') return '';
  const el = element ?? g.document?.documentElement;
  if (el === undefined) return '';
  return g.getComputedStyle(el).getPropertyValue(TOKENS[name]).trim();
}
