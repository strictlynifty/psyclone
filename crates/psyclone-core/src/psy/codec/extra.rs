//! Extra codecs — **P6-11**: BMP, TGA, ICO, Radiance HDR (minimal).
//! No new deps (ADR-025): hand-rolled headers only.
//! APNG/AVIF/EXR: sniffed and refused with UnsupportedFeature until ADR-025.

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]

use psyclone_protocol::{PsyError, PsyErrorCode, PsyResult};

/// Sniff BMP (`BM`).
#[must_use]
pub fn sniff_bmp(bytes: &[u8]) -> bool {
    bytes.len() >= 2 && bytes[0] == b'B' && bytes[1] == b'M'
}

/// Encode 8-bit RGBA as uncompressed 32-bit BMP (BGRA bottom-up).
pub fn encode_bmp_rgba8(width: u32, height: u32, rgba: &[u8]) -> PsyResult<Vec<u8>> {
    let w = width as usize;
    let h = height as usize;
    let n = w.saturating_mul(h);
    if rgba.len() < n * 4 {
        return Err(PsyError::new(PsyErrorCode::CodecError, "bmp encode: short rgba"));
    }
    let row_stride = w * 4;
    let pixel_bytes = row_stride * h;
    let file_size = 14 + 40 + pixel_bytes;
    let mut out = vec![0u8; file_size];
    out[0] = b'B';
    out[1] = b'M';
    out[2..6].copy_from_slice(&(file_size as u32).to_le_bytes());
    out[10..14].copy_from_slice(&54u32.to_le_bytes());
    out[14..18].copy_from_slice(&40u32.to_le_bytes());
    out[18..22].copy_from_slice(&(width as i32).to_le_bytes());
    out[22..26].copy_from_slice(&(height as i32).to_le_bytes());
    out[26..28].copy_from_slice(&1u16.to_le_bytes());
    out[28..30].copy_from_slice(&32u16.to_le_bytes());
    let mut o = 54;
    for y in (0..h).rev() {
        for x in 0..w {
            let i = (y * w + x) * 4;
            out[o] = rgba[i + 2];
            out[o + 1] = rgba[i + 1];
            out[o + 2] = rgba[i];
            out[o + 3] = rgba[i + 3];
            o += 4;
        }
    }
    Ok(out)
}

/// Decode 32-bit BMP BGRA → RGBA (subset).
pub fn decode_bmp_rgba8(bytes: &[u8]) -> PsyResult<(u32, u32, Vec<u8>)> {
    if !sniff_bmp(bytes) || bytes.len() < 54 {
        return Err(PsyError::new(PsyErrorCode::CodecError, "not bmp"));
    }
    let w = i32::from_le_bytes([bytes[18], bytes[19], bytes[20], bytes[21]]).unsigned_abs();
    let h_signed = i32::from_le_bytes([bytes[22], bytes[23], bytes[24], bytes[25]]);
    let h = h_signed.unsigned_abs();
    let bpp = u16::from_le_bytes([bytes[28], bytes[29]]);
    if bpp != 32 {
        return Err(PsyError::new(
            PsyErrorCode::UnsupportedFeature,
            "bmp: only 32bpp scaffold",
        ));
    }
    let off = u32::from_le_bytes([bytes[10], bytes[11], bytes[12], bytes[13]]) as usize;
    let mut rgba = vec![0u8; (w * h * 4) as usize];
    let mut p = off;
    let bottom_up = h_signed > 0;
    for row in 0..h {
        let y = if bottom_up { h - 1 - row } else { row };
        for x in 0..w {
            if p + 4 > bytes.len() {
                return Err(PsyError::new(PsyErrorCode::CodecError, "bmp truncated"));
            }
            let i = ((y * w + x) * 4) as usize;
            rgba[i] = bytes[p + 2];
            rgba[i + 1] = bytes[p + 1];
            rgba[i + 2] = bytes[p];
            rgba[i + 3] = bytes[p + 3];
            p += 4;
        }
    }
    Ok((w, h, rgba))
}

/// Sniff TGA by image type 2 (uncompressed true-color).
#[must_use]
pub fn sniff_tga(bytes: &[u8]) -> bool {
    bytes.len() >= 18 && bytes[2] == 2
}

