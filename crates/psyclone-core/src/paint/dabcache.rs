//! Dab cache + precision dial — **P5-04**, `06` §2.6, OQ-01-12 / OQ-06-03.
//!
//! Reuses rendered tip masks when diameter/hardness match within a quantised key.
//! Precision 1–5 (ship default 3, hidden until Preferences ▸ Performance exposes it).

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]

use std::collections::HashMap;

use super::tip::{BrushTip, falloff};

/// Precision dial 1..=5. Higher = more distinct cache entries = less reuse.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct DabPrecision(u8);

impl DabPrecision {
    /// Minimum precision level.
    pub const MIN: u8 = 1;
    /// Maximum precision level.
    pub const MAX: u8 = 5;
    /// Ship default (hidden until prefs expose).
    pub const DEFAULT: u8 = 3;

    /// Clamp into 1..=5.
    #[must_use]
    pub fn new(level: u8) -> Self {
        Self(level.clamp(Self::MIN, Self::MAX))
    }

    /// Raw level.
    #[must_use]
    pub fn level(self) -> u8 {
        self.0
    }

    /// (diameter step px, hardness bucket count).
    #[must_use]
    pub fn buckets(self) -> (f32, u32) {
        match self.0 {
            1 => (4.0, 4),
            2 => (2.0, 8),
            3 => (1.0, 16),
            4 => (0.5, 32),
            _ => (0.25, 64),
        }
    }
}

impl Default for DabPrecision {
    fn default() -> Self {
        Self::new(Self::DEFAULT)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
struct DabKey {
    diameter_q: i32,
    hardness_q: u32,
    size: u16,
}

/// Cached greyscale tip mask (0..255 coverage).
#[derive(Debug, Clone)]
pub struct DabMask {
    /// Edge length in px.
    pub size: u16,
    /// Row-major coverage.
    pub pixels: Vec<u8>,
}

/// Bounded dab cache (A3-class transient; not canvas-sized).
#[derive(Debug)]
pub struct DabCache {
    precision: DabPrecision,
    max_entries: usize,
    map: HashMap<DabKey, DabMask>,
    order: Vec<DabKey>,
    hits: u64,
    misses: u64,
}

impl DabCache {
    /// Create with precision dial and entry cap.
    #[must_use]
    pub fn new(precision: DabPrecision, max_entries: usize) -> Self {
        Self {
            precision,
            max_entries: max_entries.max(1),
            map: HashMap::new(),
            order: Vec::new(),
            hits: 0,
            misses: 0,
        }
    }

    /// Current precision.
    #[must_use]
    pub fn precision(&self) -> DabPrecision {
        self.precision
    }

    /// Changing precision clears the cache (keys are not comparable across levels).
    pub fn set_precision(&mut self, precision: DabPrecision) {
        if precision != self.precision {
            self.precision = precision;
            self.clear();
        }
    }

    /// Drop all entries.
    pub fn clear(&mut self) {
        self.map.clear();
        self.order.clear();
    }

    /// (hits, misses, live entries).
    #[must_use]
    pub fn stats(&self) -> (u64, u64, usize) {
        (self.hits, self.misses, self.map.len())
    }

    fn key_for(&self, tip: BrushTip) -> DabKey {
        let (d_step, h_buckets) = self.precision.buckets();
        let diameter_q = (tip.diameter_px / d_step).round() as i32;
        let h = tip.hardness.clamp(0.0, 1.0);
        let hardness_q = ((h * h_buckets as f32).round() as u32).min(h_buckets);
        let mut size = tip.diameter_px.ceil().max(1.0) as u16;
        size = size.saturating_add(size % 2).max(2);
        DabKey {
            diameter_q,
            hardness_q,
            size,
        }
    }

    /// Get or rasterise a tip mask. Never panics.
    pub fn get_or_raster(&mut self, tip: BrushTip) -> DabMask {
        let key = self.key_for(tip);
        if let Some(m) = self.map.get(&key) {
            self.hits = self.hits.saturating_add(1);
            self.order.retain(|k| *k != key);
            self.order.push(key);
            return m.clone();
        }
        self.misses = self.misses.saturating_add(1);
        let mask = raster_tip(tip, key.size);
        while self.map.len() >= self.max_entries {
            let Some(old) = self.order.first().copied() else {
                break;
            };
            self.map.remove(&old);
            self.order.remove(0);
        }
        self.map.insert(key, mask.clone());
        self.order.push(key);
        mask
    }
}

fn raster_tip(tip: BrushTip, size: u16) -> DabMask {
    let s = size as usize;
    let mut pixels = vec![0u8; s.saturating_mul(s)];
    let cx = (s as f32 - 1.0) * 0.5;
    let cy = cx;
    let r_max = tip.diameter_px.max(1.0) * 0.5;
    for y in 0..s {
        for x in 0..s {
            let dx = x as f32 - cx;
            let dy = y as f32 - cy;
            let r = (dx * dx + dy * dy).sqrt() / r_max;
            let a = falloff(r, tip.hardness);
            if let Some(slot) = pixels.get_mut(y * s + x) {
                *slot = (a * 255.0).round().clamp(0.0, 255.0) as u8;
            }
        }
    }
    DabMask { size, pixels }
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::indexing_slicing)]
mod tests {
    use super::*;

    #[test]
    fn hit_on_second_identical() {
        let mut c = DabCache::new(DabPrecision::default(), 16);
        let tip = BrushTip {
            diameter_px: 20.0,
            hardness: 0.8,
        };
        let _ = c.get_or_raster(tip);
        let _ = c.get_or_raster(tip);
        let (h, m, _) = c.stats();
        assert_eq!(m, 1);
        assert_eq!(h, 1);
    }

    #[test]
    fn precision_change_clears() {
        let mut c = DabCache::new(DabPrecision::new(3), 8);
        let _ = c.get_or_raster(BrushTip::default());
        c.set_precision(DabPrecision::new(5));
        assert_eq!(c.stats().2, 0);
    }

    #[test]
    fn mask_centre_opaque_hard() {
        let mut c = DabCache::new(DabPrecision::new(5), 4);
        let tip = BrushTip {
            diameter_px: 16.0,
            hardness: 1.0,
        };
        let m = c.get_or_raster(tip);
        let mid = (m.size as usize / 2) * m.size as usize + m.size as usize / 2;
        assert!(m.pixels[mid] > 200);
    }

    #[test]
    fn clamps_precision() {
        assert_eq!(DabPrecision::new(0).level(), 1);
        assert_eq!(DabPrecision::new(99).level(), 5);
    }
}
