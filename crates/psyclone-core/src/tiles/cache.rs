//! Process-local tile LRU with a hard byte ceiling — **P1-04**, Spine **C3**,
//! `04` §5.5, `08` §B.4.3.
//!
//! # Accounting (the rule that makes the HUD useful)
//!
//! - **`resident_bytes`**: each unique `TileData` payload is counted **once**, plus
//!   48 B index overhead per cache entry. Solid tiles cost 16 B payload.
//! - **`logical_bytes`**: sum over entries ignoring sharing (diagnostics).
//! - **`logical / resident`** is the COW sharing factor; collapse toward 1.0 is a bug
//!   signal (`08` §B.4.3).
//!
//! # Budget
//!
//! Exhaustion is [`PsyErrorCode::BudgetExceeded`] — an `Err` value, never a panic
//! (ADR-021, Spine C3). Eviction runs on every admit and on budget shrink, targeting
//! `budget * 95/100` (5 % hysteresis).
//!
//! # Pinning
//!
//! Pinned entries are counted against the budget but never selected for eviction.
//! If pinned bytes alone exceed the budget, admit still returns `BudgetExceeded`
//! (INV-29's debug warning is a later HUD hook).
//!
//! # Sharding
//!
//! `04` §5.5 sketches 16 `parking_lot` shards. P1-04 ships a single map: the core is
//! single-threaded on wasm under C6 degradation, and the headless target must stay
//! lock-free of host deps. Sharding is a pure performance split that can land when a
//! multi-threaded host needs it — the public accounting API does not change.

use std::collections::VecDeque;
use std::sync::Arc;

use hashbrown::HashMap;
use psyclone_protocol::{PsyError, PsyErrorCode, PsyResult, TileCacheSnapshot, TileCoord};

use super::{TileData, TileStoreId};

/// Desktop single-document default grant (`04` §5.5).
pub const DEFAULT_DESKTOP_BUDGET: u64 = 1024 * 1024 * 1024;
/// iPadOS hard ceiling (`04` §5.5) — not user-raisable.
pub const DEFAULT_IPAD_BUDGET: u64 = 400 * 1024 * 1024;
/// Flat index overhead per cache entry (`04` §5.5).
pub const INDEX_OVERHEAD_BYTES: u64 = 48;
/// Solid-tile payload charge (`04` §5.5).
pub const SOLID_PAYLOAD_BYTES: u64 = 16;

/// Evict until `resident_bytes <= budget * HYSTERESIS_NUM / 100`.
const HYSTERESIS_NUM: u64 = 95;

/// Identity of one cached tile within one store.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct CacheKey {
    /// Owning store.
    pub store: TileStoreId,
    /// Tile coordinate (level matters — mip tiles are cheaper to drop).
    pub coord: TileCoord,
}

/// Eviction class (`04` §5.5 order). Lower ordinals go first.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
#[repr(u8)]
pub enum EvictClass {
    /// Clean mip level ≥ 1 — regenerable for free.
    CleanMip = 0,
    /// Clean level-0 with a scratch handle (drop, no write-back) — P1-05 fills scratch.
    CleanWithScratch = 1,
    /// Clean level-0 without scratch (would write back; for now just drop the cache Arc).
    CleanNoScratch = 2,
    /// Dirty — last resort.
    Dirty = 3,
}

/// Metadata supplied when admitting a tile.
#[derive(Debug, Clone, Copy)]
pub struct AdmitMeta {
    /// Eviction class.
    pub class: EvictClass,
    /// Charge as a solid tile (16 B) instead of full payload length.
    pub solid: bool,
    /// Admit already pinned (viewport / in-flight stroke).
    pub pinned: bool,
}

impl Default for AdmitMeta {
    fn default() -> Self {
        Self {
            class: EvictClass::CleanNoScratch,
            solid: false,
            pinned: false,
        }
    }
}