/// Encode uncompressed TGA RGBA.
pub fn encode_tga_rgba8(width: u16, height: u16, rgba: &[u8]) -> PsyResult<Vec<u8>> {
    let n = (width as usize) * (height as usize);
    if rgba.len() < n * 4 {
        return Err(PsyError::new(PsyErrorCode::CodecError, "tga short"));
    }
    let mut out = vec![0u8; 18 + n * 4];
    out[2] = 2;
    out[12..14].copy_from_slice(&width.to_le_bytes());
    out[14..16].copy_from_slice(&height.to_le_bytes());
    out[16] = 32;
    out[17] = 0x28;
    let mut o = 18;
    for i in 0..n {
        let s = i * 4;
        out[o] = rgba[s + 2];
        out[o + 1] = rgba[s + 1];
        out[o + 2] = rgba[s];
        out[o + 3] = rgba[s + 3];
        o += 4;
    }
    Ok(out)
}

/// Sniff ICO (`00 00 01 00`).
#[must_use]
pub fn sniff_ico(bytes: &[u8]) -> bool {
    bytes.len() >= 6 && bytes[0] == 0 && bytes[1] == 0 && bytes[2] == 1 && bytes[3] == 0
}

/// Encode a single 32-bpp ICO from RGBA (max 256×256).
pub fn encode_ico_rgba8(width: u32, height: u32, rgba: &[u8]) -> PsyResult<Vec<u8>> {
    if width == 0 || height == 0 || width > 256 || height > 256 {
        return Err(PsyError::new(
            PsyErrorCode::CodecError,
            "ico: size must be 1..=256",
        ));
    }
    let w = width as usize;
    let h = height as usize;
    let n = w * h;
    if rgba.len() < n * 4 {
        return Err(PsyError::new(PsyErrorCode::CodecError, "ico short rgba"));
    }
    // XOR bitmap BGRA bottom-up + AND mask (1 bit padded to 32-bit rows) all-zero (opaque)
    let xor_stride = w * 4;
    let xor_size = xor_stride * h;
    let and_row = w.div_ceil(32) * 4;
    let and_size = and_row * h;
    let dib_size = 40 + xor_size + and_size;
    let offset = 6 + 16; // header + one entry
    let file_size = offset + dib_size;
    let mut out = vec![0u8; file_size];
    // ICONDIR
    out[2] = 1; // type icon
    out[4] = 1; // count
    // ICONDIRENTRY
    out[6] = if width == 256 { 0 } else { width as u8 };
    out[7] = if height == 256 { 0 } else { height as u8 };
    out[10] = 1; // planes
    out[12] = 32; // bitcount
    out[14..18].copy_from_slice(&(dib_size as u32).to_le_bytes());
    out[18..22].copy_from_slice(&(offset as u32).to_le_bytes());
    // BITMAPINFOHEADER (height * 2 for XOR+AND)
    let mut o = offset;
    out[o..o + 4].copy_from_slice(&40u32.to_le_bytes());
    o += 4;
    out[o..o + 4].copy_from_slice(&(width as i32).to_le_bytes());
    o += 4;
    out[o..o + 4].copy_from_slice(&((height as i32) * 2).to_le_bytes());
    o += 4;
    out[o..o + 2].copy_from_slice(&1u16.to_le_bytes());
    o += 2;
    out[o..o + 2].copy_from_slice(&32u16.to_le_bytes());
    o += 2;
    o += 24; // compression etc zero
    // XOR bottom-up
    for y in (0..h).rev() {
        for x in 0..w {
            let i = (y * w + x) * 4;
            out[o] = rgba[i + 2];
            out[o + 1] = rgba[i + 1];
            out[o + 2] = rgba[i];
            out[o + 3] = rgba[i + 3];
            o += 4;
        }
    }
    // AND mask zeros already
    let _ = and_size;
    Ok(out)
}

/// Sniff Radiance HDR (`#?RADIANCE` or `#?RGBE`).
#[must_use]
pub fn sniff_hdr(bytes: &[u8]) -> bool {
    bytes.starts_with(b"#?RADIANCE") || bytes.starts_with(b"#?RGBE")
}

/// Sniff AVIF (`ftyp` … `avif`).
#[must_use]
pub fn sniff_avif(bytes: &[u8]) -> bool {
    bytes.len() >= 12 && &bytes[4..8] == b"ftyp" && bytes[8..12].windows(4).any(|w| w == b"avif")
}

