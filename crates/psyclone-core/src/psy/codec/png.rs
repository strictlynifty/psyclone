//! PNG codec — **P1-31**, `07` §8. Uses workspace `png` 0.18.

use std::io::Cursor;

use psyclone_protocol::{PsyError, PsyErrorCode, PsyResult};

/// Encode straight RGBA8 as PNG.
pub fn encode_png_rgba8(width: u32, height: u32, rgba: &[u8]) -> PsyResult<Vec<u8>> {
    let expected = (width as usize).saturating_mul(height as usize).saturating_mul(4);
    if rgba.len() != expected {
        return Err(PsyError::new(
            PsyErrorCode::CodecError,
            "RGBA byte length does not match width*height*4",
        ));
    }
    let mut out = Vec::new();
    {
        let mut encoder = png::Encoder::new(&mut out, width, height);
        encoder.set_color(png::ColorType::Rgba);
        encoder.set_depth(png::BitDepth::Eight);
        let mut writer = encoder.write_header().map_err(|e| {
            PsyError::new(PsyErrorCode::CodecError, format!("png header: {e}"))
        })?;
        writer.write_image_data(rgba).map_err(|e| {
            PsyError::new(PsyErrorCode::CodecError, format!("png write: {e}"))
        })?;
    }
    Ok(out)
}

/// Decode PNG to straight RGBA8 (expands gray/rgb as needed).
pub fn decode_png_rgba8(bytes: &[u8]) -> PsyResult<(u32, u32, Vec<u8>)> {
    let decoder = png::Decoder::new(Cursor::new(bytes));
    let mut reader = decoder.read_info().map_err(|e| {
        PsyError::new(PsyErrorCode::CodecError, format!("png read_info: {e}"))
    })?;
    let buf_size = reader.output_buffer_size().ok_or_else(|| {
        PsyError::new(PsyErrorCode::CodecError, "png output buffer size unknown")
    })?;
    let mut buf = vec![0u8; buf_size];
    let info = reader.next_frame(&mut buf).map_err(|e| {
        PsyError::new(PsyErrorCode::CodecError, format!("png frame: {e}"))
    })?;
    let w = info.width;
    let h = info.height;
    let rgba = match info.color_type {
        png::ColorType::Rgba => buf[..info.buffer_size()].to_vec(),
        png::ColorType::Rgb => {
            let n = (w as usize) * (h as usize);
            let mut out = vec![0u8; n * 4];
            for i in 0..n {
                out[i * 4] = buf[i * 3];
                out[i * 4 + 1] = buf[i * 3 + 1];
                out[i * 4 + 2] = buf[i * 3 + 2];
                out[i * 4 + 3] = 255;
            }
            out
        }
        png::ColorType::Grayscale => {
            let n = (w as usize) * (h as usize);
            let mut out = vec![0u8; n * 4];
            for i in 0..n {
                let v = buf[i];
                out[i * 4] = v;
                out[i * 4 + 1] = v;
                out[i * 4 + 2] = v;
                out[i * 4 + 3] = 255;
            }
            out
        }
        png::ColorType::GrayscaleAlpha => {
            let n = (w as usize) * (h as usize);
            let mut out = vec![0u8; n * 4];
            for i in 0..n {
                let v = buf[i * 2];
                out[i * 4] = v;
                out[i * 4 + 1] = v;
                out[i * 4 + 2] = v;
                out[i * 4 + 3] = buf[i * 2 + 1];
            }
            out
        }
        other => {
            return Err(PsyError::new(
                PsyErrorCode::UnsupportedFeature,
                format!("png color type not supported: {other:?}"),
            ));
        }
    };
    Ok((w, h, rgba))
}