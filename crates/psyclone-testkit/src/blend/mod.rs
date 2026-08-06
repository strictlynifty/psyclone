//! The **scalar reference implementation** of `05` §2 — the compositing oracle.
//!
//! Spec: [`05-Compositing-and-Rendering.md` §1] (the compositing equation) and
//! **§2 (the normative blend table)**, in full. `09` §4 **P0-22**.
//!
//! # Why this lives in `psyclone-testkit` and not in `psyclone-core`
//!
//! `09` §5 day 10 schedules this **before** the compositor, and states why: *"writing
//! it first means the oracle cannot be contaminated by the implementation."* `10` §5.2
//! makes the same argument structurally for `tools/gen-golden` — *"a shared dependency
//! destroys that property"* — and `tools/arch-check` enforces it. An oracle that shares
//! code with the thing it judges turns a correctness suite into a tautology
//! (CLAUDE.md §9).
//!
//! # The style this module is written in, deliberately
//!
//! Straightforward, obviously-correct, **unoptimised** scalar code transcribed directly
//! from `05` §2. No SIMD, no tiles, no planar layout, no branch elimination beyond what
//! `05` §2.8 itself sanctions. Every function names the `05` §2 subsection it comes
//! from. `05`'s own instruction is *"Do not paraphrase the math when implementing"*, so
//! the formulas below are transcriptions, not derivations, and a reviewer should be
//! able to diff them against `05` §2 line by line.
//!
//! Where `05` marks something `[UNVERIFIED]`, the mark is carried into the doc comment
//! unchanged (CLAUDE.md §7 point 8) together with the `OQ-05-nn` that tracks it.
//!
//! # Conventions in force
//!
//! Reproduced from `05` §14's preamble, because they are the choices that make this
//! implementation *this* implementation rather than a plausible lookalike:
//!
//! * **Color Dodge / Color Burn** — W3C ordering (backdrop guard first), §2.3.
//! * **Soft Light** — the W3C/PDF cubic `D(x)`, never the sqrt variant, §2.2.
//! * **Hard Mix** — the direct additive threshold, never thresholded Vivid Light, §2.4.
//! * **Divide** — backdrop guard first, so `Divide(0,0) = 0`, §2.5 **[UNVERIFIED]**,
//!   OQ-05-04.
//! * **Darker / Lighter Color** — `Lum() = 0.3R + 0.59G + 0.11B`, `<=` for Darker and
//!   `>` for Lighter, §2.6 **[UNVERIFIED]**, OQ-05-05.
//!
//! # Colour space
//!
//! Every value is a **straight (non-premultiplied)** channel in the document's working
//! space, normalized to `[0,1]` (`05` §1.2). Spine C8 / A2: that space is
//! gamma-encoded for 8- and 16-bit documents. Nothing here linearizes anything, and
//! `05` §1.4 is explicit that `B()` never sees premultiplied colour.

pub mod composite;
pub mod dissolve;
pub mod nonseparable;

pub use composite::{
    AlphaCase, CompositeOut, apply_opacity, composite_premultiplied, composite_straight,
    composite_straight_form, composite_w3c_two_step, output_alpha,
};
pub use dissolve::{dissolve_alpha, dissolve_mix, dissolve_threshold, lowbias32};
pub use nonseparable::{
    clip_color, color, darker_color, hue, lighter_color, lum, luminosity, sat, saturation, set_lum,
    set_sat,
};

/// `05` §2.3's mandatory divisor floor.
///
/// > `den = max(1 − Cs, EPS)      // EPS = 1e-6, chosen strictly below the 16-bit
/// > quantum 1/65535 ≈ 1.53e-5`
///
/// It changes no result representable at 8- or 16-bit depth — `min(1, …)` clamps the
/// quotient anyway — and exists only so the *unselected* branch cannot manufacture an
/// `inf` that then poisons a whole composite.
pub const EPS: f32 = 1e-6;

/// `clamp01(x) = min(1, max(0, x))` — `05` §2.1.
///
/// Used for **inputs as well as outputs**: INV-C3 requires clamping before any guarded
/// comparison, because the Color Dodge / Color Burn / Divide guards test against exact
/// 0 and 1 and an input of `1.0 + 1 ulp` takes the wrong branch (`05` §1.3, §13.4).
///
/// The `min`/`max` composition is `05` §2.1's spelling and it is **not** interchangeable
/// with `f32::clamp` here: `clamp` propagates `NaN`, whereas `f32::min` and `f32::max`
/// implement IEEE-754 `minNum`/`maxNum` and return the non-`NaN` operand, so this form
/// *scrubs* a `NaN` to `1.0` instead of letting it reach a guard. INV-C3 exists to stop
/// a poisoned value entering the composite, so scrubbing is the wanted behaviour and the
/// lint is suppressed deliberately rather than the formula changed.
#[must_use]
#[inline]
#[allow(clippy::manual_clamp)]
pub fn clamp01(x: f32) -> f32 {
    x.min(1.0).max(0.0)
}

/// A straight-alpha RGB triple in the document's working space, normalized `[0,1]`.
///
/// `05` §1.2's notation: uppercase `C` is straight colour, lowercase `c` premultiplied.
/// Only straight colour ever reaches a blend function (`05` §1.4).
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Rgb {
    /// Red.
    pub r: f32,
    /// Green.
    pub g: f32,
    /// Blue.
    pub b: f32,
}

impl Rgb {
    /// Construct from three channels.
    #[must_use]
    pub const fn new(r: f32, g: f32, b: f32) -> Self {
        Self { r, g, b }
    }

