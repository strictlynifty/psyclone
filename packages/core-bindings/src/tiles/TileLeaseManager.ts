/**
 * `TileLeaseManager` — component **C30** (`03` §4), and the guard against the trap
 * `CLAUDE.md` §9 names first.
 *
 * Spec: [`03-Architecture-Overview.md` §6.5] in full.
 *
 * # The hazard, restated so nobody has to rediscover it
 *
 * `WebAssembly.Memory.prototype.grow()` **detaches the existing `ArrayBuffer`**. Every
 * `Uint8Array` created over `memory.buffer` before the grow silently becomes a
 * zero-length view onto nothing. Under a non-shared memory this is a detach; under a
 * shared memory the old buffer stays valid but no longer maps the whole heap. Either
 * way, code that cached a view across an allocation is reading garbage or reading
 * nothing, **and it fails far from the cause**.
 *
 * > "This bites every WASM project exactly once, and it always costs a day."
 * > — `03` §6.5
 *
 * # The guard, in three parts, all mandatory
 *
 * 1. **Epoch stamping.** `psyclone-wasm` exports `memory_epoch()`, incremented in the
 *    one place that ever grows. Every {@link TileView} records the epoch it was minted
 *    at, and validates it on **every access** — not only on release. A mismatch throws
 *    `MemoryEpochStale` rather than returning wrong pixels.
 * 2. **Grow is deferred to a safepoint.** The core refuses to grow while a lease is
 *    open; the allocator returns `WouldGrow` (a `BudgetExceeded` error carrying
 *    `would_grow`), the scheduler drains the open leases — they are all short-lived by
 *    rule — and the grow happens at the top of the next job. See
 *    {@link TileLeaseManager.openLeaseCount}.
 * 3. **Views are scoped, never stored.** {@link withTiles} is the only supported access
 *    pattern. **A `TileView` is never held across an `await`.** That single sentence
 *    prevents the entire class of bug.
 *
 * `03` §6.5 also notes that an ESLint rule (`psyclone/no-escaping-tile-view`) forbids
 * assigning `TileView.bytes` to anything outliving the callback. That rule is a
 * Phase 1 deliverable; until it exists, part 3 is enforced at runtime here — an escaped
 * view throws on use, rather than silently working until the day it does not.
 */

import type { MemoryEpoch, TileCoord } from '@psyclone/shared-types';

import { countCrossing } from '../protocol/count.js';
import { coreError, type CoreError } from '../protocol/error.js';
import { err, ok, type Result } from '../protocol/result.js';
import type { WasmCore } from '../wasm/loadCore.js';

/** `03` §6.5's request shape. */
export interface TileLeaseRequest {
  readonly documentId: string;
  readonly store: number;
  readonly coords: readonly TileCoord[];
  readonly level: number;
  readonly intent: 'read' | 'readwrite';
}

/**
 * A window onto core-owned memory.
 *
 * `bytes` is a **getter**, not a field. That is the whole design: a field would be
 * captured once and read forever, which is exactly the bug. The getter re-validates the
 * epoch and the lease's liveness on every single access.
 */
export interface TileView {
  readonly coord: TileCoord;
  /** Bytes per row within the view. */
  readonly stride: number;
  /** The epoch this view was minted at. */
  readonly epoch: MemoryEpoch;
  /** @throws {TileViewStaleError} if the epoch moved or the lease was released. */
  readonly bytes: Uint8Array;
}

/** `03` §6.5's lease. */
export interface TileLease {
  readonly leaseId: string;
  readonly epoch: MemoryEpoch;
  readonly views: readonly TileView[];
  /** **MUST** be called. The core cannot grow memory or evict while a lease is open. */
  release(): void;
}

/**
 * Thrown when a view is used after its epoch went stale or its lease was released.
 *
 * This is a `throw` rather than a `Result`, and that is deliberate under ADR-021 rule 3:
 * `throw` is "reserved for programmer errors (invariant violations, impossible
 * states)", and holding a `TileView` across a grow is precisely a programmer error.
 * `03` §6.5 specifies the throw explicitly: "a mismatch throws
 * `CoreError { code: 'MemoryEpochStale' }` rather than returning wrong pixels."
 */
export class TileViewStaleError extends Error {
  readonly coreError: CoreError;

