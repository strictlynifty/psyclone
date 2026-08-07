# START HERE

Psyclone is a professional, non-destructive raster image editor whose market wedge is high-fidelity PSD interop. A portable Rust core owns the document model, tiled copy-on-write pixel storage, the compositor, history and file I/O, and compiles to WASM, to a native `.node` addon, and later to an iOS XCFramework; a TypeScript/React UI owns panels, menus and input, and zero pixels. It ships on Windows (primary), macOS and Linux via Electron, with iPadOS committed as the second platform.

**State, 2026-08-06.** The specification is complete: 20,928 lines across 17 documents in `docs/`, 4,989 lines of sourced research in `research/`, a design system, and four interactive HTML mockups. **Phase 0 is complete.** `pnpm typecheck`, `pnpm lint`, **125 Vitest tests across 11 files**, **227 Rust tests across 21 binaries** and the golden harness (34 tests) all pass; a Rustâ†’WASMâ†’workerâ†’React round trip is proven in headless Chromium _and_ in a real Electron window; the packaged Linux app launches, serves the privileged `psy://` scheme and reports `crossOriginIsolated === true`; and the architecture gates were verified to actually fail on deliberate violations.

**All 31 Phase 0 items (P0-01â€¦P0-31) have an implementation that something in the tree runs. None is a `todo!()` stub.** Of the 14 Phase 0 exit criteria in `09` Â§4, **12 pass and 2 are undecidable here** â€” and the two were not talked up to make the number rounder. They need machines: a Windows runner for NSIS and the remaining napi targets, a macOS runner for the DMG and the XCFramework. **Three criteria failed a day earlier and are now closed.** Electron _does_ launch in a container (`xvfb-run` + `--no-sandbox`), and the first time it did, the **main process threw before creating a window**: `@psyclone/core-bindings` was externalised out of the main bundle, so Node â€” not Vite â€” resolved it and was handed TypeScript source. The ruling was to stop externalising first-party `@psyclone/*` packages in the electron-vite main build, which changes no package's public contract; that closed criterion 3 (`pnpm dev` opens a window with a native menu bar showing the Rust version string) and criterion 11 (`crossOriginIsolated === true` under the real `psy://` scheme, **in the packaged app**). Criterion 10's **perf HUD** was real unbuilt work with no owning task ID; the architect minted **P0-31** and it is built â€” a canvas frame-time sparkline, the GPU backend name and live boundary-crossing counts, imperative, with React never in the frame loop. **P0-08, P0-09 and P0-10 have lost their âš ï¸.** Screenshots: `mockup/dev-launch.png`, `mockup/packaged-launch.png`.

**What is still unproven, and stays marked so.** `pnpm build` and `pnpm package` on Windows and macOS; five of six napi targets; the NSIS installer and the DMG; `xcodebuild -create-xcframework`; the end-to-end boundary figure, which needs a pinned reference laptop rather than a shared cloud VM; and **WebGPU, entirely** â€” `navigator.gpu` is undefined in this container under every flag, so `05` Â§9's primary backend has never executed and **OQ-08-03**/**OQ-08-13** stay open. The perf HUD says `CPU compositor (no GPU backend available)` and means it.

**Everything Phase 1 needs is green.** The critical path â€” tile store â†’ document tree â†’ `buildElements` â†’ clipping â†’ conformance â€” is Rust, and it rests on P0-04, P0-03/P0-30 (protocol + generated `LayerId`/`FracIndex`/`LayerPosition`/`Patch`), P0-21's Î”E2000 harness, **P0-22's compositing oracle** (`crates/psyclone-testkit/src/blend/`, the scalar reference implementation of `05` Â§2 â€” 455 expectations loaded, 419 comparisons, all green, so nothing in the compositor is ever blessed against its own output), P0-17â€¦P0-20's instrumentation, P0-23/P0-24's benchmark gate and sweep rig, P0-29's headless target, which `pnpm test:headless` proves runs with no browser at all, and P0-31's HUD. Start at **P1-01**. Read [`09` Â§4's **Phase 0 status** block](docs/09-Implementation-Roadmap.md) for the command-by-command evidence, and [`docs/13-Coding-Model-Handoff.md`](docs/13-Coding-Model-Handoff.md) Â§1.3 and Â§6 before believing anything is done.

## Start a coding session â€” paste this

```
This is your first session in the Psyclone repository. Do not write any feature code
this session. Your output is a report, not a diff.

READ IN FULL, IN ORDER: CLAUDE.md Â· docs/_SPINE.md (including Â§2a A1â€“A7 and Â§9's ADR
index) Â· docs/README.md (the doc index and the 181-entry open-questions register) Â·
docs/13-Coding-Model-Handoff.md (Â§1.3 especially â€” the per-ID Phase 0 status, and Â§6's
disclosure list) Â· docs/11-Coding-Agent-Playbook.md Â§1 and Â§5 Â·
docs/09-Implementation-Roadmap.md Â§2, Â§4's Phase 0 table and exit criteria, and Â§5's
day-by-day plan Â· CHANGELOG.md.

THEN VERIFY THE BUILD and quote the real output of each:
  pnpm install Â· pnpm typecheck Â· pnpm lint Â· pnpm test:unit Â· pnpm test:rust Â· pnpm test:golden
If any fails, stop and report it verbatim. Do not fix it silently.

THEN open mockup/psyclone-mockup.html and press F1 for the spec overlay.

THEN REPORT:
  ARCHITECTURE IN YOUR OWN WORDS â€” 10â€“15 sentences: what owns pixels, what owns none,
    where the boundary is, why storage is tiled, why blending is gamma-encoded.
  THE NON-NEGOTIABLES â€” C1â€“C8 and A1â€“A7, each with one sentence on what would violate it.
  BUILD STATUS â€” the command output, verbatim.
  PHASE 0 ACTUAL vs 09 Â§4's TABLE â€” per task ID, all 31 rows P0-01â€¦P0-31: DONE /
    PARTIAL / NOT STARTED, with evidence (a path, a line count, a test name). Re-derive
    it from the tree; say where you disagree with docs/13's Â§1.3. Then say, per exit
    criterion, whether you agree with 09 Â§4's verdict â€” 12 PASS and 2 UNVERIFIABLE is a
    claim you can check.
  ESCALATIONS â€” the three in CHANGELOG.md, restated; all three were answered on
    2026-08-06 (ADR-027, ADR-028, and the electron-vite externalisation ruling), so say
    what each decided and whether anything still blocks work. There is no live one.
  PROPOSED FIRST TASK â€” one 09 Â§4 task ID whose Depends-on row is satisfied, plus the
    11 Â§1 Step 2 restatement block for it.
  QUESTIONS â€” anything the docs leave you unable to proceed on.

DONE WHEN the report exists, every command's real output is quoted, and one task ID is
named. Zero lines of feature code. Do not begin the task.
```

Prompts for the next sessions â€” begin Phase 1, run one task by ID, build a panel from the mockup, review code against the spec, resolve an open question â€” are in [`docs/13-Coding-Model-Handoff.md`](docs/13-Coding-Model-Handoff.md) Â§3, ready to paste.

## I want toâ€¦

| I want toâ€¦                                                     | Open this                                                                                                                            |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Hand the repo to a coding model                                | [`docs/13-Coding-Model-Handoff.md`](docs/13-Coding-Model-Handoff.md) â€” inventory, six prompts, session order, full disclosure list   |

| Resume Phase 1 after a context wipe | [`docs/PHASE1-PROGRESS.md`](docs/PHASE1-PROGRESS.md) — status board, decisions, next task checklist |
| Know what is normative and may never be contradicted           | [`docs/_SPINE.md`](docs/_SPINE.md) â€” 332 lines, C1â€“C8, A1â€“A7, the ADR index (ADR-001â€¦ADR-034)                                        |
| Find a task ID, its dependencies and its acceptance criteria   | [`docs/09-Implementation-Roadmap.md`](docs/09-Implementation-Roadmap.md) Â§4 (tables), Â§5 (days 1â€“10), Â§6 (gates G1â€“G5)               |
| Understand what a coding agent may decide vs must escalate     | [`CLAUDE.md`](CLAUDE.md) Â§8, with the escalation format in [`docs/11-Coding-Agent-Playbook.md`](docs/11-Coding-Agent-Playbook.md) Â§4 |
| See every document, and the 181 open questions by phase        | [`docs/README.md`](docs/README.md)                                                                                                   |
| Know what actually landed, what deviates and what is escalated | [`CHANGELOG.md`](CHANGELOG.md)                                                                                                       |

## The mockups

Four self-contained HTML files â€” no server, no CDN, open by double-click. All four are **illustrative, not normative**: where a mockup and `02` or `12` disagree, the doc wins.

- **`mockup/psyclone-mockup.html`** â€” the reference shell. **Press `F1` (or `?`)** for spec-overlay mode: every region gets a dashed outline, dimension lines, and a badge with its name, its `02 Â§x` section reference, its pixel size and its design-token names. Ten regions are annotated. Reading a measurement off the overlay beats inferring it from prose.
- **`mockup/psyclone-components.html`** â€” the token and component gallery. Its contrast matrix is left **failing where it fails**. Those red cells are the evidence for `12` Â§2.4 findings 7â€“10, which this mockup produced; the mockup still carries the pre-correction light-theme values, so it is now behind `12` Â§2.4/Â§2.4.1 rather than ahead of it. That is a finding, not a bug to patch.
- **`mockup/psyclone-skin-precision.html`** â€” skin variant "Precision". A sibling of the reference shell with identical structure, interaction JS and icon sprite; only token values and the Layers row template change, so the diff between the two files _is_ the definition of "skin". Carries the spec overlay too.
- **`mockup/psyclone-skin-studio.html`** â€” skin variant "Studio". `02` Â§4's panels restyled without changing their information architecture: rounded floating cards, a two-tab _Properties | Layer_ header, chevron sections, a two-column field grid, slider+field combos, and the Layers panel's icon toolbar and filter bar. Departures are named on the page.

Twenty-four PNG screenshots sit alongside if you cannot open a browser â€” including **`dev-launch.png`** and **`packaged-launch.png`**, which are the running app rather than a mockup of it: the native menu bar, the Rust version string, and the perf HUD.

## Verify the build

```bash
pnpm install
pnpm typecheck      # tsc -b
pnpm lint           # eslint + dependency-cruiser + clippy -D warnings + arch-check
pnpm test:unit      # vitest â€” expect 125 passed, 11 files
pnpm test:rust      # cargo nextest â€” expect 227 passed, 21 binaries
pnpm test:golden    # Î”E2000 harness + blend conformance â€” expect 34 passed
pnpm build:headless # ADR-033 â€” the core with no UI, no windowing, no GPU
pnpm test:headless  # same, running its tests
pnpm build:wasm     # needs wasm-opt (binaryen) on PATH
pnpm test:slice     # renderer -> worker -> wasm, headless Chromium â€” 15/15
```

And the shell, which needs a display (`xvfb-run -a` on a headless Linux box):

```bash
xvfb-run -a pnpm test:shell               # the built out/ tree â€” 31/31
xvfb-run -a pnpm test:shell -- --packaged # release/linux-unpacked â€” 23/23
```

## Three things that will go wrong on day 1

1. **Node version.** `.nvmrc` pins **Node 24** and `package.json` requires `>=24.0.0`. On Node 22 every pnpm command prints `WARN Unsupported engine`. Tests still pass, so it is easy to ignore and then misdiagnose something else. Fix the Node version first. pnpm 10 and the toolchain in `rust-toolchain.toml` (stable 1.95.0 + `wasm32-unknown-unknown`) are also required.
2. **`pnpm build:wasm` fails with "wasm-opt not found."** It is a deliberately pinned step, not a `wasm-pack` auto-download, because `03` Â§13.2's size budget is a blocking gate and an optimizer that changes under it is not a gate. Install `wasm-opt` from [binaryen](https://github.com/WebAssembly/binaryen) and put it on `PATH`.
3. **`pnpm dev` needs a display, and on a headless box it needs `xvfb-run`.** It works â€” that is new as of 2026-08-06 â€” but there are two traps around it. First, the main process used to die before creating a window because `@psyclone/core-bindings` was externalised out of the main bundle and Node was handed TypeScript. The fix is in `apps/desktop/electron.vite.config.ts`: `@psyclone/*` is excluded from `externalizeDepsPlugin`. **Do not "simplify" that back** â€” `tools/arch-check` fails if you do, and the comment above it carries the ruling. Second, running as uid 0 needs `--no-sandbox`, and Electron says so clearly. To see the whole thing without a desktop:

   ```bash
   xvfb-run -a pnpm test:shell   # window + native menu bar + psy:// + the Rust banner + the HUD
   ```

   One more, if you are debugging the **packaged** app: it fuses `--inspect` off (`03` Â§13.3), so Playwright's Electron driver cannot attach and will simply hang. Use `--remote-debugging-port`, which is what `pnpm test:shell -- --packaged` does.
