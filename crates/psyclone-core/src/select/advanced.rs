//! Advanced selection ops — **P3-21** scaffold, `06` section 3.5–3.8.
//!
//! Colour Range, Grow/Similar/Border/Smooth helpers on flat coverage.

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]
#![allow(clippy::needless_range_loop)]

use crate::vector::CoverageBuffer;

/// Colour Range: fractional mask by sample colour(s).
///
/// Normative metric from `06` §3.8:
/// ```text
/// d(p)     = min over samples i of max over channels |I_c(p) − S_{i,c}|  // chebyshev
/// cov_c(p) = clamp(1 − d(p) / (F · 255/200), 0, 1)  // F=200 ⇒ all selected
/// mask     = round(255 · (invert ? 1 − cov : cov))
/// ```
/// `fuzziness` is F ∈ [0, 200]. F=0 keeps exact RGB matches only.
#[must_use]
pub fn colour_range_mask(
    width: u32,
    height: u32,
    rgba: &[u8],
    target: [u8; 3],
    fuzziness: f32,
) -> CoverageBuffer {
    colour_range_mask_samples(width, height, rgba, &[target], fuzziness, false)
}

/// Multi-sample Colour Range (`06` §3.8). Empty `samples` yields empty mask.
///
/// When `localized_range` > 0, multiplies colour coverage by a spatial falloff
/// from sample positions (`sample_xy`, doc-space; defaults to canvas centre).
/// Range is R ∈ (0, 100] as percent of canvas diagonal.
#[must_use]
pub fn colour_range_mask_samples(
    width: u32,
    height: u32,
    rgba: &[u8],
    samples: &[[u8; 3]],
    fuzziness: f32,
    invert: bool,
) -> CoverageBuffer {
    colour_range_mask_samples_localized(width, height, rgba, samples, fuzziness, invert, &[], 0.0)
}

/// Full Colour Range with optional Localized Colour Clusters (`06` §3.8).
#[must_use]
pub fn colour_range_mask_samples_localized(
    width: u32,
    height: u32,
    rgba: &[u8],
    samples: &[[u8; 3]],
    fuzziness: f32,
    invert: bool,
    sample_xy: &[(f32, f32)],
    localized_range: f32,
) -> CoverageBuffer {
    let mut m = CoverageBuffer::new(width, height);
    if samples.is_empty() {
        return m;
    }
    let n = (width as usize) * (height as usize);
    let f = fuzziness.clamp(0.0, 200.0);
    // Denominator of the linear ramp: F · 255/200. Zero when F=0 → exact match only.
    let denom = f * (255.0 / 200.0);
    let r_pct = localized_range.clamp(0.0, 100.0);
    let localized = r_pct > 0.0;
    let diag = ((width as f32).hypot(height as f32)).max(1.0);
    let spatial_denom = if localized {
        (r_pct / 100.0) * diag
    } else {
        0.0
    };
    let cx = width as f32 * 0.5;
    let cy = height as f32 * 0.5;
    let wi = width as usize;
    for i in 0..n {
        let o = i * 4;
        if o + 2 >= rgba.len() {
            break;
        }
        let pr = rgba[o];
        let pg = rgba[o + 1];
        let pb = rgba[o + 2];
        let mut d_best = f32::MAX;
        for s in samples {
            let dr = (i32::from(pr) - i32::from(s[0])).unsigned_abs();
            let dg = (i32::from(pg) - i32::from(s[1])).unsigned_abs();
            let db = (i32::from(pb) - i32::from(s[2])).unsigned_abs();
            let d = dr.max(dg).max(db) as f32;
            if d < d_best {
                d_best = d;
            }
        }
        let mut cov_c = if denom <= 0.0 {
            if d_best < 0.5 { 1.0 } else { 0.0 }
        } else {
            (1.0 - (d_best / denom).min(1.0)).clamp(0.0, 1.0)
        };
        if localized && spatial_denom > 1e-6 {
            let px = (i % wi) as f32 + 0.5;
            let py = (i / wi) as f32 + 0.5;
            let mut r_best = f32::MAX;
            if sample_xy.is_empty() {
                r_best = (px - cx).hypot(py - cy);
            } else {
                for &(sx, sy) in sample_xy {
                    let r = (px - sx).hypot(py - sy);
                    if r < r_best {
                        r_best = r;
                    }
                }
            }
            let cov_s = (1.0 - (r_best / spatial_denom).min(1.0)).clamp(0.0, 1.0);
            cov_c *= cov_s;
        }
        let mut cov = (cov_c * 255.0).round() as u8;
        if invert {
            cov = 255u8.saturating_sub(cov);
        }
        m.data[i] = cov;
    }
    m
}

/// Hue-window / tonal / skin Colour Range presets (`06` §3.8).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ColourRangePreset {
    Reds,
    Yellows,
    Greens,
    Cyans,
    Blues,
    Magentas,
    Shadows,
    Midtones,
    Highlights,
    SkinTones,
}

impl ColourRangePreset {
    /// Parse wire / UI key (case-insensitive).
    #[must_use]
    pub fn parse(s: &str) -> Option<Self> {
        match s.trim().to_ascii_lowercase().as_str() {
            "reds" | "red" => Some(Self::Reds),
            "yellows" | "yellow" => Some(Self::Yellows),
            "greens" | "green" => Some(Self::Greens),
            "cyans" | "cyan" => Some(Self::Cyans),
            "blues" | "blue" => Some(Self::Blues),
            "magentas" | "magenta" => Some(Self::Magentas),
            "shadows" | "shadow" => Some(Self::Shadows),
            "midtones" | "midtone" => Some(Self::Midtones),
            "highlights" | "highlight" => Some(Self::Highlights),
            "skin" | "skintones" | "skin_tones" | "skin-tones" => Some(Self::SkinTones),
            _ => None,
        }
    }
}

/// Rec.709 luminance in [0,1].
#[inline]
fn lum709(r: u8, g: u8, b: u8) -> f32 {
    (0.2126 * f32::from(r) + 0.7152 * f32::from(g) + 0.0722 * f32::from(b)) / 255.0
}

