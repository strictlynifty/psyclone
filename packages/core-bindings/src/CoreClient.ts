/**
 * `CoreClient` — component **C27** (`03` §4). Implements {@link CoreHandle}.
 *
 * Spec: [`03-Architecture-Overview.md` §6.1, §6.3, §6.7].
 *
 * Three responsibilities, all of which exist in Phase 0 because all three are
 * properties of the *transport* rather than of any feature:
 *
 * 1. **Batching.** `03` §6.3: one open batch per document, flushed on the earliest of
 *    (a) the next `requestAnimationFrame`, (b) an explicit `flush()`, (c) 256 commands,
 *    (d) a 4 ms timer "so a burst arriving between frames does not wait a whole frame".
 * 2. **Ordering.** "Ordering is total per document and enforced by `seq`; a gap in
 *    `seq` is a **fatal** protocol error, not a recoverable one."
 * 3. **The handshake.** `03` §6.7's three-row table, run before the first command.
 */

import {
  PROTOCOL_VERSION as UI_PROTOCOL_VERSION,
  type BatchAck,
  type Command,
  type CommandBatch,
  type ProtocolVersion,
  type Query,
  type QueryResult,
} from '@psyclone/shared-types';

import type { CoreCapabilities, CoreHandle } from './CoreHandle.js';
import { coreError, decodeWireResult, type CoreError } from './protocol/error.js';
import { err, ok, type Result } from './protocol/result.js';
import { TileLeaseManager } from './tiles/TileLeaseManager.js';
import { DirectTransport, type CoreTransport } from './worker/transport.js';

/** `03` §6.3 flush trigger (c). */
const MAX_BATCH_COMMANDS = 256;
/** `03` §6.3 flush trigger (d). */
const BATCH_TIMER_MS = 4;

interface OpenBatch {
  commands: Command[];
  timer: ReturnType<typeof setTimeout> | null;
  rafHandle: number | null;
}

/** Raised when the core's protocol major differs. `03` §6.7: "Refuse to start … Mixing
 * majors is a packaging bug." */
export class ProtocolMismatchError extends Error {
  readonly coreError: CoreError;
  constructor(e: CoreError) {
    super(e.message);
    this.name = 'ProtocolMismatchError';
    this.coreError = e;
  }
}

export class CoreClient implements CoreHandle {
  readonly protocol: ProtocolVersion;
  readonly caps: CoreCapabilities;
  readonly tiles: TileLeaseManager | null;

  readonly #transport: CoreTransport;
  readonly #open = new Map<string, OpenBatch>();
  readonly #seq = new Map<string, number>();
  #nextBatchId = 0;
  #disposed = false;
  /**
   * `03` §6.6's Poison class, latched.
   *
   * "The instance is **dead**. No further calls are valid. … `Poisoned` is returned to
   * every in-flight promise." A transport that throws means a trap, an OOM or a dead
   * worker — the core's state is indeterminate from here, so continuing to call it is
   * how a corrupt document gets saved over a good one. `WorkerHost` is what clears
   * this, by replacing the instance.
   */
  #poisoned = false;

  private constructor(
    transport: CoreTransport,
    protocol: ProtocolVersion,
    caps: CoreCapabilities,
    tiles: TileLeaseManager | null,
  ) {
    this.#transport = transport;
    this.protocol = protocol;
    this.caps = caps;
    this.tiles = tiles;
  }

  /**
   * Instantiate and run `03` §6.7's handshake.
   *
   * @throws {ProtocolMismatchError} when the majors differ. This is one of ADR-021's
   *   sanctioned throws: a major mismatch is a *packaging* bug, i.e. a programmer
   *   error, not an expected failure the caller can handle.
   */
  static async create(transport: CoreTransport): Promise<CoreClient> {
    const frame = await transport.call('protocolVersion', '');
    const decoded = decodeWireResult<ProtocolVersion>(frame);
    if (!decoded.ok) {
      throw new ProtocolMismatchError(decoded.error);
    }
    const core = decoded.value;

    if (core.major !== UI_PROTOCOL_VERSION.major) {
      throw new ProtocolMismatchError(
        coreError(
          'ProtocolMismatch',
          `core protocol ${core.major}.${core.minor} is incompatible with UI protocol ` +
            `${UI_PROTOCOL_VERSION.major}.${UI_PROTOCOL_VERSION.minor}. 03 §6.7: mixing ` +
            `majors is a packaging bug.`,
          { coreMajor: core.major, uiMajor: UI_PROTOCOL_VERSION.major },
        ),
      );
    }
    // 03 §6.7 row 3: core minor < UI minor starts "only if every command the UI intends
    // to send is in the core's supportedCommands bitset". Phase 0's command set is one
    // variant, present since 0.1, so there is nothing to negotiate yet — the bitset
    // lands with the second command.

    const tiles =
      transport instanceof DirectTransport ? new TileLeaseManager(transport.core) : null;

    return new CoreClient(transport, core, capabilitiesForPhase0(), tiles);
  }

