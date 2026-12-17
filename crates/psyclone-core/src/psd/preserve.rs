//! `OpaqueBlock` + attachment points — **P4-01**, `07` section 1.4 rule P1.a.
//!
//! Unknown PSD data is retained byte-exactly for round-trip. Never invent content.

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]

use serde::{Deserialize, Serialize};

/// Where an opaque block is attached.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum OpaqueAttachment {
    Document,
    Layer,
    Descriptor,
    Text,
}

/// One unmodelled PSD fragment preserved for rewrite.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OpaqueBlock {
    /// Signature (`8BIM` / `8B64`).
    pub signature: String,
    /// Four-char (or longer) key.
    pub key: String,
    /// Original order among siblings.
    pub ordinal: u32,
    /// True when length used 8-byte form (PSB / large).
    pub large_length: bool,
    /// Raw payload bytes (not including key/sig/length headers unless noted).
    pub data: Vec<u8>,
    pub attachment: OpaqueAttachment,
    /// Optional layer id / descriptor path for reattachment.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub owner_id: Option<String>,
}

impl OpaqueBlock {
    #[must_use]
    pub fn new(
        signature: impl Into<String>,
        key: impl Into<String>,
        ordinal: u32,
        data: Vec<u8>,
        attachment: OpaqueAttachment,
    ) -> Self {
        Self {
            signature: signature.into(),
            key: key.into(),
            ordinal,
            large_length: data.len() > u32::MAX as usize,
            data,
            attachment,
            owner_id: None,
        }
    }

    #[must_use]
    pub fn with_owner(mut self, id: impl Into<String>) -> Self {
        self.owner_id = Some(id.into());
        self
    }

    #[must_use]
    pub fn byte_len(&self) -> usize {
        self.data.len()
    }
}

/// Bag of preserved blocks, ordered by ordinal within attachment class.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct PreserveBag {
    pub blocks: Vec<OpaqueBlock>,
}

impl PreserveBag {
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    pub fn push(&mut self, block: OpaqueBlock) {
        self.blocks.push(block);
    }

    /// Blocks for one attachment site, sorted by ordinal.
    #[must_use]
    pub fn for_attachment(&self, site: OpaqueAttachment) -> Vec<&OpaqueBlock> {
        let mut v: Vec<_> = self
            .blocks
            .iter()
            .filter(|b| b.attachment == site)
            .collect();
        v.sort_by_key(|b| b.ordinal);
        v
    }

    /// Blocks for a layer owner.
    #[must_use]
    pub fn for_layer(&self, layer_id: &str) -> Vec<&OpaqueBlock> {
        let mut v: Vec<_> = self
            .blocks
            .iter()
            .filter(|b| {
                b.attachment == OpaqueAttachment::Layer && b.owner_id.as_deref() == Some(layer_id)
            })
            .collect();
        v.sort_by_key(|b| b.ordinal);
        v
    }

    #[must_use]
    pub fn len(&self) -> usize {
        self.blocks.len()
    }

    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.blocks.is_empty()
    }

    /// Write order: modelled keys first (caller supplies), then OpaqueBlocks by ordinal.
    #[must_use]
    pub fn opaque_in_write_order(&self) -> Vec<&OpaqueBlock> {
        let mut v: Vec<_> = self.blocks.iter().collect();
        v.sort_by(|a, b| {
            a.attachment
                .cmp(&b.attachment)
                .then_with(|| a.ordinal.cmp(&b.ordinal))
                .then_with(|| a.key.cmp(&b.key))
        });
        v
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used)]
mod tests {
    use super::*;

    #[test]
    fn ordinal_order() {
        let mut bag = PreserveBag::new();
        bag.push(OpaqueBlock::new(
            "8BIM",
            "zzzz",
            2,
            vec![1],
            OpaqueAttachment::Document,
        ));
        bag.push(OpaqueBlock::new(
            "8BIM",
            "aaaa",
            0,
            vec![2],
            OpaqueAttachment::Document,
        ));
        let ordered = bag.for_attachment(OpaqueAttachment::Document);
        assert_eq!(ordered[0].key, "aaaa");
        assert_eq!(ordered[1].key, "zzzz");
    }

    #[test]
    fn layer_owner() {
        let b =
            OpaqueBlock::new("8BIM", "lfx2", 0, vec![9], OpaqueAttachment::Layer).with_owner("L1");
        let mut bag = PreserveBag::new();
        bag.push(b);
        assert_eq!(bag.for_layer("L1").len(), 1);
        assert!(bag.for_layer("L2").is_empty());
    }

    #[test]
    fn byte_exact_payload_survives_clone() {
        let payload = vec![0u8, 1, 2, 255, 0x8B, 0x64];
        let b = OpaqueBlock::new(
            "8B64",
            "CAI ",
            7,
            payload.clone(),
            OpaqueAttachment::Document,
        );
        assert_eq!(b.signature, "8B64");
        assert_eq!(b.data, payload);
        assert_eq!(b.ordinal, 7);
        assert_eq!(b.byte_len(), payload.len());
    }

    #[test]
    fn write_order_stable_across_attachments() {
        let mut bag = PreserveBag::new();
        bag.push(OpaqueBlock::new(
            "8BIM",
            "zzzz",
            1,
            vec![1],
            OpaqueAttachment::Layer,
        ));
        bag.push(OpaqueBlock::new(
            "8BIM",
            "aaaa",
            0,
            vec![2],
            OpaqueAttachment::Document,
        ));
        bag.push(OpaqueBlock::new(
            "8BIM",
            "mmmm",
            0,
            vec![3],
            OpaqueAttachment::Layer,
        ));
        let ordered = bag.opaque_in_write_order();
        // Document before Layer by attachment Ord
        assert_eq!(ordered[0].attachment, OpaqueAttachment::Document);
        assert_eq!(ordered[1].key, "mmmm");
        assert_eq!(ordered[2].key, "zzzz");
    }

    #[test]
    fn empty_payload_allowed() {
        let b = OpaqueBlock::new("8BIM", "empty", 0, vec![], OpaqueAttachment::Text);
        assert_eq!(b.byte_len(), 0);
        assert!(!b.large_length);
    }

    #[test]
    fn serde_roundtrip_identity() {
        let mut bag = PreserveBag::new();
        bag.push(
            OpaqueBlock::new(
                "8B64",
                "big ",
                3,
                vec![9, 8, 7],
                OpaqueAttachment::Descriptor,
            )
            .with_owner("path/0"),
        );
        let json = serde_json::to_string(&bag).unwrap();
        let back: PreserveBag = serde_json::from_str(&json).unwrap();
        assert_eq!(back, bag);
        assert_eq!(back.blocks[0].data, vec![9, 8, 7]);
        assert_eq!(back.blocks[0].signature, "8B64");
    }
}
