//! `psyclone-uniffi` — the native-SwiftUI escape hatch.
//!
//! Spec: **ADR-011** (iPadOS via WKWebView/Capacitor first, native SwiftUI shell as the
//! escape hatch), [`03-Architecture-Overview.md` §12.3], `09` §4 **P0-14**.
//!
//! # Why this exists before anything uses it
//!
//! `10` §13.3 makes `build:xcframework` a **required check** although nothing consumes
//! it: *"the escape hatch is insurance only while it compiles, and finding out in a day
//! beats month 18."* `03` §12.3 says the same, and `09` §4 Phase 0 exit criterion 12 is
//! the command. The crate's job in Phase 0 is to be in the build graph, with a surface
//! shaped the way the Swift shell would actually consume it.
//!
//! # P0-14's decision: **no `uniffi` dependency yet**
//!
//! P0-14 names a "uniffi stub". This crate deliberately exposes a plain `extern "C"`
//! ABI instead, and this is the decision the file previously deferred:
//!
//! - **ADR-011 already names the mechanism** — *"`uniffi-rs` for the API surface,
//!   **hand-rolled zero-copy for the pixel path**"*. The pixel path is the half that
//!   matters and it is hand-rolled by ADR-011's own ruling, so `uniffi` buys ergonomics
//!   on the *non*-pixel half only.
//! - **ADR-025's test** — *"if this package were abandoned tomorrow, what is our
//!   move?"* — is answerable for `uniffi` (write the header by hand; this file is the
//!   proof), which is precisely why the dependency is not worth taking before there is
//!   a Swift consumer to serve. Taking it now means a UDL or proc-macro scaffold, a
//!   build script and a bindgen step in CI, all maintained against nothing.
//! - **What `10` §13.3 requires is that the escape hatch keeps compiling.** A
//!   `staticlib` plus a checked C header satisfies that with a smaller surface than a
//!   generated one, and `tools/release/build-xcframework.sh --check` asserts the header
//!   and the ABI agree **on every OS**, not only on the macOS runner.
//!
//! This is recorded in `CHANGELOG.md` and reported rather than re-decided. The trigger
//! to revisit is stated in ADR-011: the day the escape hatch is actually pulled, a
//! Swift consumer exists and `uniffi`'s generated bindings become worth their cost.
//!
//! # The ABI shape
//!
//! Two disciplines, both borrowed deliberately rather than invented:
//!
//! 1. **Fill-my-buffer for anything that can grow** — the same rule ADR-012 forces on
//!    the napi addon. Here it is not the V8 cage that forces it but the same underlying
//!    fact: an FFI that allocates on one side and frees on the other needs a matched
//!    free for every allocation, and a Swift `UnsafeMutablePointer` the caller already
//!    owns needs none. One shape across both native adapters is worth more than a
//!    locally optimal one on each.
//! 2. **Status codes are `psyclone-protocol`'s published table**, not a parallel
//!    scheme. `PsyErrorCode::code()` is ADR-021 rule 2's "stable `u32` per variant,
//!    assigned once and never reused"; re-deriving numbers here would be a second table
//!    to keep in sync.
//!
//! # ADR-021 rule 1 holds here
//!
//! Unlike `wasm32-unknown-unknown` (ADR-027), `catch_unwind` genuinely contains a panic
//! on `aarch64-apple-ios` — ADR-028 keeps `panic = "unwind"` in the release profile for
//! exactly the two native adapters. Every exported function is wrapped, because
//! unwinding across `extern "C"` is undefined behaviour before it is impolite.

#![warn(missing_docs)]

use std::any::Any;
use std::ffi::{CString, c_char};
use std::panic::{AssertUnwindSafe, catch_unwind};

use psyclone_core::PsyErrorCode;

/// Success. Mirrors `PsyResult::Ok`; `psyclone-protocol`'s table starts at 1001, so 0
/// can never collide with an error code.
pub const PSYCLONE_OK: i32 = 0;

/// Convert a `PsyErrorCode` to the ABI's `i32`. Kept as one function so the ABI cannot
/// drift from `03` §6.6's published numbers.
#[must_use]
#[expect(
    clippy::cast_possible_wrap,
    reason = "the published table is 1001..=1013; wrapping is unreachable and a \
              saturating conversion would silently alias two codes"
)]
const fn status(code: PsyErrorCode) -> i32 {
    code.code() as i32
}

/// Run `f`, converting a panic into `Internal` rather than unwinding into Swift.
fn guarded<F: FnOnce() -> i32>(f: F) -> i32 {
    match catch_unwind(AssertUnwindSafe(f)) {
        Ok(code) => code,
        Err(payload) => {
            // The payload is dropped deliberately: there is nowhere to put it on this
            // ABI yet, and `03` §14.1's log bridge is the right home for it when the
            // Swift shell exists. Dropping it explicitly documents that choice.
            drop::<Box<dyn Any + Send>>(payload);
            status(PsyErrorCode::Internal)
        }
    }
}

