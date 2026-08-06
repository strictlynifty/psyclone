//! Tile-store microbenches.
//!
//! Spec: [`08-Performance-and-Tech-Decisions.md` §B.5]; **Spine C5** (COW) and
//! **ADR-006**.
//!
//! Two numbers matter here and they pull in opposite directions, which is why both are
//! benched: the cost of a write that **clones** (the COW point, paid once per tile per
//! history commit) and the cost of a write that does **not** (paid for every dab after
//! the first). `04` §5.3: "A stroke that repeatedly hits the same tile clones it once —
//! on the first write after the last commit — and then writes in place for the rest of
//! the stroke." If that ever inverts, brush latency dies quietly.
//!
//! Every loop bound below reads `store.tile_size()`. Spine A1 rule 1.

use criterion::{BenchmarkId, Criterion, Throughput, criterion_group, criterion_main};
use psyclone_core::tiles::{
    PERMITTED_TILE_SIZES, TileCoord, TileStore, TileStoreId, TileStoreSpec,
};

fn store(tile_size: u16) -> TileStore {
    TileStore::new(
        TileStoreId(0),
        TileStoreSpec {
            tile_size,
            ..TileStoreSpec::default()
        },
    )
    .expect("permitted tile size")
}

const ORIGIN: TileCoord = TileCoord {
    col: 0,
    row: 0,
    level: 0,
};

fn bench_tiles(c: &mut Criterion) {
    let mut group = c.benchmark_group("tile-store");

    for size in PERMITTED_TILE_SIZES {
        let bytes = store(size).bytes_per_tile();
        group.throughput(Throughput::Bytes(bytes as u64));

        // Allocate-on-first-write: the absent -> resident transition.
        group.bench_with_input(BenchmarkId::new("first-write", size), &size, |b, &size| {
            b.iter_batched(
                || store(size),
                |mut s| {
                    let _ = s.write(std::hint::black_box(ORIGIN));
                    s
                },
                criterion::BatchSize::SmallInput,
            );
        });

        // The COW clone: a write to a tile a snapshot still holds.
        group.bench_with_input(
            BenchmarkId::new("write-after-snapshot", size),
            &size,
            |b, &size| {
                b.iter_batched(
                    || {
                        let mut s = store(size);
                        let _ = s.write(ORIGIN);
                        let snap = s.snapshot();
                        (s, snap)
                    },
                    |(mut s, snap)| {
                        let _ = s.write(std::hint::black_box(ORIGIN));
                        (s, snap)
                    },
                    criterion::BatchSize::SmallInput,
                );
            },
        );

        // The in-place write: what a stroke pays after the first dab on a tile.
        group.bench_with_input(BenchmarkId::new("repeat-write", size), &size, |b, &size| {
            let mut s = store(size);
            let _ = s.write(ORIGIN);
            b.iter(|| {
                let _ = s.write(std::hint::black_box(ORIGIN));
            });
        });

        // O(1) duplication (ADR-006): snapshotting 64 present tiles must be pointer
        // copies, not pixel copies.
        group.bench_with_input(
            BenchmarkId::new("snapshot-64-tiles", size),
            &size,
            |b, &size| {
                let mut s = store(size);
                for i in 0..64_i32 {
                    let _ = s.write(TileCoord {
                        col: i % 8,
                        row: i / 8,
                        level: 0,
                    });
                }
                b.iter(|| std::hint::black_box(s.snapshot()));
            },
        );
    }

    group.finish();
}

criterion_group!(benches, bench_tiles);
criterion_main!(benches);
