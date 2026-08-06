/**
 * The structured logging bridge, TypeScript half — `09` §4 **P0-20**.
 *
 * Spec: [`03-Architecture-Overview.md` §14.1] and **ADR-022**.
 *
 * > "One log model across Rust and TypeScript. Rust uses `tracing` with a custom `Layer`
 * > that emits records into a ring buffer in WASM memory; `@psyclone/core-bindings`
 * > **drains it on a 250 ms timer and merges it into the TS logger's stream, so a single
 * > chronological log covers both languages.**"
 *
 * The Rust half is `crates/psyclone-core/src/log.rs`; {@link LogRecord} is generated from
 * `crates/psyclone-protocol/src/log.rs`, so the two languages cannot disagree about the
 * shape of a record.
 *
 * # Three rules
 *
 * 1. **No user content, ever** (`03` §14.1) — no filenames (a stable hash instead), no
 *    layer names, no text-layer contents, no clipboard data. Not enforceable by a type;
 *    enforced at call sites and backstopped by ADR-022 showing the user the diagnostic
 *    bundle in full before anything is sent.
 * 2. **No network egress** (ADR-022) — "No analytics, no heartbeats, no usage counters
 *    leaving the machine." This module writes to memory and to whatever sinks the host
 *    installs. It has no transport and must never grow one.
 * 3. **One chronological stream.** Core records carry the core's `performance.now()`
 *    timestamp; TS records carry this side's. Same clock, same origin, so a merge is a
 *    sort — see {@link Logger.merge}.
 */

import {
  LOG_DRAIN_INTERVAL_MS,
  LOG_HOST_RING_RECORDS,
  type LogLevel,
  type LogRecord,
  type LogSource,
  type LogValue,
} from '@psyclone/shared-types';

/**
 * The minimum a log source has to offer: the drain export.
 *
 * Structural rather than `WasmCore` so the document worker — which holds the raw
 * `wasm-bindgen` glue module and no `WebAssembly.Memory` handle — can drain without
 * fabricating a `WasmCore`. A `WasmCore` satisfies it.
 */
export interface CoreLogSource {
  readonly exports: { psy_log_drain(): string };
}

/** Level order, so `>=` is a filter. Mirrors `LogLevel`'s Rust `Ord`. */
const LEVEL_RANK: Readonly<Record<LogLevel, number>> = {
  trace: 0,
  debug: 1,
  info: 2,
  warn: 3,
  error: 4,
};

/** A consumer of records: a console sink, a file writer, the Diagnostics panel. */
export type LogSink = (record: LogRecord) => void;

function nowMs(): number {
  return globalThis.performance?.now() ?? Date.now();
}

/**
 * The merged, both-languages log ring — `03` §14.1's "5 000-record in-memory ring the
 * user can export as a single file with one click".
 *
 * Bounded by record count rather than bytes (the core's ring is the byte-bounded one,
 * ADR-022's 4 MiB): on this side the records are already-parsed objects and a count is
 * both cheaper to enforce and easier to explain in a support conversation.
 */
export class Logger {
  readonly capacity: number;

  #records: LogRecord[] = [];
  #minLevel: LogLevel = 'info';
  #sinks = new Set<LogSink>();
  #dropped = 0;

  constructor(options: { capacity?: number; minLevel?: LogLevel } = {}) {
    this.capacity = options.capacity ?? LOG_HOST_RING_RECORDS;
    this.#minLevel = options.minLevel ?? 'info';
  }

  /** ADR-022: "Levels default to `info`", settable at runtime without a restart. */
  get minLevel(): LogLevel {
    return this.#minLevel;
  }
  setMinLevel(level: LogLevel): void {
    this.#minLevel = level;
  }