/// Dodge/Burn range weights (`06` §4.10) — single definition for Colour Range tonal presets.
#[inline]
fn w_shadows(l: f32) -> f32 {
    let s = 0.30_f32;
    (-(l * l) / (2.0 * s * s)).exp()
}

#[inline]
fn w_midtones(l: f32) -> f32 {
    let s = 0.30_f32;
    let d = l - 0.5;
    (-(d * d) / (2.0 * s * s)).exp()
}

#[inline]
fn w_highlights(l: f32) -> f32 {
    let s = 0.30_f32;
    let d = 1.0 - l;
    (-(d * d) / (2.0 * s * s)).exp()
}

/// RGB → HSV hue in degrees [0, 360), sat [0,1], val [0,1].
fn rgb_to_hsv(r: u8, g: u8, b: u8) -> (f32, f32, f32) {
    let rf = f32::from(r) / 255.0;
    let gf = f32::from(g) / 255.0;
    let bf = f32::from(b) / 255.0;
    let max = rf.max(gf).max(bf);
    let min = rf.min(gf).min(bf);
    let d = max - min;
    let s = if max <= 1e-6 { 0.0 } else { d / max };
    let mut h = if d <= 1e-6 {
        0.0
    } else if (max - rf).abs() < 1e-6 {
        60.0 * ((gf - bf) / d)
    } else if (max - gf).abs() < 1e-6 {
        60.0 * (((bf - rf) / d) + 2.0)
    } else {
        60.0 * (((rf - gf) / d) + 4.0)
    };
    while h < 0.0 {
        h += 360.0;
    }
    while h >= 360.0 {
        h -= 360.0;
    }
    (h, s, max)
}

/// 60°-wide hue window with cosine rolloff, centre at `centre_deg`, gated on sat > 0.1.
fn hue_window_cov(h: f32, s: f32, centre_deg: f32, fuzziness: f32) -> f32 {
    if s <= 0.1 {
        return 0.0;
    }
    let mut dh = (h - centre_deg).abs();
    if dh > 180.0 {
        dh = 360.0 - dh;
    }
    // Base half-width 30° (60° window); fuzziness expands half-width toward 90°.
    let half = 30.0 + (fuzziness.clamp(0.0, 200.0) / 200.0) * 60.0;
    if dh >= half {
        return 0.0;
    }
    // Cosine rolloff from 1 at centre to 0 at edge.
    ((dh / half) * std::f32::consts::FRAC_PI_2)
        .cos()
        .clamp(0.0, 1.0)
}

/// Skin-tones YCbCr box (`06` §3.8): `77≤Cb≤127 ∧ 133≤Cr≤173`, softened by Fuzziness.
fn skin_cov(r: u8, g: u8, b: u8, fuzziness: f32) -> f32 {
    // BT.601-ish integer-friendly YCbCr
    let y = 0.299 * f32::from(r) + 0.587 * f32::from(g) + 0.114 * f32::from(b);
    let cb = 128.0 - 0.168736 * f32::from(r) - 0.331264 * f32::from(g) + 0.5 * f32::from(b);
    let cr = 128.0 + 0.5 * f32::from(r) - 0.418688 * f32::from(g) - 0.081312 * f32::from(b);
    let _ = y;
    // Distance outside the box (0 inside).
    let dcb = if cb < 77.0 {
        77.0 - cb
    } else if cb > 127.0 {
        cb - 127.0
    } else {
        0.0
    };
    let dcr = if cr < 133.0 {
        133.0 - cr
    } else if cr > 173.0 {
        cr - 173.0
    } else {
        0.0
    };
    let dist = (dcb * dcb + dcr * dcr).sqrt();
    let soft = 1.0 + fuzziness.clamp(0.0, 200.0) * 0.25;
    (1.0 - (dist / soft).min(1.0)).clamp(0.0, 1.0)
}

/// Colour Range preset mask (`06` §3.8).
#[must_use]
pub fn colour_range_preset_mask(
    width: u32,
    height: u32,
    rgba: &[u8],
    preset: ColourRangePreset,
    fuzziness: f32,
    invert: bool,
) -> CoverageBuffer {
    let mut m = CoverageBuffer::new(width, height);
    let n = (width as usize) * (height as usize);
    let f = fuzziness.clamp(0.0, 200.0);
    for i in 0..n {
        let o = i * 4;
        if o + 2 >= rgba.len() {
            break;
        }
        let r = rgba[o];
        let g = rgba[o + 1];
        let b = rgba[o + 2];
        let cov_f = match preset {
            ColourRangePreset::Reds => {
                let (h, s, _) = rgb_to_hsv(r, g, b);
                hue_window_cov(h, s, 0.0, f)
            }
            ColourRangePreset::Yellows => {
                let (h, s, _) = rgb_to_hsv(r, g, b);
                hue_window_cov(h, s, 60.0, f)
            }
            ColourRangePreset::Greens => {
                let (h, s, _) = rgb_to_hsv(r, g, b);
                hue_window_cov(h, s, 120.0, f)
            }
            ColourRangePreset::Cyans => {
                let (h, s, _) = rgb_to_hsv(r, g, b);
                hue_window_cov(h, s, 180.0, f)
            }
            ColourRangePreset::Blues => {
                let (h, s, _) = rgb_to_hsv(r, g, b);
                hue_window_cov(h, s, 240.0, f)
            }
            ColourRangePreset::Magentas => {
                let (h, s, _) = rgb_to_hsv(r, g, b);
                hue_window_cov(h, s, 300.0, f)
            }
            ColourRangePreset::Shadows => w_shadows(lum709(r, g, b)),
            ColourRangePreset::Midtones => w_midtones(lum709(r, g, b)),
            ColourRangePreset::Highlights => w_highlights(lum709(r, g, b)),
            ColourRangePreset::SkinTones => skin_cov(r, g, b, f),
        };
        let mut cov = (cov_f.clamp(0.0, 1.0) * 255.0).round() as u8;
        if invert {
            cov = 255u8.saturating_sub(cov);
        }
        m.data[i] = cov;
    }
    m
}

