# 14 — Collaborative Design Platform

> **Owns:** the ruling on whether Psyclone offers Figma/Penpot-class collaborative UI/UX design and prototyping, where that capability would sit, what we adopt *now* to keep the option open, what we deliberately do not build, and the gate that would have to pass before any of it starts.
> **Must not duplicate:** the document tree and `.psy` format (`04` §3, §5, §9), the core boundary and history architecture (`03` §6, §9), the phase table and gates G1–G5 (`09` §2, §6), the in/later/out scope (`00` §5). Where this document restates one of those, that document governs.
> **Status:** **NOT NORMATIVE, and not a roadmap item.** The normative form of §1.1's ruling is [`_SPINE.md` §2a amendment **A7**](_SPINE.md), with ADR-029…ADR-033; where this document and A7 differ, **A7 wins and this document is a bug.** Nothing here adds a feature to v1, changes a phase in `09` §2, or reopens `00` §5.3. Its §5 describes work that is *already justified by the raster editor on its own merits*; everything else is contingent on a gate that has not been scheduled.
> **Primary source:** [`R7-collaborative-design-tools.md`](../research/R7-collaborative-design-tools.md). Every factual claim below about Figma, Adobe XD or Penpot comes from R7 and is cited to it. R7's `[UNVERIFIED]` marks are carried forward verbatim.

---

## 1. Status and strategic position

### 1.1 The ruling

> **Take the options, don't take the product.**

Collaborative vector design is **a second product wearing the same binary** — [R7 §4.5](../research/R7-collaborative-design-tools.md)'s verdict, reached from an honest reuse ratio of **15–25%** that is concentrated entirely in the parts users do not perceive as "Figma" ([R7 §3.4](../research/R7-collaborative-design-tools.md)).

Therefore:

1. **It goes to Phase 7**, a phase that does not exist in [`09` §2](09-Implementation-Roadmap.md)'s table and is created here only as a *label for gated work*. Phase 7 is explicitly conditioned on the raster editor having shipped (end of Phase 4, expected month 25) **and** having found a market. `09` §2's phase list remains 0–6 and is unchanged by this document.
2. **R7's Tier 1 (items 1–6) and Tier 2 (items 7–10) cheap options are adopted now**, in Phases 0–4, because they cost roughly **2–5% additional effort** ([R7 §4.5](../research/R7-collaborative-design-tools.md) point 6) and **every one of them improves the raster editor on its own merits**. §5 enumerates them with an honest per-item raster justification.
3. **We are buying an option, not a product.** We do not roadmap it, do not market it, do not promise it, and do not mention it in a release note. [R7 §4.2](../research/R7-collaborative-design-tools.md) item 14 states the rule directly: *the option is worth having and worth not announcing.*

**A note on numbering.** R7 was written against a six-phase mental model and says "Phase 6" throughout §4.3 and §4.4, labelling the sub-phases 6a–6f. Psyclone's Phase 6 is *Ecosystem* — scripting, actions, CLI, the format long tail ([`09` §2](09-Implementation-Roadmap.md)) — and is unrelated. Everything R7 numbers 6 is renumbered **7** here, and 6a–6f become **7a–7f**. This is a relabelling only; no scope moved.

**Do not relitigate the ruling.** It was made with R7 in hand. What would reopen it is named in §8's gate, and nothing else.

### 1.2 The calibration, stated bluntly

The estimates below are the whole argument. Read them before forming an opinion.

