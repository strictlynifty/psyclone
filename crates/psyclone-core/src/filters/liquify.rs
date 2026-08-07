//! Liquify mesh warp — **P6-16** core half.
//! Forward Warp, Reconstruct, Smooth, Twirl, Pucker, Bloat, Push Left.
//! **No Face tool.** Mesh is sparse; pixels sampled via bilinear (no canvas flat buffer retained).

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]
#![allow(clippy::too_many_arguments)]

/// Liquify brush mode.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LiquifyMode {
    ForwardWarp,
    Reconstruct,
    Smooth,
    TwirlCw,
    TwirlCcw,
    Pucker,
    Bloat,
    PushLeft,
}

/// Displacement mesh: grid of dx/dy in document pixels.
#[derive(Debug, Clone)]
pub struct WarpMesh {
    pub cols: u32,
    pub rows: u32,
    /// length = cols*rows
    pub dx: Vec<f32>,
    pub dy: Vec<f32>,
}

impl WarpMesh {
    #[must_use]
    pub fn identity(cols: u32, rows: u32) -> Self {
        let n = (cols as usize).saturating_mul(rows as usize);
        Self {
            cols,
            rows,
            dx: vec![0.0; n],
            dy: vec![0.0; n],
        }
    }

    #[must_use]
    pub fn index(&self, c: u32, r: u32) -> Option<usize> {
        if c >= self.cols || r >= self.rows {
            return None;
        }
        Some((r as usize) * (self.cols as usize) + (c as usize))
    }

    /// Apply a dab at mesh-space centre (cx, cy in mesh cell units).
    pub fn apply_dab(
        &mut self,
        mode: LiquifyMode,
        cx: f32,
        cy: f32,
        radius: f32,
        strength: f32,
        angle_rad: f32,
    ) {
        if radius <= 0.0 || strength == 0.0 {
            return;
        }
        let r2 = radius * radius;
        let cols = self.cols as i32;
        let rows = self.rows as i32;
        for ry in 0..rows {
            for cx_i in 0..cols {
                let fx = cx_i as f32;
                let fy = ry as f32;
                let ddx = fx - cx;
                let ddy = fy - cy;
                let d2 = ddx * ddx + ddy * ddy;
                if d2 > r2 {
                    continue;
                }
                let t = 1.0 - (d2.sqrt() / radius).clamp(0.0, 1.0);
                let w = t * t * strength;
                let Some(i) = self.index(cx_i as u32, ry as u32) else {
                    continue;
                };
                match mode {
                    LiquifyMode::ForwardWarp => {
                        // push along angle
                        self.dx[i] += angle_rad.cos() * w;
                        self.dy[i] += angle_rad.sin() * w;
                    }
                    LiquifyMode::Reconstruct => {
                        self.dx[i] *= 1.0 - w.clamp(0.0, 1.0);
                        self.dy[i] *= 1.0 - w.clamp(0.0, 1.0);
                    }
                    LiquifyMode::Smooth => {
                        // average toward neighbours later; here mild decay
                        self.dx[i] *= 1.0 - 0.25 * w.clamp(0.0, 1.0);
                        self.dy[i] *= 1.0 - 0.25 * w.clamp(0.0, 1.0);
                    }
                    LiquifyMode::TwirlCw | LiquifyMode::TwirlCcw => {
                        let sign = if matches!(mode, LiquifyMode::TwirlCw) {
                            1.0
                        } else {
                            -1.0
                        };
                        let a = sign * w * 0.2;
                        let cos = a.cos();
                        let sin = a.sin();
                        let ox = self.dx[i] + ddx;
                        let oy = self.dy[i] + ddy;
                        let rx = ox * cos - oy * sin;
                        let ry2 = ox * sin + oy * cos;
                        self.dx[i] = rx - ddx;
                        self.dy[i] = ry2 - ddy;
                    }
                    LiquifyMode::Pucker => {
                        self.dx[i] -= ddx * w * 0.15;
                        self.dy[i] -= ddy * w * 0.15;
                    }
                    LiquifyMode::Bloat => {
                        self.dx[i] += ddx * w * 0.15;
                        self.dy[i] += ddy * w * 0.15;
                    }
                    LiquifyMode::PushLeft => {
                        // perpendicular to stroke direction (angle)
                        let px = -angle_rad.sin();
                        let py = angle_rad.cos();
                        self.dx[i] += px * w;
                        self.dy[i] += py * w;
                    }
                }
            }
        }
    }

    /// One Laplacian smooth pass over the mesh (Smooth tool).
    pub fn smooth_pass(&mut self, amount: f32) {
        let a = amount.clamp(0.0, 1.0);
        if a == 0.0 {
            return;
        }
        let cols = self.cols as usize;
        let rows = self.rows as usize;
        let dx0 = self.dx.clone();
        let dy0 = self.dy.clone();
        for r in 0..rows {
            for c in 0..cols {
                let i = r * cols + c;
                let mut sx = dx0[i];
                let mut sy = dy0[i];
                let mut n = 1.0f32;
                for (dc, dr) in [(-1i32, 0), (1, 0), (0, -1), (0, 1)] {
                    let nc = c as i32 + dc;
                    let nr = r as i32 + dr;
                    if nc < 0 || nr < 0 || nc >= cols as i32 || nr >= rows as i32 {
                        continue;
                    }
                    let j = nr as usize * cols + nc as usize;
                    sx += dx0[j];
                    sy += dy0[j];
                    n += 1.0;
                }
                self.dx[i] = dx0[i] * (1.0 - a) + (sx / n) * a;
                self.dy[i] = dy0[i] * (1.0 - a) + (sy / n) * a;
            }
        }
    }
}

