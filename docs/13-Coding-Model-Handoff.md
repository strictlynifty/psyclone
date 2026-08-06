# 13 — Coding-Model Handoff

> **Owns:** the procedure for pointing a coding model (Claude Code) at this repository for the first time — what exists, what to hand it, the literal prompts to paste, the session order, and the full disclosure list of what is unproven.
> **Must not duplicate:** the agent contract (`../CLAUDE.md`), the session loop and prompt templates (`11`), the task IDs and acceptance criteria (`09` §4), the normative constraints (`_SPINE.md`).
> **Companion:** [`../START-HERE.md`](../START-HERE.md) is the 109-line human-facing version of this document. This is the reference; that is the door.

This document exists because there is a gap between *"the specification is finished"* and *"a model is producing correct code against it."* Everything below is measured against the repository as it stands on **2026-08-06**, not against the plan.

---

## 1. What exists right now

### 1.1 The inventory, measured

| Artifact | Extent | State |
|---|---:|---|
| `docs/` — 15 numbered specs (`00`–`14`) + `README.md` + `_SPINE.md` | **20,928 lines** across 17 files | Complete. `_SPINE.md` is normative; the rest conform or are defects |
| `research/R1`–`R7` | **4,989 lines** across 7 files | Primary-source corpus with `[UNVERIFIED]` / `[INFERRED]` markers intact |
| `docs/12-Design-System.md` | **807 lines** | Palette, ramps, semantic tokens, the executable two-theme × four-rung contrast audit (§2.4, §2.4.1, §2.7), type scale, spacing, icons, motion, the token pipeline. Grew from 582 by the contrast re-run and the 2026-08-06 architect rulings |
| `mockup/psyclone-mockup.html` | 2,565 lines, self-contained | **The reference shell.** Interactive app-shell blueprint of `02`'s full layout — title/menu bar, tab strip, options bar, tool bar, rulers, canvas, both dock columns, status bar — with a **spec-overlay mode** (`F1`) that dimension-lines and token-labels ten regions |
| `mockup/psyclone-components.html` | 2,968 lines, self-contained | **The token and component gallery.** Primitive ramps, semantic tokens per theme × brightness rung, density tiers, typography, `12` §7's component-state matrix, and a **live contrast matrix left failing where it fails** — the evidence for `12` §2.4 findings 7–10 |
| `mockup/psyclone-skin-precision.html` | 2,825 lines, self-contained | **Skin variant "Precision".** A *sibling* of `psyclone-mockup.html`, not a rewrite: identical shell structure, identical interaction JS, identical icon sprite — only the CSS custom-property values and the Layers-panel row template differ. It exists so a model can diff the two files and see exactly what is **skin** versus what is **structure** |
| `mockup/psyclone-skin-studio.html` | 1,769 lines, self-contained | **Skin variant "Studio" — panel showcase.** Rounded floating panel cards, a two-tab Properties/Layer header with an underline indicator, collapsible chevron sections, a two-column labelled field grid, slider+field combos, and the Layers panel's icon toolbar and filter bar — a visual restyle of `02` §4's panels on `12`'s tokens (including the corrected `danger` `#FF7571`), with every deliberate departure named on the page rather than taken silently |
| `mockup/*.png` | 24 screenshots | Shell default/legend/menu/spec-overlay, light and dark component sheets, Precision default and spec-overlay, seven Studio captures (density, brightness rungs, docked, spec overlay), the two scaffold proofs, and — added 2026-08-06 — **`dev-launch.png`** and **`packaged-launch.png`**: the real Electron shell, native menu bar, Rust version string and perf HUD, captured off the X root window because a renderer screenshot cannot contain an OS widget |
| Rust workspace | **16,326 lines** of `.rs` across 59 files in the 8 crates under `crates/` (9 Cargo members — `tools/gen-golden` adds 201). Biggest first: `psyclone-testkit` 6,192 · `psyclone-protocol` 5,045 · `psyclone-core` 2,817 · `psyclone-bench` 938 · `psyclone-wasm` 707 · `psyclone-uniffi` 340 · `psyclone-napi` 253 · `psyclone-psd` 34 | Phase 0 scaffold **plus** the compositing oracle and the instrumentation, which is why the testkit is the largest crate and `psyclone-core` is not. Unchanged by P0-31 — the HUD is a consumer, and it is all TypeScript |
| TypeScript workspace | **11,132 lines** of `.ts`/`.tsx` across 97 files in 8 packages + `apps/desktop`, of which **1,284 are generated** (`packages/shared-types/src/generated/`, emitted by `pnpm codegen:types` and never hand-edited) — **9,848 hand-written**. Excludes `dist/`, `out/` and the two gitignored build outputs (`packages/core-bindings/wasm/`, `apps/desktop/native/`) | Phase 0 scaffold. Grew from 9,677 when **P0-31**'s HUD and its tests landed; an earlier pass of this table said *1,411 generated*, which was wrong and inconsistent with its own hand-written figure |
| `CLAUDE.md` | 204 lines | The agent contract, loaded automatically by Claude Code |
| `CHANGELOG.md` | 927 lines | What landed, what was escalated, what is a declared deviation |

### 1.2 What is proven

Every one of these was re-run against the working tree on 2026-08-06 and passed:

```
pnpm typecheck                    exit 0
pnpm lint                         exit 0   (eslint + dependency-cruiser + clippy -D warnings + arch-check)
cargo fmt --all --check           exit 0
pnpm test:unit                    125 passed, 11 files
cargo nextest run --workspace     227 passed, 21 binaries
pnpm test:golden                  34 passed  (15 blend_conformance · 8 golden_harness · 11 prop_blend)
pnpm build                        exit 0
pnpm build:headless               exit 0
pnpm test:headless                exit 0
pnpm test:slice                   15/15 checks green
pnpm package                      AppImage 119.3 MB · deb 94.0 MB · rpm 84.1 MB
xvfb-run -a pnpm test:shell       31/31 checks green   (built out/ tree)
xvfb-run -a pnpm test:shell -- --packaged
                                  23/23 checks green   (release/linux-unpacked/psyclone)
```

Also proven, per `CHANGELOG.md` and the artifacts in the tree:

- **The vertical slice runs.** `tests/e2e/verify-vertical-slice.mjs` serves the built renderer with COOP/COEP in headless Chromium; React mounts, a Rust→WASM→worker→renderer round trip returns `core 0.1.0 (wasm32-unknown-unknown)`, `crossOriginIsolated === true`, and `reloadCore()` respawns the worker without remounting the React tree. Screenshot: `mockup/scaffold-proof.png`.
- **The Electron shell runs, in both the built tree and the packaged artefact.** `pnpm test:shell` drives a real main process: one `BaseWindow`, zero `BrowserWindow` (ADR-005), one `WebContentsView`, a live `Menu.getApplicationMenu()` with all nine top-level menus and 24 items disabled because there is no document, the renderer served over the **real `psy://` scheme** with `crossOriginIsolated === true` and a `SharedArrayBuffer` that really allocates, the Rust banner in React over the worker topology, and the perf HUD opening on `Ctrl+Alt+P` with a painted sparkline. `-- --packaged` repeats the renderer half against `release/linux-unpacked/psyclone`. Screenshots: `mockup/dev-launch.png`, `mockup/packaged-launch.png`.
- **The compositing oracle exists and is exercised.** `crates/psyclone-testkit/src/blend/` is the scalar reference implementation of `05` §2; `tests/fixtures/blend-vectors.json` carries **455 scalar expectations**, and `blend_conformance` runs **419 comparisons** across `[Table, ScalarRef]` at `10` §4.3's `EPS_TABLE = 5×10⁻⁷`. It has **no `psyclone-core` dependency**, and `pnpm lint:arch` asserts the sibling independence rule structurally.
- **The WASM budget holds.** 213,835 bytes raw / **88.8 KiB gzipped** against `03` §13.2's 4 MB gzipped budget — 2.1% of it. The baseline moved from 69.2 KiB when the instrumentation cluster landed; the reason is recorded in `bench/wasm-size.json` per `10` §10.3, and the residual cold-start question is **OQ-08-15**.
- **The architecture gates actually fail on violation** — verified by deliberate breakage, not by inspection: a cross-package import (re-verified 2026-08-06 by appending `import * as React` to `packages/core-bindings/src/CoreHandle.ts` and watching `no-restricted-imports` name Spine Rule 2), a bare `128` in the tile store outside `DEFAULT_TILE_SIZE`, a seeded 25 % perf regression (WARN then FAIL naming the metric and `+25.0%`, `10` §10.2 mechanism 6), and a golden mismatch producing a triptych.
- **The memory-epoch guard works.** `03` §6.5's three parts are implemented and `10` §8.2's regression test forces a `memory.grow()` while a `TileView` is live; the view throws `MemoryEpochStale` instead of returning a detached buffer.

