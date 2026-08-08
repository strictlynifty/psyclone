/**
 * WebGL2 normal-mode composite pass — **P1-20 residual / A6 IR exercise**.
 *
 * Samples source over backdrop into the bound draw FBO (target).
 * Full 27-mode blend table remains in composite.wgsl; this path encodes
 * **normal (source-over)** only so present graphs can exercise the composite op.
 * Spine C7 fragment path.
 */

const VS = `#version 300 es
precision highp float;
void main() {
  float x = float((gl_VertexID & 1) << 2) - 1.0;
  float y = float((gl_VertexID & 2) << 1) - 1.0;
  gl_Position = vec4(x, y, 0.0, 1.0);
}
`;

/** Premultiplied source-over (normal). Backdrop + source are straight alpha. */
const FS = `#version 300 es
precision highp float;
uniform sampler2D u_backdrop;
uniform sampler2D u_source;
uniform float u_opacity;
uniform float u_fill;
out vec4 o_color;
void main() {
  ivec2 sz = textureSize(u_source, 0);
  ivec2 px = clamp(ivec2(gl_FragCoord.xy), ivec2(0), sz - ivec2(1));
  vec4 bp = texelFetch(u_backdrop, px, 0);
  vec4 sp = texelFetch(u_source, px, 0);
  float sa = sp.a * u_opacity * u_fill;
  float da = bp.a;
  vec3 cs = sa > 0.0 ? sp.rgb / max(sp.a, 1e-6) : vec3(0.0);
  vec3 cb = da > 0.0 ? bp.rgb / max(da, 1e-6) : vec3(0.0);
  // Normal: blend result = source colour
  vec3 b = cs;
  vec3 cr = (1.0 - da) * cs + da * b;
  float ao = sa + da * (1.0 - sa);
  vec3 co = sa * cr + bp.rgb * (1.0 - sa);
  o_color = vec4(clamp(co, vec3(0.0), vec3(max(ao, 1e-6))), ao);
}
`;

function compile(
  gl: WebGL2RenderingContext,
  type: number,
  src: string,
): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

export interface CompositePassResources {
  readonly program: WebGLProgram;
  readonly backdropLoc: WebGLUniformLocation | null;
  readonly sourceLoc: WebGLUniformLocation | null;
  readonly opacityLoc: WebGLUniformLocation | null;
  readonly fillLoc: WebGLUniformLocation | null;
}

export function createCompositePass(
  gl: WebGL2RenderingContext,
): CompositePassResources | null {
  const vs = compile(gl, gl.VERTEX_SHADER, VS);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FS);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return {
    program: prog,
    backdropLoc: gl.getUniformLocation(prog, 'u_backdrop'),
    sourceLoc: gl.getUniformLocation(prog, 'u_source'),
    opacityLoc: gl.getUniformLocation(prog, 'u_opacity'),
    fillLoc: gl.getUniformLocation(prog, 'u_fill'),
  };
}

export function drawCompositeNormal(
  gl: WebGL2RenderingContext,
  res: CompositePassResources,
  backdrop: WebGLTexture,
  source: WebGLTexture,
  opacity: number,
  fill: number,
): void {
  gl.useProgram(res.program);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, backdrop);
  if (res.backdropLoc) gl.uniform1i(res.backdropLoc, 0);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, source);
  if (res.sourceLoc) gl.uniform1i(res.sourceLoc, 1);
  if (res.opacityLoc) gl.uniform1f(res.opacityLoc, opacity);
  if (res.fillLoc) gl.uniform1f(res.fillLoc, fill);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

export function disposeCompositePass(
  gl: WebGL2RenderingContext,
  res: CompositePassResources | null,
): void {
  if (res) gl.deleteProgram(res.program);
}
