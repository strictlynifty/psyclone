//! Stroke smoothing / stabilisation — **P2-23**, `06` §2.4.
//!
//! Pulls the brush toward a lagged target (the "leash").

#![allow(missing_docs)]

/// Exponential smoothing state.
#[derive(Debug, Clone)]
pub struct StrokeSmoother {
    /// 0 = off, 1 = max lag.
    pub strength: f32,
    current: Option<(f32, f32)>,
}

impl Default for StrokeSmoother {
    fn default() -> Self {
        Self::new(0.0)
    }
}

impl StrokeSmoother {
    #[must_use]
    pub fn new(strength: f32) -> Self {
        Self {
            strength: strength.clamp(0.0, 1.0),
            current: None,
        }
    }

    pub fn reset(&mut self) {
        self.current = None;
    }

    /// Feed a sample; returns smoothed position (leash tip).
    pub fn sample(&mut self, x: f32, y: f32) -> (f32, f32) {
        if self.strength <= 0.0 {
            self.current = Some((x, y));
            return (x, y);
        }
        let alpha = 1.0 - self.strength * 0.85;
        match self.current {
            None => {
                self.current = Some((x, y));
                (x, y)
            }
            Some((cx, cy)) => {
                let nx = cx + (x - cx) * alpha;
                let ny = cy + (y - cy) * alpha;
                self.current = Some((nx, ny));
                (nx, ny)
            }
        }
    }

    /// Leash vector from smoothed tip to raw pointer (for overlay).
    #[must_use]
    pub fn leash(&self, raw_x: f32, raw_y: f32) -> Option<((f32, f32), (f32, f32))> {
        self.current.map(|c| (c, (raw_x, raw_y)))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn zero_strength_is_identity() {
        let mut s = StrokeSmoother::new(0.0);
        assert_eq!(s.sample(10.0, 20.0), (10.0, 20.0));
    }

    #[test]
    fn strength_lags() {
        let mut s = StrokeSmoother::new(0.8);
        let _ = s.sample(0.0, 0.0);
        let (x, _) = s.sample(100.0, 0.0);
        assert!(x < 100.0 && x > 0.0);
    }
}
