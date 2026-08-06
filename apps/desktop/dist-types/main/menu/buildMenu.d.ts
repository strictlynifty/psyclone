/**
 * `MenuController` — component **C03** (`03` §4). `09` §4 **P0-10**.
 *
 * Spec: [`03-Architecture-Overview.md` §4 C03], [`01` §9] (which places the native menu
 * bar in Phase 0 — the *only* Phase 0 product feature), `09` §5 day 6.
 *
 * # The rule that shapes this file
 *
 * > "One menu template; per-focus enable/check mutation, **never rebuild**"
 * > — `03` §4 C03, citing `R4` §2
 *
 * macOS `Menu` instances do not support dynamic add/remove, so the template is built
 * **once** and enablement is applied by mutating `MenuItem.enabled` on the live
 * instance. Rebuilding on focus change is the naive approach and it produces a menu
 * that flickers, loses its open state, and behaves differently on macOS than Windows.
 *
 * `09` §5 day 6 wires three real commands and leaves the rest disabled: "most items
 * disabled because there is no document" is literally what the demo script points at.
 */
import { Menu, type BrowserWindow, type WebContents } from 'electron';
/** Commands the menu can dispatch. Ids are Spine §6 verb-noun and match
 * `@psyclone/ui-state`'s `CommandRegistry`. */
export declare const MENU_COMMANDS: {
  readonly quitApp: 'QuitApp';
  readonly showAbout: 'ShowAbout';
  readonly togglePerfHud: 'TogglePerformanceHud';
};
/**
 * Build the one template.
 *
 * `02` §10 owns the full menu structure; the top-level set here is the one `09` §4's
 * demo script names: File / Edit / Image / Layer / Select / Filter / View / Window /
 * Help.
 */
export declare function buildApplicationMenu(
  send: (target: WebContents, commandId: string) => void,
  getTarget: () => WebContents | null,
): Menu;
/**
 * Apply enablement by **mutating the live menu**, never rebuilding (`03` §4 C03).
 *
 * Called on focus change and on every core state transition that changes what is
 * possible. In Phase 0 that is only "is there a document", and the answer is always no.
 */
export declare function applyMenuState(state: { readonly hasDocument: boolean }): void;
/** Install the menu. On Windows/Linux this also sets the per-window menu bar. */
export declare function installApplicationMenu(menu: Menu, window: BrowserWindow | null): void;
//# sourceMappingURL=buildMenu.d.ts.map
