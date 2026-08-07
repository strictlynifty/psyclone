# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (clip-to-base on paint flatten; PSD groups panel)  
**Tip:** `git log -1` · branch `main`  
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
| **iPad / iOS** | See table below | App Store / TestFlight distribution (paid program) |
| **Auto-update feed** | Optional later; not needed pre-release | Signing keys for update channel at public release |

#### iPad without a paid Apple Developer Program license

| Method | Cost | What you get | Limits |
|--------|------|--------------|--------|
| **Xcode Simulator** | Free (needs a Mac + free Xcode) | Capacitor/WKWebView shell, layout, most UI | No real Pencil pressure/coalescing fidelity; no true memory-pressure soak |
| **Free Apple ID → personal device** | Free | Install debug build on **your** iPad via Xcode (Personal Team) | Cert expires ~7 days; re-sign; 3 apps limit; no TestFlight/App Store; some capabilities restricted |
| **Safari on iPad → web build** | Free | Same UI/wasm as production web; real touch/Pencil in browser | Not Capacitor shell; no native file picker/entitlements; still excellent for paint/open/perf smoke |
| **`ps.strictlynifty.xyz` on iPad** | Free | Instant, no Xcode | Same as Safari web path |
| **Apple Developer Program** | ~$99/yr | TestFlight, App Store, longer device profiles, Distribution certs | **Only when releasing or needing multi-tester TestFlight** |

**Not required for development:** Mac App Store, paid code signing, notarization, Azure Trusted Signing.

**Hardware note:** full Phase 5 exit criteria (400 MiB soak, Pencil latency) need a **real iPad** eventually; Simulator + free device deploy are enough to build almost everything before that gate.

### User test media (local)

```
tests/fixtures/user/     # PSD/PNG/JPG/WEBP/GIF/… — gitignored except README.md
```

- Open via desktop/web **File ▸ Open** for paint + ingest testing.
- Variety on disk includes converted PSDs (`.tga.psd` names), transparency PNGs, WEBP, GIF, large PSDs.
- **Never commit** these assets (`.gitignore`: `tests/fixtures/user/**` + `!README.md`).

#### Automated tests (skip if folder empty / CI without media)

| Suite | Path | Coverage |
|-------|------|----------|
| PSD ingest | `packages/psd-ts/test/userFixtures.test.ts` | All `.psd` sniff+ingest; inventory of layerPx/composite |
| Open path | `packages/ui/test/userFixturesOpen.test.ts` | Sniff all media; PSD openBySignature; raster browserDecode |

**Last local run (2026-08-07):** **15/15 PSDs** ingest OK with composite + layer pixels (incl. `blade_blackdragon.tga.psd`, `gz_hum_pantsnoir.tga.psd`, large `borrowedtime.psd` / `raw.psd` / `bluesakura.psd`). Raster sniffs: png/jpg/webp/gif. UI tests **113** green when fixtures present.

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
5. **New / + Layer:** mirror update + `EnsurePaintLayer` (Background fill_white)  
6. **Brush:** Options bar size/hardness/opacity/flow → `BrushSpec` on BeginStroke; residual across batches (`06` §2.2)  
7. **Hand / Zoom tools:** live pan/zoom (toolbar only lists live tools)  
8. **Present:** FlattenRgba throttled mid-stroke; panX/panY in letterbox present  
9. **HUD:** present session owns frame ring

### Protocol commands (paint + DocTree host on wasm)

`Ping`, `BeginStroke` / `StrokeSamples` / `EndStroke`,  
`ResetPaintWorkspace`, `LoadLayerPixels`, `EnsurePaintLayer`, `RemovePaintLayer`,  
`ImportPsy`, `SetDisplayInvert`,  
DocTree (real apply): `AddLayer`, `RemoveLayers`, `ReorderLayers`, `SetLayerName` / `Blend` / **`SetLayerVisible`** (also updates paint visibility for flatten),  
query `Version` | `FlattenRgba` | `ExportPsy` | **`WorkspaceInfo`**.

