/**
 * Selection combine mode from Photoshop-style modifiers (`06` §3.3).
 * Shift = add · Alt = subtract · Shift+Alt = intersect · none = new.
 */

export type SelectionCombineMode =
  | 'new'
  | 'add'
  | 'subtract'
  | 'intersect'
  | 'exclude';

export function combineModeFromModifiers(
  shiftKey: boolean,
  altKey: boolean,
): SelectionCombineMode {
  if (shiftKey && altKey) return 'intersect';
  if (shiftKey) return 'add';
  if (altKey) return 'subtract';
  return 'new';
}

export function combineModeLabel(mode: SelectionCombineMode): string {
  switch (mode) {
    case 'add':
      return 'add';
    case 'subtract':
      return 'subtract';
    case 'intersect':
      return 'intersect';
    case 'exclude':
      return 'exclude';
    default:
      return 'new';
  }
}

/**
 * Quick Select modifier map (PS-ish): default grow/add; Alt subtract; Shift+Alt new.
 * Differs from marquee (where no-mod = new).
 */
export function quickSelectModeFromModifiers(
  shiftKey: boolean,
  altKey: boolean,
): SelectionCombineMode {
  if (altKey && shiftKey) return 'new';
  if (altKey) return 'subtract';
  return 'add';
}
