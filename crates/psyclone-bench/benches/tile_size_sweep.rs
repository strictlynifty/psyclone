//! **The ADR-013 sweep rig.** `09` §4 P0-24.
//!
//! Spec: **Spine A1** ("Still provisional until measured … benchmark 64/128/256 on a
//! representative document across CPU and GPU paths and lock the default with data"),
//! **ADR-013**, [`08-Performance-and-Tech-Decisions.md` §B.5],
//! [`10-Testing-Strategy.md` §10.1] (classified **one-shot**: "Not a gate — an
//! experiment, run on demand, result written back into ADR-013").
//!
//! `09` §4 Phase 0 exit criterion 8:
//!
//! ```text
//! cargo bench --bench tile_size_sweep -- --tile-size 64,128,256
//! ```
//!
//! "…runs to completion and emits a comparison table, even though the measured workload
//! is a synthetic memcpy stand-in."
//!
//! # Why this does not use criterion's harness
//!
//! criterion parses its own arguments and rejects `--tile-size`. The exit criterion
//! names that exact command line, so the bench brings its own `main` and its own
//! statistics — which are `10` §10.2's statistics (median and MAD, warmup discarded,
//! outliers rejected), not a second opinion.
//!
//! # Why the rig exists before there is anything to measure
//!
//! Because `tileSize` is a **per-store field** (Spine A1 rule 1), changing the default
//! later is a default change plus a migration note rather than a rewrite — but only if
//! nothing has hard-coded 128 in the meantime. This rig is the thing that will
//! eventually change it, so it is also the thing that proves nothing assumes it.

use std::time::Instant;

use psyclone_bench::{DEFAULT_REPS, DEFAULT_WARMUP, Summary, summarise};
use psyclone_core::tiles::{
    BitDepth, PERMITTED_TILE_SIZES, TileCoord, TileStore, TileStoreId, TileStoreSpec,
};

/// Total bytes each configuration moves, held constant across tile sizes so the
/// comparison is per-byte rather than per-tile. 16 MiB at RGBA8.
const TOTAL_BYTES: usize = 16 * 1024 * 1024;

fn main() {
    let sizes = parse_tile_sizes();
    println!("psyclone tile-size sweep — ADR-013 / Spine A1");
    println!(
        "workload: synthetic tile traffic, {} MiB per configuration, {DEFAULT_REPS} reps \
         ({DEFAULT_WARMUP} discarded)",
        TOTAL_BYTES / (1024 * 1024)
    );
    println!(
        "NOTE: Phase 0 has no compositor. 09 §4 exit criterion 8 calls this \"a synthetic\n\
         memcpy stand-in\" — it measures the access pattern, not the product. Do NOT write\n\
         a default back into ADR-013 from this run.\n"
    );

    let mut rows = Vec::new();
    for &tile_size in &sizes {
        for depth in [BitDepth::U8, BitDepth::F32] {
            rows.push(measure(tile_size, depth));
        }
    }

    print_table(&rows);
    write_json(&rows);
}

struct Row {
    tile_size: u16,
    depth: BitDepth,
    bytes_per_tile: usize,
    tiles_per_atlas_page: usize,
    tiles: usize,
    summary: Summary,
}

fn measure(tile_size: u16, depth: BitDepth) -> Row {
    let store = TileStore::new(
        TileStoreId(0),
        TileStoreSpec {
            tile_size,
            depth,
            ..TileStoreSpec::default()
        },
    )
    .unwrap_or_else(|e| panic!("tile_size {tile_size} rejected: {e}"));

    // Everything below is read from the store. Spine A1 rule 1 / CLAUDE.md §9: the
    // whole point of this rig is that it can vary the size, so it must never assume it.
    let bytes_per_tile = store.bytes_per_tile();
    let tiles = (TOTAL_BYTES / bytes_per_tile).max(1);
    let bpp = store.channel_count() as usize * store.depth().bytes_per_sample();

    let mut samples = Vec::with_capacity(DEFAULT_REPS);
    for _ in 0..DEFAULT_REPS {
        // Exercise the real store's allocation + COW path once per rep, then the bulk
        // synthetic traffic. The former is what Phase 1 will replace with real work.
        let mut s = TileStore::new(
            TileStoreId(0),
            TileStoreSpec {
                tile_size,
                depth,
                ..TileStoreSpec::default()
            },
        )
        .expect("permitted");
        let t0 = Instant::now();
        for i in 0..16_i32 {
            let _ = s
                .write(TileCoord {
                    col: i % 4,
                    row: i / 4,
                    level: 0,
                })
                .expect("write");
        }
        let checksum = psyclone_bench::synthetic_tile_traffic(tile_size, bpp, tiles);
        let elapsed = t0.elapsed().as_secs_f64() * 1000.0;
        std::hint::black_box(checksum);
        samples.push(elapsed);
    }

    Row {
        tile_size,
        depth,
        bytes_per_tile,
        tiles_per_atlas_page: store.tiles_per_atlas_page(),
        tiles,
        summary: summarise(&samples, DEFAULT_WARMUP),
    }
}

