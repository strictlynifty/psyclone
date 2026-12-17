/**
 * `MenuBar` — in-page menu bar for the web shell.
 *
 * Electron owns a native menu bar; the browser has none. This component
 * reads the shared `CommandRegistry` (the same registry the palette and
 * desktop menu use), groups commands by `menuPath`, and renders a horizontal
 * bar with dropdowns. Clicking an item routes through `runCommand` so the
 * web and the Electron menu dispatch to the identical handler.
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
} from 'react';

import {
  allCommands,
  type CommandDescriptor,
} from '@psyclone/ui-state';

import { formatAccelerator } from '../keymap/accelerator.js';

/** Menu order shown in the bar. Mirrors `02` §10 / `buildMenu.ts`. */
const TOP_ORDER: readonly string[] = [
  'File',
  'Edit',
  'Image',
  'Layer',
  'Select',
  'Filter',
  'View',
  'Window',
  'Help',
];

/** Commands with these menuPaths are purely contextual and not shown in the bar. */
const HIDDEN_TOP_LEVELS: ReadonlySet<string> = new Set(['Tools', 'History', '']);

interface MenuGroup {
  readonly top: string;
  /** Second-level submenu label when the command's `menuPath` has depth ≥ 2. */
  readonly items: readonly MenuEntry[];
}

interface MenuEntry {
  readonly kind: 'command';
  readonly descriptor: CommandDescriptor;
}

function groupCommandsByTop(
  commands: readonly CommandDescriptor[],
): readonly MenuGroup[] {
  const buckets = new Map<string, CommandDescriptor[]>();
  for (const c of commands) {
    const top = c.menuPath[0] ?? '';
    if (HIDDEN_TOP_LEVELS.has(top)) continue;
    const list = buckets.get(top) ?? [];
    list.push(c);
    buckets.set(top, list);
  }
  // Preserve the canonical top-level order; fall back to insertion order for
  // top-level names we did not list (unlikely but defensive).
  const seen = new Set<string>();
  const groups: MenuGroup[] = [];
  const push = (top: string): void => {
    const items = buckets.get(top);
    if (items === undefined || items.length === 0) return;
    seen.add(top);
    groups.push({
      top,
      items: items.map((d) => ({ kind: 'command', descriptor: d })),
    });
  };
  for (const name of TOP_ORDER) push(name);
  for (const name of buckets.keys()) {
    if (!seen.has(name)) push(name);
  }
  return groups;
}

export interface MenuBarProps {
  /**
   * Snapshot of the registry at render time. Defaults to `allCommands()`.
   * Tests pass an explicit list to avoid depending on module-level state.
   */
  readonly commands?: readonly CommandDescriptor[];
}

export function MenuBar(props: MenuBarProps): ReactElement {
  const commands = props.commands ?? allCommands();
  const groups = useMemo(() => groupCommandsByTop(commands), [commands]);
  const [open, setOpen] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const mac = useMemo(
    () =>
      typeof navigator !== 'undefined' &&
      /mac|iphone|ipad|ipod/i.test(navigator.platform ?? ''),
    [],
  );

  // Close on outside click / Escape.
  useEffect(() => {
    if (open === null) return;
    const onPointer = (e: MouseEvent): void => {
      const el = rootRef.current;
      if (el && !el.contains(e.target as Node)) setOpen(null);
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setOpen(null);
    };
    globalThis.addEventListener('mousedown', onPointer);
    globalThis.addEventListener('keydown', onKey);
    return () => {
      globalThis.removeEventListener('mousedown', onPointer);
      globalThis.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const runAndClose = useCallback((descriptor: CommandDescriptor) => {
    void descriptor.run();
    setOpen(null);
  }, []);

  return (
    <div
      className="psy-menu-bar"
      role="menubar"
      aria-label="Application menu"
      data-testid="menu-bar"
      ref={rootRef}
    >
      {groups.map((g) => {
        const isOpen = open === g.top;
        return (
          <div className="psy-menu-top" key={g.top}>
            <button
              type="button"
              className="psy-menu-top-btn"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={isOpen}
              data-testid={`menu-top-${g.top.toLowerCase()}`}
              onClick={() => setOpen(isOpen ? null : g.top)}
              onMouseEnter={() => {
                if (open !== null && open !== g.top) setOpen(g.top);
              }}
            >
              {g.top}
            </button>
            {isOpen ? (
              <div
                className="psy-menu-dropdown"
                role="menu"
                data-testid={`menu-dropdown-${g.top.toLowerCase()}`}
              >
                {g.items.map((it) => {
                  const d = it.descriptor;
                  const enabled = d.isEnabled();
                  return (
                    <button
                      key={d.id}
                      type="button"
                      role="menuitem"
                      className="psy-menu-item"
                      data-testid={`menu-item-${d.id}`}
                      disabled={!enabled}
                      onClick={() => {
                        if (enabled) runAndClose(d);
                      }}
                    >
                      <span className="psy-menu-item-label">{d.label}</span>
                      {d.accelerator !== null ? (
                        <span className="psy-menu-item-accel">
                          {formatAccelerator(d.accelerator, mac)}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
