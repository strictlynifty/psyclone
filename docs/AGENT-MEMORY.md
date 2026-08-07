# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (SO placement · Background Eraser · harvest)  
**Tip:** `git log -1` · branch `main`  
**Contract:** README · _SPINE · CLAUDE.md · mockup/ · task IDs from docs/09 §4  

**Operator:** Prefer long autonomous runs. Memory + main recover condensed context.

---

## Session rule

Phase-scale chunks. Mockup tools = tool + testable behaviour. Never FlattenRgba on pan.

---

## Deploy

**https://ps.strictlynifty.xyz** · `github.com/strictlynifty/psyclone` `main`

---

## Smart objects (**P3-09**)

| Op | Behaviour |
|----|-----------|
| Convert | Snapshot source + **placement** from content bounds |
| Filter | Reeval from source → mask → **placement transform** |
| Free Transform on SO | **SetSmartPlacement** + re-eval (source not baked) |
| Move on SO | Translate placement + re-eval |
| Rasterize | Clear source, mask, placement |

## Selection / erase (**P3-21**)

| Tool | Notes |
|------|--------|
| Magnetic Lasso | Edge snap |
| Quick Selection | Colour expand brush |
| **Background Eraser** | Sample under brush · tolerance from bucket |

## Smart filters (**P3-10**)

Dock panel · shared mask · re-eval · rebuild/clear last

## Descriptor harvest (**P3-27**)

```
node tools/psd-corpus/harvest.mjs --strict
```
Reads KEY table from `write.ts`; smoke keys must be covered; optional `observed-keys.json`.

## Next

1. Type engine depth (P3-15…18) / Character panel polish  
2. Shape layers + stroke options (P3-13)  
3. Grow harvest corpus keys from real PSDs  
4. Panel docking P3-25  

## Verify

```powershell
npx pnpm@10 --filter @psyclone/ui test
node tools/psd-corpus/harvest.mjs --strict
npx pnpm@10 build:wasm:fast
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
git push origin main
```
