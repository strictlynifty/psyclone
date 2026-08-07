# Phase 5 profiling report — P5-01

Generated: 2026-08-07T12:46:47.063Z

> **Host honesty:** this machine is not the pinned 08 B.4.6 reference desktop. Numbers below mix baseline seeds with a cheap unit-test wall-clock. Hard-budget pass/fail for product release requires the reference machine.

## Environment

- platform: win32 x64
- node: v24.18.0
- cargo test -p psyclone-core --lib: **PASS** in 415 ms

## B.1 budget gap table

| ID | Operation | Hard | Stretch | Measured | Status |
|---|---|---|---|---|---|
| P1 | Brush dab p2p desktop | 32 ms | 16 ms | *unmeasured on reference* | **GAP** |
| P2 | Brush dab p2p iPad | 40 ms | 24 ms | *unmeasured on reference* | **GAP** |
| P3 | Frame while painting | 16.7 ms | 8.3 ms | *unmeasured on reference* | **GAP** |
| P4 | Zoom/pan frame | 16.7 ms | 8.3 ms | *unmeasured on reference* | **GAP** |
| P5 | Layer reorder 60 | 100 ms | 33 ms | *unmeasured on reference* | **GAP** |
| P6 | Adjustment drag frame | 16.7 ms | 8.3 ms | *unmeasured on reference* | **GAP** |
| P7 | Adjustment commit | 300 ms | 100 ms | *unmeasured on reference* | **GAP** |
| P8 | PSD open structured | 120ms/MB+40ms/layer | — | *unmeasured on reference* | **GAP** |
| P9 | PSD first paint | 500 ms | 200 ms | *unmeasured on reference* | **GAP** |
| P10 | Save psy | 80ms/MB | — | *unmeasured on reference* | **GAP** |
| P11 | Export PNG 6k×4k | 3000 ms | 1000 ms | *unmeasured on reference* | **GAP** |
| P12 | Cold start | 3000 ms | 1500 ms | *unmeasured on reference* | **GAP** |
| P13 | Tool switch | 50 ms | 16 ms | *unmeasured on reference* | **GAP** |
| P14 | Panel open/close | 100 ms | 32 ms | *unmeasured on reference* | **GAP** |
| P15 | Undo/redo step | 50 ms | 16 ms | *unmeasured on reference* | **GAP** |
| P16 | New doc 2k | 200 ms | 60 ms | *unmeasured on reference* | **GAP** |
| P17 | Layer thumb refresh | 100 ms | 33 ms | *unmeasured on reference* | **GAP** |
| P18 | Document switch | 150 ms | 50 ms | *unmeasured on reference* | **GAP** |

## Seeded baseline (bench/baseline.json)

| Bench | p50 ms | p95 ms | note |
|---|---|---|---|
| boundary-roundtrip/submit/256 | 0.05 | 0.08 | 09 §4 Phase 0 exit criterion 4 requires the full UI -> core -> UI round trip und |
| tile-store/repeat-write/128 | 0.0005 | 0.001 | 04 §5.3: a stroke clones a tile once and then writes in place. If this ever appr |

## Playbook trigger readiness (P5-02)

| # | Entry | Trigger metric | Status |
|---|---|---|---|
| 1 | Mip-level selection | composite-viewport mip | **implemented** (C2 / P1-03) |
| 5 | Dab caching | brush-stroke-replay dabs/s | **implemented** (P5-04 DabCache) |
| 12 | Predicted input | p2p latency | **implemented** (P5-05 predict.ts) |
| — | Proxy View | pinned/budget > 0.8 | **implemented** (P5-08) |
| — | Pressure ladder | resident/budget | **implemented** (P5-14) |

## Next measurements on reference host

1. `cargo bench -p psyclone-bench` full suite
2. `bench/cache-thrash` at 400 MiB forced budget
3. `bench/memory-profiles` A/B/C
4. Fill measured column above; only then close exit criteria 5–8
