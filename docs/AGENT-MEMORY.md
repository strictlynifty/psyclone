# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (fill/bucket/opacity/thumbs/crop/eyedropper + blend/reorder)  
**Tip:** `git log -1` → `a88a28e`+ · branch `main`  
**Contract:** README.md · docs/_SPINE.md · CLAUDE.md · task IDs only from docs/09 §4

---

## 1. Deploy (ps.strictlynifty.xyz)

| Item | Value |
|------|--------|
| SSH | Host `vultr` → deploy@155.138.218.247, key `~/.ssh/strictlynifty` |
| App | pm2 name **`ps`** · `127.0.0.1:3001` · `/home/deploy/psyclone-web` |
| Public | **https://ps.strictlynifty.xyz** (Cloudflare + nginx; user installed) |
| **Do not touch** | nifty pm2, translate nginx, strictlynifty DB |

```powershell
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
```

Redeploy after significant UI/core shell changes or end of a deepening pass (user policy 2026-08-07).

---

## 2. Scope decisions (do not re-litigate)

| Decision | Date | Notes |
|----------|------|--------|
| **Budget does not rewrite the plan** | 2026-08-07 | Keep `09` phases, ADRs, and P2-39 signing *targets* unchanged. Free path is *how* we work until public release, not a product demotion. |
| **No decorative UI** | 2026-08-07 | Interactive controls must drive real core/shell behaviour. Dead options mislead users **and agents**. Prefer omit or one-line status over fake knobs. |
| **Desktop first, full depth** | 2026-08-07 | Develop the desktop app to full potential **unsigned**. No paid code-signing until we are ready for **public** distribution. |
| **iPad: free validation anytime; paid only for Store** | 2026-08-07 | Phase 5 still owns the production iPad shell (`09`). Free: Simulator, free Apple ID → personal device, Safari/`ps.strictlynifty.xyz`, Capacitor without App Store. **Paid Apple Developer (~$99/yr) is only for App Store / long-lived distribution — not required to build or test.** |
| **iPad phase order** | 2026-08-07 | Deepen desktop (current phases) first; iPad shell work stays Phase 5. Early free iPad *smoke* is allowed and useful; do not invent pre-Phase-5 feature IDs. |
| Phase banner | 2026-08-07 | UI shows **Phase 6 · preview** (structural 0–6 landed; deepen in order) |
| ADR-013 | Phase 1 | Default tile size **128** Accepted |
| zune-jpeg | open | ADR-025 — JPEG decode not admitted; sniff only |
| P2-39 signing | **deferred to public release** | Not a development blocker. Secrets/certs only when shipping outside trusted testers. |
| Paint pixels | 2026-08-07 | Live in **core TileStores** via wasm; mirror is structure-only (Rule 2) |
| **User fixtures** | 2026-08-07 | `tests/fixtures/user/` — local only; **gitignored** (all media). README tracked. Not PSYCLONE_CORPUS |
| **App icons** | 2026-08-07 | From `design-mockup/logo on transparent background.png` → `apps/desktop/build/`. Regenerate: `tools/release/generate-icons.ps1`. |

### Free development path (until public release)

**Do not change MoSCoW / phase tables for budget.** Paid items stay in the plan; we simply do not exercise them yet.

| Track | Free now | Paid only when… |
|-------|----------|------------------|
| **Desktop Windows** | Dev, `pnpm package` **unsigned**, local install, SmartScreen “More info → Run anyway” for trusted testers | Public download without warnings → Azure Trusted Signing (~$120/yr) |
| **Desktop macOS** | Build/run locally; unsigned DMG for yourself | Notarized public Mac builds → Apple Developer (~$99/yr) |
| **Desktop Linux** | AppImage/deb/rpm — **no cert required ever** for basic ship | Optional GPG/Flatpak repo signing later |
| **Web** | `ps.strictlynifty.xyz` — full free path | — |
| **iPad / iOS** | Simulator / free Apple ID device / Safari web | App Store / TestFlight (paid program) |
| **Auto-update feed** | Optional later; not needed pre-release | Signing keys for update channel at public release |

### User test media (local)

```
tests/fixtures/user/     # PSD/PNG/JPG/WEBP/GIF/… — gitignored except README.md
```

- Open via desktop/web **File ▸ Open** for paint + ingest testing.
- **Never commit** these assets (`.gitignore`: `tests/fixtures/user/**` + `!README.md`).

#### Automated tests (skip if folder empty / CI without media)

| Suite | Path | Coverage |
|-------|------|----------|
| PSD ingest | `packages/psd-ts/test/userFixtures.test.ts` | All `.psd` sniff+ingest |
| Open path | `packages/ui/test/userFixturesOpen.test.ts` | Sniff all media; PSD openBySignature |

```powershell
npx pnpm@10 --filter @psyclone/psd-ts test
npx pnpm@10 --filter @psyclone/ui test
```

---

## 3. Desktop usability path (what works)

1. **Shell layout:** flex column; viewport fills via ResizeObserver; zoom −/%/+/100% in status bar  
2. **Core boot:** renderer → worker → wasm; native `.node` on Windows after `pnpm build:napi`  
3. **Open PSD:** Tier-2 ingest → `ResetPaintWorkspace` + per-layer `LoadLayerPixels` → `FlattenRgba` present  
4. **Open PNG:** canvas decode → full-canvas Background load  
5. **New / + Layer / Dup:** mirror + Ensure / DuplicatePaintLayer  
6. **Brush / Eraser:** FG colour + BrushSpec; erase destination-out  
7. **Bucket:** FloodFillPaint scanline + tolerance option  
8. **Eyedropper:** FlattenRgba 1×1 → foregroundHex  
9. **Marquee:** drag rect; Esc clear; Delete clear rect; **Enter crops** canvas  
10. **Hand / Zoom:** live pan/zoom  
11. **Present:** FlattenRgba throttled mid-stroke; pan in letterbox  
12. **Layer opacity slider** → SetLayerBlend; **LayerThumb** query for real thumbs  

