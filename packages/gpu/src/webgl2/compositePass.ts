/**
 * WebGL2 multi-mode composite pass — **P1-20 / A6 IR / 05 §10**.
 *
 * Normative mode indices match `composite.wgsl` / `05` §2.1.
 * Precompile set (permutations.json): Normal, Darken, Multiply, ColorBurn,
 * Lighten, Screen, ColorDodge, Overlay, SoftLight, HardLight (+ residual modes).
 * Spine C7 fragment path; full WGSL remains source of truth (ADR-019).
 */

const VS = `#version 300 es
precision highp float;
void main() {
  float x = float((gl_VertexID & 1) << 2) - 1.0;
  float y = float((gl_VertexID & 2) << 1) - 1.0;
  gl_Position = vec4(x, y, 0.0, 1.0);
}
`;

/** Blend table transcribed from composite.wgsl (uniform mode, not override). */
const FS = `#version 300 es
precision highp float;
uniform sampler2D u_backdrop;
uniform sampler2D u_source;
uniform float u_opacity;
uniform float u_fill;
uniform int u_blendMode;
out vec4 o_color;

const float EPS = 1e-6;

vec3 b_multiply(vec3 cb, vec3 cs) { return cb * cs; }
vec3 b_screen(vec3 cb, vec3 cs) { return cb + cs - cb * cs; }
vec3 b_hard_light(vec3 cb, vec3 cs) {
  return mix(b_screen(cb, 2.0 * cs - 1.0), b_multiply(cb, 2.0 * cs), step(cs, vec3(0.5)));
}
vec3 b_color_dodge(vec3 cb, vec3 cs) {
  vec3 d = min(vec3(1.0), cb / max(vec3(1.0) - cs, vec3(EPS)));
  vec3 r = mix(d, vec3(1.0), step(vec3(1.0), cs));
  return mix(r, vec3(0.0), step(cb, vec3(0.0)));
}
vec3 b_color_burn(vec3 cb, vec3 cs) {
  vec3 d = vec3(1.0) - min(vec3(1.0), (vec3(1.0) - cb) / max(cs, vec3(EPS)));
  vec3 r = mix(d, vec3(0.0), step(cs, vec3(0.0)));
  return mix(r, vec3(1.0), step(vec3(1.0), cb));
}
float softlight_d_c(float x) {
  return x <= 0.25 ? ((16.0 * x - 12.0) * x + 4.0) * x : sqrt(x);
}
vec3 b_soft_light(vec3 cb, vec3 cs) {
  vec3 lo = cb - (1.0 - 2.0 * cs) * cb * (1.0 - cb);
  vec3 d = vec3(softlight_d_c(cb.r), softlight_d_c(cb.g), softlight_d_c(cb.b));
  vec3 hi = cb + (2.0 * cs - 1.0) * (d - cb);
  return mix(hi, lo, step(cs, vec3(0.5)));
}
vec3 b_vivid_light(vec3 cb, vec3 cs) {
  return mix(b_color_dodge(cb, 2.0 * cs - 1.0), b_color_burn(cb, 2.0 * cs), step(cs, vec3(0.5)));
}
vec3 b_pin_light(vec3 cb, vec3 cs) {
  return mix(max(cb, 2.0 * cs - 1.0), min(cb, 2.0 * cs), step(cs, vec3(0.5)));
}
vec3 b_divide(vec3 cb, vec3 cs) {
  vec3 d = min(vec3(1.0), cb / max(cs, vec3(EPS)));
  vec3 r = mix(d, vec3(1.0), step(cs, vec3(0.0)));
  return mix(r, vec3(0.0), step(cb, vec3(0.0)));
}
float lum(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
vec3 clip_color(vec3 c_in) {
  vec3 c = c_in;
  float l = lum(c);
  float n = min(c.r, min(c.g, c.b));
  float x = max(c.r, max(c.g, c.b));
  if (n < 0.0) c = l + ((c - l) * l) / max(l - n, EPS);
  if (x > 1.0) c = l + ((c - l) * (1.0 - l)) / max(x - l, EPS);
  return c;
}
vec3 set_lum(vec3 c, float l) { return clip_color(c + (l - lum(c))); }
float sat(vec3 c) { return max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b)); }
vec3 set_sat(vec3 c, float s) {
  float mn = min(c.r, min(c.g, c.b));
  float mx = max(c.r, max(c.g, c.b));
  float d = mx - mn;
  if (d <= 0.0) return vec3(0.0);
  return (c - mn) * (s / d);
}

vec3 blend(vec3 cb, vec3 cs, int mode) {
  if (mode == 2) return min(cb, cs);
  if (mode == 3) return b_multiply(cb, cs);
  if (mode == 4) return b_color_burn(cb, cs);
  if (mode == 5) return clamp(cb + cs - 1.0, 0.0, 1.0);
  if (mode == 6) return lum(cb) <= lum(cs) ? cs : cb;
  if (mode == 7) return max(cb, cs);
  if (mode == 8) return b_screen(cb, cs);
  if (mode == 9) return b_color_dodge(cb, cs);
  if (mode == 10) return clamp(cb + cs, 0.0, 1.0);
  if (mode == 11) return lum(cb) > lum(cs) ? cs : cb;
  if (mode == 12) return b_hard_light(cs, cb); // Overlay
  if (mode == 13) return b_soft_light(cb, cs);
  if (mode == 14) return b_hard_light(cb, cs);
  if (mode == 15) return b_vivid_light(cb, cs);
  if (mode == 16) return clamp(cb + 2.0 * cs - 1.0, 0.0, 1.0);
  if (mode == 17) return b_pin_light(cb, cs);
  if (mode == 18) return step(vec3(1.0), cb + cs);
  if (mode == 19) return abs(cb - cs);
  if (mode == 20) return cb + cs - 2.0 * cb * cs;
  if (mode == 21) return max(vec3(0.0), cb - cs);
  if (mode == 22) return b_divide(cb, cs);
  if (mode == 23) return set_lum(set_sat(cs, sat(cb)), lum(cb));
  if (mode == 24) return set_lum(set_sat(cb, sat(cs)), lum(cb));
  if (mode == 25) return set_lum(cs, lum(cb));
  if (mode == 26) return set_lum(cb, lum(cs));
  return cs; // Normal (0) and Dissolve handled at alpha
}

void main() {
  ivec2 sz = textureSize(u_source, 0);
  ivec2 px = clamp(ivec2(gl_FragCoord.xy), ivec2(0), sz - ivec2(1));
  vec4 bp = texelFetch(u_backdrop, px, 0);
  vec4 sp = texelFetch(u_source, px, 0);
  float sa = sp.a * u_opacity * u_fill;
  float da = bp.a;
  vec3 cs = sa > 0.0 ? sp.rgb / max(sp.a, 1e-6) : vec3(0.0);
  vec3 cb = da > 0.0 ? bp.rgb / max(da, 1e-6) : vec3(0.0);
  vec3 b = blend(cb, cs, u_blendMode);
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
  readonly blendModeLoc: WebGLUniformLocation | null;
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
    blendModeLoc: gl.getUniformLocation(prog, 'u_blendMode'),
  };
}

/**
 * Draw composite with PSD blend mode index (`05` §2.1 / composite.wgsl).
 * `blendMode` 0 = Normal.
 */
export function drawCompositeNormal(
  gl: WebGL2RenderingContext,
  res: CompositePassResources,
  backdrop: WebGLTexture,
  source: WebGLTexture,
  opacity: number,
  fill: number,
  blendMode = 0,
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
  if (res.blendModeLoc) gl.uniform1i(res.blendModeLoc, blendMode | 0);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

/** Alias: multi-mode entry (same as drawCompositeNormal with mode). */
export const drawComposite = drawCompositeNormal;

export function disposeCompositePass(
  gl: WebGL2RenderingContext,
  res: CompositePassResources | null,
): void {
  if (res) gl.deleteProgram(res.program);
}

/** Modes in the Phase-1 precompile set (permutations.json). */
export const PRECOMPILE_BLEND_MODES: readonly {
  readonly mode: number;
  readonly name: string;
}[] = [
  { mode: 0, name: 'Normal' },
  { mode: 2, name: 'Darken' },
  { mode: 3, name: 'Multiply' },
  { mode: 4, name: 'ColorBurn' },
  { mode: 7, name: 'Lighten' },
  { mode: 8, name: 'Screen' },
  { mode: 9, name: 'ColorDodge' },
  { mode: 12, name: 'Overlay' },
  { mode: 13, name: 'SoftLight' },
  { mode: 14, name: 'HardLight' },
];
