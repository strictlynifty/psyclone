//! Adjustment-layer type — **P2-08**, `01` §2.1, `03` §8.3.
//!
//! Parametric layer body; mask auto-created at insert time (caller). Live preview
//! transactions are session-side; this module owns the data model.

#![allow(missing_docs)]

use serde::{Deserialize, Serialize};

/// Discriminant for MVP adjustment kinds (`01` §5.1).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum AdjustmentKind {
    BrightnessContrast,
    Levels,
    Curves,
    Exposure,
    Vibrance,
    HueSaturation,
    ColorBalance,
    BlackAndWhite,
    Invert,
    // P3-19
    Posterize,
    Threshold,
    GradientMap,
    PhotoFilter,
    Equalize,
    ChannelMixer,
}

/// Serializable adjustment parameters. Values are UI-normalized where noted.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum AdjustmentParams {
    BrightnessContrast {
        /// -150..=150
        brightness: f32,
        /// -100..=100
        contrast: f32,
    },
    Levels {
        black: f32,
        white: f32,
        gamma: f32,
    },
    Curves {
        /// 256-entry LUT master channel (identity = i/255).
        master: Vec<f32>,
    },
    Exposure {
        exposure: f32,
        offset: f32,
        gamma: f32,
    },
    Vibrance {
        vibrance: f32,
        saturation: f32,
    },
    HueSaturation {
        hue: f32,
        saturation: f32,
        lightness: f32,
    },
    ColorBalance {
        shadows: [f32; 3],
        midtones: [f32; 3],
        highlights: [f32; 3],
    },
    BlackAndWhite {
        weights: [f32; 6],
    },
    Invert,
    /// Levels of grey 2..=255.
    Posterize {
        levels: u8,
    },
    /// Threshold 0..=255.
    Threshold {
        level: u8,
    },
    /// Map luminance through a two-stop gradient (simplified).
    GradientMap {
        black: [u8; 3],
        white: [u8; 3],
    },
    PhotoFilter {
        color: [u8; 3],
        density: f32,
        preserve_luminosity: bool,
    },
    Equalize,
    ChannelMixer {
        /// 3x4 matrix rows for R,G,B: [rr,rg,rb,rconst, gr,...] percent /100.
        matrix: [f32; 12],
        monochrome: bool,
    },
}

impl AdjustmentParams {
    #[must_use]
    pub fn kind(&self) -> AdjustmentKind {
        match self {
            Self::BrightnessContrast { .. } => AdjustmentKind::BrightnessContrast,
            Self::Levels { .. } => AdjustmentKind::Levels,
            Self::Curves { .. } => AdjustmentKind::Curves,
            Self::Exposure { .. } => AdjustmentKind::Exposure,
            Self::Vibrance { .. } => AdjustmentKind::Vibrance,
            Self::HueSaturation { .. } => AdjustmentKind::HueSaturation,
            Self::ColorBalance { .. } => AdjustmentKind::ColorBalance,
            Self::BlackAndWhite { .. } => AdjustmentKind::BlackAndWhite,
            Self::Invert => AdjustmentKind::Invert,
            Self::Posterize { .. } => AdjustmentKind::Posterize,
            Self::Threshold { .. } => AdjustmentKind::Threshold,
            Self::GradientMap { .. } => AdjustmentKind::GradientMap,
            Self::PhotoFilter { .. } => AdjustmentKind::PhotoFilter,
            Self::Equalize => AdjustmentKind::Equalize,
            Self::ChannelMixer { .. } => AdjustmentKind::ChannelMixer,
        }
    }

