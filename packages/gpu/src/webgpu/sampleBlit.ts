/**
 * WebGPU cross-format sample blit — rgba8unorm → A6 float RT (**P5-09** / A6).
 *
 * WebGPU copyTextureToTexture requires matching formats; this path samples
 * the document FlattenRgba source into the depth-dependent composite RT.
 * Structural types only (no @webgpu/types — ADR-025).
 */

const BLIT_WGSL = /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_2d<f32>;

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
}

@vertex
fn vs_main(@builtin(vertex_index) vi: u32) -> VsOut {
  // Fullscreen triangle
  var p = array<vec2<f32>, 3>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>( 3.0, -1.0),
    vec2<f32>(-1.0,  3.0),
  );
  var o: VsOut;
  o.pos = vec4<f32>(p[vi], 0.0, 1.0);
  o.uv = p[vi] * 0.5 + vec2<f32>(0.5, 0.5);
  return o;
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
  return textureSample(src, samp, in.uv);
}
`;

/** Minimal device surface needed for sample blit. */
export interface SampleBlitDevice {
  createShaderModule(d: { code: string; label?: string }): unknown;
  createSampler(d?: { magFilter?: string; minFilter?: string }): unknown;
  createBindGroupLayout(d: {
    entries: readonly {
      binding: number;
      visibility: number;
      sampler?: { type: string };
      texture?: { sampleType: string };
    }[];
  }): unknown;
  createPipelineLayout(d: { bindGroupLayouts: readonly unknown[] }): unknown;
  createRenderPipeline(d: {
    layout: unknown;
    vertex: { module: unknown; entryPoint: string };
    fragment: {
      module: unknown;
      entryPoint: string;
      targets: readonly { format: string }[];
    };
    primitive?: { topology: string };
  }): {
    getBindGroupLayout(i: number): unknown;
  };
  createBindGroup(d: {
    layout: unknown;
    entries: readonly {
      binding: number;
      resource: unknown;
    }[];
  }): unknown;
}

export interface SampleBlitResources {
  readonly pipelineByFormat: Map<string, ReturnType<SampleBlitDevice['createRenderPipeline']>>;
  readonly sampler: unknown;
  readonly bgl: unknown;
  readonly shader: unknown;
}

const GPU_SHADER_STAGE_FRAGMENT = 0x2;
const GPU_SHADER_STAGE_VERTEX = 0x1;

export function createSampleBlitResources(
  device: SampleBlitDevice,
): SampleBlitResources | null {
  try {
    const shader = device.createShaderModule({
      code: BLIT_WGSL,
      label: 'a6-sample-blit',
    });
    const sampler = device.createSampler({
      magFilter: 'linear',
      minFilter: 'linear',
    });
    const bgl = device.createBindGroupLayout({
      entries: [
        {
          binding: 0,
          visibility: GPU_SHADER_STAGE_FRAGMENT,
          sampler: { type: 'filtering' },
        },
        {
          binding: 1,
          visibility: GPU_SHADER_STAGE_FRAGMENT,
          texture: { sampleType: 'float' },
        },
      ],
    });
    return {
      pipelineByFormat: new Map(),
      sampler,
      bgl,
      shader,
    };
  } catch {
    return null;
  }
}

export function getSampleBlitPipeline(
  device: SampleBlitDevice,
  res: SampleBlitResources,
  targetFormat: string,
): ReturnType<SampleBlitDevice['createRenderPipeline']> | null {
  const hit = res.pipelineByFormat.get(targetFormat);
  if (hit) return hit;
  try {
    const layout = device.createPipelineLayout({
      bindGroupLayouts: [res.bgl],
    });
    const pipe = device.createRenderPipeline({
      layout,
      vertex: { module: res.shader, entryPoint: 'vs_main' },
      fragment: {
        module: res.shader,
        entryPoint: 'fs_main',
        targets: [{ format: targetFormat }],
      },
      primitive: { topology: 'triangle-list' },
    });
    res.pipelineByFormat.set(targetFormat, pipe);
    return pipe;
  } catch {
    return null;
  }
}

export function encodeSampleBlit(
  device: SampleBlitDevice,
  res: SampleBlitResources,
  encoder: {
    beginRenderPass(d: {
      colorAttachments: readonly {
        view: unknown;
        loadOp: 'clear' | 'load';
        storeOp: 'store' | 'discard';
        clearValue?: readonly [number, number, number, number];
      }[];
    }): {
      setPipeline(p: unknown): void;
      setBindGroup(i: number, g: unknown): void;
      draw(v: number, i?: number): void;
      end(): void;
    };
  },
  srcView: unknown,
  dstView: unknown,
  targetFormat: string,
): boolean {
  const pipe = getSampleBlitPipeline(device, res, targetFormat);
  if (!pipe) return false;
  try {
    const bg = device.createBindGroup({
      layout: pipe.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: res.sampler },
        { binding: 1, resource: srcView },
      ],
    });
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: dstView,
          // load so prior clear remains when we only cover the triangle
          loadOp: 'load',
          storeOp: 'store',
        },
      ],
    });
    pass.setPipeline(pipe);
    pass.setBindGroup(0, bg);
    pass.draw(3);
    pass.end();
    return true;
  } catch {
    return false;
  }
}

// Silence unused const warning for vertex stage if tree-shaken oddly.
void GPU_SHADER_STAGE_VERTEX;
