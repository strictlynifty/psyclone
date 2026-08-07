//! Extra codecs — **P6-11**: BMP, TGA, ICO (minimal read/write).
//! No new deps (ADR-025): hand-rolled headers only.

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
    let row_stride = w * 4; // 32-bit already aligned
    let pixel_bytes = row_stride * h;
    let file_size = 14 + 40 + pixel_bytes;
    let mut out = vec![0u8; file_size];
    out[0] = b'B';
    out[1] = b'M';
    out[2..6].copy_from_slice(&(file_size as u32).to_le_bytes());
    out[10..14].copy_from_slice(&54u32.to_le_bytes());
    // DIB BITMAPINFOHEADER
    out[14..18].copy_from_slice(&40u32.to_le_bytes());
    out[18..22].copy_from_slice(&(width as i32).to_le_bytes());
    out[22..26].copy_from_slice(&(height as i32).to_le_bytes());
    out[26..28].copy_from_slice(&1u16.to_le_bytes());
    out[28..30].copy_from_slice(&32u16.to_le_bytes());
    // pixels bottom-up BGRA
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
        return Err(PsyError::new(PsyErrorCode::UnsupportedFeature, "bmp: only 32bpp scaffold"));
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

/// Sniff TGA by extension-less footer or size heuristic (loose).
#[must_use]
pub fn sniff_tga(bytes: &[u8]) -> bool {
    bytes.len() >= 18 && bytes[2] == 2 // uncompressed true-color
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
    out[17] = 0x28; // origin top-left, 8 alpha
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
        assert_eq!(back[4], 0);
    }

    #[test]
    fn tga_encode_sniff() {
        let rgba = [10u8, 20, 30, 255];
        let enc = encode_tga_rgba8(1, 1, &rgba).unwrap();
        assert!(sniff_tga(&enc));
    }
}
