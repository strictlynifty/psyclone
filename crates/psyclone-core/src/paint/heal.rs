//! Healing family — **P3-22**, `06` section 4.4.
//!
//! Spot healing (proximity match), patch (normal mode), red-eye, and a
//! lightweight gradient-domain blend for healing brush dabs.

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]
#![allow(clippy::needless_range_loop)]
// Heal kernels pack many pixel parameters (planes, radii, diffusion coefficients)
// by nature; splitting them into structs just adds plumbing without changing the
// call sites that already pass the raw values.
#![allow(clippy::too_many_arguments)]

/// Sample RGB at integer coords with clamp.
fn sample(rgba: &[u8], w: i32, h: i32, x: i32, y: i32) -> [u8; 4] {
    let x = x.clamp(0, w - 1);
    let y = y.clamp(0, h - 1);
    let i = ((y * w + x) * 4) as usize;
    [rgba[i], rgba[i + 1], rgba[i + 2], rgba[i + 3]]
}

/// Normalise Diffusion option 1..=7 (`06` §4.4). Wire `0` → default 5.
#[inline]
pub fn clamp_diffusion(d: u8) -> u8 {
    if d == 0 {
        5
    } else {
        d.clamp(1, 7)
    }
}

/// Smooth Dirichlet boundary field with a cheap Gaussian-ish box pass.
///
/// Spec: σ = diffusion/2 on BC `b` before the Laplace solve. Implemented as
/// `diffusion` iterations of 4-neighbour average **among boundary cells only**
/// (never dilute with zeroed interior before warm-start).
fn smooth_boundary_field(f: &mut [f32], mask: &[u8], side: usize, n: usize, diffusion: u8) {
    let d = clamp_diffusion(diffusion);
    // σ = d/2 → roughly d box passes is enough for ring smoothing.
    let passes = usize::from(d);
    if passes == 0 || n == 0 || side == 0 {
        return;
    }
    let mut tmp = f.to_vec();
    for _ in 0..passes {
        for y in 0..side {
            for x in 0..side {
                let li = y * side + x;
                if mask[li] != 2 {
                    continue;
                }
                for c in 0..3 {
                    let mut sum = f[li * 3 + c];
                    let mut cnt = 1.0f32;
                    for (nx, ny) in [
                        (x.wrapping_sub(1), y),
                        (x + 1, y),
                        (x, y.wrapping_sub(1)),
                        (x, y + 1),
                    ] {
                        if nx >= side || ny >= side {
                            continue;
                        }
                        let ni = ny * side + nx;
                        // Boundary-only — interior may still be uninitialised.
                        if mask[ni] != 2 {
                            continue;
                        }
                        sum += f[ni * 3 + c];
                        cnt += 1.0;
                    }
                    tmp[li * 3 + c] = sum / cnt;
                }
            }
        }
        // Copy only boundary back.
        for li in 0..n {
            if mask[li] == 2 {
                for c in 0..3 {
                    f[li * 3 + c] = tmp[li * 3 + c];
                }
            }
        }
    }
}

/// Spot heal type — `06` §4.4.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum SpotHealMode {
    /// Harmonic extension of the annulus (default Proximity Match).
    #[default]
    Proximity,
    /// Non-parametric texture: tile 8×8 patches sampled from the annulus.
    CreateTexture,
}

/// Proximity-match spot heal: harmonic extension of the annulus into the disk
/// (Laplace fill with Dirichlet BC from the outer ring) — `06` §4.4.
///
/// Adversarial: if the thin ring has too few opaque samples, expand ring width
/// before falling back to a flat mean fill.
pub fn spot_heal_rgba8(
    rgba: &mut [u8],
    width: u32,
    height: u32,
    cx: i32,
    cy: i32,
    radius: i32,
) {
    spot_heal_rgba8_mode(
        rgba,
        width,
        height,
        cx,
        cy,
        radius,
        SpotHealMode::Proximity,
    );
}

/// Spot heal with explicit mode (**P3-22** Create Texture option).
pub fn spot_heal_rgba8_mode(
    rgba: &mut [u8],
    width: u32,
    height: u32,
    cx: i32,
    cy: i32,
    radius: i32,
    mode: SpotHealMode,
) {
    spot_heal_rgba8_mode_ex(rgba, width, height, cx, cy, radius, mode, 5);
}

/// Spot heal with Diffusion 1..=7 (`06` §4.4: σ = diffusion/2 on boundary BC).
pub fn spot_heal_rgba8_mode_ex(
    rgba: &mut [u8],
    width: u32,
    height: u32,
    cx: i32,
    cy: i32,
    radius: i32,
    mode: SpotHealMode,
    diffusion: u8,
) {
    if width == 0 || height == 0 || radius <= 0 {
        return;
    }
    let w = width as i32;
    let h = height as i32;
    let r = radius.min(64);
    let r2 = r * r;
    let diff = clamp_diffusion(diffusion);
    if matches!(mode, SpotHealMode::CreateTexture) {
        if r >= 2 && spot_heal_create_texture(rgba, w, h, cx, cy, r, r2) {
            return;
        }
        // Fall through to proximity if texture failed.
    }
    // Prefer harmonic fill when radius is large enough.
    if r >= 3 && spot_heal_harmonic(rgba, w, h, cx, cy, r, r2, diff) {
        return;
    }
    // Flat mean fallback (tiny brushes / sparse neighbourhood).
    let mut acc = [0u64; 3];
    let mut count = 0u64;
    for attempt in 0..3 {
        acc = [0u64; 3];
        count = 0u64;
        let ring_outer = r + 2 + attempt * 3;
        let outer2 = ring_outer * ring_outer;
        for dy in -ring_outer..=ring_outer {
            for dx in -ring_outer..=ring_outer {
                let d2 = dx * dx + dy * dy;
                if d2 > r2 && d2 <= outer2 {
                    let p = sample(rgba, w, h, cx + dx, cy + dy);
                    if p[3] > 0 {
                        acc[0] += u64::from(p[0]);
                        acc[1] += u64::from(p[1]);
                        acc[2] += u64::from(p[2]);
                        count += 1;
                    }
                }
            }
        }
        if count >= 8 {
            break;
        }
    }
    if count == 0 {
        return;
    }
    let avg = [
        (acc[0] / count) as u8,
        (acc[1] / count) as u8,
        (acc[2] / count) as u8,
    ];
    for dy in -r..=r {
        for dx in -r..=r {
            if dx * dx + dy * dy > r2 {
                continue;
            }
            let x = cx + dx;
            let y = cy + dy;
            if x < 0 || y < 0 || x >= w || y >= h {
                continue;
            }
            let i = ((y * w + x) * 4) as usize;
            let t = 1.0 - ((dx * dx + dy * dy) as f32).sqrt() / (r as f32 + 1e-3);
            let t = t.clamp(0.0, 1.0);
            for c in 0..3 {
                let src = f32::from(avg[c]);
                let dst = f32::from(rgba[i + c]);
                rgba[i + c] = (dst * (1.0 - t) + src * t).round().clamp(0.0, 255.0) as u8;
            }
        }
    }
}

