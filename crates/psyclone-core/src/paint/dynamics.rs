//! Shape dynamics + opacity/flow accumulator — **P2-21**, `06` §2.7–2.8.
//!
//! Flow uses u16 accumulation (`06` §2.7 is mandatory).

#![allow(missing_docs)]

/// Per-stroke opacity/flow accumulator (u16 fixed-point 0..=65535).
#[derive(Debug, Clone)]
pub struct FlowAccumulator {
    /// Coverage buffer size (pixels).
    size: usize,
    /// S in 0..=65535.
    buf: Vec<u16>,
}

impl FlowAccumulator {
    #[must_use]
    pub fn new(pixel_count: usize) -> Self {
        Self {
            size: pixel_count,
            buf: vec![0; pixel_count],
        }
    }

    /// Apply one dab: `S ← S + f·m·(1−S)` in u16 space.
    pub fn accumulate_dab(&mut self, indices: &[(usize, f32)], flow: f32) {
        let f = flow.clamp(0.0, 1.0);
        for &(i, m) in indices {
            let Some(slot) = self.buf.get_mut(i) else {
                continue;
            };
            let s = f32::from(*slot) / 65535.0;
            let m = m.clamp(0.0, 1.0);
            let next = s + f * m * (1.0 - s);
            *slot = (next.clamp(0.0, 1.0) * 65535.0).round() as u16;
        }
    }

    #[must_use]
    pub fn coverage_u8(&self, i: usize) -> u8 {
        let s = self.buf.get(i).copied().unwrap_or(0);
        ((u32::from(s) * 255) / 65535) as u8
    }

    pub fn clear(&mut self) {
        self.buf.fill(0);
    }
}

/// Shape dynamics sample (size jitter, angle, roundness).
#[derive(Debug, Clone, Copy)]
pub struct ShapeDynamicsSample {
    pub size_jitter: f32,
    pub angle_deg: f32,
    pub roundness: f32,
}

/// Deterministic jitter from dab index + seed (`06` §2.9).
#[must_use]
pub fn size_jitter(seed: u32, dab_index: u32, amount: f32) -> f32 {
    let mut h = seed ^ dab_index.wrapping_mul(0x9E37_79B9);
    h ^= h << 13;
    h ^= h >> 17;
    h ^= h << 5;
    let u = (h as f32) / (u32::MAX as f32);
    1.0 + (u * 2.0 - 1.0) * amount.clamp(0.0, 1.0)
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic, clippy::indexing_slicing)]
mod tests {
    use super::*;

    #[test]
    fn flow_builds_up() {
        let mut acc = FlowAccumulator::new(4);
        acc.accumulate_dab(&[(0, 1.0)], 0.5);
        let c1 = acc.coverage_u8(0);
        acc.accumulate_dab(&[(0, 1.0)], 0.5);
        let c2 = acc.coverage_u8(0);
        assert!(c2 > c1);
    }

    #[test]
    fn jitter_deterministic() {
        assert_eq!(size_jitter(1, 0, 0.5), size_jitter(1, 0, 0.5));
    }
}