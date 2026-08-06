//! Shared bench workloads and the statistics `10` §10.2 specifies.
//!
//! Spec: [`08-Performance-and-Tech-Decisions.md` §B.5] (the 14 benchmarks),
//! [`10-Testing-Strategy.md` §10] (how they gate).
//!
//! `10` §10.2 is emphatic that naive perf CI is worse than none — "a gate that fires on
//! noise is disabled within two weeks, and once disabled it never comes back". The
//! summary statistics live here rather than only in `tools/perf-report/gate.mjs` so the
//! Rust side reports the same numbers the gate consumes: **median and MAD, not mean and
//! stddev**, with warmup discarded and outliers rejected by MAD.

/// `10` §10.2 mechanism 2: 15 repetitions, first 3 dropped.
pub const DEFAULT_REPS: usize = 15;
/// `10` §10.2 mechanism 2.
pub const DEFAULT_WARMUP: usize = 3;
/// `10` §10.2 mechanism 4.
pub const NOISE_SIGMAS: f64 = 3.0;

/// Median of a sample set. `10` §10.2 mechanism 3: "one thermal spike destroys a mean
/// and barely moves a median."
#[must_use]
pub fn median(values: &[f64]) -> f64 {
    if values.is_empty() {
        return 0.0;
    }
    let mut s = values.to_vec();
    s.sort_by(f64::total_cmp);
    let m = s.len() / 2;
    if s.len() % 2 == 1 {
        s[m]
    } else {
        (s[m - 1] + s[m]) / 2.0
    }
}

/// Median absolute deviation, scaled to be comparable with a standard deviation.
#[must_use]
pub fn mad(values: &[f64], med: f64) -> f64 {
    if values.is_empty() {
        return 0.0;
    }
    let devs: Vec<f64> = values.iter().map(|v| (v - med).abs()).collect();
    1.4826 * median(&devs)
}

/// The verdict of summarising one sample set.
#[derive(Debug, Clone, PartialEq)]
pub enum Summary {
    /// A usable measurement.
    Ok {
        /// Median.
        p50: f64,
        /// 95th percentile.
        p95: f64,
        /// Scaled MAD.
        mad: f64,
        /// How many samples were rejected as outliers.
        dropped: usize,
    },
    /// Too noisy to interpret. `10` §10.2 mechanism 4: "Dropping > 3 of 12 marks the
    /// run **unreliable**, not regressed — a different signal that must not be
    /// conflated."
    Unreliable {
        /// How many were dropped.
        dropped: usize,
        /// Out of how many.
        n: usize,
    },
}

/// Discard warmup, reject outliers by MAD, summarise. Mirrors
/// `tools/perf-report/gate.mjs`'s `summarise` exactly.
#[must_use]
pub fn summarise(raw: &[f64], warmup: usize) -> Summary {
    let s: Vec<f64> = raw.iter().skip(warmup).copied().collect();
    if s.is_empty() {
        return Summary::Unreliable { dropped: 0, n: 0 };
    }
    let m0 = median(&s);
    let d0 = mad(&s, m0);
    let kept: Vec<f64> = if d0 == 0.0 {
        s.clone()
    } else {
        s.iter()
            .copied()
            .filter(|x| (x - m0).abs() <= NOISE_SIGMAS * d0)
            .collect()
    };
    let dropped = s.len() - kept.len();
    if dropped > 3 {
        return Summary::Unreliable {
            dropped,
            n: s.len(),
        };
    }
    let m = median(&kept);
    Summary::Ok {
        p50: m,
        p95: percentile(&kept, 95.0),
        mad: mad(&kept, m),
        dropped,
    }
}

/// Nearest-rank percentile.
#[must_use]
pub fn percentile(values: &[f64], p: f64) -> f64 {
    if values.is_empty() {
        return 0.0;
    }
    let mut s = values.to_vec();
    s.sort_by(f64::total_cmp);
    #[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)]
    let rank = ((p / 100.0) * (s.len() as f64 - 1.0)).round() as usize;
    s[rank.min(s.len() - 1)]
}

