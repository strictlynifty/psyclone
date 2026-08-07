#version 300 es
// packages/gpu/shaders/generated/composite.frag.glsl
// GENERATED from composite.wgsl via tools/shader-gen (P1-13, ADR-019, 05 §10.3).
// Do not hand-edit. Source: packages/gpu/shaders/composite.wgsl
precision highp float;
precision highp int;

#ifndef PSY_BLEND_MODE
#define PSY_BLEND_MODE 0
#endif
#ifndef PSY_USE_MASK
#define PSY_USE_MASK 0
#endif
#ifndef PSY_USE_CLIP
#define PSY_USE_CLIP 0
#endif
#ifndef PSY_USE_BLENDIF
#define PSY_USE_BLENDIF 0
#endif

const float EPS = 1e-6;

layout(std140) uniform LayerParams {
  float opacity;
  float fill;
  uint dissolve_seed;
  uint flags;
  ivec2 tile_origin;
  vec4 blend_if_this;
  vec4 blend_if_under;
} P;

uniform sampler2D t_backdrop;
uniform sampler2D t_source;
uniform sampler2D t_mask;
uniform sampler2D t_clip;

vec3 b_multiply(vec3 cb, vec3 cs) { return cb * cs; }
vec3 b_screen(vec3 cb, vec3 cs) { return cb + cs - cb * cs; }
vec3 b_hard_light(vec3 cb, vec3 cs) {
  return mix(b_screen(cb, 2.0 * cs - 1.0), b_multiply(cb, 2.0 * cs), lessThanEqual(cs, vec3(0.5)));
}
vec3 b_color_dodge(vec3 cb, vec3 cs) {
  vec3 d = min(vec3(1.0), cb / max(vec3(1.0) - cs, vec3(EPS)));
  vec3 r = mix(d, vec3(1.0), greaterThanEqual(cs, vec3(1.0)));
  return mix(r, vec3(0.0), lessThanEqual(cb, vec3(0.0)));
}
vec3 b_color_burn(vec3 cb, vec3 cs) {
  vec3 d = vec3(1.0) - min(vec3(1.0), (vec3(1.0) - cb) / max(cs, vec3(EPS)));
  vec3 r = mix(d, vec3(0.0), lessThanEqual(cs, vec3(0.0)));
  return mix(r, vec3(1.0), greaterThanEqual(cb, vec3(1.0)));
}
vec3 softlight_d(vec3 x) {
  return mix(sqrt(x), ((16.0 * x - 12.0) * x + 4.0) * x, lessThanEqual(x, vec3(0.25)));
}
vec3 b_soft_light(vec3 cb, vec3 cs) {
  vec3 lo = cb - (1.0 - 2.0 * cs) * cb * (1.0 - cb);
  vec3 hi = cb + (2.0 * cs - 1.0) * (softlight_d(cb) - cb);
  return mix(hi, lo, lessThanEqual(cs, vec3(0.5)));
}
vec3 b_vivid_light(vec3 cb, vec3 cs) {
  return mix(b_color_dodge(cb, 2.0 * cs - 1.0), b_color_burn(cb, 2.0 * cs), lessThanEqual(cs, vec3(0.5)));
}
vec3 b_pin_light(vec3 cb, vec3 cs) {
  return mix(max(cb, 2.0 * cs - 1.0), min(cb, 2.0 * cs), lessThanEqual(cs, vec3(0.5)));
}
vec3 b_divide(vec3 cb, vec3 cs) {
  vec3 d = min(vec3(1.0), cb / max(cs, vec3(EPS)));
  vec3 r = mix(d, vec3(1.0), lessThanEqual(cs, vec3(0.0)));
  return mix(r, vec3(0.0), lessThanEqual(cb, vec3(0.0)));
}

float lum(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
vec3 clip_color(vec3 c_in) {
  vec3 c = c_in;
  float l = lum(c);
  float n = min(c.r, min(c.g, c.b));
  float x = max(c.r, max(c.g, c.b));
  if (n < 0.0) { c = l + ((c - l) * l) / max(l - n, EPS); }
  if (x > 1.0) { c = l + ((c - l) * (1.0 - l)) / max(x - l, EPS); }
  return c;
}
vec3 set_lum(vec3 c, float l) { return clip_color(c + (l - lum(c))); }
float sat(vec3 c) { return max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b)); }
vec3 set_sat(vec3 c, float s) {
  float mn = min(c.r, min(c.g, c.b));
  float mx = max(c.r, max(c.g, c.b));
  float d = mx - mn;
  if (d <= 0.0) { return vec3(0.0); }
  return (c - mn) * (s / d);
}

