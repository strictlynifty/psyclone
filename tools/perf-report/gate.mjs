// The performance regression gate.
//
// Spec: 10-Testing-Strategy.md §10.2, verbatim where it publishes code;
// 08-Performance-and-Tech-Decisions.md §B.4.6 owns the bands.
//
// 10 §10 opens with the reason this file is careful rather than clever:
//
//   "naive perf CI is worse than none: a gate that fires on noise is disabled within
//    two weeks, and once disabled it never comes back."
//
// Six mechanisms, all required together (10 §10.2):
//   1. a pinned self-hosted runner        — CI config, not this file
//   2. N repetitions with warmup discarded — `summarise`
//   3. median and MAD, not mean and stddev — `median`, `mad`
//   4. outlier rejection by MAD            — `summarise`, reporting the drop count
//   5. a rolling baseline of the last 20 green runs on main — `history.greenRuns`
//   6. a two-condition gate plus a repeat requirement — `gate`
//
// `crates/psyclone-bench/src/lib.rs` implements 2–4 identically on the Rust side. If
// the two ever disagree, the two halves of the pipeline disagree about whether a run
// blocked, which is worse than either answer.

/** 08 B.4.6; see OQ-08-12 / OQ-10-03 for why these numbers are experience, not theory. */
export const RELATIVE_BAND = { p50: 0.1, p95: 0.2 };
export const NOISE_SIGMAS = 3;
export const BASELINE_RUNS = 20;

export const median = (a) => {
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length === 0 ? 0 : s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export const mad = (a, med) => 1.4826 * median(a.map((x) => Math.abs(x - med)));

export const pct = (a, p) => {
  if (a.length === 0) return 0;
  const s = [...a].sort((x, y) => x - y);
  const rank = Math.round((p / 100) * (s.length - 1));
  return s[Math.min(rank, s.length - 1)];
};

/**
 * Reject outliers by MAD, then summarise. An over-noisy sample set is reported as
 * UNRELIABLE — never silently treated as a pass or a fail (10 §10.2 mechanism 4).
 */
export function summarise(raw, warmup = 3) {
  const s = raw.slice(warmup);
  if (s.length === 0) return { status: 'UNRELIABLE', dropped: 0, n: 0 };
  const m0 = median(s);
  const d0 = mad(s, m0);
  const kept = d0 === 0 ? s : s.filter((x) => Math.abs(x - m0) <= NOISE_SIGMAS * d0);
  const dropped = s.length - kept.length;
  if (dropped > 3) return { status: 'UNRELIABLE', dropped, n: s.length };
  const m = median(kept);
  return { status: 'OK', p50: m, p95: pct(kept, 95), mad: mad(kept, m), dropped };
}

/**
 * The gate.
 *
 * @param {string} bench metric name
 * @param {number[]} samples raw timings, warmup included
 * @param {number|null} hardBudgetMs 08 B.1's absolute budget, or null
 * @param {{greenRuns:(b:string,n:number)=>{p50:number,p95:number,mad:number}[],
 *          lastVerdict:(b:string)=>string|null}} history
 */
export function gate(bench, samples, hardBudgetMs, history) {
  const cur = summarise(samples);
  if (cur.status === 'UNRELIABLE')
    return { verdict: 'RERUN', why: `dropped ${cur.dropped}/${cur.n} as outliers` };

  // (a) 08 B.1 hard budget — absolute, blocks on first breach.
  if (hardBudgetMs != null && cur.p95 > hardBudgetMs)
    return {
      verdict: 'FAIL',
      why: `p95 ${cur.p95.toFixed(2)}ms exceeds the 08 B.1 hard budget ${hardBudgetMs}ms`,
    };

  const base = history.greenRuns(bench, BASELINE_RUNS);
  if (base.length < 5) return { verdict: 'PASS', why: 'baseline still warming up' };
  const bP50 = median(base.map((r) => r.p50));
  const bP95 = median(base.map((r) => r.p95));
  const bNoise = median(base.map((r) => r.mad)) || 1e-9;

  // (b) BOTH must hold. Relative alone fires on a quiet benchmark whose 10% is 0.2 ms;
  //     noise-relative alone fires when the baseline is unusually stable.
  const relBreach =
    cur.p50 > bP50 * (1 + RELATIVE_BAND.p50) || cur.p95 > bP95 * (1 + RELATIVE_BAND.p95);
  const noiseBreach = cur.p50 - bP50 > NOISE_SIGMAS * bNoise;
  if (!(relBreach && noiseBreach))
    return { verdict: 'PASS', why: `p50 ${cur.p50.toFixed(2)} vs base ${bP50.toFixed(2)}` };

  // (c) One breach warns and auto-re-runs; two consecutive breaches block.
  const verdict = history.lastVerdict(bench) === 'WARN' ? 'FAIL' : 'WARN';
  return {
    verdict,
    why:
      `p50 ${cur.p50.toFixed(2)}ms vs baseline ${bP50.toFixed(2)}ms ` +
      `(+${(100 * (cur.p50 / bP50 - 1)).toFixed(1)}%, ${((cur.p50 - bP50) / bNoise).toFixed(1)}σ)` +
      (verdict === 'WARN' ? ' — first breach, re-running' : ' — second consecutive breach'),
  };
}

/**
 * The counter gate. 10 §10.1: "the highest-signal gate in the set … **Exact equality.**
 * No statistics, no band; fails on first change" — and the only perf gate that can run
 * on a shared cloud runner, because it does not measure time.
 */
export function counterGate(name, actual, expected) {
  if (actual === expected) return { verdict: 'PASS', why: `${name} = ${actual}` };
  return {
    verdict: 'FAIL',
    why:
      `${name}: ${actual} != ${expected}. 10 §10.1 — an extra composite pass, a lost ` +
      `batch or a bypassed atlas is an *algorithmic* regression that timing noise hides ` +
      `entirely and that compounds. This gate has no band on purpose.`,
  };
}
