# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (user-fixtures test pass)  
**Tip:** `git log -1` · branch `main` (often ahead of origin)  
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
| **iPad deferred** | 2026-08-07 | Until desktop is solid; Phase 5 iPad scaffolds only |
| Phase banner | 2026-08-07 | UI shows **Phase 6 · preview** (structural 0–6 landed; deepen in order) |
| ADR-013 | Phase 1 | Default tile size **128** Accepted |
| zune-jpeg | open | ADR-025 — JPEG decode not admitted; sniff only |
| P2-39 signing | blocked | Needs cert secrets not in repo |
| Paint pixels | 2026-08-07 | Live in **core TileStores** via wasm; mirror is structure-only (Rule 2) |
| **User fixtures** | 2026-08-07 | `tests/fixtures/user/` — local only; **gitignored** (all media). README tracked. Not PSYCLONE_CORPUS |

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
6. **Brush:** `BeginStroke` / `StrokeSamples` / `EndStroke` → tiles; residual across batches (`06` §2.2)  
7. **Present:** AppShell prefers core FlattenRgba when `coreDocumentHasPixels()`  
8. **HUD:** present session owns frame ring; WebGPU on Electron 44 (RX 6400)

### Protocol commands (paint host)

`Ping`, layer tree (ack-only on wasm), `BeginStroke`, `StrokeSamples`, `EndStroke`,  
`ResetPaintWorkspace`, `LoadLayerPixels`, `EnsurePaintLayer`, `RemovePaintLayer`,  
query `Version` | `FlattenRgba`.

### Core modules

- `crates/psyclone-core/src/paint/session.rs` — `PaintWorkspace`  
- Caps: **64 MiB** decoded per `LoadLayerPixels`; UI chunks at **4 MiB** strips (`LOAD_CHUNK_MAX_BYTES`)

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
| (user fixtures) | Vitest harnesses for `tests/fixtures/user`; webp/gif sniff + browserDecode open; 15/15 PSD ingest |
| `afbc0d8` | EnsurePaintLayer / RemovePaintLayer; chunked loads; AGENT-MEMORY rewrite; web redeploy |
| `f893222` | gitignore user fixtures media; README only in git |
| `be5cfad` | P1-29/32: PSD/PNG → TileStores + FlattenRgba present |
| `c29e980` | P2-24: stroke path into tiles |
| `8caca37` | Windows napi + platform-matched `.node` load |
| `be7a9a6` | Shell layout + present session + Phase 6 label |
| `00031bf` | Web shell + VPS deploy tooling |

---

## 6. Next ordered work (do not invent IDs)

1. **DocTree + PaintWorkspace host** — wasm still ack-only for AddLayer/RemoveLayers tree cmds  
2. **P2-09** — live GPU adjust pass in present path  
3. **P2-33** — `.psy` zip tile blob packaging (thin → real)  
4. **P2-36** — full multi-doc WebContentsView tabs (MemoryBroker only today)  
5. **User fixtures:** ingest green — deepen **tile load perf** on large PSDs (1080², multi-layer) + GIF frame policy  
6. Escalations: zune-jpeg (ADR-025) still for pure-core JPEG; browser path covers shell open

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