# Agent memory

## Deploy
- **SSH:** Host `vultr` → deploy@155.138.218.247, key `~/.ssh/strictlynifty` (works)
- **Web app:** pm2 name **`ps`** on `127.0.0.1:3001`, code `/home/deploy/psyclone-web`
- **nginx:** config staged at `/home/deploy/nginx-ps.conf` + `install-ps-nginx.sh` — **needs `sudo /home/deploy/install-ps-nginx.sh` once**
- **DNS:** Cloudflare A `ps` → 155.138.218.247 Proxied — **user action**
- **Do not touch:** nifty pm2, translate nginx, strictlynifty DB

## GPU (this Windows host)
- AMD RX 6400 WebGL2 hardware measured; WebGPU absent in automation
- Electron shell: crossOriginIsolated true, psy:// OK; HUD sparkline incomplete without active frame loop

## Redeploy
```
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
```