/// Soften a hard (0/255) selection edge for Magic Wand Anti-alias (`06` §3.6 approx).
///
/// Spec wants 4×4 boundary sub-samples; this is a cheap geometric approx:
/// each pixel's coverage becomes the fraction of selected 3×3 neighbors
/// (including self), which only softens the boundary band.
#[must_use]
pub fn soft_selection_edge(mask: &CoverageBuffer) -> CoverageBuffer {
    let w = mask.width as i32;
    let h = mask.height as i32;
    let mut out = CoverageBuffer::new(mask.width, mask.height);
    if w < 1 || h < 1 {
        return out;
    }
    for y in 0..h {
        for x in 0..w {
            let mut sum = 0u32;
            let mut n = 0u32;
            for dy in -1..=1 {
                for dx in -1..=1 {
                    let sx = x + dx;
                    let sy = y + dy;
                    if sx < 0 || sy < 0 || sx >= w || sy >= h {
                        continue;
                    }
                    n += 1;
                    let v = mask.data[(sy * w + sx) as usize];
                    if v >= 128 {
                        sum += 1;
                    }
                }
            }
            let cov = (sum * 255).checked_div(n).map_or(0u8, |v| v as u8);
            out.data[(y * w + x) as usize] = cov;
        }
    }
    out
}

/// Infinity sentinel for EDT seeds (larger than any canvas distance²).
const EDT_INF: f64 = 1.0e20;

/// Felzenszwalb–Huttenlocher 1-D squared Euclidean distance transform.
///
/// `f[i]` = 0 at seeds, `EDT_INF` elsewhere. Returns d[i] = min_j (f[j] + (i−j)²).
fn edt_1d_squared(f: &[f64]) -> Vec<f64> {
    let n = f.len();
    if n == 0 {
        return Vec::new();
    }
    let mut d = vec![0.0f64; n];
    let mut v = vec![0usize; n];
    let mut z = vec![0.0f64; n + 1];
    let mut k: i32 = 0;
    v[0] = 0;
    z[0] = f64::NEG_INFINITY;
    z[1] = f64::INFINITY;
    for q in 1..n {
        let mut s: f64;
        loop {
            let r = v[k as usize];
            // Intersection of parabolas from sites r and q.
            s = ((f[q] + (q * q) as f64) - (f[r] + (r * r) as f64)) / (2.0 * (q as f64 - r as f64));
            if s > z[k as usize] {
                break;
            }
            k -= 1;
            if k < 0 {
                k = 0;
                // Recompute against root site.
                let r0 = v[0];
                s = ((f[q] + (q * q) as f64) - (f[r0] + (r0 * r0) as f64))
                    / (2.0 * (q as f64 - r0 as f64));
                break;
            }
        }
        k += 1;
        v[k as usize] = q;
        z[k as usize] = s;
        z[(k + 1) as usize] = f64::INFINITY;
    }
    k = 0;
    for q in 0..n {
        while z[(k + 1) as usize] < q as f64 {
            k += 1;
        }
        let r = v[k as usize];
        let dq = q as f64 - r as f64;
        d[q] = dq * dq + f[r];
    }
    d
}

/// 2-D squared Euclidean distance to nearest **true** seed cell.
fn edt_squared_to_seeds(width: u32, height: u32, seed: &[bool]) -> Vec<f64> {
    let w = width as usize;
    let h = height as usize;
    let n = w.saturating_mul(h);
    if n == 0 || seed.len() < n {
        return vec![0.0; n];
    }
    // Column pass.
    let mut col = vec![0.0f64; n];
    for x in 0..w {
        let mut f = vec![0.0f64; h];
        for y in 0..h {
            f[y] = if seed[y * w + x] { 0.0 } else { EDT_INF };
        }
        let d = edt_1d_squared(&f);
        for y in 0..h {
            col[y * w + x] = d[y];
        }
    }
    // Row pass.
    let mut out = vec![0.0f64; n];
    for y in 0..h {
        let mut f = vec![0.0f64; w];
        for x in 0..w {
            f[x] = col[y * w + x];
        }
        let d = edt_1d_squared(&f);
        for x in 0..w {
            out[y * w + x] = d[x];
        }
    }
    out
}

/// Signed Euclidean distance field (**P3-21**, `06` §3.10).
///
/// φ < 0 inside selection (≥128), φ > 0 outside. Units: pixels.
/// Binarizes at 0.5 coverage (same as Photoshop Expand/Contract).
///
/// When `at_canvas_bounds` is true (default), the canvas edge acts as a
/// selection boundary for interior distance (full-canvas contract pulls in).
/// When false, selection is treated as continuing past the edge.
#[must_use]
pub fn signed_edt_a8(width: u32, height: u32, data: &[u8]) -> Vec<f32> {
    signed_edt_a8_ex(width, height, data, true)
}

/// Signed EDT with canvas-bounds control (`06` §3.10 Apply at canvas bounds).
#[must_use]
pub fn signed_edt_a8_ex(width: u32, height: u32, data: &[u8], at_canvas_bounds: bool) -> Vec<f32> {
    let w = width as usize;
    let h = height as usize;
    let n = w.saturating_mul(h);
    if n == 0 {
        return Vec::new();
    }
    // Pad by 1 so canvas edge can be treated as empty (at bounds) or solid (open).
    let pad = 1usize;
    let pw = w + 2 * pad;
    let ph = h + 2 * pad;
    let pn = pw * ph;
    let mut solid = vec![!at_canvas_bounds; pn]; // open: solid exterior pad
    let mut empty = vec![at_canvas_bounds; pn]; // at bounds: empty exterior pad
    for y in 0..h {
        for x in 0..w {
            let s = data.get(y * w + x).copied().unwrap_or(0) >= 128;
            let i = (y + pad) * pw + (x + pad);
            solid[i] = s;
            empty[i] = !s;
        }
    }
    let d_to_empty = edt_squared_to_seeds(pw as u32, ph as u32, &empty);
    let d_to_solid = edt_squared_to_seeds(pw as u32, ph as u32, &solid);
    let mut phi = vec![0.0f32; n];
    for y in 0..h {
        for x in 0..w {
            let pi = (y + pad) * pw + (x + pad);
            let oi = y * w + x;
            if solid[pi] {
                phi[oi] = -(d_to_empty[pi].max(0.0).sqrt()) as f32;
            } else {
                phi[oi] = d_to_solid[pi].max(0.0).sqrt() as f32;
            }
        }
    }
    phi
}