#[derive(Debug)]
struct Entry {
    key: CacheKey,
    /// Payload byte charge (unique accounting uses this once per Arc).
    payload_bytes: u64,
    /// `Arc::as_ptr` of the payload, or 0 for solid-without-Arc.
    data_ptr: usize,
    last_use: u64,
    pinned: bool,
    class: EvictClass,
    /// Kept so a shared payload's uniqueness is stable across admits.
    _payload: Option<Arc<TileData>>,
}

/// Hard-budgeted tile LRU for one document process (`04` §5.5).
#[derive(Debug)]
pub struct TileCache {
    budget: u64,
    resident_bytes: u64,
    logical_bytes: u64,
    pinned_bytes: u64,
    clock: u64,
    /// `data_ptr` → (payload_bytes, entry_count sharing it).
    unique: HashMap<usize, (u64, u32)>,
    entries: HashMap<CacheKey, Entry>,
    /// LRU order among currently unpinned keys (front = oldest).
    lru: VecDeque<CacheKey>,
    hits: u32,
    misses: u32,
    evictions: u32,
}

impl TileCache {
    /// New cache with the given byte ceiling.
    #[must_use]
    pub fn new(budget: u64) -> Self {
        Self {
            budget,
            resident_bytes: 0,
            logical_bytes: 0,
            pinned_bytes: 0,
            clock: 0,
            unique: HashMap::new(),
            entries: HashMap::new(),
            lru: VecDeque::new(),
            hits: 0,
            misses: 0,
            evictions: 0,
        }
    }

    /// Desktop default (1 GiB).
    #[must_use]
    pub fn desktop() -> Self {
        Self::new(DEFAULT_DESKTOP_BUDGET)
    }

    /// iPad default (400 MiB).
    #[must_use]
    pub fn ipad() -> Self {
        Self::new(DEFAULT_IPAD_BUDGET)
    }

    /// Current budget grant (bytes).
    #[must_use]
    pub const fn budget(&self) -> u64 {
        self.budget
    }

    /// Unique payload + index charge (shared tiles once).
    #[must_use]
    pub const fn resident_bytes(&self) -> u64 {
        self.resident_bytes
    }

    /// Sum of per-entry charges ignoring sharing.
    #[must_use]
    pub const fn logical_bytes(&self) -> u64 {
        self.logical_bytes
    }

    /// Bytes currently pinned (counted against budget, not evictable).
    #[must_use]
    pub const fn pinned_bytes(&self) -> u64 {
        self.pinned_bytes
    }

    /// Number of index entries.
    #[must_use]
    pub fn len(&self) -> usize {
        self.entries.len()
    }