    #[must_use]
    pub fn defaults(kind: AdjustmentKind) -> Self {
        match kind {
            AdjustmentKind::BrightnessContrast => Self::BrightnessContrast {
                brightness: 0.0,
                contrast: 0.0,
            },
            AdjustmentKind::Levels => Self::Levels {
                black: 0.0,
                white: 1.0,
                gamma: 1.0,
            },
            AdjustmentKind::Curves => Self::Curves {
                master: (0..256).map(|i| i as f32 / 255.0).collect(),
            },
            AdjustmentKind::Exposure => Self::Exposure {
                exposure: 0.0,
                offset: 0.0,
                gamma: 1.0,
            },
            AdjustmentKind::Vibrance => Self::Vibrance {
                vibrance: 0.0,
                saturation: 0.0,
            },
            AdjustmentKind::HueSaturation => Self::HueSaturation {
                hue: 0.0,
                saturation: 0.0,
                lightness: 0.0,
            },
            AdjustmentKind::ColorBalance => Self::ColorBalance {
                shadows: [0.0; 3],
                midtones: [0.0; 3],
                highlights: [0.0; 3],
            },
            AdjustmentKind::BlackAndWhite => Self::BlackAndWhite {
                weights: [0.4, 0.4, 0.2, 0.0, 0.0, 0.0],
            },
            AdjustmentKind::Invert => Self::Invert,
            AdjustmentKind::Posterize => Self::Posterize { levels: 4 },
            AdjustmentKind::Threshold => Self::Threshold { level: 128 },
            AdjustmentKind::GradientMap => Self::GradientMap {
                black: [0, 0, 0],
                white: [255, 255, 255],
            },
            AdjustmentKind::PhotoFilter => Self::PhotoFilter {
                color: [236, 138, 0],
                density: 25.0,
                preserve_luminosity: true,
            },
            AdjustmentKind::Equalize => Self::Equalize,
            AdjustmentKind::ChannelMixer => Self::ChannelMixer {
                matrix: [
                    100.0, 0.0, 0.0, 0.0, 0.0, 100.0, 0.0, 0.0, 0.0, 0.0, 100.0, 0.0,
                ],
                monochrome: false,
            },
        }
    }
}

