//! Colour settings / policies — **P4-21**.

#![allow(missing_docs)]

use serde::{Deserialize, Serialize};

use super::cmm::RenderingIntent;
use crate::document::ColorSpace;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ProfilePolicy {
    /// Keep embedded profile.
    Preserve,
    /// Convert to working space on open.
    ConvertToWorking,
    /// Off — ignore profiles.
    Off,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ColourSettings {
    pub working_rgb: ColorSpace,
    pub policy: ProfilePolicy,
    pub intent: RenderingIntent,
    pub black_point_compensation: bool,
    pub proof_display_p3: bool,
}

impl Default for ColourSettings {
    fn default() -> Self {
        Self {
            working_rgb: ColorSpace::Srgb,
            policy: ProfilePolicy::Preserve,
            intent: RenderingIntent::RelativeColorimetric,
            black_point_compensation: true,
            proof_display_p3: false,
        }
    }
}

/// Whether open should convert pixels (vs assign only).
#[must_use]
pub fn should_convert_on_open(settings: &ColourSettings, has_embedded: bool) -> bool {
    matches!(settings.policy, ProfilePolicy::ConvertToWorking) && has_embedded
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_preserves() {
        let s = ColourSettings::default();
        assert!(!should_convert_on_open(&s, true));
    }
}
