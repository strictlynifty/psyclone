# Benchmark baseline changelog

Spec: [`10-Testing-Strategy.md` §10.3] and [`08` §B.4.6] — "Baseline updates require an
explicit commit with the reason. `tools/perf-report` refuses to write a _worse_ baseline
without `--accept-regression="<reason>"`, and the reason lands in `bench/CHANGELOG.md`.
**A regression is never fixed by moving the baseline without one.**"

Every entry states: which metric, the old and new numbers, the machine, and _why the new
number is correct rather than merely current_.

---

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
