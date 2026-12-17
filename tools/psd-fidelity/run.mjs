#!/usr/bin/env node
/**
 * PSD multi-layer fidelity harness driver.
 * Runs vitest project case (Node cannot resolve TS .js import map).
 */
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const r = spawnSync(
  'npx',
  [
    'pnpm@10',
    '--filter',
    '@psyclone/psd-ts',
    'exec',
    'vitest',
    'run',
    '--project',
    'psd-ts',
    'packages/psd-ts/test/fidelityHarness.test.ts',
  ],
  { cwd: root, stdio: 'inherit', shell: true },
);
process.exit(r.status ?? 1);