/* -------------------------------------------------------------------------- */
/* Version banner — the owned-string shape                                    */
/* -------------------------------------------------------------------------- */

/// The core's version banner, as a NUL-terminated C string.
///
/// # Safety
///
/// The caller owns the returned pointer and must free it with
/// [`psyclone_string_free`]. Returns null if the banner contains an interior NUL, which
/// it cannot — but ADR-021's "no panic crosses the boundary" applies to every FFI, not
/// only the WASM one, so the impossible case is still a return value.
///
/// Prefer [`psyclone_fill_version_banner`] in new code: it needs no matching free.
#[unsafe(no_mangle)]
pub extern "C" fn psyclone_version_banner() -> *mut c_char {
    match catch_unwind(AssertUnwindSafe(|| {
        CString::new(psyclone_core::version_banner())
    })) {
        Ok(Ok(s)) => s.into_raw(),
        Ok(Err(_)) | Err(_) => std::ptr::null_mut(),
    }
}

/// Free a string returned by this library.
///
/// # Safety
///
/// `ptr` must be null, or a pointer previously returned by
/// [`psyclone_version_banner`] and not yet freed.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn psyclone_string_free(ptr: *mut c_char) {
    if ptr.is_null() {
        return;
    }
    // SAFETY: the caller contract above says `ptr` came from `CString::into_raw` in
    // this library and has not been freed. Reconstructing the `CString` hands
    // ownership back to Rust, which then drops it. Upheld by the Swift shell, which is
    // the only caller.
    drop(unsafe { CString::from_raw(ptr) });
}

/* -------------------------------------------------------------------------- */
/* Version banner — the fill-my-buffer shape                                  */
/* -------------------------------------------------------------------------- */

/// How many bytes [`psyclone_fill_version_banner`] will write, excluding any NUL.
///
/// The first half of the fill-my-buffer pair: the caller sizes its own allocation. Zero
/// is never a valid answer here, so `0` doubles as "a panic was contained".
#[unsafe(no_mangle)]
pub extern "C" fn psyclone_version_banner_len() -> usize {
    catch_unwind(AssertUnwindSafe(|| psyclone_core::version_banner().len())).unwrap_or(0)
}

/// Write the version banner into a caller-owned buffer.
///
/// Returns [`PSYCLONE_OK`], or a `PsyErrorCode` number from `03` §6.6's published
/// table: `BudgetExceeded` (1007) when `cap` is too small, `InvalidDocument` (1001)
/// when a required pointer is null, `Internal` (1013) when a panic was contained.
///
/// **Refuses rather than truncates.** A short buffer is a caller bug, and a silently
/// truncated payload in the pixel path this ABI is being shaped for is a corrupt image.
///
/// # Safety
///
/// `dst` must be non-null and valid for writes of `cap` bytes. `out_written` must be
/// non-null and valid for a `usize` write. Neither may alias the other. On any non-OK
/// return, `*out_written` is set to 0 and `dst` is untouched.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn psyclone_fill_version_banner(
    dst: *mut u8,
    cap: usize,
    out_written: *mut usize,
) -> i32 {
    guarded(|| {
        if out_written.is_null() {
            return status(PsyErrorCode::InvalidDocument);
        }
        // SAFETY: checked non-null immediately above; the caller contract requires it
        // to be valid for a `usize` write and non-aliasing.
        unsafe { *out_written = 0 };

        if dst.is_null() {
            return status(PsyErrorCode::InvalidDocument);
        }
        let banner = psyclone_core::version_banner();
        let needed = banner.len();
        if cap < needed {
            return status(PsyErrorCode::BudgetExceeded);
        }
        // SAFETY: `dst` is non-null and the caller contract makes it valid for `cap`
        // writes; `needed <= cap` was just checked, and `banner`'s bytes are a distinct
        // Rust-owned allocation so the ranges cannot overlap.
        unsafe { std::ptr::copy_nonoverlapping(banner.as_ptr(), dst, needed) };
        // SAFETY: as above.
        unsafe { *out_written = needed };
        PSYCLONE_OK
    })
}

/* -------------------------------------------------------------------------- */
/* Capability report                                                          */
/* -------------------------------------------------------------------------- */

/// The core version this library wraps, as a NUL-terminated C string.
///
/// # Safety
///
/// Free with [`psyclone_string_free`], as for [`psyclone_version_banner`].
#[unsafe(no_mangle)]
pub extern "C" fn psyclone_core_version() -> *mut c_char {
    match catch_unwind(AssertUnwindSafe(|| CString::new(psyclone_core::version()))) {
        Ok(Ok(s)) => s.into_raw(),
        Ok(Err(_)) | Err(_) => std::ptr::null_mut(),
    }
}

/// Whether `catch_unwind` containment is real in this build (ADR-027 / ADR-028).
///
/// `1` on every native target. The Swift shell reads it rather than inferring it from
/// the platform, for the same reason `NativeCaps.panicContainment` exists on the napi
/// side: if this ever reads `0` on iOS, ADR-021 rule 1 has been deleted by a profile
/// change and every guard in this file is decorative.
#[unsafe(no_mangle)]
pub extern "C" fn psyclone_panic_containment() -> i32 {
    i32::from(cfg!(panic = "unwind"))
}

