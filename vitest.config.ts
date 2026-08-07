/**
 * Vitest configuration.
 *
 * Spec: **ADR-018** (Vitest for TypeScript unit, Vitest + React Testing Library for
 * components), [`10-Testing-Strategy.md` §7], §8.
 *
 * # Projects, and why they are split by environment rather than by package
 *
 * `10` §8 requires the cross-boundary tests to run "against a **real `psyclone-wasm`
 * release build** — never a mock, because a mocked boundary tests the mock". Those need
 * Node (to `readFileSync` the artifact and `initSync` it). The component tests need
 * jsdom. Mixing the two in one project means every boundary test pays jsdom's startup
 * and, worse, runs against jsdom's `WebAssembly` rather than Node's.
 */

import { resolve } from 'node:path';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const root = import.meta.dirname;

export default defineConfig({
  test: {
    projects: [
      {
        // Layer 1 — the generated wire contract as an artifact (03 §6.7). Node, because
        // the assertions read the emitted files: 09 §4 Phase 0 exit criterion 14 is about
        // what the generator produces, and the drift check cannot see a *missing* type.
        plugins: [],
        test: {
          name: 'shared-types',
          root,
          environment: 'node',
          include: ['packages/shared-types/test/**/*.test.ts'],
        },
      },
      {
        // Layer 1 — the GPU capability probe (P0-25). jsdom, because the probe's job is
        // to answer honestly in a runtime that has a `document` and no GPU — which is
        // both the headless-CI case and the case a `throw` would get wrong. The real
        // WebGL2/WebGPU columns are exercised in headless Chromium by
        // `tests/e2e/probe-gpu.mjs`; a browser is the only place they mean anything.
        plugins: [],
        test: {
          name: 'gpu',
          root,
          environment: 'jsdom',
          include: ['packages/gpu/test/**/*.test.ts'],
        },
      },
      {
        // Layer 1 — PSD Tier 1 reader (P1-28). Node: pure ArrayBuffer parsing.
        plugins: [],
        test: {
          name: 'psd-ts',
          root,
          environment: 'node',
          include: ['packages/psd-ts/test/**/*.test.ts'],
        },
      },
      {
        // Layer 3 — the boundary. 10 §8.
        plugins: [],
        test: {
          name: 'core-bindings',
          root,
          environment: 'node',
          include: ['packages/core-bindings/test/**/*.test.ts'],
        },
      },
      {
        // Layer 4 — Zustand stores and the command registry. 10 §7.1.
        plugins: [],
        test: {
          name: 'ui-state',
          root,
          environment: 'node',
          include: ['packages/ui-state/test/**/*.test.ts'],
        },
      },
      {
        // Layer 6 — platform prefs (P2-05).
        plugins: [],
        test: {
          name: 'platform',
          root,
          environment: 'node',
          include: ['packages/platform/test/**/*.test.ts'],
        },
      },
      {
        // Shell services (P2-36 MemoryBroker) — pure Node, no Electron.
        plugins: [],
        test: {
          name: 'desktop-services',
          root,
          environment: 'node',
          include: ['apps/desktop/test/**/*.test.ts'],
        },
      },
      {
        // Layer 5 — components with behaviour. 10 §7.2.
        plugins: [react()],
        test: {
          name: 'ui',
          root,
          environment: 'jsdom',
          include: ['packages/ui/test/**/*.test.tsx', 'packages/ui/test/**/*.test.ts'],
          setupFiles: [resolve(root, 'packages/ui/test/setup.ts')],
        },
      },
    ],
  },
});
