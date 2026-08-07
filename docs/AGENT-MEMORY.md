# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (mockup SVG icons + logo crop + lag fixes)  
**Tip:** `git log -1` · branch `main`  
**Contract:** README.md · docs/_SPINE.md · CLAUDE.md · task IDs only from docs/09 §4

---

## 1. Deploy

| Public | **https://ps.strictlynifty.xyz** |
| Deploy | `npx pnpm@10 --filter @psyclone/web build` ; `node tools/web-deploy.mjs` |

---

## 2. Brand / mockups (authoritative)

| Path | Role |
|------|------|
| **`mockup/`** | **Runtime design system source** — interactive HTML skins, **monochrome SVG icons** (`psyclone-components.html` → `window.PYS.icons`). Prefer this over design-mockup rasters. |
| **`design-mockup/`** | Brand photography + logo PNG + cyan `icons.jpg` sheet (reference only; sheet was a failed experiment for toolbar). |
| Logo | `design-mockup/logo on transparent background.png` → tight-alpha crop → desktop + **web favicon** + wordmark |

**Icons in shell:** `packages/ui/src/icons/mockupIcons.ts` ported from mockup ICONS; `ToolIcon` uses `currentColor` SVG only (no cyan PNGs).

**Web lag fixes (2026-08-07):**
- Marching ants → **separate overlay canvas**, ~20fps, no document canvas re-stroke
- Brush mid-stroke FlattenRgba gap **160ms on web** (90ms Electron)
- Smudge/clone present throttled / batched

---

## 3. Live tools

Brush · Pencil · Eraser · Clone · Smudge · Bucket · Wand · Gradient · Eyedropper · Marquee · Ellipse · Lasso · Hand · Zoom  

(+ selection ops, filters, merge/flatten, undo, layers chrome)

---

## 4. Next

1. Import more mockup chrome tokens (spacing, toolbar 44px) into live CSS  
2. GPU composite document through lut.wgsl  
3. P2-36 chrome split  
4. Type blocked (rustybuzz ADR-025)  

## 5. Verify

```powershell
npx pnpm@10 --filter @psyclone/ui test
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
```