/// Create Texture: sample 8×8 patches from the annulus, tile into the disk by
/// deterministic patch selection (hash of dest coords), soft radial blend.
fn spot_heal_create_texture(
    rgba: &mut [u8],
    w: i32,
    h: i32,
    cx: i32,
    cy: i32,
    r: i32,
    r2: i32,
) -> bool {
    const PS: i32 = 8; // patch size
    let ring = r + 4;
    let mut centres: Vec<(i32, i32)> = Vec::with_capacity(12);
    for k in 0..12 {
        let ang = std::f32::consts::TAU * (k as f32) / 12.0;
        let dist = (r + 3) as f32;
        let px = cx + (ang.cos() * dist).round() as i32;
        let py = cy + (ang.sin() * dist).round() as i32;
        // Require opaque samples in patch
        let mut opaque = 0i32;
        for dy in 0..PS {
            for dx in 0..PS {
                let p = sample(rgba, w, h, px + dx - PS / 2, py + dy - PS / 2);
                if p[3] > 0 {
                    opaque += 1;
                }
            }
        }
        if opaque >= (PS * PS) / 2 {
            centres.push((px, py));
        }
    }
    if centres.is_empty() {
        return false;
    }
    // Snapshot source so we don't sample partially written pixels.
    let copy = rgba.to_vec();
    for dy in -r..=r {
        for dx in -r..=r {
            let d2 = dx * dx + dy * dy;
            if d2 > r2 {
                continue;
            }
            let x = cx + dx;
            let y = cy + dy;
            if x < 0 || y < 0 || x >= w || y >= h {
                continue;
            }
            // Deterministic patch pick + local offset within 8×8.
            let hash = (x.wrapping_mul(374761393)
                ^ y.wrapping_mul(668265263)
                ^ r.wrapping_mul(1274126177))
            .unsigned_abs();
            let (pcx, pcy) = centres[(hash as usize) % centres.len()];
            let ox = (dx.rem_euclid(PS)) - PS / 2;
            let oy = (dy.rem_euclid(PS)) - PS / 2;
            let sp = sample(&copy, w, h, pcx + ox, pcy + oy);
            let t = 1.0 - (d2 as f32).sqrt() / (r as f32 + 1e-3);
            let t = t.clamp(0.0, 1.0);
            let i = ((y * w + x) * 4) as usize;
            for c in 0..3 {
                let src = f32::from(sp[c]);
                let dst = f32::from(rgba[i + c]);
                rgba[i + c] = (dst * (1.0 - t) + src * t).round().clamp(0.0, 255.0) as u8;
            }
            if rgba[i + 3] == 0 {
                rgba[i + 3] = sp[3].max(1);
            }
        }
    }
    // Soften seams with a short proximity pass on the rim only is optional; done.
    let _ = ring;
    true
}

/// Harmonic (Laplace) fill of disk from annulus samples. Returns false if ring sparse.
fn spot_heal_harmonic(
    rgba: &mut [u8],
    w: i32,
    h: i32,
    cx: i32,
    cy: i32,
    r: i32,
    r2: i32,
    diffusion: u8,
) -> bool {
    let side = (2 * r + 1) as usize;
    let n = side * side;
    // Dirichlet data from exterior annulus only (not the damaged interior rim).
    // Higher diffusion samples a slightly wider annulus (σ = d/2 px extra).
    let d = clamp_diffusion(diffusion);
    let ring_outer = r + 4 + i32::from(d / 2);
    let outer2 = ring_outer * ring_outer;
    let mut f = vec![0.0f32; n * 3];
    let mut mask = vec![0u8; n]; // 0 out, 1 interior, 2 boundary
    let mut boundary_count = 0usize;
    // Entire disk is free (interior) first.
    for dy in -r..=r {
        for dx in -r..=r {
            if dx * dx + dy * dy > r2 {
                continue;
            }
            let li = ((dy + r) as usize) * side + (dx + r) as usize;
            mask[li] = 1;
        }
    }
    // Project exterior annulus samples onto the disk perimeter as BC.
    for dy in -ring_outer..=ring_outer {
        for dx in -ring_outer..=ring_outer {
            let d2 = dx * dx + dy * dy;
            if d2 <= r2 || d2 > outer2 {
                continue;
            }
            let p = sample(rgba, w, h, cx + dx, cy + dy);
            if p[3] == 0 {
                continue;
            }
            let len = (d2 as f32).sqrt().max(1e-3);
            let ex = ((dx as f32 / len) * r as f32).round() as i32;
            let ey = ((dy as f32 / len) * r as f32).round() as i32;
            if ex * ex + ey * ey > r2 {
                continue;
            }
            let li = ((ey + r) as usize) * side + (ex + r) as usize;
            // Average multiple annulus hits onto the same perimeter cell.
            if mask[li] == 2 {
                for c in 0..3 {
                    f[li * 3 + c] = (f[li * 3 + c] + f32::from(p[c])) * 0.5;
                }
            } else {
                mask[li] = 2;
                boundary_count += 1;
                for c in 0..3 {
                    f[li * 3 + c] = f32::from(p[c]);
                }
            }
        }
    }
    if boundary_count < 4 {
        return false;
    }
    // Diffusion: smooth BC before solve (`06` §4.4 σ = diffusion/2).
    smooth_boundary_field(&mut f, &mask, side, n, d);
    // Warm-start interior from mean boundary colour.
    let mut bc_sum = [0.0f32; 3];
    let mut bc_n = 0.0f32;
    for li in 0..n {
        if mask[li] == 2 {
            for c in 0..3 {
                bc_sum[c] += f[li * 3 + c];
            }
            bc_n += 1.0;
        }
    }
    if bc_n > 0.0 {
        let mean = [bc_sum[0] / bc_n, bc_sum[1] / bc_n, bc_sum[2] / bc_n];
        for li in 0..n {
            if mask[li] == 1 {
                for c in 0..3 {
                    f[li * 3 + c] = mean[c];
                }
            }
        }
    }
    let iters = (r as usize * r as usize / 2 + 24).clamp(24, 96);
    let mut f_next = f.clone();
    for _ in 0..iters {
        for y in 0..side {
            for x in 0..side {
                let li = y * side + x;
                if mask[li] != 1 {
                    continue;
                }
                for c in 0..3 {
                    let mut sum = 0.0f32;
                    let mut cnt = 0.0f32;
                    for (nx, ny) in [
                        (x.wrapping_sub(1), y),
                        (x + 1, y),
                        (x, y.wrapping_sub(1)),
                        (x, y + 1),
                    ] {
                        if nx >= side || ny >= side {
                            continue;
                        }
                        let ni = ny * side + nx;
                        if mask[ni] == 0 {
                            continue;
                        }
                        sum += f[ni * 3 + c];
                        cnt += 1.0;
                    }
                    if cnt > 0.0 {
                        f_next[li * 3 + c] = sum / cnt;
                    }
                }
            }
        }
        for li in 0..n {
            if mask[li] == 2 {
                for c in 0..3 {
                    f_next[li * 3 + c] = f[li * 3 + c];
                }
            }
        }
        std::mem::swap(&mut f, &mut f_next);
    }
    for dy in -r..=r {
        for dx in -r..=r {
            let d2 = dx * dx + dy * dy;
            if d2 > r2 {
                continue;
            }
            let x = cx + dx;
            let y = cy + dy;
            if x < 0 || y < 0 || x >= w || y >= h {
                continue;
            }
            let li = ((dy + r) as usize) * side + (dx + r) as usize;
            if mask[li] == 0 {
                continue;
            }
            // Full replace interior; soft only the outer rim.
            let dist = (d2 as f32).sqrt();
            let t = if dist >= r as f32 - 1.5 {
                ((r as f32 - dist) / 1.5).clamp(0.35, 1.0)
            } else {
                1.0
            };
            let i = ((y * w + x) * 4) as usize;
            for c in 0..3 {
                let src = f[li * 3 + c].clamp(0.0, 255.0);
                let dst = f32::from(rgba[i + c]);
                rgba[i + c] = (dst * (1.0 - t) + src * t).round().clamp(0.0, 255.0) as u8;
            }
            if rgba[i + 3] == 0 {
                rgba[i + 3] = 255;
            }
        }
    }
    true
}

