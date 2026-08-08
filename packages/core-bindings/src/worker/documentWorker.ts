/**
 * The document worker — component **C29** `CoreProxy` (`03` §4).
 *
 * Spec: [`03-Architecture-Overview.md` §5.2], §6.1. "Workers are the default execution
 * context for anything > 4 ms" (Spine §4), and the wasm instance — which owns the
 * entire tile store — lives here rather than on the renderer's main thread.
 *
 * `09` §5 day 4's exit condition: "`Version` resolves through renderer → worker → wasm
 * → worker → renderer, and a forced `PsyError::Internal` arrives as a typed `Result`
 * failure, not an exception."
 *
 * This module is loaded as a module worker. It must not import React, the UI, or
 * anything from `apps/` — `03` §2.1's dependency rule, enforced by
 * `eslint-plugin-boundaries`.
 */

import { coreLogBridge, logger, startCoreLogDrain } from '../log.js';
import { installHostBindings } from '../wasm/loadCore.js';
import type {
  WorkerLogMessage,
  WorkerReadyMessage,
  WorkerRequest,
  WorkerResponse,
} from './transport.js';

/* eslint-disable @typescript-eslint/consistent-type-imports */
type WasmModule = typeof import('../../wasm/psyclone_wasm.js');
/* eslint-enable @typescript-eslint/consistent-type-imports */

let core: WasmModule | null = null;

const post = (msg: WorkerResponse | WorkerReadyMessage | WorkerLogMessage): void => {
  (globalThis as unknown as { postMessage: (m: unknown) => void }).postMessage(msg);
};

async function boot(): Promise<void> {
  try {
    // P0-20 / ADR-022: the core's `tracing` ring is drained into this worker's logger,
    // so one chronological log covers both languages (`03` §14.1). The panic hook
    // pushes its batch through the same bridge **before the trap** (ADR-027) — by the
    // time the `RuntimeError` reaches the message handler below, the log is already
    // here, which is what makes a wasm panic reportable at all.
    installHostBindings(coreLogBridge(logger));
    // `03` §14.1's "single chronological log covers both languages" spans threads too:
    // records logged in the worker are forwarded to the renderer's logger, which is the
    // one the Diagnostics panel exports. One message per drain, not per record.
    logger.subscribe((record) => {
      post({ type: 'log', records: [record] });
    });
    const glue: WasmModule = await import('../../wasm/psyclone_wasm.js');
    await glue.default();
    core = glue;
    // `03` §14.1's 250 ms timer. One crossing per drain, no matter how many records.
    stopLogDrain = startCoreLogDrain({ exports: glue }, { logger });
    post({ type: 'ready', ok: true });
  } catch (cause) {
    post({ type: 'ready', ok: false, error: String(cause) });
  }
}

/** Stops the 250 ms log drain. Held so a teardown can cancel it (`WorkerHost`, P0-26). */
let stopLogDrain: (() => void) | null = null;

/** Stop draining and flush what is left. Called by `WorkerHost` before termination. */
export function stopDiagnostics(): void {
  stopLogDrain?.();
  stopLogDrain = null;
}

globalThis.addEventListener('message', (ev: MessageEvent) => {
  const req = ev.data as WorkerRequest;
  if (typeof req?.id !== 'number' || typeof req.fn !== 'string') return;

  if (core === null) {
    post({ id: req.id, error: 'document worker received a call before the core was ready' });
    return;
  }

  try {
    let frame: string;
    switch (req.fn) {
      case 'versionBanner':
        frame = core.psy_version_banner();
        break;
      case 'protocolVersion':
        frame = core.psy_protocol_version();
        break;
      case 'query':
        frame = core.psy_query(req.payload);
        break;
      case 'submit':
        frame = core.psy_submit(req.payload);
        break;
      case 'shapeText': {
        const shape = (
          core as WasmModule & {
            psy_shape_text?: (p: string) => string;
          }
        ).psy_shape_text;
        if (!shape) {
          post({ id: req.id, error: 'psy_shape_text not in this wasm build' });
          return;
        }
        frame = shape(req.payload);
        break;
      }
      case 'playAction': {
        const play = (
          core as WasmModule & {
            psy_play_action?: (p: string) => string;
          }
        ).psy_play_action;
        if (!play) {
          post({ id: req.id, error: 'psy_play_action not in this wasm build' });
          return;
        }
        frame = play(req.payload);
        break;
      }
      case 'artboardOp': {
        const ab = (
          core as WasmModule & {
            psy_artboard_op?: (p: string) => string;
          }
        ).psy_artboard_op;
        if (!ab) {
          post({ id: req.id, error: 'psy_artboard_op not in this wasm build' });
          return;
        }
        frame = ab(req.payload);
        break;
      }
      default:
        post({ id: req.id, error: `unknown call ${String(req.fn)}` });
        return;
    }
    post({ id: req.id, frame });
  } catch (cause) {
    // Reaching here means the *glue* threw — a trap, an OOM, a detached memory. That is
    // `03` §6.6's poison class: the instance is dead and `WorkerHost` must respawn it.
    // ADR-021's `catch_unwind` handles ordinary Rust panics one layer down and they
    // never arrive here.
    post({ id: req.id, error: `core instance poisoned: ${String(cause)}` });
  }
});

void boot();