/// Deliberately panic, to prove [`guarded`] contains it.
///
/// Returns `Internal` (1013). `09` §5 day 7's "deliberately break each gate once to
/// prove it fails", applied to a guarantee: ADR-027 says containment is real on native
/// and absent on wasm, and a test asserting that difference needs something to call.
#[unsafe(no_mangle)]
pub extern "C" fn psyclone_debug_force_panic() -> i32 {
    guarded(|| panic!("deliberate panic from psyclone-uniffi (ADR-021 rule 1)"))
}

#[cfg(test)]
#[allow(clippy::unwrap_used)]
mod tests {
    use super::*;

    #[test]
    fn banner_round_trips_through_the_c_abi() {
        let p = psyclone_version_banner();
        assert!(!p.is_null());
        // SAFETY: `p` was just produced by `CString::into_raw` above.
        let s = unsafe { std::ffi::CStr::from_ptr(p) }
            .to_str()
            .unwrap()
            .to_owned();
        assert!(s.starts_with("core 0.1.0 ("), "got {s}");
        // SAFETY: `p` is the pointer we just received and have not freed.
        unsafe { psyclone_string_free(p) };
    }

    #[test]
    fn core_version_round_trips() {
        let p = psyclone_core_version();
        assert!(!p.is_null());
        // SAFETY: just produced by `CString::into_raw`.
        let s = unsafe { std::ffi::CStr::from_ptr(p) }.to_str().unwrap();
        assert_eq!(s, "0.1.0");
        // SAFETY: ours, unfreed.
        unsafe { psyclone_string_free(p) };
    }

    #[test]
    fn string_free_tolerates_null() {
        // SAFETY: the contract explicitly permits null.
        unsafe { psyclone_string_free(std::ptr::null_mut()) };
    }

    #[test]
    fn fill_writes_exactly_the_reported_length() {
        let needed = psyclone_version_banner_len();
        assert!(needed > 0);

        let mut buf = vec![0u8; needed];
        let mut written = usize::MAX;
        // SAFETY: `buf` is valid for `needed` writes; `written` is a live local.
        let rc = unsafe { psyclone_fill_version_banner(buf.as_mut_ptr(), buf.len(), &mut written) };
        assert_eq!(rc, PSYCLONE_OK);
        assert_eq!(written, needed);
        assert_eq!(
            std::str::from_utf8(&buf).unwrap(),
            psyclone_core::version_banner()
        );
    }

    #[test]
    fn fill_refuses_a_short_buffer_rather_than_truncating() {
        let needed = psyclone_version_banner_len();
        let mut buf = vec![0xAAu8; needed - 1];
        let mut written = usize::MAX;
        // SAFETY: `buf` is valid for `needed - 1` writes.
        let rc = unsafe { psyclone_fill_version_banner(buf.as_mut_ptr(), buf.len(), &mut written) };
        assert_eq!(rc, PsyErrorCode::BudgetExceeded.code() as i32);
        assert_eq!(written, 0, "out_written must be zeroed on failure");
        assert!(
            buf.iter().all(|b| *b == 0xAA),
            "a refused fill must not touch the destination"
        );
    }

    #[test]
    fn fill_rejects_null_pointers() {
        let mut written = usize::MAX;
        // SAFETY: passing null for `dst` is exactly the contract being tested; the
        // function must check it before any dereference.
        let rc = unsafe { psyclone_fill_version_banner(std::ptr::null_mut(), 64, &mut written) };
        assert_eq!(rc, PsyErrorCode::InvalidDocument.code() as i32);
        assert_eq!(written, 0);

        let mut buf = [0u8; 64];
        // SAFETY: passing null for `out_written` is the contract being tested.
        let rc = unsafe {
            psyclone_fill_version_banner(buf.as_mut_ptr(), buf.len(), std::ptr::null_mut())
        };
        assert_eq!(rc, PsyErrorCode::InvalidDocument.code() as i32);
    }

    #[test]
    fn a_panic_is_contained_and_reported_as_internal() {
        // ADR-021 rule 1, and ADR-027's "the rule holds on the native targets". If this
        // ever fails on a native target, ADR-028's `panic = "unwind"` has been reverted.
        assert_eq!(psyclone_panic_containment(), 1);
        assert_eq!(
            psyclone_debug_force_panic(),
            PsyErrorCode::Internal.code() as i32
        );
    }

    #[test]
    fn status_numbers_are_the_published_table() {
        // `03` §6.6's table is the ABI. A renumbering here is a breaking change for the
        // Swift shell as much as for TypeScript.
        assert_eq!(PSYCLONE_OK, 0);
        assert_eq!(status(PsyErrorCode::BudgetExceeded), 1007);
        assert_eq!(status(PsyErrorCode::Internal), 1013);
    }
}
