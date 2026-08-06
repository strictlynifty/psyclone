/**
 * `ShellMain` — component **C01** (`03` §4). The Electron main entry.
 *
 * Spec: [`03-Architecture-Overview.md` §5.1], `09` §4 **P0-08 / P0-09 / P0-10**,
 * `09` §5 day 5–6.
 *
 * Order matters here and the ordering bugs are all silent:
 *
 * 1. `registerPsySchemePrivileges()` **before** `app.whenReady()` — Electron reads the
 *    privileged-scheme table during protocol setup and ignores a later call.
 * 2. `registerPsySchemeHandler()` **after** ready, before the first `loadURL`.
 * 3. The menu is built **once** (`03` §4 C03) and mutated thereafter.
 */
export {};
//# sourceMappingURL=index.d.ts.map
