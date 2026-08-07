# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (BG paint under sky + mid-stroke preview + rustybuzz)  
**Tip:** `git log -1` · branch `main`  
**Contract:** README.md · docs/_SPINE.md · CLAUDE.md · task IDs only from docs/09 §4

---

## 1. Deploy

| Public | **https://ps.strictlynifty.xyz** |
| Deploy | `npx pnpm@10 --filter @psyclone/web build` ; `node tools/web-deploy.mjs` |
| Remote | `https://github.com/strictlynifty/psyclone.git` |

---

## 2. Demo document (boot)

| Layer | Content |
|-------|---------|
| **Background** (`L-bg`) | Warm paper `#f0eee8`, **unlocked**, **active by default** |
| **Sky** (`L-sky`) | Blue band in **upper ~40% only**, fully transparent below so BG paint is visible |

Seeded via `coreSeedDemoDocument` on core ready. FG default **`#00cae3`**.

---

## 3. Paint path (lag + visibility)

| Rule | Behaviour |
|------|-----------|
| Mid-stroke | **No FlattenRgba** — basemap snapshot + local dab preview |
| Pointerup | Full FlattenRgba commit |
| Sample flush | 8 ms batch |
| Layer stack | Paint on BG is under Sky; sky must not cover full frame |

---

## 4. Type / rustybuzz (P3-15)

**Admitted 2026-08-07** (operator decision). ADR-025 Tier 1 already lists HarfBuzz-class shaping; `rustybuzz` 0.20 is the pure-Rust port named by the roadmap.

| Piece | Status |
|-------|--------|
| Workspace dep | `rustybuzz = "0.20"` in root Cargo.toml |
| `psyclone-core` | depends on rustybuzz |
| API | `text::shape::{shape_text, shape_frame, shape_stub}` |
| Font faces | Still needed (P3-16) — without blob, stub advances |

---

## 5. Next

1. P3-16 font enumeration + feed real face to rustybuzz  
2. Type tool UI (P3-17) after faces  
3. P2-36 chrome split  
4. Dirty-rect FlattenRgba if mid-stroke core preview needed  

## 6. Verify

```powershell
$env:Path = "C:\Users\CW\.cargo\bin;$env:Path"
cargo test -p psyclone-core --lib text::
npx pnpm@10 --filter @psyclone/ui test
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
git push origin main
```
