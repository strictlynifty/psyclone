# Phase 5 profiling report — P5-01 (host measurement)

Generated: 2026-08-07T13:27:56.746Z  
**Updated:** 2026-08-08 — B.1 honesty reaffirmed (still GAP without B.4.6 pin)

## B.1 budget status (honest)

| Budget family (08 B.1)                         | Status on this host                                                                |
| ---------------------------------------------- | ---------------------------------------------------------------------------------- |
| Frame / brush / composite hard ceilings        | **GAP** — `product_profiles` criterion harness exists (informational medians only) |
| Reference laptop pin (B.4.6)                   | **Not this machine** — RX 6400 workstation; formal pin still outstanding           |
| product_profiles (brush/cache/memory)          | Code LIVE; run `cargo bench -p psyclone-bench --bench product_profiles`            |
| Gate: no B.1 claim until measured on reference | **Honoured** — do not mark PASS without B.4.6 host                                 |
| 2026-08-08 reaffirmation                       | No new host measurement; residual work does **not** reclassify GAP as PASS         |

See `docs/AGENT-MEMORY.md` Phase 5 map and `crates/psyclone-bench/benches/product_profiles.rs`.

## Host (honest)

| Field | Value                                                                       |
| ----- | --------------------------------------------------------------------------- |
| OS    | Windows                                                                     |
| GPU   | **AMD Radeon RX 6400** (D3D11 / ANGLE)                                      |
| Role  | Developer workstation — **not** the formal 08 B.4.6 pinned reference laptop |
| Node  | v24.18.0                                                                    |
| Probe | `node tests/e2e/probe-gpu.mjs` → `docs/adr/ADR-004-appendix.md`             |

## GPU probe summary

| Configuration          | Backend selected | Adapter               | MAX_TEXTURE | RGBA16F/32F RT | Timer query          |
| ---------------------- | ---------------- | --------------------- | ----------- | -------------- | -------------------- |
| chromium default       | WebGL2           | SwiftShader           | 8192        | yes/yes        | no                   |
| chromium + d3d11 flags | **WebGL2**       | **AMD RX 6400 D3D11** | **16384**   | **yes/yes**    | **yes (unreliable)** |
| Chrome stable headed   | **WebGL2**       | **AMD RX 6400 D3D11** | **16384**   | **yes/yes**    | yes                  |
| swiftshader            | WebGL2           | SwiftShader           | 8192        | yes/yes        | yes                  |

### WebGPU

**`navigator.gpu` is undefined** on Playwright Chromium headless-shell **and** system Google Chrome (headed) in this automation.
Product ladder correctly selects **WebGL2** with hardware ANGLE on the RX 6400.
OQ-08-13: `OES_texture_float_linear` **present** on hardware path → RGBA32F filterable (A6 path viable).
EXT_texture_norm16: **yes** on hardware, **no** on SwiftShader.

**Spine C7:** WebGL2 fragment path is the production path on this host until WebGPU is exposed.

## Criterion benches (this host)

Units: median from criterion (nanoseconds converted to ms). Sample sizes reduced for runtime.