    /// Every channel set to the same value.
    #[must_use]
    pub const fn splat(v: f32) -> Self {
        Self { r: v, g: v, b: v }
    }

    /// The three channels in R, G, B order.
    #[must_use]
    pub const fn to_array(self) -> [f32; 3] {
        [self.r, self.g, self.b]
    }

    /// `min(C_red, C_green, C_blue)` — `05` §2.8's `n`.
    #[must_use]
    pub fn min_channel(self) -> f32 {
        self.r.min(self.g).min(self.b)
    }

    /// `max(C_red, C_green, C_blue)` — `05` §2.8's `x`.
    #[must_use]
    pub fn max_channel(self) -> f32 {
        self.r.max(self.g).max(self.b)
    }

    /// Apply `f` to each channel independently.
    #[must_use]
    pub fn map(self, f: impl Fn(f32) -> f32) -> Self {
        Self {
            r: f(self.r),
            g: f(self.g),
            b: f(self.b),
        }
    }

    /// Apply `f` channel-wise to two triples. This is what "separable" means
    /// (`05` §1.2): `B(Cb,Cs).r = B(Cb.r, Cs.r)`.
    #[must_use]
    pub fn zip(self, other: Self, f: impl Fn(f32, f32) -> f32) -> Self {
        Self {
            r: f(self.r, other.r),
            g: f(self.g, other.g),
            b: f(self.b, other.b),
        }
    }

    /// Clamp every channel to `[0,1]` (INV-C3).
    #[must_use]
    pub fn clamped(self) -> Self {
        self.map(clamp01)
    }
}

impl From<[f32; 3]> for Rgb {
    fn from(a: [f32; 3]) -> Self {
        Self::new(a[0], a[1], a[2])
    }
}

/// Which arithmetic a mode's `B()` performs, and therefore which `TOL_ABS` row of
/// `05` §11.3 governs a cross-implementation comparison of it.
///
/// The classification is `05` §11.3's table, transcribed. It is **not** a free
/// parameter: `10` §4.3 requires one definition site so the compositor's debug
/// assertions and the conformance runner cannot drift apart.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum OpClass {
    /// `+ − × min max abs clamp` and comparison. `TOL_ABS = 2⁻¹³`.
    Arithmetic,
    /// Adds `÷`. `TOL_ABS = 2⁻¹²`. Includes `ClipColor` and `SetSat`, so the four
    /// non-separable component modes land here.
    Division,
    /// Adds `sqrt` / `pow`. `TOL_ABS = 2⁻¹¹`. Soft Light only, among the blend modes.
    Transcendental,
}

impl OpClass {
    /// `05` §11.3's `TOL_ABS` for this class, normalized.
    #[must_use]
    pub const fn tol_abs(self) -> f32 {
        match self {
            // 2⁻¹³ = 1.22 × 10⁻⁴ — 0.031 of an 8-bit level.
            Self::Arithmetic => 1.220_703_1e-4,
            // 2⁻¹² = 2.44 × 10⁻⁴ — 0.062 of an 8-bit level.
            Self::Division => 2.441_406_2e-4,
            // 2⁻¹¹ = 4.88 × 10⁻⁴ — 0.125 of an 8-bit level.
            Self::Transcendental => 4.882_812_5e-4,
        }
    }
}

/// A blend mode, keyed by its **PSD 4-character code**.
///
/// Spine §6 and `04` §4.1: *"the 4-char PSD key **is** the value"*, including the
/// significant trailing spaces in `'mul '`, `'div '`, `'hue '`, `'sat '`, `'lum '`.
///
/// # Why this type is defined here rather than in `psyclone-protocol`
///
/// `04` §4.5 specifies the canonical `BlendMode([u8; 4])` newtype as part of the
/// **document model**, which `04` owns and which CLAUDE.md §8 forbids this task from
/// inventing. This is a testkit-local mirror keyed on the same 4CCs and carrying `05`
/// §2.1's normative permutation index, so the oracle can address modes uniformly today
/// without pre-empting `04`'s data structure. When `04` §4.5's type lands in
/// `psyclone-protocol`, this becomes a conversion rather than a second definition.
/// Registered as **OQ-10-15**.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum BlendMode {
    /// `pass` — Pass Through. **Not a blend function**: a flattening annotation legal
    /// only on a group (`05` §4.5, `04` §4.1 INV-12).
    PassThrough,
    /// `norm` — Normal. §2.1 index 0.
    Normal,
    /// `diss` — Dissolve. **Not a blend function**: a stochastic alpha quantizer
    /// followed by a Normal composite (`05` §2.7). §2.1 index 1.
    Dissolve,
    /// `dark` — Darken. §2.1 index 2.
    Darken,
    /// `mul ` — Multiply. §2.1 index 3.
    Multiply,
    /// `idiv` — Color Burn. §2.1 index 4, §2.3.
    ColorBurn,
    /// `lbrn` — Linear Burn. §2.1 index 5. **Not Subtract** (§2.1 trap 1).
    LinearBurn,
    /// `dkCl` — Darker Color. §2.1 index 6, §2.6. Non-separable, whole-pixel.
    DarkerColor,
    /// `lite` — Lighten. §2.1 index 7.
    Lighten,
    /// `scrn` — Screen. §2.1 index 8.
    Screen,
    /// `div ` — Color Dodge. §2.1 index 9, §2.3.
    ColorDodge,
    /// `lddg` — Linear Dodge (Add). §2.1 index 10.
    LinearDodge,
    /// `lgCl` — Lighter Color. §2.1 index 11, §2.6. Non-separable, whole-pixel.
    LighterColor,
    /// `over` — Overlay. §2.1 index 12. `HardLight` with the arguments swapped.
    Overlay,
    /// `sLit` — Soft Light. §2.1 index 13, §2.2.
    SoftLight,
    /// `hLit` — Hard Light. §2.1 index 14.
    HardLight,
    /// `vLit` — Vivid Light. §2.1 index 15, §2.4.
    VividLight,
    /// `lLit` — Linear Light. §2.1 index 16.
    LinearLight,
    /// `pLit` — Pin Light. §2.1 index 17.
    PinLight,
    /// `hMix` — Hard Mix. §2.1 index 18, §2.4.
    HardMix,
    /// `diff` — Difference. §2.1 index 19. `|Cb − Cs|` (§2.1 trap 2).
    Difference,
    /// `smud` — Exclusion. §2.1 index 20.
    Exclusion,
    /// `fsub` — Subtract. §2.1 index 21, §2.5.
    Subtract,
    /// `fdiv` — Divide. §2.1 index 22, §2.5.
    Divide,
    /// `hue ` — Hue. §2.1 index 23, §2.8. Non-separable.
    Hue,
    /// `sat ` — Saturation. §2.1 index 24, §2.8. Non-separable.
    Saturation,
    /// `colr` — Color. §2.1 index 25, §2.8. Non-separable.
    Color,
    /// `lum ` — Luminosity. §2.1 index 26, §2.8. Non-separable.
    Luminosity,
}