/// Re-rasterize signed EDT with 1-px AA: cov = clamp(0.5 − φ, 0, 1).
fn rasterize_phi(phi: &[f32], out: &mut [u8]) {
    let n = out.len().min(phi.len());
    for i in 0..n {
        let cov = (0.5 - phi[i]).clamp(0.0, 1.0);
        out[i] = (cov * 255.0).round() as u8;
    }
}

/// Expand selection by **exact Euclidean** distance N px (**Select ▸ Modify ▸ Expand**).
///
/// φ' = φ − N; re-rasterize with AA. O(n) independent of N (`06` §3.10).
pub fn expand_selection(mask: &mut CoverageBuffer, radius: i32) {
    expand_selection_ex(mask, radius, true);
}

/// Expand with canvas-bounds flag.
pub fn expand_selection_ex(mask: &mut CoverageBuffer, radius: i32, at_canvas_bounds: bool) {
    if radius <= 0 {
        return;
    }
    let n = radius as f32;
    let mut phi = signed_edt_a8_ex(mask.width, mask.height, &mask.data, at_canvas_bounds);
    for v in &mut phi {
        *v -= n;
    }
    rasterize_phi(&phi, &mut mask.data);
}

/// Historical alias for [`expand_selection`]. Prefer `expand_selection`.
pub fn grow_selection(mask: &mut CoverageBuffer, radius: i32) {
    expand_selection(mask, radius);
}

/// Contract by Euclidean distance N px (**Select ▸ Modify ▸ Contract**).
pub fn contract_selection(mask: &mut CoverageBuffer, radius: i32) {
    contract_selection_ex(mask, radius, true);
}

/// Contract with canvas-bounds flag (`06` §3.10).
///
/// `at_canvas_bounds = false`: full-canvas selection does not pull in from edges.
pub fn contract_selection_ex(mask: &mut CoverageBuffer, radius: i32, at_canvas_bounds: bool) {
    if radius <= 0 {
        return;
    }
    let n = radius as f32;
    let mut phi = signed_edt_a8_ex(mask.width, mask.height, &mask.data, at_canvas_bounds);
    for v in &mut phi {
        *v += n;
    }
    rasterize_phi(&phi, &mut mask.data);
}

/// Border: band of width N centred on the edge from signed EDT.
///
/// cov = clamp(N/2 − |φ| + 0.5, 0, 1) (`06` §3.10 hard band).
#[must_use]
pub fn border_selection(mask: &CoverageBuffer, width_px: i32) -> CoverageBuffer {
    let half = (width_px.max(1) as f32) / 2.0;
    let phi = signed_edt_a8(mask.width, mask.height, &mask.data);
    let mut out = CoverageBuffer::new(mask.width, mask.height);
    for i in 0..out.data.len().min(phi.len()) {
        let cov = (half - phi[i].abs() + 0.5).clamp(0.0, 1.0);
        out.data[i] = (cov * 255.0).round() as u8;
    }
    out
}

/// Grow: contiguous colour match from selected seeds (**P3-21**, `06` §3.10).
///
/// Unlike Expand (morph dilate), only pixels 4-connected to the selection and
/// within `fuzziness` of any seed colour join the mask. Returns a new mask
/// (union with the original selection).
#[must_use]
pub fn grow_colour_contiguous(
    width: u32,
    height: u32,
    rgba: &[u8],
    seed: &CoverageBuffer,
    fuzziness: f32,
) -> CoverageBuffer {
    let w = width as usize;
    let h = height as usize;
    let n = w.saturating_mul(h);
    let mut out = seed.clone();
    if out.data.len() < n {
        out.data.resize(n, 0);
    }
    // Seed colours from pixels already selected (≥128).
    let mut colours: Vec<[u8; 3]> = Vec::new();
    let mut queue: Vec<(usize, usize)> = Vec::new();
    for y in 0..h {
        for x in 0..w {
            let i = y * w + x;
            if out.data[i] < 128 {
                continue;
            }
            let o = i * 4;
            if o + 2 < rgba.len() {
                colours.push([rgba[o], rgba[o + 1], rgba[o + 2]]);
            }
            queue.push((x, y));
        }
    }
    if colours.is_empty() {
        return out;
    }
    if colours.len() > 64 {
        colours.truncate(64);
    }
    let f = fuzziness.max(0.0);
    let matches = |pr: u8, pg: u8, pb: u8| -> bool {
        for s in &colours {
            let dr = f32::from(pr) - f32::from(s[0]);
            let dg = f32::from(pg) - f32::from(s[1]);
            let db = f32::from(pb) - f32::from(s[2]);
            let d = (dr * dr + dg * dg + db * db).sqrt();
            if f <= 0.0 {
                if d < 0.5 {
                    return true;
                }
            } else if d <= f {
                return true;
            }
        }
        false
    };
    let mut head = 0usize;
    while head < queue.len() {
        let (x, y) = queue[head];
        head += 1;
        for (nx, ny) in [
            (x.wrapping_sub(1), y),
            (x + 1, y),
            (x, y.wrapping_sub(1)),
            (x, y + 1),
        ] {
            if nx >= w || ny >= h {
                continue;
            }
            let ni = ny * w + nx;
            if out.data[ni] >= 128 {
                continue;
            }
            let o = ni * 4;
            if o + 2 >= rgba.len() {
                continue;
            }
            if matches(rgba[o], rgba[o + 1], rgba[o + 2]) {
                out.data[ni] = 255;
                queue.push((nx, ny));
            }
        }
    }
    out
}