vec3 blend(vec3 cb, vec3 cs) {
#if PSY_BLEND_MODE == 2
  return min(cb, cs);
#elif PSY_BLEND_MODE == 3
  return b_multiply(cb, cs);
#elif PSY_BLEND_MODE == 4
  return b_color_burn(cb, cs);
#elif PSY_BLEND_MODE == 5
  return clamp(cb + cs - 1.0, 0.0, 1.0);
#elif PSY_BLEND_MODE == 6
  return lum(cb) <= lum(cs) ? cb : cs;
#elif PSY_BLEND_MODE == 7
  return max(cb, cs);
#elif PSY_BLEND_MODE == 8
  return b_screen(cb, cs);
#elif PSY_BLEND_MODE == 9
  return b_color_dodge(cb, cs);
#elif PSY_BLEND_MODE == 10
  return clamp(cb + cs, 0.0, 1.0);
#elif PSY_BLEND_MODE == 11
  return lum(cb) > lum(cs) ? cb : cs;
#elif PSY_BLEND_MODE == 12
  return b_hard_light(cs, cb);
#elif PSY_BLEND_MODE == 13
  return b_soft_light(cb, cs);
#elif PSY_BLEND_MODE == 14
  return b_hard_light(cb, cs);
#elif PSY_BLEND_MODE == 15
  return b_vivid_light(cb, cs);
#elif PSY_BLEND_MODE == 16
  return clamp(cb + 2.0 * cs - 1.0, 0.0, 1.0);
#elif PSY_BLEND_MODE == 17
  return b_pin_light(cb, cs);
#elif PSY_BLEND_MODE == 18
  return mix(vec3(0.0), vec3(1.0), greaterThanEqual(cb + cs, vec3(1.0)));
#elif PSY_BLEND_MODE == 19
  return abs(cb - cs);
#elif PSY_BLEND_MODE == 20
  return cb + cs - 2.0 * cb * cs;
#elif PSY_BLEND_MODE == 21
  return max(vec3(0.0), cb - cs);
#elif PSY_BLEND_MODE == 22
  return b_divide(cb, cs);
#elif PSY_BLEND_MODE == 23
  return set_lum(set_sat(cs, sat(cb)), lum(cb));
#elif PSY_BLEND_MODE == 24
  return set_lum(set_sat(cb, sat(cs)), lum(cb));
#elif PSY_BLEND_MODE == 25
  return set_lum(cs, lum(cb));
#elif PSY_BLEND_MODE == 26
  return set_lum(cb, lum(cs));
#else
  return cs;
#endif
}

uint hash_lowbias32(uint v) {
  uint h = v;
  h = h ^ (h >> 16u); h = h * 0x7feb352du;
  h = h ^ (h >> 15u); h = h * 0x846ca68bu;
  h = h ^ (h >> 16u);
  return h;
}
float dissolve_threshold(ivec2 p, uint seed) {
  uint k = (uint(p.x) * 0x9E3779B9u) ^ (uint(p.y) * 0x85EBCA6Bu) ^ (seed * 0xC2B2AE35u);
  return float(hash_lowbias32(k) >> 8u) * (1.0 / 16777216.0);
}

float blend_if_factor(float v, vec4 r) {
  float k_lo = 1.0;
  if (v <= r.x) { k_lo = 0.0; } else if (v < r.y) { k_lo = (v - r.x) / max(r.y - r.x, EPS); }
  float k_hi = 1.0;
  if (v >= r.w) { k_hi = 0.0; } else if (v > r.z) { k_hi = (r.w - v) / max(r.w - r.z, EPS); }
  return k_lo * k_hi;
}

vec4 composite_px(vec4 bp, vec3 cs, float alpha_s) {
  float ab = bp.a;
  vec3 cb = vec3(0.0);
  if (ab > 0.0) { cb = clamp(bp.rgb / ab, 0.0, 1.0); }
  vec3 b = blend(cb, cs);
  vec3 cr = (1.0 - ab) * cs + ab * b;
  float ao = alpha_s + ab * (1.0 - alpha_s);
  vec3 co = alpha_s * cr + bp.rgb * (1.0 - alpha_s);
  return vec4(clamp(co, vec3(0.0), vec3(ao)), ao);
}

out vec4 fragColor;

void main() {
  ivec2 px = ivec2(int(gl_FragCoord.x), int(gl_FragCoord.y));
  vec4 bp = texelFetch(t_backdrop, px, 0);
  vec4 sp = texelFetch(t_source, px, 0);
  vec3 cs = vec3(0.0);
  if (sp.a > 0.0) { cs = clamp(sp.rgb / sp.a, 0.0, 1.0); }

  float a = sp.a * P.opacity;
#if PSY_USE_MASK
  a = a * texelFetch(t_mask, px, 0).r;
#endif
#if PSY_USE_CLIP
  a = a * texelFetch(t_clip, px, 0).a;
#endif
#if PSY_USE_BLENDIF
  vec3 cb_s = vec3(0.0);
  if (bp.a > 0.0) { cb_s = bp.rgb / bp.a; }
  a = a * blend_if_factor(lum(cs), P.blend_if_this);
  a = a * blend_if_factor(lum(cb_s), P.blend_if_under);
#endif
#if PSY_BLEND_MODE == 1
  ivec2 doc = P.tile_origin + px;
  a = a > dissolve_threshold(doc, P.dissolve_seed) ? 1.0 : 0.0;
#endif
  fragColor = composite_px(bp, cs, a * P.fill);
}