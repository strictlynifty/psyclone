// packages/gpu/shaders/adjust/lut.wgsl — P2-09 LUT adjustment pass (ADR-019)
// Samples a 256×1 RGBA LUT (R,G,B channels) built by filters::adjust::pack_lut_texture.

@group(0) @binding(0) var t_src : texture_2d<f32>;
@group(0) @binding(1) var t_lut : texture_2d<f32>; // 256×1, PREMULTIPLIED-safe: use as index

@fragment
fn fs_adjust_lut(@builtin(position) frag: vec4<f32>) -> @location(0) vec4<f32> {
  let px = vec2<i32>(i32(frag.x), i32(frag.y));
  let s = textureLoad(t_src, px, 0);
  // Document textures are premultiplied on GPU (ADR-010); un-premultiply for LUT.
  var rgb = vec3<f32>(0.0);
  if (s.a > 0.0) {
    rgb = clamp(s.rgb / s.a, vec3<f32>(0.0), vec3<f32>(1.0));
  }
  let ir = i32(clamp(rgb.r, 0.0, 1.0) * 255.0);
  let ig = i32(clamp(rgb.g, 0.0, 1.0) * 255.0);
  let ib = i32(clamp(rgb.b, 0.0, 1.0) * 255.0);
  let lr = textureLoad(t_lut, vec2<i32>(ir, 0), 0).r;
  let lg = textureLoad(t_lut, vec2<i32>(ig, 0), 0).g;
  let lb = textureLoad(t_lut, vec2<i32>(ib, 0), 0).b;
  let out_rgb = vec3<f32>(lr, lg, lb) * s.a; // re-premultiply
  return vec4<f32>(out_rgb, s.a);
}