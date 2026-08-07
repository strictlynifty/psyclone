//! Soft proof + gamut warning — **P6-19**.
//! Honest about Chromium display-profile limits (R4).

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]

/// Soft-proof settings (UI + core).
#[derive(Debug, Clone, PartialEq)]
pub struct ProofSettings {
    pub enabled: bool,
    pub simulate_paper_white: bool,
    pub gamut_warning: bool,
    /// Profile description (not bytes).
    pub proof_profile_name: String,
}

impl Default for ProofSettings {
    fn default() -> Self {
        Self {
            enabled: false,
            simulate_paper_white: false,
            gamut_warning: false,
            proof_profile_name: "sRGB".into(),
        }
    }
}

/// Caveat shown when display ICC is unavailable.
#[must_use]
pub fn soft_proof_note(display_profile_available: bool) -> &'static str {
    if display_profile_available {
        "Soft proofing against the selected profile."
    } else {
        "Display profile unavailable — soft proof uses sRGB assumptions and may not match your calibrated screen."
    }
}

/// Mark out-of-gamut samples vs unit RGB cube.
/// `true` in mask = out of gamut for the crude check.
pub fn gamut_warning_mask(rgb: &[f32], n: usize, mask: &mut [u8]) {
    let count = n.min(mask.len()).min(rgb.len() / 3);
    for i in 0..count {
        let r = rgb.get(i * 3).copied().unwrap_or(0.0);
        let g = rgb.get(i * 3 + 1).copied().unwrap_or(0.0);
        let b = rgb.get(i * 3 + 2).copied().unwrap_or(0.0);
        let oog = !(0.0..=1.0).contains(&r)
            || !(0.0..=1.0).contains(&g)
            || !(0.0..=1.0).contains(&b);
        if let Some(slot) = mask.get_mut(i) {
            *slot = u8::from(oog) * 255;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn note_is_honest_when_missing() {
        assert!(soft_proof_note(false).contains("unavailable"));
    }

    #[test]
    fn gamut_flags_negative() {
        let rgb = [-0.1f32, 0.5, 0.5, 0.2, 0.3, 0.4];
        let mut m = [0u8; 2];
        gamut_warning_mask(&rgb, 2, &mut m);
        assert_eq!(m[0], 255);
        assert_eq!(m[1], 0);
    }
}