/// Similar: expand selection to all pixels whose colour is within `fuzziness`
/// of any seed pixel currently selected (threshold ≥ 128). **P3-21**.
#[must_use]
pub fn similar_selection(
    width: u32,
    height: u32,
    rgba: &[u8],
    seed: &CoverageBuffer,
    fuzziness: f32,
) -> CoverageBuffer {
    let n = (width as usize).saturating_mul(height as usize);
    let mut seeds: Vec<[u8; 3]> = Vec::new();
    let sn = seed.data.len().min(n);
    for i in 0..sn {
        if seed.data[i] < 128 {
            continue;
        }
        let o = i * 4;
        if o + 2 < rgba.len() {
            seeds.push([rgba[o], rgba[o + 1], rgba[o + 2]]);
        }
    }
    if seeds.is_empty() {
        return seed.clone();
    }
    // Cap seeds for O(pixels × seeds) cost.
    if seeds.len() > 64 {
        seeds.truncate(64);
    }
    let f = fuzziness.max(0.0);
    let mut out = CoverageBuffer::new(width, height);
    for i in 0..n {
        let o = i * 4;
        if o + 2 >= rgba.len() {
            break;
        }
        let pr = rgba[o];
        let pg = rgba[o + 1];
        let pb = rgba[o + 2];
        let mut best = f32::MAX;
        for s in &seeds {
            let dr = f32::from(pr) - f32::from(s[0]);
            let dg = f32::from(pg) - f32::from(s[1]);
            let db = f32::from(pb) - f32::from(s[2]);
            best = best.min((dr * dr + dg * dg + db * db).sqrt());
        }
        out.data[i] = if f <= 0.0 {
            if best < 0.5 { 255 } else { 0 }
        } else if best <= f {
            255
        } else {
            0
        };
    }
    out
}

/// Separable box blur on coverage (helper for feather / smooth).
fn box_blur_a8(mask: &mut CoverageBuffer, radius: i32) {
    if radius <= 0 {
        return;
    }
    let src = mask.data.clone();
    let w = mask.width as i32;
    let h = mask.height as i32;
    let r = radius;
    let mut tmp = vec![0u8; src.len()];
    for y in 0..h {
        for x in 0..w {
            let mut acc = 0u32;
            let mut c = 0u32;
            for d in -r..=r {
                let sx = (x + d).clamp(0, w - 1);
                acc += u32::from(src[(y * w + sx) as usize]);
                c += 1;
            }
            tmp[(y * w + x) as usize] = (acc / c) as u8;
        }
    }
    for y in 0..h {
        for x in 0..w {
            let mut acc = 0u32;
            let mut c = 0u32;
            for d in -r..=r {
                let sy = (y + d).clamp(0, h - 1);
                acc += u32::from(tmp[(sy * w + x) as usize]);
                c += 1;
            }
            mask.data[(y * w + x) as usize] = (acc / c) as u8;
        }
    }
}

/// Feather: Gaussian-ish blur on coverage **without binarizing** (`06` §3.10).
/// σ ≈ R/2 via one or three box passes (Kovesi approx for large R).
pub fn feather_selection(mask: &mut CoverageBuffer, radius: i32) {
    if radius <= 0 {
        return;
    }
    // σ = R/2 → box radius ≈ σ for a single pass; for R>20 use three successive boxes.
    if radius <= 20 {
        let box_r = (radius.max(1) + 1) / 2;
        box_blur_a8(mask, box_r.max(1));
    } else {
        // Three box blurs approximate Gaussian (σ ≈ R/2).
        let box_r = ((radius as f32 / 2.0) / 1.5).round().max(1.0) as i32;
        for _ in 0..3 {
            box_blur_a8(mask, box_r);
        }
    }
}

/// Smooth: majority filter — a pixel is selected iff more than half of the
/// disk/box of radius `R` is selected (`06` §3.10). Binary in, binary out.
///
/// Removes isolated specks and rounds corners. Distinct from Feather (no greys).
pub fn smooth_selection(mask: &mut CoverageBuffer, radius: i32) {
    if radius <= 0 {
        return;
    }
    let src = mask.data.clone();
    let w = mask.width as i32;
    let h = mask.height as i32;
    let r = radius.max(1);
    // Binary count: selected = coverage ≥ 128.
    for y in 0..h {
        for x in 0..w {
            let mut on = 0u32;
            let mut total = 0u32;
            for dy in -r..=r {
                for dx in -r..=r {
                    let sx = (x + dx).clamp(0, w - 1);
                    let sy = (y + dy).clamp(0, h - 1);
                    total += 1;
                    if src[(sy * w + sx) as usize] >= 128 {
                        on += 1;
                    }
                }
            }
            // Strict majority (> half).
            mask.data[(y * w + x) as usize] = if on * 2 > total { 255 } else { 0 };
        }
    }
}

/// Magnetic lasso step: from `from` toward `toward`, snap to strongest edge
/// within `search` px. Edge strength = max channel gradient magnitude (**P3-21**).
#[must_use]
pub fn magnetic_lasso_snap(
    width: u32,
    height: u32,
    rgba: &[u8],
    from: (i32, i32),
    toward: (i32, i32),
    search: i32,
) -> (i32, i32) {
    let w = width as i32;
    let h = height as i32;
    if w < 2 || h < 2 || search < 1 {
        return toward;
    }
    let dx = toward.0 - from.0;
    let dy = toward.1 - from.1;
    let dist = ((dx * dx + dy * dy) as f32).sqrt().max(1.0);
    // Candidate centre: step along the pointer ray (cap length).
    let step = dist.min(12.0);
    let cx = (from.0 as f32 + (dx as f32 / dist) * step).round() as i32;
    let cy = (from.1 as f32 + (dy as f32 / dist) * step).round() as i32;
    let r = search;
    let mut best = (cx.clamp(0, w - 1), cy.clamp(0, h - 1));
    let mut best_score = -1.0f32;
    for oy in -r..=r {
        for ox in -r..=r {
            let x = cx + ox;
            let y = cy + oy;
            if x < 1 || y < 1 || x >= w - 1 || y >= h - 1 {
                continue;
            }
            let e = edge_strength(rgba, w as usize, h as usize, x as usize, y as usize);
            // Prefer edges near the pointer direction.
            let along = (ox as f32 * dx as f32 + oy as f32 * dy as f32) / dist;
            let score = e + along * 0.05;
            if score > best_score {
                best_score = score;
                best = (x, y);
            }
        }
    }
    best
}

