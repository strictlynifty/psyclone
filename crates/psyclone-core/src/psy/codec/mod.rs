//! Codec hub — **P1-31**, `07` §8.
//!
//! Registered readers/writers for non-PSD raster formats. PNG uses the workspace
//! `png` crate (already declared for golden I/O). JPEG decode is Phase 1 sniff +
//! refuse until `zune-jpeg` is admitted under ADR-025 (not yet in workspace deps).

mod jpeg;
mod png;

pub use jpeg::{JpegInfo, sniff_jpeg};
pub use png::{decode_png_rgba8, encode_png_rgba8};

use psyclone_protocol::{PsyError, PsyErrorCode, PsyResult};

/// Format tag for diagnostics / errors.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum CodecFormat {
    Png,
    Jpeg,
    Unknown,
}

/// Sniff format from magic bytes.
#[must_use]
pub fn sniff(bytes: &[u8]) -> CodecFormat {
    if bytes.len() >= 8
        && bytes[0] == 0x89
        && bytes[1] == b'P'
        && bytes[2] == b'N'
        && bytes[3] == b'G'
    {
        return CodecFormat::Png;
    }
    if bytes.len() >= 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF {
        return CodecFormat::Jpeg;
    }
    CodecFormat::Unknown
}

/// Decoded raster (straight RGBA8).
#[derive(Debug, Clone)]
pub struct DecodedImage {
    pub width: u32,
    pub height: u32,
    pub rgba: Vec<u8>,
    pub format: CodecFormat,
}

/// Open by signature (not extension) — **P1-32** open path.
pub fn decode_auto(bytes: &[u8]) -> PsyResult<DecodedImage> {
    match sniff(bytes) {
        CodecFormat::Png => {
            let (w, h, rgba) = decode_png_rgba8(bytes)?;
            Ok(DecodedImage {
                width: w,
                height: h,
                rgba,
                format: CodecFormat::Png,
            })
        }
        CodecFormat::Jpeg => Err(PsyError::new(
            PsyErrorCode::UnsupportedFeature,
            "JPEG decode pending zune-jpeg workspace admission (P1-31); signature recognized",
        )),
        CodecFormat::Unknown => Err(PsyError::new(
            PsyErrorCode::CodecError,
            "unrecognized image signature",
        )),
    }
}

/// Registry placeholder for future plugin codecs.
#[derive(Debug, Default)]
pub struct CodecHub {
    // Phase 1: built-in only.
}

impl CodecHub {
    #[must_use]
    pub fn new() -> Self {
        Self {}
    }

    pub fn decode(&self, bytes: &[u8]) -> PsyResult<DecodedImage> {
        decode_auto(bytes)
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;

    #[test]
    fn sniff_png_and_jpeg() {
        assert_eq!(sniff(&[0x89, b'P', b'N', b'G', 0, 0, 0, 0]), CodecFormat::Png);
        assert_eq!(sniff(&[0xFF, 0xD8, 0xFF, 0xE0]), CodecFormat::Jpeg);
        assert_eq!(sniff(&[0, 1, 2]), CodecFormat::Unknown);
    }

    #[test]
    fn png_round_trip() {
        let w = 2u32;
        let h = 2u32;
        let rgba = vec![
            255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 255,
        ];
        let encoded = encode_png_rgba8(w, h, &rgba).unwrap();
        assert_eq!(sniff(&encoded), CodecFormat::Png);
        let img = decode_auto(&encoded).unwrap();
        assert_eq!(img.width, 2);
        assert_eq!(img.height, 2);
        assert_eq!(img.rgba, rgba);
    }
}