//! Minimal ZIP (STORE only) writer/reader for `.psy` — **P2-33 depth**.
//! No third-party zip crate (ADR-025). Deflate deferred.

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]
#![allow(clippy::needless_range_loop)]

use std::collections::BTreeMap;

use psyclone_protocol::{PsyError, PsyErrorCode, PsyResult};

use super::format::{PsyArchive, content_hash};

/// CRC-32 (ISO 3309 / ZIP).
#[must_use]
pub fn crc32(data: &[u8]) -> u32 {
    let mut c: u32 = 0xffff_ffff;
    for &b in data {
        c ^= u32::from(b);
        for _ in 0..8 {
            let mask = (c & 1).wrapping_neg();
            c = (c >> 1) ^ (0xedb8_8320 & mask);
        }
    }
    !c
}

fn u16_le(n: u16) -> [u8; 2] {
    n.to_le_bytes()
}
fn u32_le(n: u32) -> [u8; 4] {
    n.to_le_bytes()
}

/// Write a ZIP archive with STORE compression for each entry.
pub fn write_zip_store(files: &BTreeMap<String, Vec<u8>>) -> Vec<u8> {
    let mut local = Vec::new();
    let mut central = Vec::new();
    let mut offsets: Vec<u32> = Vec::new();

    for (name, data) in files {
        let name_bytes = name.as_bytes();
        let crc = crc32(data);
        let off = local.len() as u32;
        offsets.push(off);

        // Local file header
        local.extend_from_slice(&u32_le(0x0403_4b50));
        local.extend_from_slice(&u16_le(20)); // version needed
        local.extend_from_slice(&u16_le(0)); // flags
        local.extend_from_slice(&u16_le(0)); // method STORE
        local.extend_from_slice(&u16_le(0)); // time
        local.extend_from_slice(&u16_le(0)); // date
        local.extend_from_slice(&u32_le(crc));
        local.extend_from_slice(&u32_le(data.len() as u32));
        local.extend_from_slice(&u32_le(data.len() as u32));
        local.extend_from_slice(&u16_le(name_bytes.len() as u16));
        local.extend_from_slice(&u16_le(0)); // extra
        local.extend_from_slice(name_bytes);
        local.extend_from_slice(data);

        // Central directory header
        central.extend_from_slice(&u32_le(0x0201_4b50));
        central.extend_from_slice(&u16_le(20));
        central.extend_from_slice(&u16_le(20));
        central.extend_from_slice(&u16_le(0));
        central.extend_from_slice(&u16_le(0));
        central.extend_from_slice(&u16_le(0));
        central.extend_from_slice(&u16_le(0));
        central.extend_from_slice(&u32_le(crc));
        central.extend_from_slice(&u32_le(data.len() as u32));
        central.extend_from_slice(&u32_le(data.len() as u32));
        central.extend_from_slice(&u16_le(name_bytes.len() as u16));
        central.extend_from_slice(&u16_le(0));
        central.extend_from_slice(&u16_le(0));
        central.extend_from_slice(&u16_le(0));
        central.extend_from_slice(&u16_le(0));
        central.extend_from_slice(&u32_le(0));
        central.extend_from_slice(&u32_le(off));
        central.extend_from_slice(name_bytes);
    }

    let central_off = local.len() as u32;
    let central_len = central.len() as u32;
    let mut out = local;
    out.extend_from_slice(&central);
    // End of central directory
    out.extend_from_slice(&u32_le(0x0605_4b50));
    out.extend_from_slice(&u16_le(0));
    out.extend_from_slice(&u16_le(0));
    out.extend_from_slice(&u16_le(files.len() as u16));
    out.extend_from_slice(&u16_le(files.len() as u16));
    out.extend_from_slice(&u32_le(central_len));
    out.extend_from_slice(&u32_le(central_off));
    out.extend_from_slice(&u16_le(0));
    out
}

/// List entry names in a STORE-only zip (best-effort; skips unsupported methods).
pub fn list_zip_names(bytes: &[u8]) -> PsyResult<Vec<String>> {
    let mut names = Vec::new();
    let mut i = 0usize;
    while i + 30 <= bytes.len() {
        if bytes[i..i + 4] != [0x50, 0x4b, 0x03, 0x04] {
            break;
        }
        let method = u16::from_le_bytes([bytes[i + 8], bytes[i + 9]]);
        let comp = u32::from_le_bytes([bytes[i + 18], bytes[i + 19], bytes[i + 20], bytes[i + 21]])
            as usize;
        let name_len = u16::from_le_bytes([bytes[i + 26], bytes[i + 27]]) as usize;
        let extra = u16::from_le_bytes([bytes[i + 28], bytes[i + 29]]) as usize;
        let name_start = i + 30;
        let name_end = name_start + name_len;
        if name_end > bytes.len() {
            return Err(PsyError::new(
                PsyErrorCode::CodecError,
                "zip name truncated",
            ));
        }
        if method == 0 {
            let n = String::from_utf8_lossy(&bytes[name_start..name_end]).into_owned();
            names.push(n);
        }
        i = name_end + extra + comp;
    }
    Ok(names)
}

