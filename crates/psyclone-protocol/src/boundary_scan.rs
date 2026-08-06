//! The scanner behind the generated boundary-crossing manifest — `09` §4 **P0-19**.
//!
//! Spec: [`08-Performance-and-Tech-Decisions.md` §B.4.5]:
//!
//! > "**Every generated binding function is wrapped, at build time, in a counter
//! > increment for its boundary class**, plus a byte count where a payload is passed."
//!
//! # Why a source scan rather than a proc-macro
//!
//! The wrapping has to be *mechanical*, because the failure this instrumentation exists
//! to catch — "someone added a per-layer call inside the composite loop" — is committed
//! by the same person who would forget to instrument the new call. A hand-maintained
//! list of instrumented functions is exactly as reliable as the memory of whoever adds
//! the next one.
//!
//! A procedural macro would be the tidier mechanism and is **not** available: it needs a
//! new crate plus `syn`/`quote`, and CLAUDE.md §8 makes any new dependency an
//! escalation, not an implementation detail. What is available without one is this: the
//! build script scans `crates/psyclone-wasm/src/lib.rs`, records every
//! `#[wasm_bindgen]`-exported function together with *whether its body routes through a
//! counting wrapper*, and a test asserts that every entry is instrumented. A new export
//! that forgets the wrapper does not fail quietly — it fails
//! `psyclone-protocol`'s `boundary_instrumentation` test by name.
//!
//! This module is compiled **twice on purpose**: once by `build.rs` (via `#[path]`) to
//! produce the manifest, and once into the crate so the test suite can run the same
//! scanner over synthetic sources. One implementation, two callers — a second copy in
//! the build script is how the check and the thing checked drift apart.
//!
//! It deliberately depends on nothing: no `syn`, no `serde`, no crate-internal types.

/// The wrappers that count a crossing. A body that calls one of these with its own
/// name as the site string is instrumented; anything else is not.
///
/// `psyclone-wasm` defines both: `guarded` for a fallible export (it also converts a
/// panic per ADR-021 rule 1), `counted` for an infallible one.
pub const COUNTING_WRAPPERS: [&str; 2] = ["guarded", "counted"];

/// One `#[wasm_bindgen]`-exported function found in the source.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ScannedFn {
    /// The exported function's name — also the JS name and the expected site string.
    pub name: String,
    /// The attribute's arguments, e.g. `start` in `#[wasm_bindgen(start)]`.
    pub attr_args: String,
    /// The counting wrapper the body calls, if any.
    pub wrapper: Option<String>,
    /// The site string passed to that wrapper, if any.
    pub site: Option<String>,
}

impl ScannedFn {
    /// `#[wasm_bindgen(start)]` — the module initialiser.
    ///
    /// Exempt from counting because it is not a crossing anyone can budget: it runs
    /// exactly once, during instantiation, before any frame exists.
    #[must_use]
    pub fn is_lifecycle(&self) -> bool {
        self.attr_args.split(',').any(|a| a.trim() == "start")
    }

    /// Whether this export increments the crossing counter for its own site.
    #[must_use]
    pub fn is_instrumented(&self) -> bool {
        if self.is_lifecycle() {
            return true;
        }
        match (&self.wrapper, &self.site) {
            (Some(w), Some(s)) => COUNTING_WRAPPERS.contains(&w.as_str()) && *s == self.name,
            _ => false,
        }
    }

    /// A sentence naming what is wrong, for the test's failure message. `None` when the
    /// function is instrumented.
    #[must_use]
    pub fn diagnosis(&self) -> Option<String> {
        if self.is_instrumented() {
            return None;
        }
        Some(match (&self.wrapper, &self.site) {
            (None, _) => format!(
                "`{}` is exported with #[wasm_bindgen] but its body calls none of {:?}. \
                 08 §B.4.5: every binding function is wrapped in a counter increment for \
                 its boundary class.",
                self.name, COUNTING_WRAPPERS
            ),
            (Some(w), Some(s)) => format!(
                "`{}` calls {w}(\"{s}\", …) — the site string must be the function's own \
                 name, or the HUD and the budget assertion will name the wrong call site \
                 (08 §B.4.5).",
                self.name
            ),
            (Some(w), None) => format!(
                "`{}` calls {w}(…) without a literal site string; 08 §B.4.5's assertion \
                 has to be able to name the offending call site.",
                self.name
            ),
        })
    }
}

