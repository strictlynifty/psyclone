/**
 * Tool / brush keyboard pure helpers — `02` §10.
 * No DOM; used by AppShell dispatch.
 *
 * Flyout membership is defined once in `toolbarSlots.ts` (`02` §5.1).
 */

import {
  flyoutGroupsFromSlots,
  slotForTool,
  TOOLBAR_SLOTS,
} from './toolbarSlots.js';

/** Tools that use brush size/hardness/opacity digit shortcuts. */
export const PAINTING_TOOL_IDS = new Set([
  'brush',
  'pencil',
  'eraser',
  'backgroundEraser',
  'clone',
  'spotHeal',
  'heal',
  'patch',
  'smudge',
  'quickSelect',
]);

/**
 * Toolbar flyout groups (`02` § flyout): plain letter → last-used / primary;
 * Shift+letter cycles next member. Derived from TOOLBAR_SLOTS.
 */
export const TOOL_FLYOUT_GROUPS: ReadonlyArray<readonly string[]> =
  flyoutGroupsFromSlots();

/** Single-letter tool accelerators — primary of each slot (`02` §5.1). */
export const TOOL_LETTER_MAP: Readonly<Record<string, string>> = (() => {
  const map: Record<string, string> = {};
  for (const slot of TOOLBAR_SLOTS) {
    if (slot.groupKey) {
      map[slot.groupKey] = slot.members[0]!.id;
    }
  }
  // Alternate: Y still jumps to Pencil (Elements-ish / muscle memory).
  map['y'] = 'pencil';
  return map;
})();

/** Last-used member per flyout group letter (module state — not React). */
const lastUsedByLetter: Record<string, string> = {};

function groupForLetter(letter: string): readonly string[] | null {
  const primary = TOOL_LETTER_MAP[letter];
  if (!primary) return null;
  const fromSlots = TOOL_FLYOUT_GROUPS.find((g) => g.includes(primary));
  if (fromSlots) return fromSlots;
  // Single-member primary
  return [primary];
}

/**
 * Remember last-used flyout member when the user picks a tool from the UI.
 * Keeps Shift+letter / plain letter in sync with the toolbar icon.
 */
export function rememberToolSelection(toolId: string): void {
  const slot = slotForTool(toolId);
  if (!slot?.groupKey) return;
  if (!slot.members.some((m) => m.id === toolId)) return;
  lastUsedByLetter[slot.groupKey] = toolId;
}

/** Last-used id for a slot group key (for toolbar icon display). */
export function lastUsedForGroupKey(groupKey: string | null): string | undefined {
  if (!groupKey) return undefined;
  return lastUsedByLetter[groupKey];
}

/**
 * Resolve tool for a letter key.
 * @param shift when true, cycle to the next member in the flyout group.
 */
export function resolveToolLetter(
  letter: string,
  currentToolId: string,
  shift: boolean,
): string | null {
  const k = letter.toLowerCase();
  if (k.length !== 1) return null;
  const primary = TOOL_LETTER_MAP[k];
  if (!primary) return null;
  const group = groupForLetter(k);
  if (!group || group.length === 0) {
    return primary;
  }
  if (shift) {
    const idx = group.indexOf(currentToolId);
    const from = idx >= 0 ? idx : group.indexOf(lastUsedByLetter[k] ?? primary);
    const base = from >= 0 ? from : 0;
    const next = group[(base + 1) % group.length]!;
    lastUsedByLetter[k] = next;
    return next;
  }
  // Plain: last-used in group if known, else primary.
  const last = lastUsedByLetter[k];
  if (last && group.includes(last)) return last;
  return primary;
}

/** Test/reset helper. */
export function resetToolLetterMemory(): void {
  for (const k of Object.keys(lastUsedByLetter)) {
    delete lastUsedByLetter[k];
  }
}

/**
 * Brush diameter step — PS-like: larger absolute steps for larger brushes.
 */
export function stepBrushSize(sizePx: number, direction: 1 | -1): number {
  const s = Math.max(1, Math.round(sizePx));
  let step: number;
  if (s < 10) step = 1;
  else if (s < 50) step = 2;
  else if (s < 100) step = 5;
  else if (s < 200) step = 10;
  else step = 25;
  return Math.max(1, Math.min(500, s + direction * step));
}

/** Hardness in 0–100; Shift+[ / ] steps by 25. */
export function stepBrushHardness(hardness: number, direction: 1 | -1): number {
  const h = Math.max(0, Math.min(100, Math.round(hardness)));
  return Math.max(0, Math.min(100, h + direction * 25));
}

/**
 * Opacity digit entry (PS: 1…0 = 10…100; two digits = exact %).
 * @returns next buffer and optional commit percent 0–100
 */
export function opacityDigitStep(
  buf: string,
  key: string,
): { buf: string; commitPct: number | null } {
  if (!/^[0-9]$/.test(key)) return { buf, commitPct: null };
  const next = (buf + key).slice(-2);
  if (next.length === 1) {
    // Single digit: wait for second (caller sets timeout) — don't commit yet
    // except we still allow reading provisional: digit * 10, 0 → 100
    return { buf: next, commitPct: null };
  }
  // Two digits
  const n = Number.parseInt(next, 10);
  if (!Number.isFinite(n)) return { buf: '', commitPct: null };
  return { buf: '', commitPct: Math.max(0, Math.min(100, n)) };
}

/** Commit single-digit buffer after timeout (1→10 … 9→90, 0→100). */
export function commitOpacityDigitBuf(buf: string): number | null {
  if (buf.length !== 1) return null;
  if (buf === '0') return 100;
  const d = Number.parseInt(buf, 10);
  if (!Number.isFinite(d) || d < 1 || d > 9) return null;
  return d * 10;
}

export function isPaintingTool(toolId: string): boolean {
  return PAINTING_TOOL_IDS.has(toolId);
}
