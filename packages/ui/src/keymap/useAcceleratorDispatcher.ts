/**
 * `useAcceleratorDispatcher` — browser-side bridge from `KeyboardEvent` to
 * the shared `CommandRegistry`.
 *
 * The Electron shell binds registered accelerators through its native menu;
 * the browser has no such binding, so without this hook commands with an
 * `accelerator` (e.g. `file.saveAs = CmdOrCtrl+Shift+S`) never fire.
 *
 * Rules:
 * - Only fires when the command's `isEnabled()` is true.
 * - `preventDefault` + `stopPropagation` on a match, so browser defaults
 *   (`Ctrl+S` → native Save) are suppressed.
 * - Skip when the focus target is a form control or contentEditable *unless*
 *   the accelerator uses a modifier other than Shift — editor-style shortcuts
 *   like `Ctrl+Shift+S` should still work when a text field has focus.
 * - If the event has already been `preventDefault`-ed (another handler fired),
 *   skip.
 */

import { useEffect } from 'react';

import { allCommands, runCommand, type CommandDescriptor } from '@psyclone/ui-state';

import { matchesParsed, parseAccelerator } from './accelerator.js';

export interface AcceleratorBinding {
  readonly descriptor: CommandDescriptor;
  readonly parsed: ReturnType<typeof parseAccelerator>;
}

/** Returns the first command whose accelerator matches `event`, if any. */
export function findMatchingCommand(
  event: Pick<
    KeyboardEvent,
    'key' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'
  >,
  commands: readonly CommandDescriptor[] = allCommands(),
): CommandDescriptor | null {
  for (const c of commands) {
    if (c.accelerator === null) continue;
    const parsed = parseAccelerator(c.accelerator);
    if (parsed === null) continue;
    if (matchesParsed(event, parsed)) return c;
  }
  return null;
}

/** True when `target` is a text-editing control. */
function isTextTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName;
  if (tag === 'TEXTAREA') return true;
  if (tag === 'INPUT') {
    const t = ((el as HTMLInputElement).type || 'text').toLowerCase();
    // Checkboxes / buttons / ranges don't eat key input in a way that should
    // block shortcuts, but text-like inputs do.
    const textLike = new Set([
      'text',
      'search',
      'url',
      'email',
      'tel',
      'password',
      'number',
    ]);
    return textLike.has(t);
  }
  return false;
}

/** Install a global keydown listener that dispatches to the command registry. */
export function useAcceleratorDispatcher(enabled = true): void {
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.defaultPrevented) return;
      const match = findMatchingCommand(e);
      if (match === null) return;
      const parsed = parseAccelerator(match.accelerator ?? '');
      if (parsed === null) return;
      // When focus is in a text input, only honour accelerators with Ctrl / Meta
      // / Alt — plain letters and Shift-only combos must reach the field.
      if (isTextTarget(e.target)) {
        const hasHardModifier = parsed.ctrl || parsed.meta || parsed.alt;
        if (!hasHardModifier) return;
      }
      if (!match.isEnabled()) return;
      e.preventDefault();
      e.stopPropagation();
      void runCommand(match.id);
    };
    // Capture so we see the event before browser default handlers fire for the
    // activeElement (addresses Ctrl+S opening the browser Save dialog).
    globalThis.addEventListener('keydown', onKey, true);
    return () => {
      globalThis.removeEventListener('keydown', onKey, true);
    };
  }, [enabled]);
}
