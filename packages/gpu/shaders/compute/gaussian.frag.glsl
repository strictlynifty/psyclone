// WebGL2 fragment fallback for gaussian compute — **P5-03**, Spine C7.
// Source of truth: gaussian.wgsl (hand-written override comment per ADR-019 if diverges).
// WGSL source: packages/gpu/shaders/compute/gaussian.wgsl
// Reason: WebGL2 has no compute; single-pass separable approximation.
#version 300 es
precision highp float;
uniform sampler2D uSrc;
uniform vec2 uTexel;
uniform float uRadius;
uniform float uSigma;
in vec2 vUv;
out vec4 oColor;
void main() {
  float sigma = max(uSigma, 0.001);
  vec4 acc = vec4(0.0);
  float wsum = 0.0;
  int r = int(uRadius);
  for (int dy = -32; dy <= 32; dy++) {
    if (dy < -r || dy > r) continue;
    for (int dx = -32; dx <= 32; dx++) {
      if (dx < -r || dx > r) continue;
      float d2 = float(dx * dx + dy * dy);
      float w = exp(-d2 / (2.0 * sigma * sigma));
      acc += texture(uSrc, vUv + vec2(float(dx), float(dy)) * uTexel) * w;
      wsum += w;
    }
  }
  oColor = acc / max(wsum, 1e-6);
}