/// Read one STORE entry by name.
pub fn read_zip_entry(bytes: &[u8], want: &str) -> PsyResult<Vec<u8>> {
    let mut i = 0usize;
    while i + 30 <= bytes.len() {
        if bytes[i..i + 4] != [0x50, 0x4b, 0x03, 0x04] {
            break;
        }
        let method = u16::from_le_bytes([bytes[i + 8], bytes[i + 9]]);
        let comp = u32::from_le_bytes([bytes[i + 18], bytes[i + 19], bytes[i + 20], bytes[i + 21]])
            as usize;
        let name_len = u16::from_le_bytes([bytes[i + 26], bytes[i + 27]]) as usize;
        let extra = u16::from_le_bytes([bytes[i + 28], bytes[i + 29]]) as usize;
        let name_start = i + 30;
        let name_end = name_start + name_len;
        if name_end + extra + comp > bytes.len() {
            return Err(PsyError::new(
                PsyErrorCode::CodecError,
                "zip entry truncated",
            ));
        }
        let name = std::str::from_utf8(&bytes[name_start..name_end])
            .map_err(|_| PsyError::new(PsyErrorCode::CodecError, "zip name not utf8"))?;
        let data_start = name_end + extra;
        if name == want {
            if method != 0 {
                return Err(PsyError::new(
                    PsyErrorCode::UnsupportedFeature,
                    "deflated zip entry not supported in scaffold",
                ));
            }
            return Ok(bytes[data_start..data_start + comp].to_vec());
        }
        i = data_start + comp;
    }
    Err(PsyError::new(PsyErrorCode::CodecError, "zip entry missing"))
}

/// Package an in-memory [`PsyArchive`] as a `.psy` ZIP.
pub fn package_psy(archive: &PsyArchive) -> PsyResult<Vec<u8>> {
    let mut files = BTreeMap::new();
    let manifest = archive
        .manifest
        .as_ref()
        .ok_or_else(|| PsyError::new(PsyErrorCode::InvariantViolation, "manifest required"))?;
    let man_json = serde_json::to_vec_pretty(manifest)
        .map_err(|e| PsyError::new(PsyErrorCode::CodecError, e.to_string()))?;
    files.insert("manifest.json".into(), man_json);
    for (path, blob) in &archive.blobs {
        files.insert(path.clone(), blob.clone());
    }
    Ok(write_zip_store(&files))
}

/// Add a tile blob under `tiles/<hash>.bin` and record the hash.
pub fn put_tile_blob(archive: &mut PsyArchive, rgba_or_raw: &[u8]) -> String {
    let h = content_hash(rgba_or_raw);
    let path = format!("tiles/{h}.bin");
    archive.blobs.insert(path, rgba_or_raw.to_vec());
    h
}

#[cfg(test)]
#[allow(clippy::unwrap_used)]
mod tests {
    use super::*;
    use crate::psy::format::{PSY_MANIFEST_VERSION, PsyArchive, PsyManifest};
    use psyclone_protocol::DocRect;

    #[test]
    fn zip_roundtrip_names() {
        let mut files = BTreeMap::new();
        files.insert("a.txt".into(), b"hello".to_vec());
        files.insert("b/c.bin".into(), vec![1, 2, 3]);
        let z = write_zip_store(&files);
        let names = list_zip_names(&z).unwrap();
        assert!(names.iter().any(|n| n == "a.txt"));
        assert_eq!(read_zip_entry(&z, "a.txt").unwrap(), b"hello");
    }

    #[test]
    fn package_psy_has_manifest() {
        let mut arch = PsyArchive {
            manifest: Some(PsyManifest {
                format_version: PSY_MANIFEST_VERSION,
                document_id: "d".into(),
                revision: 1,
                canvas: DocRect {
                    x: 0,
                    y: 0,
                    width: 10,
                    height: 10,
                },
                color_mode: "Rgb".into(),
                bit_depth: 8,
                color_space: "Srgb".into(),
                title: "t".into(),
                resolution_ppi: 72.0,
                layers: vec![],
                stores: vec![],
            }),
            blobs: Default::default(),
        };
        let h = put_tile_blob(&mut arch, &[0, 1, 2, 3]);
        assert_eq!(h.len(), 16);
        let z = package_psy(&arch).unwrap();
        let man = read_zip_entry(&z, "manifest.json").unwrap();
        assert!(std::str::from_utf8(&man).unwrap().contains("formatVersion"));
    }
}
