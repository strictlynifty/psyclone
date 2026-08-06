/**
 * **P0-26 — `WorkerHost.reloadCore()`.**
 *
 * Spec: [`03-Architecture-Overview.md` §13.1] item 3, [§6.5] (the memory-epoch guard),
 * [§6.6] (Poison), **OQ-03-08**, `09` §4 P0-26.
 *
 * These run against a **real `psyclone-wasm` release build** (`10` §8: "never a mock,
 * because a mocked boundary tests the mock"). The transport factory builds a fresh
 * `DirectTransport` over a freshly instantiated module each time, which is exactly what
 * a respawned worker does — a new `WebAssembly.Instance` with its own linear memory and
 * its own `memory_epoch()` starting from zero. That last detail is the whole reason the
 * guard exists, and it is reproduced here rather than simulated.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { beforeAll, describe, expect, it } from 'vitest';

import {
  WorkerHost,
  DirectTransport,
  loadCoreFromBytes,
  unavailableStateSerializer,
  withTiles,
  type CoreStateSerializer,
  type CoreTransport,
  type TileLeaseRequest,
  type TileView,
} from '../src/index.js';

const ARTIFACT = fileURLToPath(new URL('../wasm/psyclone_wasm_bg.wasm', import.meta.url));

let bytes: Buffer;

beforeAll(() => {
  bytes = readFileSync(ARTIFACT);
});

/** A fresh instance per call — the same thing respawning a worker produces. */
function factory(): () => Promise<CoreTransport> {
  return async () => new DirectTransport(await loadCoreFromBytes(bytes));
}

const leaseRequest: TileLeaseRequest = {
  documentId: 'doc-1',
  store: 0,
  coords: [{ col: 0, row: 0, level: 0 }],
  level: 0,
  intent: 'read',
};

describe('WorkerHost — lifecycle', () => {
  it('starts a core and completes the 03 §6.7 handshake', async () => {
    const host = await WorkerHost.start(factory());
    try {
      expect(host.generation).toBe(0);
      expect(host.client.protocol).toEqual({ major: 0, minor: 1 });
      const banner = await host.client.versionBanner();
      expect(banner.ok).toBe(true);
    } finally {
      await host.dispose();
    }
  });

  it('replaces the instance and reports the banner on both sides of the swap', async () => {
    const host = await WorkerHost.start(factory());
    try {
      const before = host.client;
      const r = await host.reloadCore();
      expect(r.ok).toBe(true);
      if (!r.ok) return;

      // `03` §13.1: "the document worker is torn down and respawned".
      expect(host.client).not.toBe(before);
      expect(host.generation).toBe(1);
      // `09` §4's demo script item 7 watches this string. It has to be readable both
      // before and after, without the window reloading.
      expect(r.value.previousBanner).toMatch(/^core \d+\.\d+\.\d+ \(.+\)$/);
      expect(r.value.banner).toMatch(/^core \d+\.\d+\.\d+ \(.+\)$/);
      expect(r.value.durationMs).toBeGreaterThanOrEqual(0);
    } finally {
      await host.dispose();
    }
  });

  it('notifies subscribers so the About box updates without a window reload', async () => {
    const host = await WorkerHost.start(factory());
    const seen: string[] = [];
    const off = host.onReload((report) => {
      seen.push(report.banner ?? '<none>');
    });
    try {
      await host.reloadCore();
      await host.reloadCore();
      expect(seen).toHaveLength(2);
      expect(seen[0]).toMatch(/^core /);
      off();
      await host.reloadCore();
      expect(seen).toHaveLength(2);
      expect(host.generation).toBe(3);
    } finally {
      await host.dispose();
    }
  });

  it('a listener that throws does not break the swap', async () => {
    const host = await WorkerHost.start(factory());
    try {
      host.onReload(() => {
        throw new Error('listener is buggy');
      });
      const r = await host.reloadCore();
      expect(r.ok).toBe(true);
      const banner = await host.client.versionBanner();
      expect(banner.ok).toBe(true);
    } finally {
      await host.dispose();
    }
  });

  it('shares one in-flight reload between concurrent callers', async () => {
    const host = await WorkerHost.start(factory());
    try {
      const [a, b, c] = await Promise.all([
        host.reloadCore(),
        host.reloadCore(),
        host.reloadCore(),
      ]);
      expect(a.ok && b.ok && c.ok).toBe(true);
      // Three calls, one respawn — not three racing teardowns.
      expect(host.generation).toBe(1);
    } finally {
      await host.dispose();
    }
  });

  it('refuses to reload after dispose', async () => {
    const host = await WorkerHost.start(factory());
    await host.dispose();
    const r = await host.reloadCore();
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error.code).toBe('Poisoned');
  });
});

