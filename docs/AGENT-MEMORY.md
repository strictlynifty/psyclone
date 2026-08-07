# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (boot seed + brush colour race + lag)  
**Tip:** `git log -1` · branch `main`  
**Contract:** README.md · docs/_SPINE.md · CLAUDE.md · task IDs only from docs/09 §4

---

## 1. Deploy

| Public | **https://ps.strictlynifty.xyz** |
| Deploy | `npx pnpm@10 --filter @psyclone/web build` ; `node tools/web-deploy.mjs` |
| WASM | `wasm-pack` on PATH. Fast: `npx pnpm@10 build:wasm:fast` |
| Remote | `https://github.com/strictlynifty/psyclone.git` |

---

## 2. Brand / mockups

| Path | Role |
|------|------|
| **`mockup/`** | Runtime design SoT (chrome + monochrome SVG icons) |
| **`design-mockup/`** | Logo photos only |

Default **FG = `#00cae3`** (mockup cyan). Toolbar 44px via tokens.

---

## 3. Boot / present (user-facing fixes 2026-08-07)

| Issue | Fix |
|-------|-----|
| Black canvas on load | `coreSeedDemoDocument` on core ready: paper BG + sky gradient into tiles |
| Empty Background/Sky | Real RGBA seeded (not mirror-only previewColor) |
| “Transparent rectangle” | Was empty FlattenRgba + strokeRect outline — fixed by seed |
| Brush black then blue | Local path used layer `previewColor` mid-stroke; now FG latched for whole stroke |
| BeginStroke race | `strokeOpen` only after BeginStroke ack; samples buffered until ready |
| Paint lag | Web mid-stroke present gap **240ms**; GPU LUT upload skipped mid-stroke / when LUT off |

---

## 4. Live tools

Brush · Pencil · Eraser · Clone · Smudge · Bucket · Wand · Gradient · Eyedropper · Marquee · Ellipse · Lasso · Hand · Zoom  

Filters include equalize, photo filter, gradient map, B&W.  
Select: border/smooth/Similar/Color Range. Paths: work path round-trip.

---

## 5. Next

1. P2-36 chrome split  
2. Multi-path list / pen tool  
3. **Type blocked** — rustybuzz (ADR-025 Tier)  
4. P2-39 signing (secrets)  

## 6. Type blocker (plain language)

**P3-15…P3-18** is the Type tool / text engine. Spec wants **rustybuzz** (HarfBuzz shaping in Rust) for correct complex scripts (ligatures, RTL, etc.). **ADR-025** is the dependency policy: new crates need a tier review and an abandonment plan. Admitting rustybuzz is an escalated decision, not something agents invent. Until that lands, Type stays scaffold / blocked — paint and raster work continues.

## 7. Verify

```powershell
$env:Path = "C:\Users\CW\.cargo\bin;$env:Path"
npx pnpm@10 --filter @psyclone/ui test
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
git push origin main
```
