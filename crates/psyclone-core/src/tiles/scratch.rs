//! Scratch backing store — **P1-05** (trait + memory impl), Spine **C4**, `04` §5.6.
//!
//! One trait, two production impls later: OPFS (browser/iPad) and Node FS (Electron).
//! P1-05 lands the trait and a process-local memory stub so eviction write-back has
//! somewhere to put bytes in tests without host I/O.

use std::sync::Mutex;

use hashbrown::HashMap;

use super::ScratchRef;

/// Errors from scratch I/O (`04` §5.6).
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ScratchError {
    /// Record missing or checksum-invalid — treat as absent.
    Absent,
    /// Budget / disk full.
    Full,
    /// Corruption detected (checksum mismatch after read).
    Corrupt,
    /// Internal failure (lock poisoned, etc.).
    Internal(&'static str),
}

/// Fsync policy for durable scratch (P5-06). Host applies; core documents intent.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum FsyncPolicy {
    /// Batch fsync every N puts or on checkpoint (default desktop).
    #[default]
    Batch,
    /// Fsync after every put (slow, crash-safe for hostile media).
    EveryPut,
    /// Never fsync (tests / ramdisk).
    Never,
}

/// Scratch health snapshot for Preferences ▸ Scratch Disk UI.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct ScratchHealth {
    /// Bytes currently held for live records.
    pub used_bytes: u64,
    /// Host free-space estimate, if known.
    pub free_bytes_hint: Option<u64>,
    /// Lifetime put count.
    pub put_ops: u64,
    /// Lifetime get count.
    pub get_ops: u64,
    /// Checksum failures observed on read.
    pub corrupt_reads: u64,
}

/// Content-addressed, append-mostly blob store for evicted tiles (`04` §5.6).
pub trait ScratchStore: Send + Sync {
    /// Write a record. Idempotent for identical content. Returns a handle.
    fn put(&self, payload: &[u8]) -> Result<ScratchRef, ScratchError>;
    /// Read a record back into `out` (cleared then filled).
    fn get(&self, r: &ScratchRef, out: &mut Vec<u8>) -> Result<(), ScratchError>;
    /// Drop a record. May be a no-op until compact.
    fn release(&self, r: &ScratchRef);
    /// Bytes currently occupied on the backing medium.
    fn used_bytes(&self) -> u64;
    /// Reclaim space from released records. Returns count of records dropped.
    fn compact(&self) -> Result<u64, ScratchError>;
    /// Optional health snapshot (default empty).
    fn health(&self) -> ScratchHealth {
        ScratchHealth {
            used_bytes: self.used_bytes(),
            ..ScratchHealth::default()
        }
    }
}

/// Verify payload matches the content hash stored in `ScratchRef`.
/// Adversarial: mismatched bytes return `Corrupt` rather than silent wrong pixels.
pub fn verify_payload_checksum(r: &ScratchRef, payload: &[u8]) -> Result<(), ScratchError> {
    let h = fingerprint16(payload);
    if h == r.hash {
        Ok(())
    } else {
        Err(ScratchError::Corrupt)
    }
}

/// In-process scratch for tests and headless batch. Not durable across process death.
#[derive(Debug, Default)]
pub struct MemoryScratch {
    inner: Mutex<MemoryInner>,
}

#[derive(Debug, Default)]
struct MemoryInner {
    /// content hash → (payload, live_refcount)
    records: HashMap<[u8; 16], (Vec<u8>, u32)>,
    used: u64,
    put_ops: u64,
    get_ops: u64,
    corrupt_reads: u64,
    /// Free-space hint for UI (None = unknown).
    free_bytes_hint: Option<u64>,
    fsync_policy: FsyncPolicy,
}

impl MemoryScratch {
    /// Empty memory scratch.
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Set free-space hint for Preferences UI (bytes).
    pub fn set_free_bytes_hint(&self, free: Option<u64>) {
        if let Ok(mut g) = self.inner.lock() {
            g.free_bytes_hint = free;
        }
    }

    /// Configure fsync policy (host honours on durable backends).
    pub fn set_fsync_policy(&self, policy: FsyncPolicy) {
        if let Ok(mut g) = self.inner.lock() {
            g.fsync_policy = policy;
        }
    }

    /// Current fsync policy.
    #[must_use]
    pub fn fsync_policy(&self) -> FsyncPolicy {
        self.inner
            .lock()
            .map(|g| g.fsync_policy)
            .unwrap_or_default()
    }
}

impl ScratchStore for MemoryScratch {
    fn put(&self, payload: &[u8]) -> Result<ScratchRef, ScratchError> {
        let hash = fingerprint16(payload);
        let mut g = self
            .inner
            .lock()
            .map_err(|_| ScratchError::Internal("scratch mutex poisoned"))?;
        g.put_ops = g.put_ops.saturating_add(1);
        // Adversarial: refuse if free-space hint says full.
        if g.free_bytes_hint
            .is_some_and(|free| free < payload.len() as u64)
        {
            return Err(ScratchError::Full);
        }
        let existing = g
            .records
            .get(&hash)
            .map(|(bytes, refs)| (bytes.as_slice() == payload, *refs, bytes.len() as u64));
        match existing {
            Some((true, refs, len)) => {
                if refs == 0 {
                    g.used = g.used.saturating_add(len);
                }
                if let Some((_, r)) = g.records.get_mut(&hash) {
                    *r = r.saturating_add(1);
                }
                Ok(ScratchRef { hash })
            }
            Some((false, _, _)) => Err(ScratchError::Internal("fingerprint collision")),
            None => {
                g.used = g.used.saturating_add(payload.len() as u64);
                g.records.insert(hash, (payload.to_vec(), 1));
                Ok(ScratchRef { hash })
            }
        }
    }