| Bench                                                   | Median ms | Notes |
| ------------------------------------------------------- | --------- | ----- |
| `boundary-roundtrip/query-version`                      | 4.192e-4  |       |
| `boundary-roundtrip/submit/1`                           | 1.389e-3  |       |
| `boundary-roundtrip/submit/16`                          | 4.299e-3  |       |
| `boundary-roundtrip/submit/256`                         | 5.073e-2  |       |
| `boundary-roundtrip/submit/64`                          | 1.375e-2  |       |
| `boundary-roundtrip/version-banner-unguarded`           | 1.728e-4  |       |
| `perf_frame-recorder/count-crossing`                    | 2.447e-6  |       |
| `perf_frame-recorder/count-crossing-via-thread-local`   | 2.603e-6  |       |
| `perf_frame-recorder/empty-frame`                       | 3.148e-5  |       |
| `perf_frame-recorder/full-frame-10-phases-32-crossings` | 5.762e-5  |       |
| `perf_frame-recorder/phase-span`                        | 2.636e-6  |       |
| `perf_frame-recorder/stats-over-600-frames`             | 1.327e-3  |       |
| `perf_log-ring/record-at-info`                          | 1.368e-4  |       |
| `perf_log-ring/record-filtered-out`                     | 3.712e-6  |       |
| `tile-store/first-write/128`                            | 1.013e-2  |       |
| `tile-store/first-write/256`                            | 3.492e-2  |       |
| `tile-store/first-write/512`                            | 5.304e-3  |       |
| `tile-store/first-write/64`                             | 3.101e-3  |       |
| `tile-store/repeat-write/128`                           | 3.809e-5  |       |
| `tile-store/repeat-write/256`                           | 3.826e-5  |       |
| `tile-store/repeat-write/512`                           | 3.788e-5  |       |
| `tile-store/repeat-write/64`                            | 3.820e-5  |       |
| `tile-store/snapshot-64-tiles/128`                      | 9.075e-3  |       |
| `tile-store/snapshot-64-tiles/256`                      | 9.047e-3  |       |
| `tile-store/snapshot-64-tiles/512`                      | 9.333e-3  |       |
| `tile-store/snapshot-64-tiles/64`                       | 9.061e-3  |       |
| `tile-store/write-after-snapshot/128`                   | 1.306e-2  |       |
| `tile-store/write-after-snapshot/256`                   | 4.461e-2  |       |
| `tile-store/write-after-snapshot/512`                   | 3.855e-1  |       |
| `tile-store/write-after-snapshot/64`                    | 3.371e-3  |       |

### Highlights vs seed baseline

- **tile-store/repeat-write/128**: median **0.038 µs** (seed baseline was ~0.0005 ms = 0.5 µs — same order).
- **boundary-roundtrip/submit/256**: median **0.0507 ms** (seed ~0.05 ms; host ~0.051 ms).

### Boundary roundtrip (from console capture)

| Size          | Approx time |
| ------------- | ----------- |
| submit/1      | ~1.40 µs    |
| submit/16     | ~4.31 µs    |
| submit/64     | ~13.8 µs    |
| submit/256    | ~51.2 µs    |
| query-version | ~420 ns     |

## B.1 budget table (product UI — not measured end-to-end here)

Hard budgets for brush/frame/UI still need Electron + real stroke path. Core microbenches do **not** close P1–P4.

| ID   | Hard                | Status on this host                |
| ---- | ------------------- | ---------------------------------- |
| P1   | 32 ms brush p2p     | UNMEASURED (needs Electron stroke) |
| P3   | 16.7 ms frame paint | UNMEASURED                         |
| P8   | PSD open            | corpus open via CLI only           |
| core | tile/boundary       | MEASURED — see criterion table     |

## Tile-size sweep (ADR-013) — release profile, this host

Synthetic memcpy traffic (not full compositor). Optimized bench run:

| tile | depth | p50 (ms) | vs 128/u8 |
| ---- | ----- | -------- | --------- |
| 64   | u8    | 19.4     | ~flat     |
| 128  | u8    | 19.9     | baseline  |
| 256  | u8    | 20.5     | +2.7%     |
| 512  | u8    | 20.0     | +0.5%     |
| 128  | f32   | 20.6     | +3.1%     |

**Default 128 stays** (ADR-013). No ≥10% win for another size on this synthetic path.

## What this unblocks

1. **WebGL2 hardware path is real** on AMD RX 6400 — not only SwiftShader.
2. **A6 formats** RGBA16F and RGBA32F render + filter on hardware.
3. Product should default ladder to WebGL2 here; WebGPU remains future when browser exposes it.
4. iPad: still needs device measurement; desktop GPU work can proceed on WebGL2.
5. Core microbenches are recorded in `bench/host-measurement.json` for this machine class.

## Commands re-run

`\nnode tests/e2e/probe-gpu.mjs\ncargo bench -p psyclone-bench --bench tile_store -- --sample-size 20\ncargo bench -p psyclone-bench --bench boundary_roundtrip -- --sample-size 15\ncargo bench -p psyclone-bench --bench frame_recorder -- --sample-size 12\nnode tools/perf-report/harvest-criterion.mjs\nnpx vitest run packages/gpu/test\n`\n
