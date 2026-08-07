// packages/gpu/shaders/composite.wgsl — SOURCE OF TRUTH (ADR-019, P1-12)
// Normative transcription of docs/05-Compositing-and-Rendering.md §10.2.
// Mode indices are the normative numbering of §2.1.
// Do not hand-edit GLSL; run `pnpm codegen:shaders` (P1-13).

const EPS : f32 = 1e-6;

override BLEND_MODE  : u32  = 0u;
override USE_MASK    : bool = false;
override USE_CLIP    : bool = false;
override USE_BLENDIF : bool = false;

struct LayerParams {
  opacity : f32, fill : f32, dissolve_seed : u32, flags : u32,
  tile_origin : vec2<i32>,
  blend_if_this : vec4<f32>,
  blend_if_under : vec4<f32>,
};
@group(0) @binding(0) var<uniform> P : LayerParams;
@group(0) @binding(1) var t_backdrop : texture_2d<f32>;
@group(0) @binding(2) var t_source   : texture_2d<f32>;
@group(0) @binding(3) var t_mask     : texture_2d<f32>;
@group(0) @binding(4) var t_clip     : texture_2d<f32>;

fn b_multiply(cb:vec3<f32>, cs:vec3<f32>)->vec3<f32>{ return cb*cs; }
fn b_screen  (cb:vec3<f32>, cs:vec3<f32>)->vec3<f32>{ return cb+cs-cb*cs; }
fn b_hard_light(cb:vec3<f32>, cs:vec3<f32>)->vec3<f32>{
  return select(b_screen(cb, 2.0*cs-1.0), b_multiply(cb, 2.0*cs), cs <= vec3<f32>(0.5));
}
fn b_color_dodge(cb:vec3<f32>, cs:vec3<f32>)->vec3<f32>{
  let d = min(vec3<f32>(1.0), cb / max(vec3<f32>(1.0)-cs, vec3<f32>(EPS)));
  let r = select(d, vec3<f32>(1.0), cs >= vec3<f32>(1.0));
  return select(r, vec3<f32>(0.0), cb <= vec3<f32>(0.0));
}
fn b_color_burn(cb:vec3<f32>, cs:vec3<f32>)->vec3<f32>{
  let d = vec3<f32>(1.0) - min(vec3<f32>(1.0), (vec3<f32>(1.0)-cb) / max(cs, vec3<f32>(EPS)));
  let r = select(d, vec3<f32>(0.0), cs <= vec3<f32>(0.0));
  return select(r, vec3<f32>(1.0), cb >= vec3<f32>(1.0));
}
fn softlight_d(x:vec3<f32>)->vec3<f32>{
  return select(sqrt(x), ((16.0*x-12.0)*x+4.0)*x, x <= vec3<f32>(0.25));
}
fn b_soft_light(cb:vec3<f32>, cs:vec3<f32>)->vec3<f32>{
  let lo = cb - (1.0-2.0*cs)*cb*(1.0-cb);
  let hi = cb + (2.0*cs-1.0)*(softlight_d(cb)-cb);
  return select(hi, lo, cs <= vec3<f32>(0.5));
}
fn b_vivid_light(cb:vec3<f32>, cs:vec3<f32>)->vec3<f32>{
  return select(b_color_dodge(cb, 2.0*cs-1.0), b_color_burn(cb, 2.0*cs), cs <= vec3<f32>(0.5));
}
fn b_pin_light(cb:vec3<f32>, cs:vec3<f32>)->vec3<f32>{
  return select(max(cb, 2.0*cs-1.0), min(cb, 2.0*cs), cs <= vec3<f32>(0.5));
}
fn b_divide(cb:vec3<f32>, cs:vec3<f32>)->vec3<f32>{
  let d = min(vec3<f32>(1.0), cb / max(cs, vec3<f32>(EPS)));
  let r = select(d, vec3<f32>(1.0), cs <= vec3<f32>(0.0));
  return select(r, vec3<f32>(0.0), cb <= vec3<f32>(0.0));
}

fn lum(c:vec3<f32>)->f32{ return dot(c, vec3<f32>(0.3, 0.59, 0.11)); }
fn clip_color(c_in:vec3<f32>)->vec3<f32>{
  var c = c_in;
  let l = lum(c);
  let n = min(c.r, min(c.g, c.b));
  let x = max(c.r, max(c.g, c.b));
  if (n < 0.0) { c = l + ((c - l) * l) / max(l - n, EPS); }
  if (x > 1.0) { c = l + ((c - l) * (1.0 - l)) / max(x - l, EPS); }
  return c;
}
fn set_lum(c:vec3<f32>, l:f32)->vec3<f32>{ return clip_color(c + (l - lum(c))); }
fn sat(c:vec3<f32>)->f32{ return max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b)); }
fn set_sat(c:vec3<f32>, s:f32)->vec3<f32>{
  let mn = min(c.r, min(c.g, c.b));
  let mx = max(c.r, max(c.g, c.b));
  let d  = mx - mn;
  if (d <= 0.0) { return vec3<f32>(0.0); }
  return (c - mn) * (s / d);
}