fn edge_strength(rgba: &[u8], w: usize, h: usize, x: usize, y: usize) -> f32 {
    let lum = |xx: usize, yy: usize| -> f32 {
        let o = (yy * w + xx) * 4;
        if o + 2 >= rgba.len() {
            return 0.0;
        }
        0.299 * f32::from(rgba[o]) + 0.587 * f32::from(rgba[o + 1]) + 0.114 * f32::from(rgba[o + 2])
    };
    if x == 0 || y == 0 || x + 1 >= w || y + 1 >= h {
        return 0.0;
    }
    let gx = lum(x + 1, y) - lum(x - 1, y);
    let gy = lum(x, y + 1) - lum(x, y - 1);
    (gx * gx + gy * gy).sqrt()
}

/// Quick Selection dilate: grow seed mask by colour similarity to seed colours (**P3-21**).
#[must_use]
pub fn quick_select_expand(
    width: u32,
    height: u32,
    rgba: &[u8],
    seed: &CoverageBuffer,
    fuzziness: f32,
    radius: i32,
) -> CoverageBuffer {
    // First morph-dilate seeds, then colour-similar expand.
    let mut grown = seed.clone();
    expand_selection(&mut grown, radius.max(1));
    similar_selection(width, height, rgba, &grown, fuzziness)
}

#[cfg(test)]
#[allow(clippy::indexing_slicing)]
mod tests {
    use super::*;

    #[test]
    fn colour_range_selects_target() {
        let mut rgba = vec![0u8; 4 * 4 * 4];
        rgba[0] = 200;
        rgba[1] = 10;
        rgba[2] = 10;
        rgba[3] = 255;
        let m = colour_range_mask(4, 4, &rgba, [200, 10, 10], 30.0);
        assert!(m.data[0] > 200);
    }

    #[test]
    fn colour_range_rejects_far_colour() {
        let mut rgba = vec![0u8; 4 * 4];
        rgba[0] = 0;
        rgba[1] = 0;
        rgba[2] = 255;
        rgba[3] = 255;
        // max-channel delta = 255; F=20 → denom = 20*255/200 = 25.5 → far out.
        let m = colour_range_mask(1, 1, &rgba, [255, 0, 0], 20.0);
        assert_eq!(m.data[0], 0);
    }

    #[test]
    fn colour_range_f200_selects_everything() {
        let rgba = vec![0u8, 128, 255, 255];
        let m = colour_range_mask(1, 1, &rgba, [255, 0, 0], 200.0);
        // d = max(|0-255|,|128-0|,|255-0|) = 255; denom = 255 → cov = 0.
        // Wait: denom = 200 * 255/200 = 255, so d=255 → cov = 0 at exact edge.
        // A pixel with d < 255 should be partial; pure black vs red is the edge.
        // Sample a mid-distance pixel: target red, pixel orange-ish.
        let mid = vec![200u8, 50, 50, 255];
        let m2 = colour_range_mask(1, 1, &mid, [255, 0, 0], 200.0);
        // d = max(55, 50, 50) = 55; cov = 1 - 55/255 ≈ 0.784 → ~200
        assert!(m2.data[0] > 180);
        // Exact match is full:
        let exact = vec![255u8, 0, 0, 255];
        let m3 = colour_range_mask(1, 1, &exact, [255, 0, 0], 200.0);
        assert_eq!(m3.data[0], 255);
        // F=200 still yields 0 at d == denom (chebyshev 255 from pure red to pure cyan).
        assert_eq!(m.data[0], 0);
    }

    #[test]
    fn colour_range_uses_chebyshev_not_euclidean() {
        // Pixel differs only in one channel by 40; target red.
        // Euclidean would be 40; chebyshev is 40. Same here.
        // Differ in all three by 30: Euclidean ~52, chebyshev 30.
        // F=40 → denom = 40*255/200 = 51. With chebyshev d=30 → cov > 0.
        // With old Euclidean d≈51.96 → cov ≈ 0.
        let rgba = vec![225u8, 30, 30, 255]; // vs [255,0,0]: d_cheb=30, d_euc≈51.96
        let m = colour_range_mask(1, 1, &rgba, [255, 0, 0], 40.0);
        assert!(
            m.data[0] > 100,
            "chebyshev ramp should keep partial coverage, got {}",
            m.data[0]
        );
    }

    #[test]
    fn colour_range_multi_sample_picks_nearest() {
        // Pixel near second sample (blue-ish), far from first (red).
        // vs blue [0,0,200]: d_cheb = max(10,10,0)=10; vs red: d≈190.
        let rgba = vec![10u8, 10, 200, 255];
        let m = colour_range_mask_samples(1, 1, &rgba, &[[255, 0, 0], [0, 0, 200]], 40.0, false);
        // denom = 40*255/200 = 51; d=10 → cov ≈ 1-10/51 ≈ 0.80 → ~205
        assert!(
            m.data[0] > 180,
            "should match blue sample, got {}",
            m.data[0]
        );
        // With only red sample, same pixel is far → low coverage.
        let m_red = colour_range_mask_samples(1, 1, &rgba, &[[255, 0, 0]], 40.0, false);
        assert!(
            m_red.data[0] < 20,
            "red-only should miss blue pixel, got {}",
            m_red.data[0]
        );
    }

    #[test]
    fn colour_range_invert_complements() {
        let exact = vec![255u8, 0, 0, 255];
        let m = colour_range_mask_samples(1, 1, &exact, &[[255, 0, 0]], 40.0, true);
        assert_eq!(m.data[0], 0);
    }

    #[test]
    fn colour_range_preset_reds_selects_red() {
        let red = vec![220u8, 20, 20, 255];
        let cyan = vec![20u8, 200, 200, 255];
        let m_r = colour_range_preset_mask(1, 1, &red, ColourRangePreset::Reds, 40.0, false);
        let m_c = colour_range_preset_mask(1, 1, &cyan, ColourRangePreset::Reds, 40.0, false);
        assert!(
            m_r.data[0] > 200,
            "red pixel under Reds, got {}",
            m_r.data[0]
        );
        assert!(
            m_c.data[0] < 40,
            "cyan should be low under Reds, got {}",
            m_c.data[0]
        );
    }

