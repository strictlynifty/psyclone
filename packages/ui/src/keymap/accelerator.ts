/**
 * Accelerator matching for the web shell.
 *
 * Commands are registered with Electron-style accelerator strings
 * (`CmdOrCtrl+Shift+S`, `F12`, …). In the Electron shell those are wired by
 * the native menu. In the browser the renderer sees raw `KeyboardEvent`s, so
 * we parse the accelerator once and match it against the event here.
 */

export interface ParsedAccelerator {
  readonly ctrl: boolean;
  readonly alt: boolean;
  readonly shift: boolean;
  readonly meta: boolean;
  /** The non-modifier key, lower-cased for letters. */
  readonly key: string;
}

/**
 * Parse an Electron-ish accelerator string into a comparable shape.
 * Returns `null` when `accel` is malformed (never throws).
 *
 * Supported modifiers: `CmdOrCtrl`, `CommandOrControl`, `Ctrl`, `Control`,
 * `Cmd`, `Command`, `Meta`, `Alt`, `Option`, `Shift`.
 */
export function parseAccelerator(accel: string): ParsedAccelerator | null {
  const parts = accel
    .split('+')
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
  if (parts.length === 0) return null;

  let ctrl = false;
  let alt = false;
  let shift = false;
  let meta = false;
  let key = '';

  for (const raw of parts) {
    const lower = raw.toLowerCase();
    switch (lower) {
      case 'cmdorctrl':
      case 'commandorcontrol':
        ctrl = true;
        meta = true;
        break;
      case 'ctrl':
      case 'control':
        ctrl = true;
        break;
      case 'cmd':
      case 'command':
      case 'meta':
        meta = true;
        break;
      case 'alt':
      case 'option':
        alt = true;
        break;
      case 'shift':
        shift = true;
        break;
      default:
        if (key !== '') return null; // two non-modifier keys is malformed
        key = normalizeKeyToken(raw);
        break;
    }
  }

  if (key === '') return null;
  return { ctrl, alt, shift, meta, key };
}

/** Normalize a token from an accelerator into our canonical key form. */
function normalizeKeyToken(raw: string): string {
  // Function keys stay upper-case (F1..F24).
  if (/^f([1-9]|1\d|2[0-4])$/i.test(raw)) return raw.toUpperCase();
  // Named keys that `KeyboardEvent.key` already uses.
  const named: Record<string, string> = {
    plus: '+',
    equal: '=',
    minus: '-',
    space: ' ',
    tab: 'Tab',
    enter: 'Enter',
    return: 'Enter',
    esc: 'Escape',
    escape: 'Escape',
    backspace: 'Backspace',
    delete: 'Delete',
    insert: 'Insert',
    home: 'Home',
    end: 'End',
    pageup: 'PageUp',
    pagedown: 'PageDown',
    up: 'ArrowUp',
    down: 'ArrowDown',
    left: 'ArrowLeft',
    right: 'ArrowRight',
  };
  const lower = raw.toLowerCase();
  if (named[lower]) return named[lower];
  // Single character — letters are lower-cased so case does not matter in Shift combos.
  if (raw.length === 1) return raw.toLowerCase();
  return raw;
}

/** Normalize a `KeyboardEvent.key` the same way `parseAccelerator` does. */
function normalizeEventKey(key: string): string {
  if (key.length === 1) return key.toLowerCase();
  return key;
}

/**
 * True when `event` matches `accel`. `CmdOrCtrl` is satisfied by either
 * Control or Meta (so Ctrl+S on Windows and ⌘S on macOS both match).
 *
 * The modifier comparison is exact — `Ctrl+S` won't match `Ctrl+Shift+S`,
 * so accelerators with overlapping modifier subsets stay distinct.
 */
export function matchesAccelerator(
  event: Pick<
    KeyboardEvent,
    'key' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'
  >,
  accel: string,
): boolean {
  const parsed = parseAccelerator(accel);
  if (parsed === null) return false;
  return matchesParsed(event, parsed);
}

export function matchesParsed(
  event: Pick<
    KeyboardEvent,
    'key' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'
  >,
  parsed: ParsedAccelerator,
): boolean {
  // CmdOrCtrl: either Ctrl OR Meta must be pressed; others must NOT be pressed.
  const wantsCtrlOrMeta = parsed.ctrl && parsed.meta;
  const ctrlOk = wantsCtrlOrMeta
    ? event.ctrlKey || event.metaKey
    : event.ctrlKey === parsed.ctrl;
  const metaOk = wantsCtrlOrMeta ? true : event.metaKey === parsed.meta;
  if (!ctrlOk || !metaOk) return false;
  if (event.altKey !== parsed.alt) return false;
  if (event.shiftKey !== parsed.shift) return false;
  return normalizeEventKey(event.key) === parsed.key;
}

/**
 * Human-readable accelerator label for menu rendering.
 * Adjusts the `CmdOrCtrl` token for the current platform.
 */
export function formatAccelerator(accel: string, mac: boolean): string {
  return accel
    .replace(/CommandOrControl|CmdOrCtrl/gi, mac ? '⌘' : 'Ctrl')
    .replace(/\bCtrl\b/gi, mac ? '⌃' : 'Ctrl')
    .replace(/\bAlt\b/gi, mac ? '⌥' : 'Alt')
    .replace(/\bOption\b/gi, mac ? '⌥' : 'Alt')
    .replace(/\bShift\b/gi, mac ? '⇧' : 'Shift')
    .replace(/\bCmd\b/gi, mac ? '⌘' : 'Meta')
    .replace(/\+/g, mac ? '' : '+');
}
