# Phase 4 progress — complete structural pass

**Last updated:** 2026-08-07  
**Tip:** `git log -1`

| ID | Status | Notes |
|---|---|---|
| P4-01 OpaqueBlock | **DONE** | core + TS |
| P4-02 unknown-key read | **DONE** | resources.ts, descriptor unknown OSType skip, tagged as normal |
| P4-03 opaque write order | **DONE** | write/opaque.ts 8B64 survives; ordinal sort |
| P4-04 invalidation + preflight UI | **DONE** | invalidate.rs + PsdPreflight.tsx |
| P4-05 psy attachments | **DONE** | attach.rs |
| P4-06 corpus | **SCAFFOLD** | corpus/MANIFEST.toml + gen_synthetic.mjs (3 files) — grow toward 200 |
| P4-07 composite harness | **DONE** | tests/fidelity/composite.mjs four gates |
| P4-08 roundtrip gates | **DONE** | tests/fidelity/roundtrip.mjs |
| P4-09 differential | **SCAFFOLD** | differential.py soft-skip without psd-tools |
| P4-10 PSB large flag | **DONE** | packages/psd-ts/src/psb.ts |
| P4-11 EngineData read | **DONE** | engine_data/read.rs |
| P4-12 EngineData write+invalidate | **DONE** | drops Rendered |
| P4-13 Missing fonts UI | **DONE** | MissingFonts.tsx preserves original names |
| P4-14 CMYK→RGB | **DONE** | cmyk.ts + provenance note |
| P4-15 composite policy | **DONE** | composite_out.rs |
| P4-16 blending flags | **DONE** | |
| P4-17 knockout | **DONE** | |
| P4-18 Blend If | **DONE** | blendif.rs + blendif.wgsl |
| P4-19 Select and Mask | **SCAFFOLD** | UI + matting.rs |
| P4-20 XMP | **DONE** | xmp.rs raw preserve |
| P4-21 colour settings | **DONE** | policy.rs + color.tsx |
| P4-22 ABR/ASE/gray | **DONE** | abr.ts + gray.rs |
| P4-23 matting cmds / scale effects | **DONE** | matting_cmds.rs |
| P4-24 clone/linked SO | **DONE** | linked.rs + CloneSourcePanel |
| P4-25 History Brush/Fade | **DONE** | history/brush.rs |
| P4-26 fidelity matrix | **DONE** | matrix.mjs → docs/fidelity-matrix.md |
| P4-27 release notes | **DONE** | docs/release-notes/phase4-preserve.md |

## Residual depth (not “phase complete” product-wise)

- Public corpus is **synthetic 3-file seed**, not 200 legal PSDs
- EngineData is a **subset** of Adobe’s token grammar
- ABR sample bitmaps not decoded
- Select and Mask is workspace shell + matting helpers, not full refine-edge
- CI workflow `fidelity.yml` added; needs green on GH runners

## Verification

```
cargo test -p psyclone-core --lib   # 240+
cargo clippy -p psyclone-core --all-targets -- -D warnings
node tests/fidelity/roundtrip.mjs
node tests/fidelity/composite.mjs
node tools/psd-corpus/matrix.mjs
```