// packages/gpu/shaders/adjust/lut.frag.glsl — WebGL2 fallback for lut.wgsl (ADR-019, P2-09)
// Source of truth for math: packages/gpu/shaders/adjust/lut.wgsl
// Hand-written GLSL override: WGSL is primary; this path is C7 fragment-only fallback.
// Generated via naga when tooling lands; keep in lockstep with textureLoad indexing.

#version 300 es
precision highp float;
precision highp int;

uniform sampler2D u_src;
uniform sampler2D u_lut;
uniform vec2 u_srcSize;

out vec4 o_color;

void main() {
  ivec2 px = ivec2(gl_FragCoord.xy);
  // Clamp to source dimensions (present surface may differ).
  ivec2 sz = ivec2(max(u_srcSize, vec2(1.0)));
  px = clamp(px, ivec2(0), sz - ivec2(1));
  vec4 s = texelFetch(u_src, px, 0);
  // Document textures are premultiplied on GPU (ADR-010); un-premultiply for LUT.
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