    fn get(&self, r: &ScratchRef, out: &mut Vec<u8>) -> Result<(), ScratchError> {
        let mut g = self
            .inner
            .lock()
            .map_err(|_| ScratchError::Internal("scratch mutex poisoned"))?;
        g.get_ops = g.get_ops.saturating_add(1);
        match g.records.get(&r.hash) {
            Some((bytes, refs)) if *refs > 0 => {
                // Corruption detection: re-fingerprint on read.
                let h = fingerprint16(bytes);
                if h != r.hash {
                    g.corrupt_reads = g.corrupt_reads.saturating_add(1);
                    return Err(ScratchError::Corrupt);
                }
                out.clear();
                out.extend_from_slice(bytes);
                Ok(())
            }
            _ => Err(ScratchError::Absent),
        }
    }

    fn release(&self, r: &ScratchRef) {
        if let Ok(mut g) = self.inner.lock() {
            let free = g.records.get(&r.hash).and_then(|(bytes, refs)| {
                if *refs == 1 {
                    Some(bytes.len() as u64)
                } else {
                    None
                }
            });
            if let Some((_, refs)) = g.records.get_mut(&r.hash)
                && *refs > 0
            {
                *refs = refs.saturating_sub(1);
            }
            if let Some(n) = free {
                g.used = g.used.saturating_sub(n);
            }
        }
    }

    fn used_bytes(&self) -> u64 {
        self.inner.lock().map(|g| g.used).unwrap_or(0)
    }

    fn compact(&self) -> Result<u64, ScratchError> {
        let mut g = self
            .inner
            .lock()
            .map_err(|_| ScratchError::Internal("scratch mutex poisoned"))?;
        let before = g.records.len();
        g.records.retain(|_, (_, refs)| *refs > 0);
        Ok((before - g.records.len()) as u64)
    }

    fn health(&self) -> ScratchHealth {
        self.inner
            .lock()
            .map(|g| ScratchHealth {
                used_bytes: g.used,
                free_bytes_hint: g.free_bytes_hint,
                put_ops: g.put_ops,
                get_ops: g.get_ops,
                corrupt_reads: g.corrupt_reads,
            })
            .unwrap_or_default()
    }
}

fn fingerprint16(payload: &[u8]) -> [u8; 16] {
    // Lightweight non-crypto fingerprint for the memory stub. Production scratch
    // uses BLAKE3 truncated to 128 bits (`04` §9.4).
    let mut out = [0u8; 16];
    let mut state = 0xcbf2_9ce4_8422_2325u64;
    for &b in payload {
        state ^= u64::from(b);
        state = state.wrapping_mul(0x100_0000_01b3);
    }
    let lo = state.to_le_bytes();
    let hi = (state.wrapping_mul(0x9e37_79b9_7f4a_7c15) ^ payload.len() as u64).to_le_bytes();
    for (i, b) in lo.iter().chain(hi.iter()).enumerate() {
        if let Some(slot) = out.get_mut(i) {
            *slot = *b;
        }
    }
    out
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;

    #[test]
    fn put_get_round_trip() {
        let s = MemoryScratch::new();
        let payload = b"tile-bytes-here";
        let r = s.put(payload).unwrap();
        let mut out = Vec::new();
        s.get(&r, &mut out).unwrap();
        assert_eq!(out.as_slice(), payload.as_slice());
        assert!(s.used_bytes() >= payload.len() as u64);
    }

    #[test]
    fn release_and_compact() {
        let s = MemoryScratch::new();
        let r = s.put(b"abc").unwrap();
        s.release(&r);
        assert_eq!(s.used_bytes(), 0);
        let freed = s.compact().unwrap();
        assert!(freed >= 1);
        let mut out = Vec::new();
        assert!(s.get(&r, &mut out).is_err());
    }

    #[test]
    fn identical_content_is_deduped() {
        let s = MemoryScratch::new();
        let a = s.put(b"same").unwrap();
        let b = s.put(b"same").unwrap();
        assert_eq!(a.hash, b.hash);
        assert_eq!(s.used_bytes(), 4);
        s.release(&a);
        // Still one live ref.
        assert_eq!(s.used_bytes(), 4);
        s.release(&b);
        assert_eq!(s.used_bytes(), 0);
    }

    #[test]
    fn free_hint_enforces_full() {
        let s = MemoryScratch::new();
        s.set_free_bytes_hint(Some(2));
        assert!(matches!(s.put(b"abcdef"), Err(ScratchError::Full)));
    }

    #[test]
    fn verify_checksum_ok() {
        let s = MemoryScratch::new();
        let r = s.put(b"xyz").unwrap();
        assert!(verify_payload_checksum(&r, b"xyz").is_ok());
        assert!(matches!(
            verify_payload_checksum(&r, b"xyZ"),
            Err(ScratchError::Corrupt)
        ));
    }

    #[test]
    fn health_counts_puts() {
        let s = MemoryScratch::new();
        let _ = s.put(b"a").unwrap();
        assert_eq!(s.health().put_ops, 1);
    }
}