impl BlendMode {
    /// Every mode `04` §4.1 defines: the 27 blend modes plus `pass`.
    ///
    /// Ordered by `05` §2.1's permutation index, with `pass` first because it has no
    /// index. `10` §4.2's runner iterates this.
    pub const ALL_28: [Self; 28] = [
        Self::PassThrough,
        Self::Normal,
        Self::Dissolve,
        Self::Darken,
        Self::Multiply,
        Self::ColorBurn,
        Self::LinearBurn,
        Self::DarkerColor,
        Self::Lighten,
        Self::Screen,
        Self::ColorDodge,
        Self::LinearDodge,
        Self::LighterColor,
        Self::Overlay,
        Self::SoftLight,
        Self::HardLight,
        Self::VividLight,
        Self::LinearLight,
        Self::PinLight,
        Self::HardMix,
        Self::Difference,
        Self::Exclusion,
        Self::Subtract,
        Self::Divide,
        Self::Hue,
        Self::Saturation,
        Self::Color,
        Self::Luminosity,
    ];

    /// The PSD 4CC, space-padded. Spine §6's canonical wire value.
    #[must_use]
    pub const fn key(self) -> &'static str {
        match self {
            Self::PassThrough => "pass",
            Self::Normal => "norm",
            Self::Dissolve => "diss",
            Self::Darken => "dark",
            Self::Multiply => "mul ",
            Self::ColorBurn => "idiv",
            Self::LinearBurn => "lbrn",
            Self::DarkerColor => "dkCl",
            Self::Lighten => "lite",
            Self::Screen => "scrn",
            Self::ColorDodge => "div ",
            Self::LinearDodge => "lddg",
            Self::LighterColor => "lgCl",
            Self::Overlay => "over",
            Self::SoftLight => "sLit",
            Self::HardLight => "hLit",
            Self::VividLight => "vLit",
            Self::LinearLight => "lLit",
            Self::PinLight => "pLit",
            Self::HardMix => "hMix",
            Self::Difference => "diff",
            Self::Exclusion => "smud",
            Self::Subtract => "fsub",
            Self::Divide => "fdiv",
            Self::Hue => "hue ",
            Self::Saturation => "sat ",
            Self::Color => "colr",
            Self::Luminosity => "lum ",
        }
    }

    /// Parse a PSD 4CC. Returns `None` for anything `04` §4.1 does not define.
    #[must_use]
    pub fn from_key(key: &str) -> Option<Self> {
        Self::ALL_28.into_iter().find(|m| m.key() == key)
    }

    /// `05` §2.1's **normative shader permutation index**, used by `PSY_BLEND_MODE` /
    /// `BLEND_MODE` in §10 and by the ADR-019 permutation key.
    ///
    /// > *"It is stable and must not be renumbered."*
    ///
    /// `None` for Pass Through, which §2.1 lists without an index because it is not a
    /// blend function at all.
    #[must_use]
    pub const fn permutation_index(self) -> Option<u8> {
        Some(match self {
            Self::PassThrough => return None,
            Self::Normal => 0,
            Self::Dissolve => 1,
            Self::Darken => 2,
            Self::Multiply => 3,
            Self::ColorBurn => 4,
            Self::LinearBurn => 5,
            Self::DarkerColor => 6,
            Self::Lighten => 7,
            Self::Screen => 8,
            Self::ColorDodge => 9,
            Self::LinearDodge => 10,
            Self::LighterColor => 11,
            Self::Overlay => 12,
            Self::SoftLight => 13,
            Self::HardLight => 14,
            Self::VividLight => 15,
            Self::LinearLight => 16,
            Self::PinLight => 17,
            Self::HardMix => 18,
            Self::Difference => 19,
            Self::Exclusion => 20,
            Self::Subtract => 21,
            Self::Divide => 22,
            Self::Hue => 23,
            Self::Saturation => 24,
            Self::Color => 25,
            Self::Luminosity => 26,
        })
    }

    /// Whether `B` applies independently per channel (`05` §1.2). 21 of the 27 modes
    /// are separable; only 20 of those are blend *functions*, because Dissolve is a
    /// structural alpha quantizer with no `B` (§2.7).
    #[must_use]
    pub const fn is_separable(self) -> bool {
        !matches!(
            self,
            Self::PassThrough
                | Self::DarkerColor
                | Self::LighterColor
                | Self::Hue
                | Self::Saturation
                | Self::Color
                | Self::Luminosity
        )
    }

    /// Whether this mode has a `B(Cb, Cs)` at all.
    ///
    /// `05` §2.1: *"two of them (Dissolve, Pass Through) are not blend functions at all
    /// and are handled structurally."*
    #[must_use]
    pub const fn has_blend_function(self) -> bool {
        !matches!(self, Self::PassThrough | Self::Dissolve)
    }

    /// The eight modes for which Fill Opacity and Layer Opacity are **not**
    /// pixel-identical — `05` §3's "Special 8", `04` §4.2's table.
    ///
    /// > **[UNVERIFIED]** — `05` §3: *"the exact Fill formula for the Special 8 is not
    /// > published by Adobe, and R3 found no reliable reverse-engineering of it"*, with
    /// > the explicit instruction **do not guess a single closed form**. This predicate
    /// > therefore only *identifies* the set; no `B_fill` is implemented here.
    /// > Registered as **OQ-05-08**.
    #[must_use]
    pub const fn is_fill_special(self) -> bool {
        matches!(
            self,
            Self::ColorBurn
                | Self::LinearBurn
                | Self::ColorDodge
                | Self::LinearDodge
                | Self::VividLight
                | Self::LinearLight
                | Self::HardMix
                | Self::Difference
        )
    }

    /// Which `05` §11.3 `TOL_ABS` row governs this mode.
    ///
    /// Transcribed from §11.3's table. The four component modes are Division because
    /// §11.3 lists `ClipColor` and `SetSat` there and `05` §2.8 routes all four through
    /// both.
    ///
    /// §11.3's table does not list Pass Through or Dissolve, because neither evaluates
    /// a `B()`. They report `Arithmetic` — the **tightest** row, so nothing is loosened
    /// by a classification the doc does not make.
    #[must_use]
    pub const fn op_class(self) -> OpClass {
        match self {
            Self::SoftLight => OpClass::Transcendental,
            Self::ColorDodge
            | Self::ColorBurn
            | Self::VividLight
            | Self::Divide
            | Self::Hue
            | Self::Saturation
            | Self::Color
            | Self::Luminosity => OpClass::Division,
            _ => OpClass::Arithmetic,
        }
    }
}

