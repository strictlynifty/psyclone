/**
 * `WorkerHost` — **P0-26**, the supervisor role inside **C27** (`03` §4).
 *
 * Spec: [`03-Architecture-Overview.md` §13.1] item 3, [§6.6] (the Poison class —
 * "`WorkerHost` tears down the worker, spawns a fresh one … `Poisoned` is returned to
 * every in-flight promise"), [§6.5] (the memory-epoch guard), **OQ-03-08**.
 *
 * # What shipped, and why it is the fallback
 *
 * `09` §4 P0-26 reads: *"`WorkerHost.reloadCore()` — state-preserving Rust hot swap.
 * **Timeboxed to 3 days**; fall back to reload-and-reopen."* `09` §4's risk table names
 * the trigger precisely — *"Day 3 of P0-26 with no serialisation path in sight"* — and
 * OQ-03-08 records the same condition: *"if the writer is not ready, fall back to
 * reload-and-reopen."*
 *
 * **The writer is not ready, and cannot be in Phase 0.** `03` §13.1 specifies the
 * state-preserving path as "serialises the open document through **the same `.psy`
 * writer used for autosave**". `09` §4's Phase 0 scope-out is "Tiles. Pixels of any
 * kind." and `01` puts `.psy` in Phase 4; `crates/psyclone-core/src/psy/` is a module
 * stub. There is no document to serialise and nothing to serialise it with, so a
 * "state-preserving" implementation in Phase 0 would preserve nothing and would be a
 * lie in a function name.
 *
 * So this ships **reload-and-reopen**, with the seam for the real thing cut in one
 * place: {@link CoreStateSerializer}. Phase 4 supplies a `.psy`-backed implementation,
 * {@link WorkerHost.reloadCore} starts reporting `mode: 'state-preserving'`, and no
 * caller changes. The Phase 0 implementation
 * ({@link unavailableStateSerializer}) reports *why* it cannot preserve state rather
 * than silently returning an empty snapshot — `02` P7, honest degradation.
 *
 * # The trap this class exists to not fall into
 *
 * CLAUDE.md §9, first entry, and `03` §6.5: **a core reload invalidates every view.**
 * A `TileView` is a `Uint8Array` over one instance's linear memory, stamped with that
 * instance's `memory_epoch()`. A fresh instance starts its epoch at zero again, so a
 * view that survived the swap would validate against the *new* instance's epoch and
 * return bytes from the old heap — plausible, wrong pixels, failing far from the cause.
 *
 * Two mechanisms, both mandatory:
 *
 * 1. **A reload with an outstanding lease is refused**, with `MemoryEpochStale` naming
 *    the trap. `03` §6.5 part 2 already makes leases short-lived and drains them at a
 *    safepoint; a reload is a safepoint.
 * 2. **Every lease on the outgoing instance is invalidated** before it is dropped
 *    ({@link TileLeaseManager.invalidateAll}), so an escaped view throws instead of
 *    reading a dead heap. This is the belt to part 1's braces, and it is what makes a
 *    *poisoned* reload safe — a poisoned instance's lease bookkeeping cannot be
 *    trusted, so that path forces rather than refuses.
 *
 * The host also keeps a monotonic {@link WorkerHost.generation}: unlike the wasm
 * `memory_epoch()`, it does not restart, so "was this value produced before the swap?"
 * has an answer that survives the swap.
 */

import { CoreClient } from '../CoreClient.js';
import type { Unsubscribe } from '../CoreHandle.js';
import { coreError, type CoreError } from '../protocol/error.js';
import { err, ok, type Result } from '../protocol/result.js';
import type { CoreTransport } from './transport.js';

/** Builds a fresh transport — a new worker, or a new same-thread instance. */
export type TransportFactory = () => Promise<CoreTransport>;

/**
 * What a reload managed to carry across.
 *
 * Phase 0 always produces `{ kind: 'unavailable' }`. The shape is fixed now because
 * `03` §13.1's contract ("document state survives a Rust rebuild") is what Phase 4
 * has to satisfy, and a snapshot type invented later would not match the call sites.
 */