  async versionBanner(): Promise<Result<string, CoreError>> {
    if (this.#disposed || this.#poisoned) return err(this.#deadError());
    // Returned as a bare string, not a WireResult — it is the one call that must work
    // before the handshake completes (see psyclone-wasm).
    try {
      return ok(await this.#transport.call('versionBanner', ''));
    } catch (cause) {
      return err(this.#poison(cause));
    }
  }

  async query<Q extends Query>(q: Q): Promise<Result<QueryResult, CoreError>> {
    if (this.#disposed || this.#poisoned) return err(this.#deadError());
    try {
      const frame = await this.#transport.call('query', JSON.stringify(q));
      return decodeWireResult<QueryResult>(frame);
    } catch (cause) {
      return err(this.#poison(cause));
    }
  }

  async submit(batch: CommandBatch): Promise<Result<BatchAck, CoreError>> {
    if (this.#disposed || this.#poisoned) return err(this.#deadError());
    try {
      const frame = await this.#transport.call('submit', JSON.stringify(batch));
      return decodeWireResult<BatchAck>(frame);
    } catch (cause) {
      return err(this.#poison(cause));
    }
  }

  /** P3-15: rustybuzz shape with optional host face bytes (base64). */
  async shapeText(request: {
    text: string;
    fontSize: number;
    fontB64?: string | null;
    faceIndex?: number;
  }): Promise<
    Result<
      {
        glyphIds: number[];
        advances: number[];
        fontSize: number;
        xOffsets: number[];
        yOffsets: number[];
      },
      CoreError
    >
  > {
    if (this.#disposed || this.#poisoned) return err(this.#deadError());
    try {
      const frame = await this.#transport.call(
        'shapeText',
        JSON.stringify({
          text: request.text,
          fontSize: request.fontSize,
          fontB64: request.fontB64 ?? null,
          faceIndex: request.faceIndex ?? 0,
        }),
      );
      return decodeWireResult(frame);
    } catch (cause) {
      return err(this.#poison(cause));
    }
  }

  /** P6-02: play a recorded Action JSON against DocTree + paint host. */
  async playAction(action: {
    name: string;
    steps: readonly {
      commandId: string;
      params?: Record<string, unknown>;
      enabled?: boolean;
      modal?: boolean;
    }[];
  }): Promise<Result<boolean, CoreError>> {
    if (this.#disposed || this.#poisoned) return err(this.#deadError());
    try {
      const frame = await this.#transport.call(
        'playAction',
        JSON.stringify({
          name: action.name,
          steps: action.steps.map((s) => ({
            commandId: s.commandId,
            params: s.params ?? {},
            enabled: s.enabled !== false,
            modal: s.modal === true,
          })),
        }),
      );
      return decodeWireResult(frame);
    } catch (cause) {
      return err(this.#poison(cause));
    }
  }

  /** P6-15: coarse artboard op on DocTree membership/geometry. */
  async artboardOp(
    request: Record<string, unknown>,
  ): Promise<Result<unknown, CoreError>> {
    if (this.#disposed || this.#poisoned) return err(this.#deadError());
    try {
      const frame = await this.#transport.call(
        'artboardOp',
        JSON.stringify(request),
      );
      return decodeWireResult(frame);
    } catch (cause) {
      return err(this.#poison(cause));
    }
  }

  /** `03` §6.3's batching. */
  enqueue(documentId: string, command: Command): void {
    let open = this.#open.get(documentId);
    if (open === undefined) {
      open = { commands: [], timer: null, rafHandle: null };
      this.#open.set(documentId, open);
    }
    open.commands.push(command);

    // (c) 256 commands.
    if (open.commands.length >= MAX_BATCH_COMMANDS) {
      void this.flush(documentId);
      return;
    }
    // (a) the next rAF, where there is one.
    if (open.rafHandle === null && typeof requestAnimationFrame === 'function') {
      open.rafHandle = requestAnimationFrame(() => {
        void this.flush(documentId);
      });
    }
    // (d) a 4 ms timer, "so a burst arriving between frames does not wait a whole
    // frame". Both are armed; whichever fires first wins and the other is cleared.
    open.timer ??= setTimeout(() => {
      void this.flush(documentId);
    }, BATCH_TIMER_MS);
  }

  /** `03` §6.3 flush trigger (b). Returns `null` when there was nothing queued. */
  async flush(documentId: string): Promise<Result<BatchAck, CoreError> | null> {
    const open = this.#open.get(documentId);
    if (open === undefined || open.commands.length === 0) return null;

    if (open.timer !== null) clearTimeout(open.timer);
    if (open.rafHandle !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(open.rafHandle);
    }
    this.#open.delete(documentId);

    const seq = (this.#seq.get(documentId) ?? 0) + 1;
    this.#seq.set(documentId, seq);

    const batch: CommandBatch = {
      batchId: `b-${(this.#nextBatchId += 1)}`,
      documentId,
      baseRevision: null,
      transaction: 'atomic',
      history: { kind: 'none' },
      commands: open.commands,
      deadlineMs: null,
      seq,
    };
    return this.submit(batch);
  }

  /** Whether the instance is dead (`03` §6.6). Cleared only by replacing it. */
  isPoisoned(): boolean {
    return this.#poisoned;
  }

  #poison(cause: unknown): CoreError {
    this.#poisoned = true;
    return coreError('Poisoned', `core instance is dead: ${String(cause)}`, {
      detail: String(cause),
    });
  }

  #deadError(): CoreError {
    return this.#disposed
      ? coreError('Poisoned', 'CoreClient has been disposed; no further calls are valid')
      : coreError(
          'Poisoned',
          'core instance is poisoned; WorkerHost must respawn it before further calls ' +
            '(03 §6.6, §9.6)',
        );
  }

  /** How many commands are waiting. Test and HUD affordance; the batching triggers are
   * otherwise invisible, and `10` §8.1 wants each one asserted independently. */
  pendingCommandCount(documentId: string): number {
    return this.#open.get(documentId)?.commands.length ?? 0;
  }

  /**
   * The same count across every open batch — `03` §14.2's "Job queue depth per tier",
   * read by the perf HUD (**P0-31**).
   *
   * Untiered on purpose: the tiers are `03` §10.1's and they arrive with the scheduler
   * in **P1-24**. What exists before then is one queue — commands buffered against
   * `03` §6.3's four flush triggers — and reporting it as one number is the honest
   * shape. The HUD reads this and never the private map, so P1-24 replaces the source
   * without touching the HUD.
   */
  pendingCommandTotal(): number {
    let total = 0;
    for (const [, open] of this.#open) total += open.commands.length;
    return total;
  }

  async dispose(): Promise<void> {
    this.#disposed = true;
    for (const [, open] of this.#open) {
      if (open.timer !== null) clearTimeout(open.timer);
      if (open.rafHandle !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(open.rafHandle);
      }
    }
    this.#open.clear();
    await this.#transport.dispose();
  }
}

/**
 * `03` §6.2's capability report, answered honestly for Phase 0.
 *
 * Spine C6: `SharedArrayBuffer` is **feature-detected**, never assumed. The threading
 * mode is read from `crossOriginIsolated`, which is exactly what `09` §4 Phase 0 exit
 * criterion 11 asserts in the packaged app.
 */
function capabilitiesForPhase0(): CoreCapabilities {
  const isolated =
    typeof globalThis === 'object' &&
    (globalThis as unknown as { crossOriginIsolated?: boolean }).crossOriginIsolated === true;
  return {
    threading: isolated ? 'shared' : 'isolated',
    simd: false,
    gpu: 'none',
    maxBitDepth: 8,
    nativeAddon: false,
    scratch: 'memory',
    tileCacheBudgetBytes: 0,
  };
}
