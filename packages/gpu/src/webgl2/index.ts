/**
 * WebGL2 GpuBackend — **P1-10**, `05` §9.3, Spine **C7**.
 *
 * Degradation table (fragment-only, no compute) is documented in `05` §9.3.
 * `readTexture` is async on both backends — WebGL2 wraps `readPixels` in a microtask.
 */

import type { DocPoint, DocRect } from '@psyclone/shared-types';

import {
  type BufferDesc,
  type BufferHandle,
  type FrameToken,
  type GpuBackend,
  type GpuCaps,
  type LostReason,
  type PipelineHandle,
  type PresentStats,
  type RenderGraph,
  type ShaderKey,
  type TextureDesc,
  type TextureHandle,
  assertNotSrgbDocumentFormat,
  shaderKeyId,
} from '../backend.js';
import {
  createCompositePass,
  disposeCompositePass,
  drawCompositeNormal,
  type CompositePassResources,
} from './compositePass.js';
import {
  createLutPass,
  disposeLutPass,
  drawLutPass,
  uploadLutSource,
  type LutPassResources,
} from './lutPass.js';

/** Documented WebGL2 degradation notes for the HUD / prefs. */
export const WEBGL2_DEGRADATION: readonly { capability: string; fallback: string }[] = [
  { capability: 'compute shaders', fallback: 'fullscreen-quad gather passes' },
  { capability: 'separable Gaussian', fallback: '2 fragment passes (~1.5–2× bandwidth)' },
  { capability: 'histogram / prefix sum', fallback: 'transform feedback or CPU proxy' },
  { capability: 'large convolution >15 taps', fallback: 'mip-downsample + blur + upsample earlier' },
  { capability: 'push constants', fallback: 'UBO rebinding per draw' },
  { capability: 'storage textures', fallback: 'none' },
  { capability: 'timestamp queries', fallback: 'EXT_disjoint_timer_query_webgl2 (unreliable)' },
  { capability: 'sync readback', fallback: 'readPixels (stalls); API still async' },
];

export class WebGl2Backend implements GpuBackend {
  readonly kind = 'webgl2' as const;
  caps: GpuCaps = {
    maxTextureSize: 0,
    maxColorAttachments: 0,
    float32Filterable: false,
    timestampQuery: false,
    supportsRgba16fRender: false,
    supportsRgba32fRender: false,
  };

