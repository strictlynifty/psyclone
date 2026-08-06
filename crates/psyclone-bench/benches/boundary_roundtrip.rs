//! `bench/boundary-roundtrip` — `09` §4 Phase 0 **exit criterion 4**.
//!
//! > "**Boundary latency:** `bench/boundary-roundtrip` reports a UI → core → UI round
//! > trip at **< 2 ms p99** on the reference laptop."
//!
//! Spec: [`08-Performance-and-Tech-Decisions.md` §B.5],
//! [`03-Architecture-Overview.md` §6.1] (why the boundary is coarse in the first
//! place: "a slider drag at 120 Hz over six layers is 720 crossings/second on a
//! latency-critical path").
//!
//! **What this measures, honestly:** the encode → dispatch → decode path through the
//! real `psyclone-wasm` entry points, compiled natively. It does **not** include the
//! `postMessage` hop to the document worker or the JS↔WASM call overhead, which live in
//! `packages/core-bindings` and are measured from TypeScript. Treat this as the floor.

use criterion::{BenchmarkId, Criterion, criterion_group, criterion_main};
use psyclone_protocol::{Command, CommandBatch, HistoryIntent, TransactionMode};

fn batch_of(n: usize) -> String {
    let batch = CommandBatch {
        batch_id: "bench".to_owned(),
        document_id: "doc".to_owned(),
        base_revision: None,
        transaction: TransactionMode::Atomic,
        history: HistoryIntent::None,
        commands: (0..n)
            .map(|i| Command::Ping {
                nonce: u32::try_from(i).unwrap_or(0),
            })
            .collect(),
        deadline_ms: Some(8.0),
        seq: 1,
    };
    serde_json::to_string(&batch).expect("serialise")
}

fn bench_roundtrip(c: &mut Criterion) {
    let mut group = c.benchmark_group("boundary-roundtrip");

    // 03 §6.3: CoreClient flushes at 256 commands, so 256 is the top of the range the
    // architecture actually produces. 1 is the pathological case the design exists to
    // discourage; measuring both makes the batching argument a number instead of a
    // claim.
    for n in [1_usize, 16, 64, 256] {
        let json = batch_of(n);
        group.bench_with_input(BenchmarkId::new("submit", n), &json, |b, json| {
            b.iter(|| {
                let out = psyclone_wasm::psy_submit(std::hint::black_box(json));
                std::hint::black_box(out)
            });
        });
    }

    group.bench_function("query-version", |b| {
        b.iter(|| std::hint::black_box(psyclone_wasm::psy_query(r#"{"kind":"Version"}"#)));
    });

    // The guard on the hot path: ADR-021's catch_unwind wrapper is on every crossing,
    // and its "Revisit if" clause is "the catch_unwind wrapper measures as significant
    // overhead". This is the measurement that would trigger it.
    group.bench_function("version-banner-unguarded", |b| {
        b.iter(|| std::hint::black_box(psyclone_wasm::psy_version_banner()));
    });

    group.finish();
}

criterion_group!(benches, bench_roundtrip);
criterion_main!(benches);
