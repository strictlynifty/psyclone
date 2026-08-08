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
    Available { byte_len: usize, source: &'static str },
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
        return win::read_primary_display_icc();
    }
    #[cfg(target_os = "macos")]
    {
        // ColorSync via CoreGraphics is host work; no silent sRGB lie.
        Err("ColorSync ICC byte read not yet wired on this build (path reserved)")
    }
    #[cfg(target_os = "linux")]
    {
        if std::env::var_os("WAYLAND_DISPLAY").is_some()
            && std::env::var_os("DISPLAY").is_none()
        {
            return Err("display ICC unavailable on pure Wayland without colord integration");
        }
        // X11 `_ICC_PROFILE` atom needs xcb; not wired without a dependency.
        Err("linux ICC via colord/_ICC_PROFILE not yet wired (no silent fallback)")
    }
    #[cfg(not(any(target_os = "windows", target_os = "macos", target_os = "linux")))]
    {
        Err("display profile not supported on this target")
    }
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

    use std::fs;
    use std::os::windows::ffi::OsStringExt;
    use std::ffi::OsString;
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
            let hdc = unsafe {
                CreateDCA(
                    b"DISPLAY\0".as_ptr(),
                    ptr::null(),
                    ptr::null(),
                    ptr::null(),
                )
            };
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
        if bytes.len() < 128 {
            // ICC header is 128 bytes minimum.
            return Err("ICM profile file too small to be valid ICC");
        }
        // ICC magic 'acsp' at bytes 36..40
        if bytes.get(36..40) != Some(b"acsp") {
            return Err("ICM file missing acsp magic (not a valid ICC profile)");
        }
        Ok(bytes)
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
