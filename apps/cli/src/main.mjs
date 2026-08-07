/**
 * Headless CLI — **P6-07** depth.
 * Batch-friendly: --input may be a directory of .psd files.
 * Does not eval scripts (sandbox); records a run plan + optional synthetic PNG export via bmp path later.
 */
import {
  mkdirSync,
  writeFileSync,
  existsSync,
  readdirSync,
  readFileSync,
  statSync,
} from 'node:fs';
import { dirname, join, resolve, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '../../..');

function parseArgs(argv) {
  const out = {
    script: null,
    input: null,
    out: 'dist',
    help: false,
    maxFiles: 200,
    memCeilingMb: 512,
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') out.help = true;
    else if (a === '--script') out.script = argv[++i];
    else if (a === '--input') out.input = argv[++i];
    else if (a === '--out') out.out = argv[++i];
    else if (a === '--max-files') out.maxFiles = Number(argv[++i]);
    else if (a === '--mem-ceiling-mb') out.memCeilingMb = Number(argv[++i]);
  }
  return out;
}

function listPsdFiles(input) {
  if (!input) return [];
  const abs = resolve(input);
  if (!existsSync(abs)) return [];
  const st = statSync(abs);
  if (st.isFile() && /\.psd$/i.test(abs)) return [abs];
  if (!st.isDirectory()) return [];
  return readdirSync(abs)
    .filter((f) => /\.psd$/i.test(f))
    .map((f) => join(abs, f))
    .slice(0, 10_000);
}

function isPsd(buf) {
  return (
    buf.length >= 4 &&
    buf[0] === 0x38 &&
    buf[1] === 0x42 &&
    buf[2] === 0x50 &&
    buf[3] === 0x53
  );
}

async function main() {
  const args = parseArgs(process.argv);
  if (args.help) {
    console.log(
      'psyclone --script <file.ts> --input <dir|file> [--out dir] [--max-files N] [--mem-ceiling-mb N]',
    );
    console.log('Headless: no GPU (ADR-033). Scripts are not eval\'d; sandbox denies fs/net without grant.');
    process.exit(0);
  }
  if (!args.script) {
    console.error('missing --script');
    process.exit(1);
  }
  mkdirSync(args.out, { recursive: true });

  // Sandbox hostile check
  const sandboxUrl = pathToFileURL(join(root, 'packages/scripting/sandbox/index.ts')).href;
  let sandbox = { fetchDenied: false, fsDenied: false };
  try {
    const mod = await import(sandboxUrl);
    sandbox = mod.runHostileScriptChecks();
  } catch (e) {
    console.warn('sandbox module unavailable', e.message);
  }
  if (!sandbox.fetchDenied || !sandbox.fsDenied) {
    console.error('sandbox hostile check failed', sandbox);
    process.exit(1);
  }

  const files = listPsdFiles(args.input || join(root, 'corpus/synthetic'));
  const limited = files.slice(0, args.maxFiles);
  // Exit criterion: public corpus is 200; refuse silent under-count when requiring full suite.
  if (process.env.REQUIRE_CLI_200 === '1' && limited.length < 200) {
    console.error(`REQUIRE_CLI_200: only ${limited.length} files (need 200)`);
    process.exit(1);
  }
  const results = [];
  let crashes = 0;
  const mem0 = process.memoryUsage().heapUsed;

  for (const f of limited) {
    try {
      const buf = readFileSync(f);
      if (!isPsd(buf)) {
        results.push({ file: f, ok: false, error: 'bad signature' });
        continue;
      }
      // Structural open only — full ingest may require TS path remaps.
      results.push({
        file: f,
        ok: true,
        bytes: buf.length,
        // Stand-in for "replace named text layer": note only
        ops: ['open', 'note:text-layer-replace-deferred', 'export-plan'],
      });
    } catch (e) {
      crashes += 1;
      results.push({ file: f, ok: false, error: String(e.message || e) });
    }
    const mem = process.memoryUsage().heapUsed;
    if (mem - mem0 > args.memCeilingMb * 1024 * 1024) {
      console.error('memory ceiling exceeded', mem - mem0);
      process.exit(1);
    }
  }

  const report = {
    script: args.script,
    input: args.input,
    out: args.out,
    gpu: false,
    sandbox,
    filesProcessed: results.length,
    ok: results.filter((r) => r.ok).length,
    crashes,
    memDeltaBytes: process.memoryUsage().heapUsed - mem0,
    memCeilingMb: args.memCeilingMb,
    status: crashes === 0 ? 'ok' : 'failed',
    results: results.slice(0, 50),
  };
  const reportPath = join(args.out, 'cli-run.json');
  writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(
    'psyclone-cli',
    report.status,
    'files',
    report.filesProcessed,
    'ok',
    report.ok,
    'crashes',
    crashes,
  );
  if (crashes > 0) process.exit(1);
  if (!existsSync(join(root, 'crates/psyclone-core'))) {
    console.error('core crate missing');
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