    /// Whether the cache holds no entries.
    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.entries.is_empty()
    }

    /// Re-grant from the MemoryBroker. Evicts if the new budget is tighter.
    ///
    /// # Errors
    ///
    /// [`PsyErrorCode::BudgetExceeded`] if pinned bytes alone exceed `budget`.
    pub fn set_budget(&mut self, budget: u64) -> PsyResult<()> {
        self.budget = budget;
        if self.pinned_bytes > budget {
            return Err(budget_exceeded(
                "pinned bytes alone exceed the new budget",
                self.pinned_bytes,
                budget,
            ));
        }
        self.evict_to_target(self.target_resident())?;
        Ok(())
    }

    /// Touch an existing entry (cache hit) or record a miss.
    pub fn touch(&mut self, key: &CacheKey) -> bool {
        if let Some(e) = self.entries.get_mut(key) {
            self.clock = self.clock.saturating_add(1);
            e.last_use = self.clock;
            if !e.pinned {
                self.lru.retain(|k| k != key);
                self.lru.push_back(*key);
            }
            self.hits = self.hits.saturating_add(1);
            true
        } else {
            self.misses = self.misses.saturating_add(1);
            false
        }
    }

    /// Admit `data` under `key`. Updates LRU; may evict others first.
    ///
    /// # Errors
    ///
    /// [`PsyErrorCode::BudgetExceeded`] when the entry cannot fit after eviction.
    pub fn admit(
        &mut self,
        key: CacheKey,
        data: Option<&Arc<TileData>>,
        meta: AdmitMeta,
    ) -> PsyResult<()> {
        // Replace existing entry if any.
        if self.entries.contains_key(&key) {
            self.release(&key);
        }

        let payload_bytes = if meta.solid {
            SOLID_PAYLOAD_BYTES
        } else if let Some(arc) = data {
            arc.bytes.len() as u64
        } else {
            SOLID_PAYLOAD_BYTES
        };
        let data_ptr = data.map(|a| Arc::as_ptr(a) as usize).unwrap_or(0);
        let unique_is_new = data_ptr == 0 || !self.unique.contains_key(&data_ptr);
        let resident_delta = if unique_is_new {
            payload_bytes.saturating_add(INDEX_OVERHEAD_BYTES)
        } else {
            INDEX_OVERHEAD_BYTES
        };
        let logical_delta = payload_bytes.saturating_add(INDEX_OVERHEAD_BYTES);

        // Make room: target = current target minus what we are about to add.
        let room_target = self.target_resident().saturating_sub(resident_delta);
        self.evict_to_target(room_target)?;
        if self.resident_bytes.saturating_add(resident_delta) > self.budget {
            self.evict_to_target(0)?;
        }
        if self.resident_bytes.saturating_add(resident_delta) > self.budget {
            self.misses = self.misses.saturating_add(1);
            return Err(budget_exceeded(
                "tile cache cannot admit entry within budget",
                self.resident_bytes.saturating_add(resident_delta),
                self.budget,
            ));
        }

        self.clock = self.clock.saturating_add(1);
        let entry = Entry {
            key,
            payload_bytes,
            data_ptr,
            last_use: self.clock,
            pinned: meta.pinned,
            class: meta.class,
            _payload: data.map(Arc::clone),
        };

        if data_ptr != 0 {
            let slot = self.unique.entry(data_ptr).or_insert((payload_bytes, 0));
            slot.1 = slot.1.saturating_add(1);
        }

        self.resident_bytes = self.resident_bytes.saturating_add(resident_delta);
        self.logical_bytes = self.logical_bytes.saturating_add(logical_delta);
        if meta.pinned {
            self.pinned_bytes = self
                .pinned_bytes
                .saturating_add(payload_bytes.saturating_add(INDEX_OVERHEAD_BYTES));
        } else {
            self.lru.push_back(key);
        }
        self.entries.insert(key, entry);
        self.misses = self.misses.saturating_add(1);
        Ok(())
    }

    /// Pin an entry so eviction will not select it.
    pub fn pin(&mut self, key: &CacheKey) -> bool {
        let Some(e) = self.entries.get_mut(key) else {
            return false;
        };
        if e.pinned {
            return true;
        }
        e.pinned = true;
        let charge = e.payload_bytes.saturating_add(INDEX_OVERHEAD_BYTES);
        self.pinned_bytes = self.pinned_bytes.saturating_add(charge);
        self.lru.retain(|k| k != key);
        true
    }

    /// Unpin an entry; it re-enters the LRU at the back (most recent).
    pub fn unpin(&mut self, key: &CacheKey) -> bool {
        let Some(e) = self.entries.get_mut(key) else {
            return false;
        };
        if !e.pinned {
            return true;
        }
        e.pinned = false;
        let charge = e.payload_bytes.saturating_add(INDEX_OVERHEAD_BYTES);
        self.pinned_bytes = self.pinned_bytes.saturating_sub(charge);
        self.lru.retain(|k| k != key);
        self.lru.push_back(*key);
        true
    }

    /// Remove an entry without requiring it to be unpinned.
    pub fn release(&mut self, key: &CacheKey) -> bool {
        let Some(e) = self.entries.remove(key) else {
            return false;
        };
        self.lru.retain(|k| k != key);
        self.unaccount(&e);
        true
    }

    /// Diagnostic snapshot for the frame ring / HUD (`08` §B.4.3).
    #[must_use]
    pub fn snapshot(&self) -> TileCacheSnapshot {
        TileCacheSnapshot {
            resident_bytes: self.resident_bytes,
            logical_bytes: self.logical_bytes,
            budget_bytes: self.budget,
            pinned_bytes: self.pinned_bytes,
            hits: self.hits,
            misses: self.misses,
            evictions: self.evictions,
        }
    }

    /// Reset per-frame counters after the HUD has sampled them.
    pub fn reset_frame_counters(&mut self) {
        self.hits = 0;
        self.misses = 0;
        self.evictions = 0;
    }

    /// Sharing factor `logical / resident`, or 1.0 when empty.
    #[must_use]
    pub fn sharing_factor(&self) -> f64 {
        if self.resident_bytes == 0 {
            return 1.0;
        }
        self.logical_bytes as f64 / self.resident_bytes as f64
    }

    // ── internal ──────────────────────────────────────────────────────────────

    fn target_resident(&self) -> u64 {
        self.budget.saturating_mul(HYSTERESIS_NUM) / 100
    }

    fn unaccount(&mut self, e: &Entry) {
        let logical = e.payload_bytes.saturating_add(INDEX_OVERHEAD_BYTES);
        self.logical_bytes = self.logical_bytes.saturating_sub(logical);
        if e.pinned {
            self.pinned_bytes = self.pinned_bytes.saturating_sub(logical);
        }

        if e.data_ptr == 0 {
            // Solid / no-Arc entry: resident held the full charge.
            self.resident_bytes = self.resident_bytes.saturating_sub(logical);
            return;
        }

        match self.unique.get_mut(&e.data_ptr) {
            Some(slot) => {
                slot.1 = slot.1.saturating_sub(1);
                if slot.1 == 0 {
                    let payload = slot.0;
                    self.unique.remove(&e.data_ptr);
                    self.resident_bytes = self
                        .resident_bytes
                        .saturating_sub(payload.saturating_add(INDEX_OVERHEAD_BYTES));
                } else {
                    // Still shared — only index overhead leaves resident.
                    self.resident_bytes = self.resident_bytes.saturating_sub(INDEX_OVERHEAD_BYTES);
                }
            }
            None => {
                self.resident_bytes = self.resident_bytes.saturating_sub(logical);
            }
        }
    }

    fn evict_to_target(&mut self, target: u64) -> PsyResult<()> {
        if self.resident_bytes <= target {
            return Ok(());
        }
        // Build candidates: unpinned entries sorted by class then last_use.
        let mut candidates: Vec<(EvictClass, u64, CacheKey)> = self
            .entries
            .values()
            .filter(|e| !e.pinned)
            .map(|e| (e.class, e.last_use, e.key))
            .collect();
        candidates.sort_by(|a, b| a.0.cmp(&b.0).then(a.1.cmp(&b.1)));

        for (_, _, key) in candidates {
            if self.resident_bytes <= target {
                break;
            }
            if self.release(&key) {
                self.evictions = self.evictions.saturating_add(1);
            }
        }

        if self.resident_bytes > self.budget {
            // Still over hard ceiling after all unpinned gone.
            return Err(budget_exceeded(
                "cannot evict enough unpinned tiles to meet budget",
                self.resident_bytes,
                self.budget,
            ));
        }
        Ok(())
    }
}