/// Apply adjustment to a straight RGB sample in [0,1] (CPU path / preview).
#[must_use]
pub fn apply_adjustment_rgb(p: &AdjustmentParams, r: f32, g: f32, b: f32) -> (f32, f32, f32) {
    match p {
        AdjustmentParams::Invert => (1.0 - r, 1.0 - g, 1.0 - b),
        AdjustmentParams::BrightnessContrast {
            brightness,
            contrast,
        } => {
            let br = *brightness / 255.0;
            let c = 1.0 + *contrast / 100.0;
            let f = |x: f32| ((x - 0.5) * c + 0.5 + br).clamp(0.0, 1.0);
            (f(r), f(g), f(b))
        }
        AdjustmentParams::Exposure {
            exposure,
            offset,
            gamma,
        } => {
            let mul = 2f32.powf(*exposure);
            let f = |x: f32| {
                let y = (x * mul + *offset).max(0.0);
                y.powf(1.0 / gamma.max(0.01)).clamp(0.0, 1.0)
            };
            (f(r), f(g), f(b))
        }
        AdjustmentParams::Vibrance {
            vibrance,
            saturation,
        } => {
            let avg = (r + g + b) / 3.0;
            let sat = 1.0 + *saturation / 100.0 + *vibrance / 200.0;
            let f = |x: f32| (avg + (x - avg) * sat).clamp(0.0, 1.0);
            (f(r), f(g), f(b))
        }
        AdjustmentParams::HueSaturation {
            hue,
            saturation,
            lightness,
        } => {
            // HSL path: rotate hue, scale S, bias L (Photoshop-ish ranges).
            let (h, s, l) = rgb_to_hsl(r, g, b);
            let h2 = (h + *hue / 360.0).rem_euclid(1.0);
            let s2 = (s * (1.0 + *saturation / 100.0)).clamp(0.0, 1.0);
            let l2 = (l + *lightness / 100.0).clamp(0.0, 1.0);
            hsl_to_rgb(h2, s2, l2)
        }
        AdjustmentParams::Levels {
            black,
            white,
            gamma,
        } => {
            let f = |x: f32| {
                let t = ((x - black) / (white - black).max(1e-6)).clamp(0.0, 1.0);
                t.powf(1.0 / gamma.max(0.01))
            };
            (f(r), f(g), f(b))
        }
        AdjustmentParams::Curves { master } => {
            let sample = |x: f32| {
                let i = (x.clamp(0.0, 1.0) * 255.0).round() as usize;
                master.get(i).copied().unwrap_or(x)
            };
            (sample(r), sample(g), sample(b))
        }
        AdjustmentParams::ColorBalance {
            shadows,
            midtones,
            highlights,
        } => {
            // Luminance-weighted: shadows / midtones / highlights ranges.
            let y = 0.299 * r + 0.587 * g + 0.114 * b;
            let ws = ((1.0 - y) * (1.0 - y)).clamp(0.0, 1.0);
            let wh = (y * y).clamp(0.0, 1.0);
            let wm = (1.0 - ws - wh).max(0.0);
            let f = |ch: f32, i: usize| {
                let d = shadows[i] * ws + midtones[i] * wm + highlights[i] * wh;
                (ch + d / 100.0).clamp(0.0, 1.0)
            };
            (f(r, 0), f(g, 1), f(b, 2))
        }
        AdjustmentParams::BlackAndWhite { weights } => {
            let y = (r * weights[0] + g * weights[1] + b * weights[2]).clamp(0.0, 1.0);
            (y, y, y)
        }
        AdjustmentParams::Posterize { levels } => {
            let n = (*levels).max(2) as f32;
            let f = |x: f32| ((x * (n - 1.0)).round() / (n - 1.0)).clamp(0.0, 1.0);
            (f(r), f(g), f(b))
        }
        AdjustmentParams::Threshold { level } => {
            let t = f32::from(*level) / 255.0;
            let y = 0.299 * r + 0.587 * g + 0.114 * b;
            let v = if y >= t { 1.0 } else { 0.0 };
            (v, v, v)
        }
        AdjustmentParams::GradientMap { black, white } => {
            let y = (0.299 * r + 0.587 * g + 0.114 * b).clamp(0.0, 1.0);
            let lerp =
                |c0: u8, c1: u8| (f32::from(c0) / 255.0) * (1.0 - y) + (f32::from(c1) / 255.0) * y;
            (
                lerp(black[0], white[0]),
                lerp(black[1], white[1]),
                lerp(black[2], white[2]),
            )
        }
        AdjustmentParams::PhotoFilter {
            color,
            density,
            preserve_luminosity,
        } => {
            let d = (*density / 100.0).clamp(0.0, 1.0);
            let cr = f32::from(color[0]) / 255.0;
            let cg = f32::from(color[1]) / 255.0;
            let cb = f32::from(color[2]) / 255.0;
            let mut nr = r * (1.0 - d) + r * cr * d;
            let mut ng = g * (1.0 - d) + g * cg * d;
            let mut nb = b * (1.0 - d) + b * cb * d;
            if *preserve_luminosity {
                let y0 = 0.299 * r + 0.587 * g + 0.114 * b;
                let y1 = 0.299 * nr + 0.587 * ng + 0.114 * nb;
                if y1 > 1e-6 {
                    let s = y0 / y1;
                    nr = (nr * s).clamp(0.0, 1.0);
                    ng = (ng * s).clamp(0.0, 1.0);
                    nb = (nb * s).clamp(0.0, 1.0);
                }
            }
            (nr.clamp(0.0, 1.0), ng.clamp(0.0, 1.0), nb.clamp(0.0, 1.0))
        }
        AdjustmentParams::Equalize => {
            // Per-pixel equalize is a no-op without histogram; identity here.
            // Full equalize is image-global (filters/adjust equalize_rgba8).
            (r, g, b)
        }
        AdjustmentParams::ChannelMixer { matrix, monochrome } => {
            let m = matrix;
            let rr = (r * m[0] + g * m[1] + b * m[2]) / 100.0 + m[3] / 100.0;
            let gg = (r * m[4] + g * m[5] + b * m[6]) / 100.0 + m[7] / 100.0;
            let bb = (r * m[8] + g * m[9] + b * m[10]) / 100.0 + m[11] / 100.0;
            if *monochrome {
                let y = ((rr + gg + bb) / 3.0).clamp(0.0, 1.0);
                (y, y, y)
            } else {
                (rr.clamp(0.0, 1.0), gg.clamp(0.0, 1.0), bb.clamp(0.0, 1.0))
            }
        }
    }
}

