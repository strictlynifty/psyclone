/**
 * `NativeAddonHost` — component **C07** (`03` §4). **P0-13.**
 *
 * Spec: [`03-Architecture-Overview.md` §4 C07] ("`utilityProcess` hosting
 * `psyclone-napi`; fill-my-buffer API discipline (V8 cage)"), **ADR-012**, `R4` §6.
 *
 * # What it owns
 *
 * The lifetime of one `utilityProcess`, the request/response correlation over it, and
 * the honest answer to "is there a native addon?" — which becomes
 * `CoreCapabilities.nativeAddon` (`03` §6.2) and nothing more detailed than that above
 * layer 7.
 *
 * # The fill-my-buffer discipline, and where the copy actually is
 *
 * ADR-012's rule is about **the addon↔V8 boundary**: *"design your native API as 'here
 * is a destination buffer, fill it' rather than 'return me a buffer'"*, because V8's
 * memory cage forbids externally-backed `ArrayBuffer`s. That boundary is inside the
 * child process, and `nativeHostEntry.ts` honours it exactly — the child allocates,
 * the addon writes, nothing foreign is handed to V8.
 *
 * The **IPC hop** is a different boundary with different physics, and it costs one
 * structured-clone copy. That is not a violation, and pretending otherwise by inventing
 * a zero-copy path would be worse:
 *
 * - `R4` §3, verified: a `SharedArrayBuffer` **cannot cross a process boundary** in
 *   Electron ([electron#45034](https://github.com/electron/electron/issues/45034) is
 *   the open request), and `utilityProcess`'s `postMessage` transfer list takes
 *   `MessagePortMain`s, not `ArrayBuffer`s. There is no zero-copy option to take.
 * - **The main process is never the endpoint for a large buffer.** ADR-012 sends RAW
 *   decode, mmap scratch and large-file codecs here; their output belongs in the
 *   *core's* memory, and `03` §5.2 puts the core in a document worker in a renderer.
 *   The Phase 2+ shape is child → renderer directly over a `MessagePortMain`, which
 *   `MessageChannelMain` supports and which this class will hand out. Routing hundreds
 *   of MB through the main process would be the actual design error.
 *
 * So the API below mirrors the addon's shape — `byteLength()` then `fill(dest)` — and
 * pays one copy for a diagnostic string. The *shape* is what P0-13 delivers.
 *
 * # Degradation is the normal path in Phase 0
 *
 * `pnpm build:napi` is not run on a fresh clone, so there is usually no `.node`. Every
 * method answers `Result` rather than throwing, and {@link NativeAddonHost.status}
 * says why. `02` P7: silently having no native addon is worse than saying so.
 */
import { type CoreError, type Result } from '@psyclone/core-bindings';
import type { NativeCall, NativeCaps, NativeResponse, NativeStatus } from './types.js';
export declare class NativeAddonHost {
    #private;
    /**
     * Fork the child and wait for its capability report.
     *
     * Never rejects. A missing addon, a failed `dlopen` and a child that dies during
     * startup are all *expected* states in a product that ships without native code on
     * some paths — ADR-021 rule 3 reserves `throw` for programmer errors.
     */
    start(entryPath: string): Promise<NativeStatus>;
    /** The current state. `03` §6.2's `nativeAddon` boolean is `status.kind === 'ready'`. */
    get status(): NativeStatus;
    /** The addon's capability report, or `null` when there is no addon. */
    get caps(): NativeCaps | null;
    /** One call. Returns a `Result`; never throws (ADR-021 rule 3). */
    call(call: NativeCall): Promise<Result<NativeResponse, CoreError>>;
    /**
     * **ADR-012's fill-my-buffer contract, as the host presents it.**
     *
     * The caller allocates `dest`; this asks the child to fill a buffer of the same
     * capacity and copies the result in. The caller therefore controls the allocation, as
     * ADR-012 requires, and `dest` is the only buffer that outlives the call.
     *
     * Returns the number of bytes written, or an error when `dest` is too small — a
     * refusal, never a truncation. A silently truncated codec output is a corrupt image,
     * and the failure has to behave the same for a version string as for a layer.
     */
    fill(kind: 'versionBanner', dest: Uint8Array): Promise<Result<number, CoreError>>;
    /** How many bytes {@link fill} needs. The first half of the pair. */
    byteLength(kind: 'versionBanner'): Promise<Result<number, CoreError>>;
    /** Kill the child. Idempotent. */
    dispose(): void;
}
//# sourceMappingURL=NativeAddonHost.d.ts.map