describe('WorkerHost — OQ-03-08: reload-and-reopen is what shipped', () => {
  it('reports mode "reload-and-reopen" and preserved:false, with the reason', async () => {
    const host = await WorkerHost.start(factory());
    try {
      const r = await host.reloadCore();
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      expect(r.value.mode).toBe('reload-and-reopen');
      expect(r.value.preserved).toBe(false);
      expect(r.value.reopenedDocuments).toBe(0);
      // `02` P7 honest degradation: the report says *why*, not just *that*.
      expect(r.value.notes.join(' ')).toContain('.psy');
    } finally {
      await host.dispose();
    }
  });

  it('the Phase 0 serializer refuses to restore rather than silently succeeding', async () => {
    expect(unavailableStateSerializer.available).toBe(false);
    const host = await WorkerHost.start(factory());
    try {
      const captured = await unavailableStateSerializer.capture(host.client);
      expect(captured.ok).toBe(true);
      if (!captured.ok) return;
      expect(captured.value.kind).toBe('unavailable');

      const restored = await unavailableStateSerializer.restore(host.client, captured.value);
      expect(restored.ok).toBe(false);
      if (restored.ok) return;
      expect(restored.error.code).toBe('UnsupportedFeature');
    } finally {
      await host.dispose();
    }
  });

  it('takes the state-preserving path when a serializer supplies one (the Phase 4 seam)', async () => {
    // Proves the seam is real: nothing about `reloadCore` needs to change when the
    // `.psy` writer lands — only this object is swapped.
    const fake: CoreStateSerializer = {
      available: true,
      reason: 'test double',
      capture: () =>
        Promise.resolve({
          ok: true as const,
          value: {
            kind: 'preserved' as const,
            documents: [{ documentId: 'd1', psy: new Uint8Array([1, 2]) }],
          },
        }),
      restore: (_client, snap) =>
        Promise.resolve({
          ok: true as const,
          value: snap.kind === 'preserved' ? snap.documents.length : 0,
        }),
    };
    const host = await WorkerHost.start(factory(), { serializer: fake });
    try {
      const r = await host.reloadCore();
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      expect(r.value.mode).toBe('state-preserving');
      expect(r.value.preserved).toBe(true);
      expect(r.value.reopenedDocuments).toBe(1);
    } finally {
      await host.dispose();
    }
  });

  it('falls back to reload-and-reopen when a capable serializer fails', async () => {
    const broken: CoreStateSerializer = {
      available: true,
      reason: 'test double',
      capture: () =>
        Promise.resolve({
          ok: false as const,
          error: {
            code: 'ScratchFailure' as const,
            message: 'scratch is full',
            retryable: false,
          },
        }),
      restore: () => {
        throw new Error('restore must not be reached when capture failed');
      },
    };
    const host = await WorkerHost.start(factory(), { serializer: broken });
    try {
      const r = await host.reloadCore();
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      expect(r.value.mode).toBe('reload-and-reopen');
      expect(r.value.notes.join(' ')).toContain('scratch is full');
      // The core still came back. A failed capture must not cost the developer a core.
      const banner = await host.client.versionBanner();
      expect(banner.ok).toBe(true);
    } finally {
      await host.dispose();
    }
  });
});