/// Patch Normal: copy source rect into dest rect with optional edge feather.
#[allow(clippy::too_many_arguments)]
pub fn patch_normal_rgba8(
    rgba: &mut [u8],
    width: u32,
    height: u32,
    src_x: i32,
    src_y: i32,
    dst_x: i32,
    dst_y: i32,
    pw: i32,
    ph: i32,
    feather: i32,
) {
    patch_ex_rgba8_diff(
        rgba,
        None,
        width,
        height,
        src_x,
        src_y,
        dst_x,
        dst_y,
        pw,
        ph,
        feather,
        false,
        None,
        5,
    );
}

/// Patch with optional heal (mean-colour match) and optional full-canvas A8 selection mask.
///
/// When `heal` is true, applies a boundary mean-bias like Healing Brush so the patch
/// blends into destination lighting (`06` §4.4 Patch Normal ≈ heal over selection).
/// When `sel_a8` is provided (full canvas length), multiplies blend by coverage/255.
/// `diffusion` 1..=7 widens the heal edge band (σ ≈ diffusion/2).
#[allow(clippy::too_many_arguments)]
pub fn patch_ex_rgba8(
    rgba: &mut [u8],
    // Optional external source plane (sample-all). Same size as rgba when present.
    source: Option<&[u8]>,
    width: u32,
    height: u32,
    src_x: i32,
    src_y: i32,
    dst_x: i32,
    dst_y: i32,
    pw: i32,
    ph: i32,
    feather: i32,
    heal: bool,
    sel_a8: Option<&[u8]>,
) {
    patch_ex_rgba8_diff(
        rgba, source, width, height, src_x, src_y, dst_x, dst_y, pw, ph, feather, heal,
        sel_a8, 5,
    );
}

/// Patch with explicit Diffusion (**P3-22**).
#[allow(clippy::too_many_arguments)]
pub fn patch_ex_rgba8_diff(
    rgba: &mut [u8],
    source: Option<&[u8]>,
    width: u32,
    height: u32,
    src_x: i32,
    src_y: i32,
    dst_x: i32,
    dst_y: i32,
    pw: i32,
    ph: i32,
    feather: i32,
    heal: bool,
    sel_a8: Option<&[u8]>,
    diffusion: u8,
) {
    patch_ex_rgba8_full(
        rgba, source, width, height, src_x, src_y, dst_x, dst_y, pw, ph, feather, heal,
        sel_a8, diffusion, false,
    );
}