fn blend(cb:vec3<f32>, cs:vec3<f32>)->vec3<f32>{
  switch (BLEND_MODE) {
    case  2u: { return min(cb, cs); }
    case  3u: { return b_multiply(cb, cs); }
    case  4u: { return b_color_burn(cb, cs); }
    case  5u: { return clamp(cb+cs-1.0, vec3<f32>(0.0), vec3<f32>(1.0)); }
    case  6u: { return select(cs, cb, lum(cb) <= lum(cs)); }
    case  7u: { return max(cb, cs); }
    case  8u: { return b_screen(cb, cs); }
    case  9u: { return b_color_dodge(cb, cs); }
    case 10u: { return clamp(cb+cs, vec3<f32>(0.0), vec3<f32>(1.0)); }
    case 11u: { return select(cs, cb, lum(cb) > lum(cs)); }
    case 12u: { return b_hard_light(cs, cb); }
    case 13u: { return b_soft_light(cb, cs); }
    case 14u: { return b_hard_light(cb, cs); }
    case 15u: { return b_vivid_light(cb, cs); }
    case 16u: { return clamp(cb+2.0*cs-1.0, vec3<f32>(0.0), vec3<f32>(1.0)); }
    case 17u: { return b_pin_light(cb, cs); }
    case 18u: { return select(vec3<f32>(0.0), vec3<f32>(1.0), (cb+cs) >= vec3<f32>(1.0)); }
    case 19u: { return abs(cb - cs); }
    case 20u: { return cb + cs - 2.0*cb*cs; }
    case 21u: { return max(vec3<f32>(0.0), cb - cs); }
    case 22u: { return b_divide(cb, cs); }
    case 23u: { return set_lum(set_sat(cs, sat(cb)), lum(cb)); }
    case 24u: { return set_lum(set_sat(cb, sat(cs)), lum(cb)); }
    case 25u: { return set_lum(cs, lum(cb)); }
    case 26u: { return set_lum(cb, lum(cs)); }
    default:  { return cs; }
  }
}

fn hash_lowbias32(v:u32)->u32{
  var h = v;
  h = h ^ (h >> 16u); h = h * 0x7feb352du;
  h = h ^ (h >> 15u); h = h * 0x846ca68bu;
  h = h ^ (h >> 16u);
  return h;
}
fn dissolve_threshold(p:vec2<i32>, seed:u32)->f32{
  let k = (bitcast<u32>(p.x) * 0x9E3779B9u) ^ (bitcast<u32>(p.y) * 0x85EBCA6Bu)
        ^ (seed * 0xC2B2AE35u);
  return f32(hash_lowbias32(k) >> 8u) * (1.0 / 16777216.0);
}

fn blend_if_factor(v:f32, r:vec4<f32>)->f32{
  var k_lo = 1.0;
  if (v <= r.x) { k_lo = 0.0; } else if (v < r.y) { k_lo = (v - r.x) / max(r.y - r.x, EPS); }
  var k_hi = 1.0;
  if (v >= r.w) { k_hi = 0.0; } else if (v > r.z) { k_hi = (r.w - v) / max(r.w - r.z, EPS); }
  return k_lo * k_hi;
}

fn composite_px(bp:vec4<f32>, cs:vec3<f32>, alpha_s:f32)->vec4<f32>{
  let ab = bp.a;
  var cb = vec3<f32>(0.0);
  if (ab > 0.0) { cb = clamp(bp.rgb / ab, vec3<f32>(0.0), vec3<f32>(1.0)); }
  let b  = blend(cb, cs);
  let cr = (1.0 - ab) * cs + ab * b;
  let ao = alpha_s + ab * (1.0 - alpha_s);
  let co = alpha_s * cr + bp.rgb * (1.0 - alpha_s);
  return vec4<f32>(clamp(co, vec3<f32>(0.0), vec3<f32>(ao)), ao);
}

@fragment
fn fs_composite(@builtin(position) frag:vec4<f32>) -> @location(0) vec4<f32> {
  let px = vec2<i32>(i32(frag.x), i32(frag.y));
  let bp = textureLoad(t_backdrop, px, 0);
  let sp = textureLoad(t_source,   px, 0);
  var cs = vec3<f32>(0.0);
  if (sp.a > 0.0) { cs = clamp(sp.rgb / sp.a, vec3<f32>(0.0), vec3<f32>(1.0)); }

  var a = sp.a * P.opacity;
  if (USE_MASK) { a = a * textureLoad(t_mask, px, 0).r; }
  if (USE_CLIP) { a = a * textureLoad(t_clip, px, 0).a; }
  if (USE_BLENDIF) {
    var cb_s = vec3<f32>(0.0);
    if (bp.a > 0.0) { cb_s = bp.rgb / bp.a; }
    a = a * blend_if_factor(lum(cs),   P.blend_if_this);
    a = a * blend_if_factor(lum(cb_s), P.blend_if_under);
  }
  if (BLEND_MODE == 1u) {
    let doc = P.tile_origin + px;
    a = select(0.0, 1.0, a > dissolve_threshold(doc, P.dissolve_seed));
  }
  return composite_px(bp, cs, a * P.fill);
}