### Core modules

- `crates/psyclone-core/src/paint/session.rs` — `PaintWorkspace` (+ `display_lut`, **per-layer visibility**, invert flag)  
- `crates/psyclone-core/src/psy/paint_export.rs` — **P2-33** `package_paint_workspace` / `import_paint_workspace` (sparse tiles → STORE zip)  
- `crates/psyclone-core/src/filters/adjust` — **P2-09** `RgbLut` / `build_lut` (Invert on flatten)  
- `crates/psyclone-wasm` — `PAINT` + **`DOC`** thread_locals; Import seeds DocTree from paint layer order  
- Caps: **64 MiB** decoded per `LoadLayerPixels`; UI chunks at **4 MiB** strips (`LOAD_CHUNK_MAX_BYTES`)

### UI commands (shell)

| Command | Effect |
|---------|--------|
| File ▸ Export .psy | Query `ExportPsy` → download tile archive |
| File ▸ Open .psy… | `ImportPsy` + mirror keys = **core ULIDs** (`mirrorFromCoreLayers`) |
| Image ▸ Invert / Posterize / Threshold Preview | `SetDisplayLut` on flatten (CPU) |
| Layer Style… | wired presets only → paint host on flatten |
| Blur (title bar) | `ApplyPaintFilter` gaussianBlur r=2 on active layer |
| File ▸ Open | PSD/PNG/JPG/WEBP/GIF as before |
| Layers panel eye | mirror + `SetLayerVisible` → flatten skips hidden + re-present |
| Toolbar | **Brush / Hand / Zoom only** (no dead marquee/move buttons) |

**ID rule:** `layerIdFromMirrorKey` **passes through** 26-char Crockford ULIDs (Import path); otherwise hashes mirror keys.

**Flatten stack (2026-08-07 fix):** paint host composites with **PSD opacity + 4CC blend** via `composite_layer_over_rgba8` (was naive source-over). PSD open copies blend/opacity/visible into mirror + `SetLayerBlend` / `SetLayerVisible` after load.

### PSD open limitations (peer feedback 2026-08-07 — honest)

| Peer report | Cause | Status |
|-------------|--------|--------|
| Layers not **grouped** | Open path flattened groups into a pixel-only list | **Fixed:** mirror tree + indented Layers panel |
| **“White squares”** on vectors | Empty/shape layers got invented opaque RGBA (`alpha ?? 255`) | **Fixed:** no R/G/B/A channel data → `rgba: null`, skip load |
| Layers **“connected”** | **Clipping** (clip-to-base) | **Fixed (approx):** paint flatten masks clipped layers to base alpha; open sets `clipping` via SetLayerBlend |
| Blend modes / thumbs / zoom | Partial | Blend on paint host yes; thumbs still 2D stand-in; Hand/Zoom tools live |

**Still not PSD-Photoshop parity:** vector live shapes, smart objects, adjustment layers as nodes, pass-through group blend, full clip-group edge cases.

### Protocol (added this pass)

- `SetDisplayLut { kind, param }` — none/invert/posterize/threshold  
- `SetPaintLayerStyle { layer, effect, enabled }` — paint-host style presets  
- `ApplyPaintFilter { layer, filter, param }` — gaussianBlur/boxBlur/addNoise/unsharp/highPass

---

## 4. Toolchain (this Windows host)

| Tool | Location / note |
|------|------------------|
| VS Build Tools 2022 | `…\2022\BuildTools` + MSVC 14.44 · installed 2026-08-06 |
| Rust | `~/.cargo\bin` · msvc + wasm32-unknown-unknown |
| napi artifact | `apps/desktop/native/index.win32-x64-msvc.node` (**gitignored**) |
| wasm-pack | via `npx wasm-pack` if not on PATH |

