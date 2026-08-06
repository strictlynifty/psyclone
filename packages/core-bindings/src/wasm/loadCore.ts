/**
 * Loading the WASM core.
 *
 * Spec: [`03-Architecture-Overview.md` §13.1] — "The wasm artifact is **loaded at
 * runtime**, not bundled, so a Rust rebuild never invalidates the Vite module graph."
 * That property is what makes the 5–15 s `cargo watch` loop tolerable, and it is why
 * this module exists instead of a bare `import`.
 *
 * Two entry points because the artifact has to load in two very different places:
 * a browser/worker (`--target web`, fetch the `.wasm` beside the glue) and Node under
 * Vitest (`initSync` over bytes read from disk). `10` §8 requires the boundary tests to
 * run "against a **real `psyclone-wasm` release build** — never a mock, because a
 * mocked boundary tests the mock", so the Node path is not a convenience, it is the
 * thing that makes those tests mean anything.
 */

import { mergeCoreLogJson } from '../log.js';
import { coreError } from '../protocol/error.js';
import { countCrossing } from '../protocol/count.js';

/* eslint-disable @typescript-eslint/consistent-type-imports */
// The glue is generated; its types come from the emitted .d.ts beside it.
type WasmModule = typeof import('../../wasm/psyclone_wasm.js');
type WasmExports = { memory: WebAssembly.Memory };
/* eslint-enable @typescript-eslint/consistent-type-imports */

/**
 * The raw core surface, plus the linear memory the epoch guard needs.
 *
 * Nothing outside `packages/core-bindings` may hold one of these. Spine Rule 2 /
 * CLAUDE.md §3: "No `ArrayBuffer`, `TileView`, tile data or core handle in React state
 * or any Zustand store."
 */
export interface WasmCore {
  readonly exports: WasmModule;
  /** The instance's linear memory. Its `buffer` is **detached** by every grow. */
  readonly memory: WebAssembly.Memory;
  /** `03` §6.5 part 1. */
  memoryEpoch(): number;
}

/** Reported by the core when a panic escapes into the hook (ADR-021, ADR-022). */
export type PanicSink = (message: string) => void;

/** A batch of `03` §14.1 log records, as JSON, pushed by the core (P0-20). */
export type LogBatchSink = (recordsJson: string) => void;

/** Everything the WASM module imports from its host. */
export interface HostBindings {
  /** `__psyclone.onCorePanic` — the panic hook's report. */
  readonly onCorePanic: PanicSink;
  /**
   * `__psyclone.onCoreLogBatch` — the log ring, pushed **before the trap**.
   *
   * ADR-027 / `03` §6.6 item 1: on wasm a panic traps and the instance is dead, so a
   * *later* drain is not available. The core's hook drains and pushes through this
   * binding while it still can. See `packages/core-bindings/src/log.ts`.
   */
  readonly onCoreLogBatch: LogBatchSink;
}

/**
 * Install the host functions the WASM module imports **before** instantiation.
 *
 * `psyclone-wasm`'s `#[wasm_bindgen(start)]` sets a panic hook that calls
 * `__psyclone.onCorePanic` and `__psyclone.onCoreLogBatch`, and `start` runs *during*
 * instantiation — so if these globals are not present first, the module fails to
 * instantiate with a bare `ReferenceError` that says nothing about what is missing.
 *
 * A bare function is accepted as shorthand for "just the panic sink", which is what the
 * pre-P0-20 call sites pass.
 */
export function installHostBindings(bindings: HostBindings | PanicSink): void {
  const host: HostBindings =
    typeof bindings === 'function'
      ? { onCorePanic: bindings, onCoreLogBatch: defaultLogBatchSink }
      : bindings;
  (globalThis as unknown as { __psyclone?: HostBindings }).__psyclone = host;
}

const defaultPanicSink: PanicSink = (message) => {
  // ADR-022's crash path lands here in Phase 0. The record is deliberately loud: a
  // panic that reached the hook is a defect — and on wasm (ADR-027) it also means the
  // instance is gone, which is why `03` §6.6's Poison latch exists.
  console.error(`[psyclone-core] PANIC: ${message}`);
};

const defaultLogBatchSink: LogBatchSink = (recordsJson) => {
  // Merged into the process-wide logger so that a panic's log tail is not lost when a
  // caller forgot to install its own bridge. `log.ts` owns the parse; importing it here
  // rather than duplicating the tolerance rules keeps one implementation.
  mergeCoreLogJson(recordsJson);
};

function wrap(exports: WasmModule, memory: WebAssembly.Memory): WasmCore {
  return {
    exports,
    memory,
    memoryEpoch: () => {
      countCrossing('jsWasm', 'memory_epoch');
      return exports.memory_epoch();
    },
  };
}

/**
 * Browser / worker path. Fetches `psyclone_wasm_bg.wasm` relative to the glue module.
 *
 * @param wasmUrl override for the `.wasm` location — needed when the artifact is served
 *   from a different origin than the glue, e.g. behind the `psy://` scheme (`03` §5.4).
 */
export async function loadCore(
  options: {
    wasmUrl?: string | URL;
    onCorePanic?: PanicSink;
    onCoreLogBatch?: LogBatchSink;
  } = {},
): Promise<WasmCore> {
  installHostBindings({
    onCorePanic: options.onCorePanic ?? defaultPanicSink,
    onCoreLogBatch: options.onCoreLogBatch ?? defaultLogBatchSink,
  });
  const glue: WasmModule = await import('../../wasm/psyclone_wasm.js');
  const out = (await glue.default(
    options.wasmUrl === undefined ? undefined : { module_or_path: options.wasmUrl },
  )) as unknown as WasmExports;
  return wrap(glue, out.memory);
}

/**
 * Node / Vitest path. Instantiates synchronously from bytes.
 *
 * Kept separate rather than sniffing the environment: an environment sniff inside a
 * loader is the kind of thing that works until the day it is asked to run in an
 * Electron renderer with `nodeIntegration` half-enabled, and then fails in a way nobody
 * can reproduce.
 */
export async function loadCoreFromBytes(
  bytes: BufferSource,
  onCorePanic: PanicSink = defaultPanicSink,
  onCoreLogBatch: LogBatchSink = defaultLogBatchSink,
): Promise<WasmCore> {
  installHostBindings({ onCorePanic, onCoreLogBatch });
  const glue: WasmModule = await import('../../wasm/psyclone_wasm.js');
  const out = glue.initSync({ module: bytes }) as unknown as WasmExports;
  return wrap(glue, out.memory);
}

/**
 * Resolve the built artifact's path for Node. Fails with an actionable message rather
 * than an ENOENT, because "run `pnpm build:wasm`" is the answer nine times out of ten.
 */
export function wasmArtifactPath(importMetaUrl: string): string {
  const url = new URL('../../wasm/psyclone_wasm_bg.wasm', importMetaUrl);
  return url.pathname;
}

/** The error a caller gets when the artifact is missing. */
export function missingArtifactError(path: string) {
  return coreError(
    'Internal',
    `the WASM artifact is missing at ${path}. Run \`pnpm build:wasm\` — 03 §13.1: the ` +
      `artifact is loaded at runtime, not bundled, so it is not produced by the TS build.`,
    { path },
  );
}