/// Full patch control including Transparent (**P3-22**).
#[allow(clippy::too_many_arguments)]
pub fn patch_ex_rgba8_full(
    rgba: &mut [u8],
    source: Option<&[u8]>,
    width: u32,
    height: u32,
    src_x: i32,
    src_y: i32,
    dst_x: i32,
    dst_y: i32,
    pw: i32,
    ph: i32,
    feather: i32,
    heal: bool,
    sel_a8: Option<&[u8]>,
    diffusion: u8,
    // When true, skip pixels whose source alpha is 0.
    transparent: bool,
) {
    if width == 0 || height == 0 || pw <= 0 || ph <= 0 {
        return;
    }
    let w = width as i32;
    let h = height as i32;
    let plane = source.unwrap_or(rgba);
    let d = clamp_diffusion(diffusion);
    // Work on a copy of source region to allow overlap.
    let mut src_buf = vec![0u8; (pw * ph * 4) as usize];
    for y in 0..ph {
        for x in 0..pw {
            let p = sample(plane, w, h, src_x + x, src_y + y);
            let o = ((y * pw + x) * 4) as usize;
            src_buf[o..o + 4].copy_from_slice(&p);
        }
    }
    // Heal: mean bias dest − source on the outer ring of the rect.
    // Diffusion widens the sampling band (σ ≈ d/2).
    let bias = if heal {
        let mut acc = [0i64; 3];
        let mut n = 0i64;
        let band = (feather.max(1) + i32::from(d / 2)).min(16);
        for y in 0..ph {
            for x in 0..pw {
                let on_edge = x < band || y < band || x >= pw - band || y >= ph - band;
                if !on_edge {
                    continue;
                }
                let dx = dst_x + x;
                let dy = dst_y + y;
                if dx < 0 || dy < 0 || dx >= w || dy >= h {
                    continue;
                }
                if let Some(mask) = sel_a8 {
                    let mi = (dy as usize) * (w as usize) + (dx as usize);
                    if mask.get(mi).copied().unwrap_or(0) == 0 {
                        continue;
                    }
                }
                let so = ((y * pw + x) * 4) as usize;
                let di = ((dy * w + dx) * 4) as usize;
                for c in 0..3 {
                    acc[c] += i64::from(rgba[di + c]) - i64::from(src_buf[so + c]);
                }
                n += 1;
            }
        }
        if n > 0 {
            [
                (acc[0] / n) as i16,
                (acc[1] / n) as i16,
                (acc[2] / n) as i16,
            ]
        } else {
            [0i16; 3]
        }
    } else {
        [0i16; 3]
    };
    let f = feather.max(0) as f32;
    for y in 0..ph {
        for x in 0..pw {
            let dx = dst_x + x;
            let dy = dst_y + y;
            if dx < 0 || dy < 0 || dx >= w || dy >= h {
                continue;
            }
            let so = ((y * pw + x) * 4) as usize;
            // Transparent mode: skip empty source (PS Patch Transparent).
            if transparent && src_buf[so + 3] == 0 {
                continue;
            }
            let cov = if let Some(mask) = sel_a8 {
                let mi = (dy as usize) * (w as usize) + (dx as usize);
                f32::from(mask.get(mi).copied().unwrap_or(0)) / 255.0
            } else {
                1.0
            };
            if cov <= 1e-4 {
                continue;
            }
            let edge = if f <= 0.0 {
                1.0
            } else {
                let ex = (x as f32).min((pw - 1 - x) as f32);
                let ey = (y as f32).min((ph - 1 - y) as f32);
                (ex.min(ey) / f).clamp(0.0, 1.0)
            };
            let t = edge * cov;
            let di = ((dy * w + dx) * 4) as usize;
            for c in 0..3 {
                let s = (i16::from(src_buf[so + c]) + bias[c]).clamp(0, 255) as u8;
                let d = f32::from(rgba[di + c]);
                let sv = f32::from(s);
                rgba[di + c] = (d * (1.0 - t) + sv * t).round().clamp(0.0, 255.0) as u8;
            }
            // Preserve dest alpha.
        }
    }
}

/// Healing brush dab: gradient-domain Poisson membrane (Pérez et al. / `06` §4.4).
///
/// Solves Laplace on correction `f' = dest − g` with Dirichlet ring BC, then
/// writes `g + f'`. Falls back to mean-bias soft clone if boundary variance is
/// extreme (hard seam risk) or the disk is tiny.
///
/// When `source` is `Some`, source pixels are sampled from that buffer (composite);
/// destination reads/writes stay on `rgba` (active layer). Both must be full-canvas.
pub fn heal_dab_rgba8(
    rgba: &mut [u8],
    width: u32,
    height: u32,
    dst_cx: i32,
    dst_cy: i32,
    src_cx: i32,
    src_cy: i32,
    radius: i32,
) {
    heal_dab_rgba8_ex(
        rgba,
        None,
        width,
        height,
        dst_cx,
        dst_cy,
        src_cx,
        src_cy,
        radius,
        5,
    );
}

/// Extended heal: optional external source + Diffusion 1..=7 (**P3-22**).
pub fn heal_dab_rgba8_ex(
    rgba: &mut [u8],
    source: Option<&[u8]>,
    width: u32,
    height: u32,
    dst_cx: i32,
    dst_cy: i32,
    src_cx: i32,
    src_cy: i32,
    radius: i32,
    diffusion: u8,
) {
    if width == 0 || height == 0 || radius <= 0 {
        return;
    }
    let w = width as i32;
    let h = height as i32;
    let r = radius;
    let r2 = r * r;
    let diff = clamp_diffusion(diffusion);
    if let Some(comp) = source {
        // Sample All: source + visual dest lighting from composite; write active layer.
        if !poisson_heal(
            rgba, comp, comp, w, h, dst_cx, dst_cy, src_cx, src_cy, r, diff,
        ) {
            let bias = mean_bias(comp, comp, w, h, dst_cx, dst_cy, src_cx, src_cy, r, r2);
            apply_heal_mean(rgba, comp, w, h, dst_cx, dst_cy, src_cx, src_cy, r, r2, bias);
        }
    } else {
        let copy = rgba.to_vec();
        if !poisson_heal(
            rgba, &copy, &copy, w, h, dst_cx, dst_cy, src_cx, src_cy, r, diff,
        ) {
            let bias = mean_bias(&copy, &copy, w, h, dst_cx, dst_cy, src_cx, src_cy, r, r2);
            apply_heal_mean(rgba, &copy, w, h, dst_cx, dst_cy, src_cx, src_cy, r, r2, bias);
        }
    }
}

