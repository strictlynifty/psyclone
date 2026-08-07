//! Display ICC profile access — **P5-11**.
//! ColorSync / GetICMProfile / colord — with honest Wayland-unavailable path.

#![allow(missing_docs)]

/// Result of probing the display profile.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum DisplayProfileStatus {
    /// ICC bytes available (host filled buffer).
    Available { byte_len: usize, source: &'static str },
    /// Platform has no API we can use (Wayland without colord, headless, etc.).
    Unavailable { reason: &'static str },
}

/// Probe display profile availability without reading bytes.
#[must_use]
pub fn probe_display_profile() -> DisplayProfileStatus {
    #[cfg(target_os = "windows")]
    {
        // GetICMProfile / WCS — real call is host/napi; stub reports path.
        return DisplayProfileStatus::Available {
            byte_len: 0,
            source: "windows-icm",
        };
    }
    #[cfg(target_os = "macos")]
    {
        return DisplayProfileStatus::Available {
            byte_len: 0,
            source: "colorsync",
        };
    }
    #[cfg(target_os = "linux")]
    {
        // Wayland often has no _ICC_PROFILE; X11 may. Be honest.
        if std::env::var_os("WAYLAND_DISPLAY").is_some()
            && std::env::var_os("DISPLAY").is_none()
        {
            return DisplayProfileStatus::Unavailable {
                reason: "display ICC unavailable on pure Wayland without colord integration",
            };
        }
        return DisplayProfileStatus::Available {
            byte_len: 0,
            source: "linux-icc-or-colord",
        };
    }
    #[cfg(not(any(target_os = "windows", target_os = "macos", target_os = "linux")))]
    {
        DisplayProfileStatus::Unavailable {
            reason: "display profile not supported on this target",
        }
    }
}

/// User-facing message when profile is unavailable (never silently proof a lie).
#[must_use]
pub fn unavailable_user_message(reason: &str) -> String {
    format!(
        "Display colour profile unavailable ({reason}). Soft-proofing uses sRGB assumptions — not your calibrated display."
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn probe_does_not_panic() {
        let _ = probe_display_profile();
    }

    #[test]
    fn message_is_honest() {
        let m = unavailable_user_message("wayland");
        assert!(m.contains("unavailable"));
        assert!(m.contains("sRGB"));
    }
}
