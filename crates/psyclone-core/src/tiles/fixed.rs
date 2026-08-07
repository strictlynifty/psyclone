//! Transient flat buffer — **P1-06**, Spine **A3**, ADR-015, `04` §5.9.
//!
//! `FixedBuffer` is the sanctioned exception to tiled persistent storage: dab-sized,
//! filter working buffers, selection scratch. It must be **bounded**, never canvas-sized,
//! and never retained across frames.

use psyclone_protocol::{PsyError, PsyErrorCode, PsyResult};

use super::BitDepth;

/// Hard cap on a single fixed buffer (bytes). Far above any dab; far below a canvas.
/// 16 MiB ≈ 2048² RGBA8 — a filter ROI, not a document.
pub const FIXED_BUFFER_MAX_BYTES: usize = 16 * 1024 * 1024;

/// Flat, contiguous, short-lived pixel buffer (`04` §5.9).
#[derive(Debug, Clone)]
pub struct FixedBuffer {
    width: u32,
    height: u32,
    channel_count: u8,
    depth: BitDepth,
    bytes: Box<[u8]>,
}

impl FixedBuffer {
    /// Allocate a zeroed buffer.
    ///
    /// # Errors
    ///
    /// [`PsyErrorCode::BudgetExceeded`] when the request exceeds
    /// [`FIXED_BUFFER_MAX_BYTES`] or the dimensions overflow.
    pub fn new(
        width: u32,
        height: u32,
        channel_count: u8,
        depth: BitDepth,
    ) -> PsyResult<Self> {
        if channel_count == 0 || channel_count > 4 {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "FixedBuffer channel_count must be 1..=4",
            )
            .with_context("channel_count", u32::from(channel_count)));
        }
        if width == 0 || height == 0 {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "FixedBuffer dimensions must be non-zero",
            ));
        }
        let px = (width as u64).saturating_mul(height as u64);
        let bps = depth.bytes_per_sample() as u64;
        let need = px
            .saturating_mul(u64::from(channel_count))
            .saturating_mul(bps);
        if need > FIXED_BUFFER_MAX_BYTES as u64 || need > usize::MAX as u64 {
            return Err(PsyError::new(
                PsyErrorCode::BudgetExceeded,
                "FixedBuffer exceeds FIXED_BUFFER_MAX_BYTES",
            )
            .with_context("requested", need.min(u64::from(u32::MAX)) as u32)
            .with_context("max", FIXED_BUFFER_MAX_BYTES as u32)
            .with_user_message("error.fixedBuffer.tooLarge"));
        }
        let need = need as usize;
        Ok(Self {
            width,
            height,
            channel_count,
            depth,
            bytes: vec![0u8; need].into_boxed_slice(),
        })
    }

    /// Width in pixels.
    #[must_use]
    pub const fn width(&self) -> u32 {
        self.width
    }

    /// Height in pixels.
    #[must_use]
    pub const fn height(&self) -> u32 {
        self.height
    }

    /// Channel count (1–4).
    #[must_use]
    pub const fn channel_count(&self) -> u8 {
        self.channel_count
    }

    /// Sample format.
    #[must_use]
    pub const fn depth(&self) -> BitDepth {
        self.depth
    }

    /// Total byte length of the flat payload.
    #[must_use]
    pub fn len(&self) -> usize {
        self.bytes.len()
    }

    /// Whether the buffer has zero bytes (should not occur for a successful `new`).
    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.bytes.is_empty()
    }

    /// Immutable view of the payload.
    #[must_use]
    pub fn bytes(&self) -> &[u8] {
        &self.bytes
    }

    /// Mutable view of the payload.
    pub fn bytes_mut(&mut self) -> &mut [u8] {
        &mut self.bytes
    }

    /// Fill every sample with zeros.
    pub fn clear(&mut self) {
        for b in self.bytes.iter_mut() {
            *b = 0;
        }
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;

    #[test]
    fn dab_sized_allocates() {
        let b = FixedBuffer::new(64, 64, 4, BitDepth::U8).unwrap();
        assert_eq!(b.len(), 64 * 64 * 4);
    }

    #[test]
    fn oversize_is_budget_exceeded() {
        let err = FixedBuffer::new(8192, 8192, 4, BitDepth::F32).expect_err("too big");
        assert_eq!(err.code, PsyErrorCode::BudgetExceeded);
    }
}