#!/usr/bin/env node
// `pnpm codegen:shaders` — WGSL → GLSL ES 3.00 via naga.
//
// Spec: ADR-019, 03-Architecture-Overview.md §3.3, 05 §10.
//
// ADR-019: "**WGSL is the only hand-written shader source.** GLSL ES 3.00 for the
// WebGL2 backend is **generated offline** by `naga` as a build step, and the generated
// output is **committed** so that diffs are reviewable and a transpiler regression is
// visible in a PR rather than at runtime."
//
// NOT IMPLEMENTED in Phase 0 — and deliberately not stubbed into something that exits
// zero. 09 §4 Phase 0's scope-out list is "Any GPU work beyond a capability probe", so
// there are no shaders to transpile. The script exists because 03 §3.3 fixes the name
// and CLAUDE.md §5 says to use it rather than invent a variant; it fails loudly so that
// nobody wires it into a pipeline believing it does something.

console.error(
  'codegen:shaders is not implemented in Phase 0.\n\n' +
    '  There are no shaders yet: 09 §4 Phase 0 scopes out "any GPU work beyond a\n' +
    '  capability probe". This lands with the GPU backend in Phase 1, per ADR-019:\n' +
    '  WGSL in packages/gpu/shaders/ is the only hand-written source, naga generates\n' +
    '  the GLSL ES 3.00, and the generated output is COMMITTED.\n\n' +
    '  Permutation key (ADR-019, bounded and enumerated at build time):\n' +
    '    { blendMode, blendSpace, hasBlendIf, isClipped, hasKnockout, fillDiffersFromOpacity }\n' +
    '  Anything that would make it unbounded becomes a uniform or a texture — Curves\n' +
    '  samples a 256x1 LUT, which is one shader for all curves.',
);
process.exit(1);
