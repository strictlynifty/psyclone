//! `psyclone-napi` — the native `.node` addon.
//!
//! Spec: **ADR-012** (Node/`napi-rs` native addon for desktop-only hot paths),
//! [`03-Architecture-Overview.md` §4 C07] (`NativeAddonHost`), `09` §4 **P0-13**.
//!
//! `03` §2.1: like `psyclone-wasm`, this is a *thin adapter*. `psyclone-core` must not
//! learn that it is sometimes a `.node`.
//!
//! # Phase 0 scope
//!
//! `09` §4's risk table is explicit: **"The addon is empty in Phase 0 by design."**
//! What it must do is *build*, on six targets, so that the toolchain archaeology is
//! paid for before anything depends on it. What P0-13 adds beyond "it builds" is the
//! **API shape**, because the shape is the part that is expensive to change later and
//! free to get right now.
//!
//! # The fill-my-buffer discipline, and why it is not optional
//!
//! ADR-012, quoting `R4` §6 on the V8 memory cage:
//!
//! > Pointer compression caps the V8 heap at 4 GB per process, and **externally-backed
//! > `ArrayBuffer`s are forbidden** since Electron 21. A native addon **cannot**
//! > `malloc()` a 500 MB image buffer and hand V8 a zero-copy view over it. […] for an
//! > editor moving hundreds of MB per operation […] **design your native API as "here
//! > is a destination buffer, fill it" rather than "return me a buffer."**
//!
//! Every data-returning entry point here therefore comes in two halves:
//!
//! 1. a `*_byte_len()` query that tells the caller how much to allocate, and
//! 2. a `fill_*(dest: &mut [u8]) -> u32` that writes into the caller's buffer and
//!    returns the number of bytes written.
//!
//! `&mut [u8]` borrows the JS `Uint8Array`'s backing store directly — no copy, no
//! allocation the V8 GC has to think about, and no ownership crossing the boundary.
//! The two-call shape is deliberate even for a 30-byte version string: an API whose
//! *shape* differs between the cheap paths and the expensive ones grows a second style
//! and then a third, and ADR-025 tier 4's rule ("nothing that wants to own its output
//! allocation") stops being visible in the code.
//!
//! # ADR-021 rule 1 — no panic crosses the boundary
//!
//! Every exported function routes through [`guarded`], which wraps the body in
//! `catch_unwind`. Unlike the wasm target (ADR-027), **`catch_unwind` genuinely works
//! here**: `panic = "unwind"` is the workspace release profile (ADR-028), chosen
//! precisely so that this crate keeps the guarantee. ADR-012 puts codecs, PSD I/O and
//! large-file scratch behind this boundary because they are the paths that meet
//! hostile input, so a panic containing itself to one call is the whole point.
//!
//! # Where the host lives
//!
//! `apps/desktop/src/main/native/` — the `utilityProcess` that loads this addon out of
//! the main process (ADR-012: "loaded in a `utilityProcess` rather than a renderer",
//! so a libraw crash kills a child, not the UI).

#![deny(clippy::all)]

use std::any::Any;
use std::panic::{AssertUnwindSafe, catch_unwind};

use napi::bindgen_prelude::*;
use napi_derive::napi;

pub mod display_profile;

/* -------------------------------------------------------------------------- */
/* ADR-021 rule 1                                                             */
/* -------------------------------------------------------------------------- */

/// Run `f`, converting a panic into a `napi::Error` instead of unwinding into V8.
///
/// Unwinding across the FFI boundary is undefined behaviour, so this is a soundness
/// requirement before it is an ergonomics one. The message is prefixed with the
/// `PsyErrorCode` name the rest of the system uses (`03` §6.6's `Internal`) so a single
/// log stream reads consistently across the wasm and native adapters.
fn guarded<T, F: FnOnce() -> Result<T>>(op: &'static str, f: F) -> Result<T> {
    match catch_unwind(AssertUnwindSafe(f)) {
        Ok(result) => result,
        Err(payload) => Err(Error::new(
            Status::GenericFailure,
            format!(
                "Internal: psyclone-napi::{op} panicked and was contained by \
                 catch_unwind (ADR-021 rule 1, ADR-028): {}",
                describe_panic(&payload)
            ),
        )),
    }
}

fn describe_panic(payload: &Box<dyn Any + Send>) -> String {
    if let Some(s) = payload.downcast_ref::<&'static str>() {
        (*s).to_owned()
    } else if let Some(s) = payload.downcast_ref::<String>() {
        s.clone()
    } else {
        "non-string panic payload".to_owned()
    }
}