/// The synthetic workload the ADR-013 sweep rig measures.
///
/// `09` §4 Phase 0 exit criterion 8 is explicit that this is "a synthetic memcpy
/// stand-in" — Phase 0 has no compositor and no real tile traffic. What it *does*
/// exercise honestly is the shape of the access pattern: `tiles` tiles of
/// `tile_size² · bpp` bytes each, touched in tile order, which is what makes the
/// cache-residency argument in Spine A1 measurable at all.
///
/// Returns a checksum so the optimiser cannot delete the work.
#[must_use]
pub fn synthetic_tile_traffic(tile_size: u16, bytes_per_pixel: usize, tiles: usize) -> u64 {
    let n = tile_size as usize * tile_size as usize * bytes_per_pixel;
    let mut src = vec![0u8; n];
    let mut dst = vec![0u8; n];
    let mut acc = 0u64;
    for t in 0..tiles {
        // Deterministic fill — CLAUDE.md §10 forbids non-reproducible inputs anywhere a
        // result must be reproducible, and a benchmark is exactly that.
        #[allow(clippy::cast_possible_truncation)]
        let seed = (t % 251) as u8;
        for (i, b) in src.iter_mut().enumerate() {
            *b = seed.wrapping_add((i % 251) as u8);
        }
        dst.copy_from_slice(&src);
        acc = acc
            .wrapping_add(u64::from(dst[n / 2]))
            .wrapping_add(u64::from(dst[0]));
    }
    acc
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn median_handles_even_and_odd_lengths() {
        assert!((median(&[1.0, 2.0, 3.0]) - 2.0).abs() < 1e-12);
        assert!((median(&[1.0, 2.0, 3.0, 4.0]) - 2.5).abs() < 1e-12);
        assert!((median(&[]) - 0.0).abs() < 1e-12);
    }

    #[test]
    fn a_single_thermal_spike_does_not_move_the_median() {
        let clean = vec![10.0; 15];
        let mut spiked = clean.clone();
        spiked[7] = 900.0;
        let Summary::Ok { p50: a, .. } = summarise(&clean, DEFAULT_WARMUP) else {
            panic!("clean run must be Ok")
        };
        let Summary::Ok { p50: b, .. } = summarise(&spiked, DEFAULT_WARMUP) else {
            panic!("one spike must not make a run unreliable")
        };
        assert!((a - b).abs() < 1e-9, "median moved from {a} to {b}");
    }

    #[test]
    fn an_over_noisy_sample_set_is_unreliable_not_regressed() {
        // 10 §10.2 mechanism 4: "Dropping > 3 of 12 marks the run unreliable, not
        // regressed — a different signal that must not be conflated."
        let noisy = vec![
            10.0, 10.0, 10.0, // warmup, discarded
            10.0, 11.0, 9.0, 10.0, 11.0, 9.0, 10.0, 10.0, // the real distribution
            500.0, 600.0, 700.0, 800.0, // four co-tenant stalls
        ];
        let s = summarise(&noisy, DEFAULT_WARMUP);
        assert!(
            matches!(s, Summary::Unreliable { dropped: 4, n: 12 }),
            "got {s:?}"
        );
    }

    /// A degenerate edge in `10` §10.2's published algorithm, pinned so nobody
    /// "fixes" it by accident: when MAD is exactly zero the filter is skipped
    /// (`d0 === 0 ? s : s.filter(...)` in `tools/perf-report/gate.mjs`), so a sample
    /// set of mostly-identical values plus a few huge ones is reported as **OK** with
    /// a clean median rather than as unreliable.
    ///
    /// That is the right behaviour — a zero MAD means the benchmark is quiet, and the
    /// median is exactly what you want in that case — but it is surprising enough to
    /// deserve a test rather than a comment. The Rust summary and the JS gate must
    /// agree here or the two will disagree about whether a run blocked.
    #[test]
    fn zero_mad_skips_the_outlier_filter_by_design() {
        let quiet_with_spikes = vec![
            10.0, 10.0, 10.0, // warmup
            10.0, 500.0, 10.0, 600.0, 10.0, 700.0, 10.0, 800.0, 10.0, 10.0, 10.0, 10.0,
        ];
        let s = summarise(&quiet_with_spikes, DEFAULT_WARMUP);
        let Summary::Ok { p50, dropped, .. } = s else {
            panic!("zero MAD must not be reported as unreliable: {s:?}");
        };
        assert_eq!(dropped, 0);
        assert!((p50 - 10.0).abs() < 1e-9, "p50 = {p50}");
    }

    #[test]
    fn synthetic_traffic_is_deterministic() {
        assert_eq!(
            synthetic_tile_traffic(128, 4, 4),
            synthetic_tile_traffic(128, 4, 4)
        );
    }
}
