/**
 * PresentPipeline — **P1-22**, C44 (`03` §4), `05` §9.
 *
 * Executes a RenderGraph via GpuBackend and presents to the viewport surface.
 * Context-loss recovery hooks register here; full recreate is P1-34.
 */

import type { DocRect } from '@psyclone/shared-types';

import type {
  FrameToken,
  GpuBackend,
  PresentStats,
  RenderGraph,
  TextureHandle,
} from './backend.js';
import { emptyGraph } from './ir.js';

export interface PresentPipelineOptions {
  readonly backend: GpuBackend;
}

/**
 * One present path: submit → present → stats.
 * Does not own the canvas; the backend was already `init`'d on the OffscreenCanvas.
 */
export class PresentPipeline {
  readonly backend: GpuBackend;
  #lastToken: FrameToken | null = null;
  #lastStats: PresentStats = {
    drawCalls: 0,
    atlasPagesTouched: 0,
    pipelineBinds: 0,
    encodeMs: 0,
    submitMs: 0,
  };

  constructor(opts: PresentPipelineOptions) {
    this.backend = opts.backend;
  }

  get isLost(): boolean {
    return this.backend.isLost();
  }

  /**
   * Encode + present one frame. When the backend is lost, returns zero stats
   * without throwing (caller may fall back to CPU composite).
   */
  frame(
    graph: RenderGraph | null,
    viewport: DocRect,
    displayLut: TextureHandle | null = null,
  ): PresentStats {
    if (this.backend.isLost()) {
      return this.#lastStats;
    }
    const g = graph ?? emptyGraph();
    const t0 = performance.now();
    const token = this.backend.submit(g);
    this.backend.present(token, viewport, displayLut);
    const t1 = performance.now();
    const stats = this.backend.stats(token);
    this.#lastToken = token;
    this.#lastStats = {
      ...stats,
      submitMs: t1 - t0,
    };
    return this.#lastStats;
  }

  lastToken(): FrameToken | null {
    return this.#lastToken;
  }

  lastStats(): PresentStats {
    return this.#lastStats;
  }

  dispose(): void {
    this.backend.dispose();
  }
}
