#!/usr/bin/env node
/**
 * P1-35 helper — run the Phase 1 bench surface and print ADR-013 reminder.
 * Full lock of ADR-013 requires a pinned reference machine (`08` B.5).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cargo = process.env.CARGO || 'cargo';

console.log('Phase 1 bench suite (P1-35)\n');

const r = spawnSync(
  cargo,
  ['bench', '-p', 'psyclone-bench', '--bench', 'tile_size_sweep', '--', '--quick'],
  { cwd: root, encoding: 'utf8', shell: process.platform === 'win32' },
);
// --quick may not exist; try without
if (r.status !== 0) {
  console.log('tile_size_sweep full run (may take a while)…');
  const r2 = spawnSync(cargo, ['bench', '-p', 'psyclone-bench', '--', '--test'], {
    cwd: root,
    encoding: 'utf8',
    shell: process.platform === 'win32',
  });
  // criterion --test compiles benches as tests
  console.log(r2.stdout?.slice(-500) || r2.stderr?.slice(-500) || '');
} else {
  console.log(r.stdout?.slice(-500) || '');
}

const sweep = join(root, 'bench/tile-size-sweep.json');
if (existsSync(sweep)) {
  console.log('\nExisting tile-size-sweep.json present — review before ADR-013 lock.');
  const j = JSON.parse(readFileSync(sweep, 'utf8'));
  console.log(JSON.stringify(j, null, 2).slice(0, 400));
}
console.log('\nADR-013 remains provisional until a pinned-machine sweep is committed');
console.log('with an explicit CHANGELOG entry in bench/CHANGELOG.md.');
