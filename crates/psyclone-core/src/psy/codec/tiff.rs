//! Flat TIFF sniff + minimal uncompressed RGB write/read — **P3-30**.
//!
//! No new deps: hand-rolled little-endian TIFF for 8-bit RGB(A) strips.

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]
#![allow(clippy::needless_range_loop)]

use psyclone_protocol::{PsyError, PsyErrorCode, PsyResult};

/// True when magic is TIFF (II*\\0 or MM\\0*).
#[must_use]
pub fn sniff_tiff(bytes: &[u8]) -> bool {
    matches!(
        bytes.get(0..4),
        Some([b'I', b'I', 42, 0]) | Some([b'M', b'M', 0, 42])
    )
}

fn u16_le(n: u16) -> [u8; 2] {
    n.to_le_bytes()
}
fn u32_le(n: u32) -> [u8; 4] {
    n.to_le_bytes()
}

/// Write uncompressed little-endian TIFF RGB (3 samples, contiguous).
pub fn encode_tiff_rgb8(width: u32, height: u32, rgb: &[u8]) -> PsyResult<Vec<u8>> {
    let n = (width as usize) * (height as usize) * 3;
    if rgb.len() < n {
        return Err(PsyError::new(PsyErrorCode::CodecError, "rgb buffer short"));
    }
    if width == 0 || height == 0 {
        return Err(PsyError::new(PsyErrorCode::CodecError, "empty tiff"));
    }
    // Layout: header(8) + IFD + strip data
    // IFD at offset 8: count + entries + next
    let entry_count = 9u16;
    let ifd_size = 2 + 12 * entry_count as usize + 4;
    let bps_array_off = (8 + ifd_size) as u32;
    let data_off = bps_array_off + 6;
    let strip_bytes = n as u32;

    let mut out = Vec::new();
    out.extend_from_slice(b"II");
    out.extend_from_slice(&u16_le(42));
    out.extend_from_slice(&u32_le(8)); // IFD at 8

    out.extend_from_slice(&u16_le(entry_count));
    let mut write_entry = |tag: u16, typ: u16, count: u32, value: u32| {
        out.extend_from_slice(&u16_le(tag));
        out.extend_from_slice(&u16_le(typ));
        out.extend_from_slice(&u32_le(count));
        out.extend_from_slice(&u32_le(value));
    };
    write_entry(256, 3, 1, width); // ImageWidth SHORT
    write_entry(257, 3, 1, height);
    write_entry(258, 3, 3, bps_array_off); // BitsPerSample
    write_entry(259, 3, 1, 1); // Compression none
    write_entry(262, 3, 1, 2); // Photometric RGB
    write_entry(273, 4, 1, data_off); // StripOffsets LONG
    write_entry(277, 3, 1, 3); // SamplesPerPixel
    write_entry(278, 3, 1, height); // RowsPerStrip
    write_entry(279, 4, 1, strip_bytes); // StripByteCounts
    out.extend_from_slice(&u32_le(0)); // next IFD
    // bps array
    out.extend_from_slice(&u16_le(8));
    out.extend_from_slice(&u16_le(8));
    out.extend_from_slice(&u16_le(8));
    out.extend_from_slice(&rgb[..n]);
    Ok(out)
}

/// Decode little-endian uncompressed RGB TIFF (minimal — our own encoder only).
pub fn decode_tiff_rgb8(bytes: &[u8]) -> PsyResult<(u32, u32, Vec<u8>)> {
    if !sniff_tiff(bytes) {
        return Err(PsyError::new(PsyErrorCode::CodecError, "not tiff"));
    }
    if bytes[0] != b'I' {
        return Err(PsyError::new(
            PsyErrorCode::UnsupportedFeature,
            "big-endian TIFF not supported in scaffold",
        ));
    }
    let ifd_off = u32::from_le_bytes([bytes[4], bytes[5], bytes[6], bytes[7]]) as usize;
    if ifd_off + 2 > bytes.len() {
        return Err(PsyError::new(PsyErrorCode::CodecError, "truncated ifd"));
    }
    let count = u16::from_le_bytes([bytes[ifd_off], bytes[ifd_off + 1]]) as usize;
    let mut width = 0u32;
    let mut height = 0u32;
    let mut strip_off = 0u32;
    let mut strip_len = 0u32;
    let mut spp = 3u32;
    for i in 0..count {
        let o = ifd_off + 2 + i * 12;
        if o + 12 > bytes.len() {
            break;
        }
        let tag = u16::from_le_bytes([bytes[o], bytes[o + 1]]);
        let typ = u16::from_le_bytes([bytes[o + 2], bytes[o + 3]]);
        let _cnt = u32::from_le_bytes([bytes[o + 4], bytes[o + 5], bytes[o + 6], bytes[o + 7]]);
        let val = u32::from_le_bytes([bytes[o + 8], bytes[o + 9], bytes[o + 10], bytes[o + 11]]);
        // SHORT values are in lower 2 bytes of value for LE when count==1
        let short_val = if typ == 3 { val & 0xffff } else { val };
        match tag {
            256 => width = short_val,
            257 => height = short_val,
            273 => strip_off = val,
            277 => spp = short_val,
            279 => strip_len = val,
            _ => {}
        }
    }
    if width == 0 || height == 0 || strip_off == 0 {
        return Err(PsyError::new(PsyErrorCode::CodecError, "missing tiff tags"));
    }
    let need = (width as usize) * (height as usize) * (spp as usize);
    let start = strip_off as usize;
    let end = start
        + if strip_len > 0 {
            strip_len as usize
        } else {
            need
        };
    if end > bytes.len() {
        return Err(PsyError::new(PsyErrorCode::CodecError, "strip truncated"));
    }
    let strip = &bytes[start..end.min(start + need)];
    if spp == 3 {
        Ok((width, height, strip.to_vec()))
    } else if spp == 4 {
        // drop alpha for rgb return
        let mut rgb = Vec::with_capacity(need * 3 / 4);
        for px in strip.chunks(4) {
            if px.len() >= 3 {
                rgb.extend_from_slice(&px[..3]);
            }
        }
        Ok((width, height, rgb))
    } else {
        Err(PsyError::new(
            PsyErrorCode::UnsupportedFeature,
            "tiff samplesPerPixel not 3/4",
        ))
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used)]
mod tests {
    use super::*;

    #[test]
    fn tiff_roundtrip() {
        let w = 2u32;
        let h = 2u32;
        let rgb = vec![255, 0, 0, 0, 255, 0, 0, 0, 255, 1, 2, 3];
        let enc = encode_tiff_rgb8(w, h, &rgb).unwrap();
        assert!(sniff_tiff(&enc));
        let (dw, dh, dec) = decode_tiff_rgb8(&enc).unwrap();
        assert_eq!((dw, dh), (2, 2));
        assert_eq!(dec, rgb);
    }
}
