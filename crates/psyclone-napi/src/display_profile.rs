//! Display ICC profile access — **P5-11**.
//! ColorSync / GetICMProfile / colord — with honest Wayland-unavailable path.
//!
//! Windows: real `GetICMProfileW` → profile path → file bytes (no extra crate; gdi32 FFI).
//! Other hosts: probe path is honest; byte read remains platform-gated.

#![allow(missing_docs)]

/// Result of probing the display profile.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum DisplayProfileStatus {
    /// ICC bytes available (host filled buffer).
    Available {
        byte_len: usize,
        source: &'static str,
    },
    /// Platform has no API we can use (Wayland without colord, headless, etc.).
    Unavailable { reason: &'static str },
}

/// Probe display profile availability. On Windows, attempts a real ICM path read.
#[must_use]
pub fn probe_display_profile() -> DisplayProfileStatus {
    match read_display_profile_icc() {
        Ok(bytes) if !bytes.is_empty() => DisplayProfileStatus::Available {
            byte_len: bytes.len(),
            source: profile_source_label(),
        },
        Ok(_) => DisplayProfileStatus::Unavailable {
            reason: "display ICC path resolved but file was empty",
        },
        Err(reason) => {
            // Keep platform-specific probe for when read is not implemented yet.
            #[cfg(target_os = "linux")]
            {
                if std::env::var_os("WAYLAND_DISPLAY").is_some()
                    && std::env::var_os("DISPLAY").is_none()
                {
                    return DisplayProfileStatus::Unavailable {
                        reason: "display ICC unavailable on pure Wayland without colord integration",
                    };
                }
            }
            DisplayProfileStatus::Unavailable { reason }
        }
    }
}

/// Read raw ICC profile bytes for the primary display, if available.
///
/// # Errors
///
/// Returns a static reason when the platform cannot supply ICC bytes.
pub fn read_display_profile_icc() -> Result<Vec<u8>, &'static str> {
    #[cfg(target_os = "windows")]
    {
        win::read_primary_display_icc()
    }
    #[cfg(target_os = "macos")]
    {
        macos::read_primary_display_icc()
    }
    #[cfg(target_os = "linux")]
    {
        linux::read_primary_display_icc()
    }
    #[cfg(not(any(target_os = "windows", target_os = "macos", target_os = "linux")))]
    {
        Err("display profile not supported on this target")
    }
}

/// Validate ICC header magic (`acsp` at offset 36).
fn validate_icc(bytes: &[u8]) -> Result<Vec<u8>, &'static str> {
    if bytes.len() < 128 {
        return Err("ICC profile too small to be valid");
    }
    if bytes.get(36..40) != Some(b"acsp") {
        return Err("ICC file missing acsp magic (not a valid ICC profile)");
    }
    Ok(bytes.to_vec())
}

fn profile_source_label() -> &'static str {
    #[cfg(target_os = "windows")]
    {
        "windows-icm"
    }
    #[cfg(target_os = "macos")]
    {
        "colorsync"
    }
    #[cfg(target_os = "linux")]
    {
        "linux-icc-or-colord"
    }
    #[cfg(not(any(target_os = "windows", target_os = "macos", target_os = "linux")))]
    {
        "unknown"
    }
}

/// User-facing message when profile is unavailable (never silently proof a lie).
#[must_use]
pub fn unavailable_user_message(reason: &str) -> String {
    format!(
        "Display colour profile unavailable ({reason}). Soft-proofing uses sRGB assumptions — not your calibrated display."
    )
}

#[cfg(target_os = "windows")]
mod win {
    //! GetICMProfileW + read file — GDI32 only (ADR-025: no new crate).

    use std::ffi::OsString;
    use std::fs;
    use std::os::windows::ffi::OsStringExt;
    use std::ptr;

    type Hdc = *mut core::ffi::c_void;
    type Hwnd = *mut core::ffi::c_void;

    #[link(name = "gdi32")]
    unsafe extern "system" {
        fn CreateDCA(
            lpszdriver: *const u8,
            lpszdevice: *const u8,
            lpszoutput: *const u8,
            lpinitdata: *const core::ffi::c_void,
        ) -> Hdc;
        fn DeleteDC(hdc: Hdc) -> i32;
        fn GetICMProfileW(hdc: Hdc, p_buf_size: *mut u32, psz_filename: *mut u16) -> i32;
    }

    #[link(name = "user32")]
    unsafe extern "system" {
        fn GetDC(hwnd: Hwnd) -> Hdc;
        fn ReleaseDC(hwnd: Hwnd, hdc: Hdc) -> i32;
    }

