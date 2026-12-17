//! WebP / GIF signature sniff — **P3-30**.
//!
//! Decode deferred until format crates pass ADR-025. We refuse with a stable error.

#![allow(missing_docs)]

use psyclone_protocol::{PsyError, PsyErrorCode, PsyResult};

use super::DecodedImage;

#[must_use]
pub fn sniff_webp(bytes: &[u8]) -> bool {
    bytes.get(0..4) == Some(b"RIFF") && bytes.get(8..12) == Some(b"WEBP")
}

#[must_use]
pub fn sniff_gif(bytes: &[u8]) -> bool {
    matches!(bytes.get(0..6), Some(b"GIF87a") | Some(b"GIF89a"))
}

pub fn decode_webp(_bytes: &[u8]) -> PsyResult<DecodedImage> {
    Err(PsyError::new(
        PsyErrorCode::UnsupportedFeature,
        "WebP decode pending codec admission (P3-30 / ADR-025)",
    ))
}

pub fn decode_gif(_bytes: &[u8]) -> PsyResult<DecodedImage> {
    Err(PsyError::new(
        PsyErrorCode::UnsupportedFeature,
        "GIF decode pending codec admission (P3-30 / ADR-025)",
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sniff_magic() {
        let mut webp = b"RIFF".to_vec();
        webp.extend_from_slice(&[0, 0, 0, 0]);
        webp.extend_from_slice(b"WEBP");
        assert!(sniff_webp(&webp));
        assert!(sniff_gif(b"GIF89a......"));
        assert!(decode_webp(&webp).is_err());
    }
}