export type CoreStateSnapshot =
  | { readonly kind: 'unavailable'; readonly reason: string }
  | {
      readonly kind: 'preserved';
      /** One opaque `.psy` blob per open document, plus the id to reopen it under. */
      readonly documents: readonly { readonly documentId: string; readonly psy: Uint8Array }[];
    };

/**
 * The seam between reload-and-reopen and the real state-preserving swap.
 *
 * `03` §13.1 names the mechanism — the `.psy` writer used for autosave — so this
 * interface is deliberately shaped like that writer and nothing else. It is **not** a
 * general serialization hook: adding a second implementation that captures state some
 * other way would give the dev loop and autosave two different notions of "the
 * document", which is how they drift.
 */
export interface CoreStateSerializer {
  /** Whether {@link capture} can do anything. `false` selects reload-and-reopen. */
  readonly available: boolean;
  /** Why, in one sentence, when `available` is `false`. Surfaced in the report. */
  readonly reason: string;
  capture(client: CoreClient): Promise<Result<CoreStateSnapshot, CoreError>>;
  restore(client: CoreClient, snapshot: CoreStateSnapshot): Promise<Result<number, CoreError>>;
}

/**
 * Phase 0's serializer: honest about doing nothing.
 *
 * It is not a no-op that pretends to succeed. `capture` returns an `unavailable`
 * snapshot carrying the reason, `restore` refuses one, and
 * {@link ReloadReport.preserved} therefore reads `false` — which is what a developer
 * watching the About box needs to know when their unsaved work does not come back.
 */
export const unavailableStateSerializer: CoreStateSerializer = {
  available: false,
  reason:
    '`03` §13.1 specifies the state-preserving swap as "serialises the open document ' +
    'through the same `.psy` writer used for autosave". The `.psy` writer is Phase 4 ' +
    '(`01`), and `09` §4 puts tiles and pixels out of Phase 0 scope entirely — so ' +
    'there is nothing to serialise and nothing to serialise it with. OQ-03-08 and ' +
    "`09` §4's risk table both name reload-and-reopen as the sanctioned fallback.",
  capture(): Promise<Result<CoreStateSnapshot, CoreError>> {
    return Promise.resolve(
      ok<CoreStateSnapshot>({ kind: 'unavailable', reason: unavailableStateSerializer.reason }),
    );
  },
  restore(): Promise<Result<number, CoreError>> {
    return Promise.resolve(
      err(
        coreError('UnsupportedFeature', 'no state serializer is available in Phase 0', {
          reason: unavailableStateSerializer.reason,
        }),
      ),
    );
  },
};

/** How a completed reload actually behaved. `mode` is observed, never assumed. */
export interface ReloadReport {
  /**
   * `'state-preserving'` only when a snapshot was captured **and** restored.
   * Phase 0 always reports `'reload-and-reopen'`.
   */
  readonly mode: 'state-preserving' | 'reload-and-reopen';
  /** Host generation after the swap. Monotonic; unlike `memory_epoch()` it never resets. */
  readonly generation: number;
  /** Whether document state actually survived. */
  readonly preserved: boolean;
  /** How many documents were reopened from the snapshot. Always `0` in Phase 0. */
  readonly reopenedDocuments: number;
  /** Whether the outgoing instance was poisoned (`03` §6.6) rather than merely stale. */
  readonly recoveredFromPoison: boolean;
  /** The banner before and after. `09` §4's demo script item 7 watches these differ. */
  readonly previousBanner: string | null;
  readonly banner: string | null;
  readonly durationMs: number;
  /** Why the mode was what it was, for a log line the developer can act on. */
  readonly notes: readonly string[];
}

export interface WorkerHostOptions {
  /** Defaults to {@link unavailableStateSerializer}. */
  readonly serializer?: CoreStateSerializer;
  /**
   * Force a reload even with leases outstanding. **Do not set this.** It exists so the
   * poison path — where lease bookkeeping is untrustworthy by definition — can take the
   * same code path, and so the regression test can prove the guard is load-bearing.
   */
  readonly force?: boolean;
}

/**
 * Owns the core instance and replaces it on demand.
 *
 * Not a `CoreHandle`: `03` §4 gives C27 both roles, but they have different lifetimes.
 * The client is replaced by a reload; the host is not. A caller that stored the client
 * across a reload would be holding a disposed instance, so {@link WorkerHost.client} is
 * a getter and never a field to copy.
 */
