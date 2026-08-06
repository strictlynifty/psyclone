//! `cargo run -p psyclone-bench --bin seed-regression` — `09` §4 Phase 0 **exit
//! criterion 5**.
//!
//! > "`cargo run -p psyclone-bench --bin seed-regression` inserts a deliberate 25%
//! > slowdown into a benched function; CI **fails** on the next run and names the metric
//! > and the delta (`08` §B.4.6 gate 1)."
//!
//! # How it works, and why it is not a patch file
//!
//! `09` §4's demo script suggests `git apply tools/perf-report/seed-regression.patch`.
//! A committed patch rots the moment the benched function is edited. This binary does
//! the same job by writing a **synthetic bench result** into the samples file that
//! `tools/perf-report/gate.mjs` reads, with every metric inflated by the requested
//! factor. The gate then runs unmodified, against unmodified history, and either fails
//! or does not — which is the property the exit criterion is actually testing.
//!
//! It is deliberately loud and refuses to run without `--yes`, because a seeded
//! regression left in `bench/current.json` would poison the next real run.

use std::path::{Path, PathBuf};
use std::process::ExitCode;

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let confirmed = args.iter().any(|a| a == "--yes");
    let factor = args
        .windows(2)
        .find(|w| w[0] == "--factor")
        .and_then(|w| w[1].parse::<f64>().ok())
        .unwrap_or(1.25);
    let clean = args.iter().any(|a| a == "--clean");

    let Some(root) = repo_root() else {
        eprintln!("seed-regression: could not locate the workspace root");
        return ExitCode::FAILURE;
    };
    let out = root.join("bench/current.json");

    if clean {
        match std::fs::remove_file(&out) {
            Ok(()) => println!("seed-regression: removed {}", out.display()),
            Err(e) => println!("seed-regression: nothing to remove ({e})"),
        }
        return ExitCode::SUCCESS;
    }

    if !confirmed {
        eprintln!(
            "seed-regression: refusing without --yes.\n\n\
             This writes a FAKE bench result into bench/current.json so that\n\
             `pnpm bench:gate` fails. It exists to prove the gate works (09 §4 Phase 0\n\
             exit criterion 5). Run `--clean` afterwards.\n\n\
             usage: cargo run -p psyclone-bench --bin seed-regression -- --yes [--factor 1.25]\n\
                    cargo run -p psyclone-bench --bin seed-regression -- --clean"
        );
        return ExitCode::FAILURE;
    }

    // The metric names match bench/baseline.json. 08 B.5 owns the real list; Phase 0
    // has the two benches that exist.
    let benches = [
        "boundary-roundtrip/submit/256",
        "tile-store/repeat-write/128",
    ];
    let baseline = read_baseline(&root);

    let rows: Vec<String> = benches
        .iter()
        .map(|name| {
            let base = baseline.get(*name).copied().unwrap_or(1.0);
            let seeded = base * factor;
            // 15 identical samples: no noise, so 10 §10.2's MAD filter cannot rescue it
            // and the breach is unambiguous.
            let samples: Vec<String> = (0..15).map(|_| format!("{seeded:.6}")).collect();
            format!(
                r#"    {{"name":{name:?},"samples":[{}],"unit":"ms","seeded":true}}"#,
                samples.join(",")
            )
        })
        .collect();

    let json = format!(
        "{{\n  \"note\": \"SEEDED REGRESSION — written by `seed-regression`. Delete with --clean. 09 §4 Phase 0 exit criterion 5.\",\n  \"seeded\": true,\n  \"factor\": {factor},\n  \"benches\": [\n{}\n  ]\n}}\n",
        rows.join(",\n")
    );

    if let Some(parent) = out.parent()
        && let Err(e) = std::fs::create_dir_all(parent)
    {
        eprintln!("seed-regression: {e}");
        return ExitCode::FAILURE;
    }
    if let Err(e) = std::fs::write(&out, json) {
        eprintln!("seed-regression: {e}");
        return ExitCode::FAILURE;
    }

    println!(
        "seed-regression: wrote {} with every metric ×{factor:.2}\n\
         next: `pnpm bench:gate` must FAIL and name the metric and the delta\n\
         then:  cargo run -p psyclone-bench --bin seed-regression -- --clean",
        out.display()
    );
    ExitCode::SUCCESS
}

/// Read `bench/baseline.json`'s `p50` per metric, without a JSON dependency in this
/// binary — the file is ours and its shape is fixed by `tools/perf-report`.
fn read_baseline(root: &Path) -> std::collections::BTreeMap<String, f64> {
    let mut out = std::collections::BTreeMap::new();
    let Ok(text) = std::fs::read_to_string(root.join("bench/baseline.json")) else {
        return out;
    };
    let Ok(v) = serde_json::from_str::<serde_json::Value>(&text) else {
        return out;
    };
    if let Some(map) = v.get("benches").and_then(|b| b.as_object()) {
        for (k, entry) in map {
            if let Some(p50) = entry.get("p50Ms").and_then(serde_json::Value::as_f64) {
                out.insert(k.clone(), p50);
            }
        }
    }
    out
}

fn repo_root() -> Option<PathBuf> {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .ancestors()
        .find(|p| p.join("pnpm-workspace.yaml").is_file())
        .map(Path::to_path_buf)
}