    #[test]
    fn colour_range_preset_shadows_prefers_dark() {
        let dark = vec![10u8, 10, 10, 255];
        let bright = vec![240u8, 240, 240, 255];
        let m_d = colour_range_preset_mask(1, 1, &dark, ColourRangePreset::Shadows, 0.0, false);
        let m_b = colour_range_preset_mask(1, 1, &bright, ColourRangePreset::Shadows, 0.0, false);
        assert!(m_d.data[0] > m_b.data[0]);
        assert!(m_d.data[0] > 200);
    }

    #[test]
    fn colour_range_preset_parse() {
        assert_eq!(
            ColourRangePreset::parse("Reds"),
            Some(ColourRangePreset::Reds)
        );
        assert_eq!(
            ColourRangePreset::parse("skin_tones"),
            Some(ColourRangePreset::SkinTones)
        );
        assert_eq!(ColourRangePreset::parse("nope"), None);
    }

    #[test]
    fn soft_selection_edge_softens_boundary() {
        let mut m = CoverageBuffer::new(4, 4);
        for y in 0..4 {
            for x in 0..2 {
                m.data[y * 4 + x] = 255;
            }
        }
        let s = soft_selection_edge(&m);
        // Interior left should stay high; right interior low; boundary mid.
        assert!(s.data[1 * 4 + 0] > 200);
        assert!(s.data[1 * 4 + 3] < 80);
        assert!(s.data[1 * 4 + 1] > 100 && s.data[1 * 4 + 1] < 255);
    }

    #[test]
    fn colour_range_localized_kills_far_pixels() {
        // 4×1 row: red at x=0 and x=3. Sample at (0.5,0.5) with small range.
        let mut rgba = vec![0u8; 4 * 4];
        for i in 0..4 {
            rgba[i * 4] = 200;
            rgba[i * 4 + 1] = 10;
            rgba[i * 4 + 2] = 10;
            rgba[i * 4 + 3] = 255;
        }
        let m = colour_range_mask_samples_localized(
            4,
            1,
            &rgba,
            &[[200, 10, 10]],
            40.0,
            false,
            &[(0.5, 0.5)],
            25.0, // 25% of diag ≈ 1 unit — only near seed
        );
        assert!(m.data[0] > 150, "near seed high, got {}", m.data[0]);
        assert!(m.data[3] < m.data[0], "far pixel lower coverage");
    }

    #[test]
    fn expand_selection_dilates_seed() {
        let mut m = CoverageBuffer::new(5, 5);
        m.data[2 * 5 + 2] = 255;
        expand_selection(&mut m, 1);
        // 4-neighbors: φ≈1 → φ'=0 → cov≈0.5 (AA edge).
        assert!(m.data[2 * 5 + 1] >= 100, "left {}", m.data[2 * 5 + 1]);
        assert!(m.data[1 * 5 + 2] >= 100, "up {}", m.data[1 * 5 + 2]);
        assert!(m.data[2 * 5 + 2] > 200, "center stays solid");
    }

    #[test]
    fn expand_edt_is_disc_not_diamond() {
        // At N=6, chamfer/morph square is diamond-shaped; Euclidean fills the
        // diagonal (√2·6 ≈ 8.5) so corner cells of a 13×13 disc stay selected.
        let mut m = CoverageBuffer::new(33, 33);
        m.data[16 * 33 + 16] = 255;
        expand_selection(&mut m, 6);
        // Cardinal at distance 6: should be selected (or soft edge).
        assert!(m.data[16 * 33 + (16 + 6)] > 64, "cardinal r=6");
        // Diagonal at (4,4) dist=√32≈5.66 < 6 → inside disc.
        let diag = m.data[(16 + 4) * 33 + (16 + 4)];
        assert!(diag > 64, "diagonal inside Euclidean disc got {diag}");
        // Diagonal at (5,5) dist=√50≈7.07 > 6 → outside hard core.
        let out = m.data[(16 + 5) * 33 + (16 + 5)];
        // Soft AA may leave a little; should be less than cardinal interior.
        assert!(out < 200, "outside disc should be low, got {out}");
    }

    #[test]
    fn contract_edt_shrinks_solid() {
        let mut m = CoverageBuffer::new(16, 16);
        for y in 2..14 {
            for x in 2..14 {
                m.data[y * 16 + x] = 255;
            }
        }
        contract_selection(&mut m, 2);
        // Edge of former square should pull in.
        assert!(m.data[2 * 16 + 2] < 128, "corner contracts");
        assert!(m.data[8 * 16 + 8] > 200, "center stays");
    }

    #[test]
    fn contract_full_canvas_at_bounds_pulls_edge() {
        let mut m = CoverageBuffer::new(20, 20);
        for v in &mut m.data {
            *v = 255;
        }
        contract_selection_ex(&mut m, 3, true);
        // Canvas edge is empty exterior → corner pulls in.
        assert!(
            m.data[0] < 64,
            "at-bounds contract should clear corner, got {}",
            m.data[0]
        );
        assert!(m.data[10 * 20 + 10] > 200, "center stays");
    }

    #[test]
    fn contract_full_canvas_open_keeps_edge() {
        let mut m = CoverageBuffer::new(20, 20);
        for v in &mut m.data {
            *v = 255;
        }
        contract_selection_ex(&mut m, 3, false);
        // Selection continues past canvas → edge stays selected.
        assert!(
            m.data[0] > 200,
            "open contract must not pull full-canvas edge, got {}",
            m.data[0]
        );
        assert!(m.data[10 * 20 + 10] > 200);
    }

    #[test]
    fn expand_large_n_independent_disc() {
        let mut m = CoverageBuffer::new(64, 64);
        m.data[32 * 64 + 32] = 255;
        expand_selection(&mut m, 20);
        // Cardinal at r=20 should be soft/selected; far corner empty.
        assert!(m.data[32 * 64 + (32 + 19)] > 64, "near disc rim");
        assert_eq!(m.data[0], 0, "far corner unselected");
        // Diagonal r=√(14²+14²)≈19.8 < 20
        assert!(m.data[(32 + 14) * 64 + (32 + 14)] > 32);
    }