> **Two corrections to earlier reporting.** (1) Handoff notes circulating alongside this repo have quoted *"77 Rust tests"*, then *"60"*, then *"168"*. The measured figure today is **227** across 21 binaries, with **125** Vitest tests across 11 files — the Vitest figure was 111/10 until **P0-31**'s HUD tests landed. Re-run the commands rather than quoting any of them. (2) Earlier passes of this document said Electron *cannot be launched in a container*. It can — `xvfb-run … --no-sandbox` starts Electron 44.0.0-alpha.9 here — and doing so exposed a real defect that "unverifiable" had been hiding, which is now fixed. See §1.3 and §6.1.

### 1.3 The true per-ID Phase 0 status — every item has code, and the phase is complete

`09` §4's Phase 0 table has **31** items, P0-01…P0-31. **Every one of them has an implementation, and none is a `todo!()` stub** — the only `todo!()` macros in the workspace are three in `crates/psyclone-core/src/tiles/mod.rs`, and each names `04` §5.2 and **P1-01** as its owner.

**P0-31 is new, minted by the architect on 2026-08-06.** It is the perf HUD, the deliverable exit criterion 10 required and no row owned. It is not a renumbering of anything and it is not an agent's invention — see `09` §4's note under the work-breakdown table for why the gap existed and how it was closed. Anything you read that says "thirty items" predates it.

| Status | Items | What the marker claims |
|---|---|---|
| **✅ landed and exercised** | **all 31**, P0-01…P0-31 | Something in the tree runs it: a test, a bench, a lint gate, or a command that was executed and whose output is quoted in `09` §4's Phase 0 status block. **Not** "verified on target hardware" — four of them have unverified halves, listed below. |
| **⚠️ landed, never executed** | *(none)* | P0-08, P0-09 and P0-10 carried this marker until 2026-08-06, when the main-process defect in §6.1 was fixed and `pnpm test:shell` ran the shell, the `psy://` protocol and the live `Menu` for the first time. |

**The four items with an unverified half.** Landed 2026-08-06. Do not read ✅ as "proven on the target".

| Item | What was verified, and by what | What no container could verify |
|---|---|---|
| **P0-13** | The `.node` builds on Linux x64 and `tools/release/smoke-napi.mjs` loaded it in Node: `NativeCaps`, the `byteLen`/`fill(dest)` pair, a short buffer refused rather than truncated, and **ADR-021 rule 1 containment observed live** — a deliberate Rust panic came back as a structured error with the process intact. **`utilityProcess.fork()` and `NativeAddonHost`'s IPC correlation now run too** — both the dev and the packaged shell log `native addon ready: 0.1.0 (core 0.1.0, native-linux, panic containment on)` from the forked child. | Five of six napi targets (**OQ-09-12**) — needs Windows and macOS runners. |
| **P0-14** | `bash tools/release/build-xcframework.sh --check` — compiles, 8 ABI tests, and the hand-written `include/psyclone.h` asserted against the crate's `#[unsafe(no_mangle)]` exports (*"7 symbols agree"*). The check was **proven to fail** on a deliberately drifted header before it was trusted. | `xcodebuild -create-xcframework`, the two iOS slices, and Swift importing the modulemap. Needs macOS. |
| **P0-25** | Ran in headless Chromium; two configurations recorded in `docs/adr/ADR-004-appendix.md`. 11 Vitest cases cover the degradation path — the probe returns a well-formed "no GPU" instead of throwing. | **WebGPU, entirely.** `navigator.gpu` is undefined under every flag tried, so that column is the absence path. Both rows are ANGLE-over-SwiftShader. **OQ-08-03 and OQ-08-13 stay open.** |
| **P0-27** | AppImage, deb and rpm **really built** — re-measured 2026-08-06 at 119.3 / 94.0 / 84.1 MB. Config validation is a stage-0 gate, 17 checks, and it found six real defects when it was written. **And the Linux artefact launches** — `pnpm test:shell -- --packaged` drives `release/linux-unpacked/psyclone`, 23/23 green, `crossOriginIsolated === true` under `psy://`. | NSIS needs `wine`; DMG needs macOS `sips`/`hdiutil`. Every artefact carries Electron's default icon (**OQ-09-11**). |

**P0-26 shipped the fallback, on purpose.** `reloadCore()` is reload-and-reopen, not a state-preserving swap, because `03` §13.1 defines the preserving path as "through the same `.psy` writer used for autosave" and `.psy` is Phase 4. OQ-03-08 and `09` §4's risk table both sanctioned this in advance. `CoreStateSerializer` is the seam Phase 4 fills; read `ReloadReport.mode` rather than assuming. `pnpm test:slice` proves it end to end, which a browser can do as well as Electron could.

The empty directories are deliberate: `03` §3.2's tree exists in full, each leaf carrying a `README.md` naming what belongs there. An empty `packages/ui/src/panels/` is a placed shelf, not an oversight.

**What remains open, and what it costs.** Of `09` §4's 14 Phase 0 exit criteria, **12 pass and 2 cannot be decided without a machine this repository does not have.** The full command-by-command table is `09` §4's **Phase 0 status** block — read it there rather than trusting this summary — but the shape is:

- **Two need runners, not work.** Windows for NSIS and the remaining napi targets; macOS for the DMG and `pnpm build:xcframework`. `.github/workflows/ci.yml` already declares `windows-latest` and `macos-14` jobs for both. **They are still `UNVERIFIABLE`, not `PASS`** — closing the three failures did not acquire a runner.
- **Three criteria carry a partial residue inside a PASS**, and their rows say so: criterion 1's cross-target build, criterion 2's Windows/macOS installers, and criterion 4's end-to-end boundary figure, which needs a pinned reference laptop rather than a shared cloud VM (`10` §10.2).
- **WebGPU has still never executed here.** `navigator.gpu` is undefined under every flag; the HUD says `CPU compositor (no GPU backend available)` and means it. **OQ-08-03** and **OQ-08-13** stay open, and every ADR-004 number recorded so far is a property of ANGLE-over-SwiftShader.

**Consequence for sequencing. Phase 1 starts now, at P1-01.** Nothing on `09` §3.1's critical path — tile store → document tree → `buildElements` → clipping → conformance — touches Electron, the GPU or a packaged artefact. It rests on P0-04, P0-03/P0-30, P0-21, **P0-22's oracle**, P0-17…P0-20 and P0-29, all of which are green and all of which are provable with `pnpm test:headless`, no browser present. The shell track (P1-09/P1-10/P1-22) is **no longer blocked** — the shell launches, so a viewport can now be demonstrated in the product and not only in headless Chromium. One hand-over note: `createPerfHud`'s `driveFrameRing` option must be turned off the day P1-22's present pipeline starts writing P0-17's ring, or the two will fight over it.

---

## 2. The three artifacts a coding model needs, and how they relate

