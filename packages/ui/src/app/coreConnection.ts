/**
 * Owning the `CoreHandle`, outside React.
 *
 * Spec: **ADR-016**, **Spine Rule 2**, [`03-Architecture-Overview.md` §7.3].
 *
 * > "No pixel data, no tile data, no `ArrayBuffer` and no core handle may be stored in
 * > any React state or Zustand store." — ADR-016
 *
 * So the handle lives here, in a module singleton, and React learns about it only
 * through the plain strings pushed into `@psyclone/ui-state`. That is not a stylistic
 * preference: a `CoreHandle` in a Zustand store means a `CoreHandle` in a React
 * dependency array, which means a re-render whenever the core is replaced — and
 * `WorkerHost.reloadCore()` (`03` §13.1) replaces it on every Rust rebuild.
 *
 * # The topology, and the fallback
 *
 * `09` §4 Phase 0 exit criterion 3 requires the string to cross **renderer → worker →
 * wasm and back**, so the worker transport is tried first. A direct transport is used
 * only if a module worker cannot be constructed, and the fallback is *reported* rather
 * than hidden — `03` §5.2 puts the core in a worker for a reason, and a silent
 * downgrade to the main thread would be a performance defect nobody could see.
 */

import {
  DirectTransport,
  WorkerHost,
  WorkerTransport,
  formatCoreError,
  loadCore,
  type CoreError,
  type CoreHandle,
  type CoreTransport,
  type ReloadReport,
  type Result,
} from '@psyclone/core-bindings';
import type { CoreTopology } from '@psyclone/ui-state';

/**
 * The supervisor, not the client (`03` §4 C27, `03` §13.1 item 3).
 *
 * `WorkerHost` outlives every `CoreClient` it spawns, which is why *it* is the module
 * singleton and `coreHandle()` reads through it. Caching the client here instead would
 * hand out a disposed instance after the first `reloadCore()`.
 */
let host: WorkerHost | null = null;
let topology: CoreTopology = 'none';

/** The live handle, or `null` before boot. Never put this in React state. */
export function coreHandle(): CoreHandle | null {
  return host?.client ?? null;
}

export interface CoreConnection {
  readonly banner: string;
  readonly protocol: string;
  readonly topology: CoreTopology;
  readonly coreVersion: string;
  readonly target: string;
}

/**
 * Construct the document worker.
 *
 * The `new Worker(new URL(...), { type: 'module' })` form is load-bearing: it is the
 * literal pattern Vite statically analyses to emit the worker chunk. Rewriting it to
 * compute the URL first silently produces a worker that 404s at runtime.
 */
function spawnDocumentWorker(): Worker {
  return new Worker(new URL('./documentWorker.ts', import.meta.url), {
    type: 'module',
    name: 'psyclone-document-worker',
  });
}

async function makeTransport(): Promise<CoreTransport> {
  if (typeof Worker === 'function') {
    try {
      return await WorkerTransport.attach(spawnDocumentWorker());
    } catch (cause) {
      console.warn(
        `[psyclone] document worker unavailable, falling back to a same-thread core. ` +
          `03 §5.2 wants the core in a worker; this is a degraded mode, not a choice. ` +
          `Cause: ${String(cause)}`,
      );
    }
  }
  return new DirectTransport(await loadCore());
}

/**
 * Boot the core and return what the UI is allowed to know about it: strings.
 *
 * `09` §5 day 3's honesty test — "change it, rebuild, watch it change" — works because
 * every value here originates in `psyclone-core`, not in TypeScript.
 */
export async function connectCore(): Promise<CoreConnection> {
  // P0-26: the host is what spawns the core, not `CoreClient.create` directly, so that
  // `reloadCore()` exists from the first boot rather than being retrofitted onto a
  // singleton that was never designed to be replaced.
  host = await WorkerHost.start(async () => {
    const t = await makeTransport();
    topology = t.kind;
    return t;
  });
  const client = host.client;

  const banner = await client.versionBanner();
  if (!banner.ok) {
    throw new Error(`core version banner failed: ${formatCoreError(banner.error)}`);
  }

  const version = await client.query({ kind: 'Version' });
  if (!version.ok) {
    throw new Error(`core Version query failed: ${formatCoreError(version.error)}`);
  }
  if (version.value.kind !== 'Version') {
    throw new Error(`core answered a Version query with ${version.value.kind}`);
  }

  return {
    banner: banner.value,
    protocol: `${client.protocol.major}.${client.protocol.minor}`,
    topology,
    coreVersion: version.value.coreVersion,
    target: version.value.target,
  };
}

/**
 * **P0-26** — swap the Rust core underneath the running UI.
 *
 * `03` §13.1: the `cargo watch` → `build:wasm:fast` watcher writes a new `.wasm` and
 * "the document worker is torn down and respawned; **the React tree is not
 * remounted**". That second clause is why this is a function and not a page reload: a
 * remount loses every piece of session state the developer had set up to reproduce the
 * bug they are chasing.
 *
 * Phase 0 ships reload-and-reopen — see `WorkerHost`'s doc comment and OQ-03-08 for
 * why, and read {@link ReloadReport.mode} rather than assuming.
 */
export async function reloadCore(): Promise<Result<ReloadReport, CoreError>> {
  if (host === null) {
    throw new Error('reloadCore() called before connectCore()');
  }
  return host.reloadCore();
}

/** Subscribe to reloads. This is what refreshes the banner without a window reload. */
export function onCoreReloaded(listener: (report: ReloadReport) => void): () => void {
  return host?.onReload(listener) ?? (() => undefined);
}

/** How many times the core has been replaced. Monotonic across the session. */
export function coreGeneration(): number {
  return host?.generation ?? 0;
}

/** Tear down. Called on unmount; `reloadCore()` does its own, finer-grained teardown. */
export async function disconnectCore(): Promise<void> {
  const h = host;
  host = null;
  topology = 'none';
  await h?.dispose();
}
