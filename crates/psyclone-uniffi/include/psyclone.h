/*
 * psyclone.h — the C ABI of `psyclone-uniffi`, the ADR-011 escape hatch.
 *
 * Spec: ADR-011, 03-Architecture-Overview.md §12.3, 09 §4 P0-14.
 *
 * This header is HAND-WRITTEN and is part of the ABI contract. P0-14's recorded
 * decision is that this crate does not take the `uniffi` dependency until there is a
 * Swift consumer to serve (see crates/psyclone-uniffi/src/lib.rs), so there is no
 * generator to keep it honest — `tools/release/build-xcframework.sh --check` does that
 * instead, on every OS, by asserting that every `#[unsafe(no_mangle)]` symbol in the
 * crate appears here and vice versa.
 *
 * Nothing consumes this yet, by design. 10 §13.3: "the escape hatch is insurance only
 * while it compiles, and finding out in a day beats month 18."
 *
 * ERROR CODES are 03 §6.6's published `PsyErrorCode` table (ADR-021 rule 2: a stable
 * u32 per variant, assigned once and never reused). The ones this ABI can return:
 *
 *   0     PSYCLONE_OK
 *   1001  InvalidDocument   — a required pointer was null
 *   1007  BudgetExceeded    — the destination buffer is too small
 *   1013  Internal          — a panic was caught (ADR-021 rule 1, real on iOS per
 *                             ADR-028's `panic = "unwind"`)
 */

#ifndef PSYCLONE_H
#define PSYCLONE_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define PSYCLONE_OK 0

/*
 * The version banner, e.g. "core 0.1.0 (native-macos)".
 *
 * Returns a NUL-terminated string the CALLER owns; free it with psyclone_string_free.
 * Returns NULL only if a panic was contained.
 *
 * Prefer psyclone_fill_version_banner: it needs no matching free.
 */
char *psyclone_version_banner(void);

/* The core crate version, e.g. "0.1.0". Owned by the caller; see above. */
char *psyclone_core_version(void);

/* Free a string returned by this library. Tolerates NULL. */
void psyclone_string_free(char *ptr);

/*
 * How many bytes psyclone_fill_version_banner writes, excluding any NUL terminator.
 * Returns 0 only if a panic was contained.
 */
size_t psyclone_version_banner_len(void);

/*
 * Fill-my-buffer (ADR-012's discipline, applied to this ABI for one shape across both
 * native adapters). The caller allocates `dst` with capacity `cap`; the library writes
 * into it and reports the byte count through `out_written`.
 *
 * Refuses rather than truncates: a short buffer returns 1007 (BudgetExceeded), sets
 * *out_written to 0, and leaves `dst` untouched.
 */
int32_t psyclone_fill_version_banner(uint8_t *dst, size_t cap, size_t *out_written);

/*
 * 1 when `catch_unwind` containment is real in this build, 0 otherwise (ADR-027 /
 * ADR-028). Read it rather than inferring it from the platform.
 */
int32_t psyclone_panic_containment(void);

/*
 * Deliberately panics; returns 1013 (Internal) when containment works. Exists so a test
 * can assert the guarantee rather than assume it (09 §5 day 7).
 */
int32_t psyclone_debug_force_panic(void);

#ifdef __cplusplus
} /* extern "C" */
#endif

#endif /* PSYCLONE_H */