| Artifact | Answers | Authority |
|---|---|---|
| `docs/` (`_SPINE.md` + `00`–`14`) | **What to build**, and what "correct" means | `_SPINE.md` is normative; each numbered doc owns its register entry in Spine §8 (which enumerates `00`–`10` and `12`–`14`; `11` is in Spine §10's extended register) |
| `CLAUDE.md` | **How to behave** — read order, decide-vs-escalate, traps, definition of done | Loaded automatically by Claude Code from the repo root |
| `mockup/*.html` | **What it looks like**, at pixel precision | Illustrative, not normative — `02` and `12` win any conflict |

They are not interchangeable. The docs describe a Layers panel in prose; the mockup *is* one, at 1920×1080, with real tokens. Prose is authoritative and slow; the mockup is fast and approximate. Read the doc for the rule, open the mockup for the measurement.

### 2.1 The mockup's spec-overlay mode — use it, do not infer from prose

`mockup/psyclone-mockup.html` opens by double-click. No server, no CDN, no storage. **Press `F1` or `?`** (or click the ruler icon in the title bar) and every annotated region gets a dashed outline, horizontal and vertical dimension lines with arrowheads, and a badge carrying four fields:

```
<region name>                    e.g.  Right dock — column 0
<doc-02 section reference>       e.g.  02 §2.3 / §3.1 — Dock column
<pixel dimensions>               e.g.  280×744px   (or "(measured)" when live-computed)
tokens: <design-token names>     e.g.  tokens: --bg-panel, --border-subtle
```

Ten regions are annotated today: title + menu bar, document tab strip, options bar, left toolbar, horizontal and vertical rulers, canvas viewport, both right-dock columns, and the status bar. The badges are shelf-packed to avoid collisions and draw leader lines back to their region when they move.

The other interactions the mockup supports are listed behind the `?` button, bottom-right. `mockup/psyclone-components.html` is the second file: primitive ramps, semantic tokens per theme × brightness, density tiers, typography, the component-state matrix from `12` §7 — and a **live contrast matrix that is left failing where it fails**. Those red cells are not noise: they are the *evidence* for `12` §2.4 findings 7–10, which this mockup produced. **The mockup still carries the pre-correction light-theme values** (e.g. `--accent: var(--cyan-700)`, which measures 1.70:1 against `bg-app` @ Light), so it is now behind `12` §2.4/§2.4.1 rather than ahead of it. Do not "fix" a red cell to make the matrix green; port the corrected values from `12` when `packages/tokens` is written, and let the runner in `12` §2.7 be the thing that goes green.

**Tell the model to open the mockup.** Reading `280px` off a dimension line beats deriving it from three sentences of `02` §2.3, and it is one of the few places in this repo where a picture is genuinely cheaper than the text.

### 2.2 The other two mockups — the skin variants

There are **four** HTML mockups, not two, and the last two exist to make one point that prose makes badly:

| File | What it demonstrates |
|---|---|
| `mockup/psyclone-skin-precision.html` | **Skin is separable from structure.** A sibling of `psyclone-mockup.html` with the same shell regions, the same interaction JS and the same icon `<symbol>` sprite; only the CSS custom-property values and the Layers-panel row template change. Diff it against `psyclone-mockup.html` and the diff *is* the definition of "skin". Its visual direction is adapted from a third-party concept render for **aesthetic only** — no Adobe/Photoshop branding, per `12` §1.1/§9 — and each departure is marked inline with a `/* PRECISION: */` comment. It also carries the spec-overlay mode |
| `mockup/psyclone-skin-studio.html` | **What `02` §4's panels look like restyled without changing their information architecture.** Rounded floating panel cards, a two-tab *Properties \| Layer* header with an underline indicator, collapsible chevron sections, a two-column labelled field grid, slider+field combos, and the Layers panel's top icon toolbar plus bottom filter bar. Every token is `12`'s, including the corrected `danger` `#FF7571` (`12` §2.4 finding 11), and every deliberate departure from `02`/`12` is named on the page under "Skin conformance notes" rather than taken silently |

Both are **illustrative, not normative**, on exactly the same terms as the other two: where a mockup and `02` or `12` disagree, the doc wins and the mockup is the bug — and the discrepancy is worth reporting, because a divergence usually means the doc is ambiguous.

---

## 3. The copy-paste starting prompts

Six prompts. Each is complete — paste it as the first message of a Claude Code session in this repository. `CLAUDE.md` loads automatically, so none of them re-state it; they all assume it.

Where a prompt needs a value you must supply, it is written as `<LIKE THIS>` and a filled example follows immediately.

> **Which prompt to use, as of 2026-08-06.** **A** for the first session ever, then **B** for the second. Phase 0's remaining work is one escalation, one unowned deliverable and two CI runners (§1.3) — none of it is on Phase 1's critical path, so **Prompt B is now the primary prompt**, not a later one. Sessions 2–6 used to be Phase 0 items; they are all closed. §4's table is the current sequence.

### Prompt A — Orientation (the first session, ever)

```
This is your first session in the Psyclone repository. Do not write any feature code
this session. Your output is a report, not a diff.

READ, IN THIS ORDER, IN FULL:
  1. CLAUDE.md                       (204 lines — the contract; already in your context)
  2. docs/_SPINE.md                  (332 lines — normative; including §2a A1–A7 and §9's ADR index)
  3. docs/README.md                  (the doc index and the 181-entry open-questions register)
  4. docs/13-Coding-Model-Handoff.md (this document — §1.3 especially: every Phase 0 item
     has code, three of them have never executed, and Phase 1 starts anyway)
  5. docs/11-Coding-Agent-Playbook.md §1 (the session loop) and §5 (context budgeting)
  6. docs/09-Implementation-Roadmap.md §2 (phase overview), §3.1 (the critical path),
     §4 Phase 0's work-breakdown table, its exit criteria AND its "Phase 0 status" block,
     and §4 Phase 1's work-breakdown table
  7. CHANGELOG.md                    (what landed, what is escalated, what deviates)

THEN VERIFY THE BUILD. Run each, and report the actual output:
    pnpm install
    pnpm typecheck
    pnpm lint
    pnpm test:unit
    pnpm test:rust
    pnpm test:golden
  If any fails, stop and report the failure verbatim before doing anything else.
  Do not fix it silently.

THEN OPEN mockup/psyclone-mockup.html and press F1 to see the spec overlay. Note the
  ten annotated regions and their doc-02 section references.

THEN REPORT, in this shape:
  ARCHITECTURE IN YOUR OWN WORDS: 10–15 sentences. What owns pixels, what owns none,
    where the boundary is, why the tile store is tiled, why blending is gamma-encoded.
  THE NON-NEGOTIABLES: list C1–C8 and A1–A7 and, for each, one sentence on what code
    would violate it.
  BUILD STATUS: the command output above, verbatim.
  WHAT PHASE 0 ACTUALLY DELIVERED vs what 09 §4's table promises: a per-ID table for all
    thirty-one rows P0-01…P0-31 with DONE / PARTIAL / NOT STARTED and the evidence (a
    path, a line count, a test name). Do not trust this document's §1.3 or 09 §4's ✅
    markers — re-derive both from the tree and say where you differ. Then read 09 §4's
    "Phase 0 status" block and say, per criterion, whether you agree with its verdict:
    twelve PASS and two UNVERIFIABLE is a claim, and it is one you can check.
  THE ESCALATIONS: all three in CHANGELOG.md's "Escalated" section, restated — all three
    were ANSWERED on 2026-08-06 (ADR-027, ADR-028, and the electron-vite externalisation
    ruling). Say what each decided and whether anything about them still blocks the next
    task. There is no live escalation; if you believe you have found one, that is a
    finding worth reporting.
  QUESTIONS: anything the docs left you genuinely unable to proceed on.

DONE WHEN: the report exists, every command's real output is quoted, and your per-ID
table covers all thirty-one Phase 0 rows. You have written zero lines of feature code.
The next session is Prompt B, at P1-01 — do not begin it here.
```

### Prompt B — Begin Phase 1 · **the primary prompt**

This is the second session and every session after it until Phase 1 is done. **Phase 0's preconditions for Phase 1 are met** — the frame-timing harness (P0-17…P0-20), the golden-image harness (P0-21) and, decisively, **the compositing oracle (P0-22)** all exist and are green, which is exactly what `08` §B warns must not be missing when Phase 1 starts. What is still open in Phase 0 (§1.3) is off Phase 1's critical path.

```
We are starting Phase 1 — Core Engine, at P1-01. Phase 0 is finished as far as Phase 1
is concerned; what remains of it is off this critical path and is described in
docs/09-Implementation-Roadmap.md §4's "Phase 0 status" block. Read that block once so
you know which of its exit criteria failed and why, then do not spend more time on it.

READ, IN FULL, BEFORE ANY CODE:
  - docs/_SPINE.md, all of it, including §2a A1–A7 and §9's ADR index (ADR-001…ADR-034).
  - docs/09-Implementation-Roadmap.md §4's Phase 1 section IN FULL: the goal, the
    scope-in and scope-out lists, all 39 work items P1-01…P1-39, all 15 exit criteria,
    and the risk table. Also §3.1, which names the critical path.
  - docs/11-Coding-Agent-Playbook.md §1 (the session loop), §5 (context budgeting), and
    §3 cards 3.1 (tile store), 3.2 (document model), 3.3 (history), 3.4 (compositor).
  - docs/04-Document-Model.md §5 in full — it is P1-01's owning section.

CONTEXT YOU MUST HOLD:
  - Phase 1 ends with a program that OPENS a Photoshop file and RENDERS IT CORRECTLY.
    It cannot edit anything except a layer's position. That is the correct shape; see
    09 §4 Phase 1's Goal paragraph for why.
  - Every selection TOOL, the brush engine, transform, filters, PSD write and .psy are
    Phase 2 or later. They are on the scope-out list. Do not build them.
  - The critical path is: tile store (P1-01/02/03/04) → document tree (P1-07/08) →
    buildElements (P1-15) → clipping (P1-16) → conformance (P1-33). 09 §3.1 names it.
  - Two Phase 1 rows are narrowed by work that already landed. P1-36's base-95 keygen,
    jitter and rebalance are already implemented in crates/psyclone-protocol/src/order.rs
    (P0-30); what remains is the document-model integration. And Patch::Insert carries an
    opaque JSON payload until OQ-03-16 is answered — see 09 §4 Phase 0's note 2.

YOUR FIRST TASK IS P1-01 — the lowest-numbered unblocked item in 09 §4's Phase 1 table,
per 11 §1 Step 1:

    P1-01 — TileStore, Tile, TileCoord, TileState, SolidPixel, sparsity (absent = 0 bytes)
    Deliverable: crates/psyclone-core/src/tiles/store.rs
    Depends on: P0-04 (done). Doc ref: 04 §5.2, ADR-006. Est. 6 days.

  crates/psyclone-core/src/tiles/mod.rs is a SKELETON, not a placeholder. It already
  implements the per-store tile_size, the permitted-value check as an Err rather than a
  panic, atlas-page arithmetic and Arc::make_mut as the COW point, and it has passing
  proptests. You are COMPLETING it, not replacing it. Its three todo!() macros —
  write_tile's scratch path, try_compact and exact_bounds — each name the 04 §5.2
  subsection that owns the gap. Read the file before you write a line.

THE ORACLE IS YOUR CORRECTNESS REFERENCE, AND IT OUTRANKS YOUR OUTPUT.
  crates/psyclone-testkit/src/blend/ is the scalar reference implementation of 05 §2 —
  all 27 blend modes plus the non-separable helpers (SetLum / SetSat / ClipColor), the
  alpha-composite chain, and the deterministic dissolve hash. tests/fixtures/blend-
  vectors.json carries 455 scalar expectations from 05 §14.6, and
  crates/psyclone-testkit/tests/blend_conformance.rs runs 419 comparisons at 10 §4.3's
  EPS_TABLE = 5e-7. It was written BEFORE any compositor exists, deliberately, so that
  it cannot be contaminated by the implementation (09 §5.1).

  For ANYTHING that touches blend math — P1-08, P1-12, P1-14, P1-15, P1-16, P1-17,
  P1-33 — the rule is: when your kernel and psyclone-testkit::blend disagree, YOUR
  KERNEL IS WRONG until 05 §2 says otherwise. Do not edit the oracle. Do not loosen a
  tolerance. Do not regenerate a vector to make a new kernel pass. Any of those turns a
  correctness suite into a tautology, which is 13 §8's last anti-pattern and 11 §6.6.
  If you believe the oracle itself is wrong, that is an escalation under CLAUDE.md §8
  (05 blend math), not a fix — and note that P0-22 already raised two such findings as
  OQ-05-16 and OQ-05-17 rather than repairing anything.

  The oracle has NO psyclone-core dependency, and pnpm lint:arch enforces the sibling
  rule. Do not add one, in either direction. If you need a shared tolerance constant,
  read OQ-10-17 first — it is exactly that question, and it is unresolved.

RISK, NAMED IN 09 §4 PHASE 1'S RISK TABLE, THAT YOU MUST NOT WALK INTO:
  Do not write renderGroup() as a function returning a texture. If that signature
  exists, the design is already wrong — pass-through groups need live access to the
  accumulating backdrop. Build buildElements (P1-15) per 05 §4.8 BEFORE any group code.

KNOWN BROKEN, SO YOU DO NOT DEBUG IT BY ACCIDENT: `pnpm dev`, `pnpm test:e2e` and the
  packaged app do not start — the Electron main process cannot resolve
  @psyclone/core-bindings at runtime (09 §4 exit criterion 3). It blocks nothing on the
  Phase 1 critical path. Use `pnpm test:slice` for the renderer→worker→wasm path and
  `pnpm test:headless` for the core. If you reach P1-09/P1-10/P1-22 with it still
  unfixed, say so and stop — do not fix it inline; it is an escalation.

FOR EACH TASK, run 11 §1's loop: Step 2's restatement block before any code, Step 3
narrow implementation, Step 4 at the tier in 11 §1's table, Step 5's six-question
self-review, Step 6 doc + CHANGELOG update in the same change, Step 7's report.

DONE WHEN: P1-01's row in 09 §4 is satisfied, its proptest properties from 11 §3.1 pass
(COW refcount conservation, cache byte ceiling, absent-tile reads allocate nothing,
try_compact round-trips a uniform tile through Solid, write-after-share clones exactly
once), `pnpm typecheck && pnpm lint && pnpm test:rust && pnpm test:headless` all pass,
CHANGELOG.md has its line, and your Step 7 report names P1-02 as next.

STOP AND ESCALATE if anything lands in CLAUDE.md §8's right column. Use 11 §4's format.
```

### Prompt C — A single task by ID (the workhorse)

```
TASK: <TASK ID>  — take it from docs/09-Implementation-Roadmap.md §4's work-breakdown
table for its phase. Do not mint an ID; if the work has no row there, that is a scope
question — report it and stop.

STEP 1 — READ, and list what you read back to me:
  - docs/_SPINE.md in full, including §2a A1–A7 and the §9 ADR index.
  - The task's own row in 09 §4: its Deliverable paths, its Depends-on column, its Doc
    ref column. Verify every dependency is marked done in CHANGELOG.md. If one is not,
    stop and say which.
  - That phase's Exit criteria list, in full.
  - Every doc section the Doc ref column names, in full — not skimmed, not summarised.
  - docs/11-Coding-Agent-Playbook.md §3's module card for the module you are touching.
  - docs/README.md's open-questions register: every OQ touching this area. An open
    question in your area is a known unknown, not a licence to guess.

STEP 2 — RESTATE, before any code, using 11 §1 Step 2's exact block:
  TASK / OWNING SPEC / I WILL BUILD / ACCEPTANCE / CONSTRAINTS / UNKNOWNS /
  DECISIONS I WILL MAKE / ESCALATIONS.
  If ESCALATIONS is non-empty, go to 11 §4 and STOP. Do not implement around it.

STEP 3 — IMPLEMENT the narrowest thing that satisfies the acceptance criteria. Not the
  general version. Not the version that also handles the later-phase case.

STEP 4 — TEST at the tier 11 §1 Step 4's table names for this kind of work, with the
  mechanics from docs/10-Testing-Strategy.md's section for that tier.

STEP 5 — SELF-REVIEW against the spec using 11 §1 Step 5's six questions, in writing.
  Question 6 is not optional: would this code still be correct if tileSize were 64 or
  512? A literal 128 outside DEFAULT_TILE_SIZE is a bug and `pnpm lint:arch` will catch it.

STEP 6 — UPDATE docs in the same change: the owning doc if behaviour legitimately
  differs, docs/README.md's OQ register if you opened or closed one, CHANGELOG.md always.
  Never docs/_SPINE.md.

STEP 7 — REPORT in 11 §1 Step 7's block: DONE / FILES / ACCEPTANCE (each ✅ or ❌ with
  the test name or bench number as evidence) / DECIDED / ASSUMED / DEFERRED / ESCALATED /
  NEXT.

DONE WHEN: every acceptance criterion on the task's row is ✅ with evidence, and
`pnpm typecheck && pnpm lint && pnpm test` pass — plus `pnpm test:rust` and
`pnpm lint:rust` if you touched Rust, and `pnpm bench` if you touched a hot path.
```

**Filled example** — replace the first line with:

```
TASK: P1-03 — MipPyramid: lazy generation, invalidation, level-selection API.
Deliverable: crates/psyclone-core/src/tiles/mip.rs. Depends on: P1-01.
Doc ref: Spine C2, 05 §8.5. Est. 5 days.
```

### Prompt D — Implement a UI panel from the mockup

```
TASK: <TASK ID> — implement the <PANEL NAME> panel.

READ:
  1. docs/_SPINE.md in full. Rule 2 binds this task: React owns ZERO pixels. No
     ArrayBuffer, TileView, tile data or core handle in React state or any Zustand store.
  2. docs/02-UI-UX-Specification.md §3 (the dock model — how panels are hosted, their
     states, persistence, the layout tree types) and §<4.x> for this panel, in full.
  3. docs/02-UI-UX-Specification.md §12 (theming, density, HiDPI, accessibility) and
     docs/12-Design-System.md §2.3 (semantic tokens), §5 (spacing/sizing/radius/
     elevation), §7 (the component-state matrix) — every state in that matrix must exist.
  4. docs/03-Architecture-Overview.md §7.2 — subscription granularity. Selector-based
     Zustand subscriptions only; a whole-store subscription is a defect, not a style choice.
  5. The task's row and its phase's exit criteria in docs/09-Implementation-Roadmap.md §4.

OPEN THE MOCKUP — this is the point of this prompt:
  - Open mockup/psyclone-mockup.html in a browser. Press F1 for spec-overlay mode.
  - Read the badge for this panel's region: its pixel dimensions, its doc-02 section
    reference, and its token names. Use those numbers. Do not re-derive them from prose.
  - Open mockup/psyclone-components.html for the widget inventory and the exact state
    styling (hover / active / focus / disabled / selected) each control must have.
  - The mockups are ILLUSTRATIVE. Where a mockup and doc 02 or doc 12 disagree, the doc
    wins and the mockup is a bug — report the discrepancy, do not silently follow either.

BUILD:
  - Components in packages/ui/src/panels/<panel>/. State in packages/ui-state/.
  - Tokens as CSS custom properties per ADR-024 and 12 §10.1 — never a hard-coded hex.
  - Every interactive element keyboard-reachable per 02 §12.5.

TEST: Vitest + React Testing Library per 11 §1 Step 4 and 10 §7. Assert the states from
  12 §7's matrix, the keyboard path, and — structurally — that nothing pixel-shaped
  reaches the store (packages/ui-state/test/sessionStore.test.ts already does this for
  the session store; follow its shape).

DONE WHEN: the panel matches 02 §<4.x> claim by claim (list them and say which sentence
each part implements) · every 12 §7 state is present · `pnpm typecheck && pnpm lint &&
pnpm test:unit` pass · `pnpm lint` reports no boundary violation · docs and CHANGELOG.md
updated · your report names any mockup-vs-doc discrepancy you found.
```

**Filled example** — replace the first line and `§<4.x>` with:

```
TASK: P2-02 — LayersPanel: tree render, drag-reorder, thumbnails via ThumbnailService
(2D canvas, never a second GPU context).
Deliverable: packages/ui/src/panels/layers/, packages/ui/src/services/thumbnail.ts.
Depends on: P2-01, P1-03. Doc ref: 02 §4.1 (Layers — exhaustive), 03 §4 C14/C22.
```

> **Phase gate.** The Layers panel is **Phase 2** (P2-02). Do not build it during Phase 1 — `09` §4 Phase 1's scope-out list excludes panels, and `01`'s phase column governs. The Phase 1 UI task that this prompt fits today is **P1-22** (`ViewportHost`, `02` §6, annotated in the mockup as *Canvas viewport — 02 §2.3 / §6*).

### Prompt E — Spec-conformance review of already-written code

This is `11` §T7, made self-contained.

```
TASK: Compare the implemented behaviour of <MODULE OR FEATURE> against the specification
and against Photoshop/Photopea, and list the gaps. DO NOT FIX ANYTHING IN THIS PASS.

READ, ALL OF IT:
  1. docs/_SPINE.md in full.
  2. The owning doc section(s) for this module, in full. (Spine §8's register says which
     doc owns what; 11 §3's module card names the section.)
  3. docs/01-Feature-Inventory-and-Prioritization.md's rows for this feature — phase and
     MoSCoW. Grep the row; never read that doc whole.
  4. research/R5-photoshop-features-ui.md for Photoshop ground truth.
  5. research/R1-photopea-gimp-krita.md §1 for what Photopea actually does.
  6. The code itself, in full — every file in the module, not a sample.

PRODUCE, first, one row per spec claim:
  | Spec ref | What the spec says | What the code does | Verdict | Severity | Fix cost |
  Verdict ∈ {MATCHES, DIVERGES, MISSING, EXTRA, UNTESTABLE}
  Severity ∈ {BLOCKER (violates a Spine constraint or an acceptance criterion),
              HIGH (visibly wrong output), MEDIUM (wrong in an edge case),
              LOW (cosmetic / naming / doc)}
  EXTRA = behaviour the code has and the spec does not describe. ALWAYS report it: it is
    either scope creep to delete, or an undocumented decision to write down.

PRODUCE, second, a table of divergences from Photoshop/Photopea that the SPEC ITSELF
  does not mention, each with a citation for the Photoshop behaviour (an R5 section, an
  R3 formula, or a named observation).

PRODUCE, third, a prioritised fix list keyed to task IDs from 09 §4, and a list of new
  open-question candidates for anything neither the spec nor the research settles —
  formatted as OQ rows ready to paste into docs/README.md's register.

RULES: Reviewing and fixing in one pass produces a diff nobody can check against the
spec. Report only. Take the fixes as separate tasks afterwards, one per task ID.
Do not bless anything. Do not adjust a threshold. Do not edit a golden.

DONE WHEN: every claim in the owning section appears as exactly one row, every DIVERGES
and MISSING row has a severity and a fix cost, and every EXTRA row has a recommendation.
```

**Filled example** — replace `<MODULE OR FEATURE>` with:

```
<MODULE OR FEATURE> = the tile store (crates/psyclone-core/src/tiles/), against
docs/04-Document-Model.md §5.1–§5.8, Spine C1/C3/C4/C5/A1/A3, and ADR-006/013/015.
```

### Prompt F — Resolve an open question

```
TASK: Resolve <OQ ID> and update the documentation. This is a research task; it may
produce zero lines of production code, and that is a successful outcome.

READ:
  1. The OQ's row in docs/README.md's consolidated register (it is grouped by the phase
     in which it must be decided — find yours there).
  2. Its full text in its owning document — the namespace is OQ-<doc>-<nn>, so OQ-05-06
     lives in docs/05-Compositing-and-Rendering.md's open-questions section.
  3. The section of that document the question points at.
  4. The research file(s) it cites, at the cited section.

PROCEDURE:
  1. State the question precisely, and state WHAT EVIDENCE WOULD SETTLE IT. "What would
     change my mind" is part of the deliverable, not preamble.
  2. Gather evidence, preferring in this order: a measurement you ran > a primary source
     (spec text, library source at a named commit, vendor documentation) > a secondary
     source > reasoning.
  3. If two sources conflict, or a source conflicts with a doc, SAY SO EXPLICITLY and
     name which wins and why. Do not average them. Do not silently pick one.
  4. If the evidence contradicts docs/_SPINE.md, go to 11 §4 and stop. Do not edit the Spine.

PRODUCE:
  - An update to research/R<n>-*.md if the corpus gained a citation (URL + retrieval
    date, or a path + commit hash).
  - An update to the owning doc, with [INFERRED] / [UNVERIFIED] markers removed ONLY
    where the evidence genuinely removes them.
  - The OQ row updated in BOTH the owning doc and docs/README.md's register: status →
    Resolved (with the answer and the evidence) or Refined (with the narrower question).
  - A CHANGELOG.md entry.

RULES: never upgrade an [UNVERIFIED] on the strength of plausibility — "this is probably
how Photoshop does it" stays [INFERRED] until measured. If you could not settle it, say
so and sharpen the question; a better question is progress and should be recorded as such.

DONE WHEN: the register row's status has changed and the change is justified by cited
evidence, or the question is recorded as sharpened with a named next experiment.
```

**Filled examples** — good candidates to start with, all from `docs/README.md`'s register:

```
<OQ ID> = OQ-01-03 — Does Edit > Fade ship? The register flags it "must be decided
BEFORE the command log is written," which makes it a prerequisite of P1-21.
```
```
<OQ ID> = OQ-07-08 — Does the lcms2 wasm32 build work, at what size and what
throughput? ADR-020 is explicitly provisional on this; the register marks it
"earliest possible spike."
```

---

## 4. Recommended session sequencing — the first ten sessions

A session is one Claude Code conversation. These are sized to end with a commit that builds.

**This sequence was rewritten on 2026-08-06.** It used to spend sessions 2–6 closing Phase 0 items and put Phase 1 at session 10. Every one of those items has landed (§1.3), so the sequence now is: **one orientation session, then Phase 1's critical path**, with the human-only and architect-only sessions interleaved where they actually block something rather than parked in front of the work. The record of what sessions 2–6 used to be is in `CHANGELOG.md` and in `09` §5's day plan; it is not repeated here, because a to-do list of finished work is how a handoff document starts lying.

| # | Prompt | Work | Human reviews |
|---|---|---|---|
| 1 | **A** | **Orientation. No code.** Read the Spine and the contract, run the build, and re-derive all thirty-one Phase 0 rows from the tree rather than from §1.3 or `09` §4's markers. Restate the three settled escalations (ADR-027, ADR-028, and §6.1's electron-vite ruling). | **Yes — hard gate.** Does the architecture summary match the Spine? Does the per-ID table cover all thirty-one rows and agree with §1.3, or disagree with a reason? If it invented a task ID or glossed a constraint, restart the session; do not correct it and continue. |
| 2 | **B** | **Phase 1 begins. P1-01** — `TileStore`, `Tile`, `TileCoord`, `TileState`, `SolidPixel`, sparsity. `04` §5.2, ADR-006. Completing `crates/psyclone-core/src/tiles/mod.rs`, not replacing it. | **Yes.** Review the `11` §1 Step 2 restatement **before** implementation, not after. Then check one thing at the diff: does a literal `128` appear anywhere outside `DEFAULT_TILE_SIZE`? `pnpm lint:arch` answers it, but read the diff anyway — A1's whole point is that the number moves. |
| 3 | **C** with `P1-02`, then `P1-03` | COW via `Arc<TileData>` and `TileSnapshot` (`04` §5.3, Spine C5); then `MipPyramid` — lazy generation, invalidation, level selection (Spine C2, `05` §8.5). | Skim. The load-bearing property is `11` §3.1's *"write-after-share clones exactly once"*; `prop_tiles.rs` already carries P-1 and P-1b for the skeleton and they must still pass. |
| 4 | **C** with `P1-04`, then `P1-05` | `TileCache` — LRU, hard byte ceiling, pinning, `resident`/`logical` accounting (`04` §5.5, Spine C3); then `ScratchStore` + `OpfsScratch` + `NodeFsScratch` (`04` §5.6, Spine C4). | **Yes.** Budget exhaustion must be an `Err(BudgetExceeded)`, never a panic (Spine C3, `CLAUDE.md` §9). One `unwrap()` here costs a user their document on wasm. |
| 5 | **F** with `OQ-01-03` | **Resolve `Edit > Fade`.** It gates the command log's shape, so it must land before P1-21 — and the register flags it *"must be decided before the command log is written."* | **Yes** — this is a product decision, not a research finding. |
| 6 | **C** with `P1-07`, then `P1-08` | Document tree, `LayerArena`, ULID identity, revision counter, the invariant validator (`04` §3, §10); then `BlendParams` / `BlendMode` / `LayerMask` / `BlendIf` / `Knockout` with **shape carried separately from alpha** (`04` §4, `05` §4.4). | **Yes.** P1-08 is the last cheap moment to get OQ-01-04 (knockout's separate shape channel) right; `09` §4 flags it on the row. Also confirm the arena handle never reaches `.psy`, the plugin API or the undo log (ADR-029, INV-41). |
| 7 | — | **Human/CI-only session, and it is no longer the critical path.** Run the CI matrix's Windows and macOS jobs: NSIS, DMG, `pnpm build:xcframework`, the remaining napi targets. Run `pnpm probe:gpu` on real hardware of each class and paste the report into `docs/adr/ADR-004-appendix.md`. Then run `xvfb-run -a pnpm test:shell` on Windows and macOS — the shell is proven on Linux only, and the menu bar is the most platform-divergent thing in it. | **Yes.** This closes exit criteria 1, 2 and 12 — the last two `UNVERIFIABLE` verdicts in `09` §4 — and gives **OQ-08-03** and **OQ-08-13** an answer worth having. It can happen any time before Phase 1's GPU work (P1-09) — it does not gate sessions 2–6. |
| 8 | — | **Pinned-machine session.** Re-record `bench/baseline.json` on the pinned reference machine — `10` §10.2 mechanism 1: *"a benchmark on a shared cloud VM measures the cloud"* — and take the UI → core → UI boundary figure `09` §4 criterion 4 actually asks for, with the perf HUD open. *(The other half of this session, ruling on exit criterion 10's ownerless perf-HUD deliverable, was taken on 2026-08-06: it became **P0-31**.)* | **Yes.** |
| 9 | **C** with `P1-09` | `GpuBackend` — the ~20-method interface and the WebGPU implementation (`05` §9.1, ADR-004). Depends on P0-25, which is done; session 7's probe data is what tells you which paths are real. | **Yes.** Check that no `*-srgb` texture format appears for document pixels (Spine C8, `05` §7.2), and that render-target precision is depth-dependent rather than flat RGBA16F (A6/ADR-026 — P1-19 owns it, but the shape is set here). |
| 10 | **C** with `P1-10` | WebGL2 fallback + the documented degradation table (`05` §9.3, Spine C7). | Skim, then check one thing: is there any compute path with no fragment-shader fallback and no explicit desktop-only marking? That is C7, and it is easiest to violate here. |

**Where the human is genuinely load-bearing:** session 1 (does the model understand the architecture), session 4 (budget exhaustion is an `Err`, not a panic), session 5 (a product decision), session 7 (real hardware and real runners), session 8 (a pinned machine). Everything else can be reviewed at the diff.

**The oracle replaces the review gate that used to sit at session 5.** The old sequence had a hard human gate on the blend implementation, because a model writing both the kernel and its test can make them agree on the wrong answer. That gate is now structural: `crates/psyclone-testkit/src/blend/` was written before any compositor exists, `10` §5.2's independence rule keeps it out of `psyclone-core`, and `pnpm lint:arch` enforces the sibling case. What a human still has to do is refuse any diff that edits the oracle, loosens a tolerance or regenerates a vector — see §8's last entry.

---

## 5. What the model must escalate

`CLAUDE.md` §8 is the authority and its right column is exhaustive. Reproduced here only as a pointer, not a restatement: anything touching Spine C1–C8 or A1–A7, any ADR change, **any new dependency**, any `04` data structure, any `05` blend math, the `03` §6 boundary shape, any wire format, anything a doc marks `[UNVERIFIED]` that the work depends on, phase scope, and editing `_SPINE.md`.

The rule is one sentence: **propose and stop, do not decide unilaterally.** Format in `11` §4 — §4.3 for a Spine amendment, §4.4 for a new or amended ADR, §4.5 for where the proposal goes.

Beyond per-task escalation, **five decision gates** in `09` §6 are points where the correct action may be to stop rather than continue. **G1–G4 are scheduled; G5 is not.** A model must recognise it has reached one and hand back:

| Gate | When | The question | `09` §6 |
|---|---|---|---|
| **G1** | After Phase 1 | Is the performance ceiling real? Full B.5 suite, the ADR-013 tile-size lock, render-IR cost at 60 layers, the 32/8/4 boundary census, measured composite fill rate. | §6.1 |
| **G2** | After Phase 2 | Is this worth continuing? Five to ten real users for two weeks; the architecture-bug ratio; a candid *"would they choose this over Photopea for any task?"* | §6.2 |
| **G3** | After Phase 4 | Does PSD fidelity actually work? 200-file corpus, the Photoshop-opens-it human gate, the published fidelity matrix spot-checked. | §6.3 |
| **G4** | Before Phase 5 | WKWebView shell or the SwiftUI escape hatch? A two-week Capacitor spike on real hardware. | §6.4 |
| **G5** | **Unscheduled — not before the first release cycle** | Does Phase 7 (collaborative vector design) open at all? **Its default outcome is "no."** Spine **A7** forbids justifying any Phase 0–6 work by it, and R7 §4.5's cheaper middle option must have been tried first. It is the only door into `14`. | §6.5 |

Each gate's outcome table includes **Stop** as a real option with a named trigger. A model that reaches a gate and continues because continuing is the default has made the one decision it was never authorised to make. Four minor gates (type scope, composite regeneration, scripting DOM, Content-Aware Fill) are in §6.6.

---

## 6. The disclosure list

Everything below is a known gap. It is written down so a model does not trip over one, conclude the documentation is wrong, and start improvising.

### 6.1 CLOSED — the Electron main process now starts, and three exit criteria came with it

> **This escalation is resolved. It is kept as the audit trail, not as work waiting for you.** Raised 2026-08-06 by launching Electron in a container, which earlier passes of this document had said was impossible; ruled on and fixed the same day. **There is no live escalation in this repository.**

**What was wrong.** `packages/core-bindings/package.json`'s `exports["."]` maps both `import` and `default` to `./src/index.ts`. Vite resolves that and transpiles; the Electron **main** bundle externalised the package (`electron-vite`'s `externalizeDepsPlugin` externalises everything in `dependencies`), so at runtime **Node** resolved it, received TypeScript, and could not follow the `./CoreClient.js` specifiers inside — Node does not rewrite `.js` to `.ts`. Inside an asar it refused to strip types under `node_modules` at all.

```
$ cd apps/desktop && node -e "import('@psyclone/core-bindings')"
ERR_MODULE_NOT_FOUND: Cannot find module
  '…/packages/core-bindings/src/CoreClient.js'
  imported from '…/packages/core-bindings/src/index.ts'

$ xvfb-run -a ./release/linux-unpacked/psyclone --no-sandbox    # packaged
ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING for
  '…/app.asar/node_modules/@psyclone/core-bindings/src/index.ts'
```

**The ruling — candidate fix 2, un-externalise the `@psyclone/*` workspace packages in the electron-vite *main* build.** `externalizeDepsPlugin` exists to externalise *third-party* `dependencies`, which is a packaging concern; it was never meant to externalise your own monorepo. Bundling first-party workspace source into the main bundle is electron-vite's conventional treatment of workspace deps, and it is the only one of the three candidates that **changes no package's public consumption contract** — so `03` §3.3/§3.4 stand unamended and no other consumer is affected. The two rejected alternatives, with reasons: a `node` export condition would commit every consumer forever to a build artifact that is currently gitignored and produced by nothing, which is a worse contract than the one we already have; `rewriteRelativeImportExtensions` is a TS-version-specific flag that changes the TypeScript contract for every package in the repo. `externalizeDepsPlugin` is kept for genuine third-party deps, the exclusion is scoped to `@psyclone/*` only, and **native `.node` addons stay external** (a bundled addon does not load; `nativeHostEntry.ts` reaches its artifact through a runtime `createRequire`, which no bundler can follow).

The exclusion list is **read from `apps/desktop/package.json` at config time**, not hard-coded, so adding a workspace dependency cannot silently reintroduce the defect. `tools/arch-check` asserts three properties against the *built* bundle rather than trusting the config: no `@psyclone/*` remains external, `electron` and the `node:` built-ins **are** still external, and the `.node` addon is still loaded at runtime. **The first was proven to fail before it was trusted** — reverting the `exclude` to a bare `externalizeDepsPlugin()`, rebuilding and re-running produced `arch-check: FAIL — the Electron main bundle still externalises a workspace package: @psyclone/core-bindings`, exit 1, with the remedy in the message.

**Two more defects were hiding behind it**, and both are the same shape — a failure that degrades silently:

1. **The sandboxed preload was emitted as ESM.** `03` §4 C10 makes `sandbox: true` non-negotiable, and Electron evaluates a sandboxed preload through its own bundle, which requires CommonJS. The ESM output died with `SyntaxError: Cannot use import statement outside a module`, so `contextBridge.exposeInMainWorld` never ran and `window.psyclone` was undefined — and the renderer's own "no preload bridge, running outside the Electron shell" fallback made it look intentional. With it went exit criterion 11's second clause, because the channel that reports the threading mode lives in the preload. Fixed: the preload is emitted as `index.cjs` (`.cjs` because `apps/desktop/package.json` is `"type": "module"`).
2. **`pnpm dev:desktop` from the repo root never worked.** electron-vite writes a temporary config module beside the current working directory and imports it; from the root that file cannot resolve `electron-vite`, which is a devDependency of `apps/desktop`. Fixed by delegating to the app's own script, which is what `pnpm dev` already did through turbo.

**What it bought.** Exit criteria **3**, **10** and **11** all pass, `P0-08/P0-09/P0-10` lost their ⚠️, `utilityProcess.fork()` runs, and every packaged artefact launches. The evidence is `pnpm test:shell` — `tests/e2e/verify-electron-shell.mjs`, which drives a real Electron main process (`BaseWindow`, `WebContentsView`, live `Menu`) in the built `out/` tree and drives the **packaged** binary over CDP, plus `mockup/dev-launch.png` and `mockup/packaged-launch.png`.

**One property of the packaged build worth knowing before you debug it.** `electron-builder.yml` sets `electronFuses.enableNodeCliInspectArguments: false` (`03` §13.3), so the packaged binary ignores `--inspect` and Playwright's `_electron.launch()` — which waits for Node's `Debugger listening on ws://` line — hangs against it for the full launch timeout with no useful error. `--remote-debugging-port` is a Chromium switch and still works, which is how `--packaged` mode drives it. **Do not flip that fuse to make a harness easier**; it weakens a shipped binary.

### 6.2 Unverifiable here — needs a machine, not a decision

| Claim | Status | What would settle it |
|---|---|---|
| `pnpm build` on Windows and macOS from a clean clone | **Unverified.** Linux passes, wasm 88.8 KiB gzipped against a 4 MB budget | The `windows-latest` / `macos-14` jobs already in `.github/workflows/ci.yml` |
| `pnpm build:napi` for 6 targets | **Unverified.** CI compiles all six with `cargo build --target`; only three runners are native, so three artefacts ship. Only Linux x64's was ever loaded and exercised | Windows/macOS CI runners — and **OQ-09-12** asks whether producing all six is even required before Phase 5 |
| NSIS installer (Windows) | **Unverified.** Needs `wine` or a Windows runner | Run the packaging job on `windows-latest` |
| DMG (macOS) | **Unverified.** Needs macOS `sips`/`hdiutil`. The `.app` bundles *were* produced from Linux; the disk image was not | Run the packaging job on `macos-14` |
| `pnpm build:xcframework` (`09` §4 exit criterion 12) | **Unverified.** `--check` passes here (crate compiles, 8 ABI tests, 7 header symbols agree); `xcodebuild -create-xcframework`, the two iOS slices and Swift importing the modulemap need macOS | A macOS runner |
| **WebGPU, entirely** | **Never exercised.** `navigator.gpu` is `undefined` in this container's Chromium under every flag tried, so `docs/adr/ADR-004-appendix.md`'s WebGPU column is the probe's *absence* path. Both recorded rows are ANGLE-over-SwiftShader, i.e. properties of a software rasterizer | `pnpm probe:gpu` on real hardware of each target class. **OQ-08-03** and **OQ-08-13** stay open until then |
| `bench/boundary-roundtrip` as a **UI → core → UI** figure | **Partial.** The bench measures the native encode → dispatch → decode floor (9.15 µs at batch 1, 33.15 µs at 256) and says so in its own header; it excludes the `postMessage` hop and the JS↔WASM call, and this is not the reference laptop | The bench plus a TS-side measurement, on the pinned machine |
| `bench/baseline.json` | **Recorded on an unpinned container.** `10` §10.2 mechanism 1: *"a benchmark on a shared cloud VM measures the cloud."* | Re-record on the pinned reference machine **before** the `bench` job becomes a required check. See `bench/CHANGELOG.md` |
| The Electron shell on **Windows and macOS** | **Unverified.** `pnpm test:shell` is green on Linux under `xvfb-run`, in both the built tree and the packaged artefact. Nothing has run it on the other two, and the native menu bar is the most platform-divergent thing in the shell — macOS puts the app menu in the system bar and applies its own first-menu conventions | `xvfb-run`-free runs on the `windows-latest` and `macos-14` runners, in the same session as the packaging jobs |

### 6.3 Specified but not built

- ~~**The perf HUD does not exist**~~ **Built 2026-08-06 as P0-31** (`09` §4 exit criterion 10). The architect minted the missing task ID; the HUD is `packages/ui/src/perf/`, mounted by `PerfHudHost` from `AppShell` and toggled by the accelerator that already existed on both paths. It is imperative — canvas plus `Text.nodeValue` writes on a rAF loop, no React in the frame path, asserted by a `React.Profiler` test that records zero commits across 120 driven frames — and it adds no instrumentation, reading P0-17's ring, P0-19's counters and P0-25's probe. `packages/ui/src/perf/hud/**` may not import `react` at all; both `eslint.config.js` and `.dependency-cruiser.cjs` enforce it.
- **There is no application icon**, so every packaged artefact carries Electron's default and `directories.buildResources: build` points at a directory that does not exist. **OQ-09-11**; `12` owns iconography and it blocks **P2-39**, not Phase 0.
- **`tools/gen-blend-vectors` does not exist**, and neither does the full `blend-vectors.json` that `05` §14.6 points at. The fixture in the tree is §14.6's printed slice — 13 of 16 `(Cb,Cs)` pairs, 20 of 24 alpha rows — transcribed verbatim and repaired nowhere, because inventing the missing cells would make the oracle its own authority. **OQ-05-17** and **OQ-10-16**; `blend_conformance.rs::the_fixture_reports_its_own_coverage` fails if the counts change silently.
- **`packages/gpu/src/{webgpu,webgl2,atlas}`, `packages/psd-ts/` and `packages/platform/` are empty.** That is P1-09/P1-10/P1-11 and P1-28/P1-29 not having run, not an open design question — `05` §9/§10 and `07` §2 specify that code in detail.

### 6.4 What is *not* a gap, contrary to earlier drafts

Two claims that were true and are now false, kept here because they were quoted widely enough to outlive their correction:

- ~~*"There is no scalar blend reference implementation, which means there is no oracle for compositing correctness."*~~ **P0-22 shipped it on 2026-08-06.** `crates/psyclone-testkit/src/blend/` implements `05` §2 — all 27 modes, the four non-separable helpers, the alpha chain and the deterministic dissolve hash — `tests/fixtures/blend-vectors.json` carries 455 expectations, and `pnpm test:golden` runs 419 comparisons green at `10` §4.3's `EPS_TABLE`. Exit criterion 6 passes. Anything touching blend math now has a reference that outranks it.
- ~~*"Phase 0 items are unstarted."*~~ **All thirty-one have code.** The list that used to name P0-25 and P0-26 as unstarted, and P0-13/P0-14/P0-27 as partial, is obsolete; §1.3 is the current status and `09` §4's markers are re-derived from the tree.
- ~~*"The Electron main process does not start, and it is the one live escalation."*~~ **Fixed 2026-08-06.** §6.1 is now the audit trail for a closed item, and **there is no live escalation in this repository.** Anything you read that describes `pnpm dev` as broken, criteria 3/10/11 as failing, or P0-08/P0-09/P0-10 as ⚠️ predates the fix.

### 6.5 Two escalations — both answered on 2026-08-06, kept as the audit trail

> **These are no longer live.** Item 1 became **ADR-027** (accept the Poison path; ADR-021 rule 1 is explicitly *partially* satisfied and its body now carries an inline warning), item 2 became **ADR-028** (`panic = "unwind"`; `03` §3.4's profile corrected). Both are indexed in `08` §A.0.1 and `_SPINE.md` §9, and `CLAUDE.md` §6 and §9 now state the real per-target behaviour. The findings are kept below unchanged as the record of what was found, when, and what was decided — **not** as work waiting for you.

**1. ADR-021 rule 1 is not satisfiable on `wasm32-unknown-unknown` with a stable toolchain.** `catch_unwind` cannot catch a Rust panic there: the precompiled `panic_unwind` is built with the `abort` strategy, so `panic!` lowers to an `unreachable` trap. Verified on stable 1.95.0:

```
$ RUSTFLAGS="-C panic=unwind -C target-feature=+exception-handling" \
    cargo build -p psyclone-wasm --target wasm32-unknown-unknown
error: the crate `panic_unwind` does not have the panic strategy `unwind`
```

Enabling it needs `-Z build-std`, which is nightly, and **Spine §5 pins Rust to stable**. So *"no panic ever crosses the boundary, leaving the tile store intact"* holds on the native targets and not on wasm — the target that actually holds the tile store. **Mitigated, not routed around:** the panic hook reports the cause before the trap, `documentWorker.ts` converts the trap into a `Poisoned` reply, and `CoreClient` **latches** poison so no further call touches an instance whose state is indeterminate. That is `03` §6.6's Poison class, which the architecture already specifies for this event. Options for the architect: (a) accept the Poison path as the wasm answer and amend ADR-021; (b) allow a pinned nightly with `-Z build-std` for the wasm build only, against Spine §5; (c) wait for the `wasm-exceptions` panic strategy to stabilise. The recorded recommendation is **(a)**.

**2. `03` §3.4's `panic = "abort"` release profile contradicts ADR-021 rule 1 on every target.** Under `abort`, `catch_unwind` is a no-op everywhere, extending problem 1 to the napi addon and the iOS framework. The workspace release profile currently keeps `panic = "unwind"` — a deliberate, flagged deviation from `03` §3.4, not an oversight.

**A model must not *re*-resolve either of these.** Both were ADR changes and `CLAUDE.md` §8 puts ADR changes squarely in the escalate column; ADR-027 and ADR-028 are now settled decisions, so reopening one costs a day and produces the same answer (`CLAUDE.md` §9's "do not re-decide settled ADRs"). What survives as a *live* obligation is behavioural, not decisional: on wasm a panic is fatal to the document, so treat `catch_unwind` as a native-target guarantee only.

### 6.6 Declared deviations from the docs, with reasons

Recorded in `CHANGELOG.md` and repeated here so they are not re-litigated: `crates/psyclone-uniffi` exposes a plain `extern "C"` ABI rather than taking the `uniffi` dependency (P0-14 decides); `wasm-opt` is a separately pinned step rather than `wasm-pack`'s auto-download, because a blocking size gate cannot sit behind an optimizer that changes under it; benches live in root `bench/` with criterion sources in `crates/psyclone-bench/benches/`, and there is no root `benches/`; `CoreHandle` declares only the members Phase 0 can honour rather than advertising `openDocument`/`leaseTiles`/`subscribe` and throwing; `Command` carries exactly one variant for the same reason.

### 6.7 Environment gotchas

`.nvmrc` pins Node 24 and `package.json` requires `>=24.0.0`; a container running Node 22 will emit `WARN Unsupported engine` on every pnpm command. Everything still passes, but fix the Node version before diagnosing anything else. `pnpm build:wasm` additionally needs `wasm-opt` from binaryen on `PATH` — pinned, not auto-downloaded.

---

## 7. How to keep the documentation alive

The specification is the product's memory. It decays the moment code and docs update on different schedules.

1. **Docs update in the same change as the code.** `CLAUDE.md` §7 point 7 and `11` §1 Step 6: the owning doc section if behaviour legitimately differs, an OQ entry if you discovered a question, **a `CHANGELOG.md` line always**. Not a follow-up commit. Not a TODO.
2. **The open-questions register is the project's uncertainty ledger.** 181 entries in `docs/README.md`, grouped by the phase in which each must be decided, each owned by an `OQ-<doc>-<nn>` namespace with the full text in its owning document. Resolved entries are **never deleted** — they are marked resolved so the audit trail survives. When you close one, update it in both places.
3. **`CHANGELOG.md` has a shape.** Keep-a-Changelog format, plus three sections this project added and needs: **Escalated** (awaiting an architect), **Deviations from the docs, with reasons**, and **Known gaps**. `11` §8.2 gives the per-task entry format.
4. **ADRs are `08` Part A, ratified into `_SPINE.md` §9.** The flow is one-directional: evidence gathered in `research/` → argued into a decision in `08` Part A → ratified as normative text in `_SPINE.md` → every other document conforms. A new decision uses `11` §4.4's template; a Spine amendment uses `11` §4.3's. **Never edit `_SPINE.md` directly.**
5. **Markers are load-bearing.** `[INFERRED]` and `[UNVERIFIED]` may be downgraded **only with the evidence cited inline**. `CLAUDE.md` §10: *confident-sounding wrong docs are worse than honest uncertain ones.*

---

## 8. Anti-patterns

`11` §6 lists twelve, each with the wrong code and the right code beside it. They are not optional reading before writing graphics code: per-pixel loops in JavaScript (§6.1) · allocating a full-canvas buffer (§6.2) · recompositing the whole document on every change (§6.3) · compositing each brush dab independently, the stroke-accumulation bug (§6.4) · unintentionally linearizing sRGB (§6.5) · blessing a golden from your own output (§6.6) · `Math.random()` for dissolve (§6.7) · blocking the main thread (§6.8) · re-implementing a blend mode from memory (§6.9) · storing pixels in React or Zustand (§6.10) · a draw call per tile (§6.11) · optimizing before measuring (§6.12).

Five more are specific to **starting fresh on this repository**, and each has already almost happened here:

- **Assuming a green build tells you the phase status — in either direction.** The reason Phase 0 was incomplete changed three times: first *"six items are unstarted"* (false since 2026-08-06 — all of them have code), then *"three exit criteria fail"* (also now false — a build-wiring defect, an unowned deliverable, and the first one's shadow), and it is now *"two criteria are UNVERIFIABLE and Phase 0 is complete"*. Each of those was true when written and false a day later, which is exactly why **re-deriving beats remembering**. The lesson survives the phase closing: `pnpm typecheck && pnpm lint && pnpm test` passed on the day nothing had ever launched, and a passing build proves the scaffold holds, not that anything runs. Re-derive status from `09` §4's table and its Phase 0 status block against the tree, every time — and for the shell specifically, run it (`xvfb-run -a pnpm test:shell`) rather than reading about it.
- **Replacing a skeleton instead of completing it.** `crates/psyclone-core/src/tiles/mod.rs` already implements the per-store `tile_size`, the permitted-value check as an `Err`, atlas-page arithmetic and `Arc::make_mut` as the COW point. Its `todo!()` markers name the doc section that owns each gap. Rewriting it loses decisions that were argued for. Read it first.
- **Treating a stub's absence as licence to improvise.** `packages/gpu/src/{webgpu,webgl2,atlas}` are empty because P1-09/P1-10/P1-11 have not run — not because nobody has thought about the GPU. `05` §9 and §10 specify that code in detail. Empty directory ≠ open design question.
- **Building the mockup instead of the spec.** The mockups are illustrative. `02` and `12` are authoritative. Where they disagree, the doc wins and the mockup is the bug — and the discrepancy is worth reporting, because the mockup was built from the doc and a divergence usually means the doc is ambiguous.
- **Bending the oracle to match the compositor.** P0-22 — the blend vectors and the scalar reference implementation — was deliberately written *before* the compositor (`09` §5.1: *"writing it first means the oracle cannot be contaminated by the implementation"*), and it landed 2026-08-06. The mistake that remains available is the mirror image of the old one: when the compositor disagrees with `crates/psyclone-testkit/src/blend/`, **the compositor is wrong until `05` §2 says otherwise**. Editing the oracle, loosening a `TOL_ABS`, or regenerating a vector to make a new kernel pass converts a correctness suite into a tautology just as thoroughly. This is `11` §6.6 wearing a different hat.

---

## 9. Conformance note

This document owns the handoff procedure and nothing else. It restates no normative constraint; `_SPINE.md` holds those. It mints no task ID; `09` §4 holds those. It defines no test mechanics; `10` holds those. Where it summarises another document, that document governs. Every path, script name and section reference in it was checked against the working tree on 2026-08-06.
