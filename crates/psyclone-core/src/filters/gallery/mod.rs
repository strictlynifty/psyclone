//! Filter Gallery host — **P6-18**.
//! Artistic / Brush Strokes / Sketch / Texture / Stylize — lightweight CPU stubs.
//! Real Photoshop galleries are multi-pass; these are honest preview approximations.

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]

/// Gallery set categories.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum GallerySet {
    Artistic,
    BrushStrokes,
    Sketch,
    Texture,
    Stylize,
}

/// Named gallery filter (subset of Photoshop's menu).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum GalleryFilter {
    // Artistic
    ColoredPencil,
    DryBrush,
    // Brush Strokes
    AngledStrokes,
    // Sketch
    Charcoal,
    // Texture
    Grain,
    // Stylize
    Emboss,
    FindEdges,
}

impl GalleryFilter {
    #[must_use]
    pub fn set(self) -> GallerySet {
        match self {
            Self::ColoredPencil | Self::DryBrush => GallerySet::Artistic,
            Self::AngledStrokes => GallerySet::BrushStrokes,
            Self::Charcoal => GallerySet::Sketch,
            Self::Grain => GallerySet::Texture,
            Self::Emboss | Self::FindEdges => GallerySet::Stylize,
        }
    }

    #[must_use]
    pub fn label(self) -> &'static str {
        match self {
            Self::ColoredPencil => "Colored Pencil",
            Self::DryBrush => "Dry Brush",
            Self::AngledStrokes => "Angled Strokes",
            Self::Charcoal => "Charcoal",
            Self::Grain => "Grain",
            Self::Emboss => "Emboss",
            Self::FindEdges => "Find Edges",
        }
    }
}

/// Apply a gallery filter preview (in-place style: src → dst).
pub fn apply_gallery_rgba8(
    filter: GalleryFilter,
    src: &[u8],
    dst: &mut [u8],
    width: u32,
    height: u32,
    amount: f32,
) {
    let w = width as usize;
    let h = height as usize;
    let n = w.saturating_mul(h);
    if src.len() < n * 4 || dst.len() < n * 4 {
        return;
    }
    let a = amount.clamp(0.0, 1.0);
    match filter {
        GalleryFilter::FindEdges => find_edges(src, dst, w, h),
        GalleryFilter::Emboss => emboss(src, dst, w, h, a),
        GalleryFilter::Charcoal => charcoal(src, dst, n, a),
        GalleryFilter::Grain => grain(src, dst, n, a),
        GalleryFilter::ColoredPencil | GalleryFilter::DryBrush | GalleryFilter::AngledStrokes => {
            posterize_mix(src, dst, n, a);
        }
    }
}

fn luminance(r: u8, g: u8, b: u8) -> u8 {
    ((77u32 * u32::from(r) + 150 * u32::from(g) + 29 * u32::from(b)) / 256) as u8
}

fn find_edges(src: &[u8], dst: &mut [u8], w: usize, h: usize) {
    for y in 0..h {
        for x in 0..w {
            let o = (y * w + x) * 4;
            let c0 = luminance(src[o], src[o + 1], src[o + 2]);
            let mut gx = 0i32;
            let mut gy = 0i32;
            for (dx, dy, wx, wy) in [
                (-1i32, 0, -1, 0),
                (1, 0, 1, 0),
                (0, -1, 0, -1),
                (0, 1, 0, 1),
            ] {
                let nx = (x as i32 + dx).clamp(0, w as i32 - 1) as usize;
                let ny = (y as i32 + dy).clamp(0, h as i32 - 1) as usize;
                let j = (ny * w + nx) * 4;
                let l = i32::from(luminance(src[j], src[j + 1], src[j + 2]));
                gx += l * wx;
                gy += l * wy;
            }
            let mag = ((gx * gx + gy * gy) as f32).sqrt().min(255.0) as u8;
            let edge = 255u8.saturating_sub(mag);
            dst[o] = edge;
            dst[o + 1] = edge;
            dst[o + 2] = edge;
            dst[o + 3] = src[o + 3];
            let _ = c0;
        }
    }
}

fn emboss(src: &[u8], dst: &mut [u8], w: usize, h: usize, amount: f32) {
    for y in 0..h {
        for x in 0..w {
            let o = (y * w + x) * 4;
            let nx = x.saturating_sub(1);
            let ny = y.saturating_sub(1);
            let j = (ny * w + nx) * 4;
            for c in 0..3 {
                let d = i32::from(src[o + c]) - i32::from(src[j + c]);
                let v = 128 + (d as f32 * amount) as i32;
                dst[o + c] = v.clamp(0, 255) as u8;
            }
            dst[o + 3] = src[o + 3];
        }
    }
}

fn charcoal(src: &[u8], dst: &mut [u8], n: usize, amount: f32) {
    for i in 0..n {
        let o = i * 4;
        let y = luminance(src[o], src[o + 1], src[o + 2]);
        // invert + threshold-ish
        let v = 255u8.saturating_sub(y);
        let t = if v as f32 > 128.0 * (1.0 - amount) {
            255
        } else {
            0
        };
        dst[o] = t;
        dst[o + 1] = t;
        dst[o + 2] = t;
        dst[o + 3] = src[o + 3];
    }
}

fn grain(src: &[u8], dst: &mut [u8], n: usize, amount: f32) {
    for i in 0..n {
        let o = i * 4;
        // deterministic hash noise
        let noise = {
            let mut h = (i as u32).wrapping_mul(0x9E37_79B9);
            h ^= h >> 16;
            h = h.wrapping_mul(0x85EB_CA6B);
            ((h >> 24) as i32) - 128
        };
        for c in 0..3 {
            let v = i32::from(src[o + c]) + (noise as f32 * amount) as i32;
            dst[o + c] = v.clamp(0, 255) as u8;
        }
        dst[o + 3] = src[o + 3];
    }
}

fn posterize_mix(src: &[u8], dst: &mut [u8], n: usize, amount: f32) {
    let levels = (2.0 + amount * 6.0).round().max(2.0) as i32;
    let step = 255.0 / (levels - 1) as f32;
    for i in 0..n {
        let o = i * 4;
        for c in 0..3 {
            let v = f32::from(src[o + c]);
            let q = ((v / step).round() * step).clamp(0.0, 255.0);
            dst[o + c] = (v * (1.0 - amount) + q * amount).round() as u8;
        }
        dst[o + 3] = src[o + 3];
    }
}

#[cfg(test)]
#[allow(clippy::indexing_slicing)]
mod tests {
    use super::*;

    #[test]
    fn emboss_runs() {
        let src = vec![128u8; 16];
        let mut dst = vec![0u8; 16];
        apply_gallery_rgba8(GalleryFilter::Emboss, &src, &mut dst, 2, 2, 0.5);
        assert_eq!(dst[3], 128);
    }

    #[test]
    fn grain_deterministic() {
        let src = vec![100u8; 16];
        let mut a = vec![0u8; 16];
        let mut b = vec![0u8; 16];
        apply_gallery_rgba8(GalleryFilter::Grain, &src, &mut a, 2, 2, 0.5);
        apply_gallery_rgba8(GalleryFilter::Grain, &src, &mut b, 2, 2, 0.5);
        assert_eq!(a, b);
    }
}