export class WorkerHost {
  readonly #factory: TransportFactory;
  readonly #serializer: CoreStateSerializer;
  readonly #listeners = new Set<(r: ReloadReport) => void>();

  #client: CoreClient;
  #transport: CoreTransport;
  #generation = 0;
  #reloading: Promise<Result<ReloadReport, CoreError>> | null = null;
  #disposed = false;

  private constructor(
    factory: TransportFactory,
    transport: CoreTransport,
    client: CoreClient,
    serializer: CoreStateSerializer,
  ) {
    this.#factory = factory;
    this.#transport = transport;
    this.#client = client;
    this.#serializer = serializer;
  }

  /** Spawn the first instance and run `03` §6.7's handshake. */
  static async start(
    factory: TransportFactory,
    options: WorkerHostOptions = {},
  ): Promise<WorkerHost> {
    const transport = await factory();
    const client = await CoreClient.create(transport);
    return new WorkerHost(
      factory,
      transport,
      client,
      options.serializer ?? unavailableStateSerializer,
    );
  }

  /** The live client. **Never store this across a reload** — it is replaced. */
  get client(): CoreClient {
    return this.#client;
  }

  /**
   * How many times the core has been replaced.
   *
   * The wasm `memory_epoch()` restarts at zero in a fresh instance, so it cannot answer
   * "is this value from before the swap?". This can, and does not wrap.
   */
  get generation(): number {
    return this.#generation;
  }

  /** Whether the current instance is dead (`03` §6.6). Cleared by {@link reloadCore}. */
  isPoisoned(): boolean {
    return this.#client.isPoisoned();
  }