/* -------------------------------------------------------------------------- */
/* NativeCaps — `03` §4 C07's key type                                        */
/* -------------------------------------------------------------------------- */

/// What this addon can actually do, reported to the host rather than assumed by it.
///
/// `03` §4 C07 names `NativeCaps` as one of the two types `NativeAddonHost` owns.
/// `03` §6.2's `CoreCapabilities.nativeAddon` is a single boolean derived from whether
/// this call succeeds at all; this is the detail behind it.
///
/// **Every list here is empty in Phase 0 and that is the honest answer.** ADR-012's
/// "what goes native" table — display ICC profile reading, RAW decode, memory-mapped
/// scratch, large-file codecs, WinTab — is Phase 2 and later work. A capability
/// reported before it exists is worse than one reported late, because the host will
/// route work to it.
#[napi(object)]
pub struct NativeCaps {
    /// The addon crate's version. Must match `coreVersion` — they build together.
    pub addon_version: String,
    /// `psyclone_core::version()`, proving both adapters wrap one core.
    pub core_version: String,
    /// `psyclone_core::target()` — `native-linux`, `native-windows`, `native-macos`.
    pub target: String,
    /// Whether `catch_unwind` containment is real on this build (ADR-027/ADR-028).
    /// `true` on every native target; the field exists so the host never has to infer
    /// it from the platform string.
    pub panic_containment: bool,
    /// ADR-012's capability list, as implemented. Phase 5 adds `displayProfile`.
    pub features: Vec<String>,
    /// Honest display-profile probe message (P5-11).
    pub display_profile_note: String,
}

/// Report the addon's capabilities. The host calls this once, at startup.
#[napi]
pub fn caps() -> Result<NativeCaps> {
    guarded("caps", || {
        Ok(NativeCaps {
            addon_version: env!("CARGO_PKG_VERSION").to_owned(),
            core_version: psyclone_core::version().to_owned(),
            target: psyclone_core::target().to_owned(),
            // ADR-028 keeps `panic = "unwind"` in the release profile specifically so
            // this is true here. If it ever reads false on a native target, ADR-021
            // rule 1 has been silently deleted and `guarded` above is decorative.
            panic_containment: cfg!(panic = "unwind"),
            features: vec!["displayProfile".to_owned()],
            display_profile_note: match display_profile::probe_display_profile() {
                display_profile::DisplayProfileStatus::Available {
                    source,
                    byte_len,
                } => {
                    format!("display profile: {source} ({byte_len} ICC bytes)")
                }
                display_profile::DisplayProfileStatus::Unavailable { reason } => {
                    display_profile::unavailable_user_message(reason)
                }
            },
        })
    })
}

/// P5-11: user-facing display profile status string (honest on Wayland).
#[napi]
pub fn display_profile_status() -> Result<String> {
    guarded("display_profile_status", || {
        Ok(match display_profile::probe_display_profile() {
            display_profile::DisplayProfileStatus::Available {
                source,
                byte_len,
            } => {
                format!("available:{source}:{byte_len}")
            }
            display_profile::DisplayProfileStatus::Unavailable { reason } => {
                format!("unavailable:{reason}")
            }
        })
    })
}

/// How many bytes [`fill_display_profile_icc`] needs (0 when unavailable).
///
/// ADR-012 fill-my-buffer discipline: query length, then fill caller's buffer.
#[napi]
pub fn display_profile_icc_byte_len() -> Result<u32> {
    guarded("display_profile_icc_byte_len", || {
        Ok(match display_profile::read_display_profile_icc() {
            Ok(bytes) => u32::try_from(bytes.len()).unwrap_or(u32::MAX),
            Err(_) => 0,
        })
    })
}

/// Fill `dest` with primary-display ICC bytes. Returns bytes written.
/// Returns 0 when unavailable (never fabricates sRGB). Errors if dest is too small
/// when bytes are available (same contract as [`fill_version_banner`]).
#[napi]
pub fn fill_display_profile_icc(mut dest: Uint8ArraySlice<'_>) -> Result<u32> {
    guarded("fill_display_profile_icc", move || {
        let bytes = match display_profile::read_display_profile_icc() {
            Ok(b) => b,
            Err(_) => return Ok(0),
        };
        let needed = bytes.len();
        if needed == 0 {
            return Ok(0);
        }
        if dest.len() < needed {
            return Err(Error::new(
                Status::GenericFailure,
                format!(
                    "BudgetExceeded: destination buffer is {} bytes, needs {needed}. \
                     Call display_profile_icc_byte_len() first.",
                    dest.len()
                ),
            ));
        }
        // SAFETY: same invariant as fill_version_banner — sync call, JS thread only.
        let out = unsafe { dest.as_mut() };
        out[..needed].copy_from_slice(&bytes);
        Ok(u32::try_from(needed).unwrap_or(u32::MAX))
    })
}

