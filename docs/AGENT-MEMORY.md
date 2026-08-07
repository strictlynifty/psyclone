# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (path store + FlattenRgba→GPU LUT src + Photo Filter)  
**Tip:** `git log -1` · branch `main` (push to origin after significant batches)  
**Contract:** README.md · docs/_SPINE.md · CLAUDE.md · task IDs only from docs/09 §4

---

## 1. Deploy

| Public | **https://ps.strictlynifty.xyz** |
| Deploy | `npx pnpm@10 --filter @psyclone/web build` ; `node tools/web-deploy.mjs` |
| WASM | `wasm-pack` on PATH (`$env:Path = "C:\Users\CW\.cargo\bin;$env:Path"`). Fast: `npx pnpm@10 build:wasm:fast` |
| Remote | `https://github.com/strictlynifty/psyclone.git` · push `main` after wide batches |

---

## 2. Brand / mockups (authoritative)

| Path | Role |
|------|------|
| **`mockup/`** | **Runtime design system source** — skins + monochrome SVG icons. Prefer over design-mockup rasters. |
| **`design-mockup/`** | Logo photos only (not toolbar icons). |

**Tokens:** `packages/tokens/src/tokens.css` — mockup ladder; toolbar **44px**.  
**Icons:** `packages/ui/src/icons/mockupIcons.ts` → `ToolIcon` / `MockupIcon`.

---

## 3. Live tools & shell

Brush · Pencil · Eraser · Clone · Smudge · Bucket · Wand · Gradient · Eyedropper · Marquee · Ellipse · Lasso · Hand · Zoom  

**Filters:** blur family, noise, emboss/edges/solarize/mosaic, max/min, reduce noise, clouds, unsharp, high pass, **equalize**, **photo filter**, **gradient map**, **B&W** (P3-19).

**Select (P3-21):** expand/contract/feather/border/smooth/**Similar**/Color Range (FG)/load transparency.

**Paths (P3-14):** paint-host **work path** — `SetWorkPathRect` / `SelectionToWorkPath` / `WorkPathToSelection`; Paths dock tab wired live (not structure-only).

---

## 4. GPU / present

| Piece | Status |
|-------|--------|
| Document present | CPU **FlattenRgba** on 2D canvas (Rule 2) |
| Display LUT | CPU `SetDisplayLut` + GPU bind |
| WebGL2 LUT pass | LIVE fullscreen + **FlattenRgba → `setLutSourcePixels`** on each present |
| WebGPU lut.wgsl | Bind+stats until colour attach |

---

## 5. Next

1. P2-36 chrome split (shell-renderer)
2. Multi-path list (named paths beyond single work path)
3. Type blocked (rustybuzz ADR-025)
4. P2-39 signing (secrets)
5. Continue Phase 3: more adjustments, path pen tool, styles polish

## 6. Verify

```powershell
$env:Path = "C:\Users\CW\.cargo\bin;$env:Path"
cargo test -p psyclone-core --lib paint::session::tests::work_path
npx pnpm@10 --filter @psyclone/gpu test
npx pnpm@10 --filter @psyclone/ui test
npx pnpm@10 build:wasm:fast
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
git push origin main
```

## 7. Decisions

1. **mockup/** = chrome/icon SoT.
2. Work path is transient on `PaintWorkspace` (not `.psy` yet) — same class as selection mask.
3. Path→selection uses even-odd fill; selection→path is AABB of solid region (refine later with contour).
4. Shared-types `Command` variants added in lockstep with protocol (re-run `codegen:types` when export-ts is green).
5. Task IDs only from `09` §4.
