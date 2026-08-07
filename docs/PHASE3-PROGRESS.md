# Phase 3 progress — agent handoff

**Last updated:** 2026-08-07  
**Tip:** `git log -1`

## Resume

```
Read docs/AGENT-MEMORY.md + PHASE3-PROGRESS + CLAUDE + _SPINE.
Live: paint stack, wand+mask fill, merge/flatten, undo/redo snapshots,
  expanded filters, blend/clip/opacity, crop, bucket, eyedropper.
NEXT: soft selection, GPU lut, shell chrome, type blocked.
Deploy: tools/web-deploy.mjs → ps.strictlynifty.xyz
```

## Status

| Band | Status |
|---|---|
| P3-01…08 styles | DONE (CPU) |
| P3-19…21 adj/filter/select | PARTIAL — LUTs, many filters, wand + hard mask, rect marquee |
| P2-07 merge/flatten | DONE on paint host |
| Paint undo | DONE wasm `.psy` stack (not full command log) |
| P3-15…18 type | STUB (rustybuzz blocked) |
| P3-23 CMM | identity (lcms2 blocked) |

## Verify

```
cargo test -p psyclone-core --lib paint::session   # 25+
npx pnpm@10 --filter @psyclone/ui test             # 115
```
