/**
 * WebGPU sample-blit module — structural (no device).
 */
import { describe, expect, it } from 'vitest';

import { createSampleBlitResources } from '../src/webgpu/sampleBlit.js';

describe('sampleBlit', () => {
  it('returns null without a real GPU device API', () => {
    const fake = {
      createShaderModule: () => {
        throw new Error('no gpu');
      },
      createSampler: () => null,
      createBindGroupLayout: () => null,
      createPipelineLayout: () => null,
      createRenderPipeline: () => ({ getBindGroupLayout: () => null }),
      createBindGroup: () => null,
    };
    expect(createSampleBlitResources(fake)).toBeNull();
  });
});
