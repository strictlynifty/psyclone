/**
 * Recordability report generator — **P6-01** CI gate.
 * Writes docs/command-recordability.md from the seed list mirrored in TS
 * (must stay in sync with crates/psyclone-core/src/history/record.rs).
 *
 * For full fidelity, prefer a cargo-bin later; this TS mirror fails CI if
 * non-recordable lacks a reason.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '../..');

/** Mirror of seed_command_registry — keep aligned with Rust. */
const REGISTRY = [
  { id: 'setLayerOpacity', recordable: true, reason: null },
  { id: 'setLayerVisible', recordable: true, reason: null },
  { id: 'setLayerName', recordable: true, reason: null },
  { id: 'deleteLayer', recordable: true, reason: null },
  { id: 'mergeDown', recordable: true, reason: null },
  { id: 'flattenVisible', recordable: true, reason: null },
  { id: 'paintStroke', recordable: true, reason: null },
  { id: 'setBlendMode', recordable: true, reason: null },
  { id: 'applyFilter', recordable: true, reason: null },
  { id: 'resizeDocument', recordable: true, reason: null },
  { id: 'convertProfile', recordable: true, reason: null },
  { id: 'applyLayerComp', recordable: true, reason: null },
  { id: 'newLayerComp', recordable: true, reason: null },
  { id: 'liquifyCommit', recordable: true, reason: null },
  { id: 'galleryFilter', recordable: true, reason: null },
  { id: 'exportPng', recordable: true, reason: null },
  { id: 'openDocument', recordable: true, reason: null },
  { id: 'closeDocument', recordable: true, reason: null },
  { id: 'viewPan', recordable: false, reason: 'viewport navigation is session UI' },
  { id: 'viewZoom', recordable: false, reason: 'viewport zoom is session UI' },
  { id: 'toolSwitch', recordable: false, reason: 'tool selection is UI chrome' },
  { id: 'openPreferences', recordable: false, reason: 'preferences is app chrome' },
  { id: 'toggleHud', recordable: false, reason: 'HUD is developer chrome' },
];

const errs = [];
const seen = new Set();
for (const r of REGISTRY) {
  if (seen.has(r.id)) errs.push(`duplicate ${r.id}`);
  seen.add(r.id);
  if (!r.recordable && !r.reason) errs.push(`${r.id} non-recordable without reason`);
  if (r.recordable && r.reason) errs.push(`${r.id} recordable with reason`);
}

let md = `# Command recordability report\n\nGenerated: ${new Date().toISOString()}\n\n`;
md += `| ID | Recordable | Reason |\n|---|---|---|\n`;
for (const r of REGISTRY) {
  md += `| ${r.id} | ${r.recordable ? 'yes' : 'no'} | ${r.reason ?? '—'} |\n`;
}

const out = join(root, 'docs/command-recordability.md');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, md);
console.log('wrote', out, 'commands', REGISTRY.length);
if (errs.length) {
  console.error(errs);
  process.exit(1);
}
console.log('recordability audit OK');
