//! `gen-golden` — the independently-written reference generator.
//!
//! Spec: [`10-Testing-Strategy.md` §5.2].
//!
//! > "**'Independently written' is load-bearing.** `tools/gen-golden` is a separate
//! > crate with **no dependency on `psyclone-core`**, CI-enforced. It implements `05`'s
//! > formulas the slow obvious way — no tiling, no mips, no caching, no GPU — and may
//! > take 30 s for a 256×256 image. Its only job is to be **differently wrong** from
//! > the production compositor, and a shared dependency destroys that property."
//!
//! # Phase 0 scope, stated precisely
//!
//! This crate generates **only scenarios with no blend arithmetic**: flat fills and
//! opaque axis-aligned rectangles. That is enough to exercise the harness — which is
//! what `09` §4 P0-21 asks for — and it deliberately stops short of P0-22, the
//! scalar reference implementation of the 27 blend functions from `05` §14.
//!
//! That boundary is not laziness. `09` §5 day 10 is explicit that the blend reference
//! is written *before* the compositor precisely so it "becomes the oracle that the GPU
//! compositor is checked against in Phase 1, and writing it first means the oracle
//! cannot be contaminated by the implementation". Writing a rushed half-version of that
//! oracle here, inside a repository-scaffolding change, would contaminate it in a
//! different way — by having it written by someone reading `10`, not `05` §2's
//! normative blend table. P0-22 is its own work item with its own acceptance criteria
//! (the five discriminating asserts: `ColorDodge(0,1)=0`, `ColorBurn(1,0)=1`,
//! `HardMix(0,1)=1`, `HardMix(0.5,0.5)=1`, `SoftLight(0.25,1.0)=0.5`).
//!
//! Every scenario here is **deterministic**: no clock, no RNG, no environment. `10`
//! §12.3 requires it and CLAUDE.md §10 forbids `Math.random()`-equivalents anywhere a
//! result must be reproducible.

use std::fs::{self, File};
use std::io::BufWriter;
use std::path::Path;

/// An RGBA8 image. Deliberately *not* `psyclone_testkit::golden::Image` — a shared type
/// is a shared assumption, and this crate's value is that it shares none.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RefImage {
    /// Width in pixels.
    pub width: u32,
    /// Height in pixels.
    pub height: u32,
    /// Row-major RGBA, straight alpha.
    pub rgba: Vec<u8>,
}

impl RefImage {
    /// A uniformly filled image.
    #[must_use]
    pub fn filled(width: u32, height: u32, px: [u8; 4]) -> Self {
        let mut rgba = Vec::with_capacity((width * height * 4) as usize);
        for _ in 0..width * height {
            rgba.extend_from_slice(&px);
        }
        Self {
            width,
            height,
            rgba,
        }
    }

    /// Paint an **opaque** axis-aligned rectangle. No blend arithmetic: the source
    /// replaces the destination. `10` §5.4: "goldens avoid [anti-aliasing]. Scenario
    /// documents use axis-aligned rectangles and pre-rasterized content."
    pub fn fill_rect(&mut self, x: u32, y: u32, w: u32, h: u32, px: [u8; 4]) {
        for yy in y..(y + h).min(self.height) {
            for xx in x..(x + w).min(self.width) {
                let i = ((yy * self.width + xx) * 4) as usize;
                self.rgba[i..i + 4].copy_from_slice(&px);
            }
        }
    }

    /// Byte length of the pixel buffer.
    #[must_use]
    pub fn size_bytes(&self) -> usize {
        self.rgba.len()
    }

    /// Write an RGBA8 PNG, creating parent directories.
    ///
    /// # Errors
    ///
    /// Any I/O or encode failure.
    pub fn save_png(&self, path: &Path) -> Result<(), String> {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        let file = File::create(path).map_err(|e| format!("{}: {e}", path.display()))?;
        let mut enc = png::Encoder::new(BufWriter::new(file), self.width, self.height);
        enc.set_color(png::ColorType::Rgba);
        enc.set_depth(png::BitDepth::Eight);
        let mut w = enc.write_header().map_err(|e| e.to_string())?;
        w.write_image_data(&self.rgba).map_err(|e| e.to_string())
    }
}

/// The scenarios this generator knows how to produce.
///
/// Keyed by the case id `10` §5.1 specifies: `<subject>--<variant>--<depth>`, `--`
/// between fields and `-` inside one.
#[must_use]
pub fn generate(case_id: &str) -> Option<RefImage> {
    match case_id {
        // A flat mid-grey field. The harness's own smoke case: it has no blend
        // semantics to be wrong about, so a failure here is a harness bug by
        // construction.
        "harness/flat-grey--opaque--8bit" => Some(RefImage::filled(64, 64, [128, 128, 128, 255])),
        // Four opaque quadrants. Exercises the ΔE map, the P99.9 percentile and the
        // worst-region bounding box over a non-uniform image, still with no blending.
        "harness/quadrants--opaque--8bit" => {
            let mut img = RefImage::filled(64, 64, [0, 0, 0, 255]);
            img.fill_rect(0, 0, 32, 32, [220, 40, 40, 255]);
            img.fill_rect(32, 0, 32, 32, [40, 220, 40, 255]);
            img.fill_rect(0, 32, 32, 32, [40, 40, 220, 255]);
            img.fill_rect(32, 32, 32, 32, [230, 230, 230, 255]);
            img.into()
        }
        _ => None,
    }
}

/// Every case id [`generate`] knows.
#[must_use]
pub const fn known_cases() -> &'static [&'static str] {
    &[
        "harness/flat-grey--opaque--8bit",
        "harness/quadrants--opaque--8bit",
    ]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_known_case_generates() {
        for id in known_cases() {
            let img = generate(id).unwrap_or_else(|| panic!("{id} did not generate"));
            assert_eq!(img.size_bytes(), (img.width * img.height * 4) as usize);
        }
    }

    #[test]
    fn generation_is_deterministic() {
        // 10 §12.3. Two runs, byte-identical, or the whole suite is theatre.
        for id in known_cases() {
            assert_eq!(generate(id), generate(id), "{id} is not deterministic");
        }
    }

    #[test]
    fn unknown_case_is_none_not_a_panic() {
        // 05 §14's blend cases belong to P0-22, not here — see the module docs.
        assert!(generate("blend/mul--opaque--8bit").is_none());
    }
}
