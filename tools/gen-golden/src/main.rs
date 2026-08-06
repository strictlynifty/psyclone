//! `gen-golden` CLI — emit a reference image for a case id.
//!
//! Spec: [`10-Testing-Strategy.md` §5.2]. The output of this binary is the only thing
//! that may be blessed with `--origin reference-impl`, and `golden-bless` records this
//! crate's commit hash alongside it so the golden can be re-derived.
//!
//! Usage: `cargo run -p gen-golden -- <case-id> <out.png>`

use std::path::PathBuf;
use std::process::ExitCode;

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    match args.as_slice() {
        [id, out] => match gen_golden::generate(id) {
            Some(img) => match img.save_png(&PathBuf::from(out)) {
                Ok(()) => {
                    println!("gen-golden: wrote {out} for {id}");
                    ExitCode::SUCCESS
                }
                Err(e) => {
                    eprintln!("gen-golden: {e}");
                    ExitCode::FAILURE
                }
            },
            None => {
                eprintln!(
                    "gen-golden: unknown case {id}\nknown cases:\n{}",
                    gen_golden::known_cases()
                        .iter()
                        .map(|c| format!("  {c}"))
                        .collect::<Vec<_>>()
                        .join("\n")
                );
                ExitCode::FAILURE
            }
        },
        _ => {
            eprintln!("usage: gen-golden <case-id> <out.png>");
            ExitCode::FAILURE
        }
    }
}
