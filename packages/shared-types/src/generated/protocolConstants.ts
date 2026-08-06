// GENERATED FILE — DO NOT EDIT.
// Source: crates/psyclone-protocol. Regenerate with `pnpm codegen:types`.
// Spec: 03-Architecture-Overview.md §6.7. CI fails if this file differs from a
// fresh generation, exactly like a checked-in lockfile.

import type { ProtocolVersion } from './ProtocolVersion';

/** 03 §6.7 — embedded in both the WASM artifact and the generated TS so a
 *  build mismatch is caught at the handshake. */
export const PROTOCOL_VERSION: ProtocolVersion = { major: 0, minor: 1 };
