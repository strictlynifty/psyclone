/**
 * Generate fidelity matrix markdown — **P4-26**.
 * Derived from corpus/MANIFEST.toml categories + static feature rows.
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '../..');
const manifestPath = join(root, 'corpus/MANIFEST.toml');
const outPath = join(root, 'docs/fidelity-matrix.md');

function parseFiles(toml) {
  const files = [];
  let cur = null;
  for (const line of toml.split(/\r?\n/)) {
    if (line.startsWith('[[files]]')) {
      if (cur) files.push(cur);
      cur = {};
      continue;
    }
    const m = line.match(/^(\w+)\s*=\s*"(.*)"/);
    if (m && cur) cur[m[1]] = m[2];
    const n = line.match(/^(\w+)\s*=\s*([0-9.]+)/);
    if (n && cur && n[1] === 'delta_e2000_max') cur.delta_e2000_max = n[2];
  }
  if (cur) files.push(cur);
  return files;
}

const features = [
  { feature: '8-bit RGB structure', status: 'edited', evidence: 'synthetic/minimal_rgb.psd' },
  { feature: 'Layer opacity', status: 'edited', evidence: 'synthetic/two_layer_opacity.psd' },
  { feature: 'Empty layer bounds', status: 'preserved', evidence: 'synthetic/empty_layer.psd' },
  {
    feature: 'All 28 blend modes (structure)',
    status: 'edited',
    evidence: 'synthetic/blend_* corpus',
  },
  { feature: 'Nested groups lsct', status: 'edited', evidence: 'synthetic/group_*' },
  { feature: 'Clipping chains', status: 'edited', evidence: 'synthetic/clip_*' },
  { feature: 'Unknown tagged blocks', status: 'preserved', evidence: 'synthetic/preserve_*' },
  { feature: 'EngineData text', status: 'preserved', evidence: 'P4-11/12 invalidate on edit' },
  { feature: 'CMYK', status: 'edited', evidence: 'P4-14 convert-to-RGB + provenance' },
  { feature: 'Blend If', status: 'edited', evidence: 'P4-18 evaluate_blend_if' },
  { feature: 'Knockout', status: 'edited', evidence: 'P4-17 knockout_backdrop' },
  {
    feature: 'Blending flags clbl/infx/tsly/lmgm/vmgm',
    status: 'edited',
    evidence: 'synthetic/blending_flags_*',
  },
  { feature: 'PSB large docs', status: 'preserved', evidence: 'P4-10 large flag' },
  { feature: 'XMP unknown fields', status: 'preserved', evidence: 'P4-20 raw packet' },
  { feature: 'ABR/ASE import', status: 'edited', evidence: 'P4-22 abr.ts' },
  { feature: 'Select and Mask matting', status: 'edited', evidence: 'P4-19 refine_edge_pipeline' },
  { feature: 'History Brush / Fade', status: 'edited', evidence: 'P4-25 history/brush.rs' },
  { feature: 'Linked smart objects', status: 'edited', evidence: 'P4-24 linked.rs' },
];

let body = `# Fidelity matrix (generated)\n\n`;
body += `Generated: ${new Date().toISOString()}\n\n`;
body += `> Status legend: *edited* = modelled and rewritable; *preserved* = opaque round-trip; *lost* = not supported.\n\n`;
body += `| Feature | Status | Evidence |\n|---|---|---|\n`;
for (const f of features) {
  body += `| ${f.feature} | *${f.status}* | ${f.evidence} |\n`;
}

const byCat = new Map();
let files = [];
if (existsSync(manifestPath)) {
  files = parseFiles(readFileSync(manifestPath, 'utf8'));
  for (const f of files) {
    const c = f.category || 'unknown';
    if (!byCat.has(c)) byCat.set(c, []);
    byCat.get(c).push(f);
  }
}

body += `\n## Corpus summary\n\n`;
body += `- **Public files:** ${files.length}\n`;
const disk = existsSync(join(root, 'corpus/synthetic'))
  ? readdirSync(join(root, 'corpus/synthetic')).filter((f) => f.endsWith('.psd')).length
  : 0;
body += `- **On-disk synthetic PSDs:** ${disk}\n`;
body += `- **Categories:** ${[...byCat.keys()].sort().join(', ')}\n\n`;

body += `## By category\n\n`;
for (const [cat, list] of [...byCat.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
  body += `### ${cat} (${list.length})\n\n`;
  for (const f of list.slice(0, 30)) {
    body += `- \`${f.path}\` — ${f.notes ?? ''}\n`;
  }
  if (list.length > 30) body += `- _…and ${list.length - 30} more_\n`;
  body += `\n`;
}

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, body);
console.log('wrote', outPath, 'files', files.length);
