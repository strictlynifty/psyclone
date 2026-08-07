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
- Native `.node` on Windows still looking for linux-x64 artifact (non-fatal; wasm path used)

## Electron
```
npx pnpm@10 --filter @psyclone/desktop build
npx pnpm@10 test:shell
npx pnpm@10 --filter @psyclone/desktop dev   # interactive
```

## Blocked / next
- Wire document pixels through core tiles (not only UI paint surfaces)
- Windows napi native build (currently loads wrong platform artifact)
- iPad / Mac toolchain not on this host
- Full PSD pixel ingest → viewport (structure open works; pixel path deepening)