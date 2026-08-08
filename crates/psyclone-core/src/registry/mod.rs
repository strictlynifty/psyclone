//! Plugin registry seams — **P6-09**, `03` §11.1.
//! Four registries defined but **not opened** — no marketplace, no compatibility promise.

#![allow(missing_docs)]

use serde::{Deserialize, Serialize};

/// Which kind of extension point.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum RegistryKind {
    Tool,
    Panel,
    Filter,
    Format,
}

/// A registered slot (empty until a future phase opens the marketplace — never promised).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RegistryEntry {
    pub id: String,
    pub kind: RegistryKind,
    pub label: String,
}

/// In-process registries (built-in only).
#[derive(Debug, Default, Clone)]
pub struct Registries {
    pub tools: Vec<RegistryEntry>,
    pub panels: Vec<RegistryEntry>,
    pub filters: Vec<RegistryEntry>,
    pub formats: Vec<RegistryEntry>,
}

impl Registries {
    /// Seed with built-in slots only — external plugins cannot register yet.
    #[must_use]
    pub fn builtins() -> Self {
        Self {
            tools: vec![RegistryEntry {
                id: "brush".into(),
                kind: RegistryKind::Tool,
                label: "Brush".into(),
            }],
            panels: vec![RegistryEntry {
                id: "layers".into(),
                kind: RegistryKind::Panel,
                label: "Layers".into(),
            }],
            filters: vec![
                RegistryEntry {
                    id: "gaussian".into(),
                    kind: RegistryKind::Filter,
                    label: "Gaussian Blur".into(),
                },
                RegistryEntry {
                    id: "hdrToning".into(),
                    kind: RegistryKind::Filter,
                    label: "HDR Toning".into(),
                },
            ],
            formats: vec![
                RegistryEntry {
                    id: "psd".into(),
                    kind: RegistryKind::Format,
                    label: "Photoshop".into(),
                },
                RegistryEntry {
                    id: "png".into(),
                    kind: RegistryKind::Format,
                    label: "PNG".into(),
                },
                RegistryEntry {
                    id: "tiff".into(),
                    kind: RegistryKind::Format,
                    label: "TIFF".into(),
                },
                RegistryEntry {
                    id: "bmp".into(),
                    kind: RegistryKind::Format,
                    label: "BMP".into(),
                },
                RegistryEntry {
                    id: "tga".into(),
                    kind: RegistryKind::Format,
                    label: "TGA".into(),
                },
                RegistryEntry {
                    id: "ico".into(),
                    kind: RegistryKind::Format,
                    label: "ICO".into(),
                },
                RegistryEntry {
                    id: "hdr".into(),
                    kind: RegistryKind::Format,
                    label: "Radiance HDR".into(),
                },
                RegistryEntry {
                    id: "svg".into(),
                    kind: RegistryKind::Format,
                    label: "SVG (paths)".into(),
                },
            ],
            // External plugins remain closed (`try_register_external`).
        }
    }

    /// Counts for diagnostics / About (built-in only).
    #[must_use]
    pub fn counts(&self) -> (usize, usize, usize, usize) {
        (
            self.tools.len(),
            self.panels.len(),
            self.filters.len(),
            self.formats.len(),
        )
    }

    /// External registration is **closed**. Always returns false.
    pub fn try_register_external(&mut self, _entry: RegistryEntry) -> bool {
        false
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn external_closed() {
        let mut r = Registries::builtins();
        assert!(!r.try_register_external(RegistryEntry {
            id: "evil".into(),
            kind: RegistryKind::Tool,
            label: "Evil".into(),
        }));
    }

    #[test]
    fn builtins_include_hdr_format() {
        let r = Registries::builtins();
        assert!(r.formats.iter().any(|e| e.id == "hdr"));
        assert!(r.filters.iter().any(|e| e.id == "hdrToning"));
    }

    #[test]
    fn builtins_include_svg_and_tga() {
        let r = Registries::builtins();
        assert!(r.formats.iter().any(|e| e.id == "svg"));
        assert!(r.formats.iter().any(|e| e.id == "tga"));
        assert!(r.formats.iter().any(|e| e.id == "ico"));
        let (t, p, f, fmt) = r.counts();
        assert!(t >= 1 && p >= 1 && f >= 2 && fmt >= 8);
    }
}
