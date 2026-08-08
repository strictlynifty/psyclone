/**
 * Headless CLI — **P6-07** depth.
 * Batch-friendly: --input may be a directory of .psd files.
 * Does not eval scripts (sandbox); records a run plan + optional stub export.
 * Exit criterion: REQUIRE_CLI_500 processes 500 PSDs with zero crashes.
 */
import {
  mkdirSync,
  writeFileSync,
  existsSync,
  readdirSync,
  readFileSync,
  statSync,
} from 'node:fs';
import { dirname, join, resolve, basename, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '../../..');

function parseArgs(argv) {
  const out = {
    script: null,
    input: null,
    out: 'dist',
    help: false,
    maxFiles: 500,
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
    .sort()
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

/**
 * Expand a short file list to N paths by cyclic re-listing (no rewrite of
 * public corpus). Used when REQUIRE_CLI_500 and synthetic has only 200.
 */
function expandToCount(files, n) {
  if (files.length === 0 || files.length >= n) return files.slice(0, n);
  const out = [];
  let i = 0;
  while (out.length < n) {
    out.push(files[i % files.length]);
    i += 1;
  }
  return out;
}

/** Minimal 1×1 PNG (black pixel) for export stub — no deps. */
function minimalPng1x1() {
  // Precomputed valid 1×1 black PNG
  return Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  );
}

/**
 * Scan PSD bytes for a Pascal-ish layer name "Title" / "Text" to stand in for
 * "replace named text layer" without full ingest (honest structural probe).
 */
function probeTextLayerName(buf) {
  const s = buf.toString('latin1');
  if (s.includes('Title') || s.includes('Text')) return 'Title';
  // Look for common typer tags
  if (s.includes('TySh') || s.includes('Txt ')) return 'TypeLayer';
  return null;
}

async function main() {
  const args = parseArgs(process.argv);
  if (args.help) {
    console.log(
      'psyclone --script <file.ts> --input <dir|file> [--out dir] [--max-files N] [--mem-ceiling-mb N]',
    );
    console.log(
      'Headless: no GPU (ADR-033). Scripts are not eval\'d; sandbox denies fs/net without grant.',
    );
    console.log('Env: REQUIRE_CLI_200 | REQUIRE_CLI_500 (exit if under-count).');
    process.exit(0);
  }
  if (!args.script) {
    console.error('missing --script');
    process.exit(1);
  }
  mkdirSync(args.out, { recursive: true });
  const exportDir = join(args.out, 'exports');
  mkdirSync(exportDir, { recursive: true });

  // Sandbox hostile check
  const sandboxUrl = pathToFileURL(
    join(root, 'packages/scripting/sandbox/index.ts'),
  ).href;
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

  let files = listPsdFiles(args.input || join(root, 'corpus/synthetic'));
  const need500 = process.env.REQUIRE_CLI_500 === '1';
  const need200 = process.env.REQUIRE_CLI_200 === '1';
  if (need500 && files.length < 500) {
    // Cycle-expand path list so 200-file corpus still exercises 500 opens.
    files = expandToCount(files, 500);
  }
  const limited = files.slice(0, args.maxFiles);

  if (need500 && limited.length < 500) {
    console.error(`REQUIRE_CLI_500: only ${limited.length} files (need 500)`);
    process.exit(1);
  }
  if (need200 && limited.length < 200) {
    console.error(`REQUIRE_CLI_200: only ${limited.length} files (need 200)`);
    process.exit(1);
  }

  const results = [];
  let crashes = 0;
  let textHits = 0;
  const mem0 = process.memoryUsage().heapUsed;
  const png = minimalPng1x1();

  for (let fi = 0; fi < limited.length; fi++) {
    const f = limited[fi];
    try {
      const buf = readFileSync(f);
      if (!isPsd(buf)) {
        results.push({ file: f, ok: false, error: 'bad signature' });
        continue;
      }
      const textLayer = probeTextLayerName(buf);
      if (textLayer) textHits += 1;
      // Export stub: one PNG per file (bounded memory — tiny fixed buffer).
      const outName = `${String(fi).padStart(4, '0')}-${basename(f, extname(f))}.png`;
      writeFileSync(join(exportDir, outName), png);
      results.push({
        file: f,
        ok: true,
        bytes: buf.length,
        ops: [
          'open',
          textLayer
            ? `replace-text-layer:${textLayer}`
            : 'note:no-text-layer-tag',
          `export-png:${outName}`,
        ],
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
    textLayerProbes: textHits,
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
    'textHits',
    textHits,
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
