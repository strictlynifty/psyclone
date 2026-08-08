/**
 * The transport under `CoreClient`.
 *
 * Spec: [`03-Architecture-Overview.md` §5.2] (threads inside a document renderer),
 * §6.1, `09` §5 days 3–4.
 *
 * `09` §5 sequences this deliberately: **day 3** gets a Rust function rendering in
 * React through a direct call; **day 4** turns that into "the real topology:
 * `CoreClient` on the main thread, a document worker holding the wasm instance,
 * `postMessage` with a transfer list". Both survive as transports rather than one
 * replacing the other, because {@link DirectTransport} is what makes `10` §8's
 * cross-boundary tests runnable in Vitest without a worker, and `10` §8 insists those
 * run against a real WASM build.
 *
 * `09` §5.1 explains why the order matters: "The boundary before the shell … If
 * `CoreClient` cannot be made to work, that is a day-4 discovery, not a month-4 one."
 */

import type { LogRecord } from '@psyclone/shared-types';

import { logger } from '../log.js';
import { countCrossing } from '../protocol/count.js';
import type { WasmCore } from '../wasm/loadCore.js';

/** Boundary calls the Phase 0+ transport carries (additive; P3-15 shapeText; P6-02 playAction; P6-15 artboardOp). */
export type CoreCallKind =
  | 'versionBanner'
  | 'protocolVersion'
  | 'query'
  | 'submit'
  | 'shapeText'
  | 'playAction'
  | 'artboardOp';

/**
 * One crossing. Returns the raw JSON frame; decoding is the client's job, so that a
 * worker transport does not have to understand the protocol to forward it.
 */
export interface CoreTransport {
  readonly kind: 'direct' | 'worker';
  call(fn: CoreCallKind, payload: string): Promise<string>;
  dispose(): Promise<void>;
}

/**
 * Same-thread transport. The wasm instance lives in the caller's thread.
 *
 * Legitimate uses: Vitest (`10` §8), the CLI (Phase 6), and a fallback when a module
 * worker cannot be constructed. **Not** legitimate as the renderer's steady state —
 * `03` §5.2 puts the core in a document worker so that a 40 ms composite does not
 * block input.
 */
export class DirectTransport implements CoreTransport {
  readonly kind = 'direct' as const;
  readonly #core: WasmCore;

  constructor(core: WasmCore) {
    this.#core = core;
  }

  /** The underlying core, for the lease manager. Not part of `CoreTransport`: a worker
   * transport genuinely cannot offer this, and pretending otherwise would let a caller
   * write code that only works in one topology. */
  get core(): WasmCore {
    return this.#core;
  }

  call(fn: CoreCallKind, payload: string): Promise<string> {
    countCrossing('jsWasm', `direct:${fn}`, payload.length);
    const e = this.#core.exports;
    switch (fn) {
      case 'versionBanner':
        return Promise.resolve(e.psy_version_banner());
      case 'protocolVersion':
        return Promise.resolve(e.psy_protocol_version());
      case 'query':
        return Promise.resolve(e.psy_query(payload));
      case 'submit':
        return Promise.resolve(e.psy_submit(payload));
      case 'shapeText':
        return Promise.resolve(
          (
            e as typeof e & {
              psy_shape_text?: (p: string) => string;
            }
          ).psy_shape_text?.(payload) ??
            JSON.stringify({
              ok: false,
              error: {
                code: 'Internal',
                message: 'psy_shape_text not in this wasm build',
              },
            }),
        );
      case 'playAction':
        return Promise.resolve(
          (
            e as typeof e & {
              psy_play_action?: (p: string) => string;
            }
          ).psy_play_action?.(payload) ??
            JSON.stringify({
              ok: false,
              error: {
                code: 'Internal',
                message: 'psy_play_action not in this wasm build',
              },
            }),
        );
      case 'artboardOp':
        return Promise.resolve(
          (
            e as typeof e & {
              psy_artboard_op?: (p: string) => string;
            }
          ).psy_artboard_op?.(payload) ??
            JSON.stringify({
              ok: false,
              error: {
                code: 'Internal',
                message: 'psy_artboard_op not in this wasm build',
              },
            }),
        );
    }
  }

