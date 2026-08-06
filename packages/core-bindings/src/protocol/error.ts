/**
 * `CoreError` construction, wire decoding and classification.
 *
 * Spec: [`03-Architecture-Overview.md` §6.6], **ADR-021**.
 *
 * The error *codes* are generated from `crates/psyclone-protocol` (ADR-021 rule 2's
 * "generated table shared by Rust and TypeScript"), so they cannot drift. This module
 * only adds the behaviour `03` §6.6's class table describes.
 */

import {
  PSY_ERROR_CODES,
  PSY_ERROR_RETRYABLE,
  type PsyError,
  type PsyErrorCode,
} from '@psyclone/shared-types';

import { err, type Result } from './result.js';

/** `03` §6.6's `CoreError` is `PsyError` on the wire. One name, two documents. */
export type CoreError = PsyError;

/** Mint a `CoreError` locally — for failures that happen on the TypeScript side of the
 * boundary (transport death, a malformed frame) and never reached Rust. */
export function coreError(
  code: PsyErrorCode,
  message: string,
  context: Readonly<Record<string, string | number>> = {},
): CoreError {
  return {
    code,
    numericCode: PSY_ERROR_CODES[code] ?? 0,
    message,
    userMessage: null,
    retryable: PSY_ERROR_RETRYABLE[code] ?? false,
    context: { ...context },
    commandIndex: null,
  };
}

/**
 * Decode the `{"ok":"true"|"false", ...}` envelope `psyclone-wasm` produces.
 *
 * Note the string discriminant: `serde`'s internally-tagged representation needs the
 * tag to be a string, so the wire carries `"true"`/`"false"` and this is the one place
 * that knows it. Everything above this line sees a boolean `ok`.
 */
export function decodeWireResult<T>(json: string): Result<T, CoreError> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch (cause) {
    return err(
      coreError('Internal', 'core returned a frame that is not JSON', {
        detail: String(cause),
        // Truncated: a frame can be large, and this string ends up in a log.
        frame: json.slice(0, 256),
      }),
    );
  }

  if (typeof parsed !== 'object' || parsed === null || !('ok' in parsed)) {
    return err(
      coreError('ProtocolMismatch', 'core frame has no `ok` discriminant', {
        frame: json.slice(0, 256),
      }),
    );
  }

  const frame = parsed as { ok: unknown; value?: unknown; error?: unknown };
  if (frame.ok === 'true' || frame.ok === true) {
    return { ok: true, value: frame.value as T };
  }
  if (isCoreError(frame.error)) {
    return err(frame.error);
  }
  return err(
    coreError('ProtocolMismatch', 'core reported a failure with no structured error', {
      frame: json.slice(0, 256),
    }),
  );
}

/** Structural check — the wire is untrusted even when we wrote both sides. */
export function isCoreError(value: unknown): value is CoreError {
  if (typeof value !== 'object' || value === null) return false;
  const e = value as Partial<CoreError>;
  return typeof e.code === 'string' && typeof e.message === 'string';
}

/**
 * `03` §6.6's poison class: "The instance is **dead**. No further calls are valid."
 *
 * Separated from `retryable` because they answer different questions — a `Poisoned`
 * instance is not retryable *and* requires a worker teardown, respawn and journal
 * replay, which is `WorkerHost`'s job rather than the caller's.
 */
export function isPoison(e: CoreError): boolean {
  return e.code === 'Poisoned' || e.code === 'Internal';
}

/**
 * `03` §6.6: "`Cancelled` never surfaces to the user." A superseded viewport job is not
 * an error path, and a UI that shows a toast for one is a UI that trains its users to
 * ignore toasts.
 */
export function isUserVisible(e: CoreError): boolean {
  return e.code !== 'Cancelled';
}

/** A developer-facing one-liner. `userMessage` is the localisation key for anything a
 * user actually sees; this is for logs and bug reports. */
export function formatCoreError(e: CoreError): string {
  const ctx = Object.entries(e.context ?? {})
    .map(([k, v]) => `${k}=${String(v)}`)
    .join(' ');
  const at = e.commandIndex === null ? '' : ` at command ${e.commandIndex}`;
  return `${e.code}(${e.numericCode})${at}: ${e.message}${ctx ? ` [${ctx}]` : ''}`;
}
