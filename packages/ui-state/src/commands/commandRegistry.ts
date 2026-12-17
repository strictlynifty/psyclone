/**
 * `CommandRegistry` — component **C24** (`03` §4).
 *
 * Spec: [`03-Architecture-Overview.md` §4 C24], [`02-UI-UX-Specification.md` §10.4],
 * `09` §4 **P0-12**.
 *
 * `09` §5.1 explains why this exists on day 6 rather than in Phase 2: "the menu bar …
 * is the only Phase 0 product feature `01` names, and … everything the UI does later
 * hangs off `CommandRegistry`, which the menu forces into existence early."
 *
 * Spine §6: command ids are **verb-noun**; the past-tense form names the *event*
 * (`SetLayerOpacity` → `LayerOpacityChanged`). Ids here are stable strings because
 * `02` §10.4 binds keymaps to them and a rename is a user-visible break.
 */

/** A stable command id. Spine §6: verb-noun. */
export type CommandId = string & { readonly __brand: 'CommandId' };

/** Mint a command id. */
export const asCommandId = (v: string): CommandId => v as CommandId;

/** `03` §4 C24. */
export interface CommandDescriptor {
  readonly id: CommandId;
  /** Menu/palette label. */
  readonly label: string;
  /** Menu path, e.g. `['File']`. `02` §10 owns the menu structure. */
  readonly menuPath: readonly string[];
  /** Default accelerator in Electron syntax; `null` or omitted for unbound. */
  readonly accelerator?: string | null;
  /** Whether the command can run right now. `03` §4 C03: the menu is built **once** and
   * `MenuItem` properties are mutated — macOS `Menu` instances do not support dynamic
   * add/remove — so enablement must be a predicate, not a rebuild. */
  readonly isEnabled: () => boolean;
  readonly run: () => void | Promise<void>;
}

const registry = new Map<CommandId, CommandDescriptor>();

/**
 * Register a command.
 *
 * `02` §10.4 requires conflicts to be detected **at registration, not on press**, so a
 * duplicate id is rejected here rather than silently shadowing.
 */
export function registerCommand(descriptor: CommandDescriptor): void {
  if (registry.has(descriptor.id)) {
    throw new Error(
      `duplicate command id ${descriptor.id}. 02 §10.4: conflicts are detected at ` +
        `registration, not on press.`,
    );
  }
  registry.set(descriptor.id, descriptor);
}

/**
 * Register or replace a command by id.
 *
 * Used for undo/redo so a later registration always wins over a no-op stub
 * from keymap scaffolding (duplicate `registerCommand` is a hard error).
 */
export function registerOrReplaceCommand(descriptor: CommandDescriptor): void {
  registry.set(descriptor.id, descriptor);
}

export function getCommand(id: CommandId): CommandDescriptor | undefined {
  return registry.get(id);
}

export function allCommands(): readonly CommandDescriptor[] {
  return [...registry.values()];
}

/** Run a command if it is enabled. Returns whether it ran. */
export async function runCommand(id: CommandId): Promise<boolean> {
  const c = registry.get(id);
  if (c === undefined || !c.isEnabled()) return false;
  await c.run();
  return true;
}

/** Detect accelerator collisions across the whole registry. `02` §10.4. */
export function acceleratorConflicts(): readonly (readonly [string, readonly CommandId[]])[] {
  const byAccel = new Map<string, CommandId[]>();
  for (const c of registry.values()) {
    if (c.accelerator == null) continue;
    const list = byAccel.get(c.accelerator) ?? [];
    list.push(c.id);
    byAccel.set(c.accelerator, list);
  }
  return [...byAccel.entries()].filter(([, ids]) => ids.length > 1);
}

/** Clear. Tests only. */
export function resetCommandRegistry(): void {
  registry.clear();
}
