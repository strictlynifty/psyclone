# Phase 1 progress â€” agent handoff

> **Purpose:** Survive context-window condensation. An agent (or human) opening a cold
> session should be able to resume Phase 1 from this file plus `CLAUDE.md` and
> `docs/_SPINE.md`, without re-deriving history from chat.
>
> **Authority:** Task IDs and acceptance criteria still live in `09` Â§4. This file only
> records *what landed*, *what was decided*, and *what is next*. If this file and `09`
> disagree about *what the task is*, `09` wins. If they disagree about *whether it
> shipped*, this file and `CHANGELOG.md` win when they cite a commit/path/test.

**Last updated:** 2026-08-07 (P1-03 landed)  
**Remote:** https://github.com/strictlynifty/psyclone.git Â· branch `main`  
**Critical path (`09` Â§3.1):** tile store (P1-01â€¦04) â†’ document tree (P1-07/08) â†’
`buildElements` (P1-15) â†’ clipping (P1-16) â†’ conformance (P1-33)

---

## 1. How to resume (paste-ready)

```
Read CLAUDE.md, docs/_SPINE.md (incl. A1â€“A7), docs/PHASE1-PROGRESS.md (this file),
then the next task's Doc ref from 09 Â§4. Do not mint task IDs.
P1-01…P1-03 are DONE. Next: P1-04 (TileCache LRU + hard byte ceiling).
tile-store critical path (P1-04 needs P1-02 which is done; P1-03 only needs P1-01).
Oracle for any blend work: crates/psyclone-testkit â€” never self-bless.
tileSize is per-store; bare 128 outside DEFAULT_TILE_SIZE fails lint:arch.
unwrap() outside tests is a CI failure. React never touches pixels.
```

Gates before finishing a task:

```bash
pnpm typecheck && pnpm lint && pnpm test && pnpm test:rust
```

(On Windows: MSVC Build Tools on PATH; `pnpm.cmd` if execution policy blocks `pnpm.ps1`.)

---

## 2. Environment notes (this machine)

| Item | Status |
|---|---|
| Node | 24.x (`.nvmrc`) |
| Rust | 1.95.0 via `rust-toolchain.toml` + `wasm32-unknown-unknown` |
| MSVC | VS 2022 Build Tools (`vcvars64.bat`) â€” required for `link.exe` |
| pnpm | user-local (`%USERPROFILE%\.local\npm\pnpm.cmd`) if global corepack fails |
| cargo-nextest | installed; `pnpm test:rust` uses it |
| GitHub | `origin` â†’ `strictlynifty/psyclone` |

Packaging zips (`psyclone-repo.zip`, `psyclone-scaffold.zip`, `mockup.zip`) are
**gitignored** â€” the tree is the source of truth.

---

## 3. Phase 1 status board

| ID | Status | Notes |
|---|---|---|
| **P1-01** | **DONE** | `tiles/mod.rs` + `tiles/store.rs`. Sparsity, Solid, read, try_compact, exact_bounds. |
| **P1-02** | **DONE** | `tiles/cow.rs`. Snapshot (Solid-aware) + restore; proptest green. |
| **P1-03** | **DONE** | `tiles/mip.rs`. Lazy gen, invalidate-up, select_level, ensure_mip. |
| **P1-04** | **NEXT** | `tiles/cache.rs` â€” LRU + hard byte ceiling. Depends P1-02. |
| P1-05 | blocked on P1-04 | ScratchStore |
| P1-06 | unblocked | FixedBuffer â€” not critical path |
| P1-07 | unblocked | Document tree |
| â€¦ | | Full table: `09` Â§4 P1-01â€¦P1-39 |

### P1-01 decisions (stable)

1. Types/`DEFAULT_TILE_SIZE` in `mod.rs`; `TileStore` in `store.rs`.
2. Absent `read` â†’ construction-time `default_data`, no index insert.
3. `Paged` â†’ `ScratchFailure` until P1-05.
4. `arch-check` scans all `tiles/*.rs` for bare `128`.

### P1-02 decisions (stable)

1. **Deliverable** `cow.rs` owns `TileSnapshot` + `snapshot`/`restore` impls.
2. **Solid in snapshot:** materialise to `Arc` for the map only; live store stays Solid.
3. **Restore:** drop tiles not in snap; update only differing `Arc`s; state â†’ `Resident`.
4. **Identity check:** wrong `store` id or `tile_size` â†’ `InvalidDocument`.
5. **COW point** remains solely `Arc::make_mut` inside `write` (`store.rs`).

---

## 4. Oracle and non-negotiables

- **Blend math:** `crates/psyclone-testkit` â€” never self-bless, never edit oracle.
- **Spine A1 / C5 / Rule 2 / ADR-021â€“027** as in `CLAUDE.md`.

---

## 5. Session log

| Date | Work | Result |
|---|---|---|
| 2026-08-06 | Extract monorepo; **P1-01**; git remote + initial push | Gates green |
| 2026-08-06/07 | Handoff file; **P1-02** cow.rs | Pushed 23619d |
| 2026-08-07 | **P1-03** mip.rs | Lazy pyramid + level selection; see CHANGELOG |

---


## 6. Next agent checklist for P1-04

**TASK:** P1-04 — `TileCache` LRU, hard byte ceiling, pinning, resident/logical accounting  
**Deliverable:** `crates/psyclone-core/src/tiles/cache.rs`  
**Spec:** `04` §5.5, Spine C3, `08` §B.4.3  
**Depends on:** P1-02 (done)

Must land:

1. Hard byte ceiling; exhaustion → `PsyErrorCode::BudgetExceeded` (**never panic**).
2. `resident` vs `logical` accounting (shared tiles counted once for resident).
3. Pinning for open leases / dirty uncommitted tiles / viewport set (as spec allows).
4. HUD stats surface (fields for P0-31 HUD).
5. proptest: cache never exceeds ceiling; pin protects from eviction.

Then: CHANGELOG, update this file, four gates, commit.

**After P1-04:** P1-05 ScratchStore (C4).

---
## 7. Open escalations

None live.