  constructor(coreErr: CoreError) {
    super(coreErr.message);
    this.name = 'TileViewStaleError';
    this.coreError = coreErr;
  }
}

interface LeaseRecord {
  id: string;
  epoch: number;
  released: boolean;
  /** Set by {@link TileLeaseManager.invalidateAll} so the throw names the real cause. */
  invalidationReason?: string;
}

let nextLeaseId = 0;

/** Component C30. One per document worker. */
export class TileLeaseManager {
  readonly #core: WasmCore;
  readonly #open = new Map<string, LeaseRecord>();

  constructor(core: WasmCore) {
    this.#core = core;
  }

  /** `03` §6.5 part 1. */
  currentEpoch(): MemoryEpoch {
    return this.#core.memoryEpoch() as MemoryEpoch;
  }

  /** How many leases are outstanding. Growth is forbidden while this is non-zero. */
  openLeaseCount(): number {
    return this.#open.size;
  }

  /**
   * Open a lease over a region of core memory.
   *
   * Phase 0 leases the scratch arena rather than real tiles, because `09` §4 Phase 0
   * puts tiles out of scope. The **lifecycle** is the real one — that is what has to
   * exist before the first tile does, because retrofitting it means auditing every
   * caller.
   */
  lease(request: TileLeaseRequest): Result<TileLease, CoreError> {
    countCrossing('jsWasm', 'psy_lease_open');
    const epoch = this.#core.exports.psy_lease_open();
    const id = `lease-${(nextLeaseId += 1)}`;
    const record: LeaseRecord = { id, epoch, released: false };
    this.#open.set(id, record);

    const ptr = this.#core.exports.scratch_ptr();
    const len = this.#core.exports.scratch_len();
    if (len === 0) {
      this.#releaseRecord(record);
      return err(
        coreError('BudgetExceeded', 'no scratch has been reserved; call reserveScratch first', {
          requested_coords: request.coords.length,
        }),
      );
    }

    // One view per requested coord, all over the same arena in Phase 0. The slicing is
    // what changes when real tiles arrive; the guard is not.
    const perView = Math.max(1, Math.floor(len / Math.max(1, request.coords.length)));
    const views: TileView[] = request.coords.map((coord, i) => {
      const offset = ptr + i * perView;
      const byteLength = Math.min(perView, len - i * perView);
      return this.#makeView(record, coord, offset, Math.max(0, byteLength), perView);
    });

    return ok({
      leaseId: id,
      epoch: epoch as MemoryEpoch,
      views,
      release: () => this.#releaseRecord(record),
    });
  }

