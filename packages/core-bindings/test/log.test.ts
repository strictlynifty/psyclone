/**
 * The structured logging bridge — `09` §4 **P0-20**.
 *
 * Spec: [`03-Architecture-Overview.md` §14.1], §6.6; **ADR-022**, **ADR-027**;
 * [`10-Testing-Strategy.md` §8] ("against a real `psyclone-wasm` release build — never a
 * mock, because a mocked boundary tests the mock").
 *
 * The last test in this file is the important one: it proves that **the core's log ring
 * drains on the wasm panic path**, which is the assumption `03` §6.6 is built on.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { LOG_DRAIN_INTERVAL_MS, type LogRecord } from '@psyclone/shared-types';
import { describe, expect, it } from 'vitest';

import {
  drainCoreLog,
  loadCoreFromBytes,
  Logger,
  mergeCoreLogJson,
  startCoreLogDrain,
  type WasmCore,
} from '../src/index.js';

const ARTIFACT = fileURLToPath(new URL('../wasm/psyclone_wasm_bg.wasm', import.meta.url));

/** A fresh instance plus a logger wired to its panic/log bridge. */
async function freshCore(): Promise<{ core: WasmCore; log: Logger; batches: string[] }> {
  const log = new Logger({ minLevel: 'trace' });
  const batches: string[] = [];
  const core = await loadCoreFromBytes(
    readFileSync(ARTIFACT),
    (message) => {
      log.emit('error', 'core.panic', message, { poison: true }, 'core');
    },
    (json) => {
      batches.push(json);
      mergeCoreLogJson(json, log);
    },
  );
  return { core, log, batches };
}

describe('03 §14.1 — the host-side ring', () => {
  it('keeps one chronological stream across both languages', () => {
    const log = new Logger({ minLevel: 'trace' });
    log.emit('info', 'ui.shell', 'renderer record at t=100', undefined, 'renderer');
    const first = log.records()[0];
    expect(first).toBeDefined();

    // A core batch stamped *before* the renderer record — which is what a 250 ms drain
    // produces every time — must sort into place, not append.
    const older: LogRecord = {
      t: (first?.t ?? 0) - 10,
      level: 'warn',
      src: 'core',
      scope: 'tiles.cache',
      msg: 'core record, earlier',
      fields: {},
      docId: null,
    };
    log.merge([older]);
    expect(log.records().map((r) => r.msg)).toEqual([
      'core record, earlier',
      'renderer record at t=100',
    ]);
  });

  it('is bounded and drops the oldest', () => {
    const log = new Logger({ capacity: 8 });
    for (let i = 0; i < 20; i += 1) log.emit('warn', 'test', `m${i}`);
    expect(log.length).toBe(8);
    expect(log.dropped).toBe(12);
    expect(log.records()[0]?.msg).toBe('m12');
  });

  it('applies the level threshold to local records only', () => {
    const log = new Logger({ minLevel: 'warn' });
    log.emit('info', 'test', 'dropped');
    expect(log.length).toBe(0);
    // The core already applied its own threshold; filtering a merge would silently drop
    // records a developer asked the core for through `psy_log_set_level`.
    log.merge([
      { t: 1, level: 'debug', src: 'core', scope: 'test', msg: 'kept', fields: {}, docId: null },
    ]);
    expect(log.length).toBe(1);
  });

  it('exports everything as one JSON document', () => {
    const log = new Logger();
    log.emit('error', 'test', 'exported');
    const parsed = JSON.parse(log.export()) as LogRecord[];
    expect(parsed[0]?.msg).toBe('exported');
  });

  it('survives a malformed batch instead of throwing', () => {
    const log = new Logger({ minLevel: 'trace' });
    expect(mergeCoreLogJson('{not json', log)).toBe(0);
    expect(log.records().some((r) => r.scope === 'core.log')).toBe(true);
  });
});

