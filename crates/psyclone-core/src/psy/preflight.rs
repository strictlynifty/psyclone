//! PSD / open pre-flight — **P1-30**, `08` §B.2.3, `07` §7.6.
//!
//! Projects working-set size, checks scratch budget, refuses with the number.

use psyclone_protocol::{PsyError, PsyErrorCode, PsyResult};

/// Estimated open cost for a document.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct PreflightReport {
    pub width: u32,
    pub height: u32,
    pub channels: u8,
    pub bit_depth: u8,
    pub layer_count: u32,
    /// Projected resident bytes if all layers materialize at level 0 (upper bound).
    pub projected_bytes: u64,
    pub budget_bytes: u64,
}

impl PreflightReport {
    /// Whether the open should be refused under a hard budget.
    #[must_use]
    pub fn exceeds_budget(self) -> bool {
        self.projected_bytes > self.budget_bytes
    }
}

/// Project working set: `width * height * channels * bytes_per_sample * layer_count`.
#[must_use]
pub fn project_working_set(
    width: u32,
    height: u32,
    channels: u8,
    bit_depth: u8,
    layer_count: u32,
    budget_bytes: u64,
) -> PreflightReport {
    let bpp = match bit_depth {
        8 => 1u64,
        16 => 2,
        32 => 4,
        _ => 1,
    };
    let per_layer = u64::from(width)
        .saturating_mul(u64::from(height))
        .saturating_mul(u64::from(channels))
        .saturating_mul(bpp);
    let projected = per_layer.saturating_mul(u64::from(layer_count.max(1)));
    PreflightReport {
        width,
        height,
        channels,
        bit_depth,
        layer_count,
        projected_bytes: projected,
        budget_bytes,
    }
}

/// Refuse with a structured error when over budget.
pub fn refuse_if_over_budget(report: PreflightReport) -> PsyResult<()> {
    if report.exceeds_budget() {
        return Err(PsyError::new(
            PsyErrorCode::BudgetExceeded,
            format!(
                "open would need ~{} MiB; budget is {} MiB",
                report.projected_bytes / (1024 * 1024),
                report.budget_bytes / (1024 * 1024)
            ),
        )
        .with_context("projected_bytes", report.projected_bytes)
        .with_context("budget_bytes", report.budget_bytes));
    }
    Ok(())
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;

    #[test]
    fn small_doc_fits() {
        let r = project_working_set(100, 100, 4, 8, 1, 100 * 1024 * 1024);
        assert!(!r.exceeds_budget());
        refuse_if_over_budget(r).unwrap();
    }

    #[test]
    fn huge_doc_refuses() {
        let r = project_working_set(50_000, 50_000, 4, 16, 20, 64 * 1024 * 1024);
        assert!(r.exceeds_budget());
        assert!(refuse_if_over_budget(r).is_err());
    }
}