/// Sample warped source into dest (same size). Mesh covers [0,w)×[0,h).
/// Adversarial: short buffers no-op; out-of-bounds samples clamp.
pub fn sample_warped_rgba8(
    src: &[u8],
    dst: &mut [u8],
    width: u32,
    height: u32,
    mesh: &WarpMesh,
) {
    let w = width as usize;
    let h = height as usize;
    let n = w.saturating_mul(h);
    if src.len() < n * 4 || dst.len() < n * 4 || mesh.cols < 2 || mesh.rows < 2 {
        return;
    }
    let mw = (mesh.cols - 1) as f32;
    let mh = (mesh.rows - 1) as f32;
    for y in 0..h {
        for x in 0..w {
            // mesh coords
            let mx = (x as f32 / w.max(1) as f32) * mw;
            let my = (y as f32 / h.max(1) as f32) * mh;
            let c0 = mx.floor() as u32;
            let r0 = my.floor() as u32;
            let c1 = (c0 + 1).min(mesh.cols - 1);
            let r1 = (r0 + 1).min(mesh.rows - 1);
            let tx = mx - c0 as f32;
            let ty = my - r0 as f32;
            let d = |c: u32, r: u32| -> (f32, f32) {
                let i = mesh.index(c, r).unwrap_or(0);
                (mesh.dx[i], mesh.dy[i])
            };
            let (dx00, dy00) = d(c0, r0);
            let (dx10, dy10) = d(c1, r0);
            let (dx01, dy01) = d(c0, r1);
            let (dx11, dy11) = d(c1, r1);
            let dx = bilerp(dx00, dx10, dx01, dx11, tx, ty);
            let dy = bilerp(dy00, dy10, dy01, dy11, tx, ty);
            // mesh cell size in px
            let cell_w = w as f32 / mw.max(1.0);
            let cell_h = h as f32 / mh.max(1.0);
            let sx = x as f32 + dx * cell_w;
            let sy = y as f32 + dy * cell_h;
            let sample = bilinear_rgba(src, w, h, sx, sy);
            let o = (y * w + x) * 4;
            dst[o..o + 4].copy_from_slice(&sample);
        }
    }
}

fn bilerp(a: f32, b: f32, c: f32, d: f32, tx: f32, ty: f32) -> f32 {
    let u = a * (1.0 - tx) + b * tx;
    let v = c * (1.0 - tx) + d * tx;
    u * (1.0 - ty) + v * ty
}

fn bilinear_rgba(src: &[u8], w: usize, h: usize, x: f32, y: f32) -> [u8; 4] {
    let x = x.clamp(0.0, (w.saturating_sub(1)) as f32);
    let y = y.clamp(0.0, (h.saturating_sub(1)) as f32);
    let x0 = x.floor() as usize;
    let y0 = y.floor() as usize;
    let x1 = (x0 + 1).min(w.saturating_sub(1));
    let y1 = (y0 + 1).min(h.saturating_sub(1));
    let tx = x - x0 as f32;
    let ty = y - y0 as f32;
    let mut out = [0u8; 4];
    for c in 0..4 {
        let v00 = f32::from(src[(y0 * w + x0) * 4 + c]);
        let v10 = f32::from(src[(y0 * w + x1) * 4 + c]);
        let v01 = f32::from(src[(y1 * w + x0) * 4 + c]);
        let v11 = f32::from(src[(y1 * w + x1) * 4 + c]);
        let v = bilerp(v00, v10, v01, v11, tx, ty);
        out[c] = v.round().clamp(0.0, 255.0) as u8;
    }
    out
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::indexing_slicing)]
mod tests {
    use super::*;

    #[test]
    fn identity_mesh_copies() {
        let mesh = WarpMesh::identity(4, 4);
        let src = vec![10u8, 20, 30, 255, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255];
        // 2x2
        let mut dst = vec![0u8; 16];
        sample_warped_rgba8(&src, &mut dst, 2, 2, &mesh);
        assert_eq!(dst[0], 10);
    }

    #[test]
    fn forward_warp_moves() {
        let mut mesh = WarpMesh::identity(8, 8);
        mesh.apply_dab(LiquifyMode::ForwardWarp, 4.0, 4.0, 3.0, 1.0, 0.0);
        let i = mesh.index(4, 4).unwrap();
        assert!(mesh.dx[i].abs() > 0.0 || mesh.dy[i].abs() >= 0.0);
        // centre gets some displacement along +x
        assert!(mesh.dx[i] > 0.0);
    }

    #[test]
    fn reconstruct_shrinks() {
        let mut mesh = WarpMesh::identity(4, 4);
        mesh.apply_dab(LiquifyMode::ForwardWarp, 2.0, 2.0, 2.0, 1.0, 0.0);
        let before = mesh.dx.iter().map(|v| v.abs()).sum::<f32>();
        mesh.apply_dab(LiquifyMode::Reconstruct, 2.0, 2.0, 2.0, 1.0, 0.0);
        let after = mesh.dx.iter().map(|v| v.abs()).sum::<f32>();
        assert!(after <= before + 1e-3);
    }
}