// ---------------------------------------------------------------------------
// 05 §2.1 — the separable blend functions
//
// Each is `B(Cb, Cs)` on one channel in normalized [0,1]. INV-C3: callers clamp the
// inputs; `blend_channel` below does it once so no individual guard can be reached
// with an out-of-range value.
// ---------------------------------------------------------------------------

/// `05` §2.1 mode 0 — Normal. `B = Cs`.
#[must_use]
#[inline]
pub fn normal(_cb: f32, cs: f32) -> f32 {
    cs
}

/// `05` §2.1 mode 2 — Darken. `B = min(Cb, Cs)`.
#[must_use]
#[inline]
pub fn darken(cb: f32, cs: f32) -> f32 {
    cb.min(cs)
}

/// `05` §2.1 mode 3 — Multiply. `B = Cb · Cs`.
#[must_use]
#[inline]
pub fn multiply(cb: f32, cs: f32) -> f32 {
    cb * cs
}

/// `05` §2.3 — Color Burn, **W3C ordering** (backdrop guard first).
///
/// ```text
/// color-burn:   if (Cb >= 1) B = 1
///               else if (Cs <= 0) B = 0
///               else B = 1 − min(1, (1 − Cb) / Cs)
/// ```
///
/// Two details §2.3 calls mandatory: the divisor is floored with [`EPS`] so the
/// unselected branch cannot manufacture an `inf`, and `min(1, …)` is applied **before**
/// the outer `1 −`.
///
/// The W3C ordering differs from PDF 32000-1 at exactly one point — `ColorBurn(1,0)`,
/// which is `1` here and `0` under the PDF ordering. That is one of `05` §14.1's
/// discriminating asserts.
#[must_use]
pub fn color_burn(cb: f32, cs: f32) -> f32 {
    if cb >= 1.0 {
        1.0
    } else if cs <= 0.0 {
        0.0
    } else {
        1.0 - ((1.0 - cb) / cs.max(EPS)).min(1.0)
    }
}

/// `05` §2.1 mode 5 — Linear Burn. `B = clamp01(Cb + Cs − 1)`.
///
/// **Not Subtract.** §2.1 trap 1: several widely-copied GLSL libraries ship
/// `max(base + blend − 1, 0)` under the name `subtract`; that is this function.
/// Photoshop's Subtract is [`subtract`].
#[must_use]
#[inline]
pub fn linear_burn(cb: f32, cs: f32) -> f32 {
    clamp01(cb + cs - 1.0)
}

/// `05` §2.1 mode 7 — Lighten. `B = max(Cb, Cs)`.
#[must_use]
#[inline]
pub fn lighten(cb: f32, cs: f32) -> f32 {
    cb.max(cs)
}

/// `05` §2.1 mode 8 — Screen. `B = 1 − (1−Cb)(1−Cs) = Cb + Cs − Cb·Cs`.
#[must_use]
#[inline]
pub fn screen(cb: f32, cs: f32) -> f32 {
    cb + cs - cb * cs
}

