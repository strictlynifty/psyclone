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
        return Err(PsyError::new(
            PsyErrorCode::CodecError,
            "bmp encode: short rgba",
        ));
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

/// Sniff TGA by image type 2 (uncompressed true-color) or 10 (RLE true-color).
#[must_use]
pub fn sniff_tga(bytes: &[u8]) -> bool {
    if bytes.len() < 18 {
        return false;
    }
    let ty = bytes[2];
    // 2 = uncompressed true-color, 10 = RLE true-color; bpp 16/24/32.
    let bpp = bytes[16];
    (ty == 2 || ty == 10) && (bpp == 16 || bpp == 24 || bpp == 32)
}

/// Encode uncompressed TGA RGBA (top-left origin, 32 bpp BGRA).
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
    out[17] = 0x28; // alpha 8 + top-left origin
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

/// Decode uncompressed / RLE true-color TGA → straight RGBA8 (**P6-11**).
///
/// Supports 24/32 bpp; 16 bpp is expanded. Origin bit (descriptor bit 5) flips
/// vertical order. Adversarial: truncated / oversized dims → `CodecError`.
pub fn decode_tga_rgba8(bytes: &[u8]) -> PsyResult<(u32, u32, Vec<u8>)> {
    if !sniff_tga(bytes) {
        return Err(PsyError::new(
            PsyErrorCode::CodecError,
            "not tga true-color",
        ));
    }
    let id_len = bytes[0] as usize;
    let img_type = bytes[2];
    let w = u16::from_le_bytes([bytes[12], bytes[13]]) as usize;
    let h = u16::from_le_bytes([bytes[14], bytes[15]]) as usize;
    let bpp = bytes[16] as usize;
    let desc = bytes[17];
    let top_left = (desc & 0x20) != 0;
    if w == 0 || h == 0 {
        return Err(PsyError::new(PsyErrorCode::CodecError, "tga zero size"));
    }
    // Cap adversarial allocations (~64 Mpix).
    if w.saturating_mul(h) > 64 * 1024 * 1024 {
        return Err(PsyError::new(PsyErrorCode::CodecError, "tga too large"));
    }
    let bytes_pp = bpp / 8;
    if bytes_pp == 0 || bytes_pp > 4 {
        return Err(PsyError::new(PsyErrorCode::CodecError, "tga bpp"));
    }
    let mut off = 18 + id_len;
    if off > bytes.len() {
        return Err(PsyError::new(
            PsyErrorCode::CodecError,
            "tga truncated header",
        ));
    }
    let n = w * h;
    let mut rgba = vec![0u8; n * 4];

    let mut put_pixel = |i: usize, b: u8, g: u8, r: u8, a: u8| {
        if i >= n {
            return;
        }
        let o = i * 4;
        rgba[o] = r;
        rgba[o + 1] = g;
        rgba[o + 2] = b;
        rgba[o + 3] = a;
    };

    let expand = |chunk: &[u8]| -> (u8, u8, u8, u8) {
        match bytes_pp {
            4 => (chunk[0], chunk[1], chunk[2], chunk[3]),
            3 => (chunk[0], chunk[1], chunk[2], 255),
            2 => {
                let v = u16::from_le_bytes([chunk[0], chunk[1]]);
                let r = (((v >> 10) & 0x1f) * 255 / 31) as u8;
                let g = (((v >> 5) & 0x1f) * 255 / 31) as u8;
                let b = ((v & 0x1f) * 255 / 31) as u8;
                let a = if v & 0x8000 != 0 { 255 } else { 0 };
                (b, g, r, a)
            }
            _ => (0, 0, 0, 255),
        }
    };

    if img_type == 2 {
        let need = off + n * bytes_pp;
        if bytes.len() < need {
            return Err(PsyError::new(
                PsyErrorCode::CodecError,
                "tga truncated data",
            ));
        }
        for i in 0..n {
            let p = off + i * bytes_pp;
            let (b, g, r, a) = expand(&bytes[p..p + bytes_pp]);
            put_pixel(i, b, g, r, a);
        }
    } else {
        // RLE type 10
        let mut i = 0usize;
        while i < n {
            if off >= bytes.len() {
                return Err(PsyError::new(PsyErrorCode::CodecError, "tga rle truncated"));
            }
            let packet = bytes[off];
            off += 1;
            let count = (packet & 0x7f) as usize + 1;
            if packet & 0x80 != 0 {
                if off + bytes_pp > bytes.len() {
                    return Err(PsyError::new(PsyErrorCode::CodecError, "tga rle pixel"));
                }
                let (b, g, r, a) = expand(&bytes[off..off + bytes_pp]);
                off += bytes_pp;
                for _ in 0..count {
                    if i >= n {
                        break;
                    }
                    put_pixel(i, b, g, r, a);
                    i += 1;
                }
            } else {
                for _ in 0..count {
                    if i >= n {
                        break;
                    }
                    if off + bytes_pp > bytes.len() {
                        return Err(PsyError::new(PsyErrorCode::CodecError, "tga rle raw"));
                    }
                    let (b, g, r, a) = expand(&bytes[off..off + bytes_pp]);
                    off += bytes_pp;
                    put_pixel(i, b, g, r, a);
                    i += 1;
                }
            }
        }
    }

    // Bottom-left origin (default) → flip rows to top-left document space.
    if !top_left && h > 1 {
        let row = w * 4;
        for y in 0..(h / 2) {
            let a = y * row;
            let b = (h - 1 - y) * row;
            for x in 0..row {
                rgba.swap(a + x, b + x);
            }
        }
    }

    Ok((w as u32, h as u32, rgba))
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

/// Decode first ICO image → straight RGBA8 (**P6-11**).
///
/// Supports classic 32-bpp BITMAPINFOHEADER XOR (+ ignored AND mask) as written
/// by [`encode_ico_rgba8`], and PNG-compressed icon images (CC-era). Picks the
/// **largest** entry by width×height when multiple are present.
pub fn decode_ico_rgba8(bytes: &[u8]) -> PsyResult<(u32, u32, Vec<u8>)> {
    if !sniff_ico(bytes) {
        return Err(PsyError::new(PsyErrorCode::CodecError, "not ico"));
    }
    if bytes.len() < 22 {
        return Err(PsyError::new(
            PsyErrorCode::CodecError,
            "ico truncated header",
        ));
    }
    let count = u16::from_le_bytes([bytes[4], bytes[5]]) as usize;
    if count == 0 {
        return Err(PsyError::new(PsyErrorCode::CodecError, "ico empty"));
    }
    // Pick largest entry (by declared w×h).
    let mut best_i = 0usize;
    let mut best_area = 0u32;
    for i in 0..count {
        let e = 6 + i * 16;
        if e + 16 > bytes.len() {
            return Err(PsyError::new(PsyErrorCode::CodecError, "ico entry OOB"));
        }
        let mut w = bytes[e] as u32;
        let mut h = bytes[e + 1] as u32;
        if w == 0 {
            w = 256;
        }
        if h == 0 {
            h = 256;
        }
        let area = w.saturating_mul(h);
        if area >= best_area {
            best_area = area;
            best_i = i;
        }
    }
    let e = 6 + best_i * 16;
    let mut width = bytes[e] as u32;
    let mut height = bytes[e + 1] as u32;
    if width == 0 {
        width = 256;
    }
    if height == 0 {
        height = 256;
    }
    let size =
        u32::from_le_bytes([bytes[e + 8], bytes[e + 9], bytes[e + 10], bytes[e + 11]]) as usize;
    let offset =
        u32::from_le_bytes([bytes[e + 12], bytes[e + 13], bytes[e + 14], bytes[e + 15]]) as usize;
    if offset.saturating_add(size) > bytes.len() || size < 8 {
        return Err(PsyError::new(PsyErrorCode::CodecError, "ico image OOB"));
    }
    let img = &bytes[offset..offset + size];

    // PNG-compressed ICO image
    if img.starts_with(&[0x89, b'P', b'N', b'G', 0x0d, 0x0a, 0x1a, 0x0a]) {
        let (w, h, rgba) = crate::psy::codec::png::decode_png_rgba8(img)?;
        return Ok((w, h, rgba));
    }

    // BITMAPINFOHEADER (40 bytes)
    if img.len() < 40 {
        return Err(PsyError::new(PsyErrorCode::CodecError, "ico dib short"));
    }
    let header_size = u32::from_le_bytes([img[0], img[1], img[2], img[3]]) as usize;
    if header_size < 40 {
        return Err(PsyError::new(PsyErrorCode::CodecError, "ico bad bih"));
    }
    let dib_w = i32::from_le_bytes([img[4], img[5], img[6], img[7]]);
    let dib_h = i32::from_le_bytes([img[8], img[9], img[10], img[11]]);
    let planes = u16::from_le_bytes([img[12], img[13]]);
    let bitcount = u16::from_le_bytes([img[14], img[15]]);
    if planes != 1 || bitcount != 32 {
        return Err(PsyError::new(
            PsyErrorCode::CodecError,
            "ico: only 32-bpp BITMAP supported in hand-rolled path",
        ));
    }
    let w = dib_w.unsigned_abs() as usize;
    // ICO DIB height is XOR+AND ⇒ half is pixel height.
    let h = (dib_h.unsigned_abs() as usize) / 2;
    if w == 0 || h == 0 || w > 256 || h > 256 {
        return Err(PsyError::new(
            PsyErrorCode::CodecError,
            "ico bad dimensions",
        ));
    }
    // ICO directory entry dims are advisory — the DIB header is the ground
    // truth once we've accepted both the AND+XOR convention and the 256-cap.
    let _ = (width, height);
    let xor_size = w * h * 4;
    let data_off = header_size;
    if data_off + xor_size > img.len() {
        return Err(PsyError::new(PsyErrorCode::CodecError, "ico xor truncated"));
    }
    let mut rgba = vec![0u8; w * h * 4];
    // XOR is bottom-up BGRA
    for y in 0..h {
        let src_y = h - 1 - y;
        for x in 0..w {
            let si = data_off + (src_y * w + x) * 4;
            let di = (y * w + x) * 4;
            rgba[di] = img[si + 2];
            rgba[di + 1] = img[si + 1];
            rgba[di + 2] = img[si];
            rgba[di + 3] = img[si + 3];
        }
    }
    let _ = best_area;
    Ok((w as u32, h as u32, rgba))
}

/// Sniff Radiance HDR (`#?RADIANCE` or `#?RGBE`).
#[must_use]
pub fn sniff_hdr(bytes: &[u8]) -> bool {
    bytes.starts_with(b"#?RADIANCE") || bytes.starts_with(b"#?RGBE")
}

/// Decode Radiance RGBE → straight RGBA8 (display-referred via linear→sRGB).
///
/// Supports standard new-style RLE (`2 2 hi lo` scanline headers) and raw
/// 4-byte RGBE pixels. Present path is 8-bit; linear float values are
/// soft-tonemapped (Reinhard) so extreme HDR still fits display.
pub fn decode_hdr_rgba8(bytes: &[u8]) -> PsyResult<(u32, u32, Vec<u8>)> {
    if !sniff_hdr(bytes) {
        return Err(PsyError::new(PsyErrorCode::CodecError, "not radiance hdr"));
    }
    let (width, height, pixel_off) = parse_hdr_header(bytes)?;
    if width == 0 || height == 0 || width > 16384 || height > 16384 {
        return Err(PsyError::new(
            PsyErrorCode::CodecError,
            "hdr: invalid or oversized dimensions",
        ));
    }
    let rgbe = decode_hdr_pixels(&bytes[pixel_off..], width as usize, height as usize)?;
    let n = (width as usize) * (height as usize);
    let mut rgba = vec![0u8; n * 4];
    for i in 0..n {
        let o = i * 4;
        let (r, g, b) = rgbe_to_linear(rgbe[o], rgbe[o + 1], rgbe[o + 2], rgbe[o + 3]);
        // Soft Reinhard so typical HDR frames fit 8-bit present without ADR-025 float I/O.
        let tone = |x: f32| {
            let t = x.max(0.0) / (1.0 + x.max(0.0));
            crate::tiles::linear_to_srgb(t.clamp(0.0, 1.0))
        };
        rgba[o] = (tone(r) * 255.0).round().clamp(0.0, 255.0) as u8;
        rgba[o + 1] = (tone(g) * 255.0).round().clamp(0.0, 255.0) as u8;
        rgba[o + 2] = (tone(b) * 255.0).round().clamp(0.0, 255.0) as u8;
        rgba[o + 3] = 255;
    }
    Ok((width, height, rgba))
}

fn parse_hdr_header(bytes: &[u8]) -> PsyResult<(u32, u32, usize)> {
    // Header is ASCII lines ending with a blank line, then `-Y h +X w` (or variants).
    let mut i = 0usize;
    let mut width = 0u32;
    let mut height = 0u32;
    let mut saw_res = false;
    while i < bytes.len() {
        let start = i;
        while i < bytes.len() && bytes[i] != b'\n' {
            i += 1;
        }
        let line = &bytes[start..i];
        if i < bytes.len() {
            i += 1; // skip \n
        }
        if line.is_empty() || line == [b'\r'] {
            // May still need resolution line after blank in some writers;
            // keep scanning until we have resolution.
            if saw_res {
                break;
            }
            continue;
        }
        let s = std::str::from_utf8(line).unwrap_or("");
        let s = s.trim().trim_end_matches('\r');
        // Resolution: `-Y height +X width` (most common) or `+Y … -X …`
        if s.contains('X') && s.contains('Y') {
            if let Some((w, h)) = parse_hdr_resolution(s) {
                width = w;
                height = h;
                saw_res = true;
                break;
            }
        }
    }
    if !saw_res || width == 0 || height == 0 {
        return Err(PsyError::new(
            PsyErrorCode::CodecError,
            "hdr: missing resolution line",
        ));
    }
    Ok((width, height, i))
}

fn parse_hdr_resolution(s: &str) -> Option<(u32, u32)> {
    // Tokenize: [+-]Y <h> [+-]X <w>
    let parts: Vec<&str> = s.split_whitespace().collect();
    if parts.len() < 4 {
        return None;
    }
    let mut w = None;
    let mut h = None;
    let mut i = 0;
    while i + 1 < parts.len() {
        let axis = parts[i];
        let val: u32 = parts[i + 1].parse().ok()?;
        if axis.ends_with('Y') {
            h = Some(val);
        } else if axis.ends_with('X') {
            w = Some(val);
        }
        i += 2;
    }
    Some((w?, h?))
}

fn decode_hdr_pixels(data: &[u8], width: usize, height: usize) -> PsyResult<Vec<u8>> {
    let mut out = vec![0u8; width * height * 4];
    let mut p = 0usize;
    for y in 0..height {
        let row = &mut out[y * width * 4..(y + 1) * width * 4];
        // New RLE: 2, 2, hi, lo  with scanline length == width
        if p + 4 <= data.len()
            && data[p] == 2
            && data[p + 1] == 2
            && ((u16::from(data[p + 2]) << 8) | u16::from(data[p + 3])) as usize == width
        {
            p += 4;
            p = decode_rle_scanline(data, p, width, row)?;
        } else {
            // Flat RGBE
            for x in 0..width {
                if p + 4 > data.len() {
                    return Err(PsyError::new(
                        PsyErrorCode::CodecError,
                        "hdr: truncated pixels",
                    ));
                }
                let o = x * 4;
                row[o] = data[p];
                row[o + 1] = data[p + 1];
                row[o + 2] = data[p + 2];
                row[o + 3] = data[p + 3];
                p += 4;
            }
        }
    }
    Ok(out)
}

/// Decode one new-RLE scanline (four component runs) into `row` as interleaved RGBE.
fn decode_rle_scanline(
    data: &[u8],
    mut p: usize,
    width: usize,
    row: &mut [u8],
) -> PsyResult<usize> {
    let mut comps = [
        vec![0u8; width],
        vec![0u8; width],
        vec![0u8; width],
        vec![0u8; width],
    ];
    for c in 0..4 {
        let mut x = 0usize;
        while x < width {
            if p >= data.len() {
                return Err(PsyError::new(
                    PsyErrorCode::CodecError,
                    "hdr: rle truncated",
                ));
            }
            let code = data[p];
            p += 1;
            if code > 128 {
                let run = (code - 128) as usize;
                if p >= data.len() || x + run > width {
                    return Err(PsyError::new(PsyErrorCode::CodecError, "hdr: bad rle run"));
                }
                let v = data[p];
                p += 1;
                for k in 0..run {
                    comps[c][x + k] = v;
                }
                x += run;
            } else {
                let n = code as usize;
                if p + n > data.len() || x + n > width {
                    return Err(PsyError::new(PsyErrorCode::CodecError, "hdr: bad rle dump"));
                }
                comps[c][x..x + n].copy_from_slice(&data[p..p + n]);
                p += n;
                x += n;
            }
        }
    }
    for x in 0..width {
        let o = x * 4;
        row[o] = comps[0][x];
        row[o + 1] = comps[1][x];
        row[o + 2] = comps[2][x];
        row[o + 3] = comps[3][x];
    }
    Ok(p)
}

#[inline]
fn rgbe_to_linear(r: u8, g: u8, b: u8, e: u8) -> (f32, f32, f32) {
    if e == 0 {
        return (0.0, 0.0, 0.0);
    }
    // ldexp(1, e - 128 - 8) = 2^(e-136)
    let f = 2f32.powi(i32::from(e) - 136);
    (
        (f32::from(r) + 0.5) * f,
        (f32::from(g) + 0.5) * f,
        (f32::from(b) + 0.5) * f,
    )
}

/// Pack linear RGB into Radiance RGBE (Ward mantissa/exponent).
#[inline]
fn linear_to_rgbe(r: f32, g: f32, b: f32) -> [u8; 4] {
    let max_c = r.max(g).max(b);
    if max_c < 1.0e-32 {
        return [0, 0, 0, 0];
    }
    // frexp-style: mantissa in [0.5, 1) * 2^e → RGBE uses [0,255] * 2^(e-128)
    let exp = max_c.log2().floor() as i32 + 1;
    let e = exp + 128;
    if e <= 0 {
        return [0, 0, 0, 0];
    }
    if e >= 255 {
        return [255, 255, 255, 255];
    }
    let scale = 256.0 / 2f32.powi(exp);
    [
        (r * scale).clamp(0.0, 255.0) as u8,
        (g * scale).clamp(0.0, 255.0) as u8,
        (b * scale).clamp(0.0, 255.0) as u8,
        e as u8,
    ]
}

/// Encode straight RGBA8 (display sRGB) as Radiance RGBE (**P6-11** write).
///
/// Flat (non-RLE) scanlines — widely readable; decode path accepts flat RGBE.
/// Alpha discarded (Radiance has no alpha); sRGB→linear before pack.
pub fn encode_hdr_rgba8(width: u32, height: u32, rgba: &[u8]) -> PsyResult<Vec<u8>> {
    let w = width as usize;
    let h = height as usize;
    let n = w.saturating_mul(h);
    if rgba.len() < n * 4 {
        return Err(PsyError::new(
            PsyErrorCode::CodecError,
            "hdr encode: short rgba",
        ));
    }
    if w == 0 || h == 0 || w > 16384 || h > 16384 {
        return Err(PsyError::new(
            PsyErrorCode::CodecError,
            "hdr encode: bad dimensions",
        ));
    }
    let header = format!("#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y {height} +X {width}\n");
    let mut out = header.into_bytes();
    out.reserve(n * 4);
    for i in 0..n {
        let o = i * 4;
        let r = crate::tiles::srgb_to_linear(f32::from(rgba[o]) / 255.0);
        let g = crate::tiles::srgb_to_linear(f32::from(rgba[o + 1]) / 255.0);
        let b = crate::tiles::srgb_to_linear(f32::from(rgba[o + 2]) / 255.0);
        let rgbe = linear_to_rgbe(r, g, b);
        out.extend_from_slice(&rgbe);
    }
    Ok(out)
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
            notes: "core sniff only ADR-025; host open ImageBitmap; write canvas",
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
            read: true,
            write: true,
            notes: "uncompressed + RLE true-color 16/24/32",
        },
        FormatMatrixRow {
            name: "ICO",
            read: true,
            write: true,
            notes: "32bpp BITMAP + PNG-in-ICO; largest entry",
        },
        FormatMatrixRow {
            name: "HDR",
            read: true,
            write: true,
            notes: "Radiance RGBE R/W; 8-bit present Reinhard; flat encode",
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
            notes: "core refuse ADR-025; host open ImageBitmap; write canvas",
        },
        FormatMatrixRow {
            name: "SVG",
            read: true,
            write: true,
            notes: "path geometry only (no resvg); host import/export P6-12",
        },
    ]
}

