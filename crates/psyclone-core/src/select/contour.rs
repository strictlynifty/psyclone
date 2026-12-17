//! Marching ants contour — **P2-16**, `02` §7.
//!
//! 50% iso-contour on an 8-bit coverage tile (or flat buffer for tests).

#![allow(missing_docs, clippy::indexing_slicing)]

/// Extract edge segments where coverage crosses 0.5 between 4-neighbours.
/// Returns list of line segments in document pixels (x0,y0,x1,y1).
#[must_use]
pub fn contour_segments_u8(
    width: u32,
    height: u32,
    coverage: &[u8],
    origin_x: i32,
    origin_y: i32,
) -> Vec<(f32, f32, f32, f32)> {
    let w = width as usize;
    let h = height as usize;
    let mut segs = Vec::new();
    if w < 2 || h < 2 || coverage.len() < w * h {
        return segs;
    }
    let thr = 128u8;
    for y in 0..h - 1 {
        for x in 0..w - 1 {
            let i = y * w + x;
            let a = coverage[i] >= thr;
            let b = coverage[i + 1] >= thr;
            let c = coverage[i + w] >= thr;
            let d = coverage[i + w + 1] >= thr;
            let fx = (origin_x + x as i32) as f32;
            let fy = (origin_y + y as i32) as f32;
            // Horizontal edge between a-b
            if a != b {
                segs.push((fx + 0.5, fy, fx + 1.5, fy));
            }
            // Vertical edge between a-c
            if a != c {
                segs.push((fx, fy + 0.5, fx, fy + 1.5));
            }
            let _ = d;
        }
    }
    segs
}

/// True when no pixel is ≥ 50% — ants cannot be drawn (`06` §3.2).
#[must_use]
pub fn no_pixels_above_half(coverage: &[u8]) -> bool {
    !coverage.iter().any(|&c| c >= 128)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn empty_mask_warns() {
        assert!(no_pixels_above_half(&[0, 10, 127]));
        assert!(!no_pixels_above_half(&[0, 200]));
    }

    #[test]
    fn solid_block_has_edges() {
        let mut cov = vec![0u8; 16];
        // 2x2 block of 255 in 4x4
        for y in 1..3 {
            for x in 1..3 {
                cov[y * 4 + x] = 255;
            }
        }
        let segs = contour_segments_u8(4, 4, &cov, 0, 0);
        assert!(!segs.is_empty());
    }
}
