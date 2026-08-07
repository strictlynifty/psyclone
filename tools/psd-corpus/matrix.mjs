/**
 * Generate fidelity matrix markdown — **P4-26**.
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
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
  }
  if (cur) files.push(cur);
  return files;
}

const features = [
  { feature: '8-bit RGB structure', status: 'edited', evidence: 'synthetic/minimal_rgb.psd' },
  { feature: 'Layer opacity', status: 'edited', evidence: 'synthetic/two_layer_opacity.psd' },
  { feature: 'Empty layer bounds', status: 'preserved', evidence: 'synthetic/empty_layer.psd' },
  { feature: 'Unknown tagged blocks', status: 'preserved', evidence: 'P4-01 OpaqueBlock' },
  { feature: 'EngineData text', status: 'preserved', evidence: 'P4-11/12 invalidate on edit' },
  { feature: 'CMYK', status: 'edited', evidence: 'P4-14 convert-to-RGB + provenance' },
  { feature: 'Blend If', status: 'edited', evidence: 'P4-18 evaluate_blend_if' },
  { feature: 'Knockout', status: 'edited', evidence: 'P4-17 knockout_backdrop' },
  { feature: 'PSB large docs', status: 'preserved', evidence: 'P4-10 large flag' },
  { feature: 'XMP unknown fields', status: 'preserved', evidence: 'P4-20 raw packet' },
];

let body = `# Fidelity matrix (generated)\n\n`;
body += `Generated: ${new Date().toISOString()}\n\n`;
body += `| Feature | Status | Evidence |\n|---|---|---|\n`;
for (const f of features) {
  body += `| ${f.feature} | *${f.status}* | ${f.evidence} |\n`;
}
body += `\n## Corpus files\n\n`;
if (existsSync(manifestPath)) {
  const files = parseFiles(readFileSync(manifestPath, 'utf8'));
  for (const f of files) {
    body += `- \`${f.path}\` (${f.category ?? '?'}) — ${f.notes ?? ''}\n`;
  }
} else {
  body += `_No corpus/MANIFEST.toml yet._\n`;
}

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, body);
console.log('wrote', outPath);