/// Discrete Poisson membrane on the disk. Returns false to request mean-bias fallback.
///
/// `dest_visual` supplies Dirichlet lighting (composite when Sample All Layers).
/// `src_plane` is `g`. Result `g + f'` is written into `dest` (active layer).
fn poisson_heal(
    dest: &mut [u8],
    src_plane: &[u8],
    dest_visual: &[u8],
    w: i32,
    h: i32,
    dst_cx: i32,
    dst_cy: i32,
    src_cx: i32,
    src_cy: i32,
    radius: i32,
    diffusion: u8,
) -> bool {
    // Tiny dabs: mean-bias is enough and cheaper.
    if radius < 3 {
        return false;
    }
    // Cap working radius so FixedBuffer-style cost stays brush-sized (~1 ms class).
    let r = radius.min(64);
    let r2 = r * r;
    let side = (2 * r + 1) as usize;
    let n = side * side;
    // Boundary variance of (dest_visual − src) — hard edges → clone fallback (`06` §4.4).
    let mut ring_vals: Vec<f32> = Vec::with_capacity(n);
    let ring_inner2 = (r - 1).max(0) * (r - 1).max(0);
    for dy in -r..=r {
        for dx in -r..=r {
            let d2 = dx * dx + dy * dy;
            if d2 < ring_inner2 || d2 > r2 {
                continue;
            }
            let sp = sample(src_plane, w, h, src_cx + dx, src_cy + dy);
            let dp = sample(dest_visual, w, h, dst_cx + dx, dst_cy + dy);
            let sg = 0.299 * f32::from(sp[0]) + 0.587 * f32::from(sp[1]) + 0.114 * f32::from(sp[2]);
            let dg = 0.299 * f32::from(dp[0]) + 0.587 * f32::from(dp[1]) + 0.114 * f32::from(dp[2]);
            ring_vals.push(dg - sg);
        }
    }
    if ring_vals.len() < 4 {
        return false;
    }
    let mean = ring_vals.iter().sum::<f32>() / ring_vals.len() as f32;
    let var = ring_vals
        .iter()
        .map(|v| {
            let d = *v - mean;
            d * d
        })
        .sum::<f32>()
        / ring_vals.len() as f32;
    // ~50 grey-level std-dev on ring → visible seam risk if we force membrane.
    if var.sqrt() > 55.0 {
        return false;
    }

    // Per-channel Jacobi solve for f' with Dirichlet BC on ring; interior Δf'=0.
    let mut f = vec![0.0f32; n * 3];
    let mut mask = vec![0u8; n]; // 0 outside disk, 1 interior, 2 boundary
    for dy in -r..=r {
        for dx in -r..=r {
            let d2 = dx * dx + dy * dy;
            if d2 > r2 {
                continue;
            }
            let li = ((dy + r) as usize) * side + (dx + r) as usize;
            let on_boundary = d2 >= ring_inner2;
            mask[li] = if on_boundary { 2 } else { 1 };
            let sp = sample(src_plane, w, h, src_cx + dx, src_cy + dy);
            let dp = sample(dest_visual, w, h, dst_cx + dx, dst_cy + dy);
            for c in 0..3 {
                let base = li * 3 + c;
                if on_boundary {
                    f[base] = f32::from(dp[c]) - f32::from(sp[c]);
                }
            }
        }
    }
    // Diffusion: smooth ring BC before warm-start / Jacobi (`06` §4.4).
    smooth_boundary_field(&mut f, &mask, side, n, diffusion);
    // Warm-start interior with mean ring correction (faster Jacobi).
    let mut bc_sum = [0.0f32; 3];
    let mut bc_n = 0.0f32;
    for li in 0..n {
        if mask[li] == 2 {
            for c in 0..3 {
                bc_sum[c] += f[li * 3 + c];
            }
            bc_n += 1.0;
        }
    }
    if bc_n > 0.0 {
        let mean_bc = [bc_sum[0] / bc_n, bc_sum[1] / bc_n, bc_sum[2] / bc_n];
        for li in 0..n {
            if mask[li] == 1 {
                for c in 0..3 {
                    f[li * 3 + c] = mean_bc[c];
                }
            }
        }
    }

    // Iterations scale with radius (solve diameter across disk).
    let iters = (r as usize * 3 + 12).clamp(16, 64);
    let mut f_next = f.clone();
    for _ in 0..iters {
        for y in 0..side {
            for x in 0..side {
                let li = y * side + x;
                if mask[li] != 1 {
                    continue;
                }
                for c in 0..3 {
                    let mut sum = 0.0f32;
                    let mut cnt = 0.0f32;
                    for (nx, ny) in [
                        (x.wrapping_sub(1), y),
                        (x + 1, y),
                        (x, y.wrapping_sub(1)),
                        (x, y + 1),
                    ] {
                        if nx >= side || ny >= side {
                            continue;
                        }
                        let ni = ny * side + nx;
                        if mask[ni] == 0 {
                            continue;
                        }
                        sum += f[ni * 3 + c];
                        cnt += 1.0;
                    }
                    if cnt > 0.0 {
                        f_next[li * 3 + c] = sum / cnt;
                    }
                }
            }
        }
        // Keep boundary fixed.
        for li in 0..n {
            if mask[li] == 2 {
                for c in 0..3 {
                    f_next[li * 3 + c] = f[li * 3 + c];
                }
            }
        }
        std::mem::swap(&mut f, &mut f_next);
    }

    // Composite g + f' with soft radial mask.
    for dy in -r..=r {
        for dx in -r..=r {
            let d2 = dx * dx + dy * dy;
            if d2 > r2 {
                continue;
            }
            let x = dst_cx + dx;
            let y = dst_cy + dy;
            if x < 0 || y < 0 || x >= w || y >= h {
                continue;
            }
            let li = ((dy + r) as usize) * side + (dx + r) as usize;
            if mask[li] == 0 {
                continue;
            }
            let sp = sample(src_plane, w, h, src_cx + dx, src_cy + dy);
            let t = 1.0 - (d2 as f32).sqrt() / (r as f32 + 1e-3);
            let t = t.clamp(0.0, 1.0);
            // Soften outer 2px so the Dirichlet ring does not stamp a hard circle.
            let edge = if r > 2 {
                let dist = (d2 as f32).sqrt();
                let soft = ((r as f32 - dist) / 2.0).clamp(0.0, 1.0);
                // Interior keeps full strength; only the outer rim softens.
                if soft >= 1.0 {
                    t
                } else {
                    t * soft.max(0.55)
                }
            } else {
                t
            };
            let i = ((y * w + x) * 4) as usize;
            for c in 0..3 {
                let healed = (f32::from(sp[c]) + f[li * 3 + c]).clamp(0.0, 255.0);
                let dst = f32::from(dest[i + c]);
                dest[i + c] = (dst * (1.0 - edge) + healed * edge)
                    .round()
                    .clamp(0.0, 255.0) as u8;
            }
        }
    }
    true
}

fn mean_bias(
    dest: &[u8],
    src_plane: &[u8],
    w: i32,
    h: i32,
    dst_cx: i32,
    dst_cy: i32,
    src_cx: i32,
    src_cy: i32,
    r: i32,
    r2: i32,
) -> [i16; 3] {
    let mut d_acc = [0i64; 3];
    let mut count = 0i64;
    for dy in -r..=r {
        for dx in -r..=r {
            let d2 = dx * dx + dy * dy;
            if d2 < (r - 1) * (r - 1) || d2 > r2 {
                continue;
            }
            let sp = sample(src_plane, w, h, src_cx + dx, src_cy + dy);
            let dp = sample(dest, w, h, dst_cx + dx, dst_cy + dy);
            for c in 0..3 {
                d_acc[c] += i64::from(dp[c]) - i64::from(sp[c]);
            }
            count += 1;
        }
    }
    if count > 0 {
        [
            (d_acc[0] / count) as i16,
            (d_acc[1] / count) as i16,
            (d_acc[2] / count) as i16,
        ]
    } else {
        [0i16; 3]
    }
}