/// Find every `#[wasm_bindgen]`-exported function in a Rust source file.
///
/// Comments and string literals are masked before any structural search, so a `pub fn`
/// inside a doc comment or a `{` inside a string cannot move the parse. Items inside
/// `extern` blocks are imports rather than exports and are skipped; so is
/// `#[cfg(test)] mod tests`.
#[must_use]
pub fn scan_wasm_exports(src: &str) -> Vec<ScannedFn> {
    let masked = mask_comments_and_strings(src);
    let bytes = masked.as_bytes();
    let mut out = Vec::new();
    let mut cursor = 0usize;

    while let Some(rel) = masked[cursor..].find("#[wasm_bindgen") {
        let attr_at = cursor + rel;
        let after_attr = attr_at + "#[wasm_bindgen".len();
        let attr_args = attribute_args(src, &masked, after_attr);

        // What item does this attribute decorate? Take the first item keyword that
        // follows. Anything that is not `pub fn` is not an exported call: an `extern`
        // block holds *imports*, and a `#[wasm_bindgen] pub struct` is a type.
        let rest = &masked[after_attr..];
        let candidates = [
            ("pub fn ", true),
            ("fn ", false),
            ("pub struct ", false),
            ("struct ", false),
            ("pub enum ", false),
            ("enum ", false),
            ("impl ", false),
            ("extern ", false),
        ];
        let first = candidates
            .iter()
            .filter_map(|(kw, is_export)| rest.find(kw).map(|i| (i, kw.len(), *is_export)))
            .min_by_key(|(i, _, _)| *i);

        let Some((offset, kw_len, is_export)) = first else {
            break;
        };
        if !is_export {
            cursor = after_attr;
            continue;
        }

        let name_start = after_attr + offset + kw_len;
        let name = read_ident(bytes, name_start);
        if name.is_empty() {
            cursor = name_start;
            continue;
        }

        // The body: from the first structural `{` after the signature to its match.
        let (wrapper, site) = match masked[name_start..].find('{') {
            Some(brace_rel) => {
                let open = name_start + brace_rel;
                match match_brace(bytes, open) {
                    Some(close) => find_wrapper_call(src, &masked, open, close),
                    None => (None, None),
                }
            }
            None => (None, None),
        };

        out.push(ScannedFn {
            name,
            attr_args,
            wrapper,
            site,
        });
        cursor = name_start;
    }

    out
}

/// Read the arguments of `#[wasm_bindgen(...)]`, or `""` when there are none.
fn attribute_args(src: &str, masked: &str, after_attr: usize) -> String {
    let bytes = masked.as_bytes();
    let mut i = after_attr;
    while i < bytes.len() && bytes[i].is_ascii_whitespace() {
        i += 1;
    }
    if i >= bytes.len() || bytes[i] != b'(' {
        return String::new();
    }
    let mut depth = 0i32;
    let start = i + 1;
    while i < bytes.len() {
        match bytes[i] {
            b'(' => depth += 1,
            b')' => {
                depth -= 1;
                if depth == 0 {
                    return src.get(start..i).unwrap_or_default().to_owned();
                }
            }
            _ => {}
        }
        i += 1;
    }
    String::new()
}

/// The identifier starting at `at`, skipping leading whitespace.
fn read_ident(bytes: &[u8], at: usize) -> String {
    let mut i = at;
    while i < bytes.len() && bytes[i].is_ascii_whitespace() {
        i += 1;
    }
    let start = i;
    while i < bytes.len() && (bytes[i].is_ascii_alphanumeric() || bytes[i] == b'_') {
        i += 1;
    }
    String::from_utf8_lossy(bytes.get(start..i).unwrap_or_default()).into_owned()
}

/// Index of the `}` matching the `{` at `open`, over already-masked bytes.
fn match_brace(bytes: &[u8], open: usize) -> Option<usize> {
    let mut depth = 0i32;
    let mut i = open;
    while i < bytes.len() {
        match bytes[i] {
            b'{' => depth += 1,
            b'}' => {
                depth -= 1;
                if depth == 0 {
                    return Some(i);
                }
            }
            _ => {}
        }
        i += 1;
    }
    None
}

/// Find the first counting-wrapper call inside `open..close` and the literal site
/// string it was given.
///
/// The search runs over the masked text (so a wrapper name mentioned in a comment does
/// not count) while the site string is read from the original (so the literal survives).
fn find_wrapper_call(
    src: &str,
    masked: &str,
    open: usize,
    close: usize,
) -> (Option<String>, Option<String>) {
    let body = masked.get(open..close).unwrap_or_default();
    let mut best: Option<(usize, &str)> = None;
    for w in COUNTING_WRAPPERS {
        let needle = format!("{w}(");
        let mut from = 0usize;
        while let Some(rel) = body[from..].find(&needle) {
            let at = from + rel;
            // Reject `self.guarded(` / `foo_guarded(`: the call must start a token.
            let prev = at
                .checked_sub(1)
                .and_then(|p| body.as_bytes().get(p).copied());
            let is_token_start =
                prev.is_none_or(|c| !(c.is_ascii_alphanumeric() || c == b'_' || c == b'.'));
            if is_token_start && best.is_none_or(|(b, _)| at < b) {
                best = Some((at, w));
                break;
            }
            from = at + needle.len();
        }
    }

    let Some((rel, wrapper)) = best else {
        return (None, None);
    };
    let args_at = open + rel + wrapper.len() + 1;
    (Some(wrapper.to_owned()), read_string_literal(src, args_at))
}