  dispose(): Promise<void> {
    return Promise.resolve();
  }
}

/** Frames exchanged with the document worker. */
export interface WorkerRequest {
  readonly id: number;
  readonly fn: CoreCallKind;
  readonly payload: string;
}

/** A worker reply. `error` is set only for transport-level failures — a *core* failure
 * arrives inside `frame` as `{"ok":"false", ...}`, because ADR-021 rule 3 keeps
 * expected failures out of the exception channel end to end. */
export interface WorkerResponse {
  readonly id: number;
  readonly frame?: string;
  readonly error?: string;
}

/** Sent by the worker once the wasm instance is live. */
export interface WorkerReadyMessage {
  readonly type: 'ready';
  readonly ok: boolean;
  readonly error?: string;
}

/**
 * Log records forwarded from the worker to the renderer — `09` §4 **P0-20**.
 *
 * `03` §14.1 wants "a single chronological log covers both languages"; it has to cover
 * both *threads* too, because the core and therefore every core record live in the
 * worker while the Diagnostics panel and the export button live in the renderer. The
 * worker drains the core's ring on ADR-022's 250 ms timer and forwards what it merged.
 */
export interface WorkerLogMessage {
  readonly type: 'log';
  readonly records: readonly LogRecord[];
}

/**
 * Document-worker transport — `03` §5.2's real topology.
 *
 * `09` §4 Phase 0 exit criterion 3 is satisfied only through this one: the string must
 * cross "renderer → worker → wasm and back."
 */
export class WorkerTransport implements CoreTransport {
  readonly kind = 'worker' as const;
  readonly #worker: Worker;
  readonly #pending = new Map<number, (r: WorkerResponse) => void>();
  #nextId = 0;
  #ready: Promise<void>;

  private constructor(worker: Worker) {
    this.#worker = worker;
    this.#ready = new Promise<void>((resolve, reject) => {
      const onReady = (ev: MessageEvent) => {
        const msg = ev.data as WorkerReadyMessage | WorkerResponse;
        if ('type' in msg && msg.type === 'ready') {
          this.#worker.removeEventListener('message', onReady);
          if (msg.ok) resolve();
          else reject(new Error(msg.error ?? 'document worker failed to start'));
        }
      };
      this.#worker.addEventListener('message', onReady);
      this.#worker.addEventListener('error', (ev) => {
        reject(new Error(`document worker error: ${ev.message}`));
      });
    });

    this.#worker.addEventListener('message', (ev: MessageEvent) => {
      // P0-20: the worker's half of the log stream, merged into the renderer's logger
      // so one export covers both languages and both threads (`03` §14.1).
      const maybeLog = ev.data as WorkerLogMessage;
      if (maybeLog?.type === 'log' && Array.isArray(maybeLog.records)) {
        logger.merge(maybeLog.records);
        return;
      }
      const msg = ev.data as WorkerResponse;
      if (typeof msg?.id !== 'number') return;
      const resolve = this.#pending.get(msg.id);
      if (resolve) {
        this.#pending.delete(msg.id);
        resolve(msg);
      }
    });
  }

  /** Wrap an already-constructed `Worker`. The caller constructs it so that the
   * bundler can see the `new Worker(new URL(...), { type: 'module' })` form, which is
   * what lets Vite emit the worker chunk. */
  static async attach(worker: Worker): Promise<WorkerTransport> {
    const t = new WorkerTransport(worker);
    await t.#ready;
    return t;
  }

  async call(fn: CoreCallKind, payload: string): Promise<string> {
    await this.#ready;
    const id = (this.#nextId += 1);
    countCrossing('workerMessage', `worker:${fn}`, payload.length);
    const reply = await new Promise<WorkerResponse>((resolve) => {
      this.#pending.set(id, resolve);
      const req: WorkerRequest = { id, fn, payload };
      this.#worker.postMessage(req);
    });
    if (reply.error !== undefined) {
      // Transport death, not a core failure. `03` §6.6's poison class.
      throw new Error(reply.error);
    }
    return reply.frame ?? '';
  }

  dispose(): Promise<void> {
    this.#worker.terminate();
    this.#pending.clear();
    return Promise.resolve();
  }
}
