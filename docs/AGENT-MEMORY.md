# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (MissingFonts wire · exit #1/#6 handoff tools)
**Tip:** *(pending)* · branch `main`
**Contract:** README · _SPINE · CLAUDE.md · mockup/ · task IDs from docs/09 §4

**Operator:** Prefer long autonomous runs. **Cargo free** (SAC Off). Large batches preferred.

---

## Session rule

Never FlattenRgba on pan. **Never bless style goldens from self.**
Undo: paint tiles only — never openDocument/mirrorFromCoreLayers.

---

## Deploy

**https://ps.strictlynifty.xyz** · `github.com/strictlynifty/psyclone` `main`
Deploy: `pnpm build:wasm[:fast]` → `@psyclone/web` build → `node tools/web-deploy.mjs`
pnpm path: `%LOCALAPPDATA%\pnpm\.tools\pnpm\10.28.0\bin\pnpm.CMD`

---

## This batch

| Piece | Status |
|-------|--------|
| **P4-13 MissingFonts** | Dialog LIVE in AppShell; type commit probes ink; Type ▸ Check Missing Fonts… |
| **Display substitute** | `__psyFontReplacements` · original family preserved in typeMeta |
| **Exit #6 tooling** | `tools/font-tofu-host/report-host.mjs` multi-OS JSON handoff |
| **Exit #1 handoff** | `tools/style-fidelity/HANDOFF.md` operator steps |
| **Prior P3** | type chrome · path Subtract · style params · dock depth |

## Tests

missingFontDetect · typeTool · paragraph/type reedit (prior)

## Phase map (honest)

| Phase | Code surface | Product-complete |
|-------|--------------|------------------|
| **3** | Feature residual largely closed | **NO** — external #1/#6/#9 |
| **4** | Progress doc marks DONE (synthetic corpus; PS human gate Manual) | Partial vs real PS |
| **5** | Desktop code DONE; iPad packaging **SCAFFOLD** (needs macOS) | Unmeasured B.1 host |
| **6** | Synthetic CLI/actions DONE; CAF OUT | No public PS corpus |

## Exit honesty (Phase 3 product-complete)

**NO** — remaining blockers are **external only**:
1. **#1** `PSYCLONE_STYLE_GOLDENS` from Photoshop (never self-bless) — see `tools/style-fidelity/HANDOFF.md`
2. **#6** glyph ink proof on **macOS + Linux** (Windows host presence PASS; `report-host.mjs` per OS)
3. **#9** packaged Electron content-process taskkill — `tools/electron-kill-e2e/PACKAGED.md`

Also: Pattern Stamp / Content-Aware = Phase 6 · FreeType outline = ADR-025

## Next unblocked

external **#1/#6/#9** for Phase 3 product-complete; iPad packaging (human/macOS); real PS corpus for Phase 4 gates
