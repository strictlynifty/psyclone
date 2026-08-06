/**
 * The privileged `psy://` scheme — `09` §4 **P0-09**.
 *
 * Spec: [`03-Architecture-Overview.md` §5.4], **Spine C6**, `R4` §3.
 *
 * # Why a custom scheme rather than `file://`
 *
 * `09` §4's Phase 0 risk table is blunt about it:
 *
 * > "COOP/COEP is set up 'later' and threads silently never work. Early-warning sign:
 * > `crossOriginIsolated === false` in any packaged build. **`file://` cannot set
 * > headers; the custom protocol is not deferrable.**"
 *
 * `crossOriginIsolated` gates `SharedArrayBuffer`, which gates WASM threads, which
 * gates the entire worker-pool design in `03` §5.2. Spine C6 says feature-detect and
 * degrade — but degrading because we never registered a scheme is not a degradation,
 * it is a bug.
 *
 * Exit criterion 11 is the test: `crossOriginIsolated === true` in the packaged app
 * under `psy://`, with the selected threading mode logged.
 */
/** The scheme the renderer is served from. */
export declare const PSY_SCHEME = 'psy';
/**
 * Register the scheme as privileged. **Must be called before `app.whenReady()`** —
 * Electron reads this table during protocol setup and a later call is ignored silently.
 */
export declare function registerPsySchemePrivileges(): void;
/**
 * Serve the renderer bundle over `psy://`, with COOP/COEP on every response.
 *
 * Both headers are required together — `crossOriginIsolated` is only true when the
 * document has `Cross-Origin-Opener-Policy: same-origin` **and**
 * `Cross-Origin-Embedder-Policy: require-corp`. Setting one is a common way to spend a
 * day wondering why `SharedArrayBuffer` is still undefined.
 */
export declare function registerPsySchemeHandler(rendererRoot: string): void;
/** Keep `net` referenced so the import is not pruned; Electron's protocol module
 * expects it to be initialised in the same tick in some versions. */
export declare const _netIsLoaded: boolean;
//# sourceMappingURL=psyScheme.d.ts.map
