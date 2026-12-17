#![allow(clippy::indexing_slicing)]
//! Codec hub â€” **P1-31 / P3-30**, `07` section 8.
//!
//! PNG (workspace `png` crate). JPEG/WebP/GIF: sniff + refuse until ADR-025.
//! TIFF: minimal uncompressed RGB scaffold (no new dep).

mod extra;
mod jpeg;
mod png;
mod tiff;
mod webp_gif;

pub use extra::{
    FormatMatrixRow, decode_bmp_rgba8, decode_hdr_rgba8, decode_ico_rgba8, decode_tga_rgba8,
    encode_bmp_rgba8, encode_hdr_rgba8, encode_ico_rgba8, encode_tga_rgba8, format_matrix,
    format_matrix_markdown, sniff_apng_candidate, sniff_avif, sniff_bmp, sniff_hdr, sniff_ico,
    sniff_tga,
};
pub use jpeg::{JpegInfo, sniff_jpeg};
pub use png::{decode_png_rgba8, encode_png_rgba8};
pub use tiff::{decode_tiff_rgb8, encode_tiff_rgb8, sniff_tiff};
pub use webp_gif::{decode_gif, decode_webp, sniff_gif, sniff_webp};

use psyclone_protocol::{PsyError, PsyErrorCode, PsyResult};

/// Format tag for diagnostics / errors.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum CodecFormat {
    Png,
    Jpeg,
    Tiff,
    Webp,
    Gif,
    Bmp,
    Tga,
    Ico,
    Hdr,
    Avif,
    Unknown,
}

/// Sniff format from magic bytes.
#[must_use]
pub fn sniff(bytes: &[u8]) -> CodecFormat {
    if bytes.get(0..4) == Some(&[0x89, b'P', b'N', b'G']) {
        return CodecFormat::Png;
    }
    if bytes.first() == Some(&0xFF) && bytes.get(1) == Some(&0xD8) && bytes.get(2) == Some(&0xFF) {
        return CodecFormat::Jpeg;
    }
    if sniff_tiff(bytes) {
        return CodecFormat::Tiff;
    }
    if sniff_webp(bytes) {
        return CodecFormat::Webp;
    }
    if sniff_gif(bytes) {
        return CodecFormat::Gif;
    }
    if sniff_bmp(bytes) {
        return CodecFormat::Bmp;
    }
    if sniff_tga(bytes) {
        return CodecFormat::Tga;
    }
    if sniff_ico(bytes) {
        return CodecFormat::Ico;
    }
    if sniff_hdr(bytes) {
        return CodecFormat::Hdr;
    }
    if sniff_avif(bytes) {
        return CodecFormat::Avif;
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

/// Open by signature (not extension) â€” **P1-32** open path.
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
        CodecFormat::Tiff => {
            let (w, h, rgb) = decode_tiff_rgb8(bytes)?;
            let mut rgba = Vec::with_capacity(rgb.len() / 3 * 4);
            for px in rgb.chunks_exact(3) {
                rgba.extend_from_slice(&[px[0], px[1], px[2], 255]);
            }
            Ok(DecodedImage {
                width: w,
                height: h,
                rgba,
                format: CodecFormat::Tiff,
            })
        }
        CodecFormat::Webp => decode_webp(bytes),
        CodecFormat::Gif => decode_gif(bytes),
        CodecFormat::Bmp => {
            let (w, h, rgba) = decode_bmp_rgba8(bytes)?;
            Ok(DecodedImage {
                width: w,
                height: h,
                rgba,
                format: CodecFormat::Bmp,
            })
        }
        CodecFormat::Tga => {
            let (w, h, rgba) = decode_tga_rgba8(bytes)?;
            Ok(DecodedImage {
                width: w,
                height: h,
                rgba,
                format: CodecFormat::Tga,
            })
        }
        CodecFormat::Ico => {
            let (w, h, rgba) = decode_ico_rgba8(bytes)?;
            Ok(DecodedImage {
                width: w,
                height: h,
                rgba,
                format: CodecFormat::Ico,
            })
        }
        CodecFormat::Hdr => {
            let (w, h, rgba) = decode_hdr_rgba8(bytes)?;
            Ok(DecodedImage {
                width: w,
                height: h,
                rgba,
                format: CodecFormat::Hdr,
            })
        }
        CodecFormat::Avif => Err(PsyError::new(
            PsyErrorCode::UnsupportedFeature,
            "AVIF sniff only until ADR-025 codec admission",
        )),
        CodecFormat::Unknown => Err(PsyError::new(
            PsyErrorCode::CodecError,
            "unrecognized image signature",
        )),
    }
}

/// Registry placeholder for future plugin codecs.
#[derive(Debug, Default)]
pub struct CodecHub {}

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
        assert_eq!(
            sniff(&[0x89, b'P', b'N', b'G', 0, 0, 0, 0]),
            CodecFormat::Png
        );
        assert_eq!(sniff(&[0xFF, 0xD8, 0xFF, 0xE0]), CodecFormat::Jpeg);
        assert_eq!(sniff(&[0, 1, 2]), CodecFormat::Unknown);
    }

    #[test]
    fn decode_auto_hdr() {
        let mut bytes = b"#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 1 +X 1\n".to_vec();
        bytes.extend_from_slice(&[200u8, 200, 200, 130]);
        let img = decode_auto(&bytes).unwrap();
        assert_eq!(img.format, CodecFormat::Hdr);
        assert_eq!((img.width, img.height), (1, 1));
        assert_eq!(img.rgba.len(), 4);
        assert_eq!(img.rgba[3], 255);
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

    #[test]
    fn tiff_via_auto() {
        let rgb = vec![10u8, 20, 30, 40, 50, 60, 70, 80, 90, 1, 2, 3];
        let enc = encode_tiff_rgb8(2, 2, &rgb).unwrap();
        assert_eq!(sniff(&enc), CodecFormat::Tiff);
        let img = decode_auto(&enc).unwrap();
        assert_eq!(img.format, CodecFormat::Tiff);
        assert_eq!(img.width, 2);
        assert_eq!(img.rgba.get(0..3), Some([10u8, 20, 30].as_slice()));
    }
}