### Protocol commands (paint + DocTree host on wasm)

`Ping`, `BeginStroke` / `StrokeSamples` / `EndStroke`,  
`ResetPaintWorkspace`, `LoadLayerPixels`, `EnsurePaintLayer`, `RemovePaintLayer`,  
`FillPaintLayer`, `FloodFillPaint`, `DuplicatePaintLayer`, `CropPaintWorkspace`,  
`ImportPsy`, `SetDisplayInvert` / `SetDisplayLut`, `SetPaintLayerStyle`, `ApplyPaintFilter`,  
DocTree: `AddLayer`, `RemoveLayers`, `ReorderLayers`, `SetLayerName` / `SetLayerBlend` / `SetLayerVisible`,  
query `Version` | `FlattenRgba` | `ExportPsy` | `WorkspaceInfo` | **`LayerThumb`**.

### Core modules

- `crates/psyclone-core/src/paint/session.rs` — fill / flood / dup / crop / thumb + filters + styles + clip flatten  
- `crates/psyclone-core/src/psy/paint_export.rs` — P2-33 `.psy`  
- `crates/psyclone-wasm` — PAINT + DOC hosts for all paint commands above  
- Caps: **64 MiB** per Load/Fill/Crop; UI chunks at **4 MiB** strips  

### UI commands (shell)

| Command | Effect |
|---------|--------|
| File ▸ Export / Open .psy | P2-33 tile archive |
| Edit ▸ Fill FG / Clear layer | FillPaintLayer solid / transparent |
| Image ▸ Crop to Selection | CropPaintWorkspace from marquee (+ Enter) |
| Image ▸ Invert / Posterize / Threshold | display LUT |
| Filter ▸ Gaussian / Box / Noise / Unsharp / High Pass | ApplyPaintFilter |
| Layer ▸ Duplicate (Ctrl+J) | DuplicatePaintLayer + mirror |
| Select ▸ All / Deselect / Reselect | session.selection rect model |
| Layers panel | eye · opacity · **blend 4CC** · clip toggle · ↑↓ · delete |
| Toolbar | **Brush / Eraser / Bucket / Eyedropper / Marquee / Hand / Zoom** |

**ID rule:** `layerIdFromMirrorKey` passes through 26-char Crockford ULIDs.

**Flatten:** opacity + 4CC blend + clip-to-base + layer styles + display LUT.

### PSD open limitations (honest)

| Peer report | Status |
|-------------|--------|
| Groups | Fixed (mirror tree + indented panel) |
| White squares on vectors | Fixed (skip empty channel layers) |
| Clipping | Fixed (approx clip-to-base) |
| Thumbs | **Fixed:** core `LayerThumb` query (not hash stand-in when tiles exist) |
| Vectors / smart objects / adj layers as nodes | Still not parity |

### Protocol (this pass)

- `FillPaintLayer` / `FloodFillPaint` / `DuplicatePaintLayer` / `CropPaintWorkspace`  
- query `LayerThumb { layer, max_edge }` → `{ width, height, rgba_b64 }`  

---

## 4. Toolchain (this Windows host)

| Tool | Location / note |
|------|------------------|
| VS Build Tools 2022 | `…\2022\BuildTools` + MSVC 14.44 |
| Rust | `~/.cargo\bin` · msvc + wasm32-unknown-unknown |
| napi artifact | `apps/desktop/native/index.win32-x64-msvc.node` (**gitignored**) |
| wasm-pack | `npx wasm-pack` if not on PATH |

```powershell
$env:Path = "$env:USERPROFILE\.cargo\bin;$env:Path"
npx wasm-pack build crates/psyclone-wasm --target web --out-dir ../../packages/core-bindings/wasm --out-name psyclone_wasm --dev
npx pnpm@10 codegen:types
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
```

---

## 5. Recent deepening commits (for condensation recovery)

| Area | What |
|------|------|
| **This session** | Fill, flood/bucket, layer opacity, real LayerThumb, select all/deselect, crop canvas, eyedropper, FG colour, box blur, Dup layer |
| Prior | Eraser, marquee Delete, clip-to-base, groups, blend on paint host, unsharp/highpass, free-path docs |

(See `git log --oneline -20` for SHAs after commit.)

---

## 6. Next ordered work (do not invent IDs)

1. **P2-09 GPU fullscreen lut pass** — pack + bind path landed; composite IR → lut.wgsl still open  
2. **P2-36 shell-renderer split** — chrome WebContentsView + chromeHeight>0  
3. **Phase 3 depth** — soft selection mask (feather), more blend modes UI, type (rustybuzz blocked ADR-025)  
4. **Crop polish** — aspect lock options already in crop model; modal crop tool  
5. Escalations: P2-39 signing only at **public** release; zune-jpeg / lcms2 / rustybuzz  

---

## 7. Verification gates (local)

```powershell
cargo test -p psyclone-core --lib paint::
npx pnpm@10 --filter @psyclone/ui test
npx pnpm@10 test:shell
# after UI-significant: web build + tools/web-deploy.mjs
```

## 8. Spine traps still relevant

- Never put pixels in React/Zustand (Rule 2)  
- Never canvas-sized flat retained buffers (A3)  
- `tileSize` from store, not literal 128 in loops (A1)  
- No unwrap in non-test core (ADR-021)  
- Residual spacing across pointer events (`06` §2.2)  
- Flood fill uses temporary full-canvas buffer (A3 ok: not retained) then reloads tiles  