    pub fn read_primary_display_icc() -> Result<Vec<u8>, &'static str> {
        // Prefer screen DC; fall back to DISPLAY device context.
        let hdc_screen = unsafe { GetDC(ptr::null_mut()) };
        let (hdc, release_screen) = if hdc_screen.is_null() {
            let hdc =
                unsafe { CreateDCA(b"DISPLAY\0".as_ptr(), ptr::null(), ptr::null(), ptr::null()) };
            if hdc.is_null() {
                return Err("GetDC/CreateDC failed for primary display");
            }
            (hdc, false)
        } else {
            (hdc_screen, true)
        };

        let path = match icm_profile_path(hdc) {
            Ok(p) => p,
            Err(e) => {
                free_dc(hdc, release_screen);
                return Err(e);
            }
        };
        free_dc(hdc, release_screen);

        let bytes = fs::read(&path).map_err(|_| "failed to read ICM profile file")?;
        super::validate_icc(&bytes)
    }

    fn free_dc(hdc: Hdc, was_screen: bool) {
        unsafe {
            if was_screen {
                let _ = ReleaseDC(ptr::null_mut(), hdc);
            } else {
                let _ = DeleteDC(hdc);
            }
        }
    }

    fn icm_profile_path(hdc: Hdc) -> Result<std::path::PathBuf, &'static str> {
        unsafe {
            let mut size: u32 = 0;
            // First call: query required buffer length (characters, including NUL).
            let ok_query = GetICMProfileW(hdc, &mut size, ptr::null_mut());
            if ok_query == 0 && size == 0 {
                return Err("GetICMProfileW query failed (no display profile path)");
            }
            if size == 0 || size > 32_768 {
                return Err("GetICMProfileW returned invalid path length");
            }
            let mut buf = vec![0u16; size as usize];
            let ok = GetICMProfileW(hdc, &mut size, buf.as_mut_ptr());
            if ok == 0 {
                return Err("GetICMProfileW failed to fill profile path");
            }
            // Trim trailing NULs
            let end = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
            if end == 0 {
                return Err("GetICMProfileW returned empty path");
            }
            let os = OsString::from_wide(&buf[..end]);
            Ok(std::path::PathBuf::from(os))
        }
    }
}

#[cfg(target_os = "macos")]
mod macos {
    //! ColorSync / CoreGraphics — no extra crate (ADR-025).
    //!
    //! CGMainDisplayID → CGDisplayCopyColorSpace → CGColorSpaceCopyICCData.

    use std::ptr;

    type CgDirectDisplayId = u32;
    type CgColorSpaceRef = *mut core::ffi::c_void;
    type CfDataRef = *const core::ffi::c_void;
    type CfTypeRef = *const core::ffi::c_void;

    #[link(name = "CoreGraphics", kind = "framework")]
    unsafe extern "C" {
        fn CGMainDisplayID() -> CgDirectDisplayId;
        fn CGDisplayCopyColorSpace(display: CgDirectDisplayId) -> CgColorSpaceRef;
        fn CGColorSpaceCopyICCData(space: CgColorSpaceRef) -> CfDataRef;
    }

    #[link(name = "CoreFoundation", kind = "framework")]
    unsafe extern "C" {
        fn CFDataGetLength(the_data: CfDataRef) -> isize;
        fn CFDataGetBytePtr(the_data: CfDataRef) -> *const u8;
        fn CFRelease(cf: CfTypeRef);
    }

    pub fn read_primary_display_icc() -> Result<Vec<u8>, &'static str> {
        unsafe {
            let display = CGMainDisplayID();
            let space = CGDisplayCopyColorSpace(display);
            if space.is_null() {
                return Err("CGDisplayCopyColorSpace returned null");
            }
            let data = CGColorSpaceCopyICCData(space);
            CFRelease(space as CfTypeRef);
            if data.is_null() {
                return Err("CGColorSpaceCopyICCData returned null (no ICC for display space)");
            }
            let len = CFDataGetLength(data);
            if len < 128 {
                CFRelease(data as CfTypeRef);
                return Err("ColorSync ICC data too small");
            }
            let ptr = CFDataGetBytePtr(data);
            if ptr.is_null() {
                CFRelease(data as CfTypeRef);
                return Err("CFDataGetBytePtr null");
            }
            let slice = std::slice::from_raw_parts(ptr, len as usize);
            let out = super::validate_icc(slice);
            CFRelease(data as CfTypeRef);
            out
        }
    }
}

#[cfg(target_os = "linux")]
mod linux {
    //! X11 root `_ICC_PROFILE` atom via libX11 (dlopen) — no new crate.
    //! Pure Wayland without DISPLAY remains unavailable (honest).

