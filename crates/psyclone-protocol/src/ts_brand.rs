//! The one place a TypeScript *branded string* is taught to `ts-rs`.
//!
//! Spec: **Spine §6** ("Core IDs: branded newtypes, never bare strings or numbers") and
//! [`04-Document-Model.md` §2.2].
//!
//! A brand is a TypeScript device — `string & { readonly __brand: "LayerId" }` — with no
//! Rust structure to derive from: on the Rust side the same idea is a newtype, which is a
//! different shape. So the `TS` impl is written rather than derived. It lives here, once,
//! because five types need it and because a hand-written trait impl repeated five times is
//! how the sixth one ends up subtly different.
//!
//! Writing it *here* rather than in the generator's hand-maintained template is what makes
//! these types **emitted artifacts**: `09` §4 Phase 0 exit criterion 14 requires
//! `packages/shared-types` to export `LayerId`, `FracIndex`, `LayerPosition` and `Patch`
//! "from the generator rather than by hand", and a type declared in the generator binary
//! is exactly the hand-written case that criterion excludes.

/// Implement [`ts_rs::TS`] for a Rust newtype whose TypeScript form is a branded string.
///
/// `$ty` is the Rust type, `$name` its TypeScript name, `$file` its output path relative
/// to `packages/shared-types/src`, and `$docs` the JSDoc block stamped above the
/// declaration (ts-rs writes `DOCS` verbatim, so it must be a complete comment ending in a
/// newline).
macro_rules! ts_brand {
    ($ty:ty, $name:expr, $file:literal, $docs:literal) => {
        impl ::ts_rs::TS for $ty {
            type WithoutGenerics = Self;
            const DOCS: ::core::option::Option<&'static str> = ::core::option::Option::Some($docs);

            fn ident() -> ::std::string::String {
                $name.to_owned()
            }
            fn name() -> ::std::string::String {
                $name.to_owned()
            }
            fn decl() -> ::std::string::String {
                ::std::format!(
                    "type {n} = string & {{ readonly __brand: \"{n}\" }};",
                    n = $name
                )
            }
            fn decl_concrete() -> ::std::string::String {
                <Self as ::ts_rs::TS>::decl()
            }
            fn inline() -> ::std::string::String {
                $name.to_owned()
            }
            /// A branded string has no fields, so `#[serde(flatten)]` over one is
            /// meaningless. Returning the inline form rather than panicking keeps
            /// ADR-021's no-panic rule intact: the mistake surfaces as a `tsc` error in
            /// CI's stage-0 typecheck instead of as a crash inside codegen.
            fn inline_flattened() -> ::std::string::String {
                <Self as ::ts_rs::TS>::inline()
            }
            fn output_path() -> ::core::option::Option<&'static ::std::path::Path> {
                ::core::option::Option::Some(::std::path::Path::new($file))
            }
        }
    };
}

pub(crate) use ts_brand;
