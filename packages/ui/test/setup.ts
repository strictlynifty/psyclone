/**
 * Vitest setup for the `ui` project.
 *
 * Spec: **ADR-018** (Vitest + React Testing Library), [`10-Testing-Strategy.md` §7.2].
 */

import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// RTL's automatic cleanup registers itself through the *global* `afterEach`, which only
// exists when Vitest runs with `globals: true`. This project does not (explicit imports
// are easier to trace), so cleanup is wired by hand. Without it, every `render` leaks
// into `document.body` and `getByTestId` starts reporting "found multiple elements" —
// a failure mode that looks like a component bug and is not.
afterEach(() => {
  cleanup();
});

// jsdom has no 2D canvas without the native `canvas` package, and `getContext` logs a
// multi-line "Not implemented" through jsdom's virtual console every time it is called —
// ten times per perf-HUD test run, which buries real output. Returning `null` explicitly
// is what jsdom means anyway, and it is the branch P0-31's HUD is written to survive:
// `perfHud.ts` skips drawing when there is no context and still updates its readouts.
// The sparkline's *drawing* is tested directly against a recording context in
// `perfHud.test.tsx`, which asserts what was drawn rather than that a canvas exists —
// stronger evidence than a native canvas build would give, and no native dependency
// (ADR-025).
HTMLCanvasElement.prototype.getContext = function getContext() {
  return null;
} as typeof HTMLCanvasElement.prototype.getContext;

// jsdom has no `matchMedia`, and `02` §11.4's reduced-motion branch reads it. A stub
// that reports "no preference" keeps the default path under test; the reduced-motion
// path gets its own explicit test when there is an animation to test.
if (typeof globalThis.matchMedia !== 'function') {
  Object.defineProperty(globalThis, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}
