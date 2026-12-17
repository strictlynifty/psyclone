//! Colour management module — **P3-23**, ADR-020.
//!
//! Assign Profile / Convert to Profile API. Full `lcms2` transforms are gated
//! on workspace admission + wasm32 verification (known integration risk).
//! Until then we provide identity passthrough with profile bookkeeping so the
//! command surface and document model stay correct.

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]

use super::icc::{ColorManagement, IccProfile};
use serde::{Deserialize, Serialize};

/// Rendering intent (ICC).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub enum RenderingIntent {
    #[default]
    Perceptual,
    RelativeColorimetric,
    Saturation,
    AbsoluteColorimetric,
}

/// Assign Profile: tag the document without converting pixels.
pub fn assign_profile(cm: &mut ColorManagement, profile: IccProfile) {
    cm.untagged = false;
    cm.profile = Some(profile);
}

/// Clear embedded profile (document becomes untagged intentionally).
pub fn assign_untagged(cm: &mut ColorManagement) {
    cm.profile = None;
    cm.untagged = true;
}

/// Convert to Profile result: whether a real transform ran.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ConvertResult {
    /// True when pixels were rewritten (false = identity / deferred).
    pub transformed: bool,
    pub message: String,
}

/// Convert to Profile.
///
/// Without lcms2, copies the destination profile onto the document and leaves
/// pixel buffers unchanged (identity), returning `transformed: false`.
/// Hosts must not claim ΔE conformance until lcms2 path is green on wasm32.
///
/// **2026-08-07 verify note:** `lcms2` / `lcms2-sys` are **not** workspace
/// dependencies (ADR-025 + wasm32 integration risk from R6 §6). The TS shell
/// applies a **matrix approximation** on solo-layer flatten for Convert UI;
/// this Rust path remains identity so headless / native stay deterministic.
/// Revisit when a pure-Rust CMM (`qcms`) is admitted under ADR-025.
pub fn convert_to_profile_identity(
    cm: &mut ColorManagement,
    dest: IccProfile,
    _intent: RenderingIntent,
) -> ConvertResult {
    cm.untagged = false;
    cm.profile = Some(dest);
    ConvertResult {
        transformed: false,
        message: "lcms2 not linked; profile assigned without pixel transform (P3-23 provisional)"
            .into(),
    }
}

/// Capability flag for hosts: is a real CMM transform available in this build?
#[must_use]
pub fn cmm_transform_available() -> bool {
    // Flip when lcms2/qcms is linked and verified on wasm32.
    false
}

/// Human-readable CMM backend id for diagnostics / About.
#[must_use]
pub fn cmm_backend_id() -> &'static str {
    if cmm_transform_available() {
        "lcms2-or-qcms"
    } else {
        "identity+matrix-host"
    }
}

/// Apply a 3×3 matrix + offset to straight RGB (used for test transforms / future CMM).
pub fn apply_matrix_rgb(
    r: f32,
    g: f32,
    b: f32,
    m: &[[f32; 3]; 3],
    offset: [f32; 3],
) -> (f32, f32, f32) {
    let rr = m[0][0] * r + m[0][1] * g + m[0][2] * b + offset[0];
    let gg = m[1][0] * r + m[1][1] * g + m[1][2] * b + offset[1];
    let bb = m[2][0] * r + m[2][1] * g + m[2][2] * b + offset[2];
    (rr.clamp(0.0, 1.0), gg.clamp(0.0, 1.0), bb.clamp(0.0, 1.0))
}

/// Convert RGBA8 buffer with matrix (provisional CMM path for tests).
pub fn convert_rgba8_matrix(rgba: &mut [u8], m: &[[f32; 3]; 3], offset: [f32; 3]) {
    let n = rgba.len() / 4;
    for i in 0..n {
        let o = i * 4;
        if o + 2 >= rgba.len() {
            break;
        }
        let r = f32::from(rgba[o]) / 255.0;
        let g = f32::from(rgba[o + 1]) / 255.0;
        let b = f32::from(rgba[o + 2]) / 255.0;
        let (rr, gg, bb) = apply_matrix_rgb(r, g, b, m, offset);
        rgba[o] = (rr * 255.0).round().clamp(0.0, 255.0) as u8;
        rgba[o + 1] = (gg * 255.0).round().clamp(0.0, 255.0) as u8;
        rgba[o + 2] = (bb * 255.0).round().clamp(0.0, 255.0) as u8;
    }
}

/// sRGB → approx linear (for future linear blend docs).
#[must_use]
pub fn srgb_to_linear(c: f32) -> f32 {
    let c = c.clamp(0.0, 1.0);
    if c <= 0.04045 {
        c / 12.92
    } else {
        ((c + 0.055) / 1.055).powf(2.4)
    }
}

#[must_use]
pub fn linear_to_srgb(c: f32) -> f32 {
    let c = c.clamp(0.0, 1.0);
    if c <= 0.003_130_8 {
        12.92 * c
    } else {
        1.055 * c.powf(1.0 / 2.4) - 0.055
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn assign_and_convert_identity() {
        let mut cm = ColorManagement::default();
        assign_profile(&mut cm, IccProfile::from_bytes(vec![1, 2, 3]));
        assert!(!cm.untagged);
        let r = convert_to_profile_identity(
            &mut cm,
            IccProfile::from_bytes(vec![9]),
            RenderingIntent::Perceptual,
        );
        assert!(!r.transformed);
        assert_eq!(
            cm.profile.as_ref().map(|p| p.bytes.as_slice()),
            Some([9u8].as_slice())
        );
    }

    #[test]
    fn matrix_identity() {
        let m = [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]];
        let (r, g, b) = apply_matrix_rgb(0.5, 0.25, 0.75, &m, [0.0; 3]);
        assert!((r - 0.5).abs() < 1e-5);
        assert!((g - 0.25).abs() < 1e-5);
        assert!((b - 0.75).abs() < 1e-5);
    }

    #[test]
    fn srgb_roundtrip_mid() {
        let x = 0.5f32;
        let y = linear_to_srgb(srgb_to_linear(x));
        assert!((y - x).abs() < 1e-4);
    }

    #[test]
    fn cmm_backend_is_provisional() {
        assert!(!cmm_transform_available());
        assert_eq!(cmm_backend_id(), "identity+matrix-host");
    }
}
