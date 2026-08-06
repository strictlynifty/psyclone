#!/usr/bin/env node
// tools/arch-check — the Rust half of 03 §2.2's enforcement table.
//
// Spec: 03-Architecture-Overview.md §2.2:
//
//   | Core stays embedder-agnostic | **tools/arch-check** — a CI script asserting
//   | `cargo tree -p psyclone-core` contains none of `wasm-bindgen`, `napi`, `uniffi`,
//   | `web-sys`, `js-sys` | CI |
//
// and 10-Testing-Strategy.md §5.2:
//
//   | `tools/gen-golden` is a separate crate with **no dependency on `psyclone-core`**,
//   | CI-enforced (`cargo tree -p gen-golden | grep psyclone-core` must be empty).
//
// Both checks are about the same property — a boundary that only exists in prose is a
// boundary that will be crossed — and both fail the build rather than filing a comment.
//
// Three more checks joined them with work items P0-29 and P0-30 (Spine A7):
//
//   * ADR-033 rule 2 — `cargo tree -p psyclone-core --no-default-features` contains no
//     GPU, windowing or browser crate. This is the half `pnpm build:headless` cannot
//     catch: an unconditional GPU dependency compiles headless perfectly well and passes
//     every test. What it destroys shows up only in the dependency tree.
//   * ADR-033 rule 2 — the `gpu` feature exists and is not in `default`, so
//     `--no-default-features` means something.
//   * ADR-029 rule 4 / INV-41 — no arena handle in the generated wire contract.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

/**
 * Crates that mean "this build needs a GPU, a window, or a browser". ADR-033 rule 2: "No
 * `psyclone-core` code path may require a GPU adapter, a canvas, a window, or any browser
 * global to reach a correct result — only to reach a *fast* one."
 *
 * The list is deliberately over-broad at the leaves (a windowing crate is as fatal to a
 * headless CLI as a GPU one) and names the *transitive* crates too, because the way this
 * property is actually lost is a convenience dependency that pulls `wgpu` three levels
 * down. A GPU dependency added correctly — `optional = true` behind the `gpu` feature —
 * does not appear in a `--no-default-features` tree and passes.
 */
const HOST_CRATES = [
  // GPU
  'wgpu',
  'wgpu-core',
  'wgpu-hal',
  'wgpu-types',
  'naga',
  'ash',
  'metal',
  'glow',
  'gl',
  'gpu-allocator',
  'gpu-alloc',
  'd3d12',
  'khronos-egl',
  // Windowing / display
  'winit',
  'glutin',
  'raw-window-handle',
  'sdl2',
  'x11-dl',
  'x11rb',
  'wayland-client',
  'cocoa',
  'core-graphics',
  // Browser / embedder
  'web-sys',
  'js-sys',
  'wasm-bindgen',
  'napi',
  'napi-derive',
  'uniffi',
];

/** @type {{ crate: string, args?: string[], label?: string, forbidden: string[], why: string }[]} */
const RULES = [
  {
    crate: 'psyclone-core',
    forbidden: ['wasm-bindgen', 'napi', 'napi-derive', 'uniffi', 'web-sys', 'js-sys'],
    why:
      '03 §2.1: "crates/psyclone-core may not depend on wasm-bindgen, napi, or uniffi. ' +
      'Those live in the three thin adapter crates. The core does not know what it is ' +
      'embedded in." Spine Rule 1 depends on this: the core also compiles to an iOS ' +
      'XCFramework, and an embedder dependency here forecloses that.',
  },
  {
    // ADR-033 / P0-29. This is the half `pnpm test:headless` cannot catch: an
    // unconditional GPU dependency still *compiles* headless and still passes every test.
    // What it destroys is the property — that the core depends on no host — and the only
    // place that shows up is the dependency tree.
    crate: 'psyclone-core',
    args: ['--no-default-features'],
    label: 'psyclone-core (headless)',
    forbidden: HOST_CRATES,
    why:
      'ADR-033 rule 2: the GPU is behind a default-off Cargo feature, and no core code ' +
      'path may require a GPU adapter, a canvas, a window or a browser global to reach a ' +
      'correct result. A GPU dependency belongs behind `gpu = ["dep:…"]`, not in ' +
      '[dependencies]. 09 §4 Phase 0 exit criterion 14 makes `pnpm build:headless && ' +
      'pnpm test:headless` blocking on every merge, "with no GPU, no windowing and no ' +
      'browser present in the job".',
  },
  {
    crate: 'gen-golden',
    forbidden: ['psyclone-core', 'psyclone-protocol', 'psyclone-testkit'],
    why:
      '10 §5.2: gen-golden\'s "only job is to be **differently wrong** from the ' +
      'production compositor, and a shared dependency destroys that property." A golden ' +
      'blessed from a generator that shares code with the thing it checks is a tautology.',
  },
];

