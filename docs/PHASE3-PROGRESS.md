# Phase 3 progress — agent handoff

> Resume: `CLAUDE.md` + `_SPINE.md` + phase progress docs + this file.  
> Task IDs from `09` section 4 Phase 3 only.

**Last updated:** 2026-08-07  
**Remote:** https://github.com/strictlynifty/psyclone.git · `main`  
**Tip:** `git log -1`

## Resume prompt

```
Read docs/AGENT-MEMORY.md, docs/PHASE3-PROGRESS.md, CLAUDE.md, docs/_SPINE.md.
Phase 3 structural table largely covered (P3-01…P3-31 scaffolds/partials).
NEXT depth: stitch modelled tags into PSD write layer extra; lcms2 (ADR-020/025);
  rustybuzz type (ADR-025); GPU style leaf; Greiner-Hormann path difference;
  Phase 2 .psy zip + multi-doc tabs.
```

## Status (condensed)

| Band | Status |
|---|---|
| P3-01…08 styles | DONE (CPU + leaf wire) |
| P3-09…14 SO/path/UI | DONE / scaffolds |
| P3-15…18 type | STUB + fallback + tool/panels UI |
| P3-19…21 adj/filter/select | PARTIAL (growing) |
| P3-22 heal | DONE |
| P3-23 CMM | API identity (no lcms2) |
| P3-24…25 channels/dock | UI/model scaffolds |
| P3-26 journal/snap | DONE |
| P3-27 descriptor write | SCAFFOLD + harvest |
| P3-28 tier3 read | DONE enrichTier3 / readPsdTier3 |
| P3-29 modelled write | DONE writeModelledPsd + descriptors |
| P3-30 codecs/patterns | TIFF RGB + WebP/GIF sniff; PatternStore |
| P3-31 rasterize | DONE |

## Key new paths

```
packages/psd-ts/src/read/tier3.ts
packages/psd-ts/src/write/layers.ts
crates/psyclone-core/src/color/cmm.rs
crates/psyclone-core/src/psy/codec/{tiff,webp_gif}.rs
crates/psyclone-core/src/document/pattern.rs
packages/ui/src/tools/type/
packages/ui/src/panels/type/
```

## Verification

```
cargo test -p psyclone-core --lib   # 205+
cargo clippy -p psyclone-core --all-targets -- -D warnings
node tools/psd-corpus/harvest.mjs
```

## Escalations

- rustybuzz (P3-15): ADR-025
- lcms2 wasm (P3-23): ADR-020
- zune-jpeg / webp/gif crates: ADR-025

## Shell interactivity (2026-08-07)

User-testable without full raster pipeline:
- Document tabs (P2-36 depth)
- New / Open PSD|PNG / + Layer
- Canvas stand-in present (`paintDocumentPreview`)
- Layers eye/select