/// `05` §2.3 — Color Dodge, **W3C ordering** (backdrop guard first).
///
/// ```text
/// color-dodge:  if (Cb <= 0) B = 0
///               else if (Cs >= 1) B = 1
///               else B = min(1, Cb / (1 − Cs))
/// ```
///
/// The W3C ordering differs from PDF 32000-1 at exactly one point —
/// `ColorDodge(0,1)`, which is `0` here and `1` under the PDF ordering. `05` §2.3:
/// *"Color Dodge's documented invariant is that black stays black … and the PDF
/// ordering breaks [it] at the corner."* One of `05` §14.1's discriminating asserts.
#[must_use]
pub fn color_dodge(cb: f32, cs: f32) -> f32 {
    if cb <= 0.0 {
        0.0
    } else if cs >= 1.0 {
        1.0
    } else {
        (cb / (1.0 - cs).max(EPS)).min(1.0)
    }
}

/// `05` §2.1 mode 10 — Linear Dodge (Add). `B = clamp01(Cb + Cs)`.
#[must_use]
#[inline]
pub fn linear_dodge(cb: f32, cs: f32) -> f32 {
    clamp01(cb + cs)
}

/// `05` §2.1 mode 12 — Overlay. `B = HardLight(Cs, Cb)` — **arguments swapped**.
#[must_use]
#[inline]
pub fn overlay(cb: f32, cs: f32) -> f32 {
    hard_light(cs, cb)
}

/// `05` §2.2 — Soft Light, the **W3C/PDF cubic** form (A). Never the sqrt variant.
///
/// ```text
/// B(Cb,Cs) = Cb − (1 − 2Cs)·Cb·(1 − Cb)          if Cs ≤ 0.5
///          = Cb + (2Cs − 1)·(D(Cb) − Cb)          if Cs > 0.5
///
/// D(x) = ((16x − 12)·x + 4)·x      if x ≤ 0.25
///      = sqrt(x)                    if x > 0.25
/// ```
///
/// The competing pure-sqrt form diverges only where `Cs > 0.5 ∧ Cb ≤ 0.25`, and there
/// by up to **0.06609 = 16.85 of 255 levels**. The cubic exists to cap exactly that:
/// `sqrt` has unbounded slope at 0. `05` §14.3 carries the four-way discriminating
/// vectors; `SoftLight(0.25, 1.0) = 0.5` is the `C¹` junction and the single best
/// regression assert.
///
/// > **[UNVERIFIED]** — `05` §2.2: whether some very old Photoshop version used the
/// > sqrt form (B). Adobe's own Addendum, ISO 32000-1 Table 136 and the W3C spec all
/// > publish (A), so (A) is what we implement.
#[must_use]
pub fn soft_light(cb: f32, cs: f32) -> f32 {
    if cs <= 0.5 {
        cb - (1.0 - 2.0 * cs) * cb * (1.0 - cb)
    } else {
        cb + (2.0 * cs - 1.0) * (soft_light_d(cb) - cb)
    }
}

/// `05` §2.2's `D(x)` — the cubic below 0.25, `sqrt` above it.
///
/// The two branches meet `C¹`-continuously at `x = 0.25`: `D(0.25) = 0.5` and
/// `D'(0.25) = 1`.
#[must_use]
#[inline]
pub fn soft_light_d(x: f32) -> f32 {
    if x <= 0.25 {
        ((16.0 * x - 12.0) * x + 4.0) * x
    } else {
        x.sqrt()
    }
}

/// `05` §2.1 mode 14 — Hard Light.
///
/// `Cs ≤ 0.5 → Multiply(Cb, 2Cs)`; `Cs > 0.5 → Screen(Cb, 2Cs−1)`.
///
/// §2.1's branch-boundary note: both branches evaluate to `Cb` at the split point, so
/// `<` and `≤` are indistinguishable. R3 verified that numerically over the full 8-bit
/// grid. We use `≤` throughout, as §2.1 instructs.
#[must_use]
#[inline]
pub fn hard_light(cb: f32, cs: f32) -> f32 {
    if cs <= 0.5 {
        multiply(cb, 2.0 * cs)
    } else {
        screen(cb, 2.0 * cs - 1.0)
    }
}

/// `05` §2.4 — Vivid Light, transcribed from the pseudocode with W3C dodge/burn edges.
///
/// ```text
/// VividLight(Cb, Cs):
///   if Cs <= 0.5:
///       s = 2*Cs
///       if Cb == 1: return 1            # burn: backdrop white is preserved
///       if s  == 0: return 0            # Cs == 0  → hard black
///       return 1 - min(1, (1 - Cb) / s)
///   else:
///       s = 2*Cs - 1
///       if Cb == 0: return 0            # dodge: backdrop black is preserved
///       if s  == 1: return 1            # Cs == 1  → hard white
///       return min(1, Cb / (1 - s))
/// ```
///
/// The `==` tests are written as `>=` / `<=` against clamped inputs per §2.3's
/// floating-point discipline, and the divisors carry [`EPS`] floors.
///
/// > **[UNVERIFIED] — Vivid Light at exactly 100%.** `05` §2.4 records Adobe bug
/// > `13451081` (marked *Won't Fix*, present since Photoshop 7.0): Vivid Light at
/// > exactly 100% fill/opacity in the Color-Dodge half differs visibly from 99%, and
/// > what the 100% path computes is not known. Registered as **OQ-05-03**.
#[must_use]
pub fn vivid_light(cb: f32, cs: f32) -> f32 {
    if cs <= 0.5 {
        let s = 2.0 * cs;
        if cb >= 1.0 {
            return 1.0;
        }
        if s <= 0.0 {
            return 0.0;
        }
        1.0 - ((1.0 - cb) / s.max(EPS)).min(1.0)
    } else {
        let s = 2.0 * cs - 1.0;
        if cb <= 0.0 {
            return 0.0;
        }
        if s >= 1.0 {
            return 1.0;
        }
        (cb / (1.0 - s).max(EPS)).min(1.0)
    }
}

