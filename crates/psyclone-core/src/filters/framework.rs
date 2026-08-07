//! Filter framework — **P2-12**, `01` §5.2.
//!
//! Parameterized, serializable, previewable. ROI-limited preview pipe.

#![allow(missing_docs)]

use psyclone_protocol::DocRect;
use serde::{Deserialize, Serialize};

use super::kernels::{self, KernelId};

/// A filter instance on the stack / destructive apply.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct FilterInstance {
    pub id: KernelId,
    pub params: serde_json::Value,
    /// Preview region in document space; `None` = full layer.
    pub roi: Option<DocRect>,
}

/// ROI-limited preview request.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct PreviewRequest {
    pub roi: DocRect,
    pub proxy_scale: u32,
}

impl PreviewRequest {
    /// Expand ROI by kernel support (e.g. blur radius).
    #[must_use]
    pub fn expanded(self, radius_px: i32) -> DocRect {
        DocRect {
            x: self.roi.x - radius_px,
            y: self.roi.y - radius_px,
            width: self.roi.width + radius_px * 2,
            height: self.roi.height + radius_px * 2,
        }
    }
}

/// Apply a filter to a tightly packed RGBA8 buffer (straight).
pub fn apply_filter_rgba8(
    id: KernelId,
    params: &serde_json::Value,
    width: u32,
    height: u32,
    src: &[u8],
    dst: &mut [u8],
) -> Result<(), String> {
    kernels::dispatch_rgba8(id, params, width, height, src, dst)
}