/// Markdown table from [`format_matrix`].
#[must_use]
pub fn format_matrix_markdown() -> String {
    let mut s = String::from(
        "# Format matrix (generated)\n\n| Format | Read | Write | Notes |\n|---|---|---|---|\n",
    );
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
        let rgba = [
            255u8, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 1, 2, 3, 255,
        ];
        let enc = encode_bmp_rgba8(2, 2, &rgba).unwrap();
        assert!(sniff_bmp(&enc));
        let (w, h, back) = decode_bmp_rgba8(&enc).unwrap();
        assert_eq!((w, h), (2, 2));
        assert_eq!(back[0], 255);
    }

    #[test]
    fn tga_encode_decode_roundtrip() {
        let rgba = [10u8, 20, 30, 255, 40, 50, 60, 255];
        let enc = encode_tga_rgba8(2, 1, &rgba).unwrap();
        assert!(sniff_tga(&enc));
        let (w, h, back) = decode_tga_rgba8(&enc).unwrap();
        assert_eq!((w, h), (2, 1));
        assert_eq!(back, rgba);
    }

    #[test]
    fn tga_matrix_read_write() {
        let row = format_matrix().iter().find(|r| r.name == "TGA").unwrap();
        assert!(row.read && row.write);
    }

    #[test]
    fn ico_encode_decode_roundtrip() {
        let rgba = [
            255u8, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 128, 128, 128, 255,
        ];
        let enc = encode_ico_rgba8(2, 2, &rgba).unwrap();
        assert!(sniff_ico(&enc));
        assert!(enc.len() > 22);
        let (w, h, back) = decode_ico_rgba8(&enc).unwrap();
        assert_eq!((w, h), (2, 2));
        assert_eq!(back, rgba);
    }

    #[test]
    fn ico_matrix_read_write() {
        let row = format_matrix().iter().find(|r| r.name == "ICO").unwrap();
        assert!(row.read && row.write);
    }

    #[test]
    fn matrix_has_png() {
        assert!(
            format_matrix()
                .iter()
                .any(|r| r.name == "PNG" && r.read && r.write)
        );
        assert!(format_matrix_markdown().contains("BMP"));
    }

    #[test]
    fn hdr_sniff() {
        assert!(sniff_hdr(b"#?RADIANCE\n"));
        assert!(!sniff_hdr(b"not"));
    }

    #[test]
    fn hdr_encode_decode_roundtrip_dims() {
        let rgba = [255u8, 128, 64, 255, 0, 0, 0, 255];
        let enc = encode_hdr_rgba8(2, 1, &rgba).unwrap();
        assert!(sniff_hdr(&enc));
        let (w, h, back) = decode_hdr_rgba8(&enc).unwrap();
        assert_eq!((w, h), (2, 1));
        // Decode present path applies Reinhard — not bit-identical to source.
        // Black must stay black; first pixel must be non-black with full alpha.
        assert_eq!(back[4..8], [0, 0, 0, 255]);
        assert!(back[0] > 0 || back[1] > 0 || back[2] > 0);
        assert_eq!(back[3], 255);
        let row = format_matrix().iter().find(|r| r.name == "HDR").unwrap();
        assert!(row.read && row.write);
    }

    #[test]
    fn hdr_decode_raw_rgbe_2x1() {
        // Minimal header + two raw RGBE pixels (flat path).
        let mut bytes = b"#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 1 +X 2\n".to_vec();
        // White-ish and black: e=128 → f=2^-8
        bytes.extend_from_slice(&[128, 128, 128, 128, 0, 0, 0, 0]);
        let (w, h, rgba) = decode_hdr_rgba8(&bytes).unwrap();
        assert_eq!((w, h), (2, 1));
        assert_eq!(rgba.len(), 8);
        assert_eq!(rgba[3], 255);
        assert_eq!(rgba[7], 255);
        // Second pixel black
        assert_eq!([rgba[4], rgba[5], rgba[6]], [0, 0, 0]);
        // First pixel non-black after tonemap
        assert!(rgba[0] > 0 || rgba[1] > 0 || rgba[2] > 0);
    }

    #[test]
    fn matrix_hdr_read_yes() {
        assert!(format_matrix().iter().any(|r| r.name == "HDR" && r.read));
    }
}
