/**
 * **The WASM memory-growth view-invalidation regression test.**
 *
 * Spec: [`10-Testing-Strategy.md` §8.2], [`03-Architecture-Overview.md` §6.5],
 * CLAUDE.md §9 (first trap listed).
 *
 * > "The three-part guard (epoch stamping, deferred grow, scoped views) is only real if
 * > a test **forces a grow at the exact moment a view is live** — which never happens
 * > by accident." — `10` §8.2
 *
 * `03` §6.5 on why it is worth a dedicated file: "This bites every WASM project exactly
 * once, and it always costs a day."
 *
 * These run against a **real release build** of `psyclone-wasm` (`10` §8: "never a
 * mock, because a mocked boundary tests the mock"). Run `pnpm build:wasm` first.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { beforeAll, describe, expect, it } from 'vitest';

import {
  TileLeaseManager,
  TileViewStaleError,
  loadCoreFromBytes,
  withTiles,
  type TileLeaseRequest,
  type TileView,
  type WasmCore,
} from '../src/index.js';

const ARTIFACT = fileURLToPath(new URL('../wasm/psyclone_wasm_bg.wasm', import.meta.url));

let core: WasmCore;
let tiles: TileLeaseManager;

const request = (n = 2): TileLeaseRequest => ({
  documentId: 'doc-1',
  store: 0,
  coords: Array.from({ length: n }, (_, i) => ({ col: i, row: 0, level: 0 })),
  level: 0,
  intent: 'read',
});

beforeAll(async () => {
  let bytes: Buffer;
  try {
    bytes = readFileSync(ARTIFACT);
  } catch {
    throw new Error(
      `missing ${ARTIFACT}. Run \`pnpm build:wasm\` — 03 §13.1: the artifact is loaded ` +
        `at runtime, not bundled, so the TypeScript build does not produce it.`,
    );
  }
  core = await loadCoreFromBytes(bytes);
  tiles = new TileLeaseManager(core);
});

describe('03 §6.5 part 1 — epoch stamping', () => {
  it('exports a monotonic memory epoch', () => {
    const before = tiles.currentEpoch();
    expect(typeof before).toBe('number');

    const grown = tiles.reserveScratch(1 << 16);
    expect(grown.ok).toBe(true);

    const after = tiles.currentEpoch();
    expect(after).toBeGreaterThan(before);
  });

  it('a view minted before a grow throws MemoryEpochStale instead of returning garbage', () => {
    const reserved = tiles.reserveScratch(1 << 16);
    expect(reserved.ok).toBe(true);
    core.exports.psy_scratch_fill(7);

    // Mint a view and — deliberately, which is the only way this ever happens — keep it.
    const leased = tiles.lease(request(1));
    expect(leased.ok).toBe(true);
    if (!leased.ok) return;
    const escaped: TileView = leased.value.views[0]!;

    // While the lease is open the view is valid and reads real bytes.
    expect(escaped.bytes.length).toBeGreaterThan(0);
    expect(escaped.bytes[0]).toBe(7);

    // Release, then force a grow. This is the exact sequence `10` §8.2 describes:
    // the view outlives the allocation that moved the heap under it.
    leased.value.release();
    const grew = tiles.reserveScratch(4 << 20);
    expect(grew.ok).toBe(true);
    if (grew.ok) expect(grew.value.grew).toBe(true);

    // Without the guard this read returns a detached (zero-length) view, silently, and
    // the failure surfaces somewhere else entirely.
    expect(() => escaped.bytes).toThrow(TileViewStaleError);
    try {
      void escaped.bytes;
    } catch (e) {
      expect(e).toBeInstanceOf(TileViewStaleError);
      expect((e as TileViewStaleError).coreError.code).toBe('MemoryEpochStale');
      expect((e as TileViewStaleError).coreError.context).toHaveProperty('mintedAtEpoch');
      expect((e as TileViewStaleError).coreError.context).toHaveProperty('currentEpoch');
    }
  });
});

describe('03 §6.5 part 2 — grow is deferred to a safepoint', () => {
  it('refuses to grow while a lease is open, and does not move the epoch', () => {
    const seed = tiles.reserveScratch(1 << 16);
    expect(seed.ok).toBe(true);

    const leased = tiles.lease(request(1));
    expect(leased.ok).toBe(true);
    if (!leased.ok) return;

    const epochBefore = tiles.currentEpoch();
    expect(tiles.openLeaseCount()).toBe(1);

    const refused = tiles.reserveScratch(8 << 20);
    expect(refused.ok).toBe(false);
    if (!refused.ok) {
      // 03 §6.5: "the allocator returns `WouldGrow`". ADR-021: it is an error *value*.
      expect(refused.error.code).toBe('BudgetExceeded');
      expect(refused.error.context['would_grow']).toBe(1);
      expect(refused.error.retryable).toBe(true);
    }
    expect(tiles.currentEpoch()).toBe(epochBefore);

    // Drain the lease; the grow now succeeds at the safepoint.
    leased.value.release();
    expect(tiles.openLeaseCount()).toBe(0);
    const retried = tiles.reserveScratch(8 << 20);
    expect(retried.ok).toBe(true);
    expect(tiles.currentEpoch()).toBeGreaterThan(epochBefore);
  });

  it('a lease released inside a throwing callback still unblocks growth', async () => {
    expect(tiles.reserveScratch(1 << 16).ok).toBe(true);
    const before = tiles.openLeaseCount();

    await expect(
      withTiles(tiles, request(1), () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');

    // A leaked lease would wedge the allocator forever — the `finally` is what stops it.
    expect(tiles.openLeaseCount()).toBe(before);
    expect(tiles.reserveScratch(2 << 20).ok).toBe(true);
  });
});

describe('03 §6.5 part 3 — views are scoped, never stored', () => {
  it('withTiles releases the lease and the escaped view then throws', async () => {
    expect(tiles.reserveScratch(1 << 16).ok).toBe(true);
    core.exports.psy_scratch_fill(3);

    let escaped: TileView | null = null;
    const result = await withTiles(tiles, request(2), (views) => {
      expect(views).toHaveLength(2);
      // Reading inside the scope is the supported pattern and works.
      const sum = views.reduce((acc, v) => acc + v.bytes.length, 0);
      escaped = views[0]!; // deliberately doing the forbidden thing
      return sum;
    });

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value).toBeGreaterThan(0);
    expect(tiles.openLeaseCount()).toBe(0);

    // CLAUDE.md §9: "Never hold a `TileView` across an `await`." Here it is held across
    // the end of the scope, which is the same class of mistake, and it fails loudly.
    expect(() => (escaped as unknown as TileView).bytes).toThrow(TileViewStaleError);
  });

  it('rejects an async callback rather than releasing the lease under it', async () => {
    expect(tiles.reserveScratch(1 << 16).ok).toBe(true);
    await expect(
      // An `async` callback returns a promise, so the `finally` would release the lease
      // while the body is still suspended — the precise shape of the bug.
      withTiles(tiles, request(1), (() => Promise.resolve(1)) as unknown as () => number),
    ).rejects.toThrow(TileViewStaleError);
    expect(tiles.openLeaseCount()).toBe(0);
  });

  it('a view used after an explicit release throws rather than reading freed memory', () => {
    expect(tiles.reserveScratch(1 << 16).ok).toBe(true);
    const leased = tiles.lease(request(1));
    expect(leased.ok).toBe(true);
    if (!leased.ok) return;
    const view = leased.value.views[0]!;
    expect(view.bytes.length).toBeGreaterThan(0);

    leased.value.release();
    expect(() => view.bytes).toThrow(TileViewStaleError);

    // Double release is a client bug; it must not underflow the core's counter.
    leased.value.release();
    expect(tiles.openLeaseCount()).toBe(0);
  });
});
