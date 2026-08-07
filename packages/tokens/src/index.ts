/**
 * Token names — ADR-024. Values live only in tokens.css (mockup-aligned).
 */

export const TOKENS = {
  bgApp: '--psy-bg-app',
  bgPanel: '--psy-bg-panel',
  bgCanvas: '--psy-bg-canvas',
  bgRaised: '--psy-bg-raised',
  bgControl: '--psy-bg-control',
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
  /** Mockup accent for overlays (ants / guides). */
  guide: '--guide',
} as const;

export type TokenName = keyof typeof TOKENS;

export function resolveToken(name: TokenName, element?: Element): string {
  const g = globalThis as {
    getComputedStyle?: (e: Element) => CSSStyleDeclaration;
    document?: Document;
  };
  if (typeof g.getComputedStyle !== 'function') return '';
  const el = element ?? g.document?.documentElement;
  if (el === undefined) return '';
  return g.getComputedStyle(el).getPropertyValue(TOKENS[name]).trim();
}
