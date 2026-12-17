//! The `.psy` native container and codecs — component **C39** (`03` §4).

#![allow(missing_docs)]

pub mod attach;
pub mod codec;
pub mod format;
pub mod migrate;
pub mod paint_export;
pub mod preflight;
pub mod xmp;
pub mod zip;

pub use attach::{PSD_ATTACH_PREFIX, attach_preserve_bag, count_psd_attachments};
pub use codec::{CodecFormat, CodecHub, DecodedImage, decode_auto, sniff};
pub use format::{
    PSY_MANIFEST_VERSION, PsyArchive, PsyManifest, content_hash, manifest_from_document,
    manifest_json, parse_manifest,
};
pub use migrate::{migrate_manifest, preserve_unknown};
pub use paint_export::{import_paint_workspace, package_paint_workspace};
pub use preflight::{PreflightReport, project_working_set, refuse_if_over_budget};
pub use xmp::{XmpDocumented, XmpPacket, apply_documented, parse_xmp_packet};
pub use zip::{list_zip_names, package_psy, put_tile_blob, read_zip_entry, write_zip_store};
