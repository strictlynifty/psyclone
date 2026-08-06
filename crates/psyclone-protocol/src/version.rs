//! Boundary versioning.
//!
//! Spec: [`03-Architecture-Overview.md` §6.7]. `PROTOCOL_VERSION` lives here and is
//! embedded in both the WASM artifact and the generated TypeScript, so a build
//! mismatch is detected at the handshake rather than at the first wrong pixel.
//!
//! * `major` bumps for a change in the meaning of an existing field, the removal of a
//!   command, or a change in transactional semantics.
//! * `minor` bumps for additive commands, additive query kinds, additive notification
//!   fields — and, per `error.rs`, additive error codes.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// The wire contract version (`03` §6.7).
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize, TS)]
#[ts(export_to = "generated/")]
pub struct ProtocolVersion {
    /// Incompatible change. `CoreClient` refuses to start on a mismatch.
    pub major: u32,
    /// Additive change. Negotiated per `03` §6.7's three-row table.
    pub minor: u32,
}

/// The version this build speaks. Phase 0 ships `0.1`.
pub const PROTOCOL_VERSION: ProtocolVersion = ProtocolVersion { major: 0, minor: 1 };

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;

    #[test]
    fn protocol_version_is_pinned() {
        // A silent bump is a packaging bug waiting to happen (03 §6.7).
        assert_eq!(PROTOCOL_VERSION, ProtocolVersion { major: 0, minor: 1 });
    }
}