fn print_table(rows: &[Row]) {
    println!(
        "{:>5}  {:>5}  {:>12}  {:>10}  {:>8}  {:>10}  {:>10}  {:>8}",
        "tile", "depth", "bytes/tile", "tiles/page", "tiles", "p50 (ms)", "p95 (ms)", "MAD"
    );
    println!("{}", "-".repeat(84));
    let mut baseline_p50: Option<f64> = None;
    for r in rows {
        let depth = match r.depth {
            BitDepth::U8 => "u8",
            BitDepth::U16 => "u16",
            BitDepth::F32 => "f32",
        };
        match &r.summary {
            Summary::Ok { p50, p95, mad, .. } => {
                if r.tile_size == 128 && r.depth == BitDepth::U8 {
                    baseline_p50 = Some(*p50);
                }
                let rel = baseline_p50.map_or(String::new(), |b| {
                    if b > 0.0 {
                        format!("  ({:+.1}% vs 128/u8)", 100.0 * (p50 / b - 1.0))
                    } else {
                        String::new()
                    }
                });
                println!(
                    "{:>5}  {:>5}  {:>12}  {:>10}  {:>8}  {:>10.3}  {:>10.3}  {:>8.3}{rel}",
                    r.tile_size,
                    depth,
                    r.bytes_per_tile,
                    r.tiles_per_atlas_page,
                    r.tiles,
                    p50,
                    p95,
                    mad
                );
            }
            Summary::Unreliable { dropped, n } => {
                println!(
                    "{:>5}  {:>5}  {:>12}  {:>10}  {:>8}  {:>10}  {:>10}  {:>8}   \
                     UNRELIABLE ({dropped}/{n} dropped)",
                    r.tile_size,
                    depth,
                    r.bytes_per_tile,
                    r.tiles_per_atlas_page,
                    r.tiles,
                    "-",
                    "-",
                    "-"
                );
            }
        }
    }
    println!(
        "\nSpine A1 rule 5, for cross-checking the bytes/tile column at 128×128:\n  \
         RGBA8 = 64 KiB · RGBA16F = 128 KiB · RGBA32F = 256 KiB"
    );
}

fn write_json(rows: &[Row]) {
    let entries: Vec<String> = rows
        .iter()
        .map(|r| {
            let (p50, p95, mad, status) = match &r.summary {
                Summary::Ok { p50, p95, mad, .. } => (*p50, *p95, *mad, "OK"),
                Summary::Unreliable { .. } => (0.0, 0.0, 0.0, "UNRELIABLE"),
            };
            format!(
                r#"    {{"tileSize":{},"depth":"{:?}","bytesPerTile":{},"tilesPerAtlasPage":{},"tiles":{},"p50Ms":{p50:.6},"p95Ms":{p95:.6},"mad":{mad:.6},"status":"{status}"}}"#,
                r.tile_size, r.depth, r.bytes_per_tile, r.tiles_per_atlas_page, r.tiles
            )
        })
        .collect();

    let json = format!(
        "{{\n  \"benchmark\": \"tile-size-sweep\",\n  \"gate\": false,\n  \"note\": \"10 §10.1 classifies this as one-shot: an experiment, not a gate. Synthetic workload — see 09 §4 Phase 0 exit criterion 8.\",\n  \"rows\": [\n{}\n  ]\n}}\n",
        entries.join(",\n")
    );

    let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .ancestors()
        .find(|p| p.join("pnpm-workspace.yaml").is_file())
        .map(|root| root.join("bench/tile-size-sweep.json"));
    if let Some(path) = path {
        if let Some(parent) = path.parent() {
            let _ = std::fs::create_dir_all(parent);
        }
        match std::fs::write(&path, json) {
            Ok(()) => println!("\nwrote {}", path.display()),
            Err(e) => eprintln!("\ncould not write sweep JSON: {e}"),
        }
    }
}

/// Parse `--tile-size 64,128,256`. Tolerates cargo's `--bench` and criterion-style
/// flags so the documented command line works verbatim.
fn parse_tile_sizes() -> Vec<u16> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let mut i = 0;
    while i < args.len() {
        if args[i] == "--tile-size" || args[i] == "--tile-sizes" {
            let Some(list) = args.get(i + 1) else {
                eprintln!("--tile-size expects a comma-separated list, e.g. 64,128,256");
                std::process::exit(2);
            };
            let mut out = Vec::new();
            for part in list.split(',') {
                match part.trim().parse::<u16>() {
                    Ok(v) if PERMITTED_TILE_SIZES.contains(&v) => out.push(v),
                    Ok(v) => {
                        // Spine A1 rule 3. Sweeping a size the product forbids would
                        // produce a number nobody may act on.
                        eprintln!(
                            "tile size {v} is outside Spine A1 rule 3's permitted set \
                             {PERMITTED_TILE_SIZES:?}"
                        );
                        std::process::exit(2);
                    }
                    Err(e) => {
                        eprintln!("could not parse tile size {part:?}: {e}");
                        std::process::exit(2);
                    }
                }
            }
            return out;
        }
        i += 1;
    }
    PERMITTED_TILE_SIZES.to_vec()
}
