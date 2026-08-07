# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (Pen live + Type panel + fonts + Vibrance/HueSat)  
**Tip:** `git log -1` · branch `main`  
**Contract:** README.md · docs/_SPINE.md · CLAUDE.md · task IDs only from docs/09 §4

---

## 1. Deploy

| Public | **https://ps.strictlynifty.xyz** |
| Deploy | `npx pnpm@10 --filter @psyclone/web build` ; `node tools/web-deploy.mjs` |
| WASM | `$env:Path` + cargo bin; `pnpm build:wasm:fast` or wasm-pack --dev |
| Remote | `https://github.com/strictlynifty/psyclone.git` |

Boot: **Seeding…** → **Ready · paint on Layer 1**. No long wait after Ready.

---

## 2. Demo stack (bottom → top)

| Layer | Role |
|-------|------|
| Background | Paper |
| Sky | Soft upper ~30%, low alpha |
| **Layer 1** | Empty, **active** — default paint target |

---

## 3. Paint present

Mid-stroke basemap+preview · `invalidatePresent` · chained commit · no solid-fill Sky local.

---

## 4. Type / fonts

| Piece | Status |
|-------|--------|
| rustybuzz 0.20 | Admitted core shaping |
| **P3-16 host enum** | `@psyclone/platform` `listHostFontFamilies` / `loadHostFontData` (LFA optional) |
| **Type panel** | Dock tab: family/size/sample CSS preview |
| P3-17 on-canvas | Not yet |
| **Pen (P3-12)** | Live: click anchors · Enter/dblclick → work path + selection |

---

## 5. Filters (paint host)

…equalize, photo filter, gradient map, B&W, **vibrance**, **hue/saturation**, blur family, etc.

---

## 6. Next

1. P3-17 Type tool on-canvas + feed LFA blobs into rustybuzz  
2. Pen: Bézier handles / freeform (anchors-only live today)  
3. P2-36 chrome split  
4. Channel Mixer / remaining adjustments  

## 7. Verify

```powershell
$env:Path = "C:\Users\CW\.cargo\bin;$env:Path"
cargo test -p psyclone-core --lib filters::kernels
npx pnpm@10 --filter @psyclone/platform test
npx pnpm@10 --filter @psyclone/ui test
pnpm build:wasm:fast
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
git push origin main
```
