# Phase 3 progress — agent handoff

> Resume: `CLAUDE.md` + `_SPINE.md` + phase progress docs + this file.  
> Task IDs from `09` section 4 Phase 3 only.

**Last updated:** 2026-08-07  
**Remote:** https://github.com/strictlynifty/psyclone.git · `main`  
**Tip:** `git log -1` → latest Phase 3 wave

## Resume prompt

```
Read docs/AGENT-MEMORY.md, docs/PHASE3-PROGRESS.md, CLAUDE.md, docs/_SPINE.md.
Phase 3 through P3-27 scaffold + heal/journal/rasterize/leaf styles.
NEXT: deepen type (ADR-025 rustybuzz), P3-23 lcms2, P3-28/29 PSD tier3 read/write,
  wire leaf styles into GPU present path, path boolean depth, docking UI host.
```

## Status

| ID | Status | Notes |
|---|---|---|
| P3-01…P3-08 styles | **DONE** (CPU) | + `composite/leaf.rs` wire-in |
| P3-09…P3-14 | **DONE** / scaffold | smart object, path, pen/paths UI |
| P3-15 Type | **STUB** | shape_stub; rustybuzz ADR-025 |
| P3-16 Font fallback | **CORE DONE** | `text/fallback.rs` policy (host faces) |
| P3-17…P3-18 Type UI | pending | |
| P3-19 Adjustments | **PARTIAL** | + equalize_rgba8 histogram |
| P3-20 Filters | **PARTIAL** | kernels extended |
| P3-21 Advanced select | **PARTIAL** | colour range / grow / border |
| P3-22 Heal family | **DONE** | spot / patch / heal dab / red-eye |
| P3-23 CMM lcms2 | pending | dep / wasm risk |
| P3-24 Channels panel | **UI scaffold** | ChannelsPanel.tsx |
| P3-25 Docking | **MODEL DONE** | DockModel.ts workspaces |
| P3-26 Snapshots + journal | **DONE** | pin store + CrashJournal |
| P3-27 Descriptor writer | **SCAFFOLD** | write.ts + harvest.mjs |
| P3-28…P3-30 | pending | |
| P3-31 Rasterize cmds | **DONE** | plan + smart-object→pixel |

## Verification

```
cargo test -p psyclone-core --lib   # 198+ passed
cargo clippy -p psyclone-core --all-targets -- -D warnings
node tools/psd-corpus/harvest.mjs
```

## Escalations

- P3-15 full shaping: needs ADR-025 for `rustybuzz`
- P3-23: `lcms2` wasm build risk (ADR-020)