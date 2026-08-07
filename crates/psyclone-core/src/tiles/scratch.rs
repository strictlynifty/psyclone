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
    /// Internal failure (lock poisoned, etc.).
    Internal(&'static str),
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
}

impl MemoryScratch {
    /// Empty memory scratch.
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }
}

impl ScratchStore for MemoryScratch {
    fn put(&self, payload: &[u8]) -> Result<ScratchRef, ScratchError> {
        let hash = fingerprint16(payload);
        let mut g = self
            .inner
            .lock()
            .map_err(|_| ScratchError::Internal("scratch mutex poisoned"))?;
        let existing = g.records.get(&hash).map(|(bytes, refs)| {
            (bytes.as_slice() == payload, *refs, bytes.len() as u64)
        });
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
        let g = self
            .inner
            .lock()
            .map_err(|_| ScratchError::Internal("scratch mutex poisoned"))?;
        match g.records.get(&r.hash) {
            Some((bytes, refs)) if *refs > 0 => {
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
}