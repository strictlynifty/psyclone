#!/usr/bin/env node
// tools/perf-report — run the gate against `bench/current.json`.
//
// Spec: 08-Performance-and-Tech-Decisions.md §B.4.6, 10-Testing-Strategy.md §10.
//
// 09 §4 Phase 0 exit criterion 5:
//   "`cargo run -p psyclone-bench --bin seed-regression` inserts a deliberate 25%
//    slowdown into a benched function; CI **fails** on the next run and names the
//    metric and the delta."
//
// So: `pnpm bench:gate` reads `bench/current.json`, compares against the rolling
// baseline in `bench/history.ndjson` (10 §10.2 mechanism 5) with `bench/baseline.json`
// as the seed, and exits non-zero on FAIL.

import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { gate, summarise } from './gate.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const CURRENT = join(ROOT, 'bench/current.json');
const BASELINE = join(ROOT, 'bench/baseline.json');
const HISTORY = join(ROOT, 'bench/history.ndjson');
const NOISY = join(ROOT, 'bench/noisy.toml');

const command = process.argv[2] ?? 'gate';

function readJson(path, fallback) {
  if (!existsSync(path)) return fallback;
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (cause) {
    console.error(`perf-report: ${path} is not valid JSON: ${cause}`);
    process.exit(2);
  }
}

/**
 * 10 §10.3: "The `noisy` allowlist is a file — `bench/noisy.toml`, one entry per metric
 * with a reason, a wider band and a **mandatory `review_by` date; an expired entry
 * fails the build**. 'The temptation to grow it is exactly how a benchmark gate dies',
 * and an expiry date is the cheapest defence available."
 */
function checkNoisyAllowlist() {
  if (!existsSync(NOISY)) return true;
  const text = readFileSync(NOISY, 'utf8');
  const today = new Date().toISOString().slice(0, 10);
  let ok = true;
  let metric = null;

  for (const line of text.split('\n')) {
    const section = /^\s*\[\[?metric(?:s)?(?:\.([^\]]+))?\]\]?/.exec(line);
    if (section) metric = section[1] ?? metric;
    const name = /^\s*name\s*=\s*"([^"]+)"/.exec(line);
    if (name) metric = name[1];
    const review = /^\s*review_by\s*=\s*"(\d{4}-\d{2}-\d{2})"/.exec(line);
    if (review && review[1] < today) {
      console.error(
        `perf-report: FAIL — bench/noisy.toml entry ${metric ?? '<unnamed>'} expired on ` +
          `${review[1]} (today is ${today}). 10 §10.3: an expired entry fails the build. ` +
          `Fix the benchmark or justify a new date in the same commit.`,
      );
      ok = false;
    }
  }
  return ok;
}

function loadHistory() {
  const rows = existsSync(HISTORY)
    ? readFileSync(HISTORY, 'utf8')
        .split('\n')
        .filter(Boolean)
        .map((l) => JSON.parse(l))
    : [];

  // 10 §10.2 mechanism 5: the rolling baseline is the median of the last 20 GREEN runs
  // on main. `bench/baseline.json` seeds it so a fresh clone has something to compare
  // against — 08 B.4.6's "Baseline updates require an explicit commit with the reason".
  const seed = readJson(BASELINE, { benches: {} });

  return {
    greenRuns(bench, n) {
      const fromHistory = rows
        .filter((r) => r.bench === bench && r.verdict === 'PASS')
        .slice(-n)
        .map((r) => ({ p50: r.p50, p95: r.p95, mad: r.mad ?? 0 }));
      if (fromHistory.length >= 5) return fromHistory;
      const s = seed.benches?.[bench];
      if (s === undefined) return fromHistory;
      // Five copies of the committed seed, so the gate has a baseline on a fresh clone
      // and its `base.length < 5` warm-up branch does not silently pass everything.
      return [
        ...fromHistory,
        ...Array.from({ length: 5 }, () => ({
          p50: s.p50Ms,
          p95: s.p95Ms,
          mad: s.madMs ?? s.p50Ms * 0.02,
        })),
      ];
    },
    lastVerdict(bench) {
      const r = rows.filter((x) => x.bench === bench).at(-1);
      return r?.verdict ?? null;
    },
  };
}

if (command !== 'gate') {
  console.error(`perf-report: unknown command ${command}. Usage: perf-report gate`);
  process.exit(2);
}

if (!existsSync(CURRENT)) {
  console.log(
    `perf-report: no ${CURRENT} — nothing to gate.\n` +
      `  Produce it with \`pnpm bench\` on the pinned runner (08 B.4.6), or with\n` +
      `  \`cargo run -p psyclone-bench --bin seed-regression -- --yes\` to prove the gate works.`,
  );
  process.exit(0);
}

const noisyOk = checkNoisyAllowlist();
const current = readJson(CURRENT, { benches: [] });
const baseline = readJson(BASELINE, { benches: {} });
const history = loadHistory();

let failed = !noisyOk;
console.log(
  `perf-report: gating ${current.benches.length} metric(s)${current.seeded ? ' [SEEDED RUN]' : ''}`,
);

// 10 §10.4: "`bench/history.ndjson` is append-only — commit, timestamp, runner id, all
// samples, summary, verdict". It is also what makes 10 §10.2 mechanism 6 work: a
// *second consecutive* breach blocks, which requires the first one to have been
// recorded. A gate that forgets its own verdicts can only ever warn.
const historyRows = [];

for (const b of current.benches) {
  const hard = baseline.benches?.[b.name]?.hardBudgetMs ?? null;
  const result = gate(b.name, b.samples, hard, history);
  const tag = { PASS: 'ok  ', WARN: 'WARN', FAIL: 'FAIL', RERUN: 'RERUN' }[result.verdict];
  console.log(`  ${tag} ${b.name} — ${result.why}`);
  if (result.verdict === 'FAIL') failed = true;

  const s = summarise(b.samples);
  historyRows.push({
    bench: b.name,
    verdict: result.verdict,
    why: result.why,
    p50: s.status === 'OK' ? s.p50 : null,
    p95: s.status === 'OK' ? s.p95 : null,
    mad: s.status === 'OK' ? s.mad : null,
    samples: b.samples,
    seeded: b.seeded === true,
    commit: process.env['GITHUB_SHA'] ?? 'local',
    runner: process.env['RUNNER_NAME'] ?? 'unpinned',
    at: new Date().toISOString(),
  });
}

if (!process.argv.includes('--dry-run')) {
  appendFileSync(HISTORY, `${historyRows.map((r) => JSON.stringify(r)).join('\n')}\n`);
}

if (failed) {
  console.error(
    '\nperf-report: FAILED. 10 §10.3: a regression is never fixed by moving the ' +
      'baseline. `tools/perf-report` refuses to write a worse baseline without ' +
      '--accept-regression="<reason>", and the reason lands in bench/CHANGELOG.md.',
  );
  process.exit(1);
}
console.log('\nperf-report: all metrics within band.');
