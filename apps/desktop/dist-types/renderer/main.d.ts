/**
 * The renderer entry.
 *
 * Spec: [`03-Architecture-Overview.md` §3.2] — "`src/renderer/` — **~200 lines: mounts
 * `@psyclone/ui`, nothing else**".
 *
 * That line is a constraint, not a description. `03` §2.1: "React components may not
 * import from `apps/desktop`. The UI cannot know it is inside Electron." The corollary
 * is that everything Electron-specific has to live *here*, in the shell's own entry,
 * and reach the UI through `@psyclone/platform` — which is why the bridge is read here
 * and not inside `AppShell`.
 */
import '@psyclone/tokens/tokens.css';
import '@psyclone/ui/app.css';
//# sourceMappingURL=main.d.ts.map
