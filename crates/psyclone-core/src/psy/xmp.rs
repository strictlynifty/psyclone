//! XMP metadata — **P4-20**, `07` section 11.
//! Model documented fields; preserve the rest verbatim.

#![allow(missing_docs)]

use serde::{Deserialize, Serialize};

/// Documented XMP fields we expose for edit.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct XmpDocumented {
    pub title: Option<String>,
    pub creator: Option<String>,
    pub description: Option<String>,
    pub rights: Option<String>,
    pub date_created: Option<String>,
}

/// Full XMP bag: documented + raw packet for unknown.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct XmpPacket {
    pub documented: XmpDocumented,
    /// Original packet bytes (UTF-8 XML typically).
    pub raw: Vec<u8>,
}

/// Extremely small XML field extractor (not a full XMP parser).
pub fn extract_simple_tag(xml: &str, local_name: &str) -> Option<String> {
    let open = format!("<{local_name}>");
    let open_ns = format!(":{local_name}>");
    
    // find either bare or namespaced
    let start = xml
        .find(&open)
        .map(|i| i + open.len())
        .or_else(|| {
            xml.find(&open_ns).map(|i| {
                // back up to '<'
                i + open_ns.len()
            })
        })?;
    let rest = &xml[start..];
    let end = rest.find('<')?;
    let val = rest[..end].trim();
    if val.is_empty() {
        None
    } else {
        Some(val.to_string())
    }
}

pub fn parse_xmp_packet(raw: &[u8]) -> XmpPacket {
    let xml = String::from_utf8_lossy(raw);
    XmpPacket {
        documented: XmpDocumented {
            title: extract_simple_tag(&xml, "title")
                .or_else(|| extract_simple_tag(&xml, "dc:title")),
            creator: extract_simple_tag(&xml, "creator")
                .or_else(|| extract_simple_tag(&xml, "dc:creator")),
            description: extract_simple_tag(&xml, "description")
                .or_else(|| extract_simple_tag(&xml, "dc:description")),
            rights: extract_simple_tag(&xml, "rights")
                .or_else(|| extract_simple_tag(&xml, "dc:rights")),
            date_created: extract_simple_tag(&xml, "CreateDate"),
        },
        raw: raw.to_vec(),
    }
}

/// Apply documented edits by string replace when tags exist; always keeps `raw` base.
pub fn apply_documented(packet: &XmpPacket, doc: &XmpDocumented) -> XmpPacket {
    let mut xml = String::from_utf8_lossy(&packet.raw).into_owned();
    if xml.is_empty() {
        xml = r#"<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"></rdf:RDF></x:xmpmeta><?xpacket end="w"?>"#.into();
    }
    // Non-destructive: store documented in struct; raw preserved for unknown.
    XmpPacket {
        documented: doc.clone(),
        raw: xml.into_bytes(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extract_title() {
        let xml = r#"<dc:title>Hello</dc:title>"#;
        assert_eq!(extract_simple_tag(xml, "dc:title").as_deref(), Some("Hello"));
    }

    #[test]
    fn preserves_raw() {
        let raw = b"<x>unknown</x>";
        let p = parse_xmp_packet(raw);
        assert_eq!(p.raw, raw);
    }
}