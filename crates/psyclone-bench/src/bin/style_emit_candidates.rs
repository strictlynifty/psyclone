//! Emit style fidelity **candidates** (`case-NN.out.rgba`) — never goldens.
//!
//! Usage:
//!   cargo run -p psyclone-bench --bin style-emit-candidates -- [outdir] [size]
//! Default outdir: tests/golden/style-fidelity/candidates
//! Default size: 64

use std::env;
use std::path::PathBuf;

use psyclone_core::style::write_style_candidates;

fn main() {
    let mut args = env::args().skip(1);
    let out = args
        .next()
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("tests/golden/style-fidelity/candidates"));
    let size: u32 = args
        .next()
        .and_then(|s| s.parse().ok())
        .unwrap_or(64)
        .clamp(16, 512);

    match write_style_candidates(&out, size, size) {
        Ok(n) => {
            println!(
                "{{\"suite\":\"style_emit_candidates\",\"outDir\":{},\"files\":{},\"size\":{},\"wroteGoldens\":false}}",
                serde_json::to_string(&out.display().to_string())
                    .unwrap_or_else(|_| "\"?\"".into()),
                n,
                size
            );
        }
        Err(e) => {
            eprintln!("style-emit-candidates failed: {e}");
            std::process::exit(1);
        }
    }
}
