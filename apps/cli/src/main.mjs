/**
 * Headless CLI entry — **P6-07**.
 * Usage: node apps/cli/src/main.mjs --script x.ts --input '*.psd' --out dist/
 * Core runs with no GPU (ADR-033).
 */
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '../../..');

function parseArgs(argv) {
  const out = { script: null, input: null, out: 'dist', help: false };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') out.help = true;
    else if (a === '--script') out.script = argv[++i];
    else if (a === '--input') out.input = argv[++i];
    else if (a === '--out') out.out = argv[++i];
  }
  return out;
}

function main() {
  const args = parseArgs(process.argv);
  if (args.help || !args.script) {
    console.log('psyclone --script <file.ts> --input <glob> [--out dir]');
    console.log('Headless: no GPU context (ADR-033). Scripts run under sandbox (P6-06).');
    process.exit(args.help ? 0 : 1);
  }
  mkdirSync(args.out, { recursive: true });
  // Scaffold: write a run manifest rather than executing TS (no eval of untrusted scripts here).
  const report = {
    script: args.script,
    input: args.input,
    out: args.out,
    gpu: false,
    sandbox: true,
    status: 'scaffold-ok',
  };
  const reportPath = join(args.out, 'cli-run.json');
  writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log('psyclone-cli scaffold wrote', reportPath);
  // Prove monorepo root reachable
  if (!existsSync(join(root, 'crates/psyclone-core'))) {
    console.error('core crate missing');
    process.exit(1);
  }
}

main();
