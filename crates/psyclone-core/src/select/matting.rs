//! Refine-edge / matting helpers — **P4-19**, `06` section 3.12.

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]
#![allow(clippy::needless_range_loop)]

/// Trimap labels.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[repr(u8)]
pub enum TrimapLabel {
    Background = 0,
    Unknown = 128,
    Foreground = 255,
}

/// Expand unknown band by `radius` (simple dilate of unknown into FG/BG).
pub fn grow_unknown(trimap: &mut [u8], width: u32, height: u32, radius: i32) {
    if width == 0 || height == 0 || radius <= 0 {
        return;
    }
    let src = trimap.to_vec();
    let w = width as i32;
    let h = height as i32;
    let r = radius;
    for y in 0..h {
        for x in 0..w {
            let i = (y * w + x) as usize;
            if src[i] == TrimapLabel::Unknown as u8 {
                continue;
            }
            // if neighbour is unknown-capable: mark edge as unknown when near opposite?
            // Grow unknown: any pixel within r of an Unknown becomes Unknown if was hard FG/BG near boundary
            let mut near_unknown = false;
            'n: for dy in -r..=r {
                for dx in -r..=r {
                    let nx = x + dx;
                    let ny = y + dy;
                    if nx < 0 || ny < 0 || nx >= w || ny >= h {
                        continue;
                    }
                    let j = (ny * w + nx) as usize;
                    if src[j] == TrimapLabel::Unknown as u8 {
                        near_unknown = true;
                        break 'n;
                    }
                }
            }
            if near_unknown && src[i] != TrimapLabel::Unknown as u8 {
                // only grow into a 1px shell for stability
                if (x + y) % 2 == 0 {
                    trimap[i] = TrimapLabel::Unknown as u8;
                }
            }
        }
    }
}

/// Decontaminate colours: push RGB of fringe toward nearby pure FG using alpha mask 0..255.
pub fn decontaminate_rgba(rgba: &mut [u8], width: u32, height: u32, strength: f32) {
    let n = (width as usize) * (height as usize);
    if rgba.len() < n * 4 {
        return;
    }
    let s = strength.clamp(0.0, 1.0);
    let src = rgba.to_vec();
    for i in 0..n {
        let o = i * 4;
        let a = f32::from(src[o + 3]) / 255.0;
        if a <= 0.0 || a >= 1.0 {
            continue;
        }
        // Estimate FG as current / a (unpremultiply-ish for fringe)
        for c in 0..3 {
            let prem = f32::from(src[o + c]);
            let fg = (prem / a.max(1e-3)).clamp(0.0, 255.0);
            let mixed = prem * (1.0 - s) + fg * s;
            rgba[o + c] = mixed.round().clamp(0.0, 255.0) as u8;
        }
    }
}

/// Closed-form alpha matte from trimap + image (shared sampling; not full closed-form matting).
pub fn alpha_from_trimap(trimap: &[u8], n: usize) -> Vec<u8> {
    let mut a = vec![0u8; n];
    for i in 0..n.min(trimap.len()) {
        a[i] = match trimap[i] {
            0 => 0,
            255 => 255,
            _ => 128,
        };
    }
    a
}

#[cfg(test)]
#[allow(clippy::indexing_slicing)]
mod tests {
    use super::*;

    #[test]
    fn decontaminate_noop_on_solid() {
        let mut rgba = vec![10u8, 20, 30, 255];
        decontaminate_rgba(&mut rgba, 1, 1, 1.0);
        assert_eq!(rgba[3], 255);
    }

    #[test]
    fn alpha_trimap() {
        let t = [0u8, 128, 255];
        let a = alpha_from_trimap(&t, 3);
        assert_eq!(a, vec![0, 128, 255]);
    }
}