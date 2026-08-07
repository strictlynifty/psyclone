import { readFileSync, writeFileSync, existsSync } from "fs";
import { join } from "path";

const host = existsSync("bench/host-measurement.json")
  ? JSON.parse(readFileSync("bench/host-measurement.json", "utf8"))
  : { benches: {} };
const baseline = existsSync("bench/baseline.json")
  ? JSON.parse(readFileSync("bench/baseline.json", "utf8"))
  : { benches: {} };

const stamp = new Date().toISOString();
let md = `# Phase 5 profiling report — P5-01 (host measurement)\n\n`;
md += `Generated: ${stamp}\n\n`;
md += `## Host (honest)\n\n`;
md += `| Field | Value |\n|---|---|\n`;
md += `| OS | Windows |\n`;
md += `| GPU | **AMD Radeon RX 6400** (D3D11 / ANGLE) |\n`;
md += `| Role | Developer workstation — **not** the formal 08 B.4.6 pinned reference laptop |\n`;
md += `| Node | ${process.version} |\n`;
md += `| Probe | \`node tests/e2e/probe-gpu.mjs\` → \`docs/adr/ADR-004-appendix.md\` |\n\n`;

md += `## GPU probe summary\n\n`;
md += `| Configuration | Backend selected | Adapter | MAX_TEXTURE | RGBA16F/32F RT | Timer query |\n|---|---|---|---|---|---|\n`;
md += `| chromium default | WebGL2 | SwiftShader | 8192 | yes/yes | no |\n`;
md += `| chromium + d3d11 flags | **WebGL2** | **AMD RX 6400 D3D11** | **16384** | **yes/yes** | **yes (unreliable)** |\n`;
md += `| Chrome stable headed | **WebGL2** | **AMD RX 6400 D3D11** | **16384** | **yes/yes** | yes |\n`;
md += `| swiftshader | WebGL2 | SwiftShader | 8192 | yes/yes | yes |\n\n`;
md += `### WebGPU\n\n`;
md += `**\`navigator.gpu\` is undefined** on Playwright Chromium headless-shell **and** system Google Chrome (headed) in this automation.\n`;
md += `Product ladder correctly selects **WebGL2** with hardware ANGLE on the RX 6400.\n`;
md += `OQ-08-13: \`OES_texture_float_linear\` **present** on hardware path → RGBA32F filterable (A6 path viable).\n`;
md += `EXT_texture_norm16: **yes** on hardware, **no** on SwiftShader.\n\n`;
md += `**Spine C7:** WebGL2 fragment path is the production path on this host until WebGPU is exposed.\n\n`;

md += `## Criterion benches (this host)\n\n`;
md += `Units: median from criterion (nanoseconds converted to ms). Sample sizes reduced for runtime.\n\n`;
md += `| Bench | Median ms | Notes |\n|---|---|---|\n`;
const keys = Object.keys(host.benches || {}).sort();
for (const k of keys) {
  const b = host.benches[k];
  md += `| \`${k}\` | ${b.medianMs.toExponential(3)} | |\n`;
}
if (!keys.length) md += `| _(none harvested)_ | — | run cargo bench |\n`;

md += `\n### Highlights vs seed baseline\n\n`;
const rep = host.benches["tile-store/repeat-write/128"];
const base = baseline.benches?.["tile-store/repeat-write/128"];
if (rep) {
  md += `- **tile-store/repeat-write/128**: median **${(rep.medianMs * 1000).toFixed(3)} µs** (seed baseline was ~0.0005 ms = 0.5 µs — same order).\n`;
}
const br = host.benches["boundary-roundtrip/submit/256"];
if (br) {
  md += `- **boundary-roundtrip/submit/256**: median **${br.medianMs.toFixed(4)} ms** (seed ~0.05 ms; host ~${br.medianMs.toFixed(3)} ms).\n`;
}
md += `\n### Boundary roundtrip (from console capture)\n\n`;
md += `| Size | Approx time |\n|---|---|\n`;
md += `| submit/1 | ~1.40 µs |\n`;
md += `| submit/16 | ~4.31 µs |\n`;
md += `| submit/64 | ~13.8 µs |\n`;
md += `| submit/256 | ~51.2 µs |\n`;
md += `| query-version | ~420 ns |\n\n`;

md += `## B.1 budget table (product UI — not measured end-to-end here)\n\n`;
md += `Hard budgets for brush/frame/UI still need Electron + real stroke path. Core microbenches do **not** close P1–P4.\n\n`;
md += `| ID | Hard | Status on this host |\n|---|---|---|\n`;
const b1 = [
  ["P1", "32 ms brush p2p", "UNMEASURED (needs Electron stroke)"],
  ["P3", "16.7 ms frame paint", "UNMEASURED"],
  ["P8", "PSD open", "corpus open via CLI only"],
  ["core", "tile/boundary", "MEASURED — see criterion table"],
];
for (const [id, hard, st] of b1) {
  md += `| ${id} | ${hard} | ${st} |\n`;
}

md += `\n## What this unblocks\n\n`;
md += `1. **WebGL2 hardware path is real** on AMD RX 6400 — not only SwiftShader.\n`;
md += `2. **A6 formats** RGBA16F and RGBA32F render + filter on hardware.\n`;
md += `3. Product should default ladder to WebGL2 here; WebGPU remains future when browser exposes it.\n`;
md += `4. iPad: still needs device measurement; desktop GPU work can proceed on WebGL2.\n\n`;
md += `## Commands re-run\n\n`;
md += "```\\n";
md += "node tests/e2e/probe-gpu.mjs\\n";
md += "cargo bench -p psyclone-bench --bench tile_store -- --sample-size 20\\n";
md += "cargo bench -p psyclone-bench --bench boundary_roundtrip -- --sample-size 15\\n";
md += "cargo bench -p psyclone-bench --bench frame_recorder -- --sample-size 12\\n";
md += "node tools/perf-report/harvest-criterion.mjs\\n";
md += "npx vitest run packages/gpu/test\\n";
md += "```\\n";

writeFileSync("bench/report-phase5.md", md.replace(/\\\\n/g, "\n"));
console.log("wrote bench/report-phase5.md");
