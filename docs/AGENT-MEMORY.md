# Agent memory

## Deploy
- **SSH:** Host `vultr` → deploy@155.138.218.247, key `~/.ssh/strictlynifty` (works)
- **Web app:** pm2 name **`ps`** on `127.0.0.1:3001`, code `/home/deploy/psyclone-web`
- **nginx + Cloudflare:** user completed `install-ps-nginx` + DNS; live at **https://ps.strictlynifty.xyz**
- **Do not touch:** nifty pm2, translate nginx, strictlynifty DB

## Redeploy
```
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
```

## UI / usability (2026-08-07)
- Phase banner: **Phase 6 · preview** (was stuck on "Phase 3 — building")
- Shell layout fixed: flex column (titlebar → tabs → options → body → status); body fills viewport
- Viewport fills region via ResizeObserver (no fixed 720×480)
- CPU paint surfaces + composite path for brush; layer thumbs sample paint surfaces
- Status bar zoom − / % / + / 100%
- Present session (P1-22): WebGPU→WebGL2 ladder on dedicated surface; owns frame ring
- Perf HUD: `driveFrameRing: false` (present session owns ring); immediate paint when not driving

## GPU (this Windows host)
- AMD RX 6400: WebGL2 hardware measured; WebGPU **works in Electron 44** (present session logs "WebGPU present")
- Chrome/probe automation: `navigator.gpu` often undefined → WebGL2 D3D11 path
- `pnpm test:shell` **PASS** including sparkline + backend name + crossings

## Toolchain (Windows)
- **VS Build Tools 2022** installed 2026-08-06 at `C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools` (MSVC 14.44, vcvars64.bat present)
- **Rust** via rustup: stable-x86_64-pc-windows-msvc + wasm32-unknown-unknown (not always on shell PATH — prefix `$env:USERPROFILE\.cargo\bin`)
- **napi:** `pnpm build:napi` after vcvars → `apps/desktop/native/index.win32-x64-msvc.node` (gitignored; rebuild after clean)
```
# one-shot MSVC env + napi (PowerShell)
$env:Path = "$env:USERPROFILE\.cargo\bin;$env:Path"
$vcvars = 'C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat'
cmd /c "`"$vcvars`" && set" | ForEach-Object { if ($_ -match '^([^=]+)=(.*)$') { [Environment]::SetEnvironmentVariable($matches[1], $matches[2], 'Process') } }
npx pnpm@10 build:napi
```

## Electron
```
npx pnpm@10 --filter @psyclone/desktop build
npx pnpm@10 test:shell
npx pnpm@10 --filter @psyclone/desktop dev   # interactive
```

## Scope
- **iPad deferred** until desktop is in good shape (user 2026-08-07)

## Paint + open path (2026-08-07)
- Protocol: stroke cmds + `ResetPaintWorkspace` + `LoadLayerPixels` + `Query::FlattenRgba`
- Core: `PaintWorkspace::{reset, load_layer_rgba, stroke*, flatten_rgba}` — tiled, sparse, 64 MiB/cmd cap
- WASM: base64 encode/decode; submit applies load/reset/stroke
- UI Open: PSD Tier2 ingest → per-layer tiles; PNG → full-canvas Background; status shows tile load counts
- Present: AppShell prefers core FlattenRgba when `coreDocumentHasPixels()`
- Rebuild wasm: `npx wasm-pack build crates/psyclone-wasm --target web --out-dir ../../packages/core-bindings/wasm --out-name psyclone_wasm --dev`

## Scope
- **iPad deferred** until desktop is solid

## Blocked / next
- Document tree + paint workspace fully unified (AddLayer still ack-only on wasm)
- Large PSD chunked upload (currently single-command ≤64 MiB RGBA)
- Sample real PSDs from user would help fidelity / multi-layer verify
- P2-09 GPU adjust in present path; P2-33 .psy zip tile blobs