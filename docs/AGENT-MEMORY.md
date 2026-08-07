# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (Layer 1 on top + present epoch + no solid-sky fallback)  
**Tip:** `git log -1` · branch `main`  
**Contract:** README.md · docs/_SPINE.md · CLAUDE.md · task IDs only from docs/09 §4

---

## 1. Deploy

| Public | **https://ps.strictlynifty.xyz** |
| Deploy | web build + `node tools/web-deploy.mjs` |
| Remote | `https://github.com/strictlynifty/psyclone.git` |

**Boot:** status shows “Seeding demo…” then “Ready · paint on Layer 1…”. **No long wait** after that — if you still see black/blue only, hard-refresh once after deploy.

---

## 2. Demo stack (bottom → top)

| Layer | Role |
|-------|------|
| **Background** | Paper fill — underpaint (under Sky) |
| **Sky** | Soft blue **upper ~30%**, alpha ≤100, transparent below |
| **Layer 1** | Empty, **active by default** — paint here to always see strokes |

Painting on Background only shows under Sky where Sky is transparent (lower canvas) or if you **hide Sky** (eye icon).

---

## 3. Paint present rules

| Rule | Behaviour |
|------|-----------|
| Mid-stroke | Basemap + local dab preview; **no FlattenRgba** |
| `invalidatePresent()` | On pointerdown — drops in-flight FlattenRgba (stops solid-blue flash) |
| Commit | EndStroke → FlattenRgba; **chained** so next basemap is not half-done |
| Local fallback | **Never** solid-fills non-BG layers (solid Sky was the blue ghost) |
| Ghost strokes | Were local surfaces / stale basemaps / late FlattenRgba — cleared on seed |

---

## 4. Type / rustybuzz

Admitted (`rustybuzz` 0.20). `text::shape`. Next: P3-16 font faces.

---

## 5. Next

1. P3-16 font enumeration  
2. Dirty-rect core preview (optional)  
3. P2-36 chrome split  
4. Layer thumbs refresh after every stroke (revision bump already)

## 6. Verify

```powershell
npx pnpm@10 --filter @psyclone/ui test
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
git push origin main
```