describe('03 §14.1 — draining the core ring', () => {
  it('pulls records the core emitted, in one crossing', async () => {
    const { core, log } = await freshCore();
    core.exports.psy_log_set_level('trace');
    core.exports.__test_log('warn', 'tiles.cache', 'evicted from the core');
    core.exports.__test_log('info', 'psd.reader', 'read a block');
    expect(core.exports.psy_log_pending()).toBe(2);

    const merged = drainCoreLog(core, log);
    expect(merged).toBe(2);
    expect(core.exports.psy_log_pending()).toBe(0);

    const scopes = log.records().map((r) => r.scope);
    expect(scopes).toContain('tiles.cache');
    expect(scopes).toContain('psd.reader');
    // `src` says which language it came from — the reason the merged stream is useful.
    expect(log.records().every((r) => r.src === 'core')).toBe(true);
  });

  it('honours the core-side level threshold set at runtime (ADR-022)', async () => {
    const { core, log } = await freshCore();
    core.exports.psy_log_set_level('error');
    core.exports.__test_log('warn', 'test', 'below the threshold');
    expect(core.exports.psy_log_pending()).toBe(0);

    core.exports.psy_log_set_level('trace');
    core.exports.__test_log('warn', 'test', 'above it now');
    expect(drainCoreLog(core, log)).toBe(1);
  });

  it('rejects an unknown level as an error value, not an exception', async () => {
    const { core } = await freshCore();
    const raw = core.exports.psy_log_set_level('fatal');
    expect(raw).toContain('"ok":"false"');
    expect(raw).toContain('UnsupportedFeature');
  });

  it('runs on ADR-022 ’s 250 ms timer and flushes on stop', async () => {
    expect(LOG_DRAIN_INTERVAL_MS).toBe(250);
    const { core, log } = await freshCore();
    core.exports.psy_log_set_level('trace');
    const stop = startCoreLogDrain(core, { intervalMs: 5, logger: log });
    core.exports.__test_log('warn', 'timer.test', 'drained by the timer');
    await new Promise((r) => setTimeout(r, 30));
    expect(log.records().some((r) => r.scope === 'timer.test')).toBe(true);

    core.exports.__test_log('warn', 'timer.test', 'drained by the stop flush');
    stop();
    expect(log.records().filter((r) => r.scope === 'timer.test')).toHaveLength(2);
  });
});

/**
 * **ADR-027 / `03` §6.6 — the wasm Poison path.**
 *
 * > "A panic hook reports the cause **before the trap**, so the payload and location
 * > reach ADR-022's crash record even though the instance does not survive."
 *
 * On `wasm32-unknown-unknown` `panic!` lowers to an `unreachable` trap:
 * `catch_unwind` does not catch, linear memory is left in an arbitrary state, and
 * `CoreClient` latches `Poisoned` so that **no later call may touch the instance**. A
 * drain after the trap is therefore not available — the log has to have crossed already.
 *
 * This test forces the real trap against the real artifact and asserts the ordering.
 * It is last in the file because it kills the instance it runs against.
 */
describe('ADR-027 / 03 §6.6 — the log ring drains on the wasm panic path', () => {
  it('delivers the log tail AND the panic record before the trap surfaces', async () => {
    const { core, log, batches } = await freshCore();
    core.exports.psy_log_set_level('trace');

    // Ordinary work, logged, then a panic in the middle of it.
    core.exports.__test_log('info', 'tiles.commit', 'written before the panic');
    expect(core.exports.psy_log_pending()).toBe(1);
    expect(batches).toHaveLength(0);

    // The trap. `guarded`'s catch_unwind cannot catch it on this target (ADR-027).
    expect(() => core.exports.__test_panic()).toThrow(/unreachable/);

    // The batch arrived from inside the hook, before the trap propagated to us.
    expect(batches).toHaveLength(1);
    const records = log.records();

    const tail = records.find((r) => r.scope === 'tiles.commit');
    expect(tail, `the log tail was lost: ${JSON.stringify(records)}`).toBeDefined();
    expect(tail?.src).toBe('core');

    const panicRecord = records.find((r) => r.scope === 'core.panic' && r.msg.includes('panicked'));
    expect(panicRecord, 'the panic record did not cross').toBeDefined();
    expect(panicRecord?.level).toBe('error');
    expect(panicRecord?.fields?.['poison']).toBe(true);
    // `03` §6.6 wants the *location* too, so the crash is attributable.
    expect(panicRecord?.msg).toMatch(/psyclone-wasm[/\\]src[/\\]lib\.rs/);
    expect(panicRecord?.msg).toContain('deliberate panic from __test_panic');

    // ADR-022's diagnostic bundle also wants the counters that were live at the time.
    expect(typeof panicRecord?.fields?.['crossings']).toBe('number');

    // And the separate panic *sink* fired as well — two independent reports, because
    // the crash record and the log stream have different consumers (`03` §14.3).
    expect(records.filter((r) => r.scope === 'core.panic').length).toBeGreaterThanOrEqual(2);
  });
});
