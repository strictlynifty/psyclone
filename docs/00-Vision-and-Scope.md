# Psyclone — Vision and Scope

> **Status:** Draft 1. Conforms to [`_SPINE.md`](_SPINE.md). Where this document and the Spine disagree, the Spine wins.
> **Owns:** product thesis, users, non-goals, success criteria. **Does not own:** feature lists (see [`01-Feature-Inventory-and-Prioritization.md`](01-Feature-Inventory-and-Prioritization.md)).
> **Last updated:** 2026-08-05

---

## 1. Product thesis

**Psyclone is a professional, non-destructive raster image editor whose primary contract is that it does not damage your PSD files.**

That is the whole thesis, and it is deliberately narrow. Psyclone is not "Photoshop but free." It is the tool you use when the *file*, not the *app*, is the thing you have to be compatible with — when a layered PSD arrives from a client, an agency, a stock template, a game studio's art pipeline, or a print shop, and it has to leave your machine still being that file.

Everything else in the product — the compositor, the brush engine, the adjustment stack, the tiled storage — exists to make that contract keepable. You cannot round-trip a PSD you cannot render correctly, and you cannot render it correctly without matching Photoshop's blend math, clipping semantics, layer-style model, and gamma-space compositing. The fidelity goal *forces* the engineering.

**Who loses if Psyclone does not exist.** The person who is obliged to work in PSD but is not obliged to Adobe. Concretely:

- The freelancer whose client deliverable is specified as "layered PSD, editable text, styles intact" and who is paying a subscription solely to satisfy that clause.
- The small studio that cannot put a paid seat on the machine of every person who occasionally needs to nudge a layer.
- The team on an air-gapped, regulated, or contract-restricted network where a browser tool with an ad network wired into the bundle is not deployable.
- Everyone currently doing the *round-trip through a second tool* dance: open the PSD in GIMP or Krita, lose the smart objects and layer styles, rebuild them by hand, and hope the client does not notice.