    use std::ffi::CString;
    use std::os::raw::{c_char, c_int, c_long, c_ulong, c_void};
    use std::ptr;

    type Display = c_void;
    type Window = c_ulong;
    type Atom = c_ulong;
    type Status = c_int;

    const SUCCESS: Status = 0;

    type XOpenDisplayFn = unsafe extern "C" fn(*const c_char) -> *mut Display;
    type XCloseDisplayFn = unsafe extern "C" fn(*mut Display) -> c_int;
    type XDefaultRootWindowFn = unsafe extern "C" fn(*mut Display) -> Window;
    type XInternAtomFn = unsafe extern "C" fn(*mut Display, *const c_char, c_int) -> Atom;
    type XGetWindowPropertyFn = unsafe extern "C" fn(
        *mut Display,
        Window,
        Atom,
        c_long,
        c_long,
        c_int,
        Atom,
        *mut Atom,
        *mut c_int,
        *mut c_ulong,
        *mut c_ulong,
        *mut *mut u8,
    ) -> Status;
    type XFreeFn = unsafe extern "C" fn(*mut c_void) -> c_int;

    #[link(name = "dl")]
    unsafe extern "C" {
        fn dlopen(filename: *const c_char, flag: c_int) -> *mut c_void;
        fn dlsym(handle: *mut c_void, symbol: *const c_char) -> *mut c_void;
        fn dlclose(handle: *mut c_void) -> c_int;
    }

    const RTLD_NOW: c_int = 2;