/// RGB [0,1] → HSL (H in [0,1), S/L in [0,1]).
#[must_use]
fn rgb_to_hsl(r: f32, g: f32, b: f32) -> (f32, f32, f32) {
    let max = r.max(g).max(b);
    let min = r.min(g).min(b);
    let l = (max + min) * 0.5;
    let d = max - min;
    if d < 1e-6 {
        return (0.0, 0.0, l);
    }
    let s = if l > 0.5 {
        d / (2.0 - max - min)
    } else {
        d / (max + min).max(1e-6)
    };
    let h = if (max - r).abs() < 1e-6 {
        ((g - b) / d + if g < b { 6.0 } else { 0.0 }) / 6.0
    } else if (max - g).abs() < 1e-6 {
        ((b - r) / d + 2.0) / 6.0
    } else {
        ((r - g) / d + 4.0) / 6.0
    };
    (h.rem_euclid(1.0), s.clamp(0.0, 1.0), l.clamp(0.0, 1.0))
}

#[must_use]
fn hsl_to_rgb(h: f32, s: f32, l: f32) -> (f32, f32, f32) {
    if s < 1e-6 {
        return (l, l, l);
    }
    let q = if l < 0.5 {
        l * (1.0 + s)
    } else {
        l + s - l * s
    };
    let p = 2.0 * l - q;
    let t = |t: f32| {
        let mut x = t.rem_euclid(1.0);
        if x < 0.0 {
            x += 1.0;
        }
        if x < 1.0 / 6.0 {
            p + (q - p) * 6.0 * x
        } else if x < 0.5 {
            q
        } else if x < 2.0 / 3.0 {
            p + (q - p) * (2.0 / 3.0 - x) * 6.0
        } else {
            p
        }
    };
    (
        t(h + 1.0 / 3.0).clamp(0.0, 1.0),
        t(h).clamp(0.0, 1.0),
        t(h - 1.0 / 3.0).clamp(0.0, 1.0),
    )
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;

    #[test]
    fn invert_is_complement() {
        let p = AdjustmentParams::Invert;
        assert_eq!(apply_adjustment_rgb(&p, 0.25, 0.5, 0.75), (0.75, 0.5, 0.25));
    }

    #[test]
    fn hue_shift_180_swaps_red_toward_cyan() {
        let p = AdjustmentParams::HueSaturation {
            hue: 180.0,
            saturation: 0.0,
            lightness: 0.0,
        };
        let (r, g, b) = apply_adjustment_rgb(&p, 1.0, 0.0, 0.0);
        // Pure red → cyan-ish after 180° hue rotate.
        assert!(b > 0.5 && g > 0.5, "expected cyan, got {r},{g},{b}");
        assert!(r < 0.25, "red should drop, got {r}");
    }

    #[test]
    fn color_balance_midtones_lifts_red() {
        let p = AdjustmentParams::ColorBalance {
            shadows: [0.0; 3],
            midtones: [40.0, 0.0, 0.0],
            highlights: [0.0; 3],
        };
        let (r, g, b) = apply_adjustment_rgb(&p, 0.5, 0.5, 0.5);
        assert!(r > 0.5, "midtone red lift");
        assert!((g - 0.5).abs() < 0.05);
        assert!((b - 0.5).abs() < 0.05);
    }

    #[test]
    fn defaults_for_each_kind() {
        for k in [
            AdjustmentKind::BrightnessContrast,
            AdjustmentKind::Levels,
            AdjustmentKind::Curves,
            AdjustmentKind::Exposure,
            AdjustmentKind::Vibrance,
            AdjustmentKind::HueSaturation,
            AdjustmentKind::ColorBalance,
            AdjustmentKind::BlackAndWhite,
            AdjustmentKind::Invert,
            AdjustmentKind::Posterize,
            AdjustmentKind::Threshold,
            AdjustmentKind::GradientMap,
            AdjustmentKind::PhotoFilter,
            AdjustmentKind::Equalize,
            AdjustmentKind::ChannelMixer,
        ] {
            assert_eq!(AdjustmentParams::defaults(k).kind(), k);
        }
    }
}