fn apply_heal_mean(
    dest: &mut [u8],
    src_plane: &[u8],
    w: i32,
    h: i32,
    dst_cx: i32,
    dst_cy: i32,
    src_cx: i32,
    src_cy: i32,
    r: i32,
    r2: i32,
    bias: [i16; 3],
) {
    for dy in -r..=r {
        for dx in -r..=r {
            let d2 = dx * dx + dy * dy;
            if d2 > r2 {
                continue;
            }
            let x = dst_cx + dx;
            let y = dst_cy + dy;
            if x < 0 || y < 0 || x >= w || y >= h {
                continue;
            }
            let sp = sample(src_plane, w, h, src_cx + dx, src_cy + dy);
            let t = 1.0 - (d2 as f32).sqrt() / (r as f32 + 1e-3);
            let t = t.clamp(0.0, 1.0);
            let i = ((y * w + x) * 4) as usize;
            for c in 0..3 {
                let healed = (i16::from(sp[c]) + bias[c]).clamp(0, 255) as u8;
                let dst = f32::from(dest[i + c]);
                let src = f32::from(healed);
                dest[i + c] = (dst * (1.0 - t) + src * t).round().clamp(0.0, 255.0) as u8;
            }
        }
    }
}

/// Red-eye: desaturate red channel in a disk where red dominates.
pub fn red_eye_rgba8(
    rgba: &mut [u8],
    width: u32,
    height: u32,
    cx: i32,
    cy: i32,
    radius: i32,
    strength: f32,
) {
    if width == 0 || height == 0 || radius <= 0 {
        return;
    }
    let w = width as i32;
    let h = height as i32;
    let r2 = radius * radius;
    let s = strength.clamp(0.0, 1.0);
    // Redness mask in disk (06 §4.4): (R − max(G,B))/255 > ~0.08 threshold.
    let side = (2 * radius + 1) as usize;
    let mut red_mask = vec![false; side * side];
    let mut seed_li = None;
    for dy in -radius..=radius {
        for dx in -radius..=radius {
            if dx * dx + dy * dy > r2 {
                continue;
            }
            let x = cx + dx;
            let y = cy + dy;
            if x < 0 || y < 0 || x >= w || y >= h {
                continue;
            }
            let i = ((y * w + x) * 4) as usize;
            let r = f32::from(rgba[i]);
            let g = f32::from(rgba[i + 1]);
            let b = f32::from(rgba[i + 2]);
            let redness = (r - g.max(b)) / 255.0;
            if redness > 0.08 && r > g + 15.0 && r > b + 15.0 {
                let li = ((dy + radius) as usize) * side + (dx + radius) as usize;
                red_mask[li] = true;
                if dx == 0 && dy == 0 {
                    seed_li = Some(li);
                }
            }
        }
    }
    // Flood-fill connected component of red nearest click (seed = centre if red,
    // else nearest red pixel in disk).
    let seed = seed_li.or_else(|| {
        let mut best = None;
        let mut best_d2 = i32::MAX;
        for dy in -radius..=radius {
            for dx in -radius..=radius {
                let li = ((dy + radius) as usize) * side + (dx + radius) as usize;
                if red_mask[li] {
                    let d2 = dx * dx + dy * dy;
                    if d2 < best_d2 {
                        best_d2 = d2;
                        best = Some(li);
                    }
                }
            }
        }
        best
    });
    let mut apply = red_mask.clone();
    if let Some(seed) = seed {
        // BFS keep only component containing seed.
        apply.fill(false);
        let mut stack = vec![seed];
        apply[seed] = true;
        while let Some(li) = stack.pop() {
            let lx = (li % side) as i32;
            let ly = (li / side) as i32;
            for (nx, ny) in [(lx - 1, ly), (lx + 1, ly), (lx, ly - 1), (lx, ly + 1)] {
                if nx < 0 || ny < 0 || nx >= side as i32 || ny >= side as i32 {
                    continue;
                }
                let ni = ny as usize * side + nx as usize;
                if red_mask[ni] && !apply[ni] {
                    apply[ni] = true;
                    stack.push(ni);
                }
            }
        }
    }
    // Soft edge: dilate apply mask by 1 px then feather.
    let mut soft = apply.clone();
    for ly in 0..side {
        for lx in 0..side {
            let li = ly * side + lx;
            if apply[li] {
                continue;
            }
            for (nx, ny) in [
                (lx.wrapping_sub(1), ly),
                (lx + 1, ly),
                (lx, ly.wrapping_sub(1)),
                (lx, ly + 1),
            ] {
                if nx >= side || ny >= side {
                    continue;
                }
                if apply[ny * side + nx] {
                    soft[li] = true;
                    break;
                }
            }
        }
    }
    for dy in -radius..=radius {
        for dx in -radius..=radius {
            if dx * dx + dy * dy > r2 {
                continue;
            }
            let li = ((dy + radius) as usize) * side + (dx + radius) as usize;
            if !soft[li] {
                continue;
            }
            let x = cx + dx;
            let y = cy + dy;
            if x < 0 || y < 0 || x >= w || y >= h {
                continue;
            }
            let i = ((y * w + x) * 4) as usize;
            let r = f32::from(rgba[i]);
            let g = f32::from(rgba[i + 1]);
            let b = f32::from(rgba[i + 2]);
            // Luminance replace for red channel (spec: desaturate red dominance).
            let lum = 0.299 * r + 0.587 * g + 0.114 * b;
            let edge = if apply[li] {
                1.0
            } else {
                0.45 // feathered dilation ring
            };
            let t = s * edge;
            rgba[i] = (r * (1.0 - t) + lum * t).round().clamp(0.0, 255.0) as u8;
            // Slightly pull G/B toward lum for natural pupil.
            rgba[i + 1] = (g * (1.0 - t * 0.35) + lum * t * 0.35)
                .round()
                .clamp(0.0, 255.0) as u8;
            rgba[i + 2] = (b * (1.0 - t * 0.35) + lum * t * 0.35)
                .round()
                .clamp(0.0, 255.0) as u8;
        }
    }
}

#[cfg(test)]
#[allow(clippy::indexing_slicing)]
mod tests {
    use super::*;

    #[test]
    fn spot_heal_fills_center() {
        let w = 16u32;
        let h = 16u32;
        let mut rgba = vec![200u8; (w * h * 4) as usize];
        // dark center
        for y in 6..10 {
            for x in 6..10 {
                let i = ((y * w + x) * 4) as usize;
                rgba[i] = 0;
                rgba[i + 1] = 0;
                rgba[i + 2] = 0;
                rgba[i + 3] = 255;
            }
        }
        spot_heal_rgba8(&mut rgba, w, h, 8, 8, 3);
        let i = ((8 * w + 8) * 4) as usize;
        assert!(rgba[i] > 50, "center should lighten");
    }

