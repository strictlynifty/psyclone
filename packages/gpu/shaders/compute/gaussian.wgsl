// Gaussian blur compute (WGSL) — **P5-03**. WebGL2 fragment fallback is gaussian.frag.glsl.
// Spine C7: every compute path has a fragment fallback.

@group(0) @binding(0) var srcTex: texture_2d<f32>;
@group(0) @binding(1) var dstTex: texture_storage_2d<rgba16float, write>;
@group(0) @binding(2) var<uniform> params: vec4<f32>; // radius, sigma, w, h

@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let dims = textureDimensions(srcTex);
  if (gid.x >= dims.x || gid.y >= dims.y) {
    return;
  }
  let radius = i32(params.x);
  let sigma = max(params.y, 0.001);
  var acc = vec4<f32>(0.0);
  var wsum = 0.0;
  for (var dy = -radius; dy <= radius; dy++) {
    for (var dx = -radius; dx <= radius; dx++) {
      let sx = i32(gid.x) + dx;
      let sy = i32(gid.y) + dy;
      if (sx < 0 || sy < 0 || sx >= i32(dims.x) || sy >= i32(dims.y)) {
        continue;
      }
      let d2 = f32(dx * dx + dy * dy);
      let w = exp(-d2 / (2.0 * sigma * sigma));
      let c = textureLoad(srcTex, vec2<i32>(sx, sy), 0);
      acc += c * w;
      wsum += w;
    }
  }
  let outc = acc / max(wsum, 1e-6);
  textureStore(dstTex, vec2<i32>(i32(gid.x), i32(gid.y)), outc);
}
