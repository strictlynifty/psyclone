//! Global light + style clipboard ops — **P3-07** (core half; UI dialog is packages/ui).

#![allow(missing_docs)]

use serde::{Deserialize, Serialize};

use super::engine::LayerStyle;
use super::shadow::{DropShadowParams, InnerShadowParams};

/// Document-level global light (PSD image resource 1037). Default 30° / 30° altitude.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GlobalLight {
    /// Degrees 0..359.
    pub angle_deg: f32,
    /// Degrees 0..90.
    pub altitude_deg: f32,
}

impl Default for GlobalLight {
    fn default() -> Self {
        Self {
            angle_deg: 30.0,
            altitude_deg: 30.0,
        }
    }
}

/// Resolve effect angle: use global light when the effect opts in.
#[must_use]
pub fn resolve_angle(use_global: bool, local_angle: f32, light: GlobalLight) -> f32 {
    if use_global {
        light.angle_deg
    } else {
        local_angle
    }
}

/// Apply global light to all use_global_light effects in a style (mutates angles).
pub fn apply_global_light(style: &mut LayerStyle, light: GlobalLight) {
    for d in &mut style.drop_shadow {
        if d.use_global_light {
            d.angle_deg = light.angle_deg;
        }
    }
    for d in &mut style.inner_shadow {
        if d.use_global_light {
            d.angle_deg = light.angle_deg;
        }
    }
}

/// Deep-copy a style for paste.
#[must_use]
pub fn copy_style(style: &LayerStyle) -> LayerStyle {
    style.clone()
}

/// Clear all effects; leave master enabled flag.
#[must_use]
pub fn clear_style() -> LayerStyle {
    LayerStyle {
        enabled: true,
        ..LayerStyle::default()
    }
}

/// Toggle per-effect visibility by kind index in drop_shadow (simple helper).
pub fn set_drop_shadow_visible(style: &mut LayerStyle, index: usize, visible: bool) {
    if let Some(d) = style.drop_shadow.get_mut(index) {
        d.common.enabled = visible;
    }
}

/// Paste overwrites the whole style stack.
pub fn paste_style(target: &mut LayerStyle, source: &LayerStyle) {
    *target = source.clone();
}

/// Ensure a style has at least one default drop shadow (dialog "New" path).
pub fn ensure_default_drop_shadow(style: &mut LayerStyle) {
    if style.drop_shadow.is_empty() {
        style.drop_shadow.push(DropShadowParams::default());
    }
}

/// Ensure a style has at least one default inner shadow.
pub fn ensure_default_inner_shadow(style: &mut LayerStyle) {
    if style.inner_shadow.is_empty() {
        style.inner_shadow.push(InnerShadowParams::default());
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::style::engine::LayerStyle;
    use crate::style::shadow::DropShadowParams;

    #[test]
    fn global_overrides_local() {
        assert_eq!(
            resolve_angle(
                true,
                90.0,
                GlobalLight {
                    angle_deg: 120.0,
                    altitude_deg: 30.0
                }
            ),
            120.0
        );
        assert_eq!(resolve_angle(false, 90.0, GlobalLight::default()), 90.0);
    }

    #[test]
    fn copy_paste_roundtrip() {
        let s = LayerStyle::with_drop_shadow(DropShadowParams::default());
        let mut t = LayerStyle::default();
        paste_style(&mut t, &copy_style(&s));
        assert_eq!(t.drop_shadow.len(), 1);
    }

    #[test]
    fn clear_empties_effects() {
        let s = clear_style();
        assert!(s.drop_shadow.is_empty());
        assert!(s.enabled);
    }
}