/// `05` §2.1 mode 16 / §2.4 — Linear Light. `B = clamp01(Cb + 2Cs − 1)`.
///
/// §2.4: `LinearBurn(Cb, 2Cs)` and `LinearDodge(Cb, 2Cs−1)` collapse to the same
/// expression, so this single form is exact for both branches.
#[must_use]
#[inline]
pub fn linear_light(cb: f32, cs: f32) -> f32 {
    clamp01(cb + 2.0 * cs - 1.0)
}

/// `05` §2.1 mode 17 / §2.4 — Pin Light.
///
/// `Cs ≤ 0.5 → min(Cb, 2Cs)`; `Cs > 0.5 → max(Cb, 2Cs−1)`.
///
/// §2.4: the branch functions take a **doubled second argument**, not the doubled blend
/// against the raw backdrop. Pin Light never produces a value outside `{Cb, 2Cs, 2Cs−1}`.
#[must_use]
#[inline]
pub fn pin_light(cb: f32, cs: f32) -> f32 {
    if cs <= 0.5 {
        cb.min(2.0 * cs)
    } else {
        cb.max(2.0 * cs - 1.0)
    }
}

/// `05` §2.1 mode 18 / §2.4 — Hard Mix, the **direct additive threshold**.
///
/// `B = (Cb + Cs ≥ 1) ? 1 : 0`, which is Adobe's own documented description.
///
/// §2.4: the alternative "threshold Vivid Light" formulation disagrees at **89 pairs**
/// over the full 8-bit × 8-bit grid, all on the `Cb + Cs ≈ 1` diagonal where the
/// dodge/burn edge guards fire. `HardMix(0.5, 0.5) = 1` and `HardMix(0, 1) = 1` are the
/// discriminating asserts; the via-Vivid-Light form gives `1` and `0`.
#[must_use]
#[inline]
pub fn hard_mix(cb: f32, cs: f32) -> f32 {
    if cb + cs >= 1.0 { 1.0 } else { 0.0 }
}

/// `05` §2.1 mode 19 — Difference. `B = |Cb − Cs|`.
///
/// §2.1 trap 2: naive text extraction from the ISO PDF drops the absolute-value bars,
/// producing negatives that clamp to black.
#[must_use]
#[inline]
pub fn difference(cb: f32, cs: f32) -> f32 {
    (cb - cs).abs()
}

/// `05` §2.1 mode 20 — Exclusion. `B = Cb + Cs − 2·Cb·Cs`.
#[must_use]
#[inline]
pub fn exclusion(cb: f32, cs: f32) -> f32 {
    cb + cs - 2.0 * cb * cs
}

/// `05` §2.5 — Subtract. `B = max(0, Cb − Cs)`.
///
/// Subtracts the **blend from the base** — source from backdrop. Not commutative, and
/// not Linear Burn (§2.1 trap 1). Neutral colour is black.
#[must_use]
#[inline]
pub fn subtract(cb: f32, cs: f32) -> f32 {
    (cb - cs).max(0.0)
}

/// `05` §2.5 — Divide, with the **backdrop guard first**.
///
/// ```text
/// Divide(Cb, Cs) = (Cb <= 0) ? 0 : (Cs <= 0) ? 1 : min(1, Cb / Cs)
/// ```
///
/// > **[UNVERIFIED] — `Divide(0, 0)`.** `05` §2.5: Juckett's implementation returns 1
/// > whenever `Cs = 0`; PhotoBlogStop asserts black stays black. Which Photoshop does
/// > is not established. **Psyclone guards `Cb` first, giving `Divide(0,0) = 0`**,
/// > mirroring the Color Dodge guard ordering. This is the only cell in `05` §14's
/// > tables where our convention differs from R3's verification table, which used the
/// > `Cs`-only guard and gives `1.0`. Registered as **OQ-05-04**; `05` §14.1 requires
/// > the test suite to carry both expectations behind a flag, which
/// > [`crate::vectors::DivideZeroConvention`] is.
#[must_use]
pub fn divide(cb: f32, cs: f32) -> f32 {
    if cb <= 0.0 {
        0.0
    } else if cs <= 0.0 {
        1.0
    } else {
        (cb / cs.max(EPS)).min(1.0)
    }
}

/// `05` §2.5's **alternative** Divide convention — the `Cs`-only guard, which gives
/// `Divide(0,0) = 1`.
///
/// Shipped so OQ-05-04 can be settled by measurement rather than by argument, exactly
/// as `05` §14.1 requires: *"carry both expectations behind a flag."* It is **not** the
/// default and must not become one without the Photoshop measurement §16 names.
#[must_use]
pub fn divide_source_guard_first(cb: f32, cs: f32) -> f32 {
    if cs <= 0.0 {
        1.0
    } else {
        (cb / cs.max(EPS)).min(1.0)
    }
}

