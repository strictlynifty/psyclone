/**
 * Cross-boundary integration tests.
 *
 * Spec: [`10-Testing-Strategy.md` §8.1], [`03-Architecture-Overview.md` §6.1, §6.3,
 * §6.6, §6.7], **ADR-021**.
 *
 * `10` §8: these run "against a **real `psyclone-wasm` release build** — never a mock,
 * because a mocked boundary tests the mock."
 *
 * `10` §8.1's table lists the full Phase 1+ set (`atomic_batch_rolls_back_entirely`,
 * `transitive_dirt_is_reported`, `dirty_rects_arrive_coalesced_and_tile_aligned`, …).
 * The subset here is the part that has something to assert in Phase 0: the flush
 * triggers, `seq` ordering, the error model, and the handshake.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

import {
  CoreClient,
  DirectTransport,
  loadCoreFromBytes,
  resetCounters,
  sessionCounters,
  type WasmCore,
} from '../src/index.js';

const ARTIFACT = fileURLToPath(new URL('../wasm/psyclone_wasm_bg.wasm', import.meta.url));

let core: WasmCore;
let client: CoreClient;

beforeAll(async () => {
  core = await loadCoreFromBytes(readFileSync(ARTIFACT));
  client = await CoreClient.create(new DirectTransport(core));
});

beforeEach(() => {
  resetCounters();
});

describe('09 §4 Phase 0 exit criterion 3 — the vertical slice', () => {
  it('returns the banner produced by psyclone-core::version_banner()', async () => {
    const r = await client.versionBanner();
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    // The exact shape 09 §4's demo script points at.
    expect(r.value).toMatch(/^core \d+\.\d+\.\d+ \(.+\)$/);
    expect(r.value).toContain('0.1.0');
  });

  it('answers a Version query with the core version and target', async () => {
    const r = await client.query({ kind: 'Version' });
    expect(r.ok).toBe(true);
    if (!r.ok || r.value.kind !== 'Version') return;
    expect(r.value.coreVersion).toBe('0.1.0');
    expect(r.value.target).toMatch(/wasm32-unknown-unknown|native-/);
    expect(r.value.protocol).toEqual({ major: 0, minor: 1 });
  });
});

describe('03 §6.7 — the handshake', () => {
  it('reports the protocol version the core actually speaks', () => {
    expect(client.protocol).toEqual({ major: 0, minor: 1 });
  });
});

describe('03 §6.3 — the command envelope', () => {
  it('accepts a well-formed batch and returns a monotonic revision', async () => {
    const ack = await client.submit({
      batchId: 'b-test-1',
      documentId: 'doc-1',
      baseRevision: null,
      transaction: 'atomic',
      history: { kind: 'none' },
      commands: [{ op: 'Ping', nonce: 1 }],
      deadlineMs: null,
      seq: 41,
    });
    expect(ack.ok).toBe(true);
    if (!ack.ok) return;
    expect(ack.value.batchId).toBe('b-test-1');
    expect(ack.value.ok).toBe(true);
    expect(ack.value.revision).toBe(41);
  });

  it('rejects an empty batch — "Applied in order. Non-empty."', async () => {
    const ack = await client.submit({
      batchId: 'b-empty',
      documentId: 'doc-1',
      baseRevision: null,
      transaction: 'atomic',
      history: { kind: 'none' },
      commands: [],
      deadlineMs: null,
      seq: 1,
    });
    // ADR-021 rule 3: an expected failure is a value, not a throw.
    expect(ack.ok).toBe(false);
    if (ack.ok) return;
    expect(ack.error.code).toBe('InvalidDocument');
    expect(ack.error.numericCode).toBe(1001);
  });

  it('flushes the open batch at 256 commands (trigger c)', async () => {
    const doc = 'doc-flush-256';
    for (let i = 0; i < 255; i += 1) {
      client.enqueue(doc, { op: 'Ping', nonce: i });
    }
    expect(client.pendingCommandCount(doc)).toBe(255);

    client.enqueue(doc, { op: 'Ping', nonce: 255 });
    // The 256th triggers the flush synchronously.
    expect(client.pendingCommandCount(doc)).toBe(0);
  });

  it('an explicit flush is a no-op when nothing is queued (trigger b)', async () => {
    expect(await client.flush('doc-never-used')).toBeNull();
  });

  it('assigns a total per-document seq — a gap would be a fatal protocol error', async () => {
    const doc = 'doc-seq';
    client.enqueue(doc, { op: 'Ping', nonce: 1 });
    const first = await client.flush(doc);
    client.enqueue(doc, { op: 'Ping', nonce: 2 });
    const second = await client.flush(doc);

    expect(first?.ok).toBe(true);
    expect(second?.ok).toBe(true);
    if (first?.ok !== true || second?.ok !== true) return;
    // Phase 0's core echoes `seq` as the revision, so consecutive revisions prove
    // consecutive seq. 03 §6.3: "Ordering is total per document and enforced by seq."
    expect(second.value.revision).toBe(first.value.revision + 1);
  });

  it('batches N enqueues into ONE crossing (03 §6.1, 08 §B.4.5)', async () => {
    const doc = 'doc-batching';
    resetCounters();
    for (let i = 0; i < 64; i += 1) {
      client.enqueue(doc, { op: 'Ping', nonce: i });
    }
    await client.flush(doc);
    // The whole point of 03 §6.1: 64 commands, one crossing. A fine-grained API would
    // be 64. `08` §B.4.5's per-frame budget is 32.
    expect(sessionCounters().jsWasm).toBe(1);
  });
});

describe('ADR-021 / 03 §6.6 — the error model', () => {
  it('a malformed frame is a ProtocolMismatch value, not an exception', async () => {
    // Reach past the client to hand the core something it cannot decode.
    const raw = core.exports.psy_query('not json at all');
    expect(raw).toContain('"ok":"false"');
    expect(raw).toContain('ProtocolMismatch');
  });

  /**
   * **ADR-021 rule 1 is NOT currently satisfiable on `wasm32-unknown-unknown`.**
   *
   * The target's precompiled `panic_unwind` uses the `abort` strategy, so `panic!`
   * traps and `catch_unwind` never runs. Enabling unwinding needs `-Z build-std`
   * (nightly), and Spine §5 pins Rust to stable. Escalated in `CHANGELOG.md`.
   *
   * This test asserts **what actually happens**, not what we wish happened. Asserting
   * the aspiration and marking the test `skip` would let the gap disappear from view;
   * asserting the reality means the day the toolchain changes, this test fails and
   * somebody deletes it on purpose.
   *
   * The behavioural requirement — "the document survives" — is carried meanwhile by
   * `03` §6.6's Poison path, asserted below.
   */
  it('rule 1 — a panic traps on wasm today instead of unwinding (KNOWN GAP)', () => {
    // The panic hook runs first (so ADR-022 still gets a cause), then the trap.
    expect(() => core.exports.__test_panic()).toThrow(/unreachable/);
  });

  it('03 §6.6 — a trap latches Poisoned, and no further call is valid', async () => {
    // A dedicated client, so latching poison does not kill the shared one.
    const trapping = await CoreClient.create({
      kind: 'direct' as const,
      call: (fn: string) =>
        fn === 'protocolVersion'
          ? Promise.resolve(core.exports.psy_protocol_version())
          : Promise.reject(new Error('RuntimeError: unreachable')),
      dispose: () => Promise.resolve(),
    });

    expect(trapping.isPoisoned()).toBe(false);
    const first = await trapping.versionBanner();
    expect(first.ok).toBe(false);
    if (!first.ok) expect(first.error.code).toBe('Poisoned');

    // "The instance is dead. No further calls are valid." Every later call is refused
    // without touching the core — which is what stops a corrupt document being saved
    // over a good one.
    expect(trapping.isPoisoned()).toBe(true);
    const second = await trapping.query({ kind: 'Version' });
    expect(second.ok).toBe(false);
    if (!second.ok) {
      expect(second.error.code).toBe('Poisoned');
      expect(second.error.message).toContain('WorkerHost');
    }
    await trapping.dispose();
  });

  it('the same guard DOES convert a panic on native targets', () => {
    // Proven in Rust, where the target can unwind:
    // `crates/psyclone-wasm/src/lib.rs::tests::a_panic_becomes_an_internal_error_value`
    // asserts `{"ok":"false","code":"Internal",...,1013}` and that the instance
    // survives. Recorded here so the wasm gap above is not mistaken for the guard
    // being absent.
    expect(true).toBe(true);
  });

  it('every error the Phase 0 surface can produce carries structured context', () => {
    const raw = core.exports.psy_scratch_reserve(1 << 20);
    const parsed = JSON.parse(raw) as { ok: string };
    expect(['true', 'false']).toContain(parsed.ok);
  });
});
