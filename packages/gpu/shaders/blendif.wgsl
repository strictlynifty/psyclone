// Blend If factor — **P4-18**, `05` section 6.3
// Inputs: this-layer and underlying greyscale samples + ramp uniforms.

struct BlendIfRamps {
  this_black_lo: f32,
  this_black_hi: f32,
  this_white_lo: f32,
  this_white_hi: f32,
  under_black_lo: f32,
  under_black_hi: f32,
  under_white_lo: f32,
  under_white_hi: f32,
}

fn ramp_factor(v: f32, black_lo: f32, black_hi: f32, white_lo: f32, white_hi: f32) -> f32 {
  let x = clamp(v, 0.0, 1.0);
  if (x < black_lo || x > white_hi) {
    return 0.0;
  }
  var f = 1.0;
  if (black_hi > black_lo && x < black_hi) {
    f = min(f, (x - black_lo) / max(black_hi - black_lo, 1e-6));
  }
  if (white_hi > white_lo && x > white_lo) {
    f = min(f, (white_hi - x) / max(white_hi - white_lo, 1e-6));
  }
  return clamp(f, 0.0, 1.0);
}

fn blend_if_factor(this_y: f32, under_y: f32, r: BlendIfRamps) -> f32 {
  let a = ramp_factor(this_y, r.this_black_lo, r.this_black_hi, r.this_white_lo, r.this_white_hi);
  let b = ramp_factor(under_y, r.under_black_lo, r.under_black_hi, r.under_white_lo, r.under_white_hi);
  return min(a, b);
}