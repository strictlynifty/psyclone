# Generated GLSL (ADR-019)

- **Source of truth:** `../composite.wgsl` (hand-written WGSL only).
- **This directory:** committed GLSL ES 3.00 + permutation manifest.
- **Regenerate / check:** `pnpm codegen:shaders` (`tools/shader-gen`).

Hand-written GLSL overrides are forbidden without a comment naming the WGSL source,
the reason, and a golden comparing both paths (ADR-019).
