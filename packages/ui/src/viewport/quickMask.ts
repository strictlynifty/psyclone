/**
 * Quick Mask mode flag — **P3-21** / selection UX.
 * Module singleton (not React state). Overlay paints selection as ruby.
 */

let quickMaskOn = false;

export function isQuickMaskOn(): boolean {
  return quickMaskOn;
}

export function setQuickMask(on: boolean): void {
  quickMaskOn = on;
}

export function toggleQuickMask(): boolean {
  quickMaskOn = !quickMaskOn;
  return quickMaskOn;
}

export function quickMaskStatus(on: boolean = quickMaskOn): string {
  return on
    ? 'Quick Mask ON (ruby outside selection · ants dimmed)'
    : 'Quick Mask OFF';
}
