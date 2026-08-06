/**
 * The `utilityProcess` child that owns the `.node` addon — **P0-13**.
 *
 * Spec: [`03-Architecture-Overview.md` §4 C07], **ADR-012**, `09` §4 P0-13.
 *
 * # Why this runs in its own process
 *
 * ADR-012: the addon is "loaded in a **`utilityProcess`** rather than a renderer". Two
 * reasons, both load-bearing. (1) **Crash isolation** — libraw decoding a malformed RAW
 * takes down a child, not the window and every open document with it; ADR-012 puts the
 * hostile paths here deliberately. (2) **Address space** — `R4` §6 lists ">4 GB in one
 * address space" and memory-mapped files as things WASM cannot do, and a renderer's V8
 * heap is capped at 4 GB regardless.
 *
 * # This file is an entry point, not a module
 *
 * It is bundled separately (`electron.vite.config.ts`, `main.rollupOptions.input`) and
 * launched by `NativeAddonHost` via `utilityProcess.fork()`. Nothing imports it.
 *
 * # Phase 0 reality
 *
 * The `.node` is produced by `pnpm build:napi` and is **absent from a fresh clone**.
 * That is the normal case in Phase 0, not an error: this reports `not-built` and the
 * host degrades. `03` §6.2's `CoreCapabilities.nativeAddon` is exactly that boolean.
 */
export {};
//# sourceMappingURL=nativeHostEntry.d.ts.map