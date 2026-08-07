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

/// Apply a Blur Gallery / Filter Gallery effect by string id (Actions / scripts).
pub fn apply_named_effect_rgba8(
    effect_id: &str,
    params: &serde_json::Value,
    width: u32,
    height: u32,
    src: &[u8],
    dst: &mut [u8],
) -> Result<(), String> {
    let amount = params
        .get("amount")
        .and_then(|v| v.as_f64())
        .unwrap_or(0.5) as f32;
    let radius = params
        .get("radius")
        .and_then(|v| v.as_u64())
        .unwrap_or(2) as u32;
    match effect_id {
        "boxBlur" | "fieldBlur" => {
            super::blur_gallery::box_blur_rgba8(src, dst, width, height, radius);
            Ok(())
        }
        "irisBlur" => {
            super::blur_gallery::iris_blur_rgba8(
                src,
                dst,
                width,
                height,
                width as f32 * 0.5,
                height as f32 * 0.5,
                radius as f32,
                (radius as f32) * 2.0,
                radius,
            );
            Ok(())
        }
        "tiltShift" => {
            super::blur_gallery::tilt_shift_rgba8(
                src,
                dst,
                width,
                height,
                height as f32 * 0.5,
                radius as f32 * 2.0,
                radius,
            );
            Ok(())
        }
        "spinBlur" => {
            super::blur_gallery::spin_blur_rgba8(
                src,
                dst,
                width,
                height,
                width as f32 * 0.5,
                height as f32 * 0.5,
                0.4,
                8,
            );
            Ok(())
        }
        "findEdges" => {
            super::gallery::apply_gallery_rgba8(
                super::gallery::GalleryFilter::FindEdges,
                src,
                dst,
                width,
                height,
                amount,
            );
            Ok(())
        }
        "emboss" => {
            super::gallery::apply_gallery_rgba8(
                super::gallery::GalleryFilter::Emboss,
                src,
                dst,
                width,
                height,
                amount,
            );
            Ok(())
        }
        "grain" => {
            super::gallery::apply_gallery_rgba8(
                super::gallery::GalleryFilter::Grain,
                src,
                dst,
                width,
                height,
                amount,
            );
            Ok(())
        }
        other => Err(format!("unknown effect {other}")),
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn named_grain_is_deterministic() {
        let src = vec![100u8; 16];
        let mut a = vec![0u8; 16];
        let mut b = vec![0u8; 16];
        apply_named_effect_rgba8("grain", &json!({"amount": 0.5}), 2, 2, &src, &mut a).unwrap();
        apply_named_effect_rgba8("grain", &json!({"amount": 0.5}), 2, 2, &src, &mut b).unwrap();
        assert_eq!(a, b);
    }

    #[test]
    fn unknown_effect_errs() {
        let src = vec![0u8; 4];
        let mut dst = vec![0u8; 4];
        assert!(apply_named_effect_rgba8("nope", &json!({}), 1, 1, &src, &mut dst).is_err());
    }
}