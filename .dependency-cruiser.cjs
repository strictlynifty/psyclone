/**
 * dependency-cruiser configuration.
 *
 * Spec: 03-Architecture-Overview.md §2.2 — "No cyclic imports (module *and* package
 * level): **`dependency-cruiser`** with `no-circular` at error severity, plus
 * `no-orphans` at warn." Runs as `pnpm lint:deps`, and in CI stage 0 (10 §13.2).
 *
 * eslint-plugin-boundaries and this tool overlap deliberately: boundaries encodes the
 * *allowlist* (which layer may see which), dependency-cruiser catches *cycles*, which
 * an allowlist cannot express — A may depend on B and B on A while both are inside the
 * same permitted layer.
 */

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment:
        '03 §2.1: "there are no cycles anywhere in the graph". A cycle makes the layer ' +
        'cake unbuildable in dependency order and defeats TypeScript project references.',
      from: {},
      to: { circular: true },
    },
    {
      name: 'no-orphans',
      severity: 'warn',
      comment: 'A module nothing imports is either dead or a missing wire-up.',
      from: {
        orphan: true,
        pathNot: [
          '(^|/)[.][^/]+[.](?:js|cjs|mjs|ts|json)$',
          '[.]d[.]ts$',
          '(^|/)tsconfig[.]json$',
          '(^|/)(?:babel|vitest|vite|electron[.]vite|eslint)[.]config[.](?:js|cjs|mjs|ts)$',
          // Entry points, by definition imported by nobody in-repo.
          '^apps/desktop/src/(main|preload|renderer)/',
          '^packages/core-bindings/src/worker/documentWorker[.]ts$',
        ],
      },
      to: {},
    },
    {
      name: 'no-shell-imports-from-packages',
      severity: 'error',
      comment:
        '03 §2.1: "React components may not import from apps/desktop. The UI cannot know ' +
        'it is inside Electron."',
      from: { path: '^packages/' },
      to: { path: '^apps/' },
    },
    {
      name: 'no-react-in-bindings-or-gpu',
      severity: 'error',
      comment:
        'Spine Rule 2 / 03 §2.2: React must never appear in the bindings, the GPU backend ' +
        'or the imperative overlay. packages/ui/src/perf/hud/ is on the list because ' +
        '03 §14.2 says the perf HUD "is an overlay canvas, not a React tree — it is a ' +
        'per-frame path and Spine Rule 2 applies to it too" (P0-31). Its React shim is ' +
        'packages/ui/src/perf/PerfHudHost.tsx, one directory up, and it renders once per ' +
        'toggle rather than once per frame.',
      from: {
        path:
          '^packages/(core-bindings|gpu)/|^packages/ui/src/viewport/overlay/|' +
          '^packages/ui/src/perf/hud/',
      },
      to: { path: 'node_modules/(react|react-dom)/' },
    },
    {
      name: 'no-hand-edited-generated-types',
      severity: 'error',
      comment:
        'CLAUDE.md §10 / 03 §6.7: packages/shared-types is generated. Nothing inside it ' +
        'may import outward — that would mean somebody edited it.',
      from: { path: '^packages/shared-types/src/generated/' },
      to: { pathNot: '^packages/shared-types/src/generated/' },
    },
  ],

  options: {
    // `doNotFollow`, not `exclude`. The difference is load-bearing and it cost this
    // config a silently dead rule: `exclude` drops the module **and every edge to it**,
    // so with `node_modules` excluded, `no-react-in-bindings-or-gpu` — whose `to` is a
    // path inside `node_modules` — could never match anything. Adding
    // `import * as React from 'react'` to `packages/core-bindings` produced zero
    // dependency-cruiser violations (observed 2026-08-06). `doNotFollow` keeps the edge
    // and merely stops the traversal at the package boundary, which is the property
    // that was actually wanted. The ESLint `no-restricted-imports` rule caught it the
    // whole time — but two guards that both claim to enforce Spine Rule 2, one of which
    // is vacuous, is worse than one.
    doNotFollow: { path: 'node_modules' },
    exclude: {
      path: [
        '\\.test\\.(ts|tsx)$',
        '^packages/core-bindings/wasm/',
        '^(apps|packages)/[^/]+/(dist|out)/',
      ],
    },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.base.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
      extensions: ['.js', '.jsx', '.ts', '.tsx', '.mjs'],
    },
    reporterOptions: {
      text: { highlightFocused: true },
    },
  },
};
