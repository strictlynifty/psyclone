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

import { utilityProcess, type UtilityProcess } from 'electron';

import { coreError, err, ok, type CoreError, type Result } from '@psyclone/core-bindings';

import type {
  NativeCall,
  NativeCaps,
  NativeReadyMessage,
  NativeRequest,
  NativeResponse,
  NativeStatus,
} from './types.js';

/** How long to wait for the child to report `ready` before declaring it dead. */
const START_TIMEOUT_MS = 10_000;

export class NativeAddonHost {
  #child: UtilityProcess | null = null;
  #status: NativeStatus = {
    kind: 'unavailable',
    reason: 'not-started',
    detail: 'NativeAddonHost.start() has not been called',
  };
  readonly #pending = new Map<number, (r: NativeResponse) => void>();
  #nextId = 0;

  /**
   * Fork the child and wait for its capability report.
   *
   * Never rejects. A missing addon, a failed `dlopen` and a child that dies during
   * startup are all *expected* states in a product that ships without native code on
   * some paths — ADR-021 rule 3 reserves `throw` for programmer errors.
   */
  async start(entryPath: string): Promise<NativeStatus> {
    if (this.#child !== null) return this.#status;

    let child: UtilityProcess;
    try {
      child = utilityProcess.fork(entryPath, [], {
        serviceName: 'psyclone-native',
        // No stdout/stderr piping: ADR-022 routes logs through the structured bridge,
        // and an unread pipe eventually blocks the child.
        stdio: 'ignore',
      });
    } catch (cause) {
      this.#status = {
        kind: 'unavailable',
        reason: 'load-failed',
        detail: `utilityProcess.fork(${entryPath}) failed: ${String(cause)}`,
      };
      return this.#status;
    }
    this.#child = child;

    child.on('message', (msg: NativeResponse | NativeReadyMessage) => {
      if ('type' in msg && msg.type === 'ready') {
        this.#status = msg.status;
        return;
      }
      const response = msg as NativeResponse;
      const resolve = this.#pending.get(response.id);
      if (resolve !== undefined) {
        this.#pending.delete(response.id);
        resolve(response);
      }
    });

    child.on('exit', (code) => {
      // `03` §14.3: the main process forwards `child-process-gone`; this is the
      // narrower, addon-specific signal. Every in-flight call is failed rather than
      // left hanging — a hung promise in the main process wedges a menu item forever.
      this.#child = null;
      this.#status = {
        kind: 'unavailable',
        reason: 'process-exited',
        detail: `the native utility process exited with code ${code}`,
      };
      for (const [id, resolve] of this.#pending) {
        resolve({ id, ok: false, error: `native utility process exited (code ${code})` });
      }
      this.#pending.clear();
    });

    await this.#waitForReady();
    return this.#status;
  }

  async #waitForReady(): Promise<void> {
    const deadline = Date.now() + START_TIMEOUT_MS;
    while (this.#status.kind === 'unavailable' && this.#status.reason === 'not-started') {
      if (Date.now() > deadline) {
        this.#status = {
          kind: 'unavailable',
          reason: 'load-failed',
          detail: `the native utility process did not report ready within ${START_TIMEOUT_MS} ms`,
        };
        return;
      }
      await new Promise((r) => setTimeout(r, 25));
    }
  }

  /** The current state. `03` §6.2's `nativeAddon` boolean is `status.kind === 'ready'`. */
  get status(): NativeStatus {
    return this.#status;
  }

  /** The addon's capability report, or `null` when there is no addon. */
  get caps(): NativeCaps | null {
    return this.#status.kind === 'ready' ? this.#status.caps : null;
  }

  /** One call. Returns a `Result`; never throws (ADR-021 rule 3). */
  async call(call: NativeCall): Promise<Result<NativeResponse, CoreError>> {
    const child = this.#child;
    if (child === null || this.#status.kind !== 'ready') {
      return err(
        coreError(
          'UnsupportedFeature',
          'the native addon is not available; this operation has no native path',
          {
            reason: this.#status.kind === 'unavailable' ? this.#status.reason : 'unknown',
            detail: this.#status.kind === 'unavailable' ? this.#status.detail : '',
          },
        ),
      );
    }

    const id = (this.#nextId += 1);
    const response = await new Promise<NativeResponse>((resolve) => {
      this.#pending.set(id, resolve);
      const request: NativeRequest = { id, call };
      child.postMessage(request);
    });

    if (!response.ok) {
      return err(
        coreError('CodecError', response.error ?? 'the native addon reported a failure', {
          call: call.kind,
        }),
      );
    }
    return ok(response);
  }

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
  async fill(kind: 'versionBanner', dest: Uint8Array): Promise<Result<number, CoreError>> {
    void kind;
    const response = await this.call({ kind: 'fillVersionBanner', capacity: dest.length });
    if (!response.ok) return response;

    const bytes = response.value.bytes;
    const written = response.value.bytesWritten ?? 0;
    if (bytes === undefined || bytes.length !== written) {
      return err(
        coreError('CodecError', 'the native addon returned a malformed fill result', {
          bytesWritten: written,
          received: bytes?.length ?? -1,
        }),
      );
    }
    if (written > dest.length) {
      return err(
        coreError(
          'BudgetExceeded',
          `the native addon wrote ${written} bytes into a ${dest.length}-byte request`,
          { written, capacity: dest.length },
        ),
      );
    }
    dest.set(bytes, 0);
    return ok(written);
  }

  /** How many bytes {@link fill} needs. The first half of the pair. */
  async byteLength(kind: 'versionBanner'): Promise<Result<number, CoreError>> {
    void kind;
    const response = await this.call({ kind: 'versionBannerByteLen' });
    if (!response.ok) return response;
    const value = response.value.value;
    return typeof value === 'number'
      ? ok(value)
      : err(coreError('CodecError', 'the native addon returned a non-numeric byte length'));
  }

  /** Kill the child. Idempotent. */
  dispose(): void {
    const child = this.#child;
    this.#child = null;
    this.#status = {
      kind: 'unavailable',
      reason: 'disposed',
      detail: 'NativeAddonHost.dispose() was called',
    };
    for (const [id, resolve] of this.#pending) {
      resolve({ id, ok: false, error: 'NativeAddonHost was disposed' });
    }
    this.#pending.clear();
    child?.kill();
  }
}
