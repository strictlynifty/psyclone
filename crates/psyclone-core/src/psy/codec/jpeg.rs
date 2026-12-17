//! JPEG sniff — **P1-31** partial. Full decode awaits `zune-jpeg` (not in workspace).

/// Basic SOI / dimensions probe without a full decoder.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct JpegInfo {
    pub width: u32,
    pub height: u32,
}

/// True when buffer starts with JPEG SOI.
#[must_use]
pub fn sniff_jpeg(bytes: &[u8]) -> bool {
    bytes.first() == Some(&0xFF) && bytes.get(1) == Some(&0xD8) && bytes.get(2) == Some(&0xFF)
}