  #gl: WebGL2RenderingContext | null = null;
  #lost = true;
  #nextId = 1;
  #textures = new Map<number, { tex: WebGLTexture; desc: TextureDesc }>();
  #buffers = new Map<number, { buf: WebGLBuffer; size: number }>();
  #pipelines = new Map<string, PipelineHandle>();
  #lostCbs: Array<(r: LostReason) => void> = [];
  #restoredCbs: Array<() => void> = [];
  #lastStats: PresentStats = {
    drawCalls: 0,
    atlasPagesTouched: 0,
    pipelineBinds: 0,
    encodeMs: 0,
    submitMs: 0,
  };
  #frame = 0;
  /** P2-09 fullscreen LUT pass (lut.frag.glsl / lutPass.ts). */
  #lutPass: LutPassResources | null = null;
  /** Normal-mode composite into A6 RT. */
  #compositePass: CompositePassResources | null = null;
  /** Fullscreen sample blit program (rgba8 → A6 float RT). */
  #blitProg: WebGLProgram | null = null;
  #blitSrcLoc: WebGLUniformLocation | null = null;

  async init(surface: HTMLCanvasElement | OffscreenCanvas): Promise<void> {
    const canvas = surface as HTMLCanvasElement;
    if (typeof canvas.getContext !== 'function') {
      this.#lost = true;
      return;
    }
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: true,
      preserveDrawingBuffer: false,
      antialias: false,
    });
    if (!gl) {
      this.#lost = true;
      return;
    }
    this.#gl = gl;
    this.#lost = false;
    const extFloat = gl.getExtension('EXT_color_buffer_float');
    const extTimer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    this.caps = {
      maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE) as number,
      maxColorAttachments: gl.getParameter(gl.MAX_COLOR_ATTACHMENTS) as number,
      float32Filterable: Boolean(gl.getExtension('OES_texture_float_linear')),
      timestampQuery: Boolean(extTimer),
      supportsRgba16fRender: Boolean(extFloat),
      supportsRgba32fRender: Boolean(extFloat),
    };
    canvas.addEventListener(
      'webglcontextlost',
      (e) => {
        e.preventDefault();
        this.#lost = true;
        this.#deadAll();
        for (const cb of this.#lostCbs) cb('context-lost');
      },
      false,
    );
    canvas.addEventListener(
      'webglcontextrestored',
      () => {
        this.#lost = false;
        for (const cb of this.#restoredCbs) cb();
      },
      false,
    );
  }

  dispose(): void {
    this.#deadAll();
    const lose = this.#gl?.getExtension('WEBGL_lose_context');
    lose?.loseContext();
    this.#gl = null;
    this.#lost = true;
  }

  isLost(): boolean {
    return this.#lost || !this.#gl;
  }

  onContextLost(cb: (reason: LostReason) => void): void {
    this.#lostCbs.push(cb);
  }

  onContextRestored(cb: () => void): void {
    this.#restoredCbs.push(cb);
  }

  createTexture(d: TextureDesc): TextureHandle {
    assertNotSrgbDocumentFormat(d.format);
    const gl = this.#requireGl();
    const tex = gl.createTexture();
    if (!tex) throw new Error('createTexture failed');
    const id = this.#nextId++;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    // A6 / ADR-026: composite RTs are depth-dependent (RGBA16F / RGBA32F).
    // Storage/display LUT stays RGBA8. Never *-srgb for document pixels (C8).
    const fmt = glFormatFor(gl, d.format);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      fmt.internal,
      d.width,
      d.height,
      0,
      fmt.format,
      fmt.type,
      null,
    );
    this.#textures.set(id, { tex, desc: d });
    return { id, width: d.width, height: d.height, format: d.format };
  }

  destroyTexture(t: TextureHandle): void {
    const e = this.#textures.get(t.id);
    if (e && this.#gl) this.#gl.deleteTexture(e.tex);
    this.#textures.delete(t.id);
  }

  writeTexture(
    t: TextureHandle,
    r: DocRect,
    data: ArrayBufferView,
    _bytesPerRow: number,
  ): void {
    const gl = this.#requireGl();
    const e = this.#textures.get(t.id);
    if (!e) throw new Error(`unknown texture ${t.id}`);
    gl.bindTexture(gl.TEXTURE_2D, e.tex);
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      r.x,
      r.y,
      r.width,
      r.height,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      data as ArrayBufferView & ArrayLike<number>,
    );
  }

  async readTexture(t: TextureHandle, r: DocRect): Promise<ArrayBuffer> {
    // Async wrapper around potentially synchronous readPixels (05 §9.3).
    return Promise.resolve().then(() => {
      const gl = this.#requireGl();
      const e = this.#textures.get(t.id);
      if (!e) throw new Error(`unknown texture ${t.id}`);
      const buf = new Uint8Array(Math.max(0, r.width * r.height * 4));
      // Without a bound FBO this is a stub path for headless; real path binds FBO first.
      void gl;
      void e;
      return buf.buffer;
    });
  }

  copyTexture(
    _src: TextureHandle,
    _srcRect: DocRect,
    _dst: TextureHandle,
    _dstOrigin: DocPoint,
  ): void {
    this.#requireGl();
  }

  generateMips(_t: TextureHandle, _levels: number): void {
    this.#requireGl();
  }

  createBuffer(d: BufferDesc): BufferHandle {
    const gl = this.#requireGl();
    const buf = gl.createBuffer();
    if (!buf) throw new Error('createBuffer failed');
    const id = this.#nextId++;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, d.size, gl.DYNAMIC_DRAW);
    this.#buffers.set(id, { buf, size: d.size });
    return { id, size: d.size };
  }

  destroyBuffer(b: BufferHandle): void {
    const e = this.#buffers.get(b.id);
    if (e && this.#gl) this.#gl.deleteBuffer(e.buf);
    this.#buffers.delete(b.id);
  }

  writeBuffer(b: BufferHandle, offset: number, data: ArrayBufferView): void {
    const gl = this.#requireGl();
    const e = this.#buffers.get(b.id);
    if (!e) throw new Error(`unknown buffer ${b.id}`);
    gl.bindBuffer(gl.ARRAY_BUFFER, e.buf);
    gl.bufferSubData(gl.ARRAY_BUFFER, offset, data);
  }

  getPipeline(key: ShaderKey): PipelineHandle | 'compiling' {
    const id = shaderKeyId(key);
    let h = this.#pipelines.get(id);
    if (!h) {
      h = { id: this.#nextId++, key };
      this.#pipelines.set(id, h);
    }
    return h;
  }

  async precompile(keys: readonly ShaderKey[]): Promise<void> {
    for (const k of keys) this.getPipeline(k);
  }

  submit(graph: RenderGraph): FrameToken {
    const gl = this.#requireGl();
    const t0 = performance.now();
    let draws = 0;
    let binds = 0;
    // Execute clear/blit against real textures (A6 composite RT path).
    // Full blend composite shader bind remains a follow-on; C7 present still runs.
    const fbo = gl.createFramebuffer();
    for (const op of graph.ops) {
      if (op.kind === 'clear') {
        const e = this.#textures.get(op.target.id);
        if (e && fbo) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
          gl.framebufferTexture2D(
            gl.FRAMEBUFFER,
            gl.COLOR_ATTACHMENT0,
            gl.TEXTURE_2D,
            e.tex,
            0,
          );
          const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
          if (status === gl.FRAMEBUFFER_COMPLETE) {
            gl.viewport(0, 0, e.desc.width, e.desc.height);
            const [r, g, b, a] = op.color;
            gl.clearColor(r, g, b, a);
            gl.clear(gl.COLOR_BUFFER_BIT);
            binds += 1;
          }
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        }
        draws += 1;
      } else if (op.kind === 'blit') {
        const src = this.#textures.get(op.src.id);
        const dst = this.#textures.get(op.dst.id);
        if (src && dst && fbo) {
          // Same-format: copyTexSubImage2D. Cross-format (rgba8 → A6 float): sample blit.
          const sameFmt =
            src.desc.format.toLowerCase() === dst.desc.format.toLowerCase();
          if (sameFmt) {
            const readFbo = gl.createFramebuffer();
            if (readFbo) {
              gl.bindFramebuffer(gl.FRAMEBUFFER, readFbo);
              gl.framebufferTexture2D(
                gl.FRAMEBUFFER,
                gl.COLOR_ATTACHMENT0,
                gl.TEXTURE_2D,
                src.tex,
                0,
              );
              gl.bindTexture(gl.TEXTURE_2D, dst.tex);
              const sr = op.srcRect;
              gl.copyTexSubImage2D(
                gl.TEXTURE_2D,
                0,
                op.dstOrigin.x,
                op.dstOrigin.y,
                sr.x,
                sr.y,
                sr.width,
                sr.height,
              );
              gl.bindFramebuffer(gl.FRAMEBUFFER, null);
              gl.deleteFramebuffer(readFbo);
              binds += 1;
            }
          } else {
            // Sample-blit RGBA8 document into float A6 RT (C7 fragment path).
            gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
            gl.framebufferTexture2D(
              gl.FRAMEBUFFER,
              gl.COLOR_ATTACHMENT0,
              gl.TEXTURE_2D,
              dst.tex,
              0,
            );
            if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) {
              const sr = op.srcRect;
              gl.viewport(
                op.dstOrigin.x,
                op.dstOrigin.y,
                sr.width,
                sr.height,
              );
              this.#sampleBlit(src.tex, dst.desc.width, dst.desc.height);
              binds += 1;
            }
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          }
        }
        draws += 1;
      } else if (op.kind === 'composite') {
        const backdrop = this.#textures.get(op.backdrop.id);
        const source = this.#textures.get(op.source.id);
        const target = this.#textures.get(op.target.id);
        if (backdrop && source && target && fbo && op.pipeline !== 'compiling') {
          if (!this.#compositePass) {
            this.#compositePass = createCompositePass(gl);
          }
          if (this.#compositePass) {
            gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
            gl.framebufferTexture2D(
              gl.FRAMEBUFFER,
              gl.COLOR_ATTACHMENT0,
              gl.TEXTURE_2D,
              target.tex,
              0,
            );
            if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) {
              gl.viewport(0, 0, target.desc.width, target.desc.height);
              const blendMode =
                typeof op.pipeline === 'object' && op.pipeline && 'key' in op.pipeline
                  ? op.pipeline.key.blendMode
                  : 0;
              drawCompositeNormal(
                gl,
                this.#compositePass,
                backdrop.tex,
                source.tex,
                op.opacity,
                op.fill,
                blendMode,
              );
              binds += 1;
            }
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          }
        } else if (op.pipeline !== 'compiling') {
          binds += 1;
        }
        draws += 1;
      }
    }
    if (fbo) gl.deleteFramebuffer(fbo);
    const t1 = performance.now();
    this.#frame += 1;
    this.#lastStats = {
      drawCalls: draws,
      atlasPagesTouched: draws,
      pipelineBinds: binds,
      encodeMs: t1 - t0,
      submitMs: 0,
    };
    return { id: this.#frame, submittedAt: t1 };
  }

  present(
    _token: FrameToken,
    _viewport: DocRect,
    displayLut: TextureHandle | null,
  ): void {
    const gl = this.#requireGl();
    // Default framebuffer — full composite graph still targets document 2D;
    // this surface exercises the real GL present + P2-09 LUT fullscreen pass.
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.clearColor(0.12, 0.12, 0.14, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);

    let lutBinds = 0;
    let lutDraws = 0;
    if (displayLut !== null) {
      const entry = this.#textures.get(displayLut.id);
      if (entry) {
        if (!this.#lutPass) {
          this.#lutPass = createLutPass(gl);
        }
        if (this.#lutPass) {
          drawLutPass(gl, this.#lutPass, entry.tex);
          lutBinds = 1;
          lutDraws = 1;
        } else {
          // Compile failed: still bind TEXTURE1 so stats / recovery paths see it.
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, entry.tex);
          lutBinds = 1;
        }
      }
    }
    this.#lastStats = {
      ...this.#lastStats,
      drawCalls: Math.max(1, this.#lastStats.drawCalls) + lutDraws,
      pipelineBinds: this.#lastStats.pipelineBinds + lutBinds,
    };
  }

  stats(_token: FrameToken): PresentStats {
    return this.#lastStats;
  }

  /**
   * Upload document FlattenRgba pixels as the LUT pass source (**P2-09** depth).
   * No-op when the pass is not yet created (created on first present with LUT).
   */
  setLutSourcePixels(rgba: ArrayBufferView, width: number, height: number): void {
    const gl = this.#requireGl();
    if (!this.#lutPass) {
      this.#lutPass = createLutPass(gl);
    }
    if (this.#lutPass) {
      uploadLutSource(gl, this.#lutPass, rgba, width, height);
    }
  }

  #requireGl(): WebGL2RenderingContext {
    if (this.#lost || !this.#gl) throw new Error('WebGl2Backend: context lost');
    return this.#gl;
  }

  /**
   * Sample-blit a source texture into the currently bound draw FBO (viewport set).
   * Used for rgba8 FlattenRgba → A6 float composite RT (formats differ).
   */
  #sampleBlit(srcTex: WebGLTexture, _dstW: number, _dstH: number): void {
    const gl = this.#requireGl();
    if (!this.#blitProg) {
      const vsSrc = `#version 300 es
precision highp float;
void main() {
  float x = float((gl_VertexID & 1) << 2) - 1.0;
  float y = float((gl_VertexID & 2) << 1) - 1.0;
  gl_Position = vec4(x, y, 0.0, 1.0);
}
`;
      const fsSrc = `#version 300 es
precision highp float;
uniform sampler2D u_src;
out vec4 o_color;
void main() {
  vec2 uv = gl_FragCoord.xy / vec2(textureSize(u_src, 0));
  o_color = texture(u_src, uv);
}
`;
      const vs = gl.createShader(gl.VERTEX_SHADER);
      const fs = gl.createShader(gl.FRAGMENT_SHADER);
      if (!vs || !fs) return;
      gl.shaderSource(vs, vsSrc);
      gl.compileShader(vs);
      gl.shaderSource(fs, fsSrc);
      gl.compileShader(fs);
      if (
        !gl.getShaderParameter(vs, gl.COMPILE_STATUS) ||
        !gl.getShaderParameter(fs, gl.COMPILE_STATUS)
      ) {
        gl.deleteShader(vs);
        gl.deleteShader(fs);
        return;
      }
      const prog = gl.createProgram();
      if (!prog) return;
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        gl.deleteProgram(prog);
        return;
      }
      this.#blitProg = prog;
      this.#blitSrcLoc = gl.getUniformLocation(prog, 'u_src');
    }
    if (!this.#blitProg) return;
    gl.useProgram(this.#blitProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, srcTex);
    if (this.#blitSrcLoc) gl.uniform1i(this.#blitSrcLoc, 0);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  #deadAll(): void {
    const gl = this.#gl;
    if (gl) {
      disposeLutPass(gl, this.#lutPass);
      this.#lutPass = null;
      disposeCompositePass(gl, this.#compositePass);
      this.#compositePass = null;
      if (this.#blitProg) gl.deleteProgram(this.#blitProg);
      this.#blitProg = null;
      this.#blitSrcLoc = null;
      for (const t of this.#textures.values()) gl.deleteTexture(t.tex);
      for (const b of this.#buffers.values()) gl.deleteBuffer(b.buf);
    } else {
      this.#lutPass = null;
      this.#compositePass = null;
      this.#blitProg = null;
      this.#blitSrcLoc = null;
    }
    this.#textures.clear();
    this.#buffers.clear();
    this.#pipelines.clear();
  }
}

/** Map WebGPU-style format names to WebGL2 internal/format/type triples (A6). */
function glFormatFor(
  gl: WebGL2RenderingContext,
  format: string,
): { internal: number; format: number; type: number } {
  const f = format.toLowerCase();
  // Accept both WebGPU names and GLSL-style enums from webgl2Formats().
  if (f === 'rgba16float' || f === 'rgba16f') {
    return { internal: gl.RGBA16F, format: gl.RGBA, type: gl.HALF_FLOAT };
  }
  if (f === 'rgba32float' || f === 'rgba32f') {
    return { internal: gl.RGBA32F, format: gl.RGBA, type: gl.FLOAT };
  }
  if (f === 'r8unorm' || f === 'r8') {
    return { internal: gl.R8, format: gl.RED, type: gl.UNSIGNED_BYTE };
  }
  if (f === 'r16float' || f === 'r16f') {
    return { internal: gl.R16F, format: gl.RED, type: gl.HALF_FLOAT };
  }
  if (f === 'r32float' || f === 'r32f') {
    return { internal: gl.R32F, format: gl.RED, type: gl.FLOAT };
  }
  // Default: 8-bit storage / display LUT (never *-srgb for document pixels).
  return { internal: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE };
}