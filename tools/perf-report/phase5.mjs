/**
 * Phase 5 Part B profiling report — **P5-01**.
 * Reads bench/baseline.json + runs cheap core micro-checks; writes bench/report-phase5.md.
 * Full criterion benches require the pinned reference machine (08 B.4.6).
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '../..');
const outPath = join(root, 'bench/report-phase5.md');

const B1 = [
  { id: 'P1', name: 'Brush dab p2p desktop', hardMs: 32, stretchMs: 16 },
  { id: 'P2', name: 'Brush dab p2p iPad', hardMs: 40, stretchMs: 24 },
  { id: 'P3', name: 'Frame while painting', hardMs: 16.7, stretchMs: 8.3 },
  { id: 'P4', name: 'Zoom/pan frame', hardMs: 16.7, stretchMs: 8.3 },
  { id: 'P5', name: 'Layer reorder 60', hardMs: 100, stretchMs: 33 },
  { id: 'P6', name: 'Adjustment drag frame', hardMs: 16.7, stretchMs: 8.3 },
  { id: 'P7', name: 'Adjustment commit', hardMs: 300, stretchMs: 100 },
  {
    id: 'P8',
    name: 'PSD open structured',
    hardMs: null,
    stretchMs: null,
    note: '120ms/MB+40ms/layer',
  },
  { id: 'P9', name: 'PSD first paint', hardMs: 500, stretchMs: 200 },
  { id: 'P10', name: 'Save psy', hardMs: null, stretchMs: null, note: '80ms/MB' },
  { id: 'P11', name: 'Export PNG 6k×4k', hardMs: 3000, stretchMs: 1000 },
  { id: 'P12', name: 'Cold start', hardMs: 3000, stretchMs: 1500 },
  { id: 'P13', name: 'Tool switch', hardMs: 50, stretchMs: 16 },
  { id: 'P14', name: 'Panel open/close', hardMs: 100, stretchMs: 32 },
  { id: 'P15', name: 'Undo/redo step', hardMs: 50, stretchMs: 16 },
  { id: 'P16', name: 'New doc 2k', hardMs: 200, stretchMs: 60 },
  { id: 'P17', name: 'Layer thumb refresh', hardMs: 100, stretchMs: 33 },
  { id: 'P18', name: 'Document switch', hardMs: 150, stretchMs: 50 },
];

const baselinePath = join(root, 'bench/baseline.json');
const baseline = existsSync(baselinePath)
  ? JSON.parse(readFileSync(baselinePath, 'utf8'))
  : { benches: {} };

// Cheap smoke: cargo test lib timing
const t0 = Date.now();
const r = spawnSync('cargo', ['test', '-p', 'psyclone-core', '--lib', '--', '--test-threads=4'], {
  cwd: root,
  encoding: 'utf8',
  shell: true,
  env: process.env,
});
const testMs = Date.now() - t0;
const testOk = r.status === 0;

let md = `# Phase 5 profiling report — P5-01\n\n`;
md += `Generated: ${new Date().toISOString()}\n\n`;
md += `> **Host honesty:** this machine is not the pinned 08 B.4.6 reference desktop. `;
md += `Numbers below mix baseline seeds with a cheap unit-test wall-clock. `;
md += `Hard-budget pass/fail for product release requires the reference machine.\n\n`;

md += `## Environment\n\n`;
md += `- platform: ${process.platform} ${process.arch}\n`;
md += `- node: ${process.version}\n`;
md += `- cargo test -p psyclone-core --lib: **${testOk ? 'PASS' : 'FAIL'}** in ${testMs} ms\n\n`;

md += `## B.1 budget gap table\n\n`;
md += `| ID | Operation | Hard | Stretch | Measured | Status |\n|---|---|---|---|---|---|\n`;
for (const b of B1) {
  const hard = b.hardMs != null ? `${b.hardMs} ms` : (b.note ?? '—');
  const stretch = b.stretchMs != null ? `${b.stretchMs} ms` : '—';
  md += `| ${b.id} | ${b.name} | ${hard} | ${stretch} | *unmeasured on reference* | **GAP** |\n`;
}

md += `\n## Seeded baseline (bench/baseline.json)\n\n`;
md += `| Bench | p50 ms | p95 ms | note |\n|---|---|---|---|\n`;
for (const [k, v] of Object.entries(baseline.benches || {})) {
  md += `| ${k} | ${v.p50Ms} | ${v.p95Ms} | ${(v.comment || '').slice(0, 80)} |\n`;
}

md += `\n## Playbook trigger readiness (P5-02)\n\n`;
md += `| # | Entry | Trigger metric | Status |\n|---|---|---|---|\n`;
md += `| 1 | Mip-level selection | composite-viewport mip | **implemented** (C2 / P1-03) |\n`;
md += `| 5 | Dab caching | brush-stroke-replay dabs/s | **implemented** (P5-04 DabCache) |\n`;

md += `\n## Product harness hooks (08 B.5 names)\n\n`;
md += `Runnable on this host via criterion (informational; hard B.1 still **GAP**):\n\n`;
md += `\`\`\`\n`;
md += `cargo bench -p psyclone-bench --bench product_profiles\n`;
md += `# or smoke: cargo test -p psyclone-bench --bench product_profiles -- --test\n`;
md += `\`\`\`\n\n`;
md += `| B.5 name | Criterion group | Notes |\n|---|---|---|\n`;
md += `| brush-stroke-replay | product/brush-stroke-replay | 300 samples / 8 layers / 512² |\n`;
md += `| cache-thrash | product/cache-thrash | 4 MiB forced budget admit/evict |\n`;
md += `| memory-profiles | product/memory-profiles | A/B/C-scale open+ROI flatten |\n`;
md += `| 12 | Predicted input | p2p latency | **implemented** (P5-05 predict.ts) |\n`;
md += `| — | Proxy View | pinned/budget > 0.8 | **implemented** (P5-08) |\n`;
md += `| — | Pressure ladder | resident/budget | **implemented** (P5-14) |\n`;

md += `\n## Next measurements on reference host\n\n`;
md += `1. \`cargo bench -p psyclone-bench\` full suite\n`;
md += `2. \`bench/cache-thrash\` at 400 MiB forced budget\n`;
md += `3. \`bench/memory-profiles\` A/B/C\n`;
md += `4. Fill measured column above; only then close exit criteria 5–8\n`;

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, md);
console.log('wrote', outPath, 'testOk', testOk, 'ms', testMs);
if (!testOk) process.exit(1);