let failed = false;

function cargoTree(crate, args = []) {
  try {
    return execFileSync(
      'cargo',
      ['tree', '-p', crate, '--edges', 'normal', '--prefix', 'none', ...args],
      {
        cwd: ROOT,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
  } catch (cause) {
    console.error(
      `arch-check: could not run \`cargo tree -p ${crate} ${args.join(' ')}\`: ${cause}`,
    );
    failed = true;
    return '';
  }
}

console.log('arch-check: 03 §2.2 + 10 §5.2 + ADR-033');

for (const { crate, args, label, forbidden, why } of RULES) {
  const name = label ?? crate;
  const tree = cargoTree(crate, args);
  if (tree === '') continue;

  // `cargo tree --prefix none` prints "name version" per line. Match the name exactly so
  // that `psyclone-protocol` does not trip a rule written for `psyclone-core`.
  const names = new Set(
    tree
      .split('\n')
      .map((line) => line.trim().split(/\s+/)[0])
      .filter(Boolean),
  );

  const violations = forbidden.filter((f) => names.has(f));
  if (violations.length > 0) {
    console.error(
      `\narch-check: FAIL — \`${name}\` depends on ${violations.join(', ')}\n  ${why}\n`,
    );
    failed = true;
  } else {
    const summary =
      forbidden.length > 8
        ? `${forbidden.length} GPU/windowing/browser crates`
        : forbidden.join(', ');
    console.log(`  ok  ${name} — none of: ${summary}`);
  }
}

// ADR-033 rule 2, the other half: the feature must exist and must be OFF by default. A
// `gpu` that quietly joins `default` makes every check above pass while `pnpm
// build:headless` builds something nobody asked for.
try {
  const meta = JSON.parse(
    execFileSync('cargo', ['metadata', '--format-version', '1', '--no-deps'], {
      cwd: ROOT,
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    }),
  );
  const core = meta.packages.find((p) => p.name === 'psyclone-core');
  if (!core) {
    console.error('\narch-check: FAIL — psyclone-core is not in the workspace metadata\n');
    failed = true;
  } else if (!('gpu' in core.features)) {
    console.error(
      '\narch-check: FAIL — psyclone-core declares no `gpu` feature.\n' +
        '  ADR-033 rule 2: "The GPU is behind a Cargo feature. Default-off in the core; ' +
        'the wasm, napi and uniffi targets enable it."\n',
    );
    failed = true;
  } else if ((core.features.default ?? []).includes('gpu')) {
    console.error(
      '\narch-check: FAIL — psyclone-core enables `gpu` by default.\n' +
        '  ADR-033 rule 2 requires it default-off, which is what makes ' +
        '`--no-default-features` (pnpm build:headless / test:headless) mean anything.\n',
    );
    failed = true;
  } else {
    console.log('  ok  psyclone-core — `gpu` feature exists and is default-off (ADR-033)');
  }
} catch (cause) {
  console.error(`arch-check: could not read cargo metadata: ${cause}`);
  failed = true;
}

// ADR-029 rule 4 / INV-41: "no serialized .psy manifest contains an arena index, an arena
// generation, or any pixel byte." The generated wire contract is the part of that which is
// checkable in Phase 0 — `LayerHandle` has no Serialize and no TS impl, so it cannot reach
// TypeScript by accident; this catches someone teaching it one.
const SHARED_TYPES = join(ROOT, 'packages/shared-types/src');
if (existsSync(SHARED_TYPES)) {
  const offenders = readdirSync(SHARED_TYPES, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.ts'))
    .map((e) => join(e.parentPath ?? e.path, e.name))
    .filter((file) => /\bLayerHandle\b/.test(readFileSync(file, 'utf8')));

  if (offenders.length > 0) {
    console.error(
      '\narch-check: FAIL — an arena handle reached the generated wire contract:\n' +
        offenders.map((f) => `    ${f}`).join('\n') +
        '\n  ADR-029 rule 4 / INV-41: `LayerHandle { index, generation }` is a runtime ' +
        'accelerator and must never appear in .psy, the plugin API, the undo log, the ' +
        'change feed, or any reference that outlives the process. Use `LayerId`.\n',
    );
    failed = true;
  } else {
    console.log('  ok  shared-types — no LayerHandle in the wire contract (ADR-029, INV-41)');
  }
}

// The tile-size trap, checked mechanically. CLAUDE.md §9: "a literal `128` in a loop
// bound, a tile-index computation, an atlas-packing routine or a `.psy` reader is a bug
// that stays invisible until it meets a document written at another size."
//
// The rule cannot be "no 128 anywhere" — DEFAULT_TILE_SIZE has to say 128 once. It is
// "128 appears in exactly one place in psyclone-core, and that place is the constant."
// P1-01 split the module into tiles/{mod,store}.rs; scan every .rs under tiles/.
const TILES_DIR = join(ROOT, 'crates/psyclone-core/src/tiles');
if (existsSync(TILES_DIR)) {
  const tileFiles = readdirSync(TILES_DIR)
    .filter((name) => name.endsWith('.rs'))
    .map((name) => join(TILES_DIR, name));

  /** @type {{ file: string, line: string, i: number }[]} */
  const offenders = [];
  for (const file of tileFiles) {
    const body = readFileSync(file, 'utf8');
    const lines = body.split('\n');
    const testIdx = lines.findIndex((l) => l.trim() === 'mod tests {');
    const code = lines
      .slice(0, testIdx === -1 ? lines.length : testIdx)
      .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l));

    for (let i = 0; i < code.length; i++) {
      const line = code[i] ?? '';
      if (!/\b128\b/.test(line)) continue;
      if (line.includes('DEFAULT_TILE_SIZE')) continue;
      if (/PERMITTED_TILE_SIZES/.test(line)) continue;
      // Spine A1 rule 3's permitted-values list is not a hard-coded default.
      if (/\b64\s*,\s*128\s*,\s*256\s*,\s*512\b/.test(line)) continue;
      offenders.push({ file, line, i });
    }
  }

  if (offenders.length > 0) {
    console.error(
      '\narch-check: FAIL — a bare `128` in psyclone-core/src/tiles/ outside ' +
        'DEFAULT_TILE_SIZE:\n' +
        offenders
          .map(
            ({ file, line, i }) =>
              `    ${file.replace(ROOT + '\\', '').replace(ROOT + '/', '')}:${i + 1}: ${line.trim()}`,
          )
          .join('\n') +
        '\n  Spine A1 rule 1: tileSize is a per-TileStore field. Read `store.tile_size()`.\n',
    );
    failed = true;
  } else {
    console.log('  ok  psyclone-core tiles — 128 appears only as DEFAULT_TILE_SIZE (Spine A1)');
  }
}

// The Electron main bundle's externalisation boundary — `09` §4 Phase 0 exit criterion 3.
//
// The architect's 2026-08-06 ruling (recorded in `apps/desktop/electron.vite.config.ts`
// and `13` §6.1): **first-party workspace packages are bundled into the main process,
// everything else stays external.** Before it, `externalizeDepsPlugin()` externalised
// `@psyclone/core-bindings` too, Node was handed `src/index.ts` at runtime, and the main
// process threw `ERR_MODULE_NOT_FOUND` before any window existed.
//
// The ruling has two halves and only one of them is obvious. Un-externalising is easy to
// get right; keeping the *rest* external is easy to get wrong, and a bundled native
// `.node` addon does not load at all. So this asserts the boundary in both directions,
// against the built artefact rather than against the config that produced it.
const MAIN_OUT = join(ROOT, 'apps/desktop/out/main');
if (existsSync(MAIN_OUT)) {
  const bundles = readdirSync(MAIN_OUT).filter((f) => f.endsWith('.js'));
  /** Every bare `import … from '<specifier>'` left in the emitted bundle. */
  const externals = new Set();
  for (const file of bundles) {
    const body = readFileSync(join(MAIN_OUT, file), 'utf8');
    for (const m of body.matchAll(/(?:^|\n)\s*import\s[^;]*?from\s*["']([^"']+)["']/g)) {
      if (m[1] !== undefined) externals.add(m[1]);
    }
    for (const m of body.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g)) {
      if (m[1] !== undefined) externals.add(m[1]);
    }
  }

  const firstParty = [...externals].filter((s) => s.startsWith('@psyclone/'));
  if (bundles.length === 0) {
    console.error('\narch-check: FAIL — apps/desktop/out/main holds no .js bundle to check\n');
    failed = true;
  } else if (firstParty.length > 0) {
    console.error(
      '\narch-check: FAIL — the Electron main bundle still externalises a workspace ' +
        `package: ${firstParty.join(', ')}\n` +
        "  `@psyclone/*` packages publish `exports['.'] → ./src/index.ts`. Externalised, " +
        'Node resolves them at runtime, is handed TypeScript, and the main process dies ' +
        'before creating a window (09 §4 Phase 0 exit criterion 3). Bundle them: ' +
        '`externalizeDepsPlugin({ exclude: firstPartyDeps })` in electron.vite.config.ts.\n',
    );
    failed = true;
  } else {
    console.log(`  ok  electron main — no @psyclone/* left external (${externals.size} externals)`);
  }

  // The other direction. `electron` and the Node built-ins must NOT have been bundled;
  // bundling `node:fs` is not even possible, but a config that drops electron-vite's
  // base externals would silently try, and the failure is at runtime.
  const wantExternal = ['electron', 'node:path', 'node:url'];
  const missing = wantExternal.filter((s) => !externals.has(s));
  if (missing.length > 0) {
    console.error(
      `\narch-check: FAIL — the Electron main bundle no longer externalises ${missing.join(', ')}\n` +
        '  electron-vite externalises `electron` and every Node built-in for the main and ' +
        'preload environments. Un-externalising first-party packages must not disturb ' +
        'that; see the ruling in apps/desktop/electron.vite.config.ts.\n',
    );
    failed = true;
  } else {
    console.log('  ok  electron main — electron and node: built-ins are still external');
  }

  // Native addons. ADR-012 loads the `.node` through `createRequire` with a path computed
  // at runtime, from a `utilityProcess` child. A bundler that ever *could* follow it would
  // inline a binary that cannot be `dlopen`ed from a bundle — so assert both that no
  // `.node` was emitted beside the bundles and that the runtime `createRequire` is intact.
  const emittedAddons = readdirSync(MAIN_OUT).filter((f) => f.endsWith('.node'));
  const hostEntry = join(MAIN_OUT, 'nativeHostEntry.js');
  const hostEntryOk =
    existsSync(hostEntry) && /createRequire/.test(readFileSync(hostEntry, 'utf8'));
  if (emittedAddons.length > 0 || !hostEntryOk) {
    console.error(
      '\narch-check: FAIL — the native-addon boundary moved.\n' +
        (emittedAddons.length > 0
          ? `  A .node was emitted into out/main: ${emittedAddons.join(', ')}. A bundled ` +
            'native addon does not load.\n'
          : '') +
        (hostEntryOk
          ? ''
          : '  out/main/nativeHostEntry.js no longer reaches its addon through ' +
            '`createRequire`. ADR-012: the addon is dlopen-ed at runtime by the ' +
            'utilityProcess child, never resolved by the bundler.\n'),
    );
    failed = true;
  } else {
    console.log('  ok  electron main — the .node addon is still loaded at runtime (ADR-012)');
  }
} else {
  // Not a silent pass: an unbuilt tree cannot answer this question, and pretending it
  // did is how a check rots.
  console.log(
    '  --  electron main — skipped, apps/desktop/out/main is not built ' +
      '(run `pnpm build` first; CI builds before lint:arch)',
  );
}

process.exit(failed ? 1 : 0);