    #[test]
    fn spot_heal_create_texture_fills_hole() {
        let w = 32u32;
        let h = 32u32;
        let mut rgba = vec![0u8; (w * h * 4) as usize];
        // Checker ring outside r=6
        for y in 0..32 {
            for x in 0..32 {
                let dx = x as i32 - 16;
                let dy = y as i32 - 16;
                let d2 = dx * dx + dy * dy;
                let i = ((y * w + x) * 4) as usize;
                if d2 >= 7 * 7 {
                    let v = if ((x / 4) + (y / 4)) % 2 == 0 { 180 } else { 80 };
                    rgba[i] = v;
                    rgba[i + 1] = v;
                    rgba[i + 2] = v;
                    rgba[i + 3] = 255;
                } else {
                    rgba[i + 3] = 255; // transparent-ish hole still has alpha
                }
            }
        }
        spot_heal_rgba8_mode(
            &mut rgba,
            w,
            h,
            16,
            16,
            5,
            SpotHealMode::CreateTexture,
        );
        let i = ((16 * w + 16) * 4) as usize;
        // Center should pick up ring texture (not stay 0)
        assert!(
            rgba[i] > 0 || rgba[i + 1] > 0,
            "texture mode should fill hole {:?}",
            &rgba[i..i + 4]
        );
    }

    #[test]
    fn spot_heal_widens_ring_when_thin_ring_is_empty() {
        // Opaque field with a hole at center; only far ring has samples after widen.
        let w = 24u32;
        let h = 24u32;
        let mut rgba = vec![0u8; (w * h * 4) as usize];
        for y in 0..24 {
            for x in 0..24 {
                let dx = x as i32 - 12;
                let dy = y as i32 - 12;
                let d2 = dx * dx + dy * dy;
                // Transparent interior disk r<=5, opaque beyond r>=8
                if d2 >= 8 * 8 {
                    let i = ((y * w + x) * 4) as usize;
                    rgba[i] = 180;
                    rgba[i + 1] = 180;
                    rgba[i + 2] = 180;
                    rgba[i + 3] = 255;
                }
            }
        }
        spot_heal_rgba8(&mut rgba, w, h, 12, 12, 4);
        let i = ((12 * w + 12) * 4) as usize;
        // Center was transparent — heal may leave it that way (soft fill keeps
        // alpha) or paint from the widened ring; both are acceptable outcomes.
        let _ = rgba[i + 3];
        // At least some interior pixel near edge of disk gains gray
        let edge = ((12 * w + 14) * 4) as usize;
        assert!(
            rgba[edge] > 0 || rgba[i] > 0,
            "widened ring should contribute samples"
        );
    }

    #[test]
    fn heal_dab_sample_all_uses_external_source() {
        let w = 16u32;
        let h = 16u32;
        // Dest layer: dark (write target)
        let mut dest = vec![0u8; (w * h * 4) as usize];
        for px in dest.chunks_exact_mut(4) {
            px[3] = 255;
        }
        // Composite: green left (source), same green right (dest visual) → bias ~0.
        let mut comp = vec![0u8; (w * h * 4) as usize];
        for px in comp.chunks_exact_mut(4) {
            px[1] = 200;
            px[3] = 255;
        }
        // Source (4,8), dest (12,8) — composite source green written onto dark layer.
        heal_dab_rgba8_ex(&mut dest, Some(&comp), w, h, 12, 8, 4, 8, 3, 5);
        let i = ((8 * w + 12) * 4) as usize;
        assert!(dest[i + 1] > 100, "should pull green from composite source");
    }

    #[test]
    fn poisson_heal_sample_all_writes_source_texture() {
        // Active layer red; composite green. Sample All uses composite visual BC
        // (green−green≈0) so healed pixels become green source texture on the layer.
        let w = 32u32;
        let h = 32u32;
        let mut dest = vec![0u8; (w * h * 4) as usize];
        for px in dest.chunks_exact_mut(4) {
            px[0] = 200;
            px[3] = 255;
        }
        let mut src = vec![0u8; (w * h * 4) as usize];
        for px in src.chunks_exact_mut(4) {
            px[1] = 200;
            px[3] = 255;
        }
        heal_dab_rgba8_ex(&mut dest, Some(&src), w, h, 16, 16, 16, 16, 6, 5);
        let i = ((16 * w + 16) * 4) as usize;
        assert!(
            dest[i + 1] > 150,
            "sample-all poisson should write green source {:?}",
            &dest[i..i + 3]
        );
    }

    #[test]
    fn poisson_heal_in_place_membrane_lifts_toward_dest_ring() {
        // Same buffer: bright dest ring, dark source patch offset — membrane should
        // not leave a pure source-mean hole (correction tracks dest lighting).
        let w = 40u32;
        let h = 40u32;
        let mut rgba = vec![200u8; (w * h * 4) as usize];
        for px in rgba.chunks_exact_mut(4) {
            px[3] = 255;
        }
        // Dark source region left.
        for y in 10..30 {
            for x in 5..15 {
                let i = ((y * w + x) * 4) as usize;
                rgba[i] = 30;
                rgba[i + 1] = 30;
                rgba[i + 2] = 30;
            }
        }
        // Heal from dark left into bright right.
        heal_dab_rgba8(&mut rgba, w, h, 28, 20, 10, 20, 6);
        let i = ((20 * w + 28) * 4) as usize;
        // Result should be brighter than pure source (30) thanks to dest-ring membrane.
        assert!(
            rgba[i] > 80,
            "membrane should lift toward dest ring, got {:?}",
            &rgba[i..i + 3]
        );
    }

    #[test]
    fn spot_heal_harmonic_lifts_dark_blob() {
        let w = 24u32;
        let h = 24u32;
        let mut rgba = vec![180u8; (w * h * 4) as usize];
        for y in 8..16 {
            for x in 8..16 {
                let i = ((y * w + x) * 4) as usize;
                rgba[i] = 10;
                rgba[i + 1] = 10;
                rgba[i + 2] = 10;
                rgba[i + 3] = 255;
            }
        }
        spot_heal_rgba8(&mut rgba, w, h, 12, 12, 5);
        let i = ((12 * w + 12) * 4) as usize;
        assert!(
            rgba[i] > 100,
            "harmonic fill should lift center, got {}",
            rgba[i]
        );
    }

