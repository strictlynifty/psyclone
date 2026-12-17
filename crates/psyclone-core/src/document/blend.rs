//! Blend parameters and PSD 4CC blend modes — **P1-08**, `04` §4, `05` §2.
//!
//! The wire value is the PSD 4-character key (including trailing spaces where PSD
//! requires them). Shape is carried separately from alpha for knockout readiness
//! (OQ-01-04 / `05` §4.4); Blend If / knockout *evaluation* is Phase 4.

use serde::{Deserialize, Serialize};

/// PSD 4CC blend mode key. Canonical wire form (`04` §4.1, Spine §6).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(transparent)]
pub struct BlendMode(pub [u8; 4]);

impl BlendMode {
    pub const NORMAL: Self = Self(*b"norm");
    pub const DISSOLVE: Self = Self(*b"diss");
    pub const DARKEN: Self = Self(*b"dark");
    pub const MULTIPLY: Self = Self(*b"mul ");
    pub const COLOR_BURN: Self = Self(*b"idiv");
    pub const LINEAR_BURN: Self = Self(*b"lbrn");
    pub const DARKER_COLOR: Self = Self(*b"dkCl");
    pub const LIGHTEN: Self = Self(*b"lite");
    pub const SCREEN: Self = Self(*b"scrn");
    pub const COLOR_DODGE: Self = Self(*b"div ");
    pub const LINEAR_DODGE: Self = Self(*b"lddg");
    pub const LIGHTER_COLOR: Self = Self(*b"lgCl");
    pub const OVERLAY: Self = Self(*b"over");
    pub const SOFT_LIGHT: Self = Self(*b"sLit");
    pub const HARD_LIGHT: Self = Self(*b"hLit");
    pub const VIVID_LIGHT: Self = Self(*b"vLit");
    pub const LINEAR_LIGHT: Self = Self(*b"lLit");
    pub const PIN_LIGHT: Self = Self(*b"pLit");
    pub const HARD_MIX: Self = Self(*b"hMix");
    pub const DIFFERENCE: Self = Self(*b"diff");
    pub const EXCLUSION: Self = Self(*b"smud");
    pub const SUBTRACT: Self = Self(*b"fsub");
    pub const DIVIDE: Self = Self(*b"fdiv");
    pub const HUE: Self = Self(*b"hue ");
    pub const SATURATION: Self = Self(*b"sat ");
    pub const COLOR: Self = Self(*b"colr");
    pub const LUMINOSITY: Self = Self(*b"lum ");
    /// Pass-through — groups only (INV-12).
    pub const PASS: Self = Self(*b"pass");

    /// All 28 keys including pass-through.
    pub const ALL: [Self; 28] = [
        Self::NORMAL,
        Self::DISSOLVE,
        Self::DARKEN,
        Self::MULTIPLY,
        Self::COLOR_BURN,
        Self::LINEAR_BURN,
        Self::DARKER_COLOR,
        Self::LIGHTEN,
        Self::SCREEN,
        Self::COLOR_DODGE,
        Self::LINEAR_DODGE,
        Self::LIGHTER_COLOR,
        Self::OVERLAY,
        Self::SOFT_LIGHT,
        Self::HARD_LIGHT,
        Self::VIVID_LIGHT,
        Self::LINEAR_LIGHT,
        Self::PIN_LIGHT,
        Self::HARD_MIX,
        Self::DIFFERENCE,
        Self::EXCLUSION,
        Self::SUBTRACT,
        Self::DIVIDE,
        Self::HUE,
        Self::SATURATION,
        Self::COLOR,
        Self::LUMINOSITY,
        Self::PASS,
    ];

    /// Parse a 4-byte key. Unknown keys are still accepted so round-trip of
    /// future Photoshop modes is possible; [`Self::is_known`] reports membership.
    #[must_use]
    pub const fn from_bytes(b: [u8; 4]) -> Self {
        Self(b)
    }

    /// True when this is one of the 28 known keys.
    #[must_use]
    pub fn is_known(self) -> bool {
        Self::ALL.contains(&self)
    }

    /// ASCII view for diagnostics.
    #[must_use]
    pub fn as_str(self) -> [char; 4] {
        [
            self.0[0] as char,
            self.0[1] as char,
            self.0[2] as char,
            self.0[3] as char,
        ]
    }
}

impl Default for BlendMode {
    fn default() -> Self {
        Self::NORMAL
    }
}

/// Knockout mode (`04` §4). Evaluation is Phase 4; the type is carried now.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Knockout {
    #[default]
    None,
    Shallow,
    Deep,
}

/// One channel of Blend If ranges (`04` §4).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BlendIfRange {
    pub black_lo: u8,
    pub black_hi: u8,
    pub white_lo: u8,
    pub white_hi: u8,
}

impl BlendIfRange {
    /// Full range — no restriction.
    #[must_use]
    pub const fn full() -> Self {
        Self {
            black_lo: 0,
            black_hi: 0,
            white_lo: 255,
            white_hi: 255,
        }
    }

    /// INV-14: `0 ≤ blackLo ≤ blackHi ≤ whiteLo ≤ whiteHi ≤ 255`.
    #[must_use]
    pub const fn is_valid(self) -> bool {
        self.black_lo <= self.black_hi
            && self.black_hi <= self.white_lo
            && self.white_lo <= self.white_hi
    }
}

/// Blend If channel set. Empty means unused.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BlendIf {
    /// This layer's ranges (grey or R/G/B).
    pub this_layer: Vec<BlendIfRange>,
    /// Underlying layer ranges.
    pub underlying: Vec<BlendIfRange>,
}

/// Per-layer blend parameters (`04` §4).
///
/// **Shape is carried separately from alpha** for knockout / `tsly` readiness
/// (`05` §4.4). The compositor (P1-15+) consumes these fields; this type only stores them.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BlendParams {
    pub blend_mode: BlendMode,
    /// 0..=255.
    pub opacity: u8,
    /// 0..=255. Fill opacity (does not affect layer effects).
    pub fill_opacity: u8,
    pub clipping: bool,
    pub transparency_shapes_layer: bool,
    pub blend_clipped: bool,
    pub blend_interior: bool,
    pub knockout: Knockout,
    pub blend_if: BlendIf,
    /// Per colour channel enable flags. Length 0 or == document channel count (INV-16).
    pub channels_enabled: Vec<bool>,
}

impl Default for BlendParams {
    fn default() -> Self {
        Self {
            blend_mode: BlendMode::NORMAL,
            opacity: 255,
            fill_opacity: 255,
            clipping: false,
            transparency_shapes_layer: true,
            blend_clipped: true,
            blend_interior: true,
            knockout: Knockout::None,
            blend_if: BlendIf::default(),
            channels_enabled: Vec::new(),
        }
    }
}

impl BlendParams {
    /// INV-09: opacities in range (always true for `u8`, kept for the contract).
    #[must_use]
    pub const fn opacities_valid(&self) -> bool {
        true
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;

    #[test]
    fn multiply_key_has_trailing_space() {
        assert_eq!(&BlendMode::MULTIPLY.0, b"mul ");
        assert!(BlendMode::MULTIPLY.is_known());
        assert!(BlendMode::PASS.is_known());
    }

    #[test]
    fn blend_if_full_is_valid() {
        assert!(BlendIfRange::full().is_valid());
        let bad = BlendIfRange {
            black_lo: 10,
            black_hi: 5,
            white_lo: 200,
            white_hi: 255,
        };
        assert!(!bad.is_valid());
    }
}
