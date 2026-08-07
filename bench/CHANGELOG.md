# Benchmark baseline changelog

Spec: [`10-Testing-Strategy.md` §10.3] and [`08` §B.4.6] — "Baseline updates require an
explicit commit with the reason. `tools/perf-report` refuses to write a _worse_ baseline
without `--accept-regression="<reason>"`, and the reason lands in `bench/CHANGELOG.md`.
**A regression is never fixed by moving the baseline without one.**"

Every entry states: which metric, the old and new numbers, the machine, and _why the new
number is correct rather than merely current_.

---

## 2026-08-07 — GPU probe + Phase 5 host benches (AMD RX 6400)

- **Machine:** Windows developer host, **AMD Radeon RX 6400**, not the pinned 08 B.4.6 reference.
- **GPU probe:** `node tests/e2e/probe-gpu.mjs` → `docs/adr/ADR-004-appendix.md`.
  - Hardware WebGL2 (ANGLE D3D11) on RX 6400: MAX_TEXTURE 16384, RGBA16F/32F renderable+filterable, `OES_texture_float_linear` yes, `EXT_texture_norm16` yes.
  - **WebGPU:** `navigator.gpu` undefined under Playwright headless-shell **and** headed Chrome automation — ladder selects WebGL2 (correct).
- **Criterion:** tile_store, boundary_roundtrip, frame_recorder → `bench/host-measurement.json` + `bench/report-phase5.md`.
- **Tile-size sweep (release):** 64/128/256/512 flat at ~20 ms synthetic; **128 stays**.
- **Not** enabling hard-budget CI gates off these numbers (still not reference host).

## 2026-08-07 — P1-35 tile-size-sweep (ADR-013 lock)

- Re-ran `cargo test -p psyclone-bench --benches` → rewrote `bench/tile-size-sweep.json`.
- **Machine:** developer Windows host (not the pinned reference runner of `08` §B.4.6).
- **Result:** U8 p50 for 64/128/256 is statistically flat (~280 ms synthetic); 512 is +23% vs 128.
- **ADR-013:** default **128 stays**; status → **Accepted** with continuous multi-platform monitoring.
- **Not** a gate baseline move for `tools/perf-report` hard budgets — those remain seed-only until the reference host.


## 2026-08-06 — Phase 0 seed

- **`boundary-roundtrip/submit/256`**, **`tile-store/repeat-write/128`** — first
  recording. p50 0.05 ms / 0.0005 ms.
- **Machine: an unpinned CI container, not the reference runner.** `10` §10.2
  mechanism 1 is explicit that "a benchmark on a shared cloud VM measures the cloud",
  and `08` §B.4.6 requires a dedicated host with a fixed frequency governor,
  hyper-threading off and the process pinned to a fixed core set. Nothing here has that.
- **Therefore these numbers must not block a merge.** They are seeds so that the gate
  has a shape to exercise and so `seed-regression` can prove it fails. Re-record on the
  reference machine before enabling the `bench` job as a required check
  (`03` §13.2 lists it as blocking on every merge to `main`).
- No hard budgets are set. `08` §B.1's budgets attach to workloads that do not exist in
  Phase 0; setting an arbitrary one now would be a number nobody could defend.
