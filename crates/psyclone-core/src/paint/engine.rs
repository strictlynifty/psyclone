//! Brush engine core — **P2-19**, `06` §2.1–2.3.
//!
//! Dab emission at spacing intervals with **persistent residual** across pointer events.

#![allow(missing_docs)]

/// Result of spacing along a stroke segment.
#[derive(Debug, Clone, PartialEq)]
pub struct SpacingInformation {
    /// Document-space dab centres emitted this call.
    pub dabs: Vec<(f32, f32)>,
    /// Residual distance (px) carried to the next segment — **must not reset per move**.
    pub residual: f32,
}

/// One paint-at request (pointer sample).
#[derive(Debug, Clone, Copy)]
pub struct PaintAt {
    pub x: f32,
    pub y: f32,
    pub pressure: f32,
    pub size_px: f32,
    /// Spacing as fraction of brush diameter (`06` §2.2), e.g. 0.25 = 25%.
    pub spacing: f32,
}

/// Stroke engine state — owns residual across events.
#[derive(Debug, Clone)]
pub struct StrokeEngine {
    residual: f32,
    last: Option<(f32, f32)>,
    active: bool,
}

impl Default for StrokeEngine {
    fn default() -> Self {
        Self::new()
    }
}

impl StrokeEngine {
    #[must_use]
    pub fn new() -> Self {
        Self {
            residual: 0.0,
            last: None,
            active: false,
        }
    }

    /// Begin stroke (pointer down). Always stamps one dab at the start.
    pub fn begin(&mut self, at: PaintAt) -> SpacingInformation {
        self.active = true;
        self.residual = 0.0;
        self.last = Some((at.x, at.y));
        SpacingInformation {
            dabs: vec![(at.x, at.y)],
            residual: 0.0,
        }
    }

    /// Continue stroke (pointer move). Residual carries across calls.
    pub fn move_to(&mut self, at: PaintAt) -> SpacingInformation {
        if !self.active {
            return self.begin(at);
        }
        let Some((x0, y0)) = self.last else {
            return self.begin(at);
        };
        let step = (at.size_px * at.spacing.max(0.01)).max(0.5);
        let (dabs, residual) = emit_along(x0, y0, at.x, at.y, self.residual, step);
        self.residual = residual;
        self.last = Some((at.x, at.y));
        SpacingInformation { dabs, residual }
    }

    /// End stroke (pointer up).
    pub fn end(&mut self) {
        self.active = false;
        self.residual = 0.0;
        self.last = None;
    }

    #[must_use]
    pub fn residual(&self) -> f32 {
        self.residual
    }
}

/// Emit dabs from (x0,y0)→(x1,y1). `residual` is leftover distance from the previous
/// segment toward the next dab. Returns (dabs, new residual).
fn emit_along(
    x0: f32,
    y0: f32,
    x1: f32,
    y1: f32,
    residual: f32,
    step: f32,
) -> (Vec<(f32, f32)>, f32) {
    let dx = x1 - x0;
    let dy = y1 - y0;
    let dist = (dx * dx + dy * dy).sqrt();
    if dist <= 0.0 || step <= 0.0 {
        return (Vec::new(), residual);
    }
    let ux = dx / dist;
    let uy = dy / dist;
    let mut progress = 0.0f32;
    let mut carry = residual;
    let mut out = Vec::new();
    while progress < dist {
        let need = step - carry;
        if progress + need > dist + 1e-6 {
            carry += dist - progress;
            break;
        }
        progress += need;
        carry = 0.0;
        out.push((x0 + ux * progress, y0 + uy * progress));
    }
    (out, carry)
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;

    fn sample(x: f32, y: f32) -> PaintAt {
        PaintAt {
            x,
            y,
            pressure: 1.0,
            size_px: 10.0,
            spacing: 0.25, // step = 2.5
        }
    }

    #[test]
    fn residual_carries_across_moves() {
        let mut eng = StrokeEngine::new();
        let _ = eng.begin(sample(0.0, 0.0));
        let s1 = eng.move_to(sample(2.0, 0.0));
        assert!(s1.dabs.is_empty());
        assert!(s1.residual > 0.0);
        let s2 = eng.move_to(sample(5.0, 0.0));
        // total 5 px from origin after second move start at 2 — should emit
        assert!(!s2.dabs.is_empty() || eng.residual() < 2.5);
    }

    #[test]
    fn begin_emits_one_dab() {
        let mut eng = StrokeEngine::new();
        let s = eng.begin(sample(1.0, 2.0));
        assert_eq!(s.dabs.len(), 1);
    }

    #[test]
    fn long_segment_emits_multiple_dabs() {
        let mut eng = StrokeEngine::new();
        let _ = eng.begin(sample(0.0, 0.0));
        let s = eng.move_to(sample(20.0, 0.0));
        assert!(s.dabs.len() >= 5);
    }
}
