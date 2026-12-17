//! WebKit / memory pressure response — **P5-14**, Spine C3, `08` §B.8.
//!
//! iPad tile budget is hard and **not user-raisable**. On pressure: evict, drop mips, warn.

#![allow(missing_docs)]

use serde::{Deserialize, Serialize};

use super::cache::DEFAULT_IPAD_BUDGET;

/// Pressure ladder steps (WebKit-inspired).
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum PressureLevel {
    Normal = 0,
    Elevated = 1,
    Critical = 2,
    ImminentKill = 3,
}

/// Response actions the host should take.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PressureResponse {
    pub level: PressureLevel,
    pub drop_mip_levels: u8,
    pub force_evict_fraction: u8,
    pub warn_user: bool,
    pub message: String,
}

/// iPad tile budget — never raised by preferences.
#[must_use]
pub fn ipad_tile_budget_bytes() -> u64 {
    DEFAULT_IPAD_BUDGET
}

/// Desktop default (user-configurable elsewhere).
#[must_use]
pub fn desktop_default_budget_bytes() -> u64 {
    super::cache::DEFAULT_DESKTOP_BUDGET
}

/// Map resident/budget pressure into a ladder step.
#[must_use]
pub fn classify_pressure(resident: u64, budget: u64) -> PressureLevel {
    if budget == 0 {
        return PressureLevel::ImminentKill;
    }
    let r = resident as f64 / budget as f64;
    if r < 0.70 {
        PressureLevel::Normal
    } else if r < 0.85 {
        PressureLevel::Elevated
    } else if r < 0.95 {
        PressureLevel::Critical
    } else {
        PressureLevel::ImminentKill
    }
}

/// Build a response plan for a pressure level.
#[must_use]
pub fn response_for(level: PressureLevel) -> PressureResponse {
    match level {
        PressureLevel::Normal => PressureResponse {
            level,
            drop_mip_levels: 0,
            force_evict_fraction: 0,
            warn_user: false,
            message: String::new(),
        },
        PressureLevel::Elevated => PressureResponse {
            level,
            drop_mip_levels: 0,
            force_evict_fraction: 10,
            warn_user: false,
            message: "Memory elevated — trimming tile cache.".into(),
        },
        PressureLevel::Critical => PressureResponse {
            level,
            drop_mip_levels: 1,
            force_evict_fraction: 25,
            warn_user: true,
            message: "Memory critical — dropping mips and evicting tiles.".into(),
        },
        PressureLevel::ImminentKill => PressureResponse {
            level,
            drop_mip_levels: 2,
            force_evict_fraction: 50,
            warn_user: true,
            message: "Memory near process kill — emergency eviction.".into(),
        },
    }
}

/// True if user may raise the budget (false on iPad).
#[must_use]
pub fn budget_user_raisable(is_ipad: bool) -> bool {
    !is_ipad
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ipad_budget_fixed() {
        assert_eq!(ipad_tile_budget_bytes(), 400 * 1024 * 1024);
        assert!(!budget_user_raisable(true));
        assert!(budget_user_raisable(false));
    }

    #[test]
    fn ladder_steps() {
        let b = 1000u64;
        assert_eq!(classify_pressure(500, b), PressureLevel::Normal);
        assert_eq!(classify_pressure(800, b), PressureLevel::Elevated);
        assert_eq!(classify_pressure(900, b), PressureLevel::Critical);
        assert_eq!(classify_pressure(980, b), PressureLevel::ImminentKill);
    }

    #[test]
    fn critical_warns() {
        let r = response_for(PressureLevel::Critical);
        assert!(r.warn_user);
        assert!(r.drop_mip_levels >= 1);
    }
}
