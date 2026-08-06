/**
 * P0-25 — the capability probe's contract.
 *
 * Spec: `09` §4 P0-25, [`05-Compositing-and-Rendering.md` §9.2–§9.4], **ADR-004**,
 * **ADR-026**, OQ-08-03, OQ-08-13.
 *
 * The property under test here is the one that a real GPU cannot demonstrate: **the
 * probe never throws, and produces a well-formed result when there is nothing to
 * probe.** jsdom has a `document` and no WebGL, which is exactly the shape of a
 * headless CI runner, so this file runs the degradation path for real rather than
 * mocking it.
 *
 * The *populated* matrix is produced by `node tests/e2e/probe-gpu.mjs` in headless
 * Chromium and recorded in `docs/adr/ADR-004-appendix.md`. Asserting a specific
 * adapter here would assert the container.
 */

import { describe, expect, it } from 'vitest';

import { ATLAS_PAGE_SIZE, formatProbeReport, probeGpu, summarizeProbe } from '../src/index.js';
import type { GpuProbeResult } from '../src/index.js';

/** Every field P0-25 names must be present and of the right shape, in every outcome. */
function assertWellFormed(r: GpuProbeResult): void {
  expect(['webgpu', 'webgl2', 'none']).toContain(r.backend);
  expect(['webgpu-default', 'webgpu-compatibility', 'webgl2', 'cpu']).toContain(r.ladderStep);
  // `05` §9.3's ladder has exactly four rungs and the last is always available.
  expect(r.ladder).toHaveLength(4);
  expect(r.ladder.at(-1)?.step).toBe('cpu');
  expect(r.ladder.at(-1)?.available).toBe(true);
  // Both columns are always reported — ADR-004's revisit condition (b) needs both.
  expect(r.webgpu).toBeDefined();
  expect(r.webgl2).toBeDefined();
  expect(typeof r.webgpu.present).toBe('boolean');
  expect(typeof r.webgl2.present).toBe('boolean');
  // The timestamp-query matrix always has both rows (OQ-08-03).
  for (const t of [r.webgpu.timestampQuery, r.webgl2.timestampQuery, r.timestampQuery]) {
    expect(typeof t.available).toBe('boolean');
    expect(['webgpu-timestamp-query', 'ext-disjoint-timer-query-webgl2', 'none']).toContain(
      t.mechanism,
    );
    expect(t.resolutionNs === null || typeof t.resolutionNs === 'number').toBe(true);
    expect(t.note.length).toBeGreaterThan(0);
  }
  expect(typeof r.durationMs).toBe('number');
  expect(Number.isFinite(r.durationMs)).toBe(true);
  expect(Array.isArray(r.notes)).toBe(true);
}

describe('probeGpu — degradation (the headless-CI case)', () => {
  it('resolves rather than throwing when no GPU is present', async () => {
    const r = await probeGpu();
    assertWellFormed(r);
  });

  it('selects the CPU rung and reports `none` when neither backend answers', async () => {
    const r = await probeGpu();
    // jsdom exposes no WebGL2 and no navigator.gpu. If a future jsdom gains one, this
    // test must be read as "the probe agreed with the runtime", not as a regression.
    if (!r.webgpu.adapterAcquired && !r.webgl2.present) {
      expect(r.backend).toBe('none');
      expect(r.ladderStep).toBe('cpu');
      expect(r.adapter).toBeNull();
      expect(r.maxTextureSize).toBeNull();
      expect(r.formats).toBeNull();
      expect(r.atlasPagesPerTextureEdge).toBe(0);
      expect(r.timestampQuery.available).toBe(false);
      expect(r.notes.join('\n')).toContain('CPU compositor');
    }
  });

  it('records why each backend was unavailable rather than staying silent', async () => {
    const r = await probeGpu();
    if (!r.webgpu.present) expect(r.webgpu.error).toBeTruthy();
    if (!r.webgl2.present) expect(r.webgl2.error).toBeTruthy();
    for (const rung of r.ladder) expect(rung.reason.length).toBeGreaterThan(0);
  });

  it('does not hang when `requestAdapter` never settles', async () => {
    const nav = globalThis.navigator as unknown as { gpu?: unknown };
    const original = Object.getOwnPropertyDescriptor(globalThis.navigator, 'gpu');
    Object.defineProperty(globalThis.navigator, 'gpu', {
      configurable: true,
      value: { requestAdapter: () => new Promise(() => undefined) },
    });
    try {
      const r = await probeGpu({ timeoutMs: 20 });
      assertWellFormed(r);
      expect(r.webgpu.present).toBe(true);
      expect(r.webgpu.adapterAcquired).toBe(false);
    } finally {
      if (original === undefined) delete nav.gpu;
      else Object.defineProperty(globalThis.navigator, 'gpu', original);
    }
  });

  it('survives a `navigator.gpu` that throws on every call', async () => {
    const nav = globalThis.navigator as unknown as { gpu?: unknown };
    const original = Object.getOwnPropertyDescriptor(globalThis.navigator, 'gpu');
    Object.defineProperty(globalThis.navigator, 'gpu', {
      configurable: true,
      value: {
        requestAdapter: () => {
          throw new Error('driver blocklisted');
        },
      },
    });
    try {
      const r = await probeGpu({ timeoutMs: 20 });
      assertWellFormed(r);
      expect(r.webgpu.adapterAcquired).toBe(false);
    } finally {
      if (original === undefined) delete nav.gpu;
      else Object.defineProperty(globalThis.navigator, 'gpu', original);
    }
  });
});