fn budget_exceeded(msg: &str, resident: u64, budget: u64) -> PsyError {
    PsyError::new(PsyErrorCode::BudgetExceeded, msg)
        .with_context("resident_bytes", resident as u32)
        .with_context("budget_bytes", budget as u32)
        .with_user_message("error.tileCache.budgetExceeded")
}

#[cfg(test)]
#[allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]
mod tests {
    use super::*;
    use crate::tiles::{BitDepth, SolidPixel, TileData};

    fn arc_filled(n: usize) -> Arc<TileData> {
        Arc::new(TileData {
            bytes: vec![1u8; n].into_boxed_slice(),
        })
    }

    fn key(store: u32, col: i32) -> CacheKey {
        CacheKey {
            store: TileStoreId(store),
            coord: TileCoord {
                col,
                row: 0,
                level: 0,
            },
        }
    }

    #[test]
    fn shared_payload_counts_once_in_resident() {
        let mut c = TileCache::new(1024 * 1024);
        let data = arc_filled(1000);
        c.admit(key(0, 0), Some(&data), AdmitMeta::default())
            .unwrap();
        c.admit(key(0, 1), Some(&data), AdmitMeta::default())
            .unwrap();
        // resident: 1000 + 48 + 48 (second index only)
        assert_eq!(c.resident_bytes(), 1000 + INDEX_OVERHEAD_BYTES * 2);
        // logical: 2 * (1000 + 48)
        assert_eq!(c.logical_bytes(), 2 * (1000 + INDEX_OVERHEAD_BYTES));
        assert!(c.sharing_factor() > 1.0);
    }

