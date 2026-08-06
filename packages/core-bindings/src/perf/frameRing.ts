/**
 * The TypeScript half of the frame-timing harness — `09` §4 **P0-17**.
 *
 * Spec: [`08-Performance-and-Tech-Decisions.md` §B.4.1], §B.4.2, §B.4.3.
 *
 * > "A fixed-size ring buffer of the last **600 frames** (5 s at 120 Hz), allocated
 * > once, never resized, written from **both Rust and TypeScript into the same shared
 * > record** … In release builds the counters are plain integer increments — cheap
 * > enough to leave on permanently, which is the point: **the harness is not a debug
 * > build feature**, because the frames that matter happen on users' machines."
 *
 * # "The same shared record"
 *
 * Literally the same type: {@link FrameRecord} is generated from
 * `crates/psyclone-protocol/src/perf.rs` into `@psyclone/shared-types`, as is the
 * {@link Phase} enum and the ring's capacity. Neither side declares its own copy, so a
 * field added in Rust appears here as a type error until it is written, which is the
 * only version of "they agree" that survives a year.
 *
 * They do not share *memory*: this side owns the frame timeline because this side is
 * where `requestAnimationFrame` and `performance.now()` are, the core owns what only the
 * core can see, and the core's record for a frame crosses in **one** call per frame
 * (`psy_perf_frame`) and is merged by {@link FrameRecorder.mergeCore}. A per-phase call
 * into wasm would be exactly the per-object chatter Spine Rule 3 forbids.
 *
 * # Two rules this file is built around
 *
 * 1. **No allocation per frame.** Every record and every phase span is created once at
 *    construction and mutated in place. `recent()` hands back live objects; only
 *    `snapshot()` copies, and only the trace exporter calls it.
 * 2. **React never sees this.** Spine Rule 2 / CLAUDE.md §9: "a state update from a
 *    per-frame callback silently puts React in the render loop." This module lives in
 *    `@psyclone/core-bindings`, where importing React is a lint error, and it exposes no
 *    subscription — the HUD *polls* it from its own rAF callback and draws to a canvas
 *    (`03` §14.2: "The HUD is an overlay canvas, not a React tree").
 */

import {
  FRAME_RING_CAPACITY,
  PHASES_IN_ORDER,
  PHASE_COUNT,
  type BoundaryClass,
  type FrameRecord,
  type Phase,
  type PhaseSpan,
} from '@psyclone/shared-types';

/** `08` §B.4.3's Frame section: "p50 / p95 / max frame time over the last 600 frames". */
export interface FrameTimeStats {
  /** Median frame time, µs. */
  readonly p50Us: number;
  /** 95th percentile, µs — the number `08` B.1's budgets gate on. */
  readonly p95Us: number;
  /** Worst frame in the window, µs. */
  readonly maxUs: number;
  /** How many frames were summarised. */
  readonly samples: number;
}

/** Index of each phase in `FrameRecord.phases`. Built once from the generated order. */
const PHASE_INDEX: ReadonlyMap<Phase, number> = new Map(PHASES_IN_ORDER.map((p, i) => [p, i]));

/** `performance.now()` where it exists, `Date.now()` where it does not. Monotonic-ish. */
function defaultNowUs(): number {
  const perf = (globalThis as { performance?: { now?: () => number } }).performance;
  return typeof perf?.now === 'function' ? perf.now() * 1000 : Date.now() * 1000;
}

function emptySpan(): PhaseSpan {
  return { beginUs: 0, totalUs: 0, entries: 0 };
}

function emptyRecord(): FrameRecord {
  return {
    frameId: 0,
    beginTsUs: 0,
    presentTsUs: 0,
    phases: Array.from({ length: PHASE_COUNT }, emptySpan),
    inputEvents: 0,
    coalescedSamples: 0,
    dabs: 0,
    tilesDirtied: 0,
    tilesComposited: 0,
    drawCalls: 0,
    pipelineSwitches: 0,
    bindSwitches: 0,
    bytesUploaded: 0,
    bytesDownloaded: 0,
    bytesScratchIo: 0,
    crossingsJsWasm: 0,
    crossingsWorker: 0,
    crossingsIpc: 0,
    gpuNs: 0,
    gpuNsValid: false,
    cache: {
      residentBytes: 0,
      logicalBytes: 0,
      budgetBytes: 0,
      pinnedBytes: 0,
      hits: 0,
      misses: 0,
      evictions: 0,
    },
    mipLevel: 0,
    backend: 'none',
  };
}

