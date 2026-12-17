/**
 * The `NativeAddonHost` wire contract — component **C07**'s two key types.
 *
 * Spec: [`03-Architecture-Overview.md` §4 C07] ("`utilityProcess` hosting
 * `psyclone-napi`; fill-my-buffer API discipline (V8 cage) — owns `NativeCall`,
 * `NativeCaps`"), **ADR-012**, `09` §4 **P0-13**.
 *
 * These live in the shell, not in `packages/`, because nothing above layer 7 may know
 * the addon exists: `03` §6.2 exposes a single `CoreCapabilities.nativeAddon: boolean`
 * to the UI and that is the entire public surface.
 */
/**
 * Every operation the addon exposes, as a closed union.
 *
 * A closed union rather than a string, because the child process has to `switch` on it
 * exhaustively — an open string type means an unhandled call becomes a hung promise
 * instead of a compile error.
 *
 * **Phase 0 carries the two version calls and nothing else.** ADR-012's actual payload —
 * display ICC profile reading, RAW decode via libraw, memory-mapped scratch, TIFF /
 * OpenEXR / JPEG-XL / HEIF, WinTab — is Phase 2 and later. `09` §4's risk table: "The
 * addon is empty in Phase 0 by design."
 */
export type NativeCall = 
/** Report capabilities. Answered once at startup. */
{
    readonly kind: 'caps';
}
/** The bounded diagnostic string, in the returns-a-value shape. */
 | {
    readonly kind: 'versionBanner';
}
/**
 * The **fill-my-buffer** shape (ADR-012): ask for the size, then ask for the fill.
 * `capacity` is what the caller has allocated; the addon refuses rather than
 * truncating if it is short.
 */
 | {
    readonly kind: 'versionBannerByteLen';
} | {
    readonly kind: 'fillVersionBanner';
    readonly capacity: number;
}
/** P5-11 display ICC status string. */
 | {
    readonly kind: 'displayProfileStatus';
} | {
    readonly kind: 'displayProfileIccByteLen';
} | {
    readonly kind: 'fillDisplayProfileIcc';
    readonly capacity: number;
};
/** `03` §4 C07's `NativeCaps`, mirroring the Rust `#[napi(object)]` struct verbatim. */
export interface NativeCaps {
    readonly addonVersion: string;
    readonly coreVersion: string;
    readonly target: string;
    /** Whether `catch_unwind` containment is real in this build (ADR-027 / ADR-028). */
    readonly panicContainment: boolean;
    /** ADR-012's capability list, as implemented. Empty in Phase 0, by design. */
    readonly features: readonly string[];
    /** P5-11 honest display-profile probe message. */
    readonly displayProfileNote?: string;
}
/** Why the addon is not usable, when it is not. Surfaced, never swallowed (`02` P7). */
export type NativeUnavailableReason = 'not-built' | 'load-failed' | 'process-exited' | 'not-started' | 'disposed';
export type NativeStatus = {
    readonly kind: 'ready';
    readonly caps: NativeCaps;
} | {
    readonly kind: 'unavailable';
    readonly reason: NativeUnavailableReason;
    readonly detail: string;
};
/** One request across the `utilityProcess` boundary. */
export interface NativeRequest {
    readonly id: number;
    readonly call: NativeCall;
}
/**
 * One reply.
 *
 * `error` is a *transport or addon* failure. ADR-021 rule 3 keeps expected failures out
 * of the exception channel end to end, so the child never throws across the boundary —
 * it serialises the failure into this field, exactly as `documentWorker.ts` does for
 * the wasm boundary.
 *
 * `bytes` carries a fill-my-buffer result. It is a plain `Uint8Array` and therefore
 * structured-cloned once at the IPC hop — see `NativeAddonHost`'s doc comment for why
 * that copy is correct here and not a violation of ADR-012.
 */
export interface NativeResponse {
    readonly id: number;
    readonly ok: boolean;
    readonly value?: unknown;
    readonly bytes?: Uint8Array;
    readonly bytesWritten?: number;
    readonly error?: string;
}
/** Sent by the child once the addon is loaded, or once it is known not to be. */
export interface NativeReadyMessage {
    readonly type: 'ready';
    readonly status: NativeStatus;
}
//# sourceMappingURL=types.d.ts.map