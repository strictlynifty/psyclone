/**
 * Generate docs/command-recordability.md via cargo test output + seed mirror.
 * Prefer: cargo test -p psyclone-core --lib history::record::tests::report_lists_all
 * then this writes the file from the same seed list as tools/recordability/report.mjs
 */
import { spawnSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '../..');

const r = spawnSync(
  'cargo',
  ['test', '-p', 'psyclone-core', '--lib', 'history::record::tests::seed_audits_clean', '--', '--exact'],
  { cwd: root, encoding: 'utf8', shell: true, env: process.env },
);
if (r.status !== 0) {
  console.error(r.stdout, r.stderr);
  console.error('Rust registry audit failed');
  process.exit(1);
}

// Delegate to mirror writer
const m = spawnSync('node', [join(__dirname, 'report.mjs')], {
  cwd: root,
  encoding: 'utf8',
  shell: true,
  env: process.env,
});
process.stdout.write(m.stdout || '');
process.stderr.write(m.stderr || '');
process.exit(m.status ?? 1);