| Datapoint | Detail | Source |
|---|---|---|
| **Figma** | Founded ~2012, **closed beta 2015**, public launch 2016 — roughly **four years of a funded team before general availability**. | [R7 §4.4](../research/R7-collaborative-design-tools.md), [Five years of Figma](https://www.figma.com/five-years-of-figma/), [Contrary Research](https://research.contrary.com/company/figma) |
| **…and what that product did not have** | The 2016 launch shipped with **no auto layout** (2019), **no variants** (2020), **no branching** (2021), **no variables/modes** (2023), **no Dev Mode** (2023), **no motion** (2026). | [R7 §4.4](../research/R7-collaborative-design-tools.md) |
| **Penpot** | **$8M Series A, Sept 2022** (Decibel), plus a **€2M Spanish government investment, July 2026**. With that funding and a full-time team: flex layout 2023, CSS Grid + new component system 2024, variants 2025, Rust/WebGL renderer beta 2026. | [R7 §4.4](../research/R7-collaborative-design-tools.md), [TechCrunch](https://techcrunch.com/2022/09/27/penpot-inks-8m-as-signups-for-its-open-source-spin-on-figma-jump-5600-after-adobes-20b-acquisition-move/), [Thursday Daily Bulletin](https://www.thursdaydailybulletin.es/en/2026/07/18/spain-boosts-technological-sovereignty-with-a-e2-million-investment-in-penpot-for-web-and-app-design/) |
| **…and what Penpot still does not have** | **No vector networks. No conditional prototyping.** After a decade of the category existing and four years of funded full-time work. | [R7 §4.4](../research/R7-collaborative-design-tools.md) |
| **Adobe** | The largest creative-software company on earth **could not make XD competitive**, disinvested, tried to buy the winner for **$20B**, and paid **$1B** to walk away when regulators blocked it. | [R7 §1.1](../research/R7-collaborative-design-tools.md), [The Register](https://www.theregister.com/2024/01/31/adobe_no_plans_to_invest/) |

**R7's estimate for us.** A single-player design tool at roughly *"Penpot circa 2023"* is **~20–34 months of full-time solo work**, and is *not yet collaborative*. Adding real-time sync takes a credible collaborative MVP to **~30–50 months — three to four years, solo, full-time** — **on top of** the raster editor's own 24–42 months ([R7 §4.4](../research/R7-collaborative-design-tools.md); [`09` §7.1](09-Implementation-Roadmap.md)). These figures already assume AI assistance (§7.3).

### 1.3 The realistic failure mode

Not schedule slip. [R7 §4.4](../research/R7-collaborative-design-tools.md) names it precisely:

> **The realistic failure mode is not "it takes 5 years instead of 3" — it is "abandoned at 70% complete, having also stalled the raster product."**

This is the same class of risk [`09` §7.5](09-Implementation-Roadmap.md) item 5 already identifies as *the most likely* thing to end Psyclone: solo-project attrition over a horizon longer than most solo projects survive. A second product bolted onto an unfinished first one does not add risk linearly; it converts a bounded 33-month project into an unbounded one, and it does so at exactly the moment (post-Phase-4, first revenue, first users) when finishing the first product matters most.

### 1.4 What "buying an option" means, precisely

An option is worth its premium when the premium is small **and** the underlying asset has independent value. Both hold here:

- **The premium is 2–5% of Phases 0–4** ([R7 §4.5](../research/R7-collaborative-design-tools.md) point 6).
- **The underlying asset has independent value:** every Tier 1/Tier 2 item in §5 makes the *raster editor* smaller, faster, more testable or more preservable — which is why §5's table carries a raster-benefit column and why an item that failed that column would not be on the list.

The corollary matters as much: **an option is not a plan.** Nothing in §5 obliges us to exercise it, and §6 lists what stays expensive no matter how well we do §5. If the raster editor ships and nobody asks for this, the correct outcome is that the option expires unexercised, having already paid for itself.

---

## 2. Competitive analysis

Condensed from [R7 Part 1](../research/R7-collaborative-design-tools.md) into the form that supports a decision.

### 2.1 The three products, characterised

**Figma — the decade-compounded incumbent.** Document is a tree of objects, *"similar to the HTML DOM"*, exposed to plugins as a scenegraph rooted at a `DocumentNode` ([R7 §1.2](../research/R7-collaborative-design-tools.md), [multiplayer blog](https://www.figma.com/blog/how-figmas-multiplayer-technology-works/)). Distinctive in four places: **vector networks** (a general graph, not a chain of nodes), **variant matrices with component properties**, **variables with modes** and tree-inherited resolution, and **conditional prototyping with variables and expressions**. Still shipping aggressively in 2026: **Figma Motion** (timeline/keyframes, June 24 2026), **Code Layers** (executable code as a layer type, early access July 2026), a **Design Agent** with MCP connectors ([R7 §1.6, §1.7](../research/R7-collaborative-design-tools.md), [Config 2026 roundup](https://webdeveloper.com/news/figma-config-2026-motion-design-agent/)).

**Adobe XD — a zombie.** Adobe's own words: *"Adobe XD is currently in maintenance mode to support the needs of existing customers"* and *"Adobe has no plans to further invest in the product."* Maintenance mode since **May 2023**; the XD team dissolved per internal sources; ~$15–17M/year revenue; no longer sold standalone to new customers; still carries a "beta" label in Creative Cloud. **No formal EOL date has been announced** — Adobe's own product overview page still shows no discontinuation notice as of 2026 ([R7 §1.1](../research/R7-collaborative-design-tools.md), [The Register](https://www.theregister.com/2024/01/31/adobe_no_plans_to_invest/), [Mapsoft](https://mapsoft.com/adobe-xd-end-of-life/), [Adobe XD overview](https://helpx.adobe.com/xd/desktop/introduction/adobe-xd-overview.html)). R7's framing is the right one: XD is *"included as a design-space datapoint, not as a live competitor."* Adobe disinvested **before** the Figma deal, by their own account, lost the acquisition to regulators, and then did **not** revive XD.

**Penpot — the open-source floor.** Server-authoritative Clojure/JVM + PostgreSQL + Redis + WebSocket, shapes as a flat UUID-keyed map, classical Bézier paths, an *actual* CSS Grid and Flex implementation rather than an analogue, DTCG-native design tokens, an open documented `.penpot` container (ZIP + JSON), and a new Rust + WASM + Skia **tile-based** renderer in beta 2026 ([R7 §1.2, §1.3, §1.5, §1.9, §2.3](../research/R7-collaborative-design-tools.md)).

### 2.2 Penpot is MPL-2.0, not AGPL — and that changes the option space

[R7's executive summary item 1](../research/R7-collaborative-design-tools.md) verified this from the repository's own `LICENSE` file ([LICENSE](https://raw.githubusercontent.com/penpot/penpot/develop/LICENSE), [repo](https://github.com/penpot/penpot)). It corrects an assumption that was load-bearing in the opposite direction.

**Why it matters strategically.** MPL-2.0 is **file-level copyleft**. Its obligation attaches to the MPL-covered *files* you modify, not to the work as a whole, and it explicitly **permits combination with proprietary code** in a "Larger Work". AGPL would have done the opposite: any network-facing derivative would carry a source-disclosure obligation over the combined work, which for a commercial desktop product with a possible future service component is a hard stop.

**What that permits, concretely** ([R7 §4.5](../research/R7-collaborative-design-tools.md) point 9):

- Studying and implementing against Penpot's **`.penpot` format** — ZIP + JSON, documented, with a published browser-based inspector ([format docs](https://help.penpot.app/user-guide/export-import/penpot-file-format/)).
- Implementing against their **change-operation vocabulary** (`changes.cljc`, itemised in §4.3 below) and their **`touched`-flag component sync model**, both of which are documented and open.
- Selectively vendoring Penpot's *design* is legally clean in a way AGPL would not be.

**What it does not permit, and the practical limits:**

- MPL requires releasing modifications **to MPL-covered files**. Vendoring a Penpot file and editing it carries that obligation.
- Penpot's **trademarks and hosted-service assets are separate** from the code licence.
- Practically, **vendoring Clojure into a Rust/TypeScript codebase is a non-starter** regardless of licence. The value here is the *data model and the documented format*, not the code.

**The conclusion R7 draws, which we adopt:** if Phase 7 ever happens, **start from Penpot's data model rather than reinventing it.** And independent of Phase 7, `.penpot` import is a legitimate, cheap interop target for the raster product (§9.1).

### 2.3 The feature intersection — the true MVP surface

Everything all three ship. This is the floor: a design tool missing any of these is not in the category ([R7 §1.10](../research/R7-collaborative-design-tools.md)).

| Capability | Figma | Penpot | XD |
|---|:-:|:-:|:-:|
| Pages / multi-page documents | ✅ | ✅ | ✅ (artboard-based) |
| Boards / frames / artboards | ✅ Frames | ✅ Boards | ✅ Artboards |
| Layer tree with groups | ✅ | ✅ | ✅ |
| Rect / ellipse / path / text / image primitives | ✅ | ✅ | ✅ |
| Boolean operations | ✅ | ✅ (`:bool` shape type) | ✅ |
| Masks, clipping | ✅ | ✅ | ✅ |
| Fills / strokes / gradients / shadows / blurs | ✅ | ✅ | ✅ |
| Blend modes | ✅ | ✅ | ✅ |
| Constraints (pin/scale on resize) | ✅ | ✅ | ✅ |
| Some auto-layout / stack system | ✅ Auto Layout | ✅ Flex + Grid | ✅ Stacks |
| Reusable components + instances + overrides | ✅ | ✅ | ✅ |
| Shared styles / assets library | ✅ | ✅ | ✅ (CC Libraries) |
| Prototyping: link frames, transitions, overlays | ✅ | ✅ | ✅ |
| Comments on canvas | ✅ | ✅ | ✅ |
| Inspect / handoff view | ✅ Dev Mode | ✅ Inspect | ✅ Design Specs |
| Plugin API | ✅ | ✅ | ✅ |
| SVG + PNG export | ✅ | ✅ | ✅ |
| Real-time multiplayer editing | ✅ | ✅ | ✅ co-editing |

Psyclone as specified today has, from that list: a layer tree with groups, masks and clipping, fills/strokes/gradients/shadow-and-blur effects, blend modes, boolean operations on shape layers, PNG export, and a plugin seam. It has **none** of: boards on an infinite canvas, auto-layout, components/instances, shared libraries, prototyping, comments, inspect, SVG export, or multiplayer. That is the honest starting position, and it is roughly what R7 §3.4 predicts.

### 2.4 Unique to each

| | Unique capabilities |
|---|---|
| **Figma** | **Vector networks** (non-planar graph geometry + minimal-cycle-basis fill); variant matrices + component properties (boolean/text/instance-swap/variant); **variables with modes**, aliasing, scoping, tree-inherited mode resolution; **conditional prototyping with variables + expressions**; Smart Animate; **branching & merge**; **Figma Motion** (June 2026); **Code Layers** (July 2026); **Code Connect**; Dev Mode MCP (local + remote); FigJam/Slides/Buzz; the network effect |
| **Penpot** | **MPL-2.0, self-hostable**; **DTCG-native design tokens** with sets/themes/math/aliasing and no-conversion export; **real CSS Grid + Flex** (the actual box model, not a mimicry); **open `.penpot` format**; explicit **`touched`-flag component sync model**; Rust/WASM/Skia tile renderer; official MCP server with an `execute_code` escape hatch |
| **XD** | **Repeat Grid** (data-bound repetition — genuinely novel, never copied well); component **states** incl. hover/toggle; voice and gamepad prototype triggers; MP4 prototype recording; Creative Cloud asset flow. **All of it frozen.** |

`[UNVERIFIED]` — carried from [R7 §1.1](../research/R7-collaborative-design-tools.md): the internals of Adobe's `.xd` container format; R7 found no authoritative spec.

### 2.5 The decision-useful reading

Four things fall out, and they are the competitive half of the §1.1 ruling:

1. **The category floor is high and rising.** §2.3 is the *minimum*, and Figma added Motion and Code Layers to the ceiling in 2026 alone.
2. **The price floor is zero and the source is open.** Penpot is free, MPL-2.0 and self-hostable ([R7 §4.5](../research/R7-collaborative-design-tools.md) point 4). Any paid entrant must beat free-and-open on something other than price.
3. **XD is the cautionary datapoint, not the opportunity.** Its death did not create a gap; Figma absorbed it. A vacated position that the winner already occupies is not a wedge.
4. **The one genuinely approachable asset is Penpot's openness** — format, change vocabulary, component model — and the cheapest way to capture value from it is **interoperation, not competition** (§9.1).

---

## 3. What a design tool needs that a raster editor does not

[R7 Part 3](../research/R7-collaborative-design-tools.md), made concrete against what `04` and `05` already specify.

### 3.1 Vector networks — the single biggest scope lever

Figma abandoned the classical model — *path = chain of nodes, each with at most two neighbours* — in favour of a **general graph**: nodes with IDs and positions, edges holding two "edge parts" (a node reference plus an optional cubic Bézier control point). Multiple edges may join the same pair of nodes, vertices have arbitrary degree, and one object can contain three-way intersections that a classical model would need several separate paths to express ([R7 §1.2](../research/R7-collaborative-design-tools.md), [Introducing Vector Networks](https://www.figma.com/blog/introducing-vector-networks/), [Alex Harri: The Engineering behind Figma's Vector Networks](https://alexharri.com/blog/vector-networks)).

**Drawing one is easy. Filling one is not.** Because a network is a graph rather than a closed contour, the fill algorithm must:

1. **Build an expanded graph** — detect every edge–edge intersection, insert nodes at each, split the edges. Cubic↔cubic can yield **up to 9 intersections**, and self-intersecting Béziers need hidden intermediate nodes.
2. **Run a minimal cycle basis** — start from the leftmost node, traverse using clockwise/counter-clockwise ordering rules computed from 2-D vector determinants, remove each found cycle and its degree-1 "filaments", repeat until no edges remain.
3. **Disambiguate curve direction** using the tangent at the start point (`n0 → cp0`), falling back to a tessellated "laser" method when curves run parallel or arc behind one another.
4. **Apply the even-odd rule** for nesting, tracking cycle parent/child relations so nested cycles are not filled twice.

**The datapoint that should govern the estimate:** an experienced implementer working through this reports it remained **"stumping"** after **six months** of effort, specifically on the fill-*modification* edge cases ([R7 §1.2, §3.2](../research/R7-collaborative-design-tools.md), [Alex Harri](https://alexharri.com/blog/vector-networks)). R7's instruction is *"take this number seriously,"* and it prices the subsystem at **6–18 months**.

**They are optional.** Penpot has `:path` — classical Bézier paths — verified from `shape.cljc`, and **no vector-network equivalent**. Penpot is a real product with real users and funding ([R7 §1.2, §3.2, §4.3](../research/R7-collaborative-design-tools.md)). This is the single largest scope lever available in Phase 7, and the default answer is *don't build them*.

Psyclone's `04` §3.7 paths and `04` §8.3 shape layers are the classical model. That is the correct starting point and nothing about it should change.

### 3.2 Auto-layout — a subsystem, not a feature

Figma Auto Layout supports vertical/horizontal/**grid** flow, wrap, per-side padding, numeric-or-`Auto` gap, alignment and distribution, resizing modes **Hug contents / Fill container / Fixed** plus min/max dimensions, and **"Ignore auto layout"** which removes an object from flow while keeping frame membership. **Figma's own documentation does not state a CSS mapping** — Auto Layout is flexbox-*shaped* but is a separate engine with its own semantics, and the CSS mapping is a designer folk model, not a contract ([R7 §1.3](../research/R7-collaborative-design-tools.md), [Guide to auto layout](https://help.figma.com/hc/en-us/articles/360040451373-Guide-to-auto-layout)).

Penpot took the opposite bet and implemented CSS itself: Flex Layout in 2023, **CSS Grid in Penpot 2.0 (April 2024)** with `fr` units, named and merged grid areas, auto-placement and multi-cell spanning — described as *"an actual implementation of CSS Grid"* ([R7 §1.3](../research/R7-collaborative-design-tools.md), [Smashing](https://www.smashingmagazine.com/2024/04/penpot-css-grid-layout-designing-superpowers/)).

R7's architectural note is the one that matters: **a layout engine is not a feature, it is a subsystem with an invalidation graph.** Both tools re-layout thousands of nodes at 60 fps *while dragging*. This is closer to writing a browser layout engine than to writing a design-tool feature, and a funded full-time team took a year per half of it. R7 prices it at **9–18 months**.

Nothing in a raster editor transfers. Psyclone has no layout engine, no constraint solver, and no invalidation graph over object geometry — its invalidation graph is over *tiles and dirty rects* (`03` §6.4, `05` §8), which is a different problem with a different shape.

### 3.3 Component / instance reconciliation — the highest bug density in the category

**Figma.** Main component → component set (a variant matrix keyed by properties) → instances. Overridable: text content and text properties, fill/stroke, effects, layout guides, export settings, layer names, and nested-instance swaps. **Not** overridable, quoted from Figma's own docs: *"The order, or z-index, of any layers within the instance"*; *"Position of any layers within the component, including items in an auto layout frame"*; *"Any constraints applied to the layers"*; *"The bounds of any text layers"* ([R7 §1.4](../research/R7-collaborative-design-tools.md), [Apply changes to instances](https://help.figma.com/hc/en-us/articles/360039150733-Apply-changes-to-instances)).

Overrides survive a variant switch **only if** layer names match between current and target variant **and** the original layer properties matched between variants *before* the override was applied. Otherwise, in Figma's words, *"Figma doesn't preserve our change."* Text overrides use a looser rule — they persist if the text layer name and *"hierarchy is similar."*

**Read what that implies.** The identity of a sub-layer inside an instance is keyed on **(layer name, structural position)** — a *heuristic string match*, not a stable ID. That is the mechanism behind the perennial "my overrides got wiped when the library updated" complaint ([R7 §1.4](../research/R7-collaborative-design-tools.md), [forum: nested variant instances reset](https://forum.figma.com/ask-the-community-7/nested-variant-instances-within-a-component-are-reset-after-the-library-update-35195), [forum: overrides not preserved](https://forum.figma.com/archive-21/instance-overrides-are-not-preserved-when-switching-variants-19568)).

**Penpot's model is better and is the one to copy.** Copies carry a `shape-ref` back to the main shape plus a `component-root` marker; a **`sync-attrs` structure in `component.cljc` maps shape attributes to sync groups**, and copies carry **`touched` flags per group**; a touched group *"prevent[s] further main component changes from propagating."* `:set-touched` and `:set-remote-synced` are first-class change operations ([R7 §1.4](../research/R7-collaborative-design-tools.md), [Penpot Data Guide](https://help.penpot.app/technical-guide/developer/data-guide/), [changes.cljc](https://raw.githubusercontent.com/penpot/penpot/develop/common/src/app/common/files/changes.cljc)). R7's assessment: it *"converts 'did the user intend this?' into a stored bit rather than an inference,"* and it is considerably easier to reason about under concurrency. Penpot's variants (2.10, 2025) still use the same class of heuristic for override preservation — layers are *"connected"* when they share **the same name, type, and hierarchy level**.

R7 prices reconciliation at **6–12 months for something you'd ship**, and calls it the **highest bug density per line of any subsystem in a design tool** — *debugging-bound, not typing-bound* ([R7 §3.2, §4.4](../research/R7-collaborative-design-tools.md)).

### 3.4 The rest of the new work

| Subsystem | Why it is new | R7's size |
|---|---|---|
| **Infinite canvas with boards** | Spatial index (R-tree/quadtree), viewport culling, LOD, off-screen board thumbnails, multi-page navigation, zoom-to-fit semantics. Our tile system transfers partially; the *scene* management does not. | 2–4 months |
| **Prototyping runtime** | A state machine with a variable store and an expression evaluator: unlimited ordered actions per trigger where **order matters** because earlier actions mutate variables later conditionals read; conditional if/else; set-variable actions; navigate/overlay/scroll/swap; Smart Animate node matching. **A small programming language runtime living inside the design file.** | 4–9 months |
| **Real-time sync + presence + offline + versioning** | Server-per-document, WebSocket protocol, presence channel, permission enforcement, snapshot/persistence, checkpointing, offline delta store, reconnect reconciliation, conflict UX. | 6–12 months **plus permanent ops** |
| **Multi-tenant backend** | Accounts, orgs, teams, projects, seats, roles, sharing links, comments, library publish/subscribe/update propagation across files, search, billing, abuse, GDPR/SOC 2. | 9–18 months, **plus billing, plus compliance** |
| **Dev handoff / codegen** | Inspect panel, CSS/SVG/HTML emission, token export, Code-Connect-style mapping, MCP surface. | 2–4 months |

On the backend row, R7 is unambiguous and it is the sentence to remember: **"This is a SaaS product, not a canvas feature… This is a company, not a module."** A desktop raster editor has approximately none of it, and `00` §5.3 currently excludes all of it by decision ([R7 §3.2, §4.3](../research/R7-collaborative-design-tools.md)).

### 3.5 The performance profile is inverted

A raster editor's hot path: **few large pixel buffers**, GPU-bound blits and filters, memory-bandwidth bound, ~10–100 layers, per-frame work proportional to **screen area**.

A vector design tool's hot path: **10,000–100,000 small objects**, CPU-bound scene traversal, pointer-chasing, layout invalidation, property diffing, hit-testing, per-frame work proportional to **object count in viewport**. Figma's own infrastructure post flags scaling problems *"when the number of design elements nears 10,000"* ([R7 §3.3](../research/R7-collaborative-design-tools.md), [Figma infrastructure](https://www.figma.com/blog/under-the-hood-of-figmas-infrastructure/)).

**These require opposite optimisations.** Raster wants big contiguous buffers, SIMD, GPU residency, minimal CPU involvement. Vector wants cache-friendly struct-of-arrays node storage, aggressive culling, incremental invalidation, and *avoiding* the GPU for unchanged regions. A codebase optimised for one is actively wrong for the other in its data layout — which is why §6 exists.

**Tiling is the bridge**, and that is precisely why Penpot converged on Rust + WASM + Skia + tiles with an LRU cache for viewport panning ([R7 §2.3](../research/R7-collaborative-design-tools.md), [Penpot's new rendering system](https://penpot.app/blog/penpots-new-rendering-system/)). A funded design-tool company independently arriving at Psyclone's core architectural bet is the strongest external validation of `_SPINE.md` §1 that exists — and it also means the tile infrastructure is not wasted if a vector mode ever happens. Note too that Penpot's rollout has been rocky ([issue #10155 — "WebGL rendering is not an improvement"](https://github.com/penpot/penpot/issues/10155)): renderer replacement is hard even for the incumbent.

### 3.6 The honest reuse ratio

**~15–25% of the engineering of a Figma-class tool is reusable from a completed Photoshop-class tool. Call it 20%** ([R7 §3.4](../research/R7-collaborative-design-tools.md)).

| Layer | Reuse |
|---|---|
| Platform / shell / packaging / plugin host | ~70% |
| Rendering, text, paths, effects, colour | ~60% |
| Document model, undo, schema, migration | ~50% — **if built per §5** |
| Editing semantics (layout, components, prototyping, boards) | **~5%** |
| Collaboration + backend + teams + libraries | **~0%** |

**Which half is reusable:** the *bottom* half — rasterizer, text shaping, path rasterization and stroking, boolean ops, blend modes and masks, transform gizmos, snapping, guides, undo infrastructure, schema/migration machinery, the plugin host, the UI shell, export encoders, and the boring-but-valuable packaging/autoupdate/crash-reporting layer. The text engine is the single biggest win: shaping, font enumeration, fallback, bidi, OpenType features and glyph caching are identical foundations and expensive to build ([R7 §3.1](../research/R7-collaborative-design-tools.md)).

**And of the *product*, the reusable fraction is lower than 20%**, because roughly half of Figma's user-perceived value is the multiplayer server, the team/library/permissions structure, browser delivery, and the network effect of shared files — none of which a desktop raster editor has any of.

R7's reframing is the one to keep: **you are not adding a mode; you are building the upper half of a second application on top of a shared lower half.** The shared lower half is real and valuable — it is why this is a three-year project rather than a five-year one. It is not why it would be a six-month project, because it isn't one.

---

## 4. The architecture that makes multiplayer possible

[R7 Part 2](../research/R7-collaborative-design-tools.md), at the depth needed to shape decisions in §5. This section describes what a *future* system would need; it specifies nothing to build now.

### 4.1 Figma's model — verified specifics

**They explicitly rejected OT.** Evan Wallace: *"OTs were unnecessarily complex for our problem space."* The blog elaborates that OT produces *"a combinatorial explosion of possible states which is very difficult to reason about,"* and the ordered-sequences post reinforces it: they prefer *"simple algorithms that are easy to understand and implement"* because OT's complexity *"increases quadratically with operation types"* ([R7 §2.1](../research/R7-collaborative-design-tools.md), [multiplayer](https://www.figma.com/blog/how-figmas-multiplayer-technology-works/), [ordered sequences](https://www.figma.com/blog/realtime-editing-of-ordered-sequences/)).

**Not a true CRDT either.** *"Figma isn't using true CRDTs though. CRDTs are designed for decentralized systems where there is no single central authority."* They kept the correctness properties and dropped the machinery.

**Last-writer-wins, per property.** *"Figma's multiplayer servers keep track of the latest value that any client has sent for a given property on a given object."* On conflict, *"the document will just end up with the last value that was sent to the server."* And critically: *"Changes are atomic at the property value boundary. The eventually consistent value for a given property is always a value sent by one of the clients."*

**This is the key design decision, and it is the one §5 item 7 is derived from.** The sync layer's entire op vocabulary is `set(object_id, property, value)`. Every rich user gesture *lowers* to that. Figma achieved commutativity **not by making rich commands commute, but by shrinking the vocabulary at the sync boundary until commutativity is trivial.** They are explicit that this breaks concurrent text editing: *"This use case isn't one we're optimizing for."*

**Object tree with parent pointers on the child.** *"The approach we settled on was to represent the parent-child relationship by storing a link to the parent as a property on the child."* Object identity survives concurrent edits because you never rewrite a parent's children array — two people reparenting different children do not collide. The server rejects cycles, but a client can transiently reach an invalid state (*"a state where it has both sent the server an unacknowledged change to parent A under B and also received a change from the server that parents B under A"*), resolved by temporarily removing the conflicting objects from the tree until the server rejects the operation.

**Fractional indexing.** *"An object's position in its parent's array of children is represented as a fraction between 0 and 1 exclusive."* Insert between two siblings by averaging. And the load-bearing constraint: ***"the parent link and this position must both be stored as a single property so they update atomically."*** From the dedicated post:

- Positions are **strings in base 95** (printable ASCII), with the leading `0.` omitted.
- **Arbitrary-precision fractions, not 64-bit doubles**, *"so that we can't run out of precision after lots of edits."*
- **Tie-breaking is server-side**: *"the server can avoid ever having two objects with an identical position by just generating and assigning a unique position to the second insert operation."*
- Acknowledged costs: index strings grow over time (*"isn't a concern"* for them); concurrent insertions **may interleave** rather than linearise, which is *"usually fine"* in a design context.

Known pitfalls to design for from the start ([R7 §2.6](../research/R7-collaborative-design-tools.md)): **index string growth** (add a periodic rebalance pass, server-side or on save — R7 estimates 40 lines); **interleaving** of two concurrent runs (accept it, as Figma does); and **jitter**, because deterministic averaging makes two clients inserting at the same gap produce identical keys — add randomness to generated keys *and* rely on server-side uniquing ([fractional-indexing-jittered](https://github.com/TMeerhof/fractional-indexing-jittered), [Liveblocks](https://liveblocks.io/blog/how-crdts-and-sync-engines-keep-realtime-lists-ordered-with-fractional-indexing), [vlcn.io](https://vlcn.io/blog/fractional-indexing)).

**Server-per-document.** *"Our servers currently spin up a separate process for each multiplayer document."* Confirmed in the Rust rewrite: each document lives on exactly one worker, with a **Rust child process per document communicating over stdin/stdout**. They left TypeScript/Node because single-threaded Node meant *"a single slow operation would lock up the entire worker"* — specifically document encoding on large files. Post-rewrite, *"serialization time is now over 10x faster"* ([Rust in Production at Figma](https://madebyevan.com/figma/rust-in-production-at-figma/)).

**The persisted format is a change list, not a tree.** A `.fig` is a ZIP containing `canvas.fig` in **`fig-kiwi`** format, `thumbnail.png`, and `images/` — **raw image blobs indexed by hash**. The `fig-kiwi` payload is a **flat array of `NodeChange` objects** that importers reassemble into a scene graph, and the schema is embedded in every file, which is why third-party decoders work ([R7 §1.9](../research/R7-collaborative-design-tools.md), [open-pencil](https://deepwiki.com/open-pencil/open-pencil/2.3-file-format-and-kiwi-codec)). **Figma's document *is* its change log** — which means our command-log history design (ADR-007) is the native format of this domain, not a liability.

### 4.2 Penpot's model — server-authoritative, revision-numbered, and not a CRDT

Clojure/JVM, **PostgreSQL** primary store, **Redis** as message broker, soft deletes with periodic GC, async task worker; frontend↔backend over an RPC subsystem (`/api/rpc/command/*`) with **Transit** encoding ([R7 §2.3](../research/R7-collaborative-design-tools.md), [backend architecture](https://github.com/penpot/penpot-docs/blob/main/technical-guide/developer/architecture/backend.md)).

**Sync is notification, not state transfer.** On file open the backend creates a Redis subscription topic keyed by file id; on change it publishes, and subscribers are forwarded the notification over WebSocket. **Redis pub/sub does fan-out; the WebSocket carries change notifications, not authoritative state.**

**The write path:** frontend mutates → a persistence layer accumulates changes with **debouncing** → a Transit payload goes to `update-file` → persisted to `file.data` or fragmented `file_data` rows → WebSocket broadcast of `file-change`. `update-file` takes `{id, sessionId, revn, changes[], features}`, where `revn` is a monotonic file revision.

**The change vocabulary** — R7 calls this *"the most useful artefact in this whole report if you ever design a change log"*, verified from `changes.cljc`:

- *Shapes:* `:add-obj`, `:mod-obj`, `:del-obj`, `:fix-obj`, `:mov-objects`, `:reorder-children`, `:reg-objects`
- *Pages:* `:add-page`, `:mod-page`, `:del-page`, `:mov-page`
- *Layout:* `:set-guide`, `:set-flow`, `:set-default-grid`
- *Library:* `:add|mod|del-color`, `:add|mod|del-media`, `:add|mod|del-component`, `:restore-component`, `:purge-component`, `:add|mod|del-typography`
- *Tokens:* `:set-tokens-lib`, `:set-token`, `:set-token-set`, `:set-token-theme`, `:set-active-token-themes`, `:rename-token-set-group`, `:move-token-set`, `:move-token-set-group`
- *Other:* `:set-plugin-data` (namespaced), `:set-comment-thread-position`, `:set-base-font-size`

Within `:mod-obj`, the operations are `:assign`, `:set`, `:set-touched`, `:set-remote-synced`. *"Changes are validated against schemas, then processed sequentially."*

**Its weakness, and it is instructive.** Children are stored as a **positional vector** of UUIDs (`[:shapes [:vector ::sm/uuid]]`), with a dedicated `:reorder-children` op. Two users reordering different children of the same parent write the **same** attribute; under LWW that is a lost update. Penpot avoids it by serialising everything through the server with `revn`, plus debouncing that keeps the window short ([R7 §1.2, §2.3](../research/R7-collaborative-design-tools.md), [shape.cljc](https://raw.githubusercontent.com/penpot/penpot/develop/common/src/app/common/types/shape.cljc)).

`[UNVERIFIED]` — carried from [R7 §2.3](../research/R7-collaborative-design-tools.md): whether Penpot's server **rejects**, **rebases**, or **blindly applies** stale-`revn` submissions. Penpot's docs do not describe conflict resolution and the Data Guide says it is not exhaustive; settling it requires reading `app/rpc/commands/files_update.clj` directly.

### 4.3 CRDT vs OT vs server-authoritative

**Operational Transformation.** Works for linear sequences with a small op vocabulary — text, Google Docs. Breaks on op-count explosion: every new op type needs a transform function against every other op type, **O(n²) transform functions**, and a design tool has dozens of op types. Several published OT algorithms were later shown incorrect. **Verdict: don't.** Figma didn't, Penpot didn't, tldraw didn't ([R7 §2.2](../research/R7-collaborative-design-tools.md)).

**CRDTs.** Right when you genuinely need decentralised, offline-first or P2P merge without a server. Where they break for design tools:

1. **Metadata overhead.** Automerge 2.0 needed **700 MB for Moby Dick**; 3.0 got that to **1.3 MB** by using the compressed representation at runtime and cut one document's load from **17 hours to 9 seconds** — which tells you how bad 2.0 was ([Automerge 3.0](https://automerge.org/blog/automerge-3/), July 2025).
2. **Move/reparent is not natively supported** in most list CRDTs. Naïve move = delete + insert = duplication under concurrency. **This is *the* core operation in a design tool.**
3. **Tombstones and history growth.** Deleted nodes leave residue; a file edited daily for three years accumulates.
4. **Semantic merges are not always sensible merges.** A CRDT guarantees convergence, not *correctness*.
5. **Binary blobs don't belong in them** (§4.5).

What they give in return: offline, undo-with-history, and branch/merge nearly free — Automerge specifically offers branching, merging and change attribution via a **Git-like DAG**.

**Server-authoritative** (Figma, Penpot, tldraw). Server is the arbiter; clients apply optimistically and reconcile. **Pros:** no metadata tax; permissions, validation and cycle rejection are natural; you can enforce invariants a CRDT cannot; simplest to reason about and debug. **Cons:** you run servers forever; offline-first is bolted on; you own the reconciliation logic. tldraw: *"The server is authoritative for conflict resolution"* — one room object per room on Cloudflare **Durable Objects** plus R2 for assets, architecturally identical to Figma's server-per-document ([tldraw collaboration docs](https://tldraw.dev/sdk-features/collaboration)).

**Library maturity and bundle cost** ([R7 §2.2](../research/R7-collaborative-design-tools.md), benchmarks from [pkgpulse](https://www.pkgpulse.com/guides/yjs-vs-automerge-vs-loro-crdt-libraries-2026) — third-party, single-benchmark, directional only):

| | **Yjs / `yrs`** | **Automerge** | **Loro** |
|---|---|---|---|
| Algorithm | YATA | RGA + LWW, Git-like DAG | Fugue |
| JS adoption | ~920K weekly downloads — *"the production default"* | ~85K | ~12K, *"youngest in ecosystem maturity"* |
| B4: doc size / memory | 160 kB / 28 MB | 250 kB / 41 MB | 68 kB / 15 MB |
| **Bundle** | **~18 kB (pure JS)** | **~320 kB (Rust+WASM)** | **~180 kB (Rust+WASM)** |
| Rust core | `yrs` — Rust *port*, protocol-compatible | `automerge` — Rust *is* the core | `loro` — Rust core |
| Distinctive | Array **moves** supported | Branch/merge/attribution built in | 2–5× smaller encoding |

`yrs` maturity caveat: latest listed release **0.21.3 (2024-10-25)**, ~15.3K downloads/month, 66 releases of which **20 were breaking**, still *"working toward feature compatibility with Yjs"* ([lib.rs/crates/yrs](https://lib.rs/crates/yrs)). `[UNVERIFIED]` — carried from [R7 §2.2](../research/R7-collaborative-design-tools.md): whether a newer `yrs` shipped between late 2024 and now; the listing R7 fetched may be stale.

**R7's recommendation, which this document adopts as the Phase 7 default:** **server-authoritative with LWW-per-property, exactly like Figma and tldraw** — because you need server-side invariant enforcement, because the workload is dominated by reparent and reorder (both CRDT weak spots, both solved by Figma's two nearly-free tricks), because metadata overhead is real at 50k nodes, and because we will never be P2P. **But structure the document so a CRDT is a drop-in later**: LWW-per-property *is* a degenerate CRDT (an LWW-map of LWW-registers), so migrating to `yrs`/`automerge` becomes swapping the transport and the register implementation rather than rewriting the document. That structural requirement is exactly what §5 items 1, 2, 7 and 9 buy.

### 4.4 The hard problems

**Multiplayer undo.** The requirement: **local undo must undo *my* last change, not the most recent change globally.** Figma's undo is per-user and selective, with the stated invariant *"if you undo a lot, copy something, and redo back to the present (a common operation), the document should not change,"* implemented asymmetrically — *"an undo operation modifies redo history at the time of the undo, and likewise a redo operation modifies undo history."*

Why it is genuinely hard: if I set `fill = red`, you set `fill = blue`, and I undo, naïve inverse-application gives `fill = <my previous>` — **my undo destroyed your work**. Correct behaviour ("undo my write, leaving yours") needs either history-aware registers that track the write stack per property, or acceptance of the stomp, which is what LWW-per-property does in practice.

**The design implication, and it is the reason for §5 item 9:** undo entries must be **op-based and authored** — `(author_id, [inverse ops], [affected object ids])`. **A snapshot-based undo ("restore document state N") is unimplementable in multiplayer** and is the single most common thing that has to be thrown away in a retrofit ([R7 §2.4](../research/R7-collaborative-design-tools.md)).

**Presence and cursors.** Universally handled as **ephemeral, out-of-band state that never touches the document** — tldraw syncs cursor, selection, viewport bounds and activity timestamp on a separate channel with `scope: 'presence'`. The implication is cheap and is §5 item 4: selection, viewport, active tool, hover state and current layer must **never** live in the document model. If they do, every mouse move is a document mutation, undo history fills with selection changes, and presence sync is impossible without a schema break.

**Offline and reconciliation.** Figma stores offline edits in IndexedDB as **deltas** — *"property changes on a per-file, per-(node/layer) basis"* — not whole-file serialisations; on reconnect the client reapplies local changes atop the latest server version. Because disconnection creates *"implicit branches,"* Figma *"automatically create[s] a version history checkpoint… before and after applying the diff."* Retention is 30 days (7 for Safari); conflicting edits produce a notification to review via version history ([Behind the feature: autosave](https://www.figma.com/blog/behind-the-feature-autosave/), [What can I do offline](https://help.figma.com/hc/en-us/articles/360040328553-What-can-I-do-offline-in-Figma)).

R7's key insight, and the posture to adopt: **Figma does not solve offline merge conflicts. It surfaces them and gives you an undo button.** The checkpoint-before/checkpoint-after pattern is a pragmatic admission that automatic merge of a long offline session is not reliably correct. **Do not promise more.**

**Permissions.** Not a canvas problem — an org/teams/projects/files/seats problem. Figma gates *branching* behind Full seats and Dev Mode/MCP behind plan tiers. This is a **billing-and-identity subsystem**, of which a desktop raster editor has zero.

**Versioning and branching.** Figma has full-file branches with side-by-side and overlay diff review, and the constraint is stated in their docs: *"At the moment, you need to merge all updates from the branch into the main file. There isn't a way to select or merge specific changes."* No cherry-pick, no sub-branches. `[UNVERIFIED]` — carried from [R7 §2.4](../research/R7-collaborative-design-tools.md): whether Penpot has a branching/merge feature comparable to Figma's; R7 could verify only version history.

**Why nobody has git-for-design:** *"structural diff of a scene graph has no canonical minimal edit script,"* and semantic merge requires understanding intent the file does not record. Automerge's DAG gives you the *mechanism* for cheap branching; it does not give you a meaningful *diff UI*.

### 4.5 Why pixel data cannot participate in a CRDT — and why our tile map is the bridge

**This is the most important subsection in this document for Psyclone specifically** ([R7 §2.6–§2.7](../research/R7-collaborative-design-tools.md); note R7's executive summary refers to this material as "Part 2.7" while the body carries it under §2.6).

**Short answer: essentially no, and you should stop looking for a way.** Three reasons:

1. **Raster ops are not commutative.** "Brush stroke S over region R in blend mode M" composited in a different order gives a different image for nearly every blend mode. Even plain source-over alpha compositing is order-dependent when strokes overlap. Psyclone's entire `05` §2 blend table is a table of non-commutative operators.
2. **Per-pixel LWW registers are absurd.** A 4096×4096 layer is 16.7M registers. The metadata dwarfs the data by orders of magnitude, and the *result* is visually incoherent — a checkerboard of two people's strokes rather than either person's intent.
3. **Convergence ≠ correctness.** A CRDT would guarantee both users see the same garbled image. That is not a feature.

**The universal pattern:** the syncable document holds a **content hash**; the bytes live in a content-addressed store and are **never merged**. Figma's `.fig` stores `images/` as *"raw image blobs indexed by hash"*; Penpot's `.penpot` stores `objects/` as binary files referenced from JSON; tldraw puts assets in R2, out-of-band from record sync ([R7 §1.9, §2.6](../research/R7-collaborative-design-tools.md)).

**The four strategies available to Psyclone, and R7's combination:**

| Strategy | How it works | Merge granularity | Verdict |
|---|---|---|---|
| **(a) Blob-by-reference** | Document holds `content_hash`; bytes in a CAS. Merge = LWW on the hash | Whole layer | **Baseline. Adopt as fallback.** Concurrent raster edits on one layer → one wins, or fork into a conflict layer |
| **(b) Tile-map LWW** | `Map<TileCoord, ContentHash>` as an LWW-map. **This fits our existing COW tile design exactly** | One tile | **The best raster/CRDT bridge that exists.** Two people painting far apart merge perfectly; two people painting the same tile produce a visible tile seam. Fine for rare conflict, wrong for live co-painting |
| **(c) Server-serialized raster op log** | Strokes go through a totally-ordered per-layer op stream; clients apply optimistically, roll back and replay on divergence (game-netcode style) | Per stroke | Correct for live co-painting, but needs a **bit-identical deterministic brush engine across platforms** — hard with float and SIMD. `[UNVERIFIED]` — R7 did not verify Drawpile/Magma internals |
| **(d) Region soft-locks** | "Alice is editing this layer." | Layer / region | Ugly but honest, and cheap. Good fallback UX |

**R7's recommendation: (b) as the model, (a) as the fallback, (d) as the UX. Skip (c)** unless live co-painting becomes a product requirement, because deterministic-brush-across-platforms is a research project.

**Why we are already most of the way there.** [`04` §9.4](04-Document-Model.md) already names every tile payload by `hex(BLAKE3-256(recordBytes))[0..32]` and stores it at `tiles/<shard>/<hash>.tile`, and `04` §9.3's manifest already references tile stores from layers by store id rather than embedding pixels in the layer record. **That is strategy (b)'s substrate, built for dedup and small `.psy` diffs, and it works unchanged as a sync substrate.** This is the clearest illustration in the whole document of what "buying an option" means: the mechanism was justified by save-file size and undo cost, and the multiplayer property came along for free.

**The hard architectural line, stated as a rule:** the boundary between **document mutation** (names, transforms, opacity, blend mode, effects, masks, order, group membership) and **pixel mutation** (tile content) must be absolute, with pixel content referenced **indirectly by content hash**. If `struct Layer` owned both `name: String` and `tiles: Vec<Tile>` and they serialized as one blob, the two would be fused and every retrofit would be a rewrite. This is §5's prohibition 1, and it is unrecoverable.

### 4.6 Two op layers — the paragraph R7 calls the most important in the report

Are Psyclone's commands commutative? Must they be? **No, and no — and trying to make them commutative is the trap.**

> **Layer A — rich intent commands.** `MergeDown`, `ApplyGaussianBlur`, `FlattenGroup`, `AlignSelectionLeft`, `AutoContrast`. These are what the undo stack, the scripting API, the macro recorder and the plugin API speak. They are **not** commutative and never will be. That is fine.
>
> **Layer B — the sync-level write set.** `set(object_id, property, value)`, plus `set(object_id, position, (parent_id, frac))`, plus `blob_ref(object_id, content_hash)`. This vocabulary is *trivially* commutative under LWW because there is essentially one operation.
>
> **The architectural requirement is that every Layer-A command deterministically *lowers* to a Layer-B write set.** That is it. That is what makes multiplayer possible later, and it costs almost nothing to enforce now.

Figma achieved commutativity **by shrinking the sync vocabulary to one op**; Penpot achieved it **by totally ordering everything through a server**. Neither made rich commands commute, and neither should we ([R7 §2.6](../research/R7-collaborative-design-tools.md)).

The four checks R7 says to enforce in Phases 0–4 are §5 items 7 and 8, and they are stated there with their raster justification.

---

## 5. The option we are buying — Phases 0–4 changes

### 5.1 The adopted items

R7's Tier 1 (items 1–6) and Tier 2 (items 7–10), with an honest raster-benefit column. **The raster-benefit column is the justification.** An item that could not fill it honestly would not be adopted, and where the benefit is thin or Phase-7-facing, the table says so.

| # | Item | What it is | Cost | **Raster-editor benefit today** | Cost if deferred | Owning doc |
|---|---|---|---|---|---|---|
| **1** | **Globally-unique stable IDs on every node** | ULID or UUIDv7, generated client-side, immutable for the node's life, persisted. Arena indices remain a runtime accelerator (`HashMap<Ulid, Index>`) and **never** appear in the serialized format, the plugin API, the undo log, or any external reference | ~1 day | **Real.** Stable references for plugins, links, layer effects that target other layers, cross-document copy/paste, and history entries that survive save-and-reload | Format migration touching every file every user owns, **plus every plugin that captured an ID, plus every undo entry** | **ADR-029**, [`04` §2–§3](04-Document-Model.md), [`03` §9.6](03-Architecture-Overview.md) — **largely already satisfied**; `ExternalLayerId` is a ULID minted by the core, `03` §9.6 already rules that history keys on it rather than on the arena handle, and ADR-029 **resolves OQ-04-13** |
| **2** | **Fractional indexing for sibling order** | Base-95 ASCII strings, arbitrary precision, per Figma's published scheme. **`(parent_id, frac_index)` stored as one atomic property.** Jitter on generated keys; write the rebalance pass now | ~2–3 days incl. tests | **Real, and it pays in Phase 2** (Spine A7 item 2): reordering one layer among 5,000 becomes an O(1) property write instead of an O(n) array rewrite; undo entries shrink; autosave and `.psy` diffs shrink; layer-panel virtualization gets simpler. Two honest notes on *magnitude and timing*, neither disputing the direction: the reorder win scales with layer count, so it is largest exactly where R7 measures it (5,000 layers) and modest on a 20-layer document; and the **atomicity** of `(parent, index)` — as opposed to the fractional key itself — buys nothing until there are concurrent writers | The whole `.psy` `tree.children` array representation changes; every reader, writer, migration and undo entry touching order changes with it | **ADR-030**, [`04` §3.1, §9.3](04-Document-Model.md) — **the one real model change on this list, and it has landed.** `04` §3.1 now makes `position = (parent, frac)` on each layer the authoritative ordering and demotes `LayerTree` (`roots`/`children`/`parent`) to a derived runtime index; `04` §9.3 writes **no `tree` key** at all, and INV-38…INV-41 check it. `07` §9.2 restates the same |
| **3** | **Hard separation of document mutation from pixel mutation** | Two stores. `DocTree` = ids, names, transforms, opacity, blend, effects, masks, ordering, and **references to pixel content by content hash**. `PixelStore` = content-addressed immutable tile blobs. Never serialized as one fused blob | ~1 week at design time | **Very real, and already banked.** Free dedup, O(1) layer duplication, cheap version history, tiny cloud-sync deltas, a clean answer to "how do I sync a 4 GB document" | **The biggest single retrofit on this list** | **ADR-031**, [`04` §5, §9](04-Document-Model.md) — **already satisfied.** Layers reference a `TileStoreId`; tiles are BLAKE3 content-addressed |
| **4** | **Ephemeral state stays out of the document** | Selection *of objects*, viewport, active tool, hover, current layer, panel state — a separate store, never in the doc, never in undo history | ~0 at design time | **Real.** Clean undo (no "undo my selection change"), and a prerequisite for multi-view and multi-window | Painful later; a schema break plus a history-semantics change | [`03` §7](03-Architecture-Overview.md), [`04` §3.2](04-Document-Model.md). **Settled 2026-08-06 — ADR-034, closing OQ-03-15 and OQ-04-09. The concept splits and the split is binding.** The **committed** raster pixel-selection mask is document data — PSD-backed (*Save Selection* writes an alpha channel), tiled, undoable, and correctly in the document. The **in-progress** selection — marquee mid-drag, lasso mid-draw, transient state before commit — is ephemeral, along with which layers are active, hover, panel state and the viewport; `06` §3.1 owns the commit boundary. `03` §9.3's "selection changes get their own history entry" is defensible for the committed mask and **is not** defensible for active-layer changes. **The Phase 7 change is additive, not a reversal:** R7's rule exists because in a multi-participant document one user's selection must not appear as another's, so the committed mask becomes **per-participant, keyed by author** — a widening of the same field, not a move out of the document. No schema break, and nothing in Phases 0–6 blocks it |
| **5** | **Schema version + forward-compatible serialization** | A version field, a migration harness, and — critically — **unknown keys round-trip rather than being dropped** | ~2 days | **The strongest raster benefit on this list: it *is* the wedge.** `00` §4's entire product thesis is verbatim preservation of what we do not model | You can never safely ship a format change | [`04` §9.5](04-Document-Model.md), [`07` §8–§11](07-File-Formats.md) — **already satisfied**, and already a release gate |
| **6** | **Namespaced per-object metadata bag** | `meta: Map<Namespace, Json>` on every node. Figma has `setPluginData` namespaces; Penpot has `:set-plugin-data` with explicit namespaces. Reserve `psyclone.*`, hand the rest to plugins | ~half a day | **Real.** Plugins annotate without schema changes; we prototype features without format churn | Every plugin that stored state has to migrate | [`04` §1.2](04-Document-Model.md), task **P2-41** (Spine A7 item 6). **A genuine gap today:** `LayerBase.unknownData` preserves *foreign* data; there is no namespaced bag for *our own or a plugin's* data |
| **7** | **Two op layers — rich commands lower to property writes** | `apply(doc, cmd) -> Vec<Patch>` where `Patch ∈ { SetProperty(id, prop, value), SetPosition(id, (parent, frac)), SetBlobRef(id, hash), Insert(id, node), Delete(id) }`. Every rich command must lower; assert it in tests. **Do not make commands commutative** — only the patch vocabulary needs to be trivially mergeable | ~1 week, mostly discipline | **Very real. R7 calls it the highest-leverage item on the list.** The patch stream drives incremental UI updates, incremental render invalidation, autosave and the plugin change API — **you stop diffing whole documents** | Retrofitting a patch stream means re-deriving it for every command already written | **ADR-032**, [`03` §6.4](03-Architecture-Overview.md). **Partial gap:** `ChangeNotification` today reports *which layers* changed and *which rects* are dirty — it is an invalidation feed, not a patch feed. The dirty-rect half is right and stays; the property half needs `(id, prop, value)` |
| **8** | **Pure, deterministic command application** | No ambient UI state, no wall-clock, no unseeded RNG, no accumulated float drift in canonical values (store absolute transforms, not accumulated deltas). Replay from a base state must be bit-identical | ~0 incremental; ongoing discipline | **Very real.** Reproducible bug reports, replayable crash logs, testable macros, correct redo — and it is a precondition for `09`'s Phase 6 **Actions** feature, which replays commands against a different target | Every non-deterministic command is found one at a time, by a flaky test, years later | **ADR-032**, [`03` §6.3](03-Architecture-Overview.md), [`10` §3](10-Testing-Strategy.md). Already half-enforced: `CLAUDE.md` forbids `Math.random()` where results must reproduce |
| **9** | **Op-based, authored undo** | Undo entry = `(origin, [inverse patches], [touched ids], [blob hashes])` — not a document snapshot. COW tile snapshots stay, referenced by content hash | ~3 days if designed in | **Real.** Memory proportional to *change*, not to *document*; enables selective and branching undo later | **A rewrite if not** | [`03` §9.2](03-Architecture-Overview.md). **Refines ADR-007; does not overturn it** (Spine A7 item 9) — **mostly satisfied.** `HistoryEntry` is already a command log with COW tile snapshots. The gap is one field: **there is no `origin`/author tag.** R7's phrasing is exact — *"free now, mandatory later"* |
| **10** | **Headless core as a first-class build target** | The Rust document engine compiles and runs with no UI, no windowing, no GPU — `apply(cmds) -> Vec<Patch>` plus load/save. A CI job builds and tests it from Phase 0 | ~2 days + a CI job | **Real.** Fuzzing, property-based testing, a fast test suite, server-side thumbnail rendering — **and `09`'s Phase 6 CLI arrives nearly free instead of as a port** | R7: *"the difference between 'write a sync server' and 'rewrite the core.'"* For us the nearer cost is that Phase 6's CLI becomes a port | **ADR-033**, [`03` §3.3](03-Architecture-Overview.md), [`09` §4](09-Implementation-Roadmap.md) Phase 0 |

**Cost roll-up:** roughly **2.5–3.5 weeks of net new work** across Phases 0–4, of which items 3, 5 and most of 1 and 9 are already specified and cost nothing further. That is consistent with R7's 2–5% figure ([R7 §4.5](../research/R7-collaborative-design-tools.md) point 6) against a 24–42 month plan.

### 5.2 Tier 3 — considered, mostly already true

[R7 §4.1](../research/R7-collaborative-design-tools.md)'s Tier 3 items are lower urgency and are **not** adopted as work items. Three of the four are already Psyclone policy and simply need not to be broken:

- **11. Structured text model even if you render flattened** — `04` §8.4 already models text as runs and attributes, not a raster blob.
- **12. Keep vector geometry authoritative** — `04` §8.3 shape layers store paths and re-rasterize; nothing bakes geometry to pixels and discards it.
- **14. Content-hash everything** — `04` §9.4 already does this for tiles and blobs.
- **13. DTCG token support** — the only one that is genuinely new. R7 calls it *"the single cheapest item on this entire list"* — a JSON schema plus a resolver with alias cycles and math, **weeks, not months**, against a spec that reached its **first stable version on 2025-10-28** ([W3C DTCG](https://www.w3.org/community/design-tokens/2025/10/28/design-tokens-specification-reaches-first-stable-version/)). `12-Design-System.md` §10 already has a token pipeline for *our own UI*; extending it to *user-facing* swatch libraries, brand palettes and export presets is a legitimate but unscheduled raster feature. **Not adopted now.** Registered as OQ-14-04.

### 5.3 The normative record — Spine A7 and ADR-029…ADR-033

**The normative record has landed and it governs. This section is a pointer, not a source.** [`_SPINE.md` §2a amendment **A7**](_SPINE.md) adopts the §5.1 option set, states that collaborative vector design is **Phase 7, gated on G5**, names `14` as the holder of its scope and estimate, and confirms that `_SPINE.md` §0's "cloud collaboration" v1 non-goal and `00` §5.3's exclusion **stand unchanged**. A7's rule is absolute and this document restates it rather than qualifying it: *no work in Phases 0–6 may be justified by Phase 7, scheduled for it, promised, marketed or roadmapped.*

Five of the ten items carry an ADR; five are carried by an existing owner. Per [`_SPINE.md` §9](_SPINE.md):

| ADR | Decision | §5.1 item(s) |
|---|---|---|
| **ADR-029** | Stable ULID node identity; arena indices are runtime-only — **resolves [OQ-04-13](04-Document-Model.md)** | 1 |
| **ADR-030** | Fractional indexing for sibling order, `(parent, frac)` atomic | 2 |
| **ADR-031** | Hard `DocTree` / `PixelStore` separation, pixel content by content hash | 3 |
| **ADR-032** | Two op layers: rich commands lower to a minimal patch vocabulary | 7, 8 |
| **ADR-033** | Headless core as a first-class build target | 10 |

The remaining five need no new ADR: item 4 is owned by `03` §7; item 5 by `04` §9.5; item 6 by `04` §1.2 and task **P2-41**; item 9 **refines ADR-007 without overturning it** — the COW tile snapshots stay, referenced by content hash, and only the `origin` tag is added.

A7 also records three **explicit rejections** that this document's §5.4 restates in longer form: no CRDT library (not `yrs`, not Automerge, not Loro); commands are never made commutative or OT-transformable; and no Phase 7 capability is built early (§6). Where §5.4's wording and A7's differ, **A7 governs**.

### 5.4 What NOT to do in Phases 0–4

[R7 §4.2](../research/R7-collaborative-design-tools.md), ordered by damage. Each entry states the reason, because a prohibition without a reason is a rule someone will route around.

**The three that are unrecoverable — a retrofit is a rewrite, not a migration:**

1. **Do not fuse pixel data and document metadata into one serialized structure.** If `Layer` owns `tiles` directly and they persist together, you can never sync the document without syncing gigabytes, and you can never put the document in a CRDT. *(Already avoided — `04` §9.3.)*
2. **Do not key persisted data by arena index, array position, or z-order integer. Anywhere** — including the plugin API, the undo log, and file references. Every external reference that captured the index breaks at once, and there is no migration because the old index no longer means anything. *(Already avoided — `03` §9.6. `04`'s OQ-04-13 asks the same question and `03` §9.6 answers it.)*
3. **Do not build undo as whole-document snapshots**, or as a single global linear stack with no author tag. Both are unrecoverable in multiplayer (§4.4), and whole-document snapshots are independently absurd in a raster editor — `03` §9.1 prices one at **~940 MiB per undo step**. *(Already avoided — ADR-007. The author tag is §5.1 item 9's remaining gap.)*

**The rest, in descending damage:**

4. **Do not serialize sibling order as `Vec<Layer>` ordering.** Penpot did — a positional `:shapes` vector — and it forces every reorder through the server. Fractional indexing is strictly better and costs three days ([R7 §2.3, §4.2](../research/R7-collaborative-design-tools.md)).
5. **Do not let commands depend on ambient UI state.** "Apply to the current layer" resolves at the UI boundary; the core command names its target by ID. A command that reads ambient state cannot be replayed, cannot be an Action, and cannot be rebased.
6. **Do not put selection-of-objects, viewport or tool state in the document.** Every mouse move becomes a mutation and undo fills with noise. *(The pixel-selection mask is a different thing and correctly stays — §5.1 item 4.)*
7. **Do not build single-document / single-window / single-user assumptions into the core** — no global statics, no thread-local document, no "the" canvas.
8. **Do not ship a file format without a version field and unknown-key round-tripping.** *(Already avoided — `04` §9.5, and it is the wedge.)*
9. **Do not hand out mutable references into internal structures via the plugin API. IDs in, commands in, patches out.** Anything else pins the internal representation forever. *(`03` §11.1 is already shaped this way; §9.3 explains why this prohibition is also what makes an agent-facing surface possible.)*
10. **Do not adopt a CRDT library now.** `yrs` is pre-1.0 with 20 breaking releases; Automerge's API changed substantially at 3.0. You would take API churn, the WASM bundle (320 kB Automerge, 180 kB Loro) and the memory tax **for zero single-player benefit**. Build the *shape* they would need; do not take the dependency. *(This is also ADR-025's four-tier dependency test reaching the same answer.)*
11. **Do not over-invest in making commands commutative or OT-transformable.** Figma's own conclusion: OT's *"combinatorial explosion of possible states… is very difficult to reason about."* Shrink the sync vocabulary instead (§4.6).
12. **Do not build a "vector layer" that is a raster of a path with the geometry discarded.**
13. **Do not design a plugin API around raster-only concepts** (e.g. everything takes a pixel buffer). Make it node-and-property shaped so a future node type slots in.
14. **Do not promise, market, or roadmap collaborative design.** *"The option is worth having and worth not announcing."*

---

## 6. What is a Phase 7 rewrite regardless

[R7 §4.3](../research/R7-collaborative-design-tools.md), renumbered. **Nothing in Phases 0–4 makes any of these meaningfully cheaper, and effort spent on them now is pure waste.** This list exists to stop a well-meaning agent or a bored architect from "preparing" for Phase 7.

- **The layout engine** — flex, grid, constraints, and an incremental invalidation graph. Nothing transfers from a raster editor (§3.2).
- **Vector networks** — and we may legitimately never build them. Penpot doesn't have them and is a real product (§3.1).
- **Component / instance reconciliation semantics** — the `touched`-flag algebra, override diffing, propagation rules, variant switching. **Design this when you build it; premature abstraction here is worse than none** (§3.3).
- **Prototyping runtime** — state machine, variables, expressions, Smart Animate matching.
- **The sync server itself** — server-per-document, WebSocket protocol, snapshot/persistence, checkpointing, presence fan-out.
- **The multi-tenant backend** — auth, orgs, teams, projects, seats, roles, sharing, comments, billing, storage, abuse, GDPR/SOC 2. *"This is a company, not a module."*
- **Cross-file library publish / subscribe / update propagation** — a distributed-systems problem, not a canvas problem.
- **Browser delivery at Figma-class performance** — its own multi-year problem; Figma spent years on it and Penpot is still replacing its renderer in 2026.
- **Infinite-canvas spatial indexing and LOD** — partially bridged by our tile system; the *scene* management is new.

R7's closing constraint on this list is the operative one: **the only thing Phases 0–4 should influence is the *shape of the document model*, which §5.1 already covers in full.** If a proposed piece of work is not in §5.1 and is not justified by the raster editor alone, it is on this list and the answer is no.

---

## 7. The Phase 7 plan, if pursued

[R7 §4.4](../research/R7-collaborative-design-tools.md), renumbered 7a–7f. This is a *contingent* plan, published so the gate in §8 can be argued with numbers rather than enthusiasm.

**Assumptions:** the raster editor is complete and shipped; solo developer, full-time, with AI assistance; §5.1's items are already done.

| Phase | Scope | Credible estimate (solo + AI) |
|---|---|---|
| **7a — Single-player vector design mode** | Boards/frames on an infinite canvas, **simple Bézier paths (no vector networks)**, text layers, rects/ellipses, booleans, fills/strokes/gradients/effects, basic reusable components (no variants), shared styles. Reuses the raster core's renderer, text engine, path rasterizer, undo, plugin host and UI shell | **8–14 months** |
| **7b — Layout** | **Flex only.** Hug/fill/fixed, min/max, padding, gap, wrap, absolute escape. Incremental invalidation. Constraints. **Grid deferred** | **5–9 months** |
| **7c — Design tokens + handoff** | DTCG import/export, sets, themes, aliasing, math. Inspect panel emitting SVG/HTML/CSS. **The cheapest phase relative to perceived value** | **2–4 months** |
| **7d — Components with variants + reconciliation** | Variant matrix, component properties, `touched`-flag override model, propagation on main change, library update semantics. **The nastiest phase. Budget generously; it is debugging-bound, not typing-bound** | **6–12 months** |
| **7e — Real-time sync** | Server-per-document, LWW-per-property over the DocTree, fractional-index ordering, presence out-of-band, permissions, offline delta store + reconnect + checkpointing, version history. **Plus** the operational reality: auth, storage, uptime, on-call | **8–16 months + a permanent ops burden** |
| **7f — Prototyping** | Triggers, actions, overlays, scroll, transitions, Smart Animate node matching. Variables and conditionals deferred | **4–8 months** |

**What a credible MVP is:** 7a + 7b + 7c + a cut-down 7d — roughly **"Penpot circa 2023"**: boards, paths, text, components with overrides, flex layout, tokens, inspect, single-player or lightly collaborative. That is **~20–34 months of full-time solo work, and it is *not yet* a collaborative tool.**

**What adding sync costs:** with 7e, a credible **collaborative** MVP is **~30–50 months — three to four years, solo, full-time** — plus an ops burden that does not end. `00` §5.3 currently excludes cloud services partly because Photopea's entire hosting bill is ~$50/year for having no server; 7e permanently destroys that structural advantage, and that cost is not in the month count above.

### 7.1 What AI assistance does and does not compress

R7 is precise about this, and the precision is the point ([R7 §4.4](../research/R7-collaborative-design-tools.md)). It is the same profile `_SPINE.md` §7 and [`09` §7.2](09-Implementation-Roadmap.md) already apply to the raster editor, restated for this domain.

**AI genuinely accelerates known-shape code** — parsers, serializers, DTCG import/export, UI panels, CRUD, test scaffolding, migration scripts, documentation. **Call it 2–4× on that category, which is maybe 40% of the work.**

**It does not meaningfully compress:**

| Area | Why | Bound by |
|---|---|---|
| Layout invalidation correctness | The bug is in *when* you recompute, not in the code that recomputes | debugging |
| Component override reconciliation semantics | **Nobody has written down the right answer** — Figma's is a heuristic and Penpot's is a design choice | specification |
| Sync correctness under concurrency | Interleavings, not syntax | reasoning |
| Performance at 50k nodes | You cannot reason your way to a profile | measurement |
| Renderer edge cases | The oracle is a human eye | visual inspection |

**Those are the *long* parts, and the estimates above already assume AI assistance.** `09` §7.2 assumption 2 puts the same warning in one line: *"Do not let a 5× multiplier on the easy 40% convince you the hard 60% got faster."*

---

## 8. Decision gate G5

A formal gate, in the style of [`09` §6](09-Implementation-Roadmap.md)'s G1–G4. [`_SPINE.md` A7](_SPINE.md) names **G5 the only door** into Phase 7. `09` §6.5 now carries the gate row and the phase-overview entry; **this section is the detailed specification behind it and governs where the two differ**. **It is not scheduled.** It becomes schedulable only after G3 passes and the product has been in the market long enough to produce the evidence below — realistically no earlier than **12 months after the MVP-0 release** (expected month 25 + 12 = month 37 at the earliest).

### 8.1 The question

> **Is there a named, evidenced reason the market wants collaborative design tooling *from us*, that is stronger than the reason to keep improving the raster editor?**

The question is deliberately comparative. "Would this be nice?" always answers yes. The gate asks what the same 30–50 months buys if spent on the raster product instead.

### 8.2 Evidence required — all of it, before the meeting

1. **The raster editor has shipped.** MVP-0 is public, `00` §6's Phase 4 criteria are met, and the fidelity matrix in `07` §13 is published and accurate. **This is a hard precondition, not a factor to weigh.**
2. **A revenue or adoption threshold, set in advance.** OQ-00-01 must be settled first, because the threshold's units depend on the business model. The threshold must be written down *before* the evidence is gathered, and it must be a number that the raster product alone could plausibly miss.
3. **A named reason the market wants this from *us*, specifically.** Not "designers use Figma." A named, repeated, unprompted request from identified users, with the job-to-be-done stated in their words, and an account of why Figma and Penpot do not already serve it. R7 §4.5 point 3 is the standard to beat: *the overlap in object model is much larger than the overlap in customer.*
4. **A funding and staffing plan.** 30–50 months solo is not a plan; it is a description of an outcome. If the answer is still "solo, full-time," §1.3's failure mode applies at full strength.
5. **An honest re-estimate of §7's table** against actual Phases 0–6 velocity, using the compression factor measured by [OQ-09-05](09-Implementation-Roadmap.md) rather than R7's assumption.
6. **A written answer to R7 §4.5 point 7 and point 8** — why *collaborate on raster first* (§9.1) and why *interoperate rather than compete* (§9.1) are worse uses of the same time. If they are not worse, the gate has already answered itself.
7. **The support and ops model.** 7e adds permanent on-call to a solo project. `09` §7.2 assumption 6 already excludes support load from every estimate in the roadmap; this gate cannot repeat that omission.

### 8.3 The options

| Outcome | Trigger | Action |
|---|---|---|
| **Never build it** | The threshold is missed; or no named market reason survives item 3; or the answer to item 6 is that interop or raster collaboration is the better use of the time | **Close this document.** Record the decision, keep §5's options (they have already paid for themselves), and stop revisiting. This is the **default outcome and the expected one** — say so plainly rather than leaving it as a permanent open question |
| **Interoperate instead** | Demand is real but is for *exchange*, not for a design tool | Build §9.1's interop set: SVG in/out with real fidelity, `.penpot` import, a Figma/Penpot plugin round-tripping raster assets, an MCP server. **~1–2% of the cost of competing**, per [R7 §4.5](../research/R7-collaborative-design-tools.md) point 8, and it strengthens rather than dilutes the raster positioning |
| **Collaborate on raster first** | Demand is for *collaboration*, not for *vector design* | Comments, presence, version history, cloud sync, and LWW co-editing of the document tree with pixel edits handled per §4.5's strategy (b)/(a)/(d). R7 prices this at **6–12 months on top of a well-built core**, it differentiates directly against Photoshop, and it serves existing users. **Requires an ADR amending `00` §5.3 and `_SPINE.md` §0** |
| **Build 7a–7c only** | Demand is for *design authoring*, single-player, with handoff — and the funding plan is real | Boards, paths, components, flex, tokens, inspect. **No sync, no backend, no teams.** ~15–27 months. This is the only variant that does not create a company |
| **Build the full 7a–7f** | Every item in §8.2 is satisfied, **including a funding and staffing plan that is not "solo"** | Proceed, with the gate's own evidence written into a new roadmap. **Requires ADRs amending `00` §5.3 and `_SPINE.md` §0, and a rewrite of `09` §2's phase table** |

### 8.4 Who decides

**The architect decides, and the decision is recorded as an ADR either way** — including "never build it", which is the outcome most likely to be left undocumented and therefore most likely to be silently relitigated. The gate cannot be passed by an agent, by a contributor, or by this document. Per `CLAUDE.md` §8, phase scope is an escalate-and-stop item; Phase 7 work started without a recorded G5 outcome is a scope violation regardless of how good it is.

---

## 9. If we build it — design principles

Contingent on §8. Recorded now because these are the choices that would be hardest to reverse later, and because two of the three (§9.1's interop, §9.3's agent surface) are worth doing **even if G5 answers "never build it."**

### 9.1 Open standards, and interoperation before competition

**SVG and CSS as first-class, not as an export filter.** Penpot's structural advantage is real and worth copying: because its layout *is* flex and grid, its exported CSS is structurally meaningful rather than a pile of absolute offsets ([R7 §1.7](../research/R7-collaborative-design-tools.md), [Penpot inspect docs](https://help.penpot.app/user-guide/inspect/)). A tool whose internal model is CSS-shaped exports honest CSS; one whose model is not, does not.

**Caveat, carried from R7:** none of the three tools round-trips SVG losslessly, for structural reasons — SVG has no auto-layout, no components/instances, no variables/modes, no prototyping, no constraints, and a blend/filter model that only partially matches. Figma's vector networks in particular **cannot** be represented as SVG paths without flattening away the network topology. `[UNVERIFIED]` — R7 found **no rigorous published round-trip fidelity benchmark** for any of the three ([R7 §1.9](../research/R7-collaborative-design-tools.md)).

**DTCG tokens as the native token format**, not an export target. Penpot's tokens *"adhere to the Design Tokens Format Module… a draft by the W3C DTCG"* and *"can be exported… or integrated into other tools directly, without conversion"* — ~16 token types, sets with last-wins ordering, multidimensional themes, `{token.name}` aliasing, and math expressions with `roundTo()`. Figma's variables are **not** DTCG-native and need plugins or the REST API to export. The spec reached **first stable version 2025-10-28** ([R7 §1.5](../research/R7-collaborative-design-tools.md), [Penpot design tokens](https://help.penpot.app/user-guide/design-tokens/)). Penpot's own documented limitations are worth inheriting as warnings: renaming a token *"will break any references to their old names"*; tokens cannot apply to grouped elements; font units are px-only today.

**Interoperate rather than compete — the middle option R7 names explicitly** ([R7 §4.5](../research/R7-collaborative-design-tools.md) point 8), and §8.3's second outcome: ship SVG import/export with real fidelity; ship `.penpot` import (ZIP + JSON, documented); ship a Penpot plugin and a Figma plugin that round-trip raster assets; ship an MCP server so agents can drive Psyclone from a design context. **Be *the raster engine that design-tool users reach for*.** R7 prices this at roughly **1–2% of the cost** of building a competing design tool, and it strengthens rather than dilutes the raster product's positioning.

### 9.2 Design-to-code fidelity, stated honestly

Independent evaluation of Figma-to-code pipelines found Figma Make output *"heavy on absolute positioning and non-semantic layers"* and therefore *"absolutely unusable and not scalable"* — no semantic buttons or inputs, static layouts, poor responsiveness, with exporter quality collapsing on messy files. The evaluator's conclusion: **no single approach achieves both pixel precision and production-ready code** ([R7 §1.7](../research/R7-collaborative-design-tools.md), [Anna Arteeva](https://annaarteeva.medium.com/figma-to-code-6313b420ef5a)). Vendor counter-evidence exists — Affirm rebuilt *"major product flows in fewer than two days"* with MCP + Code Connect — but that is a vendor case study about a team with pristine files and pre-existing mappings.

**The honest framing, which any Psyclone claim must respect:** design-to-code fidelity is bounded by whether the *design file's structure encodes the component structure*. Tools cannot recover semantics that designers never expressed. **This is a social/process problem dressed as a technical one, and any claim of "design-to-code fidelity" that does not discuss file hygiene is marketing.** `00` §4's posture on the PSD fidelity matrix — publish what is true, name what is lost — is the same discipline and applies here unchanged.

### 9.3 An AI-agent-facing surface

**The constraint is already in place.** [R7 §4.2](../research/R7-collaborative-design-tools.md) item 9 — *"IDs in, commands in, patches out"* — is §5.4's prohibition 9, adopted for a completely different reason (never pinning the internal representation through the plugin API). That constraint is **exactly** the shape of an MCP tool surface:

- **IDs in** — every reference is a stable ULID (§5.1 item 1), never a path, an index, or "the current layer".
- **Commands in** — the same `CommandBatch` the UI submits (`03` §6.3), transactional and batched.
- **Patches out** — the Layer-B write set (§4.6, §5.1 item 7), which is a diff an agent can reason about without re-reading the document.

An agent surface built on anything else — screenshots, coordinates, a mutable handle into internal structures — is not reproducible, not testable, and not versionable.

**Prior art.** Figma's **Dev Mode MCP server** started as a local integration and gained **remote** access in September 2025, letting agents connect *"from your IDE, from an AI coding agent, or even from a browser-based model"* without the desktop app; **both were in beta at announcement and Figma did not state a GA date** ([R7 §1.7](../research/R7-collaborative-design-tools.md), [Introducing our Dev Mode MCP server](https://www.figma.com/blog/introducing-figma-mcp-server/), [Design Context, Everywhere You Build](https://www.figma.com/blog/design-context-everywhere-you-build/)).

**And the cheaper design worth copying.** Penpot's official `penpot-mcp` exposes `execute_code`, `high_level_overview`, `penpot_api_info`, `export_shape` and `import_image`. R7's read of `execute_code` is the useful one: it is **a scripting escape hatch rather than a curated tool surface** — *"one tool that runs plugin-API code beats fifty hand-written MCP tools."* For Psyclone that maps directly onto `09`'s **Phase 6 sandboxed script API**: if the script API exists, the MCP server is a thin adapter over it plus a document-overview tool, not a second API. That is a Phase 6 opportunity, not a Phase 7 one, and it does not require G5.

`[UNVERIFIED]` — carried from [R7 §1.8](../research/R7-collaborative-design-tools.md): Figma's plugin sandbox implementation technology (QuickJS vs realms vs other); their docs describe the `<iframe>` UI layer but not the scenegraph sandbox.

---

## 10. Open questions

Registered in this document's `OQ-14-nn` namespace. Questions owned by other documents keep their own IDs and are referenced, not duplicated.

| ID | Question | Why it is open | How to settle | Decide by |
|---|---|---|---|---|
| **OQ-14-01** | ~~Does fractional indexing (§5.1 item 2) replace `04` §3.1's `children: Map<LayerId, LayerId[]>` outright, or sit alongside it as a derived ordering key?~~ | **Resolved 2026-08-06 — it replaces it as the authoritative form and the array survives only as a derived index.** `04` §3.1 now states that `position = (parent, frac)` on each layer is the authoritative statement of order and parentage, and that `LayerTree` (`roots` / `children` / `parent`) is a **derived runtime index**, rebuilt from the layers' positions, sorted by `frac`, never serialized and never the thing an edit writes. `04` §9.3's manifest carries **no `tree` key** at all; `07` §9.2 restates it. §3.1's five arguments for the flat map are unaffected, and INV-01…INV-08 stand as consistency checks on the derived index, with **INV-38…INV-41** added to tie it to `position` and to bar arena handles from the file | Closed. Evidence: `04` §3.1, §9.3, INV-38…INV-41; `07` §9.2; `03` §6.3's `SetPosition` patch. The reorder-cost and `.psy`-diff measurements survive as **P1-36**'s `proptest`/bench work, not as an open representation question |
| **OQ-14-02** | Should the change feed carry **patches** (`(id, prop, value)`) in addition to `03` §6.4's invalidation fields, or should patches be a separate subscription? | `ChangeNotification` is already coalesced per rAF tick and tuned for the render path. Adding a patch array to every notification may make the hot path pay for a feature only autosave, the plugin API and a future sync layer consume | Measure the encode cost of the patch array at `09` G1's 60-layer/4K working point against OQ-03-02's 2 ms threshold. If it is material, make patches a separate, non-coalesced subscription | Gate G1 |
| **OQ-14-03** | Does `HistoryEntry.origin` (§5.1 item 9) need a value richer than a single-user constant before Phase 7? | R7 calls the tag *"free now, mandatory later."* A single-user product has exactly one origin, so the field is a constant — but the *plugin*, *script* and *Action* origins are all real in Phase 6, and distinguishing them is genuinely useful for a History panel and for crash triage | Define the enum as `{ User, Plugin(PluginId), Script(ScriptId), Action(ActionId), Remote(SessionId) }` at Phase 0 cost and leave `Remote` unconstructed until Phase 7 | Before P1-07 |
| **OQ-14-04** | Does DTCG token support (R7 Tier 3 item 13) become a scheduled raster feature — user-facing swatch libraries, brand palettes, export presets — or stay out of scope? | R7 calls it the cheapest item on its entire list (weeks, against a spec stable since 2025-10-28) and genuinely useful to a raster editor. But `01` has no row for it, and §5.2 does **not** adopt it. Unscheduled cheap features are how scope creeps | Ask at G2's user study whether shared palettes and export presets are a real need. If yes, it is an `01` row and a Phase 6 item; if no, close this | Gate G2 |
| **OQ-14-05** | What exactly is the revenue or adoption threshold in §8.2 item 2, and in what units? | It cannot be set until [OQ-00-01](00-Vision-and-Scope.md) settles the business model, and a threshold set *after* seeing the evidence is not a threshold | Set it in writing within one month of the OQ-00-01 decision, as an amendment to §8.2. A threshold that arrives with the gate is a rationalisation | End of Phase 2 (with OQ-00-01) |
| **OQ-14-06** | Is "collaborate on raster first" (§8.3, [R7 §4.5](../research/R7-collaborative-design-tools.md) point 7) actually a *better* option than this document treats it as — i.e. should it have its own gate, earlier than G5? | R7 prices it at 6–12 months on a well-built core, says it differentiates directly against Photoshop, and says it serves existing users. That is a materially better risk profile than Phase 7. But it collides head-on with `00` §5.3 and `_SPINE.md` §0, both of which exclude cloud services **by decision**, and with the ~$50/year hosting advantage `00` §5.3 explicitly intends to copy from Photopea | Do not decide here. If G2's or G3's user evidence shows collaboration demand from *raster* users, that is the trigger to write a separate ADR proposing an amendment to `00` §5.3 — not to widen this document | Gate G3 |
| **OQ-14-07** | Does Penpot's `update-file` **reject**, **rebase**, or **blindly apply** stale-`revn` submissions? | `[UNVERIFIED]` in [R7 §2.3](../research/R7-collaborative-design-tools.md). It is the single most decision-relevant unknown in the entire sync analysis: it determines whether a revision-numbered change log is a *sufficient* conflict-resolution mechanism or merely a *sequencing* one | Read `app/rpc/commands/files_update.clj` in the Penpot repository. **Only worth doing if G5 opens** — it is a Phase 7 question and reading it now is §6's waste | Phase 7 start, if ever |
| **OQ-14-08** | Does the namespaced metadata bag (§5.1 item 6) live on `LayerBase` only, or on the `Document` and on masks/effects too? | Figma's `setPluginData` and Penpot's `:set-plugin-data` are both per-object. But document-level plugin state has no other home, and `04`'s `unknownData` already exists at both levels for *foreign* data | Follow `unknownData`'s existing placement exactly — wherever it appears, `meta` appears — so there is one rule rather than two | Before P1-07 |

---

## 11. Conformance

This document conforms to [`_SPINE.md`](_SPINE.md) as amended (A1–A7) and to ADR-029…ADR-033. It asserts no normative constraint of its own; **A7 is the normative form of §1.1's ruling and of §5.1's option set, and where this document's wording differs from A7's, A7 governs.**

**Specifically it does not change:**

- **`_SPINE.md` §0** — "cloud collaboration" remains an explicit v1 non-goal.
- **`00` §5.3** — "Cloud collaboration, cloud documents, comments, version history" remain **genuinely out**, and `00` §5.3's own rule stands: *"These are not 'later.' They are decisions. Reopening any of them requires an ADR."* §8.3's outcomes state which ones would need that ADR, and §8.4 records that the ADR is written either way.
- **`09` §2** — the phase table remains 0–6, with the same durations and the same 24–42 month total. "Phase 7" is a label created by this document for gated, unscheduled work; it is not a row in `09`.
- **`01`** — no feature row is added, changed, or re-phased.

**What it depends on, and does not create:** Spine amendment **A7** and **ADR-029…ADR-033** (§5.3), which adopt the §5.1 option set. Every one of those items is justified by the raster editor alone; none is justified by Phase 7, and if any could only be justified by Phase 7 it would belong in §6 instead.

**What it adds that is genuinely new:** decision gate **G5** (§8), which `_SPINE.md` A7 names as *"the only door"* into Phase 7 and locates in `09` §6. Until `09` §6 carries a G5 row, §8 of this document is its specification.

**Documents this one defers to on every point of substance:** `_SPINE.md`, `04` (document model and `.psy`), `03` (boundary and history), `09` (phases, gates, estimation), `00` (scope), `08` (ADRs). Where this document summarises any of them, that document governs.

**Source discipline:** every factual claim about Figma, Adobe XD or Penpot in this document comes from [`R7-collaborative-design-tools.md`](../research/R7-collaborative-design-tools.md) and is cited to it inline, with R7's primary sources linked. R7's `[UNVERIFIED]` marks are carried forward at §2.4, §4.2, §4.3, §4.4, §4.5 and §9.3, and none has been upgraded. No capability, date, or estimate in this document was invented.