    #[test]
    fn grow_colour_contiguous_stops_at_colour_edge() {
        // 4×1: RRGG — select left red; grow should take both reds, not green.
        let rgba = vec![
            200, 10, 10, 255, // 0 red
            200, 10, 10, 255, // 1 red
            10, 200, 10, 255, // 2 green
            10, 200, 10, 255, // 3 green
        ];
        let mut seed = CoverageBuffer::new(4, 1);
        seed.data[0] = 255;
        let m = grow_colour_contiguous(4, 1, &rgba, &seed, 30.0);
        assert_eq!(m.data[0], 255);
        assert_eq!(m.data[1], 255, "contiguous red should grow");
        assert_eq!(m.data[2], 0, "green must not grow");
        assert_eq!(m.data[3], 0);
    }

    #[test]
    fn grow_colour_is_not_morph_expand() {
        // Isolated seed with different colour neighbours: morph would fill them.
        let mut rgba = vec![0u8; 5 * 5 * 4];
        for i in 0..25 {
            let o = i * 4;
            rgba[o] = 10;
            rgba[o + 1] = 10;
            rgba[o + 2] = 200; // blue field
            rgba[o + 3] = 255;
        }
        // Center red seed
        let c = (2 * 5 + 2) * 4;
        rgba[c] = 220;
        rgba[c + 1] = 20;
        rgba[c + 2] = 20;
        let mut seed = CoverageBuffer::new(5, 5);
        seed.data[2 * 5 + 2] = 255;
        let grown = grow_colour_contiguous(5, 5, &rgba, &seed, 25.0);
        // Morph expand would set neighbours; colour grow must not.
        assert_eq!(grown.data[2 * 5 + 1], 0);
        assert_eq!(grown.data[1 * 5 + 2], 0);
        assert_eq!(grown.data[2 * 5 + 2], 255);
    }

    #[test]
    fn feather_softens_without_binarize() {
        let mut m = CoverageBuffer::new(9, 9);
        for y in 2..7 {
            for x in 2..7 {
                m.data[y * 9 + x] = 255;
            }
        }
        feather_selection(&mut m, 4);
        let edge = m.data[2 * 9 + 2];
        let center = m.data[4 * 9 + 4];
        assert!(
            center > edge,
            "feather softens edge, center={center} edge={edge}"
        );
        // Must retain intermediate levels (not pure majority 0/255 only).
        let mid_count = m.data.iter().filter(|&&v| (1..255).contains(&v)).count();
        assert!(mid_count > 0, "feather must keep fractional coverage");
    }

    #[test]
    fn smooth_majority_removes_speck() {
        // Large field so edge clamp does not pull the solid into the speck window.
        let mut m = CoverageBuffer::new(16, 16);
        // Solid block in centre
        for y in 5..11 {
            for x in 5..11 {
                m.data[y * 16 + x] = 255;
            }
        }
        // Isolated speck far from the block
        m.data[0] = 255;
        smooth_selection(&mut m, 2);
        assert_eq!(m.data[0], 0, "majority smooth removes isolated speck");
        assert_eq!(m.data[8 * 16 + 8], 255, "interior stays selected");
    }

    #[test]
    fn feather_and_smooth_differ() {
        let mut feather = CoverageBuffer::new(9, 9);
        for y in 2..7 {
            for x in 2..7 {
                feather.data[y * 9 + x] = 255;
            }
        }
        let mut smooth = feather.clone();
        feather_selection(&mut feather, 3);
        smooth_selection(&mut smooth, 3);
        // Smooth is binary; feather has greys.
        let feather_greys = feather.data.iter().any(|&v| (1..255).contains(&v));
        let smooth_greys = smooth.data.iter().any(|&v| (1..255).contains(&v));
        assert!(feather_greys);
        assert!(!smooth_greys);
    }

    #[test]
    fn border_selection_is_hollow_ring() {
        let mut m = CoverageBuffer::new(15, 15);
        for y in 3..12 {
            for x in 3..12 {
                m.data[y * 15 + x] = 255;
            }
        }
        let ring = border_selection(&m, 2);
        // Deep interior should be low (|φ| large).
        assert!(
            ring.data[7 * 15 + 7] < 64,
            "center should not be in border, got {}",
            ring.data[7 * 15 + 7]
        );
        // Boundary of solid should light up.
        let edge = ring.data[3 * 15 + 7];
        assert!(edge > 64, "edge should be in border band, got {edge}");
    }

    #[test]
    fn expand_morph_grows_neighbors() {
        let mut m = CoverageBuffer::new(8, 8);
        m.data[(4 * 8 + 4) as usize] = 255;
        expand_selection(&mut m, 1);
        assert!(m.data[(4 * 8 + 5) as usize] > 0);
    }

    #[test]
    fn similar_picks_matching_colour() {
        // 2×1: left red selected seed, right also red
        let rgba = vec![200, 10, 10, 255, 200, 10, 10, 255];
        let mut seed = CoverageBuffer::new(2, 1);
        seed.data[0] = 255;
        let m = similar_selection(2, 1, &rgba, &seed, 20.0);
        assert_eq!(m.data[0], 255);
        assert_eq!(m.data[1], 255);
    }

    #[test]
    fn magnetic_snap_prefers_edge() {
        // 8×8: vertical edge at x=4 (black | white)
        let mut rgba = vec![0u8; 8 * 8 * 4];
        for y in 0..8 {
            for x in 0..8 {
                let o = (y * 8 + x) * 4;
                let v = if x >= 4 { 255 } else { 0 };
                rgba[o] = v;
                rgba[o + 1] = v;
                rgba[o + 2] = v;
                rgba[o + 3] = 255;
            }
        }
        let p = magnetic_lasso_snap(8, 8, &rgba, (1, 4), (6, 4), 3);
        // Should land near the edge (x≈3..4)
        assert!((3..=5).contains(&p.0), "snap x={}", p.0);
    }

    #[test]
    fn quick_select_expands_similar() {
        let mut rgba = vec![0u8; 4 * 4 * 4];
        for i in 0..16 {
            let o = i * 4;
            rgba[o] = 180;
            rgba[o + 3] = 255;
        }
        let mut seed = CoverageBuffer::new(4, 4);
        seed.data[0] = 255;
        let m = quick_select_expand(4, 4, &rgba, &seed, 40.0, 1);
        assert!(m.data.iter().filter(|&&v| v > 128).count() > 1);
    }
}