  /** Notified after every successful reload — this is how the About box updates without
   * the window reloading (`09` §4's demo script, item 7). */
  onReload(listener: (report: ReloadReport) => void): Unsubscribe {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  /**
   * Replace the core instance with a freshly loaded one.
   *
   * `03` §13.1 item 3's dev-loop contract, and `03` §6.6's poison-recovery path — they
   * are the same operation, so they are the same method.
   *
   * Returns `Err(MemoryEpochStale)` **without touching the instance** when a tile lease
   * is outstanding: the caller must drain its leases (they are short-lived by rule,
   * `03` §6.5 part 2) and retry at the next safepoint. That refusal is the point of the
   * method, not an inconvenience in it — see the class doc.
   *
   * Concurrent calls share one in-flight reload rather than racing two respawns.
   */
  reloadCore(options: WorkerHostOptions = {}): Promise<Result<ReloadReport, CoreError>> {
    if (this.#disposed) {
      return Promise.resolve(
        err(coreError('Poisoned', 'WorkerHost has been disposed; it cannot reload')),
      );
    }
    this.#reloading ??= this.#doReload(options).finally(() => {
      this.#reloading = null;
    });
    return this.#reloading;
  }

  async #doReload(options: WorkerHostOptions): Promise<Result<ReloadReport, CoreError>> {
    const started = nowMs();
    const notes: string[] = [];
    const outgoing = this.#client;
    const outgoingTransport = this.#transport;
    const poisoned = outgoing.isPoisoned();

    // ---- the memory-epoch guard (CLAUDE.md §9, `03` §6.5) ------------------
    const openLeases = outgoing.tiles?.openLeaseCount() ?? 0;
    // A poisoned instance's bookkeeping is not evidence of anything — the trap left
    // linear memory in an arbitrary state — so that path forces through rather than
    // trusting a count it cannot trust.
    const force = options.force === true || poisoned;
    if (openLeases > 0 && !force) {
      return err(
        coreError(
          'MemoryEpochStale',
          `refusing to reload the core with ${openLeases} tile lease(s) outstanding. A ` +
            `reload replaces the WebAssembly instance, so every TileView minted against ` +
            `the old one becomes a window onto a dead heap — and because a fresh ` +
            `instance restarts memory_epoch() at zero, the epoch check would not catch ` +
            `it. Drain the leases (03 §6.5 part 2 makes them short-lived) and retry.`,
          { openLeases, generation: this.#generation },
        ),
      );
    }
    if (openLeases > 0) {
      notes.push(
        `${openLeases} lease(s) were open and were force-invalidated; any surviving ` +
          `TileView now throws MemoryEpochStale on use rather than reading a dead heap.`,
      );
    }

    // The banner before, so the developer can see the string change (demo script 7).
    let previousBanner: string | null = null;
    if (!poisoned) {
      const before = await outgoing.versionBanner();
      previousBanner = before.ok ? before.value : null;
    }

    // ---- capture --------------------------------------------------------
    let snapshot: CoreStateSnapshot = { kind: 'unavailable', reason: this.#serializer.reason };
    if (this.#serializer.available && !poisoned) {
      const captured = await this.#serializer.capture(outgoing);
      if (captured.ok) snapshot = captured.value;
      else
        notes.push(
          `state capture failed, falling back to reload-and-reopen: ${captured.error.message}`,
        );
    } else if (poisoned) {
      notes.push(
        'the outgoing instance was poisoned (`03` §6.6), so no state could be captured ' +
          'from it — a trap leaves linear memory in an arbitrary state and reading it ' +
          'would produce plausible wrong data. Journal replay is `03` §9.6, Phase 3.',
      );
    } else {
      notes.push(this.#serializer.reason);
    }

    // ---- tear down ------------------------------------------------------
    // Order matters: invalidate views BEFORE the instance goes away, so a view used
    // during teardown throws rather than racing a disposal.
    outgoing.tiles?.invalidateAll(
      'the core instance is being replaced by WorkerHost.reloadCore() (03 §13.1)',
    );
    try {
      await outgoing.dispose();
    } catch (cause) {
      notes.push(`disposing the outgoing instance threw (ignored): ${String(cause)}`);
    }
    try {
      await outgoingTransport.dispose();
    } catch {
      /* `CoreClient.dispose()` already disposed it; a second call is idempotent. */
    }

    // ---- respawn --------------------------------------------------------
    let transport: CoreTransport;
    let client: CoreClient;
    try {
      transport = await this.#factory();
      client = await CoreClient.create(transport);
    } catch (cause) {
      // The old instance is gone and the new one did not arrive. Say so precisely:
      // this is the one failure mode of a hot swap that leaves the app with no core.
      return err(
        coreError(
          'Poisoned',
          `the core could not be respawned; the previous instance has already been torn ` +
            `down and the host has no live core. Cause: ${String(cause)}`,
          { generation: this.#generation },
        ),
      );
    }

    this.#transport = transport;
    this.#client = client;
    this.#generation += 1;

    // ---- restore --------------------------------------------------------
    let reopened = 0;
    let preserved = false;
    if (snapshot.kind === 'preserved') {
      const restored = await this.#serializer.restore(client, snapshot);
      if (restored.ok) {
        reopened = restored.value;
        preserved = true;
      } else {
        notes.push(`state restore failed after the swap: ${restored.error.message}`);
      }
    }

    const after = await client.versionBanner();
    const report: ReloadReport = {
      mode: preserved ? 'state-preserving' : 'reload-and-reopen',
      generation: this.#generation,
      preserved,
      reopenedDocuments: reopened,
      recoveredFromPoison: poisoned,
      previousBanner,
      banner: after.ok ? after.value : null,
      durationMs: Math.round((nowMs() - started) * 1000) / 1000,
      notes,
    };

    for (const listener of this.#listeners) {
      try {
        listener(report);
      } catch (cause) {
        // A listener that throws must not break the swap — the core is already live.
        console.error(`[psyclone] WorkerHost reload listener threw: ${String(cause)}`);
      }
    }
    return ok(report);
  }

  /** Tear down for good. The host is not reusable afterwards. */
  async dispose(): Promise<void> {
    if (this.#disposed) return;
    this.#disposed = true;
    this.#listeners.clear();
    this.#client.tiles?.invalidateAll('WorkerHost was disposed');
    await this.#client.dispose();
  }
}

function nowMs(): number {
  const perf = (globalThis as { performance?: { now(): number } }).performance;
  return perf === undefined ? Date.now() : perf.now();
}