/// Read a `"…"` literal starting at or after `at`, skipping whitespace. `None` if the
/// next non-space token is not a string literal.
fn read_string_literal(src: &str, at: usize) -> Option<String> {
    let bytes = src.as_bytes();
    let mut i = at;
    while i < bytes.len() && bytes[i].is_ascii_whitespace() {
        i += 1;
    }
    if bytes.get(i) != Some(&b'"') {
        return None;
    }
    i += 1;
    let start = i;
    while i < bytes.len() {
        match bytes[i] {
            b'\\' => i += 2,
            b'"' => {
                return Some(String::from_utf8_lossy(src.as_bytes().get(start..i)?).into_owned());
            }
            _ => i += 1,
        }
    }
    None
}

/// Replace every comment and every string-literal *body* with spaces, preserving byte
/// offsets so the masked text can be searched and the original sliced with the result.
///
/// Handles line comments, nested block comments, escaped strings, raw strings with any
/// number of hashes, and byte strings. Character literals are recognised only in their
/// unambiguous form so that a lifetime (`'a`) is never mistaken for one.
#[must_use]
pub fn mask_comments_and_strings(src: &str) -> String {
    let b = src.as_bytes();
    let mut out: Vec<u8> = src.as_bytes().to_vec();
    let mut i = 0usize;

    let blank = |out: &mut Vec<u8>, from: usize, to: usize| {
        for slot in out.iter_mut().take(to.min(b.len())).skip(from) {
            if *slot != b'\n' {
                *slot = b' ';
            }
        }
    };

    while i < b.len() {
        match b[i] {
            b'/' if b.get(i + 1) == Some(&b'/') => {
                let start = i;
                while i < b.len() && b[i] != b'\n' {
                    i += 1;
                }
                blank(&mut out, start, i);
            }
            b'/' if b.get(i + 1) == Some(&b'*') => {
                let start = i;
                let mut depth = 0usize;
                while i < b.len() {
                    if b[i] == b'/' && b.get(i + 1) == Some(&b'*') {
                        depth += 1;
                        i += 2;
                    } else if b[i] == b'*' && b.get(i + 1) == Some(&b'/') {
                        depth -= 1;
                        i += 2;
                        if depth == 0 {
                            break;
                        }
                    } else {
                        i += 1;
                    }
                }
                blank(&mut out, start, i);
            }
            b'r' | b'b' if is_raw_string_start(b, i) => {
                let (body_start, body_end, end) = raw_string_span(b, i);
                blank(&mut out, body_start, body_end);
                i = end;
            }
            b'"' => {
                let start = i + 1;
                i += 1;
                while i < b.len() {
                    match b[i] {
                        b'\\' => i += 2,
                        b'"' => break,
                        _ => i += 1,
                    }
                }
                blank(&mut out, start, i.min(b.len()));
                i += 1;
            }
            b'\'' if is_char_literal(b, i) => {
                let start = i;
                i += 1;
                while i < b.len() && b[i] != b'\'' {
                    i += if b[i] == b'\\' { 2 } else { 1 };
                }
                i += 1;
                blank(&mut out, start + 1, (i - 1).min(b.len()));
            }
            _ => i += 1,
        }
    }

    String::from_utf8_lossy(&out).into_owned()
}

/// `r"`, `r#"`, `br"`, `br#…"` — the start of a raw string.
fn is_raw_string_start(b: &[u8], i: usize) -> bool {
    let mut j = i;
    if b[j] == b'b' {
        j += 1;
        if b.get(j) != Some(&b'r') {
            return false;
        }
    }
    if b.get(j) != Some(&b'r') {
        return false;
    }
    // A preceding identifier character means this is part of a name, not a literal.
    if i > 0 {
        let prev = b[i - 1];
        if prev.is_ascii_alphanumeric() || prev == b'_' {
            return false;
        }
    }
    j += 1;
    while b.get(j) == Some(&b'#') {
        j += 1;
    }
    b.get(j) == Some(&b'"')
}

/// `(body_start, body_end, index_after_literal)` for the raw string starting at `i`.
fn raw_string_span(b: &[u8], i: usize) -> (usize, usize, usize) {
    let mut j = i;
    if b[j] == b'b' {
        j += 1;
    }
    j += 1; // 'r'
    let hash_start = j;
    while b.get(j) == Some(&b'#') {
        j += 1;
    }
    let hashes = j - hash_start;
    j += 1; // the opening quote
    let body_start = j;
    while j < b.len() {
        if b[j] == b'"' {
            let mut k = j + 1;
            let mut seen = 0;
            while seen < hashes && b.get(k) == Some(&b'#') {
                k += 1;
                seen += 1;
            }
            if seen == hashes {
                return (body_start, j, k);
            }
        }
        j += 1;
    }
    (body_start, b.len(), b.len())
}

/// Distinguish `'x'` and `'\n'` from a lifetime such as `'static`.
fn is_char_literal(b: &[u8], i: usize) -> bool {
    match b.get(i + 1) {
        Some(b'\\') => true,
        Some(_) => b.get(i + 2) == Some(&b'\''),
        None => false,
    }
}
