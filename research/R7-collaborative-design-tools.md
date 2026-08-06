# Collaborative Design Tooling — Architecture Research for **Psyclone**

*Research date: 2026-08-06. All claims sourced; unverified items marked `[UNVERIFIED]`.*

---

## Executive summary (read this if you read nothing else)

1. **Penpot is MPL-2.0, not AGPL.** This materially changes the strategic picture — MPL-2.0 is file-level copyleft and permits combination with proprietary code. Verified from the repo's `LICENSE`. ([LICENSE](https://raw.githubusercontent.com/penpot/penpot/develop/LICENSE), [repo](https://github.com/penpot/penpot))
2. **Adobe XD is dead in all but name.** Adobe: *"Adobe XD is currently in maintenance mode to support the needs of existing customers."* Maintenance mode since May 2023; team dissolved; no standalone sales; Figma acquisition terminated Dec 2023 with a $1B break fee. ([The Register](https://www.theregister.com/2024/01/31/adobe_no_plans_to_invest/))
3. **Figma explicitly rejected OT.** Their model is *last-writer-wins per property*, an object tree with **parent pointers stored on the child**, and **fractional indices** for sibling order — with parent link and index stored as one atomic property. ([Figma multiplayer](https://www.figma.com/blog/how-figmas-multiplayer-technology-works/), [ordered sequences](https://www.figma.com/blog/realtime-editing-of-ordered-sequences/))
4. **Penpot is *not* CRDT.** It is a server-authoritative, revision-numbered change log (`update-file` with `revn` + `changes[]`), Clojure/JVM + PostgreSQL + Redis pub/sub + WebSocket, with children stored as a **positional vector** of UUIDs. ([backend arch](https://github.com/penpot/penpot-docs/blob/main/technical-guide/developer/architecture/backend.md), [shape schema](https://raw.githubusercontent.com/penpot/penpot/develop/common/src/app/common/types/shape.cljc))
5. **Your tile-based CoW raster design is a liability *and* an asset.** Pixel data mostly cannot participate in a CRDT — but a content-addressed tile map is the single best raster/CRDT bridge that exists. Details in Part 2.7.
6. **Honest reuse ratio: ~15–25%** of a Figma-class tool is reusable from a completed Photoshop-class tool, and that fraction is the *bottom half* (rasterizer, text shaping, transforms, undo infra, plugin host, UI shell) — not the half users perceive as "Figma."
7. **Verdict: second product wearing the same binary.** But the cheap options are genuinely cheap (~2–5% extra effort in Phases 0–4) and most of them *improve the raster editor anyway*. Take the options; don't take the product.

---

# Part 1 — Feature analysis

## 1.1 Adobe XD — status verified

| Fact | Detail | Source |
|---|---|---|
| Official Adobe statement | *"Adobe XD is currently in maintenance mode to support the needs of existing customers."* | [Register](https://www.theregister.com/2024/01/31/adobe_no_plans_to_invest/) |
| Maintenance mode start | May 2023 | [Register](https://www.theregister.com/2024/01/31/adobe_no_plans_to_invest/) |
| Adobe on investment | *"Adobe has no plans to further invest in the product."* / *"Adobe disinvested [in XD] years before an agreement was reached on Figma."* | [Register](https://www.theregister.com/2024/01/31/adobe_no_plans_to_invest/) |
| Team | XD team dissolved per internal sources | [Register](https://www.theregister.com/2024/01/31/adobe_no_plans_to_invest/) |
| Revenue | ~$15–17M/year (trivial for Adobe) | [Register](https://www.theregister.com/2024/01/31/adobe_no_plans_to_invest/) |
| Sales | No longer sold standalone to new customers; CC All Apps only for existing users; still carries a "beta" label in CC | [Mapsoft](https://mapsoft.com/adobe-xd-end-of-life/) |
| Figma deal | $20B, announced Sept 2022, terminated Dec 2023 under DoJ/EC/CMA pressure; Figma received $1B termination fee | [Register](https://www.theregister.com/2024/01/31/adobe_no_plans_to_invest/) |
| Formal EOL date | **None announced.** Adobe's own product overview page still shows no discontinuation notice as of 2026 | [Adobe XD overview](https://helpx.adobe.com/xd/desktop/introduction/adobe-xd-overview.html) |

**What actually happened:** Adobe stopped investing in XD *before* the Figma deal (their own framing), used the Figma acquisition as the strategy, lost the acquisition to regulators, and then did **not** revive XD. XD is a zombie: shipped, supported for security/bugs, no roadmap, no new customers. It is included below as a *design-space datapoint*, not as a live competitor.

**XD's model (for the comparison table):** artboards; components with **multiple states** (including hover/toggle) rather than Figma's variant matrix; **Repeat Grid**; **Stacks + fixed padding** as the auto-layout analog; responsive resize + constraints; prototyping with **auto-animate**, overlays, timed/keyboard/gamepad/voice triggers, MP4 recording; cloud documents with co-editing; **Design Specs** for handoff; plugin ecosystem (UXP/JS). ([Adobe XD overview](https://helpx.adobe.com/xd/desktop/introduction/adobe-xd-overview.html), [component states](https://helpx.adobe.com/xd/help/create-component-states.html), [Repeat Grid](https://adobe.com/no/products/xd/features/repeat-grid.html)) `[UNVERIFIED]` — internals of the `.xd` container format; I found no authoritative spec.

---

## 1.2 Core object model

### Figma

Documents are trees. *"Every Figma document is a tree of objects, similar to the HTML DOM."* ([multiplayer blog](https://www.figma.com/blog/how-figmas-multiplayer-technology-works/)) The plugin API exposes it as a scenegraph rooted at a `DocumentNode` with `PageNode` children. ([plugin docs](https://developers.figma.com/docs/plugins/))

Hierarchy: Document → Pages → Sections → Frames (boards) → Groups / Components / Instances / Shapes / Text / Vector nodes / Images (as fills).

**Vector networks** are the structurally distinctive part. Figma abandoned the "path = chain of nodes, each with ≤2 neighbours" model in favour of a **general graph**: nodes with IDs and positions, edges holding two "edge parts" (node ref + optional cubic Bézier control point). Multiple edges may join the same pair of nodes; vertices have arbitrary degree; a single object can contain three-way intersections that would require several separate paths in a classical model. ([Figma: Introducing Vector Networks](https://www.figma.com/blog/introducing-vector-networks/), [Alex Harri: The Engineering behind Figma's Vector Networks](https://alexharri.com/blog/vector-networks))

The hard part is *fill*. Because a network is a graph rather than a closed contour, Figma must:
1. Build an **expanded graph** — detect all edge–edge intersections, insert nodes there, split edges (cubic↔cubic can yield up to 9 intersections; self-intersecting Béziers need hidden intermediate nodes).
2. Run a **minimal cycle basis** algorithm — start from the leftmost node, traverse using CW/CCW ordering rules computed via 2-D vector determinants, remove found cycles and their degree-1 "filaments," repeat until no edges remain.
3. Disambiguate curve directions using the **tangent at the start point** (`n0 → cp0`), falling back to a tessellated "laser" method when curves are parallel or arc behind one another.
4. Apply the **even-odd rule** for nesting, tracking cycle parent/child relations to avoid redundant fills.

Harri notes this remained *"stumping"* after six months of implementation effort, particularly for fill-modification edge cases. **Take this number seriously.** ([Alex Harri](https://alexharri.com/blog/vector-networks))

### Penpot

Verified from source. Shape types: `#{:frame :group :bool :rect :path :text :circle :svg-raw :image}`. Base record: `Shape [id name type x y width height rotation selrect points transform transform-inverse parent-id frame-id flip-x flip-y]`. Children are `[:shapes [:vector ::sm/uuid]]` — **a positional vector of child UUIDs**. IDs are UUIDs. ([shape.cljc](https://raw.githubusercontent.com/penpot/penpot/develop/common/src/app/common/types/shape.cljc))

Note the two consequences: (a) **no vector networks** — Penpot has `:path`, i.e. classical Bézier paths; (b) **ordering is array position**, with a dedicated `:reorder-children` change op. This is a real architectural difference from Figma and it constrains their concurrency story (see Part 2.3).

The file's `objects` are stored as a flat map keyed by UUID, optionally fragmented across `file_data` rows via the `pointer-map` feature flag for large files. ([DeepWiki: penpot](https://deepwiki.com/penpot/penpot))

### XD

Artboards + layers + groups + classical paths. Repeat Grid is a distinctive object type — a data-bound repeating container. No vector-network equivalent. ([XD overview](https://helpx.adobe.com/xd/desktop/introduction/adobe-xd-overview.html))

---

## 1.3 Auto Layout / Flex, and the CSS mapping

**Figma Auto Layout** supports: vertical / horizontal / **grid** flow; wrap (horizontal only); padding (uniform, axis, per-side); gap (numeric or "Auto" = space-between); alignment and distribution; resizing modes **Hug contents / Fill container / Fixed** plus min/max dimensions; and **"Ignore auto layout"** (formerly absolute positioning) which removes an object from flow while keeping frame membership. Constraints remain available on frames and ignored objects. ([Guide to auto layout](https://help.figma.com/hc/en-us/articles/360040451373-Guide-to-auto-layout))

**Critically: Figma's own documentation does not state a CSS mapping.** Auto Layout is *flexbox-shaped* but is a separate layout engine with its own semantics. The mapping is a designer/developer folk model, not a contract. Grid flow arrived as part of the Config 2025 wave. ([Config 2025 grid auto layout feedback thread](https://forum.figma.com/share-your-feedback-26/config-2025-grid-auto-layout-flow-let-s-hear-what-you-think-40316))

**Penpot took the opposite bet: implement CSS itself.** Flex Layout shipped 2023, **CSS Grid Layout shipped in Penpot 2.0 (April 2024)** with `fr` units, named/merged grid areas, auto-placement, multi-cell spanning, and full alignment control — described as *"an actual implementation of CSS Grid"* rather than a mimicry. ([Smashing: Penpot's CSS Grid Layout](https://www.smashingmagazine.com/2024/04/penpot-css-grid-layout-designing-superpowers/), [Smashing: Penpot's Flex Layout](https://www.smashingmagazine.com/2023/06/penpot-flex-layout-building-css-layouts-design-tool/))

**XD:** Stacks + fixed padding + responsive resize/constraints. Weakest of the three; never got a real 2-D layout system. ([XD overview](https://helpx.adobe.com/xd/desktop/introduction/adobe-xd-overview.html))

> **Architectural note for Psyclone:** a layout engine is not a feature, it is a *subsystem with an invalidation graph*. Both Figma and Penpot need incremental re-layout over thousands of nodes at 60fps while dragging. This is closer to writing a browser layout engine than to writing a design tool feature. Penpot — funded, full-time team — shipped flex in 2023 and grid in 2024, roughly four years after the product's public alpha.

---

## 1.4 Components — and the reconciliation problem

This is where clones die. Here is what each tool actually does.

### Figma

Model: **main component** → **component set** (a matrix of variants keyed by properties) → **instances**.

**What can be overridden on an instance:** text content and text properties (font, weight, size, line height, letter spacing, resizing); fill/stroke (type, value, opacity) on any layer; shadow/blur effects; layout guides; export settings; layer names; and **swapping nested instances**. ([Apply changes to instances](https://help.figma.com/hc/en-us/articles/360039150733-Apply-changes-to-instances))

**What cannot be overridden — quoted:**
- *"The order, or z-index, of any layers within the instance"*
- *"Position of any layers within the component, including items in an auto layout frame"*
- *"Any constraints applied to the layers"*
- *"The bounds of any text layers"*

**Reconciliation rules.** Figma preserves overrides across a variant switch **only if**:
1. layer names match between current and target variant, **and**
2. the original layer properties matched between variants *before* the override was applied.

If the target variant has a different base value for that property, *"Figma doesn't preserve our change."* Text overrides use a looser rule: they persist if the text layer name and *"hierarchy is similar."* ([same source](https://help.figma.com/hc/en-us/articles/360039150733-Apply-changes-to-instances))

**Read that carefully.** The identity of a sub-layer inside an instance is keyed on **(layer name, structural position)** — a *heuristic string match*, not a stable ID. That's why "my overrides got wiped when the library updated" is a perennial Figma complaint. ([forum: nested variant instances reset after library update](https://forum.figma.com/ask-the-community-7/nested-variant-instances-within-a-component-are-reset-after-the-library-update-35195), [forum: overrides not preserved when switching variants](https://forum.figma.com/archive-21/instance-overrides-are-not-preserved-when-switching-variants-19568))

**Component properties:** boolean, text, instance-swap, and variant properties, exposed on the instance without entering the component. ([Explore component properties](https://help.figma.com/hc/en-us/articles/5579474826519-Explore-component-properties))

**Nested instances:** you cannot push changes upward — *"You need to make those changes to the main component itself."*

### Penpot

Model: **main component** → **copy**. The copy's shapes carry a `shape-ref` back to the corresponding main shape and a `component-root` marker.

The reconciliation mechanism is explicit and documented: a **`sync-attrs` structure in `component.cljc` maps shape attributes to sync groups**, and copies carry **`touched` flags** per group; a touched group *"prevent[s] further main component changes from propagating."* ([Penpot Data Guide](https://help.penpot.app/technical-guide/developer/data-guide/))

This is visible in the change vocabulary: `:set-touched` and `:set-remote-synced` are first-class operations. ([changes.cljc](https://raw.githubusercontent.com/penpot/penpot/develop/common/src/app/common/files/changes.cljc))

**Variants** landed in **Penpot 2.10** (2025). Properties/values matrix like Figma. Override preservation uses the same class of heuristic: layers are *"connected"* when they share **the same name, type, and hierarchy level**. ([Penpot variants docs](https://help.penpot.app/user-guide/design-systems/variants/), [Penpot 2.10 release notes](https://community.penpot.app/t/penpot-2-10-go-your-own-way/9889))

**Assessment:** Penpot's `touched`-flag-per-sync-group model is *more explicit and more debuggable* than Figma's, and it's the design I would copy. It converts "did the user intend this?" into a stored bit rather than an inference. It is also considerably easier to reason about under concurrency.

### XD

Component **states** (default, hover, toggle, custom) rather than a variant matrix; overrides propagate from main to instances with per-property override tracking. Less expressive than either. ([XD component states](https://helpx.adobe.com/xd/help/create-component-states.html))

---

## 1.5 Design systems and tokens

### Figma — Variables

- **Collections** contain variables; each collection has **modes**; each mode stores one value per variable.
- The **left-most mode is the default**.
- **Resolution walks the tree**: objects default to `Auto`, meaning inherit the parent container's mode; if the parent is also `Auto`, the search continues upward; if nothing is set, fall back to the collection default. Modes can be applied to layers, frames, groups, sections, components, component sets, and pages.
- **Aliasing** (variable → variable) and **scoping** (restricting where a variable is offered) are supported.
- Mode counts are **plan-gated** (Education/Professional/Organization/Enterprise). `[UNVERIFIED]` — I could not pull the exact per-plan numeric limits from Figma's docs.
([Modes for variables](https://help.figma.com/hc/en-us/articles/15343816063383-Modes-for-variables), [Create and manage variables and collections](https://help.figma.com/hc/en-us/articles/15145852043927-Create-and-manage-variables-and-collections), [Tokens, variables and styles](https://help.figma.com/hc/en-us/articles/18490793776023-Update-1-Tokens-variables-and-styles))

Figma variables are **not** DTCG-native; DTCG export requires plugins or the REST API.

### Penpot — Design Tokens (verified: DTCG-native)

**Confirmed.** *"Penpot Design Tokens adhere to the Design Tokens Format Module… a draft by the W3C DTCG"*, and *"Tokens can be exported from Penpot or integrated into other tools directly, without conversion."* ([Penpot design tokens docs](https://help.penpot.app/user-guide/design-tokens/))

- **~16 token types**: border radius, color (Hex/RGB/RGBA/ARGB/HSL/HSLA), dimension, opacity, rotation, sizing, spacing, stroke width, number, font family, font size, font weight, letter spacing, text case, text decoration, typography composite.
- **Sets** with ordering semantics: *"the tokens that are in the set that appears last in the list will override."*
- **Multidimensional themes** with theme groups (Mode, Brand, Platform, Contrast); one active theme per group; multiple groups active simultaneously.
- **Aliasing** via `{token.name}` syntax, case-sensitive, auto-updating.
- **Math expressions** on dimension/number tokens: `+ − * /`, nested references (`{spacing.small} * {spacing.scale}`), `roundTo()` for font size.
- **Import/export**: single JSON, multi-file with `$themes.json` / `$metadata.json`, or ZIP.

**Documented limitations (stated by Penpot):** renaming a token *"will break any references to their old names"*; tokens can't apply to grouped elements; font units are px-only today (*"in upcoming releases, units will be mandatory and rem units will be allowed"*); line height only inside typography composites; plugin Tokens API *"coming soon."*

Built in collaboration with **Tokens Studio**. ([Tokens Studio: Bringing Design Tokens to Penpot](https://tokens.studio/blog/bringing-design-tokens-to-penpot-an-open-source-collaboration-for-the-design-systems-community), [Smashing: Native Design Tokens in Penpot](https://www.smashingmagazine.com/2025/05/integrating-design-code-native-design-tokens-penpot/))

**Spec status:** the DTCG spec reached its **first stable version on 2025-10-28**. ([W3C DTCG announcement](https://www.w3.org/community/design-tokens/2025/10/28/design-tokens-specification-reaches-first-stable-version/))

### XD

Colour/character/component libraries via Creative Cloud Libraries. No token/variable/mode system. Dead end.

> **For Psyclone:** DTCG token support is the *single cheapest* item on this entire list. It is a JSON schema plus a resolver with alias cycles and math. Weeks, not months. It is also directly useful to a raster editor (swatch libraries, brand palettes, export presets) with zero vector-design work.

---

## 1.6 Prototyping

**Figma** is the most advanced by a wide margin:
- Triggers → actions; **unlimited actions per trigger**, executed **top to bottom**, and *order matters* because earlier actions mutate variables read by later conditionals.
- **Conditional** action type with if/else boolean expressions; invalid expressions are *"outlined in red."*
- **Set variable** actions; **expressions** in prototypes.
- Navigate-to, scroll-to, open overlay, back, close overlay, swap, open link.
- **Smart Animate** (node matching by name across frames + interpolation), overlays, scroll behaviours (fixed/sticky), and now **Figma Motion** (timeline, keyframes, presets) shipped **June 24, 2026** — inspectable in Dev Mode and exportable as *"CSS, JSON, or framework-ready React"* plus video.
([Multiple actions and conditionals](https://help.figma.com/hc/en-us/articles/15253220891799-Multiple-actions-and-conditionals), [Use variables in prototypes](https://help.figma.com/hc/en-us/articles/14506587589399-Use-variables-in-prototypes), [Use expressions in prototypes](https://help.figma.com/hc/en-us/articles/15253194385943-Use-expressions-in-prototypes), [Config 2026 roundup](https://webdeveloper.com/news/figma-config-2026-motion-design-agent/))

This is a **state machine with a variable store and an expression evaluator**. It is a small programming language runtime living inside the design file. Do not underestimate it.

**Penpot** has interactions and flows — `:set-flow` is a first-class change operation ([changes.cljc](https://raw.githubusercontent.com/penpot/penpot/develop/common/src/app/common/files/changes.cljc)) — with triggers, navigate/overlay/open-URL actions, and animation options. It has **no** variable-driven conditional prototyping equivalent to Figma's. `[UNVERIFIED]` — I did not find a Penpot conditional-logic/expressions feature.

**XD**: auto-animate, overlays, timed transitions, and unusually broad trigger types (keyboard, gamepad, voice). Component states drive micro-interactions. Frozen. ([XD auto-animate + component states](https://www.adobe.com/products/xd/learn/prototype/component-states/use-auto-animate-and-component-states.html))

---

## 1.7 Dev handoff / inspect — and why you should be skeptical

**Figma Dev Mode** produces CSS / iOS / Android snippets, measurements, variable values, and — via **Code Connect** — maps design components to real repo components. The **Dev Mode MCP server** started as a **local** integration in Dev Mode and gained **remote** access in September 2025, letting agents connect *"from your IDE, from an AI coding agent, or even from a browser-based model"* without the desktop app. **Both were in beta at announcement**; Figma did not state a GA date in that post. ([Introducing our Dev Mode MCP server](https://www.figma.com/blog/introducing-figma-mcp-server/), [Design Context, Everywhere You Build](https://www.figma.com/blog/design-context-everywhere-you-build/))

Config 2026 extended this: **Code Layers** (executable code as a layer type, early access July 2026) and a **Design Agent** with Skills, Connectors (GitHub/Slack/Notion/Atlassian/Hex via MCP), and shared chats. ([Config 2026](https://webdeveloper.com/news/figma-config-2026-motion-design-agent/), [Canvas, Meet Code](https://www.figma.com/blog/building-figmas-code-layers/))

**Penpot Inspect** produces *"code for markup (SVG and HTML) and styles (currently CSS only but more are coming)."* ([Penpot inspect docs](https://help.penpot.app/user-guide/inspect/)) Penpot's structural advantage is real: because its layout *is* flex/grid, its exported CSS is structurally meaningful rather than a pile of absolute offsets. `penpot-export` also emits design tokens to CSS/SCSS/JSON. ([penpot-export](https://github.com/penpot/penpot-export))

**XD**: Design Specs — a read-only shared spec page with measurements and asset downloads. Handoff-era technology, superseded.

### Be skeptical

Independent evaluation of Figma-to-code pipelines found Figma Make output *"heavy on absolute positioning and non-semantic layers"* and therefore *"absolutely unusable and not scalable"* — no semantic buttons/inputs, static layouts, poor responsiveness; exporter quality collapses on messy files. The evaluator's conclusion: **no single approach achieves both pixel precision and production-ready code**. ([Anna Arteeva: Figma to Code — when precision matters](https://annaarteeva.medium.com/figma-to-code-6313b420ef5a))

Vendor-side counter-evidence exists (Affirm rebuilt *"major product flows in fewer than two days"* with MCP + Code Connect, per Figma's own blog), but that is a vendor case study about a team with pristine files and pre-existing Code Connect mappings.

**The honest framing:** design-to-code fidelity is bounded by whether the *design file's structure encodes the component structure*. Tools cannot recover semantics that designers never expressed. This is a **social/process** problem dressed as a technical one. Any claim of "design-to-code fidelity" that doesn't discuss file hygiene is marketing.

---

## 1.8 Plugin / extension APIs and AI-agent surfaces

| | Figma | Penpot | XD |
|---|---|---|---|
| Runtime | UI in `<iframe>`; scenegraph access via a restricted API surface. `[UNVERIFIED]` — Figma's docs I fetched did not name the sandbox tech (QuickJS/realms) | JS/TS plugins, `@penpot/plugin-types` typings, starter template | UXP / JS plugins |
| Model | Node tree from `DocumentNode` → `PageNode` → … ; read + write | Shape/board/page API + tokens API "coming soon" | Scenegraph API |
| Restrictions | No org/team library styles or components; no external/web fonts by URL; no file metadata (team, permissions, comments); one plugin + one action at a time | — | — |
| Contexts | Design Mode, Dev Mode, FigJam, Slides, Buzz; **codegen plugins** are a distinct type | Workspace + dashboard | — |
| Separate REST API | Yes — has file metadata and version history the plugin API lacks | Yes — `/api/rpc/command/*` | Yes |
| MCP | Dev Mode MCP (local + remote, beta) | **Official `penpot-mcp`** — tools: `execute_code`, `high_level_overview`, `penpot_api_info`, `export_shape`, `import_image` (local only). Remote (hosted, MCP key) and local (npm, browser session) modes. Operates on the focused page | None |

Sources: [Figma plugin docs](https://developers.figma.com/docs/plugins/), [Penpot plugins](https://help.penpot.app/plugins/), [`@penpot/plugin-types`](https://www.npmjs.com/package/@penpot/plugin-types), [penpot-mcp](https://github.com/penpot/penpot-mcp), [Penpot MCP docs](https://help.penpot.app/mcp/), [Smashing: Penpot MCP experiments](https://www.smashingmagazine.com/2026/01/penpot-experimenting-mcp-servers-ai-powered-design-workflows/)

Note Penpot's `execute_code` tool: it is a **scripting escape hatch** rather than a curated tool surface. That is a pragmatic, cheap design and worth copying — one tool that runs plugin-API code beats fifty hand-written MCP tools.

---

## 1.9 File formats

### Figma `.fig` — proprietary, opaque, but reverse-engineered

A `.fig` is *"a ZIP archive containing the document scene and assets"*:
- `canvas.fig` — the scene graph in **`fig-kiwi`** format
- `thumbnail.png` (400×225)
- `images/` — raw image blobs **indexed by hash**

`fig-kiwi` layout: 8-byte magic `fig-kiwi`; 4-byte version (e.g. `101`); chunk 0 = length-prefixed **Kiwi binary schema, Deflate-compressed**; chunk 1 = length-prefixed message data, **Zstd or Deflate**. **The schema is embedded in every file**, which is why third-party decoders work. The payload is a **flat array of `NodeChange` objects** that importers reassemble into a scene graph. ([DeepWiki: open-pencil file format & Kiwi codec](https://deepwiki.com/open-pencil/open-pencil/2.3-file-format-and-kiwi-codec), [figma-kiwi-protocol](https://github.com/allan-simon/figma-kiwi-protocol), [Grida io-figma](https://grida.co/docs/wg/feat-fig))

Note the deep architectural tell: **the persisted format is a change list, not a tree.** The wire protocol is the same Kiwi encoding. Figma's document *is* its change log.

### Penpot `.penpot` — open, documented, inspectable

ZIP containing `manifest.json` (version + inventory), `files/` (pages, colors, components, typographies, design tokens, media refs as JSON), and `objects/` (binary PNG/JPG/SVG). Current container **v3** (ZIP+JSON); v1 (custom binary) deprecated. Files carry a format version and a data version plus feature flags. Penpot states: *"your design data is never locked in a proprietary format. You can always unzip a .penpot file and read the JSON."* A browser-based file inspector is published. ([.penpot format docs](https://help.penpot.app/user-guide/export-import/penpot-file-format/))

### SVG fidelity

All three import/export SVG; **none** round-trip losslessly. Structural reasons: SVG has no auto-layout, no components/instances, no variables/modes, no prototyping, no constraints, and a blend/filter model that only partially matches each tool's. Figma's vector networks in particular **cannot** be represented as SVG paths without flattening to the expanded/filled form — you lose the network topology. Penpot is closest to lossless because its shapes are already near-SVG (`:svg-raw` is literally a passthrough shape type) and its layout is CSS. `[UNVERIFIED]` — I found no rigorous published round-trip fidelity benchmark for any of the three.

---

## 1.10 Feature-intersection table

### The common core — this is your true MVP surface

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

### Unique to each

| | Unique capabilities |
|---|---|
| **Figma** | **Vector networks** (non-planar graph geometry + minimal-cycle-basis fill); variant matrices + component properties (boolean/text/instance-swap/variant); **variables with modes**, aliasing, scoping, tree-inherited mode resolution; **conditional prototyping with variables + expressions**; Smart Animate; **branching & merge**; **Figma Motion** (timeline/keyframes, June 2026); **Code Layers** (July 2026); **Code Connect**; Dev Mode MCP (local + remote); FigJam/Slides/Buzz adjacent surfaces; the network effect |
| **Penpot** | **MPL-2.0 open source, self-hostable**; **DTCG-native design tokens** with sets/themes/math/aliasing and no-conversion export; **real CSS Grid + Flex** (not an analogue — the actual box model); **open `.penpot` format** (ZIP+JSON, documented, inspectable); explicit **`touched`-flag component sync model**; Rust/WASM/Skia tile renderer; official MCP server with `execute_code` |
| **XD** | **Repeat Grid** (data-bound repetition — genuinely novel, never copied well); component **states** incl. hover/toggle; voice and gamepad prototype triggers; MP4 prototype recording; tight Creative Cloud asset flow. All of it frozen. |

---

# Part 2 — The architecture that makes multiplayer possible

## 2.1 Figma's multiplayer architecture — verified specifics

**They explicitly rejected OT.** Evan Wallace: *"OTs were unnecessarily complex for our problem space."* The blog elaborates that OT produces *"a combinatorial explosion of possible states which is very difficult to reason about."* The ordered-sequences post reinforces it: they prefer *"simple algorithms that are easy to understand and implement"* because OT's complexity *"increases quadratically with operation types."* ([multiplayer](https://www.figma.com/blog/how-figmas-multiplayer-technology-works/), [ordered sequences](https://www.figma.com/blog/realtime-editing-of-ordered-sequences/))

**Not a true CRDT either.** *"Figma isn't using true CRDTs though. CRDTs are designed for decentralized systems where there is no single central authority."* Figma is centralised, so they kept CRDT-derived correctness properties and dropped CRDT machinery.

**Last-writer-wins, per property.** *"Figma's multiplayer servers keep track of the latest value that any client has sent for a given property on a given object."* On conflict, *"the document will just end up with the last value that was sent to the server."* And crucially: *"Changes are atomic at the property value boundary. The eventually consistent value for a given property is always a value sent by one of the clients."*

**This is the key design decision.** The sync layer's entire op vocabulary is `set(object_id, property, value)`. Everything else — every rich user gesture — *lowers* to that. That is how they get commutativity without OT: **not by making rich commands commute, but by shrinking the vocabulary at the sync boundary until commutativity is trivial.**

They are explicit that this breaks concurrent text editing: *"This use case isn't one we're optimizing for."*

**Object tree with parent pointers on the child.** *"The approach we settled on was to represent the parent-child relationship by storing a link to the parent as a property on the child."* This preserves object identity across concurrent edits — you never rewrite a parent's children array, so two people reparenting different children don't collide.

**Concurrent reparenting.** The server rejects cycles, but a client can transiently reach an invalid state: *"A client could end up in a state where it has both sent the server an unacknowledged change to parent A under B and also received a change from the server that parents B under A."* Resolution: temporarily remove the conflicting objects from the tree until the server rejects the operation.

**Fractional indexing.** *"An object's position in its parent's array of children is represented as a fraction between 0 and 1 exclusive."* Insert between two siblings by averaging their indices. **And the load-bearing constraint:** *"the parent link and this position must both be stored as a single property so they update atomically."*

The details from the dedicated post ([realtime editing of ordered sequences](https://www.figma.com/blog/realtime-editing-of-ordered-sequences/)):
- Positions are **strings in base 95** (the printable ASCII range, not base 10), with the leading `0.` omitted.
- They use **arbitrary-precision fractions, not 64-bit doubles**, *"so that we can't run out of precision after lots of edits."*
- **Tie-breaking is server-side**: *"the server can avoid ever having two objects with an identical position by just generating and assigning a unique position to the second insert operation."*
- Acknowledged costs: index strings grow over time (*"isn't a concern"* for them); concurrent insertions **may interleave** rather than linearise, which is *"usually fine"* in a design context.

**Server-per-document.** *"Our servers currently spin up a separate process for each multiplayer document which everyone editing that document connects to."* Confirmed in the Rust rewrite post: documents are distributed across workers, **each document lives on exactly one worker**, and a separate **Rust child process handles each document, communicating with the host over stdin/stdout**. They moved off TypeScript/Node because single-threaded Node meant *"a single slow operation would lock up the entire worker until it was complete"* — specifically document encoding on large files. Post-rewrite, *"serialization time is now over 10x faster."* ([Rust in Production at Figma](https://madebyevan.com/figma/rust-in-production-at-figma/))

**Undo/redo.** Their stated invariant: *"if you undo a lot, copy something, and redo back to the present (a common operation), the document should not change."* Implementation is asymmetric: *"an undo operation modifies redo history at the time of the undo, and likewise a redo operation modifies undo history."*

**Offline.** Offline edits are stored in IndexedDB as **deltas** — *"property changes on a per-file, per-(node/layer) basis"* — not whole-file serialisations. On reconnect the client reapplies local offline changes atop the latest server version. Because disconnection creates *"implicit branches,"* Figma *"automatically create[s] a version history checkpoint… before and after applying the diff."* Documented failure modes: stale on-disk changes after sync (fixed by conservative re-serialisation within a single IndexedDB transaction), and property setters no-op'ing on reapply so observers never fire cleanup. ([Behind the feature: autosave](https://www.figma.com/blog/behind-the-feature-autosave/)) User-facing: offline changes retained up to 30 days (7 for Safari); conflicting edits produce a notification to review via version history. ([What can I do offline](https://help.figma.com/hc/en-us/articles/360040328553-What-can-I-do-offline-in-Figma))

**Branching.** Full-file branches with side-by-side and overlay diff review, grouped by page. **Constraint:** *"At the moment, you need to merge all updates from the branch into the main file. There isn't a way to select or merge specific changes."* No cherry-pick, no sub-branches. Merges archive the branch and are undoable via version restore. ([Merge branch into main file](https://help.figma.com/hc/en-us/articles/5691189138839-Merge-branch-into-main-file), [Guide to branching](https://help.figma.com/hc/en-us/articles/360063144053-Guide-to-branching))

---

## 2.2 CRDT vs OT vs server-authoritative — real trade-offs

### Operational Transformation
- **Where it works:** linear sequences with a small op vocabulary — text. Google Docs.
- **Where it breaks:** op-count explosion. Every new op type requires a transform function against *every* other op type — **O(n²) transform functions**. A design tool has dozens of op types. Figma's stated reason for rejection is exactly this.
- **Also:** OT correctness proofs are notoriously fragile; several published OT algorithms were later shown incorrect. Not a beginner-friendly foundation.
- **Verdict for a design tool: don't.** Figma didn't. Penpot didn't. tldraw didn't.

### CRDTs
- **Where they work:** genuinely decentralised / offline-first / P2P; when you need merge-without-a-server.
- **Where they break for design tools:**
  1. **Metadata overhead.** Every element carries causal metadata. Automerge 2.0 needed 700MB for Moby Dick; 3.0 got that to 1.3MB by using the compressed representation at runtime, and cut one document's load from **17 hours to 9 seconds** — which tells you how bad 2.0 was. ([Automerge 3.0](https://automerge.org/blog/automerge-3/), July 2025)
  2. **Move/reparent is not natively supported** in most list CRDTs. Naïve move = delete+insert = duplication under concurrency. This is *the* core operation in a design tool.
  3. **Tombstones and history growth.** Deleted nodes leave residue. A design file edited daily for three years accumulates.
  4. **Semantic merges are not always sensible merges.** A CRDT guarantees convergence, not *correctness*. Two people concurrently changing an auto-layout frame's direction and a child's fill-container flag can converge to a layout neither wanted.
  5. **Binary blobs don't belong in them** (see 2.7).
- **Where they're great:** you get offline, undo-with-history, and branch/merge nearly free — Automerge specifically offers document branching, merging, and change attribution via a **Git-like DAG**. ([pkgpulse CRDT comparison](https://www.pkgpulse.com/guides/yjs-vs-automerge-vs-loro-crdt-libraries-2026))

### Server-authoritative (Figma, Penpot, tldraw)
- Server is the arbiter; clients apply optimistically and reconcile.
- **Pros:** no metadata tax; permissions/validation/cycle-rejection are natural; you can enforce invariants a CRDT cannot (Figma rejects tree cycles server-side); simplest to reason about; simplest to debug.
- **Cons:** you must run servers, forever; true offline-first is bolted on; you own the reconciliation logic.
- tldraw: *"The server is authoritative for conflict resolution."* One `TLSocketRoom` per room, Cloudflare **Durable Objects** (one per room) + R2 for assets — architecturally identical to Figma's server-per-document. Presence is separate (`instance_presence` records: cursor, selection, viewport, activity timestamp; synced with `{ source: 'user', scope: 'presence' }`). ([tldraw collaboration docs](https://tldraw.dev/sdk-features/collaboration), [tldraw-sync-cloudflare](https://github.com/tldraw/tldraw-sync-cloudflare))

### Concrete CRDT options

| | **Yjs / yrs** | **Automerge** | **Loro** |
|---|---|---|---|
| Algorithm | YATA (linked list of ops) | RGA + LWW, Git-like DAG | Fugue (maximal non-interleaving) |
| JS adoption | ~920K weekly downloads, 17K stars — *"the production default"* | ~85K | ~12K, *"youngest in ecosystem maturity"* |
| B4 bench: apply edits | 430 ms | 680 ms | 290 ms |
| B4: encode | 4 ms | 12 ms | 2 ms |
| B4: doc size | 160 kB | 250 kB | 68 kB |
| B4: memory | 28 MB | 41 MB | 15 MB |
| Bundle | ~18 kB (pure JS) | ~320 kB (Rust+WASM) | ~180 kB (Rust+WASM) |
| Rust core | **`yrs`** — Rust *port*, protocol-compatible | **`automerge`** — Rust *is* the core | `loro` — Rust core |
| Ecosystem | y-prosemirror, y-codemirror, y-monaco, … | intermediate | early-stage |
| Distinctive | Array **moves** supported | Branch/merge/attribution built in | 2–5× smaller encoding |

Benchmarks from [pkgpulse](https://www.pkgpulse.com/guides/yjs-vs-automerge-vs-loro-crdt-libraries-2026) — third-party, single-benchmark, treat as directional. Also see [dmonad/crdt-benchmarks](https://github.com/dmonad/crdt-benchmarks) and [josephg: CRDTs go brrr](https://josephg.com/blog/crdts-go-brrr/).

**`yrs` specifics for a Rust core:** binary- and behaviour-compatible with Yjs; bindings for C (`yffi`), WASM (`ywasm`), Python (`pycrdt`), Ruby, .NET, Swift, Kotlin, R. Supports YText with formatting, YMap with weak links, **YArray with moves**, XML types, sub-documents, snapshots, sticky indexes, and an undo manager. ([y-crdt/y-crdt](https://github.com/y-crdt/y-crdt)) Maturity caveat: latest listed release **0.21.3 (2024-10-25)**, ~15.3K downloads/month, 66 releases of which **20 were breaking**, still *"working toward feature compatibility with Yjs."* ([lib.rs/crates/yrs](https://lib.rs/crates/yrs)) — a maturing but pre-1.0 library with an evolving API. `[UNVERIFIED]` — whether a newer `yrs` shipped between late 2024 and now; the listing I fetched may be stale.

**Automerge specifics:** Rust core with JS/WASM bindings; 3.0 (July 2025) keeps the compressed columnar representation at runtime; file format compatible with 2.0. The `next` API is now default: the `Text` class is gone, native JS strings are collaborative text, `RawString` → `ImmutableString`. ([Automerge 3.0](https://automerge.org/blog/automerge-3/))

### Recommendation for a design tool

**Server-authoritative with LWW-per-property, exactly like Figma and tldraw.** Reasons:
1. You need server-side invariant enforcement (no cycles, permission checks, quota, abuse).
2. The design-tool workload is dominated by *reparent* and *reorder*, both of which are CRDT weak spots and both of which Figma solved with two tricks (parent-on-child + fractional index) that cost almost nothing.
3. Metadata overhead is a real cost at 50k-node files.
4. You will never be P2P.

**But structure your document so that a CRDT is a drop-in later** — the LWW-per-property model *is* a degenerate CRDT (an LWW-map of LWW-registers). If you build it that way, migrating to `yrs`/`automerge` is swapping the transport and the register implementation, not rewriting the document.

---

## 2.3 Penpot's approach — what it actually does

**Stack:** Clojure on the JVM; **PostgreSQL** primary store; **Redis** as message broker; soft deletes (`deleted_at` + periodic GC); async task worker. Frontend↔backend via an **RPC subsystem** over HTTP (`/api/rpc/query/*`, `/api/rpc/mutation/*`, `/api/rpc/command/*`) with **Transit** encoding (JSON-like, preserves Clojure data structures). ([backend architecture](https://github.com/penpot/penpot-docs/blob/main/technical-guide/developer/architecture/backend.md))

**Sync mechanism — notification, not state transfer.** On file open the backend *"creates a subscription in redis, with a topic that has the id of the file."* On change, *"backend sends a notification to this topic, that is received by all subscribers"* and forwarded to each user over WebSocket. Redis pub/sub is doing fan-out; **the WebSocket carries change notifications, not the authoritative state.**

**The write path** (from DeepWiki's code trace):
1. `app.main.data.workspace.shapes/update-shapes` mutates frontend state
2. `app.main.data.persistence` accumulates changes with **debouncing**
3. `app.main.repo/cmd!` sends a Transit payload
4. `app.rpc.commands.files/update-file` handles it server-side
5. Persist to `file.data` or fragmented `file_data` (pointer-map)
6. WebSocket broadcast of `file-change`
([DeepWiki: penpot](https://deepwiki.com/penpot/penpot))

**The change vocabulary** (verified from source — this is the most useful artefact in this whole report if you ever design a change log):

*Shapes:* `:add-obj`, `:mod-obj`, `:del-obj`, `:fix-obj`, `:mov-objects`, `:reorder-children`, `:reg-objects`
*Pages:* `:add-page`, `:mod-page`, `:del-page`, `:mov-page`
*Layout:* `:set-guide`, `:set-flow`, `:set-default-grid`
*Library:* `:add|mod|del-color`, `:add|mod|del-media`, `:add|mod|del-component`, `:restore-component`, `:purge-component`, `:add|mod|del-typography`
*Tokens:* `:set-tokens-lib`, `:set-token`, `:set-token-set`, `:set-token-theme`, `:set-active-token-themes`, `:rename-token-set-group`, `:move-token-set`, `:move-token-set-group`
*Other:* `:set-plugin-data` (namespaced!), `:set-comment-thread-position`, `:set-base-font-size`

Within `:mod-obj`, the **operations** are `:assign` (bulk attribute assignment, with geometry/touched flags), `:set` (single attribute), `:set-touched`, `:set-remote-synced`. *"Changes are validated against schemas, then processed sequentially"* via multimethods. ([changes.cljc](https://raw.githubusercontent.com/penpot/penpot/develop/common/src/app/common/files/changes.cljc))

**Revision numbers.** `update-file` takes `{id, sessionId, revn, changes[], features}`. `revn` is a monotonic file revision. ([issue #5112](https://github.com/penpot/penpot/issues/5112))

**Honest assessment of Penpot's concurrency model:**
- It is **server-authoritative with a sequentially-applied, schema-validated change log**. Not a CRDT, not OT.
- Ordering is **`:reorder-children` on a positional `:shapes` vector** — not fractional indexing. Two users reordering different children of the same parent concurrently write the *same* vector attribute. Under LWW that's a lost update; Penpot avoids it by serialising through the server with `revn`, plus debouncing that makes windows short.
- `[UNVERIFIED]` — I could **not** confirm from documentation or the issue tracker whether the server **rejects** stale-`revn` submissions, **rebases** them, or **applies them blindly**. Penpot's docs do not describe conflict resolution, and the Data Guide explicitly says it is not exhaustive. If this matters to you, read `app/rpc/commands/files_update.clj` directly.
- Practically: Penpot's collaboration is good enough because design edits rarely target the same property within the debounce window, and because the server totally orders everything.

**Also relevant to Psyclone:** Penpot's new renderer is **Rust + WASM + Skia + WebGL, tile-based (256px tiles with LRU cache for viewport panning)**, feature-flagged as `render-wasm/v1`, in beta June 2026. Pipeline: *"Frontend requests render → WASM executes `_render(timestamp)` → RenderState renders tiles → Skia GPU Surface outputs to WebGL Canvas."* Motivation: *"Tile rendering… was mainly used to reduce the amount of memory needed to render huge scenarios,"* replacing SVG-DOM rendering. ([Penpot's new rendering system](https://penpot.app/blog/penpots-new-rendering-system/), [DeepWiki](https://deepwiki.com/penpot/penpot), [Penpot 2.17.0](https://github.com/penpot/penpot/releases/tag/2.17.0))

**Read that again: a funded design-tool company independently arrived at Rust + WASM + tiles.** That is validation of Psyclone's core bet, and it also means Psyclone's tile infrastructure is *not* wasted if a vector mode ever happens. It is also worth noting the rollout has been rocky — see [issue #10155: "WebGL rendering is not an improvement"](https://github.com/penpot/penpot/issues/10155). Renderer replacement is hard even for the incumbent.

---

## 2.4 The hard problems

### Undo/redo in a multiplayer document

**The requirement:** local undo must undo *my* last change, not the most recent change globally.

**Figma's approach:** undo is per-user and *selective*; the invariant is *"if you undo a lot, copy something, and redo back to the present…, the document should not change."* The implementation detail that makes it work: *"an undo operation modifies redo history at the time of the undo, and likewise a redo operation modifies undo history."* ([multiplayer blog](https://www.figma.com/blog/how-figmas-multiplayer-technology-works/))

**Why this is genuinely hard:** if I set `fill = red`, you set `fill = blue`, and I undo, what should happen? Naïve inverse-application gives `fill = <my previous>`, which stomps your change — *my undo destroyed your work*. The correct behaviour ("undo my write, leaving yours") requires either (a) history-aware registers that know the write stack per property, or (b) accepting the stomp, which is what LWW-per-property does in practice.

**Design implication:** undo entries must be **op-based and authored**, not snapshot-based. An undo entry is `(author_id, [inverse ops], [affected object ids])`. A snapshot-based undo ("restore document state N") is **unimplementable** in multiplayer and is the most common thing that has to be thrown away in a retrofit.

### Presence and cursors

Universally handled as **ephemeral, out-of-band state that never touches the document**. tldraw's `instance_presence` records (cursor, selection, viewport bounds, activity timestamp) sync on a separate channel with `scope: 'presence'`. ([tldraw](https://tldraw.dev/sdk-features/collaboration))

**Design implication, and it is a cheap one:** selection, viewport, active tool, hover state, and current layer must **never** live in the document model. If they do, every mouse move is a document mutation, undo history fills with selection changes, and presence sync is impossible without a schema break.

### Offline editing and reconciliation

Figma: IndexedDB deltas, reapply-on-top-of-server-state, checkpoints before and after, 30-day retention, user notification on conflict, review via version history. ([autosave blog](https://www.figma.com/blog/behind-the-feature-autosave/), [offline help](https://help.figma.com/hc/en-us/articles/360040328553-What-can-I-do-offline-in-Figma))

The key insight: **Figma does not solve offline merge conflicts. It surfaces them and gives you an undo button.** The checkpoint-before/checkpoint-after pattern is a pragmatic admission that automatic merge of a long offline session is not reliably correct. Adopt this posture; do not promise more.

### Permissions

Not a canvas problem — an org/teams/projects/files/seats problem. Note Figma gates *branching* behind Full seats, and Dev Mode/MCP behind plan tiers. This is a **billing-and-identity subsystem**, which a desktop raster editor has zero of.

### Versioning / branching

Figma: full-file branches, no cherry-pick, no sub-branches, side-by-side/overlay diff. Community has been asking for git-like semantics for years. ([forum request](https://forum.figma.com/suggest-a-feature-11/extended-branching-version-control-merge-branch-into-branch-sub-branches-git-like-versioning-46960)) Penpot: version history; no branching equivalent I could verify. `[UNVERIFIED]`

The reason nobody has git-for-design: **structural diff of a scene graph has no canonical minimal edit script**, and semantic merge requires understanding intent that the file doesn't record. Automerge's DAG gives you the *mechanism* for branching cheaply — it does not give you a meaningful *diff UI*.

---

## 2.5 How this constrains document model and history design

The rest of this section is a direct assessment of Psyclone's stated design.

### Your design as stated
- Command-log history with copy-on-write tile snapshots
- Flat map of layers + an ordered id tree

**Good news: you are already ~70% of the way to a Figma-compatible shape.** A flat map keyed by id, plus a separate ordering structure, is precisely the model that survives a CRDT retrofit. The naïve alternative — a recursive `struct Layer { children: Vec<Layer> }` — is the one that doesn't. You've avoided the big mistake.

---

## 2.6 Point-by-point compatibility assessment

### Stable IDs — **must fix if not already done**

**Requirement:** every persisted node must carry a **globally unique, client-generatable, immutable** ID. Two clients offline must be able to create nodes without collision. That means 128-bit (ULID / UUIDv4 / UUIDv7), not a monotonic counter, and **not an arena index**.

Penpot uses UUIDs throughout ([shape.cljc](https://raw.githubusercontent.com/penpot/penpot/develop/common/src/app/common/types/shape.cljc)). Figma preserves node IDs so faithfully that importers keep them in `node.source.fig` for round-trip fidelity ([open-pencil](https://deepwiki.com/open-pencil/open-pencil/2.3-file-format-and-kiwi-codec)).

**Compatible in your design:** the flat map keyed by id — assuming the key is a real ID.
**Incompatible:** if the key is `usize`/arena index, or if IDs are reassigned on load, or if the *serialized format* uses positional references. Keep `HashMap<Ulid, ArenaIndex>` as a runtime accelerator and never persist the index.

**Cost to fix now:** ~a day. **Cost to fix in Phase 6:** a format migration touching every file every user owns, plus every plugin that captured an ID, plus every undo entry.

**ULID vs UUIDv7:** either works. ULID's lexicographic sortability gives you free deterministic tie-breaking (useful when two clients generate ids in the same millisecond and you need a stable order). Slight edge to ULID or UUIDv7.

### Ordering — **change this now; it is nearly free and it helps you today**

**Array indices are the problem.** Sibling order stored as position in a `Vec` means:
- Any reorder rewrites the whole array → the whole array is one "property" → LWW stomps concurrent reorders.
- Diffs are O(n) not O(1).
- Inserting at position 3 has different meaning to two clients with different views.

**Fractional indexing is the fix**, and Figma's exact recipe is published: a string encoding of a fraction in `(0,1)`, base 95 over printable ASCII, leading `0.` omitted, arbitrary precision, insert-between = average, server assigns a unique position on tie. ([Figma ordered sequences](https://www.figma.com/blog/realtime-editing-of-ordered-sequences/), [Evan Wallace's algo writeup](https://madebyevan.com/algos/crdt-fractional-indexing/))

**Non-obvious but load-bearing:** *"the parent link and this position must both be stored as a single property so they update atomically."* Store `position: (parent_id, frac_index)` as **one value**, not two fields. If they're separate, a concurrent reparent + reorder can produce an object claiming a parent it has no valid index in.

**Known pitfalls you should design for from the start:**
- **Index string growth.** Repeated insert-at-same-spot doubles string length. Add a periodic rebalance pass (server-side, or on save). Figma says growth *"isn't a concern"* for them; at Psyclone's scale it won't be either, but write the rebalance anyway — it's 40 lines.
- **Interleaving.** Two clients each inserting a run of 5 layers at the same spot will interleave rather than keeping runs contiguous. Figma accepts this: *"usually fine."* Accept it too.
- **Jitter.** Deterministic averaging causes two clients inserting concurrently at the same gap to produce identical keys. Add randomness to the generated key (see [fractional-indexing-jittered](https://github.com/TMeerhof/fractional-indexing-jittered)) or rely on server-side uniquing as Figma does. Do both.
- Good explainers: [Liveblocks](https://liveblocks.io/blog/how-crdts-and-sync-engines-keep-realtime-lists-ordered-with-fractional-indexing), [vlcn.io](https://vlcn.io/blog/fractional-indexing).

**Benefit to the raster product today, independent of any multiplayer:** reordering one layer among 5,000 becomes an O(1) single-property write instead of an O(n) array rewrite. Undo entries shrink. Autosave diffs shrink. Layer-panel virtual scrolling gets easier. **This pays for itself in Phase 2.**

### Are commands commutative? Must they be?

**No, and no — and trying to make them commutative is the trap.**

Here is the actual answer, and it is the most important paragraph in this report:

> **You need two op layers.**
> **Layer A — rich intent commands.** `MergeDown`, `ApplyGaussianBlur`, `FlattenGroup`, `AlignSelectionLeft`, `AutoContrast`. These are what the undo stack, the scripting API, the macro recorder, and the plugin API speak. They are *not* commutative and never will be. That is fine.
> **Layer B — the sync-level write set.** `set(object_id, property, value)` plus `set(object_id, position, (parent_id, frac))` plus `blob_ref(object_id, content_hash)`. This vocabulary is *trivially* commutative under LWW because there is essentially one operation.
>
> **The architectural requirement is that every Layer-A command deterministically *lowers* to a Layer-B write set.** That's it. That is what makes multiplayer possible later, and it costs you almost nothing to enforce now.

Figma achieved commutativity **by shrinking the sync vocabulary to one op**, not by making design operations commute. Penpot achieved it **by totally ordering everything through a server**. Neither made rich commands commutative. Neither should you.

**Concrete checks to enforce in Phases 0–4:**
1. `apply(doc, cmd) -> Vec<Patch>` where `Patch` is a Layer-B write. If a command can't express itself as patches, it's not a document command.
2. `apply` is **pure and deterministic** — no dependence on selection, active tool, wall-clock, RNG without a seeded stream, or accumulated float state. Store transforms as canonical values, not accumulated deltas, so replay is bit-identical.
3. Every command names its targets by ID. `"apply to current layer"` is a UI affordance that resolves to an ID *before* reaching the core.
4. Every command carries an **origin/author tag**. Free now, mandatory later.

### Can pixel data participate in a CRDT? — **No. Here is the split.**

**Short answer: essentially no, and you should stop looking for a way.**

Why not:
1. **Raster ops are not commutative.** "Brush stroke S over region R in blend mode M" composited in a different order gives a different image for nearly every blend mode. Even plain source-over alpha compositing is order-dependent when strokes overlap.
2. **Per-pixel LWW registers are absurd.** A 4096×4096 layer is 16.7M registers. The metadata dwarfs the data by orders of magnitude, and the *result* is visually incoherent — you'd get a checkerboard of two people's strokes rather than either person's intent.
3. **Convergence ≠ correctness.** A CRDT would guarantee both users see the same garbled image. That is not a feature.

**The usual split — and it's the same split in every tool that handles blobs:**

Figma's `.fig` stores `images/` as *"raw image blobs indexed by hash."* ([open-pencil](https://deepwiki.com/open-pencil/open-pencil/2.3-file-format-and-kiwi-codec)) Penpot's `.penpot` stores `objects/` as binary files referenced from JSON. ([format docs](https://help.penpot.app/user-guide/export-import/penpot-file-format/)) tldraw uses R2 for assets, out-of-band from the record sync. ([tldraw](https://tldraw.dev/sdk-features/collaboration))

**The pattern: the syncable document holds a content hash; the bytes live in a content-addressed store and are never merged.**

For Psyclone specifically, there are four viable strategies, and I'd combine two of them:

| Strategy | How it works | Merge granularity | Verdict |
|---|---|---|---|
| **(a) Blob-by-reference** | Doc CRDT holds `content_hash`. Bytes in CAS. Merge = LWW on the hash | Whole layer | **Baseline. Adopt.** Concurrent raster edits on one layer → one wins, or fork into a conflict layer |
| **(b) Tile-map LWW** | `Map<TileCoord, ContentHash>` as an LWW-map. **This fits your existing CoW tile design exactly** | One tile (e.g. 256×256) | **Best raster/CRDT bridge that exists.** Two people painting far apart merge perfectly. Two people painting the *same* tile → visible tile-seam. Acceptable for "rare conflict"; unacceptable for live co-painting |
| **(c) Server-serialized raster op log** | Strokes go through a totally-ordered per-layer op stream; clients apply optimistically, roll back and replay if server order differs (game-netcode style) | Per stroke | Correct for live co-painting; needs deterministic brush engine (bit-identical across platforms — hard with float/SIMD). This is roughly what collaborative painting tools do `[UNVERIFIED — I did not verify Drawpile/Magma internals]` |
| **(d) Region soft-locks** | Coarse. "Alice is editing this layer." | Layer/region | Ugly but honest, and cheap. Good fallback UX |

**Recommendation: (b) as the model, (a) as the fallback, (d) as the UX.** Skip (c) unless live co-painting becomes a product requirement, because deterministic-brush-across-platforms is a research project.

**And this is the single most important thing to get right now:** the boundary between **document mutation** (names, transforms, opacity, blend mode, effects, masks, order, group membership) and **pixel mutation** (tile content) must be a hard architectural line, with pixel content referenced **indirectly by content hash**. If `struct Layer` owns both `name: String` and `tiles: Vec<Tile>` and they serialize as one blob, you have fused the two and every retrofit is a rewrite.

This split also buys you, **today, with no multiplayer**: free dedup, free layer duplication, free version history, cheap cloud sync of just-the-doc, tiny autosave diffs, and a clean answer to "how do I sync a 4GB PSD-equivalent to a server."

### Command log vs CRDT: is your history design compatible?

**Yes, with two adjustments:**

1. **Undo entries must be op-based and authored**, not snapshot-based. `(author, [inverse Layer-B patches], [touched ids], [blob hashes])`. Your CoW tile snapshots stay — but they should be **referenced by content hash**, not by "the previous state of layer at position 3."
2. **The command log must be replayable from a base state deterministically.** This is what lets you rebase local commands over incoming server state (Figma's offline reapply). If replay isn't deterministic, offline reconciliation is impossible.

Your command log is *not* wasted — Figma's own persisted format is a **flat array of `NodeChange` objects**. Change logs are the native format of this domain.

---

# Part 3 — Raster editor vs vector design tool: how much actually overlaps?

## 3.1 Genuinely shared (reusable, and the reuse is real)

| Subsystem | Reuse | Notes |
|---|---|---|
| **Rasterization / GPU pipeline / tiling** | **High** | Penpot independently landed on Rust + WASM + Skia + **256px tiles with LRU**. Your compositor, dirty-rect logic, and tile cache transfer nearly wholesale. ([Penpot renderer](https://penpot.app/blog/penpots-new-rendering-system/)) |
| **Text engine** | **High** | Shaping (HarfBuzz), font enumeration, fallback, bidi, OpenType features, glyph cache. Design tools need *more* (auto-width/auto-height, richer inline editing perf) but the foundation is identical and it is expensive to build. Biggest single win. |
| **Path rasterization, stroking, boolean ops** | **High** | If you have shape layers with fills/strokes/booleans, this is done. Penpot's `:bool` shape type is the same problem. |
| **Blend modes, masks, clipping, effects** | **High** | Shadows, blurs, opacity, clip groups. Design tools use a *subset* of what a raster editor needs. |
| **Layer tree, selection, transform gizmos, snapping, alignment, guides, rulers** | **High** | Identical UX primitives. |
| **Undo/redo infrastructure** | **High** | If op-based and authored (Part 2). |
| **Document schema, versioning, migration harness** | **High** | Same machinery. |
| **Plugin/scripting host** | **High** | Same sandbox, same ID-based API surface, different vocabulary. |
| **UI shell** — panels, docking, shortcuts, canvas viewport, pan/zoom, tool framework | **High** | Substantial and often underestimated as a cost. |
| **Export encoders** (PNG/JPEG/WebP), scale factors, slicing | **High** | SVG export is new but adjacent. |
| **Color pickers, gradients, swatches** | **Medium-High** | Design tools mostly ignore ICC/wide-gamut/CMYK — so some raster complexity is *wasted*, not reused. |
| **Design token system** | **Low reuse, but low cost** | Neither a raster editor nor Photoshop has one. But it's weeks of work, DTCG is a stable spec as of Oct 2025, and it benefits the raster product too. |
| **Cross-platform packaging, autoupdate, crash reporting, licensing** | **High** | Real, boring, valuable. |

## 3.2 Genuinely different (new work, and most of it is large)

| Subsystem | Why it's new | Size |
|---|---|---|
| **Vector networks** | A general graph, not a chain. Requires expanded-graph intersection detection (cubic↔cubic up to 9 intersections, self-intersection handling), minimal cycle basis with CW/CCW determinant traversal, tangent-based curve disambiguation with a tessellated "laser" fallback, even-odd fill with cycle nesting and parent/child bookkeeping. One implementer reports being *"stumped"* after **six months** on the fill-modification edge cases alone. ([Alex Harri](https://alexharri.com/blog/vector-networks)) | **6–18 months.** *Or: choose simple Bézier paths. Penpot ships a credible product without vector networks.* This is the single biggest scope lever available. |
| **Layout engine (flex + grid + constraints)** | An incremental constraint/layout solver with a correct invalidation graph, running at 60fps while dragging, over thousands of nodes, with hug/fill/fixed/min/max interacting with wrap and absolute-position escapes. This is browser-layout-engine work. Penpot did flex (2023) then grid (2024) as a funded team. | **9–18 months** |
| **Component / instance reconciliation** | The `touched`-flag algebra, override diffing, propagation on main change, name-and-hierarchy matching heuristics, nested-instance semantics, variant switching with override preservation, library update propagation across *files*. **Highest bug density per line of any subsystem in a design tool** — see the volume of Figma forum complaints about lost overrides. | **6–12 months for something you'd ship** |
| **Prototyping runtime** | State machine + variable store + expression evaluator + ordered multi-action execution + smart-animate node matching + overlays + scroll behaviours. A small language runtime inside the file. | **4–9 months for a credible subset** |
| **Infinite canvas with boards** | Spatial index (R-tree/quadtree), viewport culling, LOD, off-screen board thumbnails, multi-page navigation, zoom-to-fit semantics. Your tile system transfers partially; the *scene* management doesn't. | **2–4 months** |
| **Real-time sync + presence + offline + versioning** | Server-per-document, WebSocket protocol, presence channel, permission enforcement, snapshot/persistence, checkpointing, offline delta store, reconnect reconciliation, conflict UX. | **6–12 months, plus permanent ops** |
| **Multi-file / team / project / library structure** | Accounts, orgs, teams, projects, seats, roles, sharing links, comments, library publish/subscribe/update-propagation across files, search. **This is a SaaS product, not a canvas feature.** A desktop raster editor has approximately none of it. | **9–18 months, plus billing, plus compliance** |
| **Dev handoff / code generation** | Inspect panel, CSS/SVG/HTML emission, token export, Code-Connect-style mapping, MCP surface. | **2–4 months for a Penpot-class version** |
| **Performance profile — inverted** | See below | Pervasive |

## 3.3 The performance profile inversion — this deserves its own paragraph

A raster editor's hot path: **few large pixel buffers**, GPU-bound blits and filters, memory-bandwidth bound, ~10–100 layers, per-frame work proportional to *screen area*.

A vector design tool's hot path: **10,000–100,000 small objects**, CPU-bound scene traversal, pointer-chasing, layout invalidation, property diffing, hit-testing, per-frame work proportional to *object count in viewport*. Figma's own infrastructure post flags scaling problems *"when the number of design elements nears 10,000."* ([Figma infrastructure](https://www.figma.com/blog/under-the-hood-of-figmas-infrastructure/))

**These require opposite optimizations.** Raster wants big contiguous buffers, SIMD, GPU residency, minimal CPU involvement. Vector wants cache-friendly SoA node storage, aggressive culling, incremental invalidation, and *avoiding* touching the GPU for unchanged regions. A codebase optimized for one is actively wrong for the other in its data layout.

The good news: **tiling is the bridge**, which is why Penpot converged on it. The bad news: everything above the tile cache is different.

## 3.4 The honest ratio

**~15–25% of the engineering of a Figma-class tool is reusable from a completed Photoshop-class tool.** Call it **20%**.

Breaking down where that lands:

| Layer | Reuse |
|---|---|
| Platform / shell / packaging / plugin host | ~70% reusable |
| Rendering, text, paths, effects, color | ~60% reusable |
| Document model, undo, schema, migration | ~50% reusable *if* built per Part 4 |
| Editing semantics (layout, components, prototyping, boards) | ~5% reusable |
| Collaboration + backend + teams + libraries | **~0% reusable** |

And of the *product* — the thing users pay for — the reusable fraction is **lower than 20%**, because roughly half of Figma's user-perceived value is the multiplayer server, the team/library/permissions structure, browser delivery, and the network effect of shared files. None of that exists in a desktop raster editor and none of it comes for free.

**A useful reframing:** you are not "adding a mode." You are building the *upper half* of a second application on top of a shared *lower half*. The shared lower half is real and valuable — it's why this is a 3-year project rather than a 5-year one. It is not why it's a 6-month project, because it isn't one.

---

# Part 4 — Recommendations for Psyclone

## 4.1 What to do NOW (Phases 0–4) — cheap options only

Ordered by (value ÷ cost). Every one of these also improves the raster editor on its own merits; if an item only pays off in a hypothetical Phase 6, it's not on this list.

### Tier 1 — do these; they're nearly free and they pay for themselves immediately

**1. Globally-unique stable IDs on every document node.**
ULID or UUIDv7, generated client-side, immutable for the node's life, persisted in the file. Arena indices stay as a runtime accelerator (`HashMap<Ulid, Index>`) and **never** appear in the serialized format, the plugin API, the undo log, or any external reference.
*Raster benefit today:* stable references for plugins, links, layer effects targeting other layers, and cross-document copy/paste.
*Cost:* ~1 day. *Cost if deferred:* format migration + every plugin breaks.

**2. Fractional indexing for sibling order.**
Base-95 ASCII strings, arbitrary precision, per Figma's published scheme. **Store `(parent_id, frac_index)` as a single atomic property.** Add jitter to generated keys and write the rebalance pass now.
*Raster benefit today:* O(1) reorder instead of O(n) array rewrite; tiny undo entries; tiny autosave diffs; simpler layer-panel virtualization.
*Cost:* ~2–3 days including tests.

**3. Hard separation of document mutation from pixel mutation.**
Two stores. `DocTree` = ids, names, transforms, opacity, blend, effects, masks, ordering, and **references to pixel content by content hash**. `PixelStore` = content-addressed immutable tile blobs (CAS). Never serialize them as one fused blob.
*Raster benefit today:* free dedup, O(1) layer duplication, cheap version history, tiny cloud-sync deltas, clean answer to large-document sync.
*Cost:* ~1 week if done at design time. *Cost if deferred:* the biggest single retrofit on this list.

**4. Ephemeral state stays out of the document.**
Selection, viewport, active tool, hover, current layer, panel state — separate store, never in the doc, never in undo history.
*Raster benefit today:* clean undo (no "undo my selection change"), and a prerequisite for multi-view/multi-window.
*Cost:* ~0 if done at design time; painful later.

**5. Schema version + forward-compatible serialization.**
A version field, a migration harness (Penpot's `migrations.cljc` pattern), and — critically — **unknown keys round-trip rather than being dropped**. An old build opening a new file must not silently destroy data.
*Cost:* ~2 days. *Cost if deferred:* you can never safely ship a format change.

**6. Namespaced per-object metadata bag.**
`meta: Map<Namespace, Json>` on every node. Figma has `setPluginData` namespaces; Penpot has `:set-plugin-data` with explicit namespaces. Reserve namespaces for `psyclone.*` and hand the rest to plugins.
*Raster benefit today:* plugins can annotate without schema changes; you can prototype features without format churn.
*Cost:* ~half a day.

### Tier 2 — do these; slightly more effort, still clearly worth it

**7. Two op layers — rich commands lower to property writes.**
Enforce `apply(doc, cmd) -> Vec<Patch>` where `Patch ∈ { SetProperty(id, prop, value), SetPosition(id, (parent, frac)), SetBlobRef(id, hash), Insert(id, node), Delete(id) }`. Every rich command must lower. Assert this in tests.
*Raster benefit today:* the patch stream drives incremental UI updates, incremental rendering invalidation, autosave, and the plugin change API — you stop diffing whole documents.
*Cost:* ~1 week, mostly discipline. **This is the highest-leverage item on the list.**
**Do NOT try to make commands commutative.** That is the trap. Only the *patch* vocabulary needs to be trivially mergeable.

**8. Pure, deterministic command application.**
No ambient UI state, no wall-clock, no unseeded RNG, no accumulated float drift in canonical values (store absolute transforms, not accumulated deltas). Replay from a base state must be bit-identical.
*Raster benefit today:* reproducible bug reports, replayable crash logs, testable macros, correct redo.
*Cost:* ~ongoing discipline, near-zero incremental.

**9. Op-based, authored undo.**
Undo entry = `(origin, [inverse patches], [touched ids], [blob hashes])`. Not a document snapshot. Tile snapshots stay, referenced by content hash.
*Raster benefit today:* memory-proportional-to-change undo instead of proportional-to-document; enables selective/branching undo later.
*Cost:* ~3 days if designed in; a rewrite if not.

**10. Headless core as a first-class build target.**
The Rust document engine must compile and run with no UI, no windowing, no GPU — `apply(cmds) -> Vec<Patch>` plus load/save. Add a CI job that builds and tests the headless target from Phase 0.
*Raster benefit today:* CLI batch processing, server-side thumbnail/preview rendering, fuzzing, property-based testing, fast test suite.
*Cost:* ~2 days plus a CI job. *Value later:* the difference between "write a sync server" and "rewrite the core."

### Tier 3 — worth considering, lower urgency

**11. Structured text model even if you render flattened.** Runs + attributes, not a raster blob. Cost: moderate. Value: makes a future text layer, search, accessibility, and any handoff feature possible at all.

**12. Keep vector geometry authoritative.** Shape layers store paths and re-rasterize; never bake to pixels and discard the geometry.

**13. DTCG token support.** Weeks of work against a spec that hit v1 stable Oct 2025. Genuinely useful in a raster editor for palettes and export presets, and it's the only Part-1 feature that's cheap.

**14. Content-hash everything.** Blobs, tile sets, embedded assets, fonts. Enables dedup, caching, incremental sync, and a git-like object store later.

---

## 4.2 What NOT to do in Phases 0–4

These are the decisions that foreclose the option, ordered by damage.

1. **Do not fuse pixel data and document metadata into one serialized structure.** If `Layer` owns `tiles` directly and they persist together, you cannot ever sync the doc without syncing gigabytes, and you cannot ever CRDT the doc.
2. **Do not key persisted data by arena index, array position, or z-order integer.** Anywhere. Including in the plugin API, the undo log, and file references.
3. **Do not serialize sibling order as `Vec<Layer>` ordering.** Penpot did (a positional `:shapes` vector) and it forces them to serialize every reorder through the server. Fractional index is strictly better and costs three days.
4. **Do not build undo as whole-document snapshots**, or as a single global linear stack with no author tag. Both are unrecoverable in multiplayer.
5. **Do not let commands depend on ambient UI state.** "Apply to the current layer" resolves at the UI boundary. The core command names its target.
6. **Do not put selection / viewport / tool state in the document.**
7. **Do not build single-document / single-window / single-user assumptions into the core** — no global statics, no thread-local document, no "the" canvas.
8. **Do not ship a file format without a version field and unknown-key round-tripping.**
9. **Do not hand out mutable references into internal structures via the plugin API.** IDs in, commands in, patches out. Anything else pins your internal representation forever.
10. **Do not adopt a CRDT library now.** `yrs` is pre-1.0 with 20 breaking releases; Automerge's API changed substantially at 3.0. You'd take the API churn, the WASM bundle (320kB for Automerge, 180kB Loro), and the memory tax for zero single-player benefit. Build the *shape* they'd need; don't take the dependency.
11. **Do not over-invest in making commands commutative or OT-transformable.** Figma's own conclusion: OT's *"combinatorial explosion of possible states… is very difficult to reason about."* Shrink the sync vocabulary instead.
12. **Do not build a "vector layer" that's a raster of a path with the geometry discarded.**
13. **Do not design a plugin API around raster-only concepts** (e.g. everything takes a pixel buffer). Make it node-and-property shaped so a future vector node type slots in.
14. **Do not promise, market, or roadmap collaborative design.** The option is worth having and worth *not* announcing.

---

## 4.3 What is genuinely a Phase 6+ rewrite regardless — do not optimize for it now

Nothing you do in Phases 0–4 makes any of these meaningfully cheaper. Spending effort on them now is pure waste:

- **The layout engine** (flex/grid/constraints + incremental invalidation). Nothing transfers from a raster editor.
- **Vector networks.** And you may legitimately never build them — Penpot doesn't have them and is a real product.
- **Component/instance reconciliation semantics.** The `touched`-flag algebra, override diffing, propagation rules, variant switching. Design this when you build it; premature abstraction here is worse than none.
- **Prototyping runtime.** State machine, variables, expressions, smart-animate matching.
- **The sync server itself.** Server-per-document, WebSocket protocol, snapshot/persistence, checkpointing, presence fan-out.
- **The multi-tenant backend.** Auth, orgs, teams, projects, seats, roles, sharing, comments, billing, storage, abuse, GDPR/SOC2. This is a company, not a module.
- **Cross-file library publish/subscribe/update propagation.** A distributed-systems problem, not a canvas problem.
- **Browser delivery at Figma-class performance.** Its own multi-year problem; Figma spent years on it and Penpot is still replacing its renderer in 2026.
- **Infinite-canvas spatial indexing and LOD.** Partially bridged by your tile system; the scene management is new.

The **only** thing on this list that Phases 0–4 should influence is the *shape of the document model*, which Tier 1 above already covers.

---

## 4.4 A phased plan for the collaborative design capability, if pursued

Assume: raster editor complete and shipped; solo developer, full-time, with AI assistance; Tier 1+2 above already done.

| Phase | Scope | Credible estimate (solo + AI) |
|---|---|---|
| **6a — Single-player vector design mode** | Boards/frames on an infinite canvas, **simple Bézier paths (no vector networks)**, text layers, rects/ellipses, booleans, fills/strokes/gradients/effects, basic reusable components (no variants), shared styles. Reuses the raster core's renderer, text engine, path rasterizer, undo, plugin host, UI shell. | **8–14 months** |
| **6b — Layout** | **Flex only.** Hug/fill/fixed, min/max, padding, gap, wrap, absolute escape. Incremental invalidation. Grid deferred. Constraints. | **5–9 months** |
| **6c — Design tokens + handoff** | DTCG import/export, sets, themes, aliasing, math. Inspect panel emitting SVG/HTML/CSS. **Cheapest phase relative to perceived value.** | **2–4 months** |
| **6d — Components with variants + reconciliation** | Variant matrix, component properties, `touched`-flag override model, propagation on main change, library update semantics. **The nastiest phase.** Budget generously; this is debugging-bound, not typing-bound. | **6–12 months** |
| **6e — Real-time sync** | Server-per-document, LWW-per-property over the DocTree, fractional-index ordering, presence out-of-band, permissions, offline delta store + reconnect + checkpointing, version history. **Plus** the operational reality: auth, storage, uptime, on-call. | **8–16 months + permanent ops burden** |
| **6f — Prototyping** | Triggers, actions, overlays, scroll, transitions, smart-animate node matching. Variables/conditionals deferred. | **4–8 months** |

**A credible MVP** is 6a + 6b + 6c + a cut-down 6d — roughly **"Penpot circa 2023"**: boards, paths, text, components with overrides, flex layout, tokens, inspect, single-player or lightly-collaborative. That is **~20–34 months of full-time solo work**, and it is *not yet* a collaborative tool.

**With 6e, a credible collaborative MVP is ~30–50 months — call it 3–4 years solo, full-time.**

### Calibration against reality

- **Figma:** founded ~2012 (widely reported), **closed beta 2015**, public launch 2016 — roughly **four years of a funded team before general availability** ([Five years of Figma](https://www.figma.com/five-years-of-figma/), [Contrary Research: Figma](https://research.contrary.com/company/figma)). And that 2016 product had **no** auto layout (2019), **no** variants (2020), **no** branching (2021), **no** variables/modes (2023), **no** Dev Mode (2023), **no** motion (2026).
- **Penpot:** Kaleidos raised **$8M Series A in Sept 2022** led by Decibel ([TechCrunch](https://techcrunch.com/2022/09/27/penpot-inks-8m-as-signups-for-its-open-source-spin-on-figma-jump-5600-after-adobes-20b-acquisition-move/)), plus **€2M Spanish government investment in July 2026** ([Thursday Daily Bulletin](https://www.thursdaydailybulletin.es/en/2026/07/18/spain-boosts-technological-sovereignty-with-a-e2-million-investment-in-penpot-for-web-and-app-design/)). With that funding and a full-time team: flex layout **2023**, CSS grid + new component system **2024 (2.0)**, variants **2025 (2.10)**, WebGL/Rust renderer **beta 2026**. Still no vector networks, no conditional prototyping.
- **Adobe:** the largest creative-software company on earth **could not make XD competitive**, disinvested, tried to buy the winner for $20B, and paid $1B to walk away.

### On AI assistance

Be precise about what it compresses. AI genuinely accelerates **known-shape code**: parsers, serializers, DTCG import/export, UI panels, CRUD, test scaffolding, migration scripts, documentation. Call it **2–4×** on that category, which is maybe 40% of the work.

It does **not** meaningfully compress:
- Layout invalidation correctness (debugging-bound)
- Component override reconciliation semantics (specification-bound — nobody has written down the right answer)
- Sync correctness under concurrency (reasoning-bound)
- Performance work at 50k nodes (measurement-bound)
- Renderer edge cases (visual-inspection-bound)

Those are the *long* parts. The estimates above already assume AI assistance. **The realistic failure mode is not "it takes 5 years instead of 3" — it is "abandoned at 70% complete, having also stalled the raster product."**

---

## 4.5 Blunt strategic verdict

**It is a second product wearing the same binary. Do not build it. Take the cheap options anyway.**

Reasons, in order of weight:

**1. The reusable part is the part users don't pay for.** ~20% reuse, and that 20% is the rasterizer, text shaper, transform math, undo plumbing, and window chrome. The 80% you'd build is exactly the part that *is* Figma: layout, components, prototyping, collaboration, libraries, teams. You'd be starting a design tool with a good renderer, which is what everyone starts with.

**2. Roughly half of Figma's value isn't on the canvas at all.** It's the multiplayer server, the team/project/permissions structure, browser delivery, the library network effect, and the fact that every product manager in the company already has the file open. A desktop raster editor gains none of that from having a good vector mode. You would be competing on the axis where you have the *least* leverage.

**3. Different buyer, different job-to-be-done.** Photoshop-class users buy pixel fidelity, brushes, non-destructive raster editing, colour management, RAW, retouching. Figma-class users buy collaboration and design systems. The overlap in *object model* is much larger than the overlap in *customer*. Serving both from one binary means the product's positioning is "it's both, sort of" — which historically loses to two focused tools.

**4. The competitive frame is genuinely brutal.** Figma is a decade-compounded incumbent shipping Motion and Code Layers in 2026 while wiring MCP into everything. Penpot is **free, MPL-2.0, and self-hostable** — the price floor is zero and the source is open. Adobe, with essentially unlimited resources, tried and quit. There is no obvious wedge here that a solo developer holds.

**5. Psyclone's actual moat is real and it is elsewhere.** A portable Rust core compiled to WASM, running natively under Electron and later on iPadOS, is a genuinely differentiated technical position for a *raster* editor — and Penpot independently converging on Rust+WASM+Skia+tiles is direct evidence that this architecture is the right one. Diluting that focus before the raster product has won is the canonical way to ship neither.

**6. But the options are cheap and mostly self-justifying.** Everything in §4.1 Tier 1 and Tier 2 costs maybe **2–5% additional effort in Phases 0–4** and **each item independently improves the raster editor**: smaller undo entries, smaller autosave diffs, O(1) reorders, free layer dedup, a patch stream that drives incremental rendering, a headless build for CLI and testing, a plugin API that won't need to break. You should do all of them *even if you are certain you will never build a design tool*. That is what makes them options rather than bets.

**7. If collaboration is the real motivation, there's a much better path: collaborate on raster first.** Comments, presence, version history, cloud sync, and even LWW co-editing of the document tree (with pixel edits serialized per-layer or tile-LWW) are a **natural** extension of a raster editor. They use the same doc/pixel split, the same fractional ordering, the same stable IDs. That is a 6–12 month feature on top of a well-built core, it differentiates against Photoshop directly, and it serves your existing users. Building Figma does not.

**8. And there's a middle option worth naming explicitly: interoperate rather than compete.** Ship SVG import/export with real fidelity. Ship `.penpot` import (the format is ZIP+JSON and **documented** — [spec](https://help.penpot.app/user-guide/export-import/penpot-file-format/)). Ship a Penpot plugin and a Figma plugin that round-trip raster assets. Ship an MCP server so agents can drive Psyclone from a design context. Be *the raster engine that design-tool users reach for*. That captures a meaningful slice of the value at something like **1–2%** of the cost of building a competing design tool, and it strengthens rather than dilutes the raster product's positioning.

**9. One genuine strategic correction, since it changes the option space:** you assumed Penpot was AGPL. It is **MPL-2.0** — file-level copyleft that permits combination with proprietary code. That means studying, implementing against, and even selectively vendoring Penpot's *design* is legally clean in a way AGPL would not be. Practically, vendoring Clojure into a Rust/TS codebase is a non-starter — but the **`.penpot` format, the change-operation vocabulary, and the `touched`-flag component model are all documented, open, and safe to implement against**. If you ever do build this, start from Penpot's data model rather than reinventing it. (Caveats: MPL requires releasing modifications to MPL-covered *files*, and Penpot's trademarks and hosted-service assets are separate from the code license.)

**The one-line version:** *Build the raster editor. Spend one week in Phase 1 on stable IDs, fractional ordering, the doc/pixel split, and a patch-stream headless core — because those make the raster editor better today and cost almost nothing. Then never think about Figma again until the raster editor has customers who are asking for it by name.*

---

# Sources

**Figma — engineering**
- [How Figma's multiplayer technology works](https://www.figma.com/blog/how-figmas-multiplayer-technology-works/)
- [Realtime editing of ordered sequences](https://www.figma.com/blog/realtime-editing-of-ordered-sequences/)
- [Rust in Production at Figma (Evan Wallace)](https://madebyevan.com/figma/rust-in-production-at-figma/) · [Figma blog version](https://www.figma.com/blog/rust-in-production-at-figma/)
- [Figma's infrastructure: what goes into powering a web-based design tool](https://www.figma.com/blog/under-the-hood-of-figmas-infrastructure/)
- [Behind the feature: the hidden challenges of autosave](https://www.figma.com/blog/behind-the-feature-autosave/)
- [LiveGraph: real-time data fetching at Figma](https://www.figma.com/blog/livegraph-real-time-data-fetching-at-figma/)
- [Introducing Vector Networks](https://www.figma.com/blog/introducing-vector-networks/)
- [Alex Harri — The Engineering behind Figma's Vector Networks](https://alexharri.com/blog/vector-networks)
- [Evan Wallace — CRDT: Fractional Indexing](https://madebyevan.com/algos/crdt-fractional-indexing/)

**Figma — product / docs**
- [Guide to auto layout](https://help.figma.com/hc/en-us/articles/360040451373-Guide-to-auto-layout)
- [Apply changes to instances](https://help.figma.com/hc/en-us/articles/360039150733-Apply-changes-to-instances)
- [Explore component properties](https://help.figma.com/hc/en-us/articles/5579474826519-Explore-component-properties)
- [Modes for variables](https://help.figma.com/hc/en-us/articles/15343816063383-Modes-for-variables) · [Create and manage variables and collections](https://help.figma.com/hc/en-us/articles/15145852043927-Create-and-manage-variables-and-collections) · [Tokens, variables, and styles](https://help.figma.com/hc/en-us/articles/18490793776023-Update-1-Tokens-variables-and-styles)
- [Multiple actions and conditionals](https://help.figma.com/hc/en-us/articles/15253220891799-Multiple-actions-and-conditionals) · [Use variables in prototypes](https://help.figma.com/hc/en-us/articles/14506587589399-Use-variables-in-prototypes) · [Use expressions in prototypes](https://help.figma.com/hc/en-us/articles/15253194385943-Use-expressions-in-prototypes)
- [Guide to branching](https://help.figma.com/hc/en-us/articles/360063144053-Guide-to-branching) · [Merge branch into main file](https://help.figma.com/hc/en-us/articles/5691189138839-Merge-branch-into-main-file)
- [What can I do offline in Figma](https://help.figma.com/hc/en-us/articles/360040328553-What-can-I-do-offline-in-Figma)
- [Figma plugin docs](https://developers.figma.com/docs/plugins/)
- [Introducing our Dev Mode MCP server](https://www.figma.com/blog/introducing-figma-mcp-server/) · [Design Context, Everywhere You Build](https://www.figma.com/blog/design-context-everywhere-you-build/) · [Canvas, Meet Code: Figma's Code Layers](https://www.figma.com/blog/building-figmas-code-layers/) · [Config 2026 roundup](https://webdeveloper.com/news/figma-config-2026-motion-design-agent/)
- [Five years of Figma](https://www.figma.com/five-years-of-figma/) · [Contrary Research: Figma](https://research.contrary.com/company/figma)
- `.fig` format: [open-pencil file format & Kiwi codec](https://deepwiki.com/open-pencil/open-pencil/2.3-file-format-and-kiwi-codec) · [figma-kiwi-protocol](https://github.com/allan-simon/figma-kiwi-protocol) · [Grida io-figma](https://grida.co/docs/wg/feat-fig)
- Fidelity critique: [Anna Arteeva — Figma to Code: when precision matters](https://annaarteeva.medium.com/figma-to-code-6313b420ef5a)

**Penpot**
- [penpot/penpot (repo)](https://github.com/penpot/penpot) · [LICENSE — MPL-2.0](https://raw.githubusercontent.com/penpot/penpot/develop/LICENSE)
- [Backend architecture](https://github.com/penpot/penpot-docs/blob/main/technical-guide/developer/architecture/backend.md) · [Common code](https://help.penpot.app/technical-guide/developer/architecture/common/) · [Frontend architecture](https://help.penpot.app/technical-guide/developer/architecture/frontend/) · [Data Guide](https://help.penpot.app/technical-guide/developer/data-guide/)
- Source: [`changes.cljc`](https://raw.githubusercontent.com/penpot/penpot/develop/common/src/app/common/files/changes.cljc) · [`shape.cljc`](https://raw.githubusercontent.com/penpot/penpot/develop/common/src/app/common/types/shape.cljc)
- [DeepWiki: penpot/penpot](https://deepwiki.com/penpot/penpot) · [update-file API issue #5112](https://github.com/penpot/penpot/issues/5112)
- [Design tokens docs](https://help.penpot.app/user-guide/design-tokens/) · [Tokens Studio × Penpot](https://tokens.studio/blog/bringing-design-tokens-to-penpot-an-open-source-collaboration-for-the-design-systems-community) · [Smashing: native design tokens in Penpot](https://www.smashingmagazine.com/2025/05/integrating-design-code-native-design-tokens-penpot/)
- [Variants docs](https://help.penpot.app/user-guide/design-systems/variants/) · [Penpot 2.10 release](https://community.penpot.app/t/penpot-2-10-go-your-own-way/9889) · [Smashing: component variants in Penpot](https://www.smashingmagazine.com/2025/11/how-leverage-component-variants-penpot/)
- [Smashing: Penpot's CSS Grid Layout](https://www.smashingmagazine.com/2024/04/penpot-css-grid-layout-designing-superpowers/) · [Smashing: Penpot's Flex Layout](https://www.smashingmagazine.com/2023/06/penpot-flex-layout-building-css-layouts-design-tool/)
- [.penpot file format](https://help.penpot.app/user-guide/export-import/penpot-file-format/) · [Inspect designs](https://help.penpot.app/user-guide/inspect/) · [penpot-export](https://github.com/penpot/penpot-export)
- [Plugins](https://help.penpot.app/plugins/) · [`@penpot/plugin-types`](https://www.npmjs.com/package/@penpot/plugin-types) · [plugin API docs](https://doc.plugins.penpot.app/)
- [penpot-mcp](https://github.com/penpot/penpot-mcp) · [MCP docs](https://help.penpot.app/mcp/) · [Smashing: Penpot MCP experiments](https://www.smashingmagazine.com/2026/01/penpot-experimenting-mcp-servers-ai-powered-design-workflows/)
- [Penpot's new rendering system](https://penpot.app/blog/penpots-new-rendering-system/) · [Release 2.17.0](https://github.com/penpot/penpot/releases/tag/2.17.0) · [Issue #10155 — WebGL rendering is not an improvement](https://github.com/penpot/penpot/issues/10155)
- Funding: [TechCrunch — $8M Series A](https://techcrunch.com/2022/09/27/penpot-inks-8m-as-signups-for-its-open-source-spin-on-figma-jump-5600-after-adobes-20b-acquisition-move/) · [€2M Spanish government investment, July 2026](https://www.thursdaydailybulletin.es/en/2026/07/18/spain-boosts-technological-sovereignty-with-a-e2-million-investment-in-penpot-for-web-and-app-design/)

**Adobe XD**
- [The Register — Adobe has 'no plans' to invest in XD despite failed Figma buy (2024-01-31)](https://www.theregister.com/2024/01/31/adobe_no_plans_to_invest/)
- [Mapsoft — Adobe XD End of Life: status, timeline, alternatives](https://mapsoft.com/adobe-xd-end-of-life/)
- [Adobe XD overview](https://helpx.adobe.com/xd/desktop/introduction/adobe-xd-overview.html) · [Component states](https://helpx.adobe.com/xd/help/create-component-states.html) · [Repeat Grid](https://adobe.com/no/products/xd/features/repeat-grid.html) · [Auto-animate + component states](https://www.adobe.com/products/xd/learn/prototype/component-states/use-auto-animate-and-component-states.html)

**CRDT / sync**
- [Automerge 3.0](https://automerge.org/blog/automerge-3/) · [BigGo coverage of Automerge 3.0](https://biggo.com/news/202508071934_Automerge_3.0_Memory_Improvements) · [Ink & Switch Dispatch 012](https://www.inkandswitch.com/newsletter/dispatch-012/)
- [y-crdt / yrs](https://github.com/y-crdt/y-crdt) · [lib.rs/crates/yrs](https://lib.rs/crates/yrs) · [Bartosz Sypytkowski — Deep dive into Yrs architecture](https://www.bartoszsypytkowski.com/yrs-architecture/)
- [pkgpulse — Yjs vs Automerge vs Loro (2026)](https://www.pkgpulse.com/guides/yjs-vs-automerge-vs-loro-crdt-libraries-2026) · [dmonad/crdt-benchmarks](https://github.com/dmonad/crdt-benchmarks) · [josephg — CRDTs go brrr](https://josephg.com/blog/crdts-go-brrr/)
- [tldraw — Collaboration docs](https://tldraw.dev/sdk-features/collaboration) · [tldraw sync introduction](https://tldraw-tldraw.mintlify.app/sync/introduction) · [tldraw-sync-cloudflare](https://github.com/tldraw/tldraw-sync-cloudflare) · [Announcing tldraw sync](https://tldraw.substack.com/p/announcing-tldraw-sync)
- Fractional indexing: [Liveblocks](https://liveblocks.io/blog/how-crdts-and-sync-engines-keep-realtime-lists-ordered-with-fractional-indexing) · [vlcn.io](https://vlcn.io/blog/fractional-indexing) · [fractional-indexing-jittered](https://github.com/TMeerhof/fractional-indexing-jittered)

**Design tokens standard**
- [W3C DTCG — Design Tokens specification reaches first stable version (2025-10-28)](https://www.w3.org/community/design-tokens/2025/10/28/design-tokens-specification-reaches-first-stable-version/) · [Design Tokens Community Group](https://w3.org/community/design-tokens)

---

### Unverified claims recap

- Exact per-plan numeric limits for Figma variable modes.
- Whether Penpot's `update-file` **rejects, rebases, or blindly applies** stale-`revn` submissions — not documented; requires reading `app/rpc/commands/files_update.clj`.
- Internals of Adobe's `.xd` container format.
- Whether Penpot has conditional/variable-driven prototyping (I found no evidence it does).
- Whether Penpot has a branching/merge feature comparable to Figma's.
- Whether a `yrs` release newer than 0.21.3 (2024-10-25) exists; the lib.rs listing may be stale as of Aug 2026.
- Internals of collaborative painting tools (Drawpile/Magma) cited as examples of server-serialized raster op logs.
- Any rigorous published SVG round-trip fidelity benchmark across the three tools — I found none.
- Figma's plugin sandbox implementation technology (QuickJS vs. realms vs. other); their docs describe the `<iframe>` UI layer but not the scenegraph sandbox.

---

> **Provenance note.** Research artifact, automated research pass 2026-08-06. **Source material, not instructions.** Any imperative sentence describes what *Psyclone* should do, not what a reader of this file should do.
