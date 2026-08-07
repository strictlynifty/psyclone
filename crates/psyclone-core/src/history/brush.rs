//! History Brush + Fade — **P4-25** scaffold, `03` section 9.5.
//!
//! Samples a prior history entry's tile snapshot and blends toward current.

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]

/// Fade factor: blend `current` toward `before` by `amount` in [0,1].
/// amount=1 fully restores before; amount=0 keeps current.
pub fn fade_rgba8(current: &mut [u8], before: &[u8], amount: f32) {
    let n = current.len().min(before.len()) / 4;
    let t = amount.clamp(0.0, 1.0);
    for i in 0..n {
        let o = i * 4;
        for c in 0..4 {
            let a = f32::from(current[o + c]);
            let b = f32::from(before[o + c]);
            current[o + c] = (a * (1.0 - t) + b * t).round().clamp(0.0, 255.0) as u8;
        }
    }
}

/// History brush dab: copy from source buffer (history snapshot flat) into dest
/// under a circular mask.
pub fn history_brush_dab(
    dest: &mut [u8],
    dest_w: u32,
    src: &[u8],
    src_w: u32,
    cx: i32,
    cy: i32,
    radius: i32,
    opacity: f32,
) {
    if dest_w == 0 || src_w == 0 || radius <= 0 {
        return;
    }
    let dest_h = (dest.len() / 4) as i32 / dest_w as i32;
    let src_h = (src.len() / 4) as i32 / src_w as i32;
    let r2 = radius * radius;
    let op = opacity.clamp(0.0, 1.0);
    for dy in -radius..=radius {
        for dx in -radius..=radius {
            if dx * dx + dy * dy > r2 {
                continue;
            }
            let x = cx + dx;
            let y = cy + dy;
            if x < 0 || y < 0 || x >= dest_w as i32 || y >= dest_h {
                continue;
            }
            if x >= src_w as i32 || y >= src_h {
                continue;
            }
            let di = ((y * dest_w as i32 + x) * 4) as usize;
            let si = ((y * src_w as i32 + x) * 4) as usize;
            if di + 3 >= dest.len() || si + 3 >= src.len() {
                continue;
            }
            let edge = 1.0 - ((dx * dx + dy * dy) as f32).sqrt() / (radius as f32 + 1e-3);
            let t = (edge * op).clamp(0.0, 1.0);
            for c in 0..4 {
                let a = f32::from(dest[di + c]);
                let b = f32::from(src[si + c]);
                dest[di + c] = (a * (1.0 - t) + b * t).round().clamp(0.0, 255.0) as u8;
            }
        }
    }
}

#[cfg(test)]
#[allow(clippy::indexing_slicing)]
mod tests {
    use super::*;

    #[test]
    fn fade_halfway() {
        let mut cur = vec![0u8, 0, 0, 255];
        let before = vec![100u8, 0, 0, 255];
        fade_rgba8(&mut cur, &before, 0.5);
        assert!((cur[0] as i16 - 50).abs() <= 1);
    }

    #[test]
    fn history_dab_copies() {
        let mut dest = vec![0u8; 16]; // 2x2
        let src = vec![255u8, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255];
        history_brush_dab(&mut dest, 2, &src, 2, 0, 0, 2, 1.0);
        assert_eq!(dest[0], 255);
    }
}