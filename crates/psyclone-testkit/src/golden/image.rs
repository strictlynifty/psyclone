//! RGBA8 images, PNG I/O, and the triptych artefact emitter.
//!
//! Spec: [`10-Testing-Strategy.md` §5.3] and [`07-File-Formats.md` §13.3.2]. The
//! triptych "is not a nicety: debugging a blend bug from three images takes minutes;
//! from a scalar it takes hours."

use std::fs::{self, File};
use std::io::{BufReader, BufWriter};
use std::path::Path;

use super::color::{Lab, delta_e2000, srgb8_to_lab};

/// Diff amplification factor for the third panel of the triptych (`10` §5.3).
pub const AMPLIFY_16X: f64 = 16.0;

/// A straight-alpha RGBA8 image. (ADR-010: straight alpha in the CPU model.)
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Image {
    /// Width in pixels.
    pub width: u32,
    /// Height in pixels.
    pub height: u32,
    /// `width * height * 4` bytes, row-major, RGBA, **straight** alpha.
    pub rgba: Vec<u8>,
}

impl Image {
    /// A new image filled with one colour.
    #[must_use]
    pub fn filled(width: u32, height: u32, rgba: [u8; 4]) -> Self {
        let n = (width as usize) * (height as usize);
        let mut buf = Vec::with_capacity(n * 4);
        for _ in 0..n {
            buf.extend_from_slice(&rgba);
        }
        Self {
            width,
            height,
            rgba: buf,
        }
    }

    /// `(width, height)`.
    #[must_use]
    pub const fn size(&self) -> (u32, u32) {
        (self.width, self.height)
    }

    /// The pixel at `(x, y)`.
    #[must_use]
    pub fn pixel(&self, x: u32, y: u32) -> [u8; 4] {
        let i = ((y as usize) * (self.width as usize) + (x as usize)) * 4;
        [
            self.rgba[i],
            self.rgba[i + 1],
            self.rgba[i + 2],
            self.rgba[i + 3],
        ]
    }

    /// Set the pixel at `(x, y)`.
    pub fn set_pixel(&mut self, x: u32, y: u32, px: [u8; 4]) {
        let i = ((y as usize) * (self.width as usize) + (x as usize)) * 4;
        self.rgba[i..i + 4].copy_from_slice(&px);
    }

    /// Read an RGBA8 PNG.
    ///
    /// # Errors
    ///
    /// Any decode failure, or a non-8-bit / non-RGBA PNG. The harness is deliberately
    /// strict: a golden silently widened from RGBA8 to RGBA16 would change what the
    /// comparison means.
    pub fn load_png(path: &Path) -> Result<Self, String> {
        let file = File::open(path).map_err(|e| format!("{}: {e}", path.display()))?;
        // png 0.18 requires `BufRead + Seek`.
        let decoder = png::Decoder::new(BufReader::new(file));
        let mut reader = decoder
            .read_info()
            .map_err(|e| format!("{}: {e}", path.display()))?;
        let mut buf = vec![0; reader.output_buffer_size().unwrap_or(0)];
        let info = reader
            .next_frame(&mut buf)
            .map_err(|e| format!("{}: {e}", path.display()))?;
        if info.color_type != png::ColorType::Rgba || info.bit_depth != png::BitDepth::Eight {
            return Err(format!(
                "{}: expected 8-bit RGBA, got {:?}/{:?}",
                path.display(),
                info.color_type,
                info.bit_depth
            ));
        }
        buf.truncate(info.buffer_size());
        Ok(Self {
            width: info.width,
            height: info.height,
            rgba: buf,
        })
    }

    /// Write an RGBA8 PNG, creating parent directories.
    ///
    /// # Errors
    ///
    /// Any I/O or encode failure.
    pub fn save_png(&self, path: &Path) -> Result<(), String> {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).map_err(|e| format!("{}: {e}", parent.display()))?;
        }
        let file = File::create(path).map_err(|e| format!("{}: {e}", path.display()))?;
        let mut encoder = png::Encoder::new(BufWriter::new(file), self.width, self.height);
        encoder.set_color(png::ColorType::Rgba);
        encoder.set_depth(png::BitDepth::Eight);
        let mut writer = encoder
            .write_header()
            .map_err(|e| format!("{}: {e}", path.display()))?;
        writer
            .write_image_data(&self.rgba)
            .map_err(|e| format!("{}: {e}", path.display()))
    }

    /// Lab of the pixel at `(x, y)`, ignoring alpha.
    ///
    /// Alpha is compared **separately, in output levels** (`10` §5.3): "a composite
    /// right in RGB and wrong in alpha looks identical over white and is a real bug."
    #[must_use]
    pub fn lab_at(&self, x: u32, y: u32) -> Lab {
        let [r, g, b, _] = self.pixel(x, y);
        srgb8_to_lab(r, g, b)
    }
}

/// A per-pixel ΔE2000 map plus the summary statistics `10` §5.3 requires.
#[derive(Debug, Clone)]
pub struct DeltaMap {
    width: u32,
    height: u32,
    values: Vec<f64>,
}

impl DeltaMap {
    /// Compute ΔE2000 per pixel between two same-sized images.
    #[must_use]
    pub fn compute(expected: &Image, actual: &Image) -> Self {
        let mut values = Vec::with_capacity((expected.width * expected.height) as usize);
        for y in 0..expected.height {
            for x in 0..expected.width {
                values.push(delta_e2000(expected.lab_at(x, y), actual.lab_at(x, y)));
            }
        }
        Self {
            width: expected.width,
            height: expected.height,
            values,
        }
    }

