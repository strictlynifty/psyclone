//! Above/below group caches — **P1-18**, `05` §8.6.
//!
//! A maximal run of backdrop-independent elements can be pre-flattened into one
//! source-over buffer. This module tracks cache validity keys; pixel buffers
//! live on the GPU / tile side.

use psyclone_protocol::{DocRect, LayerId};

/// Kind of composite cache slot.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum CacheKind {
    /// Flattened stack of everything below a given layer (for move previews).
    Below,
    /// Flattened stack of backdrop-independent elements above a cut.
    Above,
    /// Isolated group accumulator.
    Group,
}

/// Cache key: kind + cut layer + mip level + content revision.
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct CacheKey {
    pub kind: CacheKind,
    pub cut: LayerId,
    pub level: u8,
    /// Document / store revision when the cache was built.
    pub revision: u64,
}

/// One cache entry metadata (no pixels — those are GPU/tile handles).
#[derive(Debug, Clone)]
pub struct CacheEntry {
    pub key: CacheKey,
    pub bounds: DocRect,
    /// True when a dirty rect intersects `bounds` since build.
    pub invalid: bool,
}

/// In-memory registry of above/below caches.
#[derive(Debug, Default)]
pub struct CompositeCache {
    entries: Vec<CacheEntry>,
}

impl CompositeCache {
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    pub fn insert(&mut self, entry: CacheEntry) {
        if let Some(e) = self.entries.iter_mut().find(|e| e.key == entry.key) {
            *e = entry;
        } else {
            self.entries.push(entry);
        }
    }

    #[must_use]
    pub fn get(&self, key: &CacheKey) -> Option<&CacheEntry> {
        self.entries.iter().find(|e| e.key == *key && !e.invalid)
    }

    /// Invalidate any entry whose bounds intersect `dirty`.
    pub fn invalidate_rect(&mut self, dirty: DocRect) {
        for e in &mut self.entries {
            if rects_overlap(e.bounds, dirty) {
                e.invalid = true;
            }
        }
    }

    /// Drop all entries (context loss / document close).
    pub fn clear(&mut self) {
        self.entries.clear();
    }

    #[must_use]
    pub fn len(&self) -> usize {
        self.entries.len()
    }

    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.entries.is_empty()
    }
}

fn rects_overlap(a: DocRect, b: DocRect) -> bool {
    a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y
}

/// Predicate from `05` §8.6 — elements that only use Normal and no Blend-If under
/// can join an above-cache run. Structural check only (no pixel inspect).
#[must_use]
pub fn is_backdrop_independent_mode(mode: crate::document::BlendMode) -> bool {
    mode == crate::document::BlendMode::NORMAL
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;
    use psyclone_protocol::Ulid;

    #[test]
    fn invalidate_on_overlap() {
        let mut c = CompositeCache::new();
        let id = LayerId(Ulid::from_parts(1, 1).unwrap());
        c.insert(CacheEntry {
            key: CacheKey {
                kind: CacheKind::Below,
                cut: id,
                level: 0,
                revision: 1,
            },
            bounds: DocRect {
                x: 0,
                y: 0,
                width: 100,
                height: 100,
            },
            invalid: false,
        });
        c.invalidate_rect(DocRect {
            x: 50,
            y: 50,
            width: 10,
            height: 10,
        });
        assert!(
            c.get(&CacheKey {
                kind: CacheKind::Below,
                cut: id,
                level: 0,
                revision: 1,
            })
            .is_none()
        );
    }
}