describe('WorkerHost — the memory-epoch guard (CLAUDE.md §9, 03 §6.5)', () => {
  it('refuses to reload while a tile lease is outstanding, and does not touch the core', async () => {
    const host = await WorkerHost.start(factory());
    try {
      const tiles = host.client.tiles;
      expect(tiles).not.toBeNull();
      if (tiles === null) return;

      const reserved = tiles.reserveScratch(4096);
      expect(reserved.ok).toBe(true);

      const lease = tiles.lease(leaseRequest);
      expect(lease.ok).toBe(true);
      if (!lease.ok) return;

      try {
        const generationBefore = host.generation;
        const clientBefore = host.client;
        const r = await host.reloadCore();

        expect(r.ok).toBe(false);
        if (r.ok) return;
        expect(r.error.code).toBe('MemoryEpochStale');
        expect(r.error.message).toContain('outstanding');
        // "does not touch the core" is the load-bearing half: a refusal that had
        // already torn the instance down would be worse than no guard at all.
        expect(host.generation).toBe(generationBefore);
        expect(host.client).toBe(clientBefore);
        expect(lease.value.views[0]?.bytes.length).toBeGreaterThan(0);
      } finally {
        lease.value.release();
      }

      // Drained. Now it goes through — `03` §6.5 part 2's safepoint.
      const after = await host.reloadCore();
      expect(after.ok).toBe(true);
      expect(host.generation).toBe(1);
    } finally {
      await host.dispose();
    }
  });

  it('a view that escapes the swap throws instead of reading the dead heap', async () => {
    // THE regression test for CLAUDE.md §9's first trap, at whole-instance granularity.
    // A fresh instance restarts memory_epoch() at 0, so the per-view epoch check ALONE
    // would pass and hand back bytes from a heap that no longer describes the document.
    const host = await WorkerHost.start(factory());
    try {
      const tiles = host.client.tiles;
      if (tiles === null) throw new Error('expected a lease manager on a direct transport');
      expect(tiles.reserveScratch(4096).ok).toBe(true);

      let escaped: TileView | undefined;
      const held = await withTiles(tiles, leaseRequest, (views) => {
        escaped = views[0];
        return views[0]?.bytes.length ?? 0;
      });
      expect(held.ok).toBe(true);
      expect(escaped).toBeDefined();

      const r = await host.reloadCore();
      expect(r.ok).toBe(true);
      expect(host.generation).toBe(1);

      // The old instance's epoch was 0; the new instance's epoch is also 0.
      expect(() => escaped?.bytes).toThrow(/MemoryEpochStale|lease/i);
    } finally {
      await host.dispose();
    }
  });

  it('force:true invalidates open leases rather than refusing (the poison path)', async () => {
    const host = await WorkerHost.start(factory());
    try {
      const tiles = host.client.tiles;
      if (tiles === null) throw new Error('expected a lease manager on a direct transport');
      expect(tiles.reserveScratch(4096).ok).toBe(true);

      const lease = tiles.lease(leaseRequest);
      expect(lease.ok).toBe(true);
      if (!lease.ok) return;

      const r = await host.reloadCore({ force: true });
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      expect(r.value.notes.join(' ')).toContain('force-invalidated');
      expect(() => lease.value.views[0]?.bytes).toThrow();
      // Releasing an already-invalidated lease is idempotent, not a crash.
      expect(() => {
        lease.value.release();
      }).not.toThrow();
    } finally {
      await host.dispose();
    }
  });

  it('the host generation is monotonic even though memory_epoch() restarts at zero', async () => {
    const host = await WorkerHost.start(factory());
    try {
      const epochs: number[] = [];
      const generations: number[] = [];
      for (let i = 0; i < 3; i += 1) {
        epochs.push(host.client.tiles?.currentEpoch() ?? -1);
        generations.push(host.generation);
        await host.reloadCore();
      }
      // Every fresh instance reports the same epoch — which is precisely why the epoch
      // cannot be used to detect a swap, and why `generation` exists.
      expect(new Set(epochs).size).toBe(1);
      expect(generations).toEqual([0, 1, 2]);
    } finally {
      await host.dispose();
    }
  });
});

describe('WorkerHost — 03 §6.6 poison recovery', () => {
  it('clears a latched poison by replacing the instance', async () => {
    // `03` §6.6: "`WorkerHost` tears down the worker, spawns a fresh one". `CoreClient`
    // latches poison on a transport throw, and nothing else can clear it.
    const poisonOnce: CoreTransport & { fail: boolean } = {
      kind: 'direct',
      fail: false,
      async call(fn, payload) {
        if (this.fail && fn !== 'protocolVersion') throw new Error('wasm trap (simulated)');
        const core = await loadCoreFromBytes(bytes);
        return new DirectTransport(core).call(fn, payload);
      },
      dispose: () => Promise.resolve(),
    };

    const host = await WorkerHost.start(() => Promise.resolve(poisonOnce));
    try {
      poisonOnce.fail = true;
      const failed = await host.client.versionBanner();
      expect(failed.ok).toBe(false);
      expect(host.isPoisoned()).toBe(true);

      poisonOnce.fail = false;
      const r = await host.reloadCore();
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      expect(r.value.recoveredFromPoison).toBe(true);
      // The poisoned instance could not be read from — say so rather than pretending.
      expect(r.value.notes.join(' ')).toContain('poisoned');
      expect(r.value.previousBanner).toBeNull();
      expect(host.isPoisoned()).toBe(false);

      const banner = await host.client.versionBanner();
      expect(banner.ok).toBe(true);
    } finally {
      await host.dispose();
    }
  });

  it('reports a respawn failure precisely rather than leaving a half-dead host', async () => {
    let spawns = 0;
    const host = await WorkerHost.start(async () => {
      spawns += 1;
      if (spawns > 1) throw new Error('wasm artifact went missing');
      return new DirectTransport(await loadCoreFromBytes(bytes));
    });
    try {
      const r = await host.reloadCore();
      expect(r.ok).toBe(false);
      if (r.ok) return;
      expect(r.error.code).toBe('Poisoned');
      expect(r.error.message).toContain('no live core');
    } finally {
      await host.dispose();
    }
  });
});
