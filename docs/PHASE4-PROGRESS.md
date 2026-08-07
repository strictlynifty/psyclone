# Phase 4 progress — fidelity depth pass

**Last updated:** 2026-08-07  
**Tip:** `git log -1`

| ID | Status | Notes |
|---|---|---|
| P4-01 OpaqueBlock | **DONE** | core + TS + serde identity tests |
| P4-02 unknown-key read | **DONE** | resources, descriptor OSType skip, corpus bait keys |
| P4-03 opaque write order | **DONE** | 8B64 survives; byte-exact gate in roundtrip.mjs |
| P4-04 invalidation + preflight UI | **DONE** | invalidate.rs + PsdPreflight.tsx |
| P4-05 psy attachments | **DONE** | attach.rs |
| P4-06 corpus | **DONE** | **200** synthetic PSDs + MANIFEST.toml (public, generated-by-psyclone) |
| P4-07 composite harness | **DONE** | four gates; unexpected-skip fail; 200-file CI |
| P4-08 roundtrip gates | **DONE** | opaque scanner + byte identity on all 200 |
| P4-09 differential | **DONE** | soft-skip without psd-tools; CI wired |
| P4-10 PSB large flag | **DONE** | large keys set + forceLargeLengthKey |
| P4-11 EngineData read | **DONE** | hex/octal/nested/null/names/comments + fonts |
| P4-12 EngineData write+invalidate | **DONE** | drops Rendered*; preserves font names |
| P4-13 Missing fonts UI | **DONE** | MissingFonts.tsx |
| P4-14 CMYK→RGB | **DONE** | cmyk.ts + provenance |
| P4-15 composite policy | **DONE** | composite_out.rs |
| P4-16 blending flags | **DONE** | full flag matrix serde + mask-link back-compat |
| P4-17 knockout | **DONE** | shallow/deep/isolated + shape clamp tests |
| P4-18 Blend If | **DONE** | soft ramps + per-channel + evaluate tests |
| P4-19 Select and Mask | **DONE** | refine_edge_pipeline + SAM settings UI |
| P4-20 XMP | **DONE** | xmp.rs raw preserve |
| P4-21 colour settings | **DONE** | policy.rs + color.tsx |
| P4-22 ABR/ASE/gray | **DONE** | sample scanner + ASE multi-model + gray tests |
| P4-23 matting cmds / scale effects | **DONE** | Apply Image modes + scale_effect_params |
| P4-24 clone/linked SO | **DONE** | resolve/relink/modified/missing |
| P4-25 History Brush/Fade | **DONE** | hardness + mask fade; non-linear = off |
| P4-26 fidelity matrix | **DONE** | generated from 200-file MANIFEST |
| P4-27 release notes | **DONE** | phase4-preserve.md |

## Exit criteria honesty

| Criterion | Status |
|---|---|
| 200-file public corpus | **Met** (synthetic, legal generated-by-psyclone) |
| Opaque byte-exact preserve | **Met** on public corpus gate (opaque scanner + writeOpaque) |
| Photoshop human open gate | **Manual** — needs PS licence on fixed 20-file subset |
| Composite ΔE vs PS section-5 | **Partial** — harness structure gates green; pixel ΔE needs PS-authored composites |
| EngineData full grammar | **Subset** — tokens for wedge + invalidate; not Adobe line composer |
| ABR sample bitmaps | **Heuristic** decode when bounds+depth pattern matches |

## Verification

```
cargo test -p psyclone-core --lib          # 286+
cargo clippy -p psyclone-core --all-targets -- -D warnings
node tools/psd-corpus/gen_synthetic.mjs    # 200 PSDs
REQUIRE_CORPUS_200=1 node tests/fidelity/roundtrip.mjs
REQUIRE_CORPUS_200=1 node tests/fidelity/composite.mjs
node tools/psd-corpus/matrix.mjs
```
