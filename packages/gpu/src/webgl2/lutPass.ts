/**
 * WebGL2 fullscreen LUT pass — **P2-09**, Spine **C7**, ADR-019.
 *
 * Mirrors `packages/gpu/shaders/adjust/lut.wgsl` with the committed GLSL
 * `lut.frag.glsl`. Used by `WebGl2Backend.present` when a display LUT texture
 * is bound so the present path is a real draw, not only a TEXTURE1 bind.
 */

const VS = `#version 300 es
precision highp float;
// Fullscreen triangle (no VBO): gl_VertexID 0,1,2 → NDC cover.
void main() {
  float x = float((gl_VertexID & 1) << 2) - 1.0;
  float y = float((gl_VertexID & 2) << 1) - 1.0;
  gl_Position = vec4(x, y, 0.0, 1.0);
}
`;

/** Inline copy of lut.frag.glsl so runtime does not depend on raw-import. */
const FS = `#version 300 es
precision highp float;
precision highp int;

uniform sampler2D u_src;
uniform sampler2D u_lut;
uniform vec2 u_srcSize;

out vec4 o_color;

void main() {
  ivec2 px = ivec2(gl_FragCoord.xy);
  ivec2 sz = ivec2(max(u_srcSize, vec2(1.0)));
  px = clamp(px, ivec2(0), sz - ivec2(1));
  vec4 s = texelFetch(u_src, px, 0);
  vec3 rgb = vec3(0.0);
  if (s.a > 0.0) {
    rgb = clamp(s.rgb / s.a, 0.0, 1.0);
  }
  int ir = int(clamp(rgb.r, 0.0, 1.0) * 255.0);
  int ig = int(clamp(rgb.g, 0.0, 1.0) * 255.0);
  int ib = int(clamp(rgb.b, 0.0, 1.0) * 255.0);
  float lr = texelFetch(u_lut, ivec2(ir, 0), 0).r;
  float lg = texelFetch(u_lut, ivec2(ig, 0), 0).g;
  float lb = texelFetch(u_lut, ivec2(ib, 0), 0).b;
  vec3 out_rgb = vec3(lr, lg, lb) * s.a;
  o_color = vec4(out_rgb, s.a);
}
`;

function compileShader(
  gl: WebGL2RenderingContext,
  type: number,
  source: string,
): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, source);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

export interface LutPassResources {
  readonly program: WebGLProgram;
  readonly srcLoc: WebGLUniformLocation;
  readonly lutLoc: WebGLUniformLocation;
  readonly sizeLoc: WebGLUniformLocation;
  /** Procedural ramp source when no document texture is uploaded yet. */
  srcTex: WebGLTexture;
  srcW: number;
  srcH: number;
}

/** Build program + a 256×1 greyscale ramp as provisional source. */
export function createLutPass(gl: WebGL2RenderingContext): LutPassResources | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, VS);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FS);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  const srcLoc = gl.getUniformLocation(program, 'u_src');
  const lutLoc = gl.getUniformLocation(program, 'u_lut');
  const sizeLoc = gl.getUniformLocation(program, 'u_srcSize');
  if (!srcLoc || !lutLoc || !sizeLoc) {
    gl.deleteProgram(program);
    return null;
  }

  const srcTex = gl.createTexture();
  if (!srcTex) {
    gl.deleteProgram(program);
    return null;
  }
  // 256×1 greyscale ramp — visible invert/posterize probe for the present path.
  const ramp = new Uint8Array(256 * 4);
  for (let i = 0; i < 256; i++) {
    const o = i * 4;
    ramp[o] = i;
    ramp[o + 1] = i;
    ramp[o + 2] = i;
    ramp[o + 3] = 255;
  }
  gl.bindTexture(gl.TEXTURE_2D, srcTex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, ramp);

  return {
    program,
    srcLoc,
    lutLoc,
    sizeLoc,
    srcTex,
    srcW: 256,
    srcH: 1,
  };
}

/**
 * Replace the provisional ramp with document RGBA8 pixels (straight alpha).
 * Used when FlattenRgba feeds the present path for GPU display LUTs.
 */
export function uploadLutSource(
  gl: WebGL2RenderingContext,
  pass: LutPassResources,
  rgba: ArrayBufferView,
  width: number,
  height: number,
): void {
  const w = Math.max(1, width | 0);
  const h = Math.max(1, height | 0);
  gl.bindTexture(gl.TEXTURE_2D, pass.srcTex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  // ArrayBufferView overload (not HTMLImageElement).
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA8,
    w,
    h,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    rgba as unknown as ArrayBufferView,
  );
  pass.srcW = w;
  pass.srcH = h;
}

/** Draw fullscreen LUT pass to the currently bound framebuffer. */
export function drawLutPass(
  gl: WebGL2RenderingContext,
  pass: LutPassResources,
  lutTex: WebGLTexture,
): void {
  gl.useProgram(pass.program);
  gl.uniform1i(pass.srcLoc, 0);
  gl.uniform1i(pass.lutLoc, 1);
  gl.uniform2f(pass.sizeLoc, pass.srcW, pass.srcH);

  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, pass.srcTex);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, lutTex);

  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

export function disposeLutPass(gl: WebGL2RenderingContext, pass: LutPassResources | null): void {
  if (!pass) return;
  gl.deleteProgram(pass.program);
  gl.deleteTexture(pass.srcTex);
}