/* -------------------------------------------------------------------------- */
/* The version banner, in both shapes                                         */
/* -------------------------------------------------------------------------- */

/// The core's version banner — the same string the WASM boundary returns, from the same
/// function, proving the two adapters wrap one core.
///
/// This is the **returns-a-value** shape, and it is sanctioned only because the payload
/// is a bounded diagnostic string of about thirty bytes. Anything that can grow with
/// document size uses [`fill_version_banner`] instead. ADR-012's rule is about *pixel*
/// buffers; applying it to a version string would be cargo-culting.
#[napi]
pub fn version_banner() -> Result<String> {
    guarded("version_banner", || Ok(psyclone_core::version_banner()))
}

/// The core's version.
#[napi]
pub fn core_version() -> Result<String> {
    guarded("core_version", || Ok(psyclone_core::version().to_owned()))
}

/// How many bytes [`fill_version_banner`] needs — half one of the fill-my-buffer pair.
///
/// The caller allocates exactly this much and passes it in. That is the whole protocol,
/// and it is the one every future codec entry point follows: `decode_raw_byte_len(path)`
/// then `fill_decoded_raw(path, dest)`.
#[napi]
pub fn version_banner_byte_len() -> Result<u32> {
    guarded("version_banner_byte_len", || {
        u32::try_from(psyclone_core::version_banner().len()).map_err(|_| {
            Error::new(
                Status::GenericFailure,
                "Internal: version banner length exceeds u32".to_owned(),
            )
        })
    })
}

/// **The reference implementation of ADR-012's fill-my-buffer discipline.**
///
/// `dest` borrows the caller's `Uint8Array` backing store — [`Uint8ArraySlice`] is
/// napi-rs's zero-copy view over it, as opposed to [`napi::bindgen_prelude::Uint8Array`]
/// which takes a reference on the JS value. Nothing is allocated on the native side and
/// nothing is handed to V8 to own. Returns the number of bytes written.
///
/// Refuses rather than truncates when `dest` is too small: a silent truncation in a
/// codec path is a corrupt image, and the failure mode has to be the same for a version
/// string as for a 500 MB layer or the discipline is not being taught by the code.
///
/// # Errors
///
/// `GenericFailure` when `dest.len() < version_banner_byte_len()`. The message names
/// both figures, per ADR-021 rule 4 (errors carry structured context, not just a
/// string).
#[napi]
pub fn fill_version_banner(mut dest: Uint8ArraySlice<'_>) -> Result<u32> {
    guarded("fill_version_banner", move || {
        let banner = psyclone_core::version_banner();
        let needed = banner.len();
        if dest.len() < needed {
            return Err(Error::new(
                Status::GenericFailure,
                format!(
                    "BudgetExceeded: destination buffer is {} bytes, needs {needed}. \
                     Call version_banner_byte_len() first — ADR-012's fill-my-buffer \
                     contract is that the CALLER allocates.",
                    dest.len()
                ),
            ));
        }
        // SAFETY: `Uint8ArraySlice::as_mut` is unsafe because JS could in principle
        // mutate the same backing store concurrently. It cannot here: Node-API calls
        // run on the JS thread, this function is synchronous and takes no callback, so
        // no JavaScript executes between this borrow and its end. The invariant is
        // upheld by the caller — `apps/desktop/src/main/native/nativeHostEntry.ts`
        // allocates the destination immediately before the call and shares it with
        // nothing.
        let out = unsafe { dest.as_mut() };
        out[..needed].copy_from_slice(banner.as_bytes());
        u32::try_from(needed).map_err(|_| {
            Error::new(
                Status::GenericFailure,
                "Internal: written length exceeds u32".to_owned(),
            )
        })
    })
}

/// Deliberately panic, to prove [`guarded`] contains it.
///
/// `09` §5 day 7's discipline — "Deliberately break each gate once to prove it fails" —
/// applied to a guarantee rather than a gate. ADR-027 records that this containment is
/// real on native and absent on wasm; a test that asserts the difference needs
/// something to call. Not exported to the host's API surface: `NativeAddonHost` never
/// routes to it, and it costs a few bytes in a binary that is already 100 MB of
/// Electron.
#[napi]
pub fn debug_force_panic() -> Result<()> {
    guarded("debug_force_panic", || {
        panic!("deliberate panic from psyclone-napi::debug_force_panic (ADR-021 rule 1)")
    })
}