describe('probeGpu — the WebGPU column against a synthetic adapter', () => {
  /** A minimal stand-in for the four members `probe.ts` documents that it touches. */
  function installFakeGpu(features: string[], limits: Record<string, number>): () => void {
    const original = Object.getOwnPropertyDescriptor(globalThis.navigator, 'gpu');
    Object.defineProperty(globalThis.navigator, 'gpu', {
      configurable: true,
      value: {
        requestAdapter: (opts?: { featureLevel?: string }) =>
          Promise.resolve(
            opts?.featureLevel === 'compatibility'
              ? null
              : {
                  features: new Set(features),
                  limits,
                  info: { vendor: 'acme', architecture: 'gen9', device: 'test', description: '' },
                  requestDevice: () =>
                    Promise.resolve({
                      features: new Set(features),
                      lost: new Promise(() => undefined),
                      createTexture: () => ({ destroy: () => undefined }),
                      destroy: () => undefined,
                      pushErrorScope: () => undefined,
                      popErrorScope: () => Promise.resolve(null),
                    }),
                },
          ),
      },
    });
    return () => {
      const nav = globalThis.navigator as unknown as { gpu?: unknown };
      if (original === undefined) delete nav.gpu;
      else Object.defineProperty(globalThis.navigator, 'gpu', original);
    };
  }

  it('takes the WebGPU rung, reports MAX_TEXTURE_SIZE and derives the atlas-page count', async () => {
    const restore = installFakeGpu(['timestamp-query'], { maxTextureDimension2D: 8192 });
    try {
      const r = await probeGpu();
      expect(r.backend).toBe('webgpu');
      expect(r.ladderStep).toBe('webgpu-default');
      expect(r.maxTextureSize).toBe(8192);
      // Spine A1 rule 4 — 512×512 pages, never a storage tile size.
      expect(r.atlasPagesPerTextureEdge).toBe(8192 / ATLAS_PAGE_SIZE);
      expect(r.timestampQuery.available).toBe(true);
      expect(r.timestampQuery.mechanism).toBe('webgpu-timestamp-query');
      expect(summarizeProbe(r)).toContain('WebGPU');
    } finally {
      restore();
    }
  });

  it('reports RGBA32F as renderable-but-unfilterable without `float32-filterable` (ADR-026)', async () => {
    const restore = installFakeGpu([], { maxTextureDimension2D: 4096 });
    try {
      const r = await probeGpu();
      expect(r.formats?.rgba16f.renderable).toBe(true);
      expect(r.formats?.rgba16f.filterable).toBe(true);
      expect(r.formats?.rgba32f.renderable).toBe(true);
      expect(r.formats?.rgba32f.filterable).toBe(false);
      expect(r.formats?.rgba32f.blendable).toBe(false);
      expect(r.timestampQuery.available).toBe(false);
    } finally {
      restore();
    }
  });

  it('measures formats on a live device when one can be acquired', async () => {
    const restore = installFakeGpu(['float32-filterable'], { maxTextureDimension2D: 16384 });
    try {
      const r = await probeGpu({ requestDevice: true });
      expect(r.webgpu.deviceAcquired).toBe(true);
      expect(r.formats?.rgba32f.filterable).toBe(true);
      expect(r.formats?.rgba16f.mechanism).toContain('measured');
    } finally {
      restore();
    }
  });

  it('falls back to declared support when `requestDevice` is declined', async () => {
    const restore = installFakeGpu([], { maxTextureDimension2D: 16384 });
    try {
      const r = await probeGpu({ requestDevice: false });
      expect(r.webgpu.deviceAcquired).toBe(false);
      expect(r.formats?.rgba16f.mechanism).toContain('declared');
    } finally {
      restore();
    }
  });
});

describe('formatProbeReport — the ADR-004 appendix block', () => {
  it('emits every section the appendix records, in every outcome', async () => {
    const md = formatProbeReport(await probeGpu());
    expect(md).toContain('Selected backend:');
    expect(md).toContain('`MAX_TEXTURE_SIZE`');
    expect(md).toContain('Fallback ladder');
    expect(md).toContain('Render-target formats (ADR-026 / Spine A6)');
    expect(md).toContain('Timestamp-query availability matrix (OQ-08-03)');
    // Both backends get a row even when neither is present.
    expect(md).toContain('| WebGPU |');
    expect(md).toContain('| WebGL2 |');
  });

  it('emits valid markdown tables — every row matches its own table’s column count', async () => {
    const md = formatProbeReport(await probeGpu());
    // A table block is a maximal run of consecutive lines starting with `|`; a new run
    // is a new table with its own header, so the expected width resets between runs.
    let width: number | null = null;
    let tables = 0;
    for (const line of md.split('\n')) {
      if (!line.startsWith('|')) {
        width = null;
        continue;
      }
      const cols = line.split('|').length;
      if (width === null) {
        width = cols;
        tables += 1;
      }
      expect(cols).toBe(width);
    }
    // Ladder, formats, timestamp matrix.
    expect(tables).toBe(3);
  });
});
