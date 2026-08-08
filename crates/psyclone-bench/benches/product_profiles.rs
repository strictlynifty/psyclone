//! Product-profile microbenches — **08 §B.5** harness scaffolding (P5-01 residual).
//!
//! Runnable hooks for `brush-stroke-replay`, `cache-thrash`, and `memory-profiles`
//! cost centres on any desktop. **Not** the pinned 08 B.4.6 hard-budget gates —
//! see `bench/report-phase5.md` for GAP honesty.

use std::hint::black_box;
use std::sync::Arc;
use std::time::Instant;

use criterion::{BenchmarkId, Criterion, Throughput, criterion_group, criterion_main};
use psyclone_core::paint::PaintWorkspace;
use psyclone_core::tiles::{
    AdmitMeta, CacheKey, EvictClass, TileCache, TileCoord, TileData, TileStoreId,
};
use psyclone_protocol::{BrushSpec, DocRect, LayerId, Ulid};

fn lid(n: u128) -> LayerId {
    LayerId(Ulid::from_parts(1, n).expect("ulid"))
}

fn brush() -> BrushSpec {
    BrushSpec {
        diameter_px: 12.0,
        hardness: 0.85,
        spacing: 0.25,
        flow: 0.9,
        color: [220, 40, 40, 255],
        erase: false,
    }
}

/// Profile-B-ish multi-layer stroke: 300 pressure samples at 240-ish spacing.
fn bench_brush_stroke_replay(c: &mut Criterion) {
    let mut group = c.benchmark_group("product/brush-stroke-replay");
    group.throughput(Throughput::Elements(300));
    group.bench_function("300-samples-8-layers-512", |b| {
        b.iter(|| {
            let mut w = PaintWorkspace::new(512, 512, 128).expect("ws");
            for i in 0..8u128 {
                w.ensure_layer(lid(100 + i), i == 0).expect("layer");
            }
            let top = lid(107);
            w.begin_stroke(top, brush(), 42).expect("begin");
            let mut samples = Vec::with_capacity(300 * 6);
            for i in 0..300 {
                let t = i as f32 / 300.0;
                samples.push(40.0 + t * 400.0);
                samples.push(40.0 + (t * 6.0).sin() * 80.0);
                samples.push(0.4 + 0.6 * (t * 3.0).sin().abs());
                samples.push(0.0);
                samples.push(0.0);
                samples.push(i as f32 / 240.0);
            }
            w.stroke_samples(&samples).expect("stroke");
            w.end_stroke().expect("end");
            black_box(w.revision());
        });
    });
    group.finish();
}

/// Forced-budget thrash: admit many unique payloads under a 4 MiB ceiling.
fn bench_cache_thrash(c: &mut Criterion) {
    let mut group = c.benchmark_group("product/cache-thrash");
    const BUDGET: u64 = 4 * 1024 * 1024;
    const PAYLOAD: usize = 128 * 128 * 4; // one U8 RGBA tile
    group.bench_function("admit-evict-under-4mib", |b| {
        b.iter(|| {
            let mut cache = TileCache::new(BUDGET);
            let mut admitted = 0u64;
            let mut exceeded = 0u64;
            for i in 0..80 {
                // Unique payload each time → true resident pressure.
                let data = Arc::new(TileData {
                    bytes: vec![(i as u8).wrapping_mul(3); PAYLOAD].into_boxed_slice(),
                });
                let key = CacheKey {
                    store: TileStoreId(1),
                    coord: TileCoord {
                        col: i % 16,
                        row: i / 16,
                        level: 0,
                    },
                };
                match cache.admit(
                    key,
                    Some(&data),
                    AdmitMeta {
                        class: EvictClass::CleanNoScratch,
                        solid: false,
                        pinned: false,
                    },
                ) {
                    Ok(()) => admitted += 1,
                    Err(_) => exceeded += 1,
                }
            }
            black_box((admitted, exceeded, cache.resident_bytes()));
        });
    });
    group.finish();
}

/// Multi-layer open + ROI flatten for profile A/B/C scale shapes.
fn bench_memory_profiles(c: &mut Criterion) {
    let mut group = c.benchmark_group("product/memory-profiles");
    for &(name, layers, w, h) in &[
        ("A-small", 4usize, 1024i32, 768i32),
        ("B-medium", 16usize, 2048i32, 1536i32),
        ("C-large-struct", 32usize, 3072i32, 2048i32),
    ] {
        group.bench_with_input(BenchmarkId::new("open-exercise", name), &layers, |b, &n| {
            b.iter(|| {
                let mut ws = PaintWorkspace::new(w, h, 128).expect("ws");
                for i in 0..n as u128 {
                    ws.ensure_layer(lid(200 + i), i == 0).expect("layer");
                }
                let top = lid(200 + n as u128 - 1);
                ws.begin_stroke(top, brush(), 7).expect("begin");
                let samples = [
                    64.0f32, 64.0, 1.0, 0.0, 0.0, 0.0, 96.0, 80.0, 0.9, 0.0, 0.0, 0.01,
                ];
                ws.stroke_samples(&samples).expect("stroke");
                ws.end_stroke().expect("end");
                let roi = DocRect {
                    x: 0,
                    y: 0,
                    width: (w / 8).max(64),
                    height: (h / 8).max(64),
                };
                let flat = ws.flatten_rgba(roi).expect("flatten");
                black_box((ws.layer_order().len(), flat.len(), ws.revision()));
            });
        });
    }
    group.finish();
}

fn product_smoke_report() {
    let t0 = Instant::now();
    let mut w = PaintWorkspace::new(256, 256, 64).expect("ws");
    let id = lid(1);
    w.ensure_layer(id, true).expect("bg");
    w.begin_stroke(id, brush(), 1).expect("begin");
    let mut samples = Vec::with_capacity(100 * 6);
    for i in 0..100 {
        samples.push(20.0 + i as f32);
        samples.push(20.0 + (i as f32 * 0.3).sin() * 10.0);
        samples.push(0.85);
        samples.push(0.0);
        samples.push(0.0);
        samples.push(i as f32 / 240.0);
    }
    w.stroke_samples(&samples).expect("stroke");
    w.end_stroke().expect("end");
    let _ = w.flatten_rgba(DocRect {
        x: 0,
        y: 0,
        width: 256,
        height: 256,
    });
    let ms = t0.elapsed().as_secs_f64() * 1000.0;
    eprintln!(
        "product-smoke: 100 samples + flatten 256² in {ms:.2} ms (informational; not B.1 gate)"
    );
}

fn benches(c: &mut Criterion) {
    product_smoke_report();
    bench_brush_stroke_replay(c);
    bench_cache_thrash(c);
    bench_memory_profiles(c);
}

criterion_group!(product_profiles, benches);
criterion_main!(product_profiles);
