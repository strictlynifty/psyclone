//! `.psy` attachments for preserved PSD blocks — **P4-05**, `07` section 1.4 P1.e.
//!
//! Preserved blocks live under `attachments/psd/` so psy↔psd is as lossless as psd↔psd.

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]

use crate::psd::preserve::PreserveBag;
use crate::psy::format::PsyArchive;

/// Path prefix inside the archive.
pub const PSD_ATTACH_PREFIX: &str = "attachments/psd/";

/// Serialise a preserve bag into archive blobs (one file per block).
pub fn attach_preserve_bag(archive: &mut PsyArchive, bag: &PreserveBag) {
    for (i, block) in bag.opaque_in_write_order().into_iter().enumerate() {
        let owner = block.owner_id.as_deref().unwrap_or("_doc");
        let path = format!(
            "{PSD_ATTACH_PREFIX}{}_{:04}_{}.bin",
            owner,
            block.ordinal,
            sanitize_key(&block.key)
        );
        // Header: sig(4) + key(4 padded) + ordinal u32 + payload
        let mut bytes = Vec::with_capacity(12 + block.data.len());
        let sig = (block.signature.clone() + "    ").into_bytes();
        bytes.extend_from_slice(&sig[..4.min(sig.len())]);
        while bytes.len() < 4 {
            bytes.push(b' ');
        }
        let key = (block.key.clone() + "    ").into_bytes();
        bytes.extend_from_slice(&key[..4.min(key.len())]);
        while bytes.len() < 8 {
            bytes.push(b' ');
        }
        bytes.extend_from_slice(&block.ordinal.to_le_bytes());
        bytes.extend_from_slice(&block.data);
        let _ = i;
        archive.blobs.insert(path, bytes);
    }
}

fn sanitize_key(k: &str) -> String {
    k.chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '_' })
        .collect()
}

/// Count attachment entries in an archive.
#[must_use]
pub fn count_psd_attachments(archive: &PsyArchive) -> usize {
    archive
        .blobs
        .keys()
        .filter(|k| k.starts_with(PSD_ATTACH_PREFIX))
        .count()
}

#[cfg(test)]
#[allow(clippy::unwrap_used)]
mod tests {
    use super::*;
    use crate::psd::preserve::{OpaqueAttachment, OpaqueBlock};

    #[test]
    fn attaches_blocks() {
        let mut arch = PsyArchive::default();
        let mut bag = PreserveBag::new();
        bag.push(OpaqueBlock::new(
            "8BIM",
            "abcd",
            0,
            vec![1, 2, 3],
            OpaqueAttachment::Document,
        ));
        attach_preserve_bag(&mut arch, &bag);
        assert_eq!(count_psd_attachments(&arch), 1);
    }
}
