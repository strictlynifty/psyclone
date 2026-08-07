# Web deploy — ps.strictlynifty.xyz

## Status (2026-08-07)

| Piece | Status |
|---|---|
| App code | `/home/deploy/psyclone-web` (static Vite build + `server.mjs`) |
| pm2 | **`ps` online**, `127.0.0.1:3001` |
| nginx site | **Needs one sudo** (deploy user has no passwordless sudo) |
| Cloudflare DNS `ps` A | **Needs you** in CF dashboard (or API token) |
| Existing nifty/translate | Untouched |

## Finish nginx (on the VPS, as deploy)

```bash
ssh vultr
sudo /home/deploy/install-ps-nginx.sh
# or:
# sudo cp /home/deploy/nginx-ps.conf /etc/nginx/sites-available/ps
# sudo ln -sfn /etc/nginx/sites-available/ps /etc/nginx/sites-enabled/ps
# sudo nginx -t && sudo systemctl reload nginx
```

## Cloudflare DNS

Add A record:
- Name: `ps`
- Content: `155.138.218.247`
- Proxy: Proxied (orange cloud)

Then open https://ps.strictlynifty.xyz

## Redeploy loop

From monorepo (Windows or CI):

```bash
npx pnpm@10 --filter @psyclone/web build
# pack + scp as tools/web-deploy.mjs or manual tar
ssh vultr 'cd /home/deploy/psyclone-web && tar -xf ~/psyclone-web-deploy.tar && pm2 reload ps'
```

## Notes

- VPS has **no GPU** — browser will use software WebGL / CPU compositor.
- COOP/COEP set on node server (and nginx once installed) for `crossOriginIsolated`.
- No Postgres for this app (static + wasm).
