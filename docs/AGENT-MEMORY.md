# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (mockup skin + WebGL2 LUT + Equalize + Select Similar/Paths)  
**Tip:** `git log -1` · branch `main` (local ahead of origin)  
**Contract:** README.md · docs/_SPINE.md · CLAUDE.md · task IDs only from docs/09 §4

---

## 1. Deploy

| Public | **https://ps.strictlynifty.xyz** |
| Deploy | `npx pnpm@10 --filter @psyclone/web build` ; `node tools/web-deploy.mjs` |
| WASM | Needs `wasm-pack` on PATH (`cargo install wasm-pack`). Fast: `npx pnpm@10 build:wasm:fast` |

---

## 2. Brand / mockups (authoritative)

| Path | Role |
|------|------|
| **`mockup/`** | **Runtime design system source** — interactive HTML skins, **monochrome SVG icons** (`psyclone-components.html` → `window.PYS.icons`). Prefer this over design-mockup rasters. |
| **`design-mockup/`** | Brand photography + logo PNG + cyan `icons.jpg` sheet (reference only; sheet was a failed experiment for toolbar). |
| Logo | `design-mockup/logo on transparent background.png` → tight-alpha crop → desktop + **web favicon** + wordmark |

**Icons in shell:** `packages/ui/src/icons/mockupIcons.ts` ported from mockup ICONS; `ToolIcon` / `MockupIcon` use `currentColor` SVG only (no cyan PNGs). Layers panel: eye + footer chevrons/close from mockup.

**Tokens:** `packages/tokens/src/tokens.css` mirrors mockup primitives (neutral/cyan ladder, dims: titlebar 32 / options 34 / toolbar **44** / status 24). Legacy `--psy-*` are aliases.

**Web lag fixes (2026-08-07):**
- Marching ants → **separate overlay canvas**, ~20fps, no document canvas re-stroke
- Brush mid-stroke FlattenRgba gap **160ms on web** (90ms Electron)
- Smudge/clone present throttled / batched

---

## 3. Live tools

Brush · Pencil · Eraser · Clone · Smudge · Bucket · Wand · Gradient · Eyedropper · Marquee · Ellipse · Lasso · Hand · Zoom  

(+ selection ops, filters, merge/flatten, undo, layers chrome, layer styles presets)

**Filters (paint host):** gaussian/box/motion blur, median, emboss, find edges, solarize, mosaic, max/min, reduce noise, clouds, unsharp, high pass, **equalize** (P3-19).

**Select (P3-21 shell):** expand/contract/feather + **border**, **smooth**, **Similar**, **Color Range (FG)**, load transparency.

---

## 4. GPU / present

| Piece | Status |
|-------|--------|
| Document present | Still **CPU FlattenRgba** on the 2D canvas (Rule 2) |
| Display LUT (invert / posterize / threshold) | CPU via core `SetDisplayLut` + GPU texture bind |
| **WebGL2 LUT pass** | **LIVE** — `packages/gpu/src/webgl2/lutPass.ts` + `shaders/adjust/lut.frag.glsl` (C7 fullscreen triangle; ramp source until composite IR uploads doc pixels) |
| WebGPU lut.wgsl | Bound for stats; fullscreen colour attach waits on composite IR |

---

## 5. Next

1. ~~Rebuild wasm after Equalize~~ (done this session; wasm gitignored, built at deploy)
2. Upload FlattenRgba buffer into WebGL2 LUT pass source when invert preview is on (optional GPU display path)
3. P2-36 chrome split (shell-renderer)
4. Type blocked (rustybuzz ADR-025)
5. Continue Phase 3: path↔selection shell wiring, styles on flatten polish, remaining adjustments

## 6. Verify

```powershell
$env:Path = "C:\Users\CW\.cargo\bin;$env:Path"
cargo test -p psyclone-core --lib filters::kernels
npx pnpm@10 --filter @psyclone/gpu test
npx pnpm@10 --filter @psyclone/ui test
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
```

## 7. Decisions this batch

1. **mockup/** remains chrome/icon SoT; design-mockup only for logo photos.
2. WebGL2 gets the real LUT fragment pass first (C7 mandatory); WebGPU keeps bind+stats until colour target exists.
3. Equalize is a `KernelId` + paint-filter string, not only a display LUT — destructive Image/Filter path.
4. Do not invent task IDs; deepen existing P2/P3 rows.
