//! Knockout evaluation — **P4-17**, `05` section 4.4.
//!
//! Uses shape separate from alpha (P1-08). Shallow/Deep select backdrop source.

#![allow(missing_docs)]

use crate::document::Knockout;

/// Which backdrop a knockout element composites against.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum KnockoutBackdrop {
    /// Accumulated sibling stack (normal).
    Accumulated,
    /// Group's initial backdrop (shallow knockout).
    GroupInitial,
    /// Root / parent group initial (deep) — caller walks ancestors.
    DeepInitial,
}

/// Resolve knockout backdrop choice for a layer inside a group.
#[must_use]
pub fn knockout_backdrop(layer_ko: Knockout, group_isolated: bool) -> KnockoutBackdrop {
    match layer_ko {
        Knockout::None => KnockoutBackdrop::Accumulated,
        Knockout::Shallow => KnockoutBackdrop::GroupInitial,
        Knockout::Deep => {
            if group_isolated {
                KnockoutBackdrop::GroupInitial
            } else {
                KnockoutBackdrop::DeepInitial
            }
        }
    }
}

/// Fractional knockout: shape `f` scales contribution; residual (1-f) keeps backdrop.
/// Returns effective source alpha after knockout shape.
#[must_use]
pub fn apply_knockout_shape(source_alpha: f32, shape: f32) -> f32 {
    (source_alpha * shape.clamp(0.0, 1.0)).clamp(0.0, 1.0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn none_is_accumulated() {
        assert_eq!(
            knockout_backdrop(Knockout::None, false),
            KnockoutBackdrop::Accumulated
        );
    }

    #[test]
    fn deep_isolated_stays_group() {
        assert_eq!(
            knockout_backdrop(Knockout::Deep, true),
            KnockoutBackdrop::GroupInitial
        );
    }

    #[test]
    fn shape_scales_alpha() {
        assert!((apply_knockout_shape(1.0, 0.5) - 0.5).abs() < 1e-6);
    }

    #[test]
    fn shallow_always_group() {
        assert_eq!(
            knockout_backdrop(Knockout::Shallow, false),
            KnockoutBackdrop::GroupInitial
        );
        assert_eq!(
            knockout_backdrop(Knockout::Shallow, true),
            KnockoutBackdrop::GroupInitial
        );
    }

    #[test]
    fn deep_non_isolated_walks_up() {
        assert_eq!(
            knockout_backdrop(Knockout::Deep, false),
            KnockoutBackdrop::DeepInitial
        );
    }

    #[test]
    fn shape_clamps() {
        assert_eq!(apply_knockout_shape(0.8, -1.0), 0.0);
        assert_eq!(apply_knockout_shape(0.8, 2.0), 0.8);
        assert_eq!(apply_knockout_shape(0.0, 1.0), 0.0);
    }
}
