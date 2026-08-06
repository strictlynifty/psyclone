// GENERATED FILE — DO NOT EDIT.
// Source: crates/psyclone-protocol. Regenerate with `pnpm codegen:types`.
// Spec: 03-Architecture-Overview.md §6.7. CI fails if this file differs from a
// fresh generation, exactly like a checked-in lockfile.

/**
 * ADR-021 rule 2 — the stable numeric code per PsyError variant.
 * Assigned once, never reused. 03 §6.6 is the behavioural table.
 */
export const PSY_ERROR_CODES = {
  InvalidDocument: 1001,
  UnknownLayer: 1002,
  InvariantViolation: 1003,
  RevisionConflict: 1004,
  ProtocolMismatch: 1005,
  MemoryEpochStale: 1006,
  BudgetExceeded: 1007,
  ScratchFailure: 1008,
  Cancelled: 1009,
  UnsupportedFeature: 1010,
  CodecError: 1011,
  Poisoned: 1012,
  Internal: 1013,
} as const;

/** 03 §6.6 `CoreErrorCode`. Kept as a value so it can be iterated in tests
 *  (10 §8.1 `every_error_code_is_reachable`). */
export const PSY_ERROR_CODE_NAMES = [
  'InvalidDocument',
  'UnknownLayer',
  'InvariantViolation',
  'RevisionConflict',
  'ProtocolMismatch',
  'MemoryEpochStale',
  'BudgetExceeded',
  'ScratchFailure',
  'Cancelled',
  'UnsupportedFeature',
  'CodecError',
  'Poisoned',
  'Internal',
] as const;

/** Default retryability per 03 §6.6's class table. The core may still
 *  override it per error instance; this is the fallback. */
export const PSY_ERROR_RETRYABLE: Readonly<Record<string, boolean>> = {
  InvalidDocument: false,
  UnknownLayer: false,
  InvariantViolation: false,
  RevisionConflict: true,
  ProtocolMismatch: false,
  MemoryEpochStale: true,
  BudgetExceeded: true,
  ScratchFailure: false,
  Cancelled: true,
  UnsupportedFeature: false,
  CodecError: false,
  Poisoned: false,
  Internal: false,
};