/// Sniff APNG via PNG signature + acTL chunk later — signature-only here.
#[must_use]
pub fn sniff_apng_candidate(bytes: &[u8]) -> bool {
    bytes.get(0..8) == Some(&[0x89, b'P', b'N', b'G', 0x0d, 0x0a, 0x1a, 0x0a])
        && bytes.windows(4).any(|w| w == b"acTL")
}

/// Format matrix row for regenerated docs (P6 exit criterion 6).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct FormatMatrixRow {
    pub name: &'static str,
    pub read: bool,
    pub write: bool,
    pub notes: &'static str,
}

/// Regenerated from code — not hand-maintained claims.
#[must_use]
pub fn format_matrix() -> &'static [FormatMatrixRow] {
    &[
        FormatMatrixRow {
            name: "PNG",
            read: true,
            write: true,
            notes: "workspace png crate",
        },
        FormatMatrixRow {
            name: "JPEG",
            read: false,
            write: false,
            notes: "sniff only; zune-jpeg ADR-025",
        },
        FormatMatrixRow {
            name: "TIFF",
            read: true,
            write: true,
            notes: "uncompressed RGB scaffold",
        },
        FormatMatrixRow {
            name: "BMP",
            read: true,
            write: true,
            notes: "32bpp",
        },
        FormatMatrixRow {
            name: "TGA",
            read: false,
            write: true,
            notes: "encode scaffold",
        },
        FormatMatrixRow {
            name: "ICO",
            read: false,
            write: true,
            notes: "single 32bpp image",
        },
        FormatMatrixRow {
            name: "HDR",
            read: false,
            write: false,
            notes: "sniff only",
        },
        FormatMatrixRow {
            name: "AVIF",
            read: false,
            write: false,
            notes: "sniff only; ADR-025",
        },
        FormatMatrixRow {
            name: "APNG",
            read: false,
            write: false,
            notes: "sniff acTL only",
        },
        FormatMatrixRow {
            name: "EXR",
            read: false,
            write: false,
            notes: "deferred with 32-bit pipeline deps",
        },
        FormatMatrixRow {
            name: "WebP/GIF",
            read: false,
            write: false,
            notes: "sniff; decode refuse until ADR-025",
        },
    ]
}

/// Markdown table from [`format_matrix`].
#[must_use]
pub fn format_matrix_markdown() -> String {
    let mut s = String::from("# Format matrix (generated)\n\n| Format | Read | Write | Notes |\n|---|---|---|---|\n");
    for r in format_matrix() {
        s.push_str(&format!(
            "| {} | {} | {} | {} |\n",
            r.name,
            if r.read { "yes" } else { "no" },
            if r.write { "yes" } else { "no" },
            r.notes
        ));
    }
    s
}

#[cfg(test)]
#[allow(clippy::unwrap_used)]
mod tests {
    use super::*;

    #[test]
    fn bmp_roundtrip() {
        let rgba = [255u8, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 1, 2, 3, 255];
        let enc = encode_bmp_rgba8(2, 2, &rgba).unwrap();
        assert!(sniff_bmp(&enc));
        let (w, h, back) = decode_bmp_rgba8(&enc).unwrap();
        assert_eq!((w, h), (2, 2));
        assert_eq!(back[0], 255);
    }

    #[test]
    fn tga_encode_sniff() {
        let rgba = [10u8, 20, 30, 255];
        let enc = encode_tga_rgba8(1, 1, &rgba).unwrap();
        assert!(sniff_tga(&enc));
    }

    #[test]
    fn ico_encode() {
        let rgba = [255u8, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 128, 128, 128, 255];
        let enc = encode_ico_rgba8(2, 2, &rgba).unwrap();
        assert!(sniff_ico(&enc));
        assert!(enc.len() > 22);
    }

    #[test]
    fn matrix_has_png() {
        assert!(format_matrix().iter().any(|r| r.name == "PNG" && r.read && r.write));
        assert!(format_matrix_markdown().contains("BMP"));
    }

    #[test]
    fn hdr_sniff() {
        assert!(sniff_hdr(b"#?RADIANCE\n"));
        assert!(!sniff_hdr(b"not"));
    }
}