    /// Arithmetic mean ΔE.
    #[must_use]
    pub fn mean(&self) -> f64 {
        if self.values.is_empty() {
            return 0.0;
        }
        self.values.iter().sum::<f64>() / self.values.len() as f64
    }

    /// The `p`-th percentile (`10` §5.3 asks for P99.9), by nearest rank.
    #[must_use]
    pub fn percentile(&self, p: f64) -> f64 {
        if self.values.is_empty() {
            return 0.0;
        }
        let mut sorted = self.values.clone();
        sorted.sort_by(f64::total_cmp);
        let rank = ((p / 100.0) * (sorted.len() as f64 - 1.0)).round() as usize;
        sorted[rank.min(sorted.len() - 1)]
    }

    /// Largest ΔE anywhere.
    #[must_use]
    pub fn max(&self) -> f64 {
        self.values.iter().copied().fold(0.0, f64::max)
    }

    /// How many pixels exceed `threshold`.
    #[must_use]
    pub fn count_above(&self, threshold: f64) -> usize {
        self.values.iter().filter(|v| **v > threshold).count()
    }

    /// Bounding box of the pixels above `threshold`, as `{x, y, width, height}`.
    #[must_use]
    pub fn bbox_above(&self, threshold: f64) -> Option<(u32, u32, u32, u32)> {
        let (mut x0, mut y0, mut x1, mut y1) = (u32::MAX, u32::MAX, 0_u32, 0_u32);
        let mut any = false;
        for y in 0..self.height {
            for x in 0..self.width {
                if self.values[(y * self.width + x) as usize] > threshold {
                    any = true;
                    x0 = x0.min(x);
                    y0 = y0.min(y);
                    x1 = x1.max(x);
                    y1 = y1.max(y);
                }
            }
        }
        any.then(|| (x0, y0, x1 - x0 + 1, y1 - y0 + 1))
    }

    /// The amplified diff panel: ΔE × `factor`, clamped to 255, as greyscale.
    #[must_use]
    pub fn amplified(&self, factor: f64) -> Image {
        let mut img = Image::filled(self.width, self.height, [0, 0, 0, 255]);
        for y in 0..self.height {
            for x in 0..self.width {
                let v = (self.values[(y * self.width + x) as usize] * factor).clamp(0.0, 255.0);
                let g = v as u8;
                img.set_pixel(x, y, [g, g, g, 255]);
            }
        }
        img
    }
}

/// Maximum alpha difference, in **output levels** (`10` §5.3).
#[must_use]
pub fn max_alpha_delta_levels(expected: &Image, actual: &Image) -> u32 {
    let mut worst = 0_u32;
    for i in (3..expected.rgba.len()).step_by(4) {
        let d = u32::from(expected.rgba[i].abs_diff(actual.rgba[i]));
        worst = worst.max(d);
    }
    worst
}

/// The three panels `10` §5.3 emits on failure, side by side with the worst region
/// boxed in the actual panel.
#[derive(Debug)]
pub struct Triptych<'a> {
    /// The blessed golden.
    pub expected: &'a Image,
    /// What we produced.
    pub actual: &'a Image,
    /// ΔE × 16, greyscale.
    pub diff: Image,
    /// Bounding box of the over-threshold region, in the actual panel's coordinates.
    pub boxed: Option<(u32, u32, u32, u32)>,
}

/// Write the triptych and a `meta.json` beside it.
///
/// Returns the path of the PNG written.
///
/// # Errors
///
/// Any I/O failure.
pub fn write_triptych(
    dir: &Path,
    t: &Triptych<'_>,
    meta: &str,
) -> Result<std::path::PathBuf, String> {
    const GUTTER: u32 = 8;
    let w = t.expected.width;
    let h = t.expected.height;
    let total_w = w * 3 + GUTTER * 2;

    // Magenta gutters: no plausible image content is this colour, so the panel
    // boundaries are unambiguous in a screenshot pasted into an issue.
    let mut out = Image::filled(total_w, h, [255, 0, 255, 255]);

    let mut blit = |src: &Image, ox: u32| {
        for y in 0..h.min(src.height) {
            for x in 0..w.min(src.width) {
                out.set_pixel(ox + x, y, src.pixel(x, y));
            }
        }
    };
    blit(t.expected, 0);
    blit(t.actual, w + GUTTER);
    blit(&t.diff, (w + GUTTER) * 2);

    if let Some((bx, by, bw, bh)) = t.boxed {
        // Box it in the *actual* panel, which is the one a reviewer looks at.
        let ox = w + GUTTER;
        let red = [255, 32, 32, 255];
        for x in bx..(bx + bw).min(w) {
            out.set_pixel(ox + x, by, red);
            out.set_pixel(ox + x, (by + bh - 1).min(h - 1), red);
        }
        for y in by..(by + bh).min(h) {
            out.set_pixel(ox + bx, y, red);
            out.set_pixel(ox + (bx + bw - 1).min(w - 1), y, red);
        }
    }

    fs::create_dir_all(dir).map_err(|e| format!("{}: {e}", dir.display()))?;
    let png_path = dir.join("triptych.png");
    out.save_png(&png_path)?;
    fs::write(dir.join("meta.json"), meta).map_err(|e| format!("{}: {e}", dir.display()))?;
    Ok(png_path)
}
