/**
 * The document-worker entry point, as seen by the bundler.
 *
 * Spec: [`03-Architecture-Overview.md` §5.2].
 *
 * # Why this file exists at all
 *
 * The worker's *implementation* is
 * `@psyclone/core-bindings/src/worker/documentWorker.ts`, where it belongs — layer 3
 * (`03` §2), usable from a CLI and from a test harness, with no knowledge of the UI.
 *
 * But a bundler discovers a worker by statically matching
 * `new Worker(new URL('./x.ts', import.meta.url), { type: 'module' })`, and `new URL`
 * cannot resolve a bare package specifier. So the reference has to be **relative to a
 * file inside the package that constructs the worker**. This is that file: two lines,
 * no logic, and a module the bundler can follow.
 *
 * Putting the logic here instead would be the wrong fix — it would move the core proxy
 * from layer 3 to layer 5 to satisfy a bundler.
 */

import '@psyclone/core-bindings/src/worker/documentWorker.js';
