/**
 * Playwright configuration — `pnpm test:e2e`.
 *
 * Spec: **ADR-018** ("End-to-end: **Playwright** driving the packaged Electron app"),
 * [`10-Testing-Strategy.md` §9], §13.1 (`test:e2e` on all three OSes, real GPU,
 * blocking on `main`).
 *
 * # Phase 0 state, stated honestly
 *
 * There are **no E2E specs yet**, because there is nothing to drive: `09` §4 Phase 0's
 * scope-out list is "Any panel other than an empty shell", and driving an empty shell
 * through Playwright asserts that Electron works, which is Electron's job to test.
 * `10` §9's suite lands with Phase 2's editing MVP, and `03` §13.2 only makes `test:e2e`
 * blocking on `main` and release branches.
 *
 * What exists instead, and runs today, is `tests/e2e/verify-vertical-slice.mjs` — the
 * renderer bundle loaded in headless Chromium with the same COOP/COEP headers the
 * `psy://` handler sets. It proves the half of `09` §4 exit criterion 3 that does not
 * need a window. `pnpm test:slice`.
 *
 * ADR-018 also warns why this tier must stay small: "Playwright against a packaged
 * Electron app is slow and needs a real GPU on the runner, so the E2E tier must stay
 * small and deliberate."
 */

import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  // Only `*.spec.ts` — `verify-vertical-slice.mjs` is a standalone script, not a spec.
  testMatch: /.*\.spec\.ts$/,
  fullyParallel: false,
  forbidOnly: process.env['CI'] === 'true',
  retries: process.env['CI'] === 'true' ? 1 : 0,
  workers: 1,
  reporter: process.env['CI'] === 'true' ? [['github'], ['list']] : [['list']],
  timeout: 60_000,
  use: {
    // 10 §13.3: E2E traces and videos retained on failure only, 7 days.
    trace: 'retain-on-failure',
    video: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  outputDir: './tests/e2e/artifacts',
});
