//! napi-rs link setup. Required for the `.node` cdylib to resolve N-API symbols
//! against the host process rather than a shared library (ADR-012, `03` §4 C07).

fn main() {
    napi_build::setup();
}