/// Evaluate `B(Cb, Cs)` for any **separable** mode, on one channel.
///
/// Inputs are clamped to `[0,1]` first (INV-C3), so no guard below can be reached with
/// an out-of-range value.
///
/// # Panics
///
/// On a non-separable mode, on `pass` or on `diss`. Those are not channel functions:
/// use [`blend_rgb`] for the non-separable four plus Darker/Lighter Color, `05` §4.5
/// for `pass` and [`dissolve`] for `diss`. This crate is test infrastructure and a
/// panic here is a programming error in a test, not a runtime path.
#[must_use]
pub fn blend_channel(mode: BlendMode, cb: f32, cs: f32) -> f32 {
    assert!(
        mode.is_separable() && mode.has_blend_function(),
        "{} is not a separable blend function (05 §2.1); use blend_rgb",
        mode.key()
    );
    let (cb, cs) = (clamp01(cb), clamp01(cs));
    match mode {
        BlendMode::Normal => normal(cb, cs),
        BlendMode::Darken => darken(cb, cs),
        BlendMode::Multiply => multiply(cb, cs),
        BlendMode::ColorBurn => color_burn(cb, cs),
        BlendMode::LinearBurn => linear_burn(cb, cs),
        BlendMode::Lighten => lighten(cb, cs),
        BlendMode::Screen => screen(cb, cs),
        BlendMode::ColorDodge => color_dodge(cb, cs),
        BlendMode::LinearDodge => linear_dodge(cb, cs),
        BlendMode::Overlay => overlay(cb, cs),
        BlendMode::SoftLight => soft_light(cb, cs),
        BlendMode::HardLight => hard_light(cb, cs),
        BlendMode::VividLight => vivid_light(cb, cs),
        BlendMode::LinearLight => linear_light(cb, cs),
        BlendMode::PinLight => pin_light(cb, cs),
        BlendMode::HardMix => hard_mix(cb, cs),
        BlendMode::Difference => difference(cb, cs),
        BlendMode::Exclusion => exclusion(cb, cs),
        BlendMode::Subtract => subtract(cb, cs),
        BlendMode::Divide => divide(cb, cs),
        _ => unreachable!("guarded by the assert above"),
    }
}

