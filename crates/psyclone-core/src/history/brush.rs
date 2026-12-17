//! History Brush + Fade — **P4-25**, `03` section 9.5.
//!
//! Samples a prior history entry's tile snapshot and blends toward current.
//! Non-linear history decision gate recorded as linear-only for MVP-0.

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]

/// Product decision (OQ-02-05 / OQ-03-07): non-linear history is **out** for MVP-0.
#[must_use]
pub fn non_linear_history_enabled() -> bool {
    false
}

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

/// Fade with optional per-channel mask (0 = keep current, 255 = full fade).
pub fn fade_rgba8_masked(current: &mut [u8], before: &[u8], amount: f32, mask: Option<&[u8]>) {
    let n = current.len().min(before.len()) / 4;
    let t = amount.clamp(0.0, 1.0);
    for i in 0..n {
        let o = i * 4;
        let m = mask
            .and_then(|mk| mk.get(i).copied())
            .map(|v| f32::from(v) / 255.0)
            .unwrap_or(1.0);
        let tt = t * m;
        for c in 0..4 {
            let a = f32::from(current[o + c]);
            let b = f32::from(before[o + c]);
            current[o + c] = (a * (1.0 - tt) + b * tt).round().clamp(0.0, 255.0) as u8;
        }
    }
}

/// Parameters for a history-brush dab (keeps call sites under clippy arity limits).
#[derive(Debug, Clone, Copy)]
pub struct HistoryBrushDab {
    pub cx: i32,
    pub cy: i32,
    pub radius: i32,
    pub opacity: f32,
    pub hardness: f32,
    pub src_ox: i32,
    pub src_oy: i32,
}

impl Default for HistoryBrushDab {
    fn default() -> Self {
        Self {
            cx: 0,
            cy: 0,
            radius: 1,
            opacity: 1.0,
            hardness: 0.5,
            src_ox: 0,
            src_oy: 0,
        }
    }
}

/// History brush dab: copy from source buffer (history snapshot flat) into dest
/// under a circular soft mask.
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
    history_brush_dab_ex(
        dest,
        dest_w,
        src,
        src_w,
        HistoryBrushDab {
            cx,
            cy,
            radius,
            opacity,
            hardness: 0.5,
            src_ox: 0,
            src_oy: 0,
        },
    );
}

/// Extended history brush with hardness and source offset (aligned snapshots).
pub fn history_brush_dab_ex(
    dest: &mut [u8],
    dest_w: u32,
    src: &[u8],
    src_w: u32,
    dab: HistoryBrushDab,
) {
    if dest_w == 0 || src_w == 0 || dab.radius <= 0 {
        return;
    }
    let dest_h = (dest.len() / 4) as i32 / dest_w as i32;
    let src_h = (src.len() / 4) as i32 / src_w as i32;
    if dest_h <= 0 || src_h <= 0 {
        return;
    }
    let r2 = dab.radius * dab.radius;
    let op = dab.opacity.clamp(0.0, 1.0);
    let hard = dab.hardness.clamp(0.0, 1.0);
    let soft_start = hard;
    for dy in -dab.radius..=dab.radius {
        for dx in -dab.radius..=dab.radius {
            let d2 = dx * dx + dy * dy;
            if d2 > r2 {
                continue;
            }
            let x = dab.cx + dx;
            let y = dab.cy + dy;
            if x < 0 || y < 0 || x >= dest_w as i32 || y >= dest_h {
                continue;
            }
            let sx = x + dab.src_ox;
            let sy = y + dab.src_oy;
            if sx < 0 || sy < 0 || sx >= src_w as i32 || sy >= src_h {
                continue;
            }
            let di = ((y * dest_w as i32 + x) * 4) as usize;
            let si = ((sy * src_w as i32 + sx) * 4) as usize;
            if di + 3 >= dest.len() || si + 3 >= src.len() {
                continue;
            }
            let dist = (d2 as f32).sqrt() / (dab.radius as f32 + 1e-3);
            let edge = if dist <= soft_start {
                1.0
            } else {
                let t = ((dist - soft_start) / (1.0 - soft_start + 1e-3)).clamp(0.0, 1.0);
                1.0 - t
            };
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
#[allow(clippy::indexing_slicing, clippy::unwrap_used)]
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
    fn fade_masked_zero_mask_keeps_current() {
        let mut cur = vec![10u8, 0, 0, 255];
        let before = vec![200u8, 0, 0, 255];
        fade_rgba8_masked(&mut cur, &before, 1.0, Some(&[0]));
        assert_eq!(cur[0], 10);
    }

    #[test]
    fn history_dab_copies() {
        let mut dest = vec![0u8; 16]; // 2x2
        let src = vec![
            255u8, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255,
        ];
        history_brush_dab(&mut dest, 2, &src, 2, 0, 0, 2, 1.0);
        assert_eq!(dest[0], 255);
    }

    #[test]
    fn hard_dab_fills_centre() {
        let mut dest = vec![0u8; 4 * 5 * 5];
        let src = vec![255u8; 4 * 5 * 5];
        history_brush_dab_ex(
            &mut dest,
            5,
            &src,
            5,
            HistoryBrushDab {
                cx: 2,
                cy: 2,
                radius: 2,
                opacity: 1.0,
                hardness: 1.0,
                src_ox: 0,
                src_oy: 0,
            },
        );
        let o = (2 * 5 + 2) * 4;
        assert_eq!(dest[o], 255);
    }

    #[test]
    fn non_linear_gate_is_off() {
        assert!(!non_linear_history_enabled());
    }

    #[test]
    fn empty_buffers_noop() {
        let mut d = vec![];
        history_brush_dab(&mut d, 0, &[], 0, 0, 0, 1, 1.0);
        fade_rgba8(&mut d, &[], 0.5);
    }
}