    pub fn read_primary_display_icc() -> Result<Vec<u8>, &'static str> {
        if std::env::var_os("WAYLAND_DISPLAY").is_some() && std::env::var_os("DISPLAY").is_none() {
            return Err("display ICC unavailable on pure Wayland without colord integration");
        }
        if std::env::var_os("DISPLAY").is_none() {
            return Err("DISPLAY unset — cannot read X11 _ICC_PROFILE");
        }
        unsafe { read_x11_icc_profile() }
    }

    unsafe fn read_x11_icc_profile() -> Result<Vec<u8>, &'static str> {
        let lib_name = CString::new("libX11.so.6").map_err(|_| "CString")?;
        // SAFETY: `lib_name` is a NUL-terminated C string. `dlopen` returns null on
        // failure, and that result is checked before the handle is used.
        let handle = unsafe { dlopen(lib_name.as_ptr(), RTLD_NOW) };
        if handle.is_null() {
            // Fallback common soname.
            let lib2 = CString::new("libX11.so").map_err(|_| "CString")?;
            // SAFETY: `lib2` is a NUL-terminated C string. A null result is checked below.
            let handle2 = unsafe { dlopen(lib2.as_ptr(), RTLD_NOW) };
            if handle2.is_null() {
                return Err("libX11 not available (no X11 _ICC_PROFILE path)");
            }
            // SAFETY: `handle2` is a live `dlopen` handle. `with_x11` closes it.
            return unsafe { with_x11(handle2) };
        }
        // SAFETY: `handle` is a live `dlopen` handle. `with_x11` closes it.
        unsafe { with_x11(handle) }
    }

    unsafe fn with_x11(handle: *mut c_void) -> Result<Vec<u8>, &'static str> {
        macro_rules! sym {
            ($name:expr, $t:ty) => {{
                let n = CString::new($name).map_err(|_| "CString")?;
                // SAFETY: `n` is a NUL-terminated symbol name. `dlsym` returns null
                // when libX11 does not export that symbol; the caller closes the
                // library and returns in that case.
                let p = unsafe { dlsym(handle, n.as_ptr()) };
                if p.is_null() {
                    // SAFETY: `handle` is the `dlopen` handle this function owns and
                    // has not closed yet.
                    unsafe { dlclose(handle) };
                    return Err(concat!("missing X11 symbol ", $name));
                }
                // SAFETY: `p` is a non-null symbol loaded from libX11. `$t` is the
                // `unsafe extern "C" fn` type of that X11 symbol, so the pointer and
                // the function type share one ABI. The pointer is only called later
                // with arguments that match that signature.
                unsafe { std::mem::transmute::<*mut c_void, $t>(p) }
            }};
        }
        let x_open: XOpenDisplayFn = sym!("XOpenDisplay", XOpenDisplayFn);
        let x_close: XCloseDisplayFn = sym!("XCloseDisplay", XCloseDisplayFn);
        let x_root: XDefaultRootWindowFn = sym!("XDefaultRootWindow", XDefaultRootWindowFn);
        let x_atom: XInternAtomFn = sym!("XInternAtom", XInternAtomFn);
        let x_get: XGetWindowPropertyFn = sym!("XGetWindowProperty", XGetWindowPropertyFn);
        let x_free: XFreeFn = sym!("XFree", XFreeFn);

        // SAFETY: `x_open` is XOpenDisplay. A null display name opens the display
        // named by `DISPLAY`. A null return is checked before the pointer is used.
        let dpy = unsafe { x_open(ptr::null()) };
        if dpy.is_null() {
            // SAFETY: `handle` is still the live `dlopen` handle. XOpenDisplay failed,
            // so there is no `Display` to close.
            unsafe { dlclose(handle) };
            return Err("XOpenDisplay failed");
        }
        // SAFETY: `dpy` is the non-null `Display` opened just above.
        let root = unsafe { x_root(dpy) };
        let atom_name = CString::new("_ICC_PROFILE").map_err(|_| "CString")?;
        // SAFETY: `dpy` is open and `atom_name` is a NUL-terminated C string.
        // `only_if_exists` stays 1, as in the previous call.
        let prop = unsafe { x_atom(dpy, atom_name.as_ptr(), 1) }; // only_if_exists
        if prop == 0 {
            // SAFETY: `dpy` is the `Display` opened above and `handle` is still open.
            unsafe { x_close(dpy) };
            unsafe { dlclose(handle) };
            return Err("X11 root has no _ICC_PROFILE atom");
        }

        let mut actual_type: Atom = 0;
        let mut actual_format: c_int = 0;
        let mut nitems: c_ulong = 0;
        let mut bytes_after: c_ulong = 0;
        let mut prop_ret: *mut u8 = ptr::null_mut();
        // offset 0, length large enough for multi-MB profiles (in 32-bit units).
        // SAFETY: `dpy` is open, `root` came from XDefaultRootWindow on that display,
        // and `prop` is a non-zero atom. The out-pointers all point at local variables.
        // Offset and length are the same values as before (0 and 1024×1024).
        let status = unsafe {
            x_get(
                dpy,
                root,
                prop,
                0,
                1024 * 1024,
                0,
                0, // AnyPropertyType
                &mut actual_type,
                &mut actual_format,
                &mut nitems,
                &mut bytes_after,
                &mut prop_ret,
            )
        };
        if status != SUCCESS || prop_ret.is_null() || nitems == 0 {
            if !prop_ret.is_null() {
                // SAFETY: `prop_ret` is the buffer XGetWindowProperty allocated.
                // XFree is the matching release.
                unsafe { x_free(prop_ret as *mut c_void) };
            }
            // SAFETY: `dpy` and `handle` are the resources opened above.
            unsafe { x_close(dpy) };
            unsafe { dlclose(handle) };
            return Err("XGetWindowProperty _ICC_PROFILE failed or empty");
        }
        // format is bits per item; ICC is typically 8-bit bytes.
        let byte_len = if actual_format == 8 {
            nitems as usize
        } else if actual_format == 32 {
            (nitems as usize).saturating_mul(4)
        } else {
            nitems as usize
        };
        // SAFETY: XGetWindowProperty wrote `nitems` values of `actual_format` bits
        // at `prop_ret`. `byte_len` is that span in bytes, and it is non-zero here.
        // `validate_icc` copies what it keeps before the buffer is freed below.
        let slice = unsafe { std::slice::from_raw_parts(prop_ret, byte_len) };
        let out = super::validate_icc(slice);
        // SAFETY: `prop_ret` is the buffer just read; XFree releases it. `dpy` and
        // `handle` are the resources opened above and are closed once, here.
        unsafe { x_free(prop_ret as *mut c_void) };
        unsafe { x_close(dpy) };
        unsafe { dlclose(handle) };
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn probe_does_not_panic() {
        let _ = probe_display_profile();
    }

    #[test]
    fn message_is_honest() {
        let m = unavailable_user_message("wayland");
        assert!(m.contains("unavailable"));
        assert!(m.contains("sRGB"));
    }

    #[test]
    fn read_or_honest_err_on_this_host() {
        match read_display_profile_icc() {
            Ok(bytes) => {
                assert!(bytes.len() >= 128);
                assert_eq!(&bytes[36..40], b"acsp");
            }
            Err(reason) => {
                assert!(!reason.is_empty());
                // Must not claim success without bytes.
                match probe_display_profile() {
                    DisplayProfileStatus::Available { byte_len, .. } => {
                        // If probe says available, read should have succeeded.
                        assert!(byte_len > 0);
                    }
                    DisplayProfileStatus::Unavailable { .. } => {}
                }
            }
        }
    }
}
