# Human-required checklist

Things an agent **cannot** finish honestly without you (licence, hardware, or a real Photoshop install).  
Agents keep shipping everything else; this list is so nothing important is lost after context compresses.

**Last updated:** 2026-08-08 · Live product: https://ps.strictlynifty.xyz · Memory: `docs/AGENT-MEMORY.md`

---

## How to use this

1. Work top-down when you have time — **Phase 3 product-complete** is gated mainly by items **A–C**.
2. Do **not** let an agent “bless” goldens from its own output (Spine / CLAUDE rule).
3. When you finish an item, tick it here and note the path or machine you used.

---

## A. Style goldens (Phase 3 exit #1)

**What it is**  
We need Photoshop-rendered reference images for ~40 layer-style cases so we can claim **±2/255** match.

**Why not automated**  
Goldens must come from **Adobe Photoshop**, not from Psyclone regenerating itself (that would make the suite tautological).

**What already exists**

| Piece | Where |
|-------|--------|
| Case emitters / candidates | `style-emit-candidates` → `case-NN.out.rgba` |
| Checksum handoff | `manifest-candidates.mjs` |
| Determinism + FNV harness | core style tests |

**What you do**

1. Open the candidate / case docs (or rebuild candidates if instructed by `docs/PHASE3-EXIT.md`).
2. In **Photoshop**, render each case to a flat RGBA buffer (same size/order as the harness expects).
3. Save as `case-NN.rgba` (or the path the harness documents — keep naming consistent).
4. Drop files where the fidelity suite reads goldens (see style golden layout under `tests/golden` / tools notes).
5. Run the style ±2/255 gate; only then can Phase 3 exit #1 go **Pass**.

**Done when**  
All 40 cases pass ±2/255 vs PS goldens in CI or local fidelity run.

---

## B. Font / glyph proof on 3 OSes (Phase 3 exit #6)

**What it is**  
Prove “zero tofu” for emoji + CJK fallback stacks on **Windows, macOS, and Linux** — not just the Windows host we already exercise.

**Why not automated here**  
Needs real OS font installs and a run of the host glyph report per platform.

**What already exists**

- Cluster itemize + notdef walk + multi-script policy  
- Missing Fonts dialog + ink probe  
- **Windows host PASS** path  
- `report-host.mjs` (per-OS report entry point)

**What you do**

1. On each of **Windows / macOS / Linux**: install a normal desktop font set that includes emoji + CJK (or document what is installed).
2. Run the host glyph report (`report-host.mjs` or the path documented in font/fallback tooling).
3. Attach or commit the three reports (or store under `docs/` / `bench/` as the project already does for other measurements).

**Done when**  
Three OS reports show no tofu for the agreed emoji+CJK sample strings.

---

## C. Packaged Electron kill recovery (Phase 3 exit #9)

**What it is**  
Kill the **packaged** app mid-stroke and prove recovery offers / journal restore still work (content process / taskkill), not only unit + FS kill e2e.

**Why not automated here**  
Needs a built installer/package and OS process kill against the real shell.

**What already exists**

- planRecovery, auto-checkpoint, dual-write, tab-hide checkpoint  
- RecoveryOffer UI  
- FS kill e2e (non-packaged) PASS  

**What you do**

1. `pnpm package` (or project package script) on your machine.
2. Launch the packaged app, start a brush stroke, **force-kill** mid-stroke (Task Manager / `taskkill` / equivalent).
3. Relaunch; confirm recovery offer appears and restore matches expectation.
4. Note OS + build id in this file or `docs/PHASE3-EXIT.md`.

**Done when**  
Documented kill→recover path on at least one packaged desktop OS (ideally Win primary).

---

## D. B.1 performance budgets (Phase 5 honesty)

**What it is**  
Official **B.1** budgets on the formal **B.4.6 reference laptop** profile. Current machine measurements are informative; agents must not mark B.1 **PASS** without that host.

**What already exists**

- Interactive ROI measured on Ryzen 5 1600 (paint-host)  
- `tools/interactive-budget/measured.json`  
- Phase 5 report keeps B.1 as **GAP** on purpose  

**What you do**

1. Run the B.1 / interactive-budget suite on the **reference** laptop defined in `08` B.4.6.
2. Commit or attach `measured.json` (or successor) from that machine.
3. Only then flip B.1 honesty from GAP → Pass/Fail with numbers.

---

## E. ADR-025 codec / dep admissions

**What it is**  
Policy gate before adding heavy native/WASM codecs or abandoned-risk deps.

| Format / lib | Status | Your call |
|--------------|--------|-----------|
| **Core JPEG** (e.g. zune-jpeg) | Host opens via browser ImageBitmap; core sniffs only | Admit dep under ADR-025 or keep host-only |
| **AVIF / APNG** | Sniff only | Admit decoder or stay deferred |
| **EXR** | Deferred (32-bit / OpenEXR class) | Admit after 32-bit path + dep test |
| **resvg** (full SVG) | Path geometry only today | Admit for true SVG shapes/raster |
| **qcms / lcms2 full ΔE** | Convert is matrix MVP-0 | Optional later colour fidelity |

**What you do**  
For each: apply ADR-025’s “if abandoned tomorrow…” test, pick tier, then allow an agent to implement.

---

## F. Photoshop human open gate (Phase 4 fidelity)

**What it is**  
Open a **fixed ~20-file subset** of our PSD exports in real Photoshop; confirm no repair dialog / comps/artboards behave.

**What already exists**  
Synthetic 200-file corpus, opaque preserve gates, 1065+cmls comps, artboard export nest.

**What you do**  
1. Export a short list from Psyclone (or pick from corpus).  
2. Open in PS; note repair prompts, broken comps, missing pixels.  
3. File bugs or mark green in `docs/PHASE4-PROGRESS.md`.

---

## G. iPad / macOS packaging (Phase 5+)

**What it is**  
Capacitor / XCFramework / App Store posture needs a Mac and human signing.

**Agent scope**  
Code and docs only until you have a Mac signing pipeline.

---

## H. Optional / later product gates

| Item | Note |
|------|------|
| **Content-Aware Fill** | Phase 6 menu item; **CAF OUT** unless §6.6 gate says yes |
| **CLI real EngineData text replace** | CLI 500 is structural open + stub PNG; full “replace named text layer” needs richer headless ingest |
| **Public PS-authored corpus growth** | Synthetic 200 ≠ Adobe-provenance corpus |

---

## Quick “can I ship product-complete Phase 3?”

| Gate | Human? | Today |
|------|--------|--------|
| #1 styles ±2/255 | **Yes — goldens** | Partial (emit only) |
| #6 zero tofu 3 OS | **Yes — 3 machines** | Windows strong |
| #9 packaged kill | **Yes — package + kill** | Code strong, package open |
| #3 interactive &lt;100 ms | Mostly measured | Pass (paint-host ROI) |
| Rest of #2/#4/#8/#10/#11 | Agent | Pass / demoted as noted |

**Honest answer today:** Phase 3 is **not** product-complete until **A + B + C** (or explicit waivers).

---

## Agent standing order (for future sessions)

- Keep coding unblocked residual and later-phase surface area.  
- **Never** self-bless style goldens.  
- **Never** flip B.1 or Phase 3 product-complete without evidence from this list.  
- Point humans at **this file** first.