    #[test]
    fn pin_protects_from_eviction() {
        let mut c = TileCache::new(5000);
        let a = arc_filled(2000);
        let b = arc_filled(2000);
        c.admit(
            key(0, 0),
            Some(&a),
            AdmitMeta {
                pinned: true,
                ..AdmitMeta::default()
            },
        )
        .unwrap();
        c.admit(key(0, 1), Some(&b), AdmitMeta::default())
            .unwrap();
        // Force tiny budget — unpinned b must go; pinned a stays.
        let err = c.set_budget(2500);
        // May succeed if after evicting b we fit, or fail if pinned alone > budget.
        let _ = err;
        assert!(c.entries.contains_key(&key(0, 0)), "pinned must remain");
        assert!(!c.entries.contains_key(&key(0, 1)), "unpinned must leave");
    }

    #[test]
    fn admit_returns_budget_exceeded_not_panic() {
        let mut c = TileCache::new(100);
        let big = arc_filled(10_000);
        let err = c
            .admit(key(0, 0), Some(&big), AdmitMeta::default())
            .expect_err("must not fit");
        assert_eq!(err.code, PsyErrorCode::BudgetExceeded);
        assert_eq!(c.len(), 0);
    }

    #[test]
    fn eviction_prefers_mip_over_dirty() {
        let mut c = TileCache::new(3500);
        let mip = arc_filled(1500);
        let dirty = arc_filled(1500);
        c.admit(
            CacheKey {
                store: TileStoreId(0),
                coord: TileCoord {
                    col: 0,
                    row: 0,
                    level: 1,
                },
            },
            Some(&mip),
            AdmitMeta {
                class: EvictClass::CleanMip,
                ..AdmitMeta::default()
            },
        )
        .unwrap();
        c.admit(
            key(0, 1),
            Some(&dirty),
            AdmitMeta {
                class: EvictClass::Dirty,
                ..AdmitMeta::default()
            },
        )
        .unwrap();
        // Admit another that forces one eviction.
        let extra = arc_filled(1500);
        c.admit(key(0, 2), Some(&extra), AdmitMeta::default())
            .unwrap();
        assert!(
            !c.entries.contains_key(&CacheKey {
                store: TileStoreId(0),
                coord: TileCoord {
                    col: 0,
                    row: 0,
                    level: 1,
                },
            }),
            "mip should go first"
        );
        assert!(c.entries.contains_key(&key(0, 1)), "dirty should survive");
    }

    #[test]
    fn snapshot_matches_hud_fields() {
        let mut c = TileCache::new(DEFAULT_DESKTOP_BUDGET);
        let d = arc_filled(64);
        c.admit(key(1, 0), Some(&d), AdmitMeta::default())
            .unwrap();
        c.touch(&key(1, 0));
        let s = c.snapshot();
        assert_eq!(s.budget_bytes, DEFAULT_DESKTOP_BUDGET);
        assert_eq!(s.resident_bytes, c.resident_bytes());
        assert_eq!(s.logical_bytes, c.logical_bytes());
        assert_eq!(s.hits, 1);
        assert_eq!(s.misses, 1);
        let _ = SolidPixel::default();
        let _ = BitDepth::U8;
    }

    #[test]
    fn never_exceeds_budget_after_admits() {
        let mut c = TileCache::new(50_000);
        for i in 0..40 {
            let d = arc_filled(3000);
            let _ = c.admit(key(0, i), Some(&d), AdmitMeta::default());
            assert!(
                c.resident_bytes() <= c.budget(),
                "resident {} > budget {}",
                c.resident_bytes(),
                c.budget()
            );
        }
    }
}