  #makeView(
    record: LeaseRecord,
    coord: TileCoord,
    offset: number,
    byteLength: number,
    stride: number,
  ): TileView {
    const core = this.#core;
    return {
      coord,
      stride,
      epoch: record.epoch as MemoryEpoch,
      get bytes(): Uint8Array {
        // Epoch first, then liveness. Both are `MemoryEpochStale`, but a stale epoch is
        // the *more dangerous* diagnosis — it means the heap moved, so an unguarded
        // read would have returned wrong bytes rather than merely late ones. Reporting
        // the release when both hold would hide the interesting half.
        const now = core.exports.memory_epoch();
        if (now !== record.epoch) {
          throw new TileViewStaleError(
            coreError(
              'MemoryEpochStale',
              'TileView outlived a WebAssembly.Memory.grow(). Every Uint8Array made ' +
                'over memory.buffer before the grow is a view onto nothing. 03 §6.5.',
              { lease: record.id, mintedAtEpoch: record.epoch, currentEpoch: now },
            ),
          );
        }
        if (record.released) {
          throw new TileViewStaleError(
            coreError(
              'MemoryEpochStale',
              record.invalidationReason === undefined
                ? 'TileView used after its lease was released. 03 §6.5 part 3: views are ' +
                    'scoped to a withTiles() callback and never stored.'
                : `TileView used after the lease was invalidated: ${record.invalidationReason}. ` +
                    '03 §6.5 part 3: views are scoped to a withTiles() callback and never ' +
                    'stored — a view cannot outlive the instance that minted it.',
              { lease: record.id },
            ),
          );
        }
        // Constructed fresh on every access, over the *current* buffer. Caching this
        // is the bug; there is deliberately nowhere to cache it.
        return new Uint8Array(core.memory.buffer, offset, byteLength);
      },
    };
  }

  /**
   * Kill every outstanding lease at once, so any view that escaped its `withTiles()`
   * scope throws instead of reading memory that is about to stop meaning anything.
   *
   * Called by `WorkerHost.reloadCore()` (`03` §13.1) immediately before the WASM
   * instance is replaced. **This is not a convenience.** A fresh instance restarts
   * `memory_epoch()` at zero, so an escaped view stamped `epoch: 0` would pass the
   * epoch check against the *new* instance and return bytes from the old heap — the
   * `CLAUDE.md` §9 failure that "fails far from its cause and always costs a day". The
   * epoch guard cannot see a whole-instance swap; only this can.
   *
   * @returns how many leases were invalidated, for the reload report.
   */
  invalidateAll(reason: string): number {
    const n = this.#open.size;
    for (const record of [...this.#open.values()]) {
      // Mark released without calling back into the core: the instance may already be
      // poisoned or mid-teardown, and a call into a dead instance is exactly what
      // `03` §6.6 forbids.
      record.released = true;
      record.invalidationReason = reason;
      this.#open.delete(record.id);
    }
    return n;
  }

  #releaseRecord(record: LeaseRecord): void {
    if (record.released) return; // Idempotent: a double release is a client bug, not a crash.
    record.released = true;
    this.#open.delete(record.id);
    countCrossing('jsWasm', 'psy_lease_release');
    this.#core.exports.psy_lease_release();
  }

  /**
   * Reserve scratch, which is the only operation that can grow the heap.
   *
   * `03` §6.5 part 2 in action: while any lease is open this returns
   * `BudgetExceeded` with `would_grow` in the context, and **the epoch does not move**.
   * The caller drains its leases and retries at the next safepoint.
   */
  reserveScratch(
    bytes: number,
  ): Result<{ ptr: number; len: number; epoch: number; grew: boolean }, CoreError> {
    countCrossing('jsWasm', 'psy_scratch_reserve');
    const raw = this.#core.exports.psy_scratch_reserve(bytes);
    return decodeReserve(raw);
  }
}

// Kept local rather than imported to avoid a cycle with protocol/error.ts's own imports.
function decodeReserve(
  json: string,
): Result<{ ptr: number; len: number; epoch: number; grew: boolean }, CoreError> {
  const parsed = JSON.parse(json) as
    | { ok: 'true'; value: { ptr: number; len: number; epoch: number; grew: boolean } }
    | { ok: 'false'; error: CoreError };
  return parsed.ok === 'true' ? ok(parsed.value) : err(parsed.error);
}

/**
 * **The only supported access pattern** (`03` §6.5 part 3, verbatim shape).
 *
 * ```ts
 * await withTiles(manager, req, (views) => {
 *   // synchronous work only — never `await` in here
 * });
 * ```
 *
 * The callback is invoked synchronously and the lease is released in a `finally`, so a
 * throw inside the callback cannot leak a lease and wedge the allocator forever.
 *
 * `03` §6.5's signature returns a `Promise` because `leaseTiles` is async on the real
 * `CoreHandle`. The callback itself must stay synchronous: if it returns a thenable,
 * the lease would be released before the work finished, which is the failure this whole
 * module exists to prevent — so that case is rejected loudly.
 */
export async function withTiles<T>(
  manager: TileLeaseManager,
  request: TileLeaseRequest,
  fn: (views: readonly TileView[]) => T,
): Promise<Result<T, CoreError>> {
  const leased = manager.lease(request);
  if (!leased.ok) return leased;

  try {
    const result = fn(leased.value.views);
    if (isThenable(result)) {
      throw new TileViewStaleError(
        coreError(
          'MemoryEpochStale',
          'withTiles callback returned a thenable. A TileView is never held across an ' +
            'await (03 §6.5 part 3) — do the async work outside the scope and copy in ' +
            'or out inside it.',
          { lease: leased.value.leaseId },
        ),
      );
    }
    return ok(result);
  } finally {
    leased.value.release();
  }
}

function isThenable(v: unknown): v is PromiseLike<unknown> {
  return (
    typeof v === 'object' && v !== null && typeof (v as { then?: unknown }).then === 'function'
  );
}