/// Evaluate `B(Cb, Cs)` for **any** mode that has one, on a whole RGB triple.
///
/// Separable modes apply [`blend_channel`] per channel — that is the definition of
/// separable (`05` §1.2). The six non-separable modes dispatch into
/// [`nonseparable`].
///
/// # Panics
///
/// On `pass` and `diss`, which have no `B` (`05` §2.1).
#[must_use]
pub fn blend_rgb(mode: BlendMode, cb: Rgb, cs: Rgb) -> Rgb {
    assert!(
        mode.has_blend_function(),
        "{} has no blend function (05 §2.1): {} is handled structurally",
        mode.key(),
        mode.key()
    );
    let (cb, cs) = (cb.clamped(), cs.clamped());
    match mode {
        BlendMode::Hue => nonseparable::hue(cb, cs),
        BlendMode::Saturation => nonseparable::saturation(cb, cs),
        BlendMode::Color => nonseparable::color(cb, cs),
        BlendMode::Luminosity => nonseparable::luminosity(cb, cs),
        BlendMode::DarkerColor => nonseparable::darker_color(cb, cs),
        BlendMode::LighterColor => nonseparable::lighter_color(cb, cs),
        separable => cb.zip(cs, |b, s| blend_channel(separable, b, s)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// `05` §14.1's five bolded discriminating cells, asserted at the function level.
    /// The conformance test asserts them again through the fixture; both matter,
    /// because one proves the maths and the other proves the wiring.
    #[test]
    fn discriminating_cells_separate_us_from_the_plausible_lookalikes() {
        assert_eq!(color_dodge(0.0, 1.0), 0.0, "W3C ordering: PDF-2008 gives 1");
        assert_eq!(color_burn(1.0, 0.0), 1.0, "W3C ordering: PDF-2008 gives 0");
        assert_eq!(hard_mix(0.0, 1.0), 1.0, "via-VividLight gives 0");
        assert_eq!(hard_mix(0.5, 0.5), 1.0, "via-VividLight gives 1 here too");
        assert_eq!(divide(0.0, 0.0), 0.0, "backdrop guard first — OQ-05-04");
        assert_eq!(
            divide_source_guard_first(0.0, 0.0),
            1.0,
            "the alt convention"
        );
        assert_eq!(soft_light(0.25, 1.0), 0.5, "the C¹ junction of D(x)");
    }

    /// `05` §1.5 **INV-C6** — every mode is neutral at its neutral colour.
    ///
    /// INV-C6's list is transcribed exactly, with **one omission that is reported, not
    /// repaired**: it reads *"Normal/Multiply at `Cs=1`"*, but `B_norm(Cb, Cs) = Cs`,
    /// so `B_norm(Cb, 1) = 1`, not `Cb`. Normal has no neutral colour under `05` §2.1's
    /// own definition — it is *"identity in `Cs`"*, which is the opposite property. The
    /// `Cs=1` neutrality belongs to Multiply alone. Registered as **OQ-05-16**;
    /// CLAUDE.md §8 puts blend math in `05` §2 out of this task's decide column, so the
    /// assertion below simply does not claim what INV-C6 mis-states.
    #[test]
    fn every_mode_is_neutral_at_its_neutral_colour_inv_c6() {
        for cb in [0.0_f32, 0.1, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9, 1.0] {
            let close = |got: f32, mode: &str| {
                assert!(
                    (got - cb).abs() < 1e-6,
                    "{mode} at its neutral colour: B({cb}) = {got}, expected {cb}"
                );
            };
            close(multiply(cb, 1.0), "mul ");
            close(screen(cb, 0.0), "scrn");
            close(overlay(cb, 0.5), "over");
            close(soft_light(cb, 0.5), "sLit");
            close(hard_light(cb, 0.5), "hLit");
            close(vivid_light(cb, 0.5), "vLit");
            close(linear_light(cb, 0.5), "lLit");
            close(pin_light(cb, 0.5), "pLit");
            close(difference(cb, 0.0), "diff");
            close(exclusion(cb, 0.0), "smud");
            close(subtract(cb, 0.0), "fsub");
            close(linear_dodge(cb, 0.0), "lddg");
            close(divide(cb, 1.0), "fdiv");
            // Normal is identity in Cs, not neutral at Cs=1 — see the doc comment.
            assert!((normal(cb, 1.0) - 1.0).abs() < 1e-6);
        }
    }

    #[test]
    fn keys_round_trip_and_carry_the_significant_trailing_space() {
        for mode in BlendMode::ALL_28 {
            assert_eq!(mode.key().len(), 4, "{mode:?} 4CC must be 4 chars");
            assert_eq!(BlendMode::from_key(mode.key()), Some(mode));
        }
        assert_eq!(BlendMode::Multiply.key(), "mul ");
        assert_eq!(BlendMode::ColorDodge.key(), "div ");
        assert_eq!(BlendMode::Hue.key(), "hue ");
        assert_eq!(BlendMode::from_key("mul"), None, "unpadded is not a key");
    }

    #[test]
    fn permutation_indices_are_dense_and_stable() {
        // 05 §2.1: "It is stable and must not be renumbered."
        let mut seen: Vec<u8> = BlendMode::ALL_28
            .iter()
            .filter_map(|m| m.permutation_index())
            .collect();
        seen.sort_unstable();
        assert_eq!(seen, (0..=26).collect::<Vec<u8>>());
        assert_eq!(BlendMode::PassThrough.permutation_index(), None);
    }

    #[test]
    fn twenty_separable_blend_functions_and_six_non_separable() {
        let sep = BlendMode::ALL_28
            .iter()
            .filter(|m| m.is_separable() && m.has_blend_function())
            .count();
        let non_sep = BlendMode::ALL_28
            .iter()
            .filter(|m| !m.is_separable() && m.has_blend_function())
            .count();
        // 09 §4 Phase 0 exit criterion 6 counts "20 separable modes and 4
        // non-separable"; 05 §2.1 marks six modes non-separable, because Darker and
        // Lighter Color are whole-pixel selections (§2.6) on top of §2.8's four.
        assert_eq!(sep, 20);
        assert_eq!(non_sep, 6);
    }

    #[test]
    fn the_special_eight_are_exactly_04_4_2s_table() {
        let special: Vec<&str> = BlendMode::ALL_28
            .iter()
            .filter(|m| m.is_fill_special())
            .map(|m| m.key())
            .collect();
        assert_eq!(
            special,
            [
                "idiv", "lbrn", "div ", "lddg", "vLit", "lLit", "hMix", "diff"
            ]
        );
    }

    #[test]
    fn linear_burn_is_not_subtract() {
        // 05 §2.1 trap 1. LinearBurn(0.6, 0.2) = 0 but Subtract(0.6, 0.2) = 0.4.
        assert_eq!(linear_burn(0.6, 0.2), 0.0);
        assert!((subtract(0.6, 0.2) - 0.4).abs() < 1e-6);
    }

    #[test]
    fn overlay_is_hard_light_with_swapped_arguments() {
        for cb in [0.0_f32, 0.2, 0.5, 0.8, 1.0] {
            for cs in [0.0_f32, 0.2, 0.5, 0.8, 1.0] {
                assert_eq!(overlay(cb, cs), hard_light(cs, cb));
            }
        }
    }

    #[test]
    fn the_branch_boundary_is_indistinguishable_at_cs_one_half() {
        // 05 §2.1: "both branches evaluate to Cb at the split point, so `<` versus `≤`
        // produces identical output. Pick `≤` and stop thinking about it."
        for cb in [0.0_f32, 0.1, 0.37, 0.5, 0.63, 0.9, 1.0] {
            assert!((hard_light(cb, 0.5) - cb).abs() < 1e-7);
            assert!((linear_light(cb, 0.5) - cb).abs() < 1e-7);
            assert!((pin_light(cb, 0.5) - cb).abs() < 1e-7);
            assert!((soft_light(cb, 0.5) - cb).abs() < 1e-7);
        }
    }

    #[test]
    fn guards_never_produce_a_non_finite_value() {
        // INV-C3 plus 05 §2.3's EPS floor: the *unselected* branch must not be able to
        // manufacture an inf that a later select would propagate.
        for &cb in &[0.0_f32, 1.0, 0.5] {
            for &cs in &[0.0_f32, 1.0, 0.5] {
                for mode in BlendMode::ALL_28 {
                    if !mode.has_blend_function() {
                        continue;
                    }
                    let out = blend_rgb(mode, Rgb::splat(cb), Rgb::splat(cs));
                    for v in out.to_array() {
                        assert!(v.is_finite(), "{} produced {v} at ({cb},{cs})", mode.key());
                    }
                }
            }
        }
    }

    #[test]
    fn inputs_outside_the_unit_interval_are_clamped_before_any_guard() {
        // INV-C3: "an input of 1.0 + 1 ulp arriving from a filtered texture takes the
        // wrong branch and produces inf/NaN that propagates through the entire
        // composite."
        let over = 1.0_f32 + f32::EPSILON;
        assert_eq!(blend_channel(BlendMode::ColorDodge, 0.5, over), 1.0);
        assert_eq!(blend_channel(BlendMode::ColorBurn, over, 0.5), 1.0);
        assert_eq!(blend_channel(BlendMode::Divide, -0.001, 0.5), 0.0);
    }
}
