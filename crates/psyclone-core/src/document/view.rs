//! Viewport model (core half) — **P1-23**, `02` §6, `05` §8.5.
//!
//! Zoom / pan / mip selection used by the compositor. The UI mirror lives in
//! `@psyclone/ui-state` `session/view.ts` and must stay formula-compatible.
//!
//! Normative: `level = clamp(floor(log2(1/zoom)), 0, max_level)` (`05` §8.5).

/// Document-space view.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct ViewState {
    /// Scale: 1.0 = 100%.
    pub zoom: f64,
    pub pan_x: f64,
    pub pan_y: f64,
    pub rotation_deg: f64,
}

impl Default for ViewState {
    fn default() -> Self {
        Self {
            zoom: 1.0,
            pan_x: 0.0,
            pan_y: 0.0,
            rotation_deg: 0.0,
        }
    }
}

impl ViewState {
    #[must_use]
    pub fn clamp_zoom(self) -> Self {
        Self {
            zoom: self.zoom.clamp(0.01, 64.0),
            ..self
        }
    }

    /// Mip level for this zoom (`05` §8.5).
    #[must_use]
    pub fn mip_level(self, max_level: u8) -> u8 {
        mip_level_from_zoom(self.zoom, max_level)
    }
}

/// `05` §8.5: `level = clamp(floor(log2(1/zoom)), 0, max_level)`.
#[must_use]
pub fn mip_level_from_zoom(zoom: f64, max_level: u8) -> u8 {
    if max_level == 0 {
        return 0;
    }
    if !zoom.is_finite() || zoom <= 0.0 {
        return max_level;
    }
    if zoom >= 1.0 {
        return 0;
    }
    let raw = (1.0 / zoom).log2().floor();
    if !raw.is_finite() || raw <= 0.0 {
        return 0;
    }
    #[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)]
    let level = raw as u8;
    level.min(max_level)
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;

    #[test]
    fn full_zoom_is_level_zero() {
        assert_eq!(mip_level_from_zoom(1.0, 6), 0);
        assert_eq!(mip_level_from_zoom(2.0, 6), 0);
    }

    #[test]
    fn half_zoom_is_level_one() {
        assert_eq!(mip_level_from_zoom(0.5, 6), 1);
    }

    #[test]
    fn quarter_is_two() {
        assert_eq!(mip_level_from_zoom(0.25, 6), 2);
    }
}
