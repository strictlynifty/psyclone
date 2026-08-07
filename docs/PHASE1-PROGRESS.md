# Phase 1 progress — agent handoff

> **Purpose:** Survive context-window condensation. An agent (or human) opening a cold
> session should be able to resume Phase 1 from this file plus `CLAUDE.md` and
> `docs/_SPINE.md`, without re-deriving history from chat.
>
> **Authority:** Task IDs and acceptance criteria still live in `09` §4. This file only
> records *what landed*, *what was decided*, and *what is next*. If this file and `09`
> disagree about *what the task is*, `09` wins. If they disagree about *whether it
> shipped*, this file and `CHANGELOG.md` win when they cite a commit/path/test.

**Last updated:** 2026-08-07  
**Remote:** https://github.com/strictlynifty/psyclone.git · branch `main`  
**Critical path (`09` §3.1):** tile store (P1-01…04) → document tree (P1-07/08) →
`buildElements` (P1-15) → clipping (P1-16) → conformance (P1-33)

---

## 1. How to resume (paste-ready)

```
Read CLAUDE.md, docs/_SPINE.md (incl. A1–A7), docs/PHASE1-PROGRESS.md (this file),
then the next task's Doc ref from 09 §4. Do not mint task IDs.
P1-01 and P1-02 are DONE. Next: P1-03 (MipPyramid) — lowest unblocked on the
tile-store critical path (P1-04 needs P1-02 which is done; P1-03 only needs P1-01).
Oracle for any blend work: crates/psyclone-testkit — never self-bless.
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
| MSVC | VS 2022 Build Tools (`vcvars64.bat`) — required for `link.exe` |
| pnpm | user-local (`%USERPROFILE%\.local\npm\pnpm.cmd`) if global corepack fails |
| cargo-nextest | installed; `pnpm test:rust` uses it |
| GitHub | `origin` → `strictlynifty/psyclone` |

Packaging zips (`psyclone-repo.zip`, `psyclone-scaffold.zip`, `mockup.zip`) are
**gitignored** — the tree is the source of truth.

---

## 3. Phase 1 status board

| ID | Status | Notes |
|---|---|---|
| **P1-01** | **DONE** | `tiles/mod.rs` + `tiles/store.rs`. Sparsity, Solid, read, try_compact, exact_bounds. |
| **P1-02** | **DONE** | `tiles/cow.rs`. Snapshot (Solid-aware) + restore; proptest green. |
| **P1-03** | **NEXT** | `tiles/mip.rs` — lazy mip pyramid, invalidation, level selection. Spec: Spine C2, `05` §8.5. |
| P1-04 | unblocked | `tiles/cache.rs` — LRU + hard byte ceiling. Depends P1-02. |
| P1-05 | blocked on P1-04 | ScratchStore |
| P1-06 | unblocked | FixedBuffer — not critical path |
| P1-07 | unblocked | Document tree |
| … | | Full table: `09` §4 P1-01…P1-39 |

### P1-01 decisions (stable)

1. Types/`DEFAULT_TILE_SIZE` in `mod.rs`; `TileStore` in `store.rs`.
2. Absent `read` → construction-time `default_data`, no index insert.
3. `Paged` → `ScratchFailure` until P1-05.
4. `arch-check` scans all `tiles/*.rs` for bare `128`.

### P1-02 decisions (stable)

1. **Deliverable** `cow.rs` owns `TileSnapshot` + `snapshot`/`restore` impls.
2. **Solid in snapshot:** materialise to `Arc` for the map only; live store stays Solid.
3. **Restore:** drop tiles not in snap; update only differing `Arc`s; state → `Resident`.
4. **Identity check:** wrong `store` id or `tile_size` → `InvalidDocument`.
5. **COW point** remains solely `Arc::make_mut` inside `write` (`store.rs`).

---

## 4. Oracle and non-negotiables

- **Blend math:** `crates/psyclone-testkit` — never self-bless, never edit oracle.
- **Spine A1 / C5 / Rule 2 / ADR-021–027** as in `CLAUDE.md`.

---

## 5. Session log

| Date | Work | Result |
|---|---|---|
| 2026-08-06 | Extract monorepo; **P1-01**; git remote + initial push | Gates green |
| 2026-08-06/07 | Handoff file; **P1-02** cow.rs | Unit + proptest green; push with this commit |

---

## 6. Next agent checklist for P1-03

**TASK:** P1-03 — `MipPyramid` lazy generation, invalidation, level selection API  
**Deliverable:** `crates/psyclone-core/src/tiles/mip.rs`  
**Spec:** Spine C2, `05` §8.5; also `04` §5.4  
**Depends on:** P1-01 (done)

Must land (read the specs first):

1. Per-store pyramid; level 0 is the base store; higher levels lazy.
2. `write` invalidates ancestors (`invalidate_above`) — hook already noted in `store.rs`.
3. Level selection API for zoomed-out compositing / thumbnails.
4. proptest: invalidation reaches root; generation only on demand.
5. Never hard-code tile size 128 — read from store.

Then: CHANGELOG, update this file §3+§5, four gates, commit.

**After P1-03:** P1-04 (`TileCache`) is the next critical-path memory piece (`13` §4 session 4).

---

## 7. Open escalations

None live.