/**
 * Reset a record in place.
 *
 * **Field by field, deliberately.** `Object.assign(r, emptyRecord())` reads better and
 * allocates a record plus seventeen `PhaseSpan`s **per frame**, which is exactly the
 * per-frame allocation `08` §B.4.1's "allocated once, never resized" exists to avoid —
 * 2 040 short-lived objects per second at 120 Hz, all of them garbage. The spans and the
 * cache object are mutated rather than replaced for the same reason.
 */
function clearRecord(r: FrameRecord): void {
  r.frameId = 0;
  r.beginTsUs = 0;
  r.presentTsUs = 0;
  r.inputEvents = 0;
  r.coalescedSamples = 0;
  r.dabs = 0;
  r.tilesDirtied = 0;
  r.tilesComposited = 0;
  r.drawCalls = 0;
  r.pipelineSwitches = 0;
  r.bindSwitches = 0;
  r.bytesUploaded = 0;
  r.bytesDownloaded = 0;
  r.bytesScratchIo = 0;
  r.crossingsJsWasm = 0;
  r.crossingsWorker = 0;
  r.crossingsIpc = 0;
  r.gpuNs = 0;
  r.gpuNsValid = false;
  r.mipLevel = 0;
  r.backend = 'none';
  const cache = r.cache;
  cache.residentBytes = 0;
  cache.logicalBytes = 0;
  cache.budgetBytes = 0;
  cache.pinnedBytes = 0;
  cache.hits = 0;
  cache.misses = 0;
  cache.evictions = 0;
  for (const span of r.phases) {
    span.beginUs = 0;
    span.totalUs = 0;
    span.entries = 0;
  }
}

/**
 * A fixed ring of {@link FrameRecord}s, written from TypeScript.
 *
 * One instance per document renderer; {@link frameRecorder} is that instance. The class
 * is exported so tests can have their own and so a second surface (the CLI in Phase 6)
 * is not forced through a module singleton.
 */
export class FrameRecorder {
  /** `08` §B.4.1's 600 frames, from the generated constant. */
  readonly capacity: number;

  readonly #slots: FrameRecord[];
  readonly #now: () => number;
  #write = 0;
  #closed = 0;
  #open = false;
  #nextFrameId = 0;
  #crossingBytes = 0;

  constructor(options: { capacity?: number; nowUs?: () => number } = {}) {
    this.capacity = options.capacity ?? FRAME_RING_CAPACITY;
    this.#now = options.nowUs ?? defaultNowUs;
    // Allocated once, never resized (§B.4.1).
    this.#slots = Array.from({ length: this.capacity }, emptyRecord);
  }

  /**
   * Open a frame. Call from the top of the `requestAnimationFrame` callback.
   *
   * `frameId` defaults to a monotonic counter and `beginTsUs` to the clock, so the
   * common case is a bare `beginFrame()`.
   */
  beginFrame(frameId?: number, beginTsUs?: number): void {
    if (this.#open) this.#advance();
    const slot = this.#slots[this.#write];
    if (slot === undefined) return;
    clearRecord(slot);
    slot.frameId = frameId ?? this.#nextFrameId;
    slot.beginTsUs = beginTsUs ?? this.#now();
    this.#nextFrameId = slot.frameId + 1;
    this.#open = true;
  }

  /**
   * Record one occupancy of a phase (`08` §B.4.2), in absolute µs.
   *
   * Re-entering a phase accumulates: `totalUs` sums, `entries` counts, `beginUs` keeps
   * the first entry. Summing rather than taking last-minus-first is what keeps the
   * numbers meaningful once phases interleave.
   */
  phase(phase: Phase, beginUs: number, endUs: number): void {
    const slot = this.#ensureOpen();
    if (slot === undefined) return;
    const idx = PHASE_INDEX.get(phase);
    if (idx === undefined) return;
    const span = slot.phases[idx];
    if (span === undefined) return;
    if (span.entries === 0) span.beginUs = Math.max(0, beginUs - slot.beginTsUs);
    span.totalUs += Math.max(0, endUs - beginUs);
    span.entries += 1;
  }

  /**
   * **`08` §B.4.5.** Count one boundary crossing and its payload bytes.
   *
   * The bytes go to {@link crossingBytes}, a session total, **not** into
   * `bytesUploaded`: §B.4.1's byte fields are cost centre 2's GPU and scratch traffic,
   * and there is no per-boundary byte field in the record to put a payload size in.
   * Registered as OQ-08-14; the Rust ring does the same thing for the same reason.
   */
  count(cls: BoundaryClass, bytes = 0): void {
    const slot = this.#ensureOpen();
    this.#crossingBytes += bytes;
    if (slot === undefined) return;
    if (cls === 'jsWasm') slot.crossingsJsWasm += 1;
    else if (cls === 'workerMessage') slot.crossingsWorker += 1;
    else slot.crossingsIpc += 1;
  }

  /** Session-cumulative boundary payload bytes (`08` §B.4.5). */
  get crossingBytes(): number {
    return this.#crossingBytes;
  }

  /**
   * Mutate the open frame directly — the counters with no dedicated method (`dabs`,
   * `drawCalls`, the GPU fields, `cache`).
   */
  withCurrent<T>(fn: (record: FrameRecord) => T): T | undefined {
    const slot = this.#ensureOpen();
    return slot === undefined ? undefined : fn(slot);
  }

  /**
   * Merge the core's record for the same frame (`psy_perf_frame`'s return value).
   *
   * **`crossingsJsWasm` is replaced, not summed.** P0-19 wraps *every* `#[wasm_bindgen]`
   * export in a counter, so the core sees every JS→WASM call including the ones this
   * side never routed through {@link count} — the worker calls the exports directly.
   * The core's figure is therefore the complete one, and adding this side's partial
   * count on top would double-count exactly the calls that are instrumented on both
   * sides. Worker and IPC crossings are invisible to Rust and stay from this side.
   *
   * Everything else is summed: each side counted what only it could see.
   *
   * A record whose `frameId` does not match the open frame is still merged, with the
   * mismatch left visible in the counters rather than silently dropped: dropping it
   * would hide a real desync between the two rings, which is worth knowing about.
   */
  mergeCore(core: FrameRecord): void {
    const slot = this.#ensureOpen();
    if (slot === undefined) return;
    slot.crossingsJsWasm = core.crossingsJsWasm;
    slot.crossingsWorker += core.crossingsWorker;
    slot.crossingsIpc += core.crossingsIpc;
    slot.bytesUploaded += core.bytesUploaded;
    slot.bytesDownloaded += core.bytesDownloaded;
    slot.bytesScratchIo += core.bytesScratchIo;
    slot.dabs += core.dabs;
    slot.tilesDirtied += core.tilesDirtied;
    slot.tilesComposited += core.tilesComposited;
    if (core.cache.residentBytes > 0 || core.cache.budgetBytes > 0) {
      // Copied field by field rather than `slot.cache = { ...core.cache }`: the record
      // objects are reused for the life of the ring, and replacing the cache object
      // would allocate one per frame (§B.4.1).
      const into = slot.cache;
      const from = core.cache;
      into.residentBytes = from.residentBytes;
      into.logicalBytes = from.logicalBytes;
      into.budgetBytes = from.budgetBytes;
      into.pinnedBytes = from.pinnedBytes;
      into.hits = from.hits;
      into.misses = from.misses;
      into.evictions = from.evictions;
    }
    for (let i = 0; i < PHASE_COUNT; i += 1) {
      const from = core.phases[i];
      const into = slot.phases[i];
      if (from === undefined || into === undefined || from.entries === 0) continue;
      if (into.entries === 0) into.beginUs = from.beginUs;
      into.totalUs += from.totalUs;
      into.entries += from.entries;
    }
  }

  /** Close the frame. Returns the completed record — a **live** object (see `snapshot`). */
  endFrame(presentTsUs?: number): FrameRecord | null {
    if (!this.#open) return null;
    const slot = this.#slots[this.#write];
    if (slot === undefined) return null;
    slot.presentTsUs = presentTsUs ?? this.#now();
    this.#advance();
    return slot;
  }

  /** The frame being written, or `null`. */
  current(): FrameRecord | null {
    return this.#open ? (this.#slots[this.#write] ?? null) : null;
  }

  /** Whether a frame is open. */
  get isOpen(): boolean {
    return this.#open;
  }

  /** Frames closed since construction — not capped at the capacity. */
  get framesClosed(): number {
    return this.#closed;
  }

  /** How many closed frames the ring holds. */
  get length(): number {
    return Math.min(this.#closed, this.capacity);
  }

  /**
   * Visit the last `n` closed frames, **newest first**, without allocating.
   *
   * The records are live and will be overwritten once the ring wraps. That is the
   * point — the HUD reads them inside the same frame it draws.
   */
  forEachRecent(n: number, fn: (record: FrameRecord) => void): void {
    const have = this.length;
    const count = Math.min(n, have);
    for (let i = 0; i < count; i += 1) {
      const idx = (this.#write + this.capacity - 1 - i) % this.capacity;
      const r = this.#slots[idx];
      if (r !== undefined) fn(r);
    }
  }

  /** The last `n` closed frames, newest first. Live objects. */
  recent(n: number): FrameRecord[] {
    const out: FrameRecord[] = [];
    this.forEachRecent(n, (r) => out.push(r));
    return out;
  }

  /**
   * Deep copies of the last `n` frames — for `Help > Export Performance Trace` and
   * ADR-022's diagnostic bundle, which outlive the ring.
   */
  snapshot(n = this.capacity): FrameRecord[] {
    return this.recent(n).map((r) => ({
      ...r,
      phases: r.phases.map((p) => ({ ...p })),
      cache: { ...r.cache },
    }));
  }

  /** p50 / p95 / max over the last `n` closed frames, in µs (`08` §B.4.3). */
  stats(n = this.capacity): FrameTimeStats {
    const durations: number[] = [];
    this.forEachRecent(n, (r) => durations.push(Math.max(0, r.presentTsUs - r.beginTsUs)));
    if (durations.length === 0) return { p50Us: 0, p95Us: 0, maxUs: 0, samples: 0 };
    durations.sort((a, b) => a - b);
    const at = (q: number): number => {
      const rank = Math.min(durations.length - 1, Math.round(q * (durations.length - 1)));
      return durations[rank] ?? 0;
    };
    return {
      p50Us: at(0.5),
      p95Us: at(0.95),
      maxUs: durations[durations.length - 1] ?? 0,
      samples: durations.length,
    };
  }

  /** Clear every slot and counter. Tests, and `Help > Reset counters`. */
  reset(): void {
    for (const slot of this.#slots) clearRecord(slot);
    this.#write = 0;
    this.#closed = 0;
    this.#open = false;
    this.#nextFrameId = 0;
    this.#crossingBytes = 0;
  }

  /**
   * Open an implicit frame so a crossing counted between frames is not lost — the same
   * rule the Rust ring follows, for the same reason: a call that happened crossed the
   * boundary whether or not a frame was open.
   */
  #ensureOpen(): FrameRecord | undefined {
    if (!this.#open) this.beginFrame();
    return this.#slots[this.#write];
  }

  #advance(): void {
    this.#write = (this.#write + 1) % this.capacity;
    this.#closed += 1;
    this.#open = false;
  }
}

/**
 * The process-wide recorder.
 *
 * A module singleton because `08` §B.4.5's counters are written from wherever a crossing
 * happens — the transport, the loader, the lease manager — and threading a recorder
 * through each of them would put an instrumentation parameter in every signature on the
 * boundary.
 */
export const frameRecorder = new FrameRecorder();