```powershell
# PATH + MSVC + napi
$env:Path = "$env:USERPROFILE\.cargo\bin;$env:Path"
$vcvars = 'C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat'
cmd /c "`"$vcvars`" && set" | ForEach-Object { if ($_ -match '^([^=]+)=(.*)$') { [Environment]::SetEnvironmentVariable($matches[1], $matches[2], 'Process') } }
npx pnpm@10 build:napi

# wasm after paint/protocol changes
npx wasm-pack build crates/psyclone-wasm --target web --out-dir ../../packages/core-bindings/wasm --out-name psyclone_wasm --dev

# desktop verify
npx pnpm@10 --filter @psyclone/desktop build
npx pnpm@10 test:shell
```

---

## 5. Recent deepening commits (for condensation recovery)

| Commit | What |
|--------|------|
| `eda88e4` | P3-24 Channels panel in dock |
| `7493cf1` | P3-07 SetPaintLayerStyle on flatten; P3-19 SetDisplayLut; style dialog apply |
| `0e90b16` | Free development path (unsigned desktop, free iPad smoke) |
| `3f11142` | App icons from design-mockup logo |
| `3be91c0` | P3-07 Layer Style dialog mounted in AppShell title bar |
| `1546bc8` / `7deb715` | P2-09 lutPack + present displayLut bind + Invert → GPU texture |
| `f9fde31` | P2-36 DocumentViewManager + N WebContentsViews + MemoryBroker tests |
| `e0226a6` | Import .psy UI; WorkspaceInfo; wasm DOC host; paint visibility |
| `3211088` | paint_export .psy tile zip; SetDisplayInvert + ExportPsy; filters::adjust exported |
| `2dd2da7` | User fixtures vitest; webp/gif sniff; browserDecode open |
| `afbc0d8` | EnsurePaintLayer / RemovePaintLayer; chunked loads; AGENT-MEMORY rewrite |
| `f893222` | gitignore user fixtures media; README only in git |
| `be5cfad` | P1-29/32: PSD/PNG → TileStores + FlattenRgba present |
| `c29e980` | P2-24: stroke path into tiles |
| `8caca37` | Windows napi + platform-matched `.node` load |
| `be7a9a6` | Shell layout + present session + Phase 6 label |
| `00031bf` | Web shell + VPS deploy tooling |

---

## 6. Next ordered work (do not invent IDs)

1. **P2-09 GPU fullscreen lut pass** — pack + bind path landed (`lutPack.ts`, present binds TEXTURE1); composite IR → lut.wgsl still open  
2. **P2-36 shell-renderer split** — chrome WebContentsView + chromeHeight>0; IPC grants to renderers  
3. **Phase 3 depth** — styles CPU engine DONE; deepen P3-19 UI cmds, descriptor harvest CI, type (rustybuzz blocked)  
4. **User fixtures:** large-PSD tile load perf; GIF first-frame policy  
5. Escalations: P2-39 signing only at **public** release; zune-jpeg / lcms2 / rustybuzz (ADR-025/020)

### P2-36 desktop multi-doc (landed this pass)

- `DocumentViewManager` — open/close/activate + MemoryBroker rebalance + bounds layout  
- `createDocumentWindow` — N `WebContentsView`s, inactive at 0×0; primary id `primary`; chromeHeight=0 while AppShell owns chrome  
- Tests: `apps/desktop/test/{MemoryBroker,DocumentViewManager}.test.ts` (vitest project `desktop-services`)

---

## 7. Verification gates (local)

```powershell
cargo test -p psyclone-core --lib paint::
npx pnpm@10 --filter @psyclone/ui test
npx pnpm@10 exec vitest run --project desktop-services
npx pnpm@10 test:shell
# after UI-significant: web build + tools/web-deploy.mjs
```

## 8. Spine traps still relevant

- Never put pixels in React/Zustand (Rule 2)  
- Never canvas-sized flat retained buffers (A3)  
- `tileSize` from store, not literal 128 in loops (A1)  
- No unwrap in non-test core (ADR-021)  
- Residual spacing across pointer events (`06` §2.2)