Today those people have exactly one good option — [Photopea](https://www.photopea.com/learn/) — and it is a single-developer, closed-source, ad-supported browser application whose fidelity is excellent and entirely undocumented. That is a fragile monoculture for something people's income depends on. Psyclone's reason to exist is to be the second one, installed locally, with the fidelity claims written down and tested.

---

## 2. Target users

Three personas. The first is the wedge; the other two are why the wedge is worth widening.

### 2.1 Mara — freelance retoucher (the PSD-compatibility refugee) · **PRIMARY**

Windows desktop, Wacom Intuos, colour-critical work for e-commerce and editorial clients. Cancelled her Creative Cloud subscription after a rate cut; needs it back only for file compatibility, not for features.

| Job to be done | Success looks like |
|---|---|
| "Open the client's 14-layer PSD with clipping masks, layer styles and two smart objects, do a 20-minute retouch, and send back a PSD that opens in *their* Photoshop with nothing missing." | No "some features are not supported" dialog on either end. Styles, text, and smart objects survive. The client never mentions the file. |
| "Prove to a client, before I quote, that I can handle their template." | She can point at a published fidelity matrix and a per-file compatibility report rather than saying "should be fine." |
| "Not have my tooling depend on a login, a network, or a subscription renewal." | Installs from a file, runs offline, opens next year without checking in with anyone. |

**Why she is the wedge:** her requirement is binary and testable. Either the file survives or it does not. She will switch on evidence alone, without any feature-parity argument, and she is the only user segment for whom "we are worse than Photoshop at 400 things" is not disqualifying.

### 2.2 Dan — in-house designer / template operator at a 12-person firm · SECONDARY

Owns brand templates. Produces localized and resized variants in bulk. His employer has two Adobe seats and eleven people who occasionally need one.

| Job to be done | Success looks like |
|---|---|
| "Generate 40 localized banner variants from one master PSD without opening it 40 times." | A scripted/batch path: swap text and images by layer name, export PNG/WebP, headless, from a terminal or a CI job. |
| "Let a non-designer colleague fix a typo in a layered file without breaking it." | A tool they can install without procurement approval, that cannot silently flatten the file. |
| "Keep everything on the corporate network." | No cloud document model, no telemetry requirement, no account. |

### 2.3 Priya — illustrator and concept artist · SECONDARY, phase-gated

Windows workstation with a pen display; wants an iPad workflow later. Currently splits work between Photoshop (layer/adjustment power) and Krita or Procreate (brush feel).

| Job to be done | Success looks like |
|---|---|
| "Paint with a pressure-sensitive brush that does not lag or stair-step." | Full tablet sample rate consumed via [`getCoalescedEvents()`](https://developer.mozilla.org/en-US/docs/Web/API/PointerEvent/getPredictedEvents), sustained 60 fps at working canvas sizes. |
| "Keep a genuinely non-destructive stack — adjustments, masks, smart filters — while painting." | Adjustment layers and smart filters that re-open with their parameters, not baked pixels. |
| "Take the same document to an iPad and back." | Same core, same file, redesigned touch UI. Phase 5, not before. |

**Honest note on Priya:** on brush *feel* Psyclone will not beat Procreate or Krita, and on iPad it structurally cannot — a web-canvas app on iPadOS has no access to the native low-latency Pencil path ([R6 §3.8](../research/R6-cross-platform-strategy.md)). She is a user we can serve well on compositing power and non-destructive workflow, and only adequately on latency. We should say so rather than promise otherwise.

---

## 3. Positioning

Honest comparison. Psyclone loses in most columns on day one; the point is that it wins in the one column its primary user is buying.

| | **Psyclone** | Photoshop | Photopea | GIMP | Krita | Affinity (by Canva) |
|---|---|---|---|---|---|---|
| **Price / model** | One-time licence, no account, offline activation *(intended — see OQ-00-01)* | Subscription only; no perpetual licence | Free, ad-supported; sponsor slots are wired into the app bundle ([R5 §6.4](../research/R5-photoshop-features-ui.md)) | Free, GPL | Free, GPL-3 | Free since Oct 2025 under Canva, after the 2024 Serif acquisition ([Wikipedia](https://en.wikipedia.org/wiki/Affinity_Photo)) |
| **PSD fidelity** | **Target: round-trip with opaque preservation of unmodelled data** | Reference implementation, by definition | Strongest third-party; PSD is its *native* model ([R2 §6.2](../research/R2-psd-format-agpsd.md)) — but no published fidelity matrix | Import-only in practice; lossy on styles, smart objects, adjustment layers | Lossy; PSD is a foreign model mapped onto Krita's | Import-oriented; native format is its own |
| **Non-destructive editing** | Adjustment layers, masks, smart objects, smart filters from Phase 3 | Full | Full, including smart-filter masks ([Photopea](https://www.photopea.com/learn/bt-smart)) | GIMP 3.x filter stacks; community verdict "inherently sluggish" ([pixls.us](https://discuss.pixls.us/t/rfc-non-destructive-layer-effects-adjustment-layer-groups-project/36056)) | Filter masks + layer stack; weaker adjustment-layer model | Strong (live filters, adjustment layers) |
| **Performance** | Tiled + GPU from commit one; **unproven** until Phase 5 | Excellent, 35 years of tuning | Good; single-threaded core is its known limit ([R1 §1.5](../research/R1-photopea-gimp-krita.md)) | CPU compositor by configuration; OpenCL off by default ([`gegl-config.c`](https://gitlab.gnome.org/GNOME/gegl/-/blob/master/gegl/gegl-config.c)) | Excellent on CPU; best-in-class tile engine | Excellent, native + Metal |
| **Platform coverage** | Win / macOS / Linux; iPadOS committed for Phase 5 | Win / macOS / iPad / web | Anywhere with a browser — its single biggest advantage | Win / macOS / Linux | Win / macOS / Linux / Android; **iOS blocked by GPL licensing** ([Krita FAQ](https://docs.krita.org/en/KritaFAQ.html)) | Win / macOS / iPad |
| **Offline** | Fully offline, no account, no telemetry requirement | Requires periodic licence check-in | Runs in a browser tab; no install artefact, ads need network | Fully offline | Fully offline | Canva account expectation *(model still settling)* |
| **Extensibility** | Sandboxed script API in Phase 6; **no plugin marketplace, ever** | UXP plugins, huge third-party ecosystem, Actions, ExtendScript | Runs Adobe's own scripting DOM ([Photopea](https://www.photopea.com/learn/scripts)) — a genuine advantage | Script-Fu, Python-Fu, GEGL ops | Python plugins | Limited |

**Where Psyclone loses, stated plainly:** no Camera Raw workspace, no generative AI, no Neural Filters, no CMYK editing before v3, no plugin ecosystem, no mobile phone build, no cloud collaboration, no third-party brush/filter market, no track record, one developer. Anyone choosing on breadth should not choose Psyclone.

```mermaid
quadrantChart
    title Where the PSD-compatibility refugee is stranded
    x-axis Low cost of entry --> High cost of entry
    y-axis Lossy PSD interchange --> Faithful PSD interchange
    quadrant-1 Adobe's territory
    quadrant-2 The gap Psyclone targets
    quadrant-3 Free but lossy
    quadrant-4 Paid but lossy
    Photoshop: [0.88, 0.97]
    Photopea: [0.16, 0.80]
    Psyclone: [0.34, 0.86]
    GIMP: [0.06, 0.24]
    Krita: [0.07, 0.30]
    Affinity by Canva: [0.30, 0.44]
```

---

## 4. The wedge

**Psyclone's day-one differentiator is a published, tested, falsifiable PSD round-trip fidelity contract, implemented by preserving verbatim every part of a PSD it does not understand.**

Not "good PSD support." A contract: a documented matrix of what survives a read → edit → write cycle, a per-file compatibility report shown in the app before you start editing, and a public corpus test whose results ship with each release.

**The mechanism.** Every non-Adobe PSD implementation degrades files by construction, because they parse into a native model and re-serialize from it — so any tagged block, image resource, or descriptor field the parser did not model is silently dropped on save. Photoshop adds new keys every release (`CAI `, `GenI`, `OCIO`, `frgb` are all recent), so **a parse-only design gets worse over time without anyone changing a line of code** ([R2 §6.1](../research/R2-psd-format-agpsd.md)). Psyclone inverts this: unknown tagged blocks, unknown image resources, descriptor `_classID`/`_name`, the Duotone colour-mode blob, and `EngineData` are retained as opaque byte arrays in original order and re-emitted verbatim. Modelled features are edited; unmodelled features are carried. The research calls this "Tier 3 — structural write with opaque preservation," estimates it at 3–4 months, and calls it "the highest-value tier and where most projects should stop" ([R2 §6.3](../research/R2-psd-format-agpsd.md)).

**Why this one and not the others.**

| Candidate wedge | Verdict |
|---|---|
| Offline-first, no account | Real, but not differentiating: GIMP and Krita are already this, and Photopea needs no account either. It is a *table stake* for our users, not a wedge. |
| Genuinely non-destructive stack | Photopea already has adjustment layers, smart objects, and smart filters with masks. We would be matching, not beating. |
| **PSD round-trip fidelity** | **Chosen.** No competitor publishes a fidelity matrix at all — including Photopea ([R2 §6.2](../research/R2-psd-format-agpsd.md)). Opaque preservation is a design decision available on day one, before we have a single filter. It compounds: the harder the file, the bigger our lead. |
| Windows-first pro tablet support | Undermined by the platform. Chromium consumes Windows Ink and does not implement WinTab, so tangential pressure, the upper barrel button and hardware timestamps are simply unavailable to us without a native addon ([Wacom](https://developer-support.wacom.com/hc/en-us/articles/12844630619415-Windows-Ink)). We cannot credibly lead on this in v1. |
| Scriptability | Strong, but Photopea runs *Adobe's own scripting DOM*, which is a better compatibility story than anything we can ship quickly. Phase 6 feature, not a wedge. |

**How the wedge is falsified.** If a 200-file public PSD corpus does not survive read → write → read with 100 % byte-preservation of unmodelled blocks and zero Photoshop warnings on reopen, the wedge has failed and the product's premise needs revisiting. That test is a release gate, not a nice-to-have (see §6, Phase 4).

---

## 5. Scope

```mermaid
graph TB
    subgraph IN["IN — v1 (Phases 0-4)"]
        A["Tiled non-destructive raster editing"]
        B["PSD/PSB read + round-trip write"]
        C["Layers, masks, groups, 27 blend modes"]
        D["Adjustment layers, smart objects, smart filters"]
        E["Brush / selection / transform / type / vector"]
        F["sRGB + Display P3, ICC in/out, 8-bit"]
    end
    subgraph LATER["LATER — Phases 5-6, and one gated option"]
        G["iPadOS shell + touch UI"]
        H["16/32-bit, CMYK read, soft proofing"]
        I["Actions, sandboxed script API, CLI"]
        J["RAW, PDF, EXR import"]
        Q["Collaborative design<br/>Phase 7 — GATED, not committed"]
    end
    subgraph OUT["OUT — not built, not planned"]
        K["Video / timeline / animation"]
        L["3D"]
        M["Cloud collaboration + cloud documents"]
        N["Phone form factor"]
        O["Plugin marketplace"]
        P["Generative AI in v1"]
    end
    IN --> LATER
    OUT -.->|"explicitly excluded"| IN
    style IN fill:#1f2937,color:#fff
    style OUT fill:#7f1d1d,color:#fff
    style LATER fill:#374151,color:#fff
```

### 5.1 In — v1

Tiled, copy-on-write document model with mipmaps and disk scratch · pixel / adjustment / fill / shape / type / smart-object / group layers · all 27 blend modes plus Pass Through · layer and vector masks, clipping masks · all 10 layer styles · blend-if, knockout, isolation · smart filters with a shared filter mask · the full selection system through Quick Mask and channel save/load · brush, eraser, clone, healing, gradient, bucket, dodge/burn/sponge · the core adjustment set as both destructive commands and adjustment layers · transform incl. warp · point/paragraph/on-path type · pen and shape tools with boolean ops · PSD, PSB, PNG, JPEG, TIFF, WebP, GIF, BMP and the native `.psy` · sRGB and Display P3 with ICC assign/convert · history with tile-granular undo · guides, grid, rulers, snapping · workspaces, dockable panels, customizable shortcuts.

### 5.2 Later — phase-gated, committed in principle

iPadOS shell and a redesigned touch UI (Phase 5) · 16-bit and 32-bit pipelines (Phase 5–6) · CMYK **read-only**, Lab, Indexed, Duotone (Phase 6) · soft proofing and gamut warning with our own colour transforms (Phase 6) · Actions record/play/batch and a sandboxed TypeScript scripting API (Phase 6) · headless CLI (Phase 6) · RAW via a native decoder, PDF import, SVG in/out, EXR/HDR (Phase 6) · Liquify, Blur Gallery, Vanishing Point (Phase 6).

**Collaborative design tooling — Phase 7, gated, and not committed.** Boards on an infinite canvas, vector design, layout, components, tokens, real-time multiplayer: a Figma/Penpot-class capability. It sits here rather than in §5.3 because Spine **A7** rules that the *option* is worth preserving — the ten cheap architectural items in [R7 §4.1](../research/R7-collaborative-design-tools.md) cost ~2–5% of Phases 0–4 and each improves the raster editor on its own merits — while the *product* is a second product and is not being built. **This is an option being preserved, not a commitment**: there is no date, no promise, and the default answer at gate G5 ([`09` §6.5](09-Implementation-Roadmap.md)) is no. Scope, estimate and the reasons against are in [`14-Collaborative-Design-Platform.md`](14-Collaborative-Design-Platform.md).

### 5.3 Out — genuinely out

These are not "later." They are decisions. Reopening any of them requires an ADR.

| Excluded | Why |
|---|---|
| **Video, timeline, frame animation** | Spine §0 non-goal. Photopea *exceeds* Photoshop here; we will not compete on it, and it doubles the document model's complexity for a user we are not serving. |
| **3D** | Adobe discontinued Photoshop's 3D features beginning with v22.5 (2021) — the exact removal version is unverified — and Substance 3D Viewer was discontinued 2025-10-16 ([Adobe](https://helpx.adobe.com/photoshop/kb/3d-faq.html)). Building it would be parity with a product that no longer exists. |
| **Cloud collaboration, cloud documents, comments, version history** | Requires a server, an account system, and an ongoing operating cost. Photopea's entire hosting bill is ~$50/year because it has no server ([Failory](https://www.failory.com/interview/photopea)); that is a competitive advantage we intend to copy. **Unchanged by A7.** §5.2's gated Phase 7 option is about *the shape of the document model*, not about running a service; any outcome at gate G5 that puts a server in the product reopens this row and needs an ADR, exactly as this section says. |
| **Phone form factor** | Spine §0 non-goal. Desktop-density UI on a phone is not a port, it is a different product. |
| **Plugin marketplace** | Spine §0 non-goal. A marketplace means a review process, a signing infrastructure, an API compatibility promise, and a security surface — for one developer. The sandboxed script API in Phase 6 covers the actual need. |
| **Generative AI in v1** | Every credible feature here needs a model, a dataset, an inference runtime and ongoing weights hosting. See [`01` §11](01-Feature-Inventory-and-Prioritization.md) for the per-feature verdict. Shipping a bad version of this is worse than not shipping it. |
| **Camera Raw as a full non-destructive raw workspace** | A product inside a product. Photopea does not have one either. RAW *decoding* to a flat layer is in scope for Phase 6; a raw develop module is not. |

---

## 6. Success criteria

Per phase. All are pass/fail and instrumented in CI where possible. Reference hardware: **"2021 laptop"** = 4-core x86-64 mobile CPU, integrated GPU, 16 GB RAM, 1× 1080p display, Windows 11. **"Reference iPad"** = an iPadOS 26 device with 8 GB RAM.

### Phase 0 — Foundations
- `psyclone-core` builds to `wasm32-unknown-unknown` **and** a native `.node` addon from one workspace, in CI, on all three desktop OSes.
- A signed, installable artefact is produced for Windows, macOS and Linux by an unattended pipeline.
- A round-trip UI → core → UI message completes in **< 2 ms p99** on the reference laptop.

### Phase 1 — Core Engine
- **Blend correctness:** each of the 27 blend modes matches a Photoshop-generated reference PNG within **±1/255 per channel** on a 512×512 chart, at opacity ∈ {100, 50} % × fill ∈ {100, 50} %, in gamma-encoded sRGB.
- **Clipping and groups:** the pass-through, isolated-group, clipping-mask, and knockout cases each match a reference PSD render within the same tolerance.
- **Open speed:** a 12-layer 4000×4000 client PSD with clipping masks and layer masks opens, composites and displays in **< 3 s** on the reference laptop, cold cache.
- **Memory:** the same document holds a steady-state working set **< 700 MB**.

### Phase 2 — Editing MVP
- **Brush:** sustained **60 fps** with a 64 px soft round brush on a 2048×2048 canvas at 100 % zoom on the reference laptop, measured over a 30 s continuous stroke, with no frame exceeding 33 ms.
- **Latency:** median pen-down-to-pixel latency **≤ 32 ms**, measured by timestamp instrumentation against `getCoalescedEvents()` samples on a 200 Hz tablet.
- **Undo:** an undo step over a 512×512 painted region costs **< 5 MB** and completes in **< 16 ms**.
- **No data loss:** a 60-minute scripted fuzz session of random tool operations ends with a document that saves and reloads identically.

### Phase 3 — Pro Features
- All 10 layer styles render within **±2/255** of Photoshop references across a 40-case parameter sweep.
- Smart filters re-open with their original parameters, reorder correctly, and share one filter mask, on a 12-filter stack.
- A 60-layer document with 20 adjustment layers stays interactive: **< 100 ms** to first pixel after any parameter change, at fit-on-screen zoom.

### Phase 4 — Fidelity (**the wedge gate**)
- **200-file public PSD corpus:** read → write → read preserves **100 %** of unmodelled tagged blocks, image resources and descriptor identity fields **byte-exactly**.
- **Zero** of those 200 files produce a warning, repair prompt or error when reopened in Photoshop.
- The published fidelity matrix has a row for every PSD feature in the corpus, marked *edited* / *preserved* / *lost*, and no row is wrong.
- PSB files up to 100 000 px on the long edge open and re-save.

### Phase 5 — Performance / iPad
- Reference iPad: a 12-layer 4000×4000 document is editable with a working set **< 400 MB** and survives a 30-minute soak with **zero** content-process terminations.
- Desktop: a 12 000×12 000, 40-layer document is pannable and zoomable at **≥ 30 fps** with scratch-backed tiles.
- Zoomed-out compositing uses the mip pyramid: rendering at 12 % zoom costs **< 20 %** of the time of rendering at 100 %.

### Phase 6 — Ecosystem
- A headless CLI processes **500 PSD files** (open, replace a named text layer, export PNG) unattended with zero crashes and a bounded memory ceiling.
- The script API cannot read the filesystem or open a network socket outside an explicit, user-granted capability.

---

## 7. Constraints and realities

**The honesty clause applies here first.** Per Spine §7: Photopea, the best-in-class solo raster editor, written by one person in the fastest-to-write stack available with no build system and no framework, took **roughly five years of full-time work** to become excellent ([Failory](https://www.failory.com/interview/photopea)). Psyclone, with a Rust core, is not faster than that to parity. Every date in this document is a *"usable X by month N"* claim, never a *"parity by month N"* claim.

**The cost model.** The chosen architecture — TypeScript/Electron UI with a Rust core behind a coarse FFI boundary — carries a **1.3–1.6× multiplier** on desktop MVP versus pure TypeScript, i.e. roughly **7–10 months** rather than 5–7, in exchange for a **1.2–1.8×** rather than **2.5–4.0×** multiplier on the iPad build ([R6 §5](../research/R6-cross-platform-strategy.md)). We are deliberately spending ~3 months now to avoid an 8–14 month engine rewrite at month 18.

**AI assistance does not change the shape of the estimate.** It is strong on TypeScript panels, Rust boilerplate, `wasm-bindgen` glue and shader translation. It is weak on exactly the work that dominates the schedule: tiled-compositor races, WebKit content-process death, undocumented PSD layer resource blocks, and provably-correct colour management. Do not let a large multiplier on the easy 40 % suggest the hard 60 % moved.

**The iPad memory ceiling is a hard physical constraint, not a tuning problem.**
- `wasm32` caps the address space at **4 GB** regardless of device ([V8](https://v8.dev/blog/4gb-wasm-memory)), and Safari has not shipped Memory64.
- WebKit's content process runs a memory-pressure ladder: conservative at 50 %, **strict at 65 % — where it deletes all compiled JavaScript** — and kill at 100 % ([Catch Metrics](https://www.catchmetrics.io/blog/deep-dive-ram-internals-webkit)). The app gets *slower* before it dies.
- Photopea's own field report: Safari kills it above ~1 GB, affecting 150 000+ users ([@photopeacom](https://x.com/photopeacom/status/1244899993477165056?lang=en)).
- iOS additionally enforces a separate canvas memory cap.

This is why Spine constraints C1–C6 (tiling, mipmaps, hard-budgeted LRU, scratch store, COW) are non-negotiable from commit one. Retrofitting them is a rewrite.

**Two further realities worth stating before anyone is surprised by them.**
- **Colour management cannot be delegated to Chromium.** Chromium approximates the display ICC profile as a parametric colour space; LUT-based profiles from hardware calibrators are not applied faithfully, and `IsColorSpaceAccurate()` is not exposed to JS ([R4 §5](../research/R4-electron-gpu-constraints.md)). Calibrated-monitor soft proofing requires us to own the whole transform chain and read the ICC profile through a native addon. Budget it as a subsystem, not a setting.
- **PSD is a multi-month subproject in any language.** `ag-psd` has had 11 years and 249 commits and still lacks CMYK, recompositing and text rendering ([R2 §5](../research/R2-psd-format-agpsd.md)). We adopt it (ADR-008) precisely because writing our own is worse.

---

## 8. Legal and IP posture

**The governing principle: functional equivalence is legal; copying expression is not.** Psyclone reimplements *behaviours* — what a Multiply blend computes, what a feathered selection means, what a layer style is — from public documentation, published specifications and clean-room observation. It ships none of Adobe's expression.

**Never, under any circumstance:**

| Prohibited | Note |
|---|---|
| Adobe icons, cursors, splash art, UI graphics, or any redrawn-but-recognizable derivative | Icons are copyrightable expression. Ours are original or from a permissively licensed set. |
| Adobe code, decompiled or otherwise, including any Adobe SDK or plugin binary | |
| Adobe trademarks in UI strings, marketing copy, store listings, filenames, or class names | Per Spine §0: **"Psyclone" is never described as "Photoshop"** in shipped strings. No "Photoshop-compatible" claim in the UI. |
| Bundled Adobe presets, brushes (`.abr`), actions (`.atn`), gradients, patterns, styles (`.asl`), or colour books (PANTONE and similar are separately licensed) | |
| Adobe font software, or Adobe's ICC profiles beyond what is redistributable | |

**Explicitly permitted, and central to the product:**

- **Reverse-engineering Adobe's file formats for interoperability.** Reading and writing PSD/PSB, and parsing `.abr`, `.atn`, `.asl`, `.csh`, `.ase` to *interoperate with a user's own files*, is interoperability work. We ship the *decoder*, never Adobe's *content*.
- **Implementing documented behaviour** from the [Photoshop File Formats Specification](https://www.adobe.com/devnet-apps/photoshop/fileformatashtml/) and Adobe's public help pages.
- **Nominative reference outside the UI** — documentation and comparison material may state factually that Psyclone reads PSD files, without using Adobe marks as our own branding.

**Third-party licence hygiene.** GPL-licensed code is not vendored: Krita and GIMP are *conceptual* references, read for architecture, never copied. (Krita's own FAQ notes GPL-3 is what blocks it from the iOS App Store — a live demonstration of why licence discipline matters to our roadmap.) Every dependency's licence is recorded in an SBOM generated in CI, and copyleft dependencies are rejected at the lockfile level.

**Market signal — the Affinity outcome.** Affinity was the best-executed independent Photoshop competitor of the last decade. Serif was acquired by Canva in 2024; in October 2025 the three Affinity apps were discontinued and replaced by a single free "Affinity by Canva" ([Wikipedia](https://en.wikipedia.org/wiki/Affinity_Photo)). Two conclusions we should hold simultaneously: (a) there is enough demand in this space to make an independent competitor acquisition-worthy; (b) the perpetual-licence independent-editor business ended in acquisition and a free rebrand, which means the price umbrella Psyclone was going to shelter under just moved. Our positioning must survive a *free* Affinity, which is another reason the wedge is fidelity and not price.

---

## 9. Open questions

| ID | Question | Owner | Decide by |
|---|---|---|---|
| OQ-00-01 | Business model: one-time licence, tiered paid/free, or donation-funded? A free Affinity changes the calculus. Affects account requirements, update policy, and whether a licence server exists at all. | Product | End of Phase 2 |
| OQ-00-02 | Does the fidelity contract become a *public, versioned* document with per-release corpus results, or an internal test gate only? The wedge is much weaker if it is not published. | Product | Phase 4 start |
| OQ-00-03 | Which 200 PSD files constitute the public corpus, and are they all redistributable? A corpus we cannot ship is a claim we cannot verify. | Engineering | Phase 3 |
| OQ-00-04 | Does the in-app per-file compatibility report ship in v1 (before Phase 4 fidelity work lands), or would showing it early damage trust? | Product / UX | Phase 2 |
| OQ-00-05 | Native `.psy` format: a PSD superset (maximum interop, inherits PSD's warts) or an independent tiled container (better performance, another converter to maintain)? | Engineering | Phase 1 |
| OQ-00-06 | Windows tablet: do we ship a WinTab native addon to recover tangential pressure, barrel button and hardware timestamps, or accept the Windows Ink feature set and document the gap? | Engineering | Phase 3 |
| OQ-00-07 | Linux: do we ship WebGPU-required builds and let older Mesa users fall back to WebGL2, or gate on a minimum driver? Linux is the WebGPU laggard. | Engineering | Phase 2 |
| OQ-00-08 | Do we ever accept a paid third-party filter/brush ecosystem, given "no plugin marketplace" is a hard non-goal? If not, say so publicly so nobody builds against us. | Product | Phase 6 |
| OQ-00-09 | Telemetry: none at all, or opt-in crash reporting only? "No account, no telemetry" is part of the pitch to Dan's employer; crash data is how a solo dev survives. | Product | Phase 2 |
| OQ-00-10 | Accessibility commitment level for v1 — keyboard-complete operation is achievable; full screen-reader support of a canvas app is a research project. What do we promise? | Product / UX | Phase 3 |
| OQ-00-11 | iPadOS distribution: App Store only, or App Store plus an EU alternative channel? Affects the licence model in OQ-00-01. | Product | Phase 5 |

---

## 10. Document conformance

This document asserts nothing that contradicts [`_SPINE.md`](_SPINE.md). Specifically it inherits: the Windows-primary/macOS/Linux v1 platform set and the iPadOS commitment (§0), the portable-Rust-core decision (§1, ADR-001), the tiled/mipmapped/budgeted/scratch-backed constraints C1–C8, the gamma-space blending rule (C8, ADR-009), the version targets (§5), and the honesty clause (§7). Feature-level detail belongs in [`01-Feature-Inventory-and-Prioritization.md`](01-Feature-Inventory-and-Prioritization.md); nothing here should be read as a feature commitment beyond §5.