    #[test]
    fn red_eye_reduces_red() {
        let mut rgba = vec![0u8; 16];
        rgba[0] = 255;
        rgba[1] = 20;
        rgba[2] = 20;
        rgba[3] = 255;
        red_eye_rgba8(&mut rgba, 2, 2, 0, 0, 1, 1.0);
        assert!(rgba[0] < 255);
    }

    #[test]
    fn red_eye_connected_component_skips_isolated_red() {
        // 8×8: red centre cluster + isolated red far corner outside component.
        let w = 8u32;
        let h = 8u32;
        let mut rgba = vec![40u8; (w * h * 4) as usize];
        for px in rgba.chunks_exact_mut(4) {
            px[3] = 255;
        }
        // Centre red blob
        for y in 3..5 {
            for x in 3..5 {
                let i = ((y * w + x) * 4) as usize;
                rgba[i] = 240;
                rgba[i + 1] = 20;
                rgba[i + 2] = 20;
            }
        }
        // Isolated red at corner (not connected to centre)
        let c = ((0 * w + 0) * 4) as usize;
        rgba[c] = 250;
        rgba[c + 1] = 10;
        rgba[c + 2] = 10;
        red_eye_rgba8(&mut rgba, w, h, 4, 4, 3, 1.0);
        // Centre should desaturate
        let mid = ((4 * w + 4) * 4) as usize;
        assert!(rgba[mid] < 200, "centre red should drop");
        // Corner outside flood (radius 3 around 4,4 doesn't reach 0,0) unchanged
        assert_eq!(rgba[c], 250);
    }

    #[test]
    fn clamp_diffusion_defaults_and_bounds() {
        assert_eq!(clamp_diffusion(0), 5);
        assert_eq!(clamp_diffusion(1), 1);
        assert_eq!(clamp_diffusion(7), 7);
        assert_eq!(clamp_diffusion(99), 7);
    }

    #[test]
    fn patch_transparent_skips_zero_alpha_source() {
        let w = 8u32;
        let h = 8u32;
        let mut rgba = vec![0u8; (w * h * 4) as usize];
        // Dest is mid gray opaque.
        for px in rgba.chunks_exact_mut(4) {
            px[0] = 100;
            px[1] = 100;
            px[2] = 100;
            px[3] = 255;
        }
        // Source top-left: red opaque + transparent neighbor in patch.
        rgba[0] = 255;
        rgba[1] = 0;
        rgba[2] = 0;
        rgba[3] = 255;
        // (1,0) source is transparent (already 0 alpha).
        patch_ex_rgba8_full(
            &mut rgba,
            None,
            w,
            h,
            0,
            0,
            4,
            4,
            2,
            1,
            0,
            false,
            None,
            5,
            true,
        );
        let solid = ((4 * w + 4) * 4) as usize;
        let skip = ((4 * w + 5) * 4) as usize;
        assert_eq!(rgba[solid], 255, "opaque source should copy");
        assert_eq!(rgba[skip], 100, "transparent source should skip");
    }

    #[test]
    fn diffusion_high_still_heals_disk() {
        let w = 32u32;
        let h = 32u32;
        let mut rgba = vec![0u8; (w * h * 4) as usize];
        // Bright dest field, dark source left.
        for px in rgba.chunks_exact_mut(4) {
            px[0] = 200;
            px[1] = 200;
            px[2] = 200;
            px[3] = 255;
        }
        for y in 8..24 {
            for x in 4..12 {
                let i = ((y * w + x) * 4) as usize;
                rgba[i] = 30;
                rgba[i + 1] = 30;
                rgba[i + 2] = 30;
            }
        }
        heal_dab_rgba8_ex(&mut rgba, None, w, h, 20, 16, 8, 16, 6, 7);
        let i = ((16 * w + 20) * 4) as usize;
        assert!(
            rgba[i] > 50,
            "high diffusion heal should still write {:?}",
            &rgba[i..i + 4]
        );
    }

    #[test]
    fn patch_copies() {
        let w = 8u32;
        let h = 8u32;
        let mut rgba = vec![0u8; (w * h * 4) as usize];
        // red top-left 2x2
        for y in 0..2 {
            for x in 0..2 {
                let i = ((y * w + x) * 4) as usize;
                rgba[i] = 255;
                rgba[i + 3] = 255;
            }
        }
        patch_normal_rgba8(&mut rgba, w, h, 0, 0, 4, 4, 2, 2, 0);
        let i = ((4 * w + 4) * 4) as usize;
        assert_eq!(rgba[i], 255);
    }

    #[test]
    fn patch_ex_heal_lifts_dark_source_toward_dest() {
        let w = 16u32;
        let h = 16u32;
        let mut rgba = vec![0u8; (w * h * 4) as usize];
        // Bright dest field.
        for px in rgba.chunks_exact_mut(4) {
            px[0] = 200;
            px[1] = 200;
            px[2] = 200;
            px[3] = 255;
        }
        // Dark source block at (1,1) 4×4.
        for y in 1..5 {
            for x in 1..5 {
                let i = ((y * w + x) * 4) as usize;
                rgba[i] = 20;
                rgba[i + 1] = 40;
                rgba[i + 2] = 20;
            }
        }
        // Heal-copy into (8,8) with feather 0 (hard copy + mean bias).
        patch_ex_rgba8(
            &mut rgba,
            None,
            w,
            h,
            1,
            1,
            8,
            8,
            4,
            4,
            0,
            true,
            None,
        );
        let i = ((8 * w + 8) * 4) as usize;
        assert!(
            rgba[i + 1] > 100,
            "heal mean-bias should lift dark green {:?}",
            &rgba[i..i + 4]
        );
    }

    #[test]
    fn patch_ex_honours_selection_mask() {
        let w = 8u32;
        let h = 8u32;
        let mut rgba = vec![0u8; (w * h * 4) as usize];
        for px in rgba.chunks_exact_mut(4) {
            px[0] = 10;
            px[3] = 255;
        }
        // Source white at (0,0)
        rgba[0] = 255;
        rgba[1] = 255;
        rgba[2] = 255;
        let mut mask = vec![0u8; (w * h) as usize];
        // Only allow (4,4)
        mask[(4 * w + 4) as usize] = 255;
        patch_ex_rgba8(
            &mut rgba,
            None,
            w,
            h,
            0,
            0,
            4,
            4,
            2,
            2,
            0,
            false,
            Some(&mask),
        );
        let allowed = ((4 * w + 4) * 4) as usize;
        let blocked = ((4 * w + 5) * 4) as usize;
        assert_eq!(rgba[allowed], 255, "masked-in pixel should copy");
        assert_eq!(rgba[blocked], 10, "masked-out pixel should stay");
    }
}