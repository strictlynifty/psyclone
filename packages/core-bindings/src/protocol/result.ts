/**
 * The discriminated-union `Result<T, E>`.
 *
 * Spec: **ADR-021 rule 3** — "TypeScript uses a discriminated union `Result<T, E>` for
 * expected failures — file not found, unsupported colour mode, out of memory,
 * cancelled. `throw` is reserved for programmer errors (invariant violations,
 * impossible states) and is **never used for control flow across a boundary**."
 *
 * `03` §6.6 says the same from the other side: "Errors are **values, not exceptions**."
 *
 * The point of the type, rather than the convention, is that ADR-021's option table
 * rejects "exceptions in TS, `Result` in Rust, converted at the edge" precisely because
 * "the conversion is invisible in TS type signatures, so callers do not know what can
 * fail". A `Promise<Result<T, CoreError>>` says so in the signature.
 */

import type { PsyError } from '@psyclone/shared-types';

/** Success. */
export interface Ok<T> {
  readonly ok: true;
  readonly value: T;
}

/** Expected failure. */
export interface Err<E> {
  readonly ok: false;
  readonly error: E;
}

/** ADR-021 rule 3. */
export type Result<T, E = PsyError> = Ok<T> | Err<E>;

/** Construct a success. */
export const ok = <T>(value: T): Ok<T> => ({ ok: true, value });

/** Construct a failure. */
export const err = <E>(error: E): Err<E> => ({ ok: false, error });

/** Narrowing helper. */
export const isOk = <T, E>(r: Result<T, E>): r is Ok<T> => r.ok;

/** Narrowing helper. */
export const isErr = <T, E>(r: Result<T, E>): r is Err<E> => !r.ok;

/** Map the success value, leaving a failure untouched. */
export function mapOk<T, U, E>(r: Result<T, E>, f: (value: T) => U): Result<U, E> {
  return r.ok ? ok(f(r.value)) : r;
}

/**
 * Take the value or throw.
 *
 * Deliberately verbose to use, and deliberately named after what it does. ADR-021
 * reserves `throw` for programmer errors, so reaching for this in a code path that
 * *expects* the failure is the mistake it is meant to look like. Legitimate uses:
 * test setup, and a caller that has already checked `isOk`.
 */
export function unwrapOrThrow<T, E>(r: Result<T, E>, context: string): T {
  if (r.ok) return r.value;
  throw new Error(`${context}: ${JSON.stringify(r.error)}`);
}