  /** Whether a record at `level` would be kept. */
  enabled(level: LogLevel): boolean {
    return LEVEL_RANK[level] >= LEVEL_RANK[this.#minLevel];
  }

  /** How many records have been evicted for capacity since construction. */
  get dropped(): number {
    return this.#dropped;
  }

  /** Append one record, in chronological position. */
  log(record: LogRecord): void {
    if (!this.enabled(record.level)) return;
    this.#insert(record);
    for (const sink of this.#sinks) sink(record);
  }

  /** Build and append a record from this side (`src: 'renderer'` by default). */
  emit(
    level: LogLevel,
    scope: string,
    msg: string,
    fields?: Record<string, LogValue>,
    src: LogSource = 'renderer',
  ): void {
    if (!this.enabled(level)) return;
    this.log({ t: nowMs(), level, src, scope, msg, fields: fields ?? {}, docId: null });
  }

  /** @see {@link emit} */
  trace(scope: string, msg: string, fields?: Record<string, LogValue>): void {
    this.emit('trace', scope, msg, fields);
  }
  /** @see {@link emit} */
  debug(scope: string, msg: string, fields?: Record<string, LogValue>): void {
    this.emit('debug', scope, msg, fields);
  }
  /** @see {@link emit} */
  info(scope: string, msg: string, fields?: Record<string, LogValue>): void {
    this.emit('info', scope, msg, fields);
  }
  /** @see {@link emit} */
  warn(scope: string, msg: string, fields?: Record<string, LogValue>): void {
    this.emit('warn', scope, msg, fields);
  }
  /** @see {@link emit} */
  error(scope: string, msg: string, fields?: Record<string, LogValue>): void {
    this.emit('error', scope, msg, fields);
  }

  /**
   * Merge a batch drained from the core.
   *
   * The batch is already ordered oldest-first, and both sides read the same
   * `performance.now()` origin, so the merge is an ordered insert rather than a re-sort
   * of the whole ring. Records that arrive out of order — a core record stamped before a
   * TS record that was logged while the drain was in flight — land in the right place,
   * which is the entire point of "a single chronological log covers both languages".
   *
   * The level filter is **not** applied here: the core already applied its own threshold
   * before the record entered its ring, and filtering twice would silently drop records
   * a developer explicitly asked the core for through `psy_log_set_level`.
   */
  merge(records: readonly LogRecord[]): void {
    for (const record of records) {
      this.#insert(record);
      for (const sink of this.#sinks) sink(record);
    }
  }

  /** Every record held, oldest first. */
  records(): readonly LogRecord[] {
    return this.#records;
  }

  /** How many records are held. */
  get length(): number {
    return this.#records.length;
  }

  /**
   * Subscribe to new records. Returns an unsubscribe.
   *
   * **Not for React.** Spine Rule 2: a sink that calls `setState` puts React on a path
   * that a per-frame `warn` can drive. The Diagnostics panel reads {@link records} on an
   * interval instead.
   */
  subscribe(sink: LogSink): () => void {
    this.#sinks.add(sink);
    return () => this.#sinks.delete(sink);
  }

  /** Everything as one JSON document — `03` §14.1's one-click export. */
  export(): string {
    return JSON.stringify(this.#records);
  }

  /** Drop every record. */
  clear(): void {
    this.#records = [];
    this.#dropped = 0;
  }

  #insert(record: LogRecord): void {
    const last = this.#records[this.#records.length - 1];
    if (last === undefined || last.t <= record.t) {
      this.#records.push(record);
    } else {
      // Out of order: binary-search the insertion point. Rare — it happens only when a
      // core drain overlaps a local log — so the cost is paid where it belongs.
      let lo = 0;
      let hi = this.#records.length;
      while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        const at = this.#records[mid];
        if (at !== undefined && at.t <= record.t) lo = mid + 1;
        else hi = mid;
      }
      this.#records.splice(lo, 0, record);
    }
    while (this.#records.length > this.capacity) {
      this.#records.shift();
      this.#dropped += 1;
    }
  }
}

/**
 * The process-wide logger.
 *
 * A singleton for the same reason the frame recorder is one: records are emitted from
 * wherever something happens, and threading a logger through the boundary's signatures
 * would put diagnostics in the API.
 */
export const logger = new Logger();

/**
 * Parse a JSON batch from the core and merge it.
 *
 * Tolerant on purpose: a malformed batch is logged as a warning and dropped rather than
 * thrown. This function is called from the **panic hook** (see
 * {@link installCoreLogBridge}), and a throw there would replace a reportable panic with
 * an unreportable one.
 */
export function mergeCoreLogJson(json: string, into: Logger = logger): number {
  if (json === '' || json === '[]') return 0;
  try {
    const parsed: unknown = JSON.parse(json);
    if (!Array.isArray(parsed)) return 0;
    const records = parsed as LogRecord[];
    into.merge(records);
    return records.length;
  } catch (cause) {
    into.emit('warn', 'core.log', 'could not parse a log batch from the core', {
      detail: String(cause),
    });
    return 0;
  }
}

/**
 * Drain the core's ring once. **One crossing**, regardless of how many records.
 *
 * Returns how many records were merged.
 */
export function drainCoreLog(core: CoreLogSource, into: Logger = logger): number {
  return mergeCoreLogJson(core.exports.psy_log_drain(), into);
}

/**
 * Start `03` §14.1's 250 ms drain timer. Returns a stop function.
 *
 * 250 ms rather than per-frame because a log is not a frame-path artefact: at 120 Hz a
 * per-frame drain would spend 120 of `08` §B.4.5's crossings per second on diagnostics,
 * and ADR-022's ring exists precisely so records can wait.
 *
 * The final drain on stop is deliberate: the records that matter most are usually the
 * ones written just before a shutdown.
 */
export function startCoreLogDrain(
  core: CoreLogSource,
  options: { intervalMs?: number; logger?: Logger } = {},
): () => void {
  const into = options.logger ?? logger;
  const interval = options.intervalMs ?? LOG_DRAIN_INTERVAL_MS;
  const handle = setInterval(() => {
    drainCoreLog(core, into);
  }, interval);
  // Node keeps the process alive for a pending timer; a diagnostics timer must not be
  // the reason a CLI never exits.
  (handle as unknown as { unref?: () => void }).unref?.();
  return () => {
    clearInterval(handle);
    drainCoreLog(core, into);
  };
}

/**
 * The host bindings the core calls into: the panic sink and the log-batch sink.
 *
 * **This is the wasm Poison path** (ADR-027, `03` §6.6 item 1). On
 * `wasm32-unknown-unknown` a `panic!` traps: `catch_unwind` does not catch, linear memory
 * is left indeterminate, and `CoreClient` latches `Poisoned` so that **no later call may
 * touch the instance** — including a later log drain. The core's panic hook therefore
 * pushes the panic record, drains the whole ring and pushes it *through this callback*
 * before returning into the trap. By the time the host sees the `RuntimeError`, the log
 * is already here.
 *
 * `10` §8.1's `panic_poisons_and_recovers` and
 * `packages/core-bindings/test/log.test.ts` assert exactly that ordering.
 */
export function coreLogBridge(into: Logger = logger): {
  onCorePanic: (message: string) => void;
  onCoreLogBatch: (json: string) => void;
} {
  return {
    onCorePanic: (message) => {
      into.emit(
        'error',
        'core.panic',
        // ADR-021 rule 1 holds on native targets; on wasm the instance is gone
        // (ADR-027). The record says which, because "the app survived" and "the
        // document survived" are different claims.
        `core panic reported through the hook: ${message}`,
        { poison: true },
        'core',
      );
    },
    onCoreLogBatch: (json) => {
      mergeCoreLogJson(json, into);
    },
  };
}

/**
 * A console sink, off by default.
 *
 * `03` §14.1 sends logs to a rotating file and an in-memory ring, not to the console;
 * this exists so `pnpm dev` shows warnings without the Diagnostics panel being built yet.
 */
export function installConsoleSink(minLevel: LogLevel = 'warn', into: Logger = logger): () => void {
  return into.subscribe((r) => {
    if (LEVEL_RANK[r.level] < LEVEL_RANK[minLevel]) return;
    const line = `[psyclone/${r.src}] ${r.scope}: ${r.msg}`;
    if (r.level === 'error') console.error(line, r.fields);
    else if (r.level === 'warn') console.warn(line, r.fields);
    else console.info(line, r.fields);
  });
}
