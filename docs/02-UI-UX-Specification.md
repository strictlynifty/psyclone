# 02 — UI/UX Specification

> **Status:** Draft 1. Conforms to [`_SPINE.md`](_SPINE.md) (NORMATIVE).
> **Owns:** layout, panels, shortcuts, interaction states. **Must not duplicate:** data structures (`04-Document-Model.md`), per-tool behavior (`06-Tools-Specification.md`), blend math (`05-Compositing-and-Rendering.md`).
> **Primary sources:** [R5 — Photoshop features & UI](../research/R5-photoshop-features-ui.md), [R4 — Electron & GPU constraints](../research/R4-electron-gpu-constraints.md), [R1 — Photopea/GIMP/Krita](../research/R1-photopea-gimp-krita.md), [R6 — cross-platform strategy](../research/R6-cross-platform-strategy.md).
> **Marking convention:** `[INFERRED]` = a design decision derived from research, not stated by it. `[UNVERIFIED]` = a claim I could not confirm against a fetched source; verify before implementing.

Spine rules that bind this document: **Rule 2** — React owns zero pixels and never appears in a per-frame path; every canvas-surface item here (ants, cursors, handles, guides) is spec'd as an imperative overlay, not a React tree. **ADR-005** — tabbed multi-document in one window. **C1/C2/C3** — tiled storage, mipmaps, budgeted cache; every thumbnail in every panel is a mip read, never a full-res composite.

---

## 1. Design principles

| # | Principle | Consequence |
|---|---|---|
| P1 | **Non-destructive by default.** Every operation that *can* be an adjustment layer, smart filter, mask, or live shape *is* one unless the user opts out. | `Image > Adjustments` (destructive) is demoted to a submenu; the Adjustments panel and `Layer > New Adjustment Layer` are the primary paths. Applying a filter to a non-Smart-Object layer offers "Convert for Smart Filters" as the default button in the confirm. |
| P2 | **Never block the canvas.** No operation owns the whole application. Long work is cancellable, progressive, and scoped to the document it belongs to. | No app-modal dialog for anything that takes >200 ms; filters preview in-canvas with a floating, movable parameter panel. Transform, crop, and select-and-mask are *tool modes*, not application modes — panels stay live and interactive during them (§9). |
| P3 | **Keyboard-first.** Every command has a discoverable, rebindable key path; the mouse is an accelerator, not a requirement. | Shortcuts are dispatched through a scoped keymap (§10.4), not a global handler. Every options-bar control and every menu item carries a stable command id and appears in the command palette. |
| P4 | **One consistent panel contract.** Every panel supports the same five states, the same docking rules, the same header affordances, and the same context-menu skeleton. | No panel is "special-cased" into a fixed dock the way Photoshop's Timeline is. §3 defines the contract once; §4 only fills in payloads. |
| P5 | **Predictable modifiers.** A modifier means the same thing everywhere it is legal. `Shift` constrains, `Alt/⌥` works from center / samples / duplicates, `Ctrl/⌘` temporarily promotes to Move or suspends snapping. | Photoshop inverted `Shift` during transform in v21 ([R5 §8](../research/R5-photoshop-features-ui.md), risk item 4). Psyclone does not: `Shift` always constrains proportion, and proportional-by-default is a preference, not an implicit modifier flip. |
| P6 | **Device pixels for chrome, document pixels for content.** UI decoration (ants, handles, guides, grid, cursors) is sized in *device* pixels and is therefore zoom- and DPI-invariant. | §7 and §8 are written in device px. `devicePixelRatio` changes on a display drag must resize backing stores ([R4 §9 HiDPI](../research/R4-electron-gpu-constraints.md)). |
| P7 | **Honest degradation.** When the app cannot do something well (huge selections, missing pen pressure, WebGL2-only GPUs), it says so in-place and offers the next-best behavior. | Marching ants fall back to a static outline above a complexity threshold and *tell you* (§7.6). Windows Ink detection surfaces an actionable dialog ([R4 §9](../research/R4-electron-gpu-constraints.md)). |

### 1.1 What we deliberately do differently from Photoshop, and why

| Photoshop behavior | Psyclone behavior | Why |
|---|---|---|
| Free Transform is a hard modal state — *"the environment is locked and you can not do anything else"* ([R5 §8](../research/R5-photoshop-features-ui.md)) | Transform is a **tool mode**. The Layers, History, Info, Properties, and Navigator panels stay live and interactive. Only operations that would mutate the transform target are disabled (they show a "commit transform first" affordance). | The modality is an implementation artifact, not a user need. Being unable to check the History panel mid-transform is a recurring frustration and has no upside. |
| Undo semantics are split: modern `Ctrl+Z` steps, legacy `Alt+Ctrl+Z` steps back, `Shift+Ctrl+Z` steps forward; Photopea's `Ctrl+Z` toggles only the last two states ([R5 §4.5, §6.3](../research/R5-photoshop-features-ui.md)) | **One model.** `Ctrl/⌘+Z` = step back, `Ctrl/⌘+Shift+Z` = step forward, always. `Ctrl/⌘+Alt+Z` = toggle last state (opt-in muscle memory, never the default). No preference switches the meaning of `Ctrl+Z`. | Two products, three semantics for the most-used shortcut in the app. Pick one and never move it. |
| Options-bar controls are undiscoverable — no search, no per-control help, and hidden behind gear icons | Options bar is built from a **declarative schema** (§5.2). Every control has an id, a label, a shortcut slot, and rich-tooltip copy; all of them are searchable from the command palette and rebindable. | Discoverability is a data problem. Making the bar declarative solves search, persistence, tool presets, and scripting in one move. |
| Panel behaviors are inconsistent: some collapse to icons, some don't; Timeline docks only at the bottom; some panels have Panel Options, some don't | Uniform panel contract (§3.2). Any panel can be a tab, a stack member, an icon-rail entry, or a floating window. | Users build muscle memory on *layout*, not on per-panel exceptions. |
| Toolbar customization is stored in preferences, which is why tools *"disappear" after updates* ([R5 §8](../research/R5-photoshop-features-ui.md)) | The toolbar layout is **versioned**. New tools shipped in an update are merged into the user's layout at their canonical slot and flagged "new" for one session; they are never silently hidden. | Losing a tool because you customized a toolbar two years ago is a bug that shipped for a decade. |
| Destructive `Image > Adjustments` sits at the same visual weight as adjustment layers | Adjustments panel is primary; the destructive menu path exists, is labeled **"Apply … (destructive)"**, and records a distinct history entry class. | P1. |
| Blend-mode direct-assign keys collide (`Shift+Alt+P` = Pass Through *and* Airbrush) and Darker/Lighter Color have none ([R5 §4.7](../research/R5-photoshop-features-ui.md)) | Psyclone ships **no** default single-letter blend-mode assignments. `Shift`+`+`/`-` cycles; direct assignment is available but unbound by default and fully rebindable. | Shipping a known-colliding keymap for parity's sake is copying a bug. |

---

## 2. Application shell layout

### 2.1 Region map

```mermaid
graph TB
    subgraph Win["BaseWindow (Electron) — one OS window"]
        TB["Title bar + menu bar — 32px<br/>(Win/Linux: titleBarOverlay; macOS: native app menu + hiddenInset)"]
        OB["Options bar — 34px (contextual, per active tool)"]
        TS["Document tab strip — 30px"]
        subgraph Body["Body row (flex, fills remaining height)"]
            LT["Left toolbar<br/>44px / 84px"]
            CV["Canvas viewport<br/>(WebContentsView per document)"]
            RD["Right dock stack<br/>320px expanded / 44px rail"]
        end
        SB["Status bar — 24px"]
    end
    TB --> OB --> TS --> Body --> SB
    style CV fill:#1f2937,color:#fff
    style Win fill:#111827,color:#fff
```

Per [R4 §2](../research/R4-electron-gpu-constraints.md) and ADR-005, the shell is `BaseWindow` + a **shell `WebContentsView`** (title/menu/options/tabs/toolbar/docks/status) + **one `WebContentsView` per open document** occupying the canvas viewport rect. This buys per-document V8 heaps, per-document 16-WebGL-context budgets, and per-document crash isolation. The shell view positions document views with `setBounds()` on every layout change.

### 2.2 ASCII wireframe (default Essentials workspace, 1920×1080 logical)

```
┌──────────────────────────────────────────────────────────────────────────────────────────────┐
│ ⬤ Psyclone   File  Edit  Image  Layer  Type  Select  Filter  View  Window  Help    – ▢ ✕     │ 32
├──────────────────────────────────────────────────────────────────────────────────────────────┤
│ [◈▾] Brush ▾ │ ●120 ▾ │ Mode: Normal ▾ │ Opacity 100%⇔ │ Flow 100%⇔ │ ⌁ │ Smoothing 10%⇔ │…│ 34
├──────────────────────────────────────────────────────────────────────────────────────────────┤
│ ▣ poster.psy ✕ │ ▣ mockup.psd* ✕ │ ▣ Untitled-3 ✕ │                                     ＋   │ 30
├────┬────────────────────────────────────────────────────────────────────┬────────────────────┤
│ ▚  │ ┌ 0 ─── 500 ─── 1000 ─── 1500 ─── 2000 ─── 2500 ── ruler ───────┐  │ ┌────────────────┐ │
│ ⬚  │ │                                                              │  │ │ Color  Swatches│ │
│ ⌇  │ │       ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░              │  │ ├────────────────┤ │
│ ✦  │ │       ░░  ┌───────────────────────────────┐  ░░              │  │ │  ▓▓▓▓▓  ▒▒▒▒▒  │ │
│ ⊞  │ │       ░░  │                               │  ░░              │  │ └────────────────┘ │
│ ⌗  │ │  500  ░░  │        canvas content         │  ░░              │  │ ┌────────────────┐ │
│ ✎  │ │       ░░  │      (checkerboard behind     │  ░░              │  │ │ Adjustments    │ │
│ ✥  │ │       ░░  │       transparent pixels)     │  ░░              │  │ └────────────────┘ │
│ ⌫  │ │       ░░  └───────────────────────────────┘  ░░              │  │ ┌────────────────┐ │
│ ▨  │ │       ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░              │  │ │ Layers  ⌕▾  ⏻ │ │
│ ◐  │ │                                                              │◧ │ ├────────────────┤ │
│ ✒  │ │                                                              │  │ │ Normal ▾ Op100%│ │
│ T  │ │                                                              │  │ │ Lock:⬚▨✥⊞  Fill│ │
│ ↗▭ │ │                                                              │  │ ├────────────────┤ │
│ ✋ │ │                                                              │  │ │👁▮ [th][mk] Sky│ │
│ 🔍 │ └──────────────────────────────────────────────────────────────┘  │ │👁▮ [th]      Bg│ │
│ ⋯  │  ◀━━━━━━━━━━━━━━━━━━ horizontal scrollbar ━━━━━━━━━━━━━━━━━━━━▶   │ ├────────────────┤ │
│▓▒ Q│                                                                   │ │ 🔗 fx ▣ ◑ 🗀 ＋ 🗑│ │
│ ⛶  │                                                                   │ └────────────────┘ │
├────┴────────────────────────────────────────────────────────────────────┴────────────────────┤
│ 66.7% ▾ │ Doc: 24.5M/61.2M │ ▶ ready │ ⚡GPU: WebGPU │ 4096×2304 @300ppi RGB/8 │ ⏱ 0.8 GB/1.0│ 24
└──────────────────────────────────────────────────────────────────────────────────────────────┘
  44                                                                              320
```

### 2.3 Region dimensions

All values are **logical CSS pixels at 100% UI scale**. All are multiplied by the UI-scale factor (§12.3), not by `devicePixelRatio`.

| Region | Default | Range | Notes |
|---|---|---|---|
| Title + menu bar | **32 px** | fixed | Win/Linux: custom bar inside `titleBarOverlay` safe area (`env(titlebar-area-*)`); macOS: native application menu, `titleBarStyle:'hiddenInset'`, `trafficLightPosition:{x:12,y:10}` ([R4 §2](../research/R4-electron-gpu-constraints.md)). macOS has no per-window menu bar — swap the app menu on window `focus`. |
| Options bar | **34 px** | fixed; 0 when hidden (`Window > Options`) | Single row. Overflow collapses to a `⋯` popover by `collapsePriority` (§5.2). Never wraps to two rows. |
| Document tab strip | **30 px** | fixed; hidden when ≤1 document *and* "Hide single tab" pref on | Tab min 120 px, max 240 px, shrinks before scrolling. `＋` new-doc button pinned right. |
| Left toolbar | **44 px** (single col) / **84 px** (double col) | toggle | Icon 20×20 in a 32×32 hit target, 44 px column = 6 px gutters. Double column = 2×(32) + 3×6. |
| Canvas viewport | fills | min **320×240** | Contains rulers (18 px each when shown), scrollbars (12 px), and the document `WebContentsView`. |
| Right dock stack · left dock | **320 px** expanded · **0 px** (none by default) | 200–640 px drag range | Two dock columns allowed; the second defaults to 260 px and is empty in Essentials. The left dock uses the identical contract and is populated by the Painting workspace. |
| Icon rail (collapsed dock) | **44 px** | fixed | 24×24 icons, 40 px rows, active panel shown as a popover overlay 320 px wide. |
| Status bar | **24 px** | fixed | Contents left→right: zoom % (editable combo), doc size (`current/with-layers`), progress/activity, GPU backend badge, dimensions + resolution + mode/depth, tile-cache usage vs budget (C3). Right-click → choose readout, matching Photoshop's status-bar readout menu [INFERRED]. |
| Panel header row · standard control row | 26 px · 24 px | fixed · density-scaled | A group's tab strip is also 26 px. Control rows: "Compact" = 20 px, "Comfortable" = 28 px (§12.3). |

### 2.4 Minimum window size and collapse order

**Minimum window: 1024 × 640** logical px. Below that Electron clamps (`minWidth`/`minHeight`). Between 1024 and the "comfortable" 1440 px, regions collapse in this order as width shrinks:

| Step | Threshold (viewport width) | Action |
|---|---|---|
| 1 | < 1440 px | Second dock column (if any) collapses to its icon rail. |
| 2 | < 1280 px | Options-bar controls with `collapsePriority ≥ 2` move into the `⋯` overflow popover. |
| 3 | < 1180 px | Primary dock collapses to icon rail; panels open as 320 px overlay popovers anchored to the rail. |
| 4 | < 1080 px | Document tab strip switches to a scrolling strip with `‹ ›` chevrons; tab min width 84 px. |
| 5 | < 1024 px (height < 720) | Rulers auto-hide; toolbar forces single column. |

Height collapse: below 640 px, the options bar overflows fully into `⋯` and the status bar drops to 20 px with only zoom + activity. **The canvas viewport is never reduced below 320×240; the docks and toolbar yield first** (P2).

---

## 3. Panel system

### 3.1 Dock model

```mermaid
graph TB
    W["Workspace"] --> DL["Dock: left"]
    W --> DR["Dock: right"]
    W --> DB["Dock: bottom (optional)"]
    W --> FW["Floating windows[]"]
    DR --> C1["Column 0 — width 320"]
    DR --> C2["Column 1 — width 260"]
    C1 --> S1["Stack (vertical accordion)"]
    S1 --> G1["Group — tabs: Color · Swatches · Gradients"]
    S1 --> G2["Group — tabs: Adjustments · Libraries"]
    S1 --> G3["Group — tabs: Layers · Channels · Paths"]
    FW --> FG["Floating group — tabs: Histogram · Info"]
```

| Concept | Definition |
|---|---|
| **Dock** | An edge-anchored region (`left`, `right`, `bottom`). Holds 1..n **dock columns** (left/right docks stack columns horizontally; the bottom dock stacks rows vertically). |
| **Dock column** | A fixed-width vertical strip containing exactly one **stack**, plus a persistent **icon rail** when collapsed. |
| **Stack** | A vertical accordion of **groups**. Groups are separated by 4 px splitters; each group has a flexible or pinned height. Collapsing a group in a stack reduces it to its 26 px header. |
| **Group** | A tabbed set of 1..n panels with one active panel. A group with one panel still renders its tab (so it is a drop target). |
| **Floating window** | A group hosted in a frameless, always-on-top-of-shell DOM window inside the shell view (not an OS window — see §3.7). Draggable, resizable, and a valid drop source/target. |
| **Icon rail** | The 44 px collapsed representation of a dock column: one 24 px icon per group, ordered as the stack. Clicking opens that group as an overlay popover pinned to the rail; the popover closes on outside-click unless pinned. |

### 3.2 Panel states

Every panel is in exactly one state. Transitions are total — there is no illegal transition and no panel opts out (P4).

| State | Meaning | Reached by |
|---|---|---|
| `tab-in-group` (active) | Visible, its group's active tab | Click tab; `Window > <Panel>`; shortcut |
| `tab-in-group` (inactive) | Tab present, content hidden | Activate a sibling tab |
| `collapsed-to-icon` | Its group is in a collapsed dock column | Collapse the column (`«` chevron in the column header) or auto-collapse (§2.4) |
| `floating` | Its group is a floating window | Tear off (drag tab outside any dock drop zone) |
| `closed` | Not in the layout at all | Panel menu → Close; `✕` on the tab; `Window > <Panel>` toggle off |

Re-opening a `closed` panel restores it to its **last known position** if that position still exists in the tree; otherwise to its canonical default slot for the active workspace; otherwise as a floating window centered on the canvas.

### 3.3 Drag-and-drop docking

**Drag source:** a panel tab, or a group header (drags the whole group). Drag begins after a 4 px threshold to avoid stealing clicks.

**Drop zones** — hit-tested in this priority order against the pointer position, first match wins:

| Priority | Zone | Hit region | Result | Indicator |
|---|---|---|---|---|
| 1 | **Tab insert** | Within any group's tab strip, ±12 px vertically | Insert as a tab at the computed index | 2 px vertical accent line between tabs |
| 2 | **Group center** | Inner rect of a group body, inset 28% from each edge | Add as a tab, appended | Full-body 30%-alpha accent fill + 2 px border |
| 3 | **Group edge** | Outer 28% band of a group body, per edge | Split that group; new group above/below/left/right within the stack | Half-body accent fill on the target half |
| 4 | **Stack seam** | Within 8 px of a splitter between groups | Insert a new group at that seam | 3 px horizontal accent line spanning the column |
| 5 | **Column edge** | Within 24 px of a dock column's outer edge | Create a new dock column on that side | 3 px vertical accent line, full dock height |
| 6 | **Dock edge (empty dock)** | Within 32 px of a window edge with no dock there | Create a new dock on that edge, 320 px | Full-height 320 px ghost rect |
| 7 | **Icon rail** | Over a collapsed rail | Add as a group in that collapsed column | Rail row insert line |
| 8 | *(fallback)* | Anywhere else | **Tear-off**: create a floating window at the pointer, sized to the panel's `preferredSize` | Semi-transparent drag proxy follows the cursor |

Rules: `Ctrl/⌘` held during drop **forces tear-off** (skips zones 1–7). Escape during drag cancels and restores. A drop that would empty a group removes that group; a drop that would empty a column removes the column; a drop that would empty a dock removes the dock. **Re-dock** is the same gesture from a floating window's title bar. Docks never overlap the canvas viewport — the viewport rect is recomputed and pushed to the document `WebContentsView` on every layout commit (debounced to one `setBounds()` per animation frame, since cross-process bounds updates are not free).

Drag proxy is a `position: fixed` DOM element, not HTML5 DnD (HTML5 DnD gives no reliable coordinates during drag on all platforms and cannot render a custom proxy consistently) [INFERRED].

### 3.4 Persistence and workspaces

A **workspace** captures: dock tree (columns, stacks, groups, sizes, active tabs), collapsed/floating state and floating geometry, per-panel view options (thumbnail size, list/grid mode, filter state), icon-rail order, toolbar layout + single/double column, options-bar overflow preferences, and optionally **keyboard shortcuts** and **menu customizations** (each an independent checkbox at save time, matching Photoshop's `New Workspace…` capture set — [R5 §8](../research/R5-photoshop-features-ui.md)).

A workspace does **not** capture: document state, tool option values (those live in tool presets), zoom/scroll, or window size/position (window geometry is stored separately, per display configuration).

| Built-in | Right dock (col 0, top→bottom) | Notes |
|---|---|---|
| **Essentials** (default) | Color+Swatches+Gradients · Adjustments+Libraries · Layers+Channels+Paths | Toolbar single column. |
| **Painting** | Brushes+Brush Settings · Color+Swatches · Layers+Channels+Paths · *left dock:* Tool Presets+Clone Source | Toolbar double column; Navigator floating. |
| **Photography** | Histogram+Info · Adjustments · Layers+Channels+Paths · History | Rulers on; Info panel expanded readouts. |
| **Typography** | Character+Paragraph · Glyphs *(v2)* · Swatches · Layers+Channels+Paths | Type tool preselected on workspace switch [INFERRED]. |

`Window > Workspace ▸` lists built-ins, then user workspaces, then **Reset `<name>`** (restores the built-in definition of the *currently active* workspace), **New Workspace…**, **Delete Workspace…**, **Lock Workspace** (disables all drag-docking; tabs still switch). Autosave: the live layout is written to `workspaces/_current.json` debounced at 2 s and on `before-quit`; named workspaces are only written on explicit save. Schema migrations are keyed on `schemaVersion`; an unreadable workspace falls back to Essentials with a non-blocking toast (P7).

### 3.5 Layout tree types

```ts
// @psyclone/ui — panels/layout/types.ts
export type PanelId =
  | 'layers' | 'channels' | 'paths' | 'properties' | 'adjustments' | 'history'
  | 'color' | 'swatches' | 'gradients' | 'patterns' | 'shapes' | 'styles'
  | 'brushes' | 'brushSettings' | 'toolPresets' | 'cloneSource'
  | 'character' | 'paragraph' | 'glyphs'
  | 'info' | 'navigator' | 'histogram' | 'actions' | 'notes' | 'layerComps';

export type NodeId = string & { readonly __brand: 'NodeId' };
export type WorkspaceId = string & { readonly __brand: 'WorkspaceId' };
export type DockEdge = 'left' | 'right' | 'bottom';
export type Rect = { x: number; y: number; width: number; height: number };

/** The only node that holds panels. `collapsed` = accordion collapse within a stack. */
export interface DockGroupNode {
  readonly kind: 'group'; readonly id: NodeId;
  readonly panels: readonly PanelId[];      // tab order; length >= 1 while the node exists
  readonly activePanel: PanelId;
  readonly collapsed: boolean;
  readonly weight: number;                  // flex within parent stack; ignored if pinnedHeight
  readonly pinnedHeight?: number;           // for fixed-natural-height panels (e.g. Color)
}
/** A vertical accordion of groups (or nested stacks, after an edge-split). */
export interface DockStackNode {
  readonly kind: 'stack'; readonly id: NodeId;
  readonly orientation: 'vertical' | 'horizontal';
  readonly children: readonly DockNode[];
  readonly weights: readonly number[];      // parallel to children; normalized to sum 1
}
export type DockNode = DockGroupNode | DockStackNode;

export interface DockColumn {
  readonly id: NodeId; readonly root: DockNode;
  readonly sizePx: number;                  // width for left/right docks, height for bottom
  readonly collapsed: boolean;              // renders as icon rail
  readonly minPx: number; readonly maxPx: number;   // defaults 200 / 640
}
export interface Dock { readonly edge: DockEdge; readonly columns: readonly DockColumn[]; }
export interface FloatingWindow {
  readonly id: NodeId; readonly root: DockGroupNode;
  readonly rect: Rect;                      // shell-view CSS px
  readonly zIndex: number;
}

export interface Workspace {
  readonly schemaVersion: 1;
  readonly id: WorkspaceId; readonly name: string; readonly builtIn: boolean;
  readonly docks: readonly Dock[];
  readonly floating: readonly FloatingWindow[];
  readonly closedPanels: readonly PanelId[];        // distinguishes "closed" from "never opened"
  readonly panelMemory: Readonly<Record<string, { groupId: NodeId; index: number }>>;
  readonly panelViewOptions: Readonly<Record<string, unknown>>;
  readonly toolbar: { columns: 1 | 2; order: readonly string[]; hidden: readonly string[]; layoutVersion: number };
  readonly optionsBarOverflow: Readonly<Record<string, boolean>>;
  readonly includesShortcuts: boolean; readonly includesMenus: boolean; readonly locked: boolean;
}

export type LayoutAction =
  | { type: 'panel/open' | 'panel/close' | 'panel/activate'; panel: PanelId }
  | { type: 'panel/move'; panel: PanelId; drop: DropTarget }
  | { type: 'group/collapse'; group: NodeId; collapsed: boolean }
  | { type: 'column/resize'; column: NodeId; sizePx: number }
  | { type: 'column/collapse'; column: NodeId; collapsed: boolean }
  | { type: 'stack/resize'; stack: NodeId; weights: readonly number[] }
  | { type: 'float/move'; window: NodeId; rect: Rect }
  | { type: 'workspace/apply'; workspace: WorkspaceId }
  | { type: 'workspace/reset' };

export type DropTarget =
  | { zone: 'tab'; group: NodeId; index: number }
  | { zone: 'group-center'; group: NodeId }
  | { zone: 'group-edge'; group: NodeId; edge: 'top' | 'bottom' | 'left' | 'right' }
  | { zone: 'stack-seam'; stack: NodeId; index: number }
  | { zone: 'column-edge'; dock: DockEdge; index: number }
  | { zone: 'dock-edge'; edge: DockEdge }
  | { zone: 'rail'; column: NodeId; index: number }
  | { zone: 'float'; x: number; y: number };
```

### 3.6 Implementation approach — build vs buy

**Verdict: build the layout engine; buy the primitives.**

| Concern | Decision | Library |
|---|---|---|
| Layout tree + reducer + persistence | **Build.** ~800 LOC of pure reducer over `DockNode`. Fully testable without a DOM. | — |
| Splitter/resize mechanics · drag sensors, pointer capture, autoscroll | **Buy.** | `react-resizable-panels` (imperative API, keyboard-accessible handles) or `allotment` · `@dnd-kit/core` (custom collision detection lets us implement the §3.3 priority hit-test directly) |
| Popovers, floating windows, rich tooltips · virtualized long lists (Layers, History, Swatches) | **Buy.** | `@floating-ui/react` · `@tanstack/react-virtual` |
| Whole docking system | **Reject buy.** | `dockview`, `rc-dock`, `flexlayout-react`, `golden-layout`, `react-mosaic` |

Why reject the ready-made dock libraries: all five model a *VS Code / IDE* dock, and none of them support the three things this spec actually needs — (a) the **icon rail** with popover-overlay panels, (b) **accordion stacks** where several groups are simultaneously visible in one column with independent collapse, and (c) **workspace semantics** (named capture/reset/merge with `panelMemory`). `dockview` is the closest and is the right thing to prototype against in week 1, but its layout JSON is not a superset of `Workspace`, and forking it costs more than the reducer. The reducer is also where we get determinism: layout is a pure function of `Workspace + LayoutAction[]`, which makes layout regressions unit-testable and workspace migration mechanical.

Rendering: the dock tree renders as nested flex containers. **Panel bodies are `React.memo`'d and mounted only when visible** (inactive tabs and collapsed groups unmount their body but keep their state in the store) — this matters because the Layers panel of a 500-layer document is the single most expensive React subtree in the app.

### 3.7 Floating windows are not OS windows

Floating panels are DOM windows inside the shell `WebContentsView`, not `BrowserWindow`s. Reasons: (1) each extra `BrowserWindow` is another renderer process and another baseline heap ([R4 §2](../research/R4-electron-gpu-constraints.md)); (2) `win.setPosition()` and `screen.getCursorScreenPoint()` **do not work on Wayland**, so cross-window drag coordinates are unavailable on modern Linux ([R4 §2](../research/R4-electron-gpu-constraints.md)); (3) dragging a panel between an OS window and a dock requires global cursor coordinates we cannot get. **Consequence: floating panels cannot be dragged outside the app window or onto a second monitor.** This is a deliberate, documented limitation — see OQ-02-03.

---

## 4. Panel specifications

### 4.1 Layers — exhaustive

**Purpose.** The document's layer stack: order, visibility, blending, masks, effects, grouping, and selection state.

**Header, row 1 — filter bar** (mirrors [R5 §3.1](../research/R5-photoshop-features-ui.md)):

| Element | Behavior |
|---|---|
| Filter-type dropdown | `Kind` · `Name` · `Effect` · `Mode` · `Attribute` · `Color` · `Smart Object` · `Selected` · `Artboard` |
| Kind icon row (when `Kind`) | Multi-toggle: Pixel · Adjustment · Type · Shape · Smart Object · Group · Video *(v3)*. Toggles are OR'd. |
| Contextual control | `Name` → text field with 120 ms debounce · `Effect` → effect-name dropdown · `Mode` → blend-mode dropdown · `Attribute` → Visible / Not Visible / Locked / Unlocked / Empty / Linked / Clipped / Masked (Layer) / Masked (Vector) / Has Effects / Advanced Blending · `Color` → label swatch picker · `Smart Object` → Linked / Embedded / Modified / Missing · `Selected` → (no control; shows current selection) · `Artboard` → artboard picker |
| Filter on/off switch | Far right. Disables filtering **without clearing criteria**. Rendered as an accent-colored toggle. When on, the panel body shows a 2 px accent top border so a filtered view is never mistaken for the real stack. |

**Header, row 2:** Blend-mode dropdown (27 modes in 6 groups; a layer group defaults to **Pass Through**) · `Opacity` scrubby label + numeric field + popover slider.
**Header, row 3:** `Lock:` toggle cluster — Lock Transparent Pixels · Lock Image Pixels · Lock Position · Prevent Auto-Nesting (artboards/frames) · **Lock All**; then `Fill` scrubby label + field. **Fill affects pixels only, not layer effects.**

**Row anatomy** (32 px default row height; 20/32/48/64 px thumbnail sizes; row height = max(28, thumb + 8)):

| # | Element | Width | Behavior |
|---|---|---|---|
| 1 | **Color label stripe** | 4 px | Left edge. Context menu: None, Red, Orange, Yellow, Green, Blue, Violet, Gray. |
| 2 | **Clipping indent** | 16 px per clip level | Clipped layers indent right and draw a `↳` glyph; the base layer's name is underlined. |
| 3 | **Visibility eye** | 24 px | Click toggles. `Alt/⌥`-click = solo. Press-and-drag vertically toggles a run of layers. Hidden = outlined eye at 40% alpha. |
| 4 | **Layer thumbnail** | 32 px | Mip-level read (C2), never a full composite. `Ctrl/⌘`-click loads transparency as selection; `Ctrl+Shift`/`Ctrl+Alt`/`Ctrl+Alt+Shift`-click = add/subtract/intersect. Double-click: pixel → rename; smart object → edit contents; fill/adjustment → Properties focus; type → select text. Badges bottom-right: Smart Object, Linked-SO (with modified/missing state), Frame, Artboard. |
| 5 | **Link chain** | 12 px | Between content and mask thumbnails. Click unlinks (mask transforms independently). Absent when no mask. |
| 6 | **Layer mask thumbnail** | 32 px | `Shift`-click disables (red ✕ overlay), `Alt/⌥`-click views mask as grayscale on canvas, `Alt+Shift`-click views as red overlay. White 1 px border when it is the active edit target. |
| 7 | **Vector mask thumbnail** | 32 px | May coexist with a raster mask; same modifiers. |
| 8 | **Layer name** | flex | Single-click selects; double-click (or `F2`) → inline rename (§11.6). Truncates with a middle ellipsis. Italic when the layer is filtered-out-but-shown. |
| 9 | **Lock indicator** | 14 px | Solid padlock = Lock All; outline padlock = partial locks; tooltip enumerates which. |
| 10 | **`fx` badge** | 14 px | Present when the layer has effects. Click scrolls to the effects sub-list. |
| 11 | **Effects disclosure triangle** | 12 px | Expands a sub-list: an "Effects" master row (own eye) then one row per effect, each with **its own eye**. Smart Filters use the identical disclosure with a shared filter-mask row. |

**Bottom button row:** Link layers · **fx** (Blending Options + 10 effects) · Add layer mask (`Alt/⌥`-click = Hide All) · Create fill/adjustment layer · New group (`Alt/⌥`-click = dialog) · New layer (`Alt/⌥`-click = dialog; `Ctrl/⌘`-click = insert **below** current) · Delete (`Alt/⌥`-click skips confirm).

**Row context menu** — grouped, with separators between groups:
Blending Options… · Edit Adjustment ▸ *(adjustment layers only)* ‖ Duplicate Layer… · Duplicate into ▸ *(other open documents)* · Delete Layer ‖ Group from Layers… · Ungroup · Release from Group ‖ Convert to Smart Object · Convert to Frame · Rasterize Layer · Rasterize Layer Style · Rasterize All ‖ Enable/Disable Layer Mask · Apply Layer Mask · Delete Layer Mask · Add Mask To/Subtract From/Intersect With Selection · Enable/Disable Vector Mask ‖ Create/Release Clipping Mask ‖ Link Layers · Select Linked Layers ‖ Copy Layer Style · Paste Layer Style · Clear Layer Style ‖ Merge Down · Merge Visible · Flatten Image ‖ Quick Export as PNG · Export As… ‖ Color Label ▸ (None/Red/Orange/Yellow/Green/Blue/Violet/Gray).
Multi-selection collapses the menu to the intersection of legal commands; illegal-for-any items are hidden, not disabled, except destructive ones which are disabled with a reason tooltip.

**Thumbnail context menu:** Select Pixels · Layer Mask Options… · Thumbnail Size ▸ (None/Small/Medium/Large) · Clip Thumbnails to ▸ (Layer Bounds / Document Bounds).
**Mask-thumbnail context menu:** Disable / Delete / Apply Layer Mask · Add Mask To Selection · Subtract Mask From Selection · Intersect Mask With Selection · Mask Options…
**Panel menu:** New Layer… · Duplicate Layer(s)… · Delete Layer / Delete Hidden Layers · New Group / New Group from Layers… · Collapse All Groups · Convert to Frame · Lock Layers… · Link Layers · Select Linked Layers · Merge Down / Merge Visible / Flatten Image · **Panel Options…** (thumbnail size, thumbnail contents, Use Default Masks on Fill Layers, Expand New Effects, Add "copy" to Copied Layers).

**Interaction details.** Drag-reorder with a 2 px insertion line; dropping *onto* a group header inserts into the group, dropping onto the group's fold line inserts adjacent. `Alt/⌥`-drag duplicates. Rubber-band multi-select is not supported; `Shift`-click = contiguous range, `Ctrl/⌘`-click = toggle. Dragging a layer onto another document's tab (§11.5) copies it. The list is virtualized above 60 rows.

**Empty state:** "No layers. `Ctrl/⌘+Shift+N` to add one." with a `＋ New Layer` button.
**Filtered-empty state:** "No layers match this filter." + `Clear filter` button.
**Error state:** a layer whose tiles failed to load from scratch renders with a hatched thumbnail and a `⚠` badge; tooltip names the failure; the row is non-editable until reload succeeds (P7).

### 4.2 Properties — contextual

Single-column form. Header shows the target's type icon and name. When nothing is selected: "Select a layer to see its properties." When a multi-selection is heterogeneous: show only the intersection (Transform + Appearance).

| Target | Sections shown |
|---|---|
| **Pixel layer** | Transform (X, Y, W, H, angle — all scrubby) · Align & Distribute cluster · Quick Actions (Remove Background, Select Subject) · Appearance (Blend mode, Opacity, Fill) |
| **Layer group** | Transform · Appearance (Pass Through default) · Pass-through warning when a clipped adjustment is inside |
| **Layer mask** / **Vector mask** (selected) | Raster: **Density**, **Feather** (0–1000 px), Refine ▸ Color Range… / Invert / Select and Mask…, Load as selection, Apply, Enable/Disable, Delete. Vector: Feather, path operations, Enable/Disable, Delete |
| **Shape layer** | Fill (color/gradient/pattern) · Stroke (color, width, Caps/Corners/Dashes) · W/H · 4 corner radii with a link toggle · Path operations · Align Edges |
| **Type layer** | Font family, style, size, leading, tracking, color, alignment, anti-alias method · Convert to Frame · "Open Character panel" link |
| **Smart Object** | Source (embedded/linked + path) · Original size vs current · Reset Transform · Replace Contents… · Convert to Layers · Stack Mode ▸ (multi-layer SOs only) |
| **Fill layer** | Solid: color swatch. Gradient: gradient picker, Style, Angle, Scale, Reverse, Dither, Align with Layer. Pattern: pattern picker, Scale, Angle, Link with Layer, Snap to Origin |
| **Frame** · **Artboard** | Frame size, content fit (Fill/Fit/Stretch), content offset · preset dropdown, W/H, background color, "Prevent auto-nesting" |
| **Document** (no layer selected + Document tab) | Canvas size, resolution, color mode, bit depth, color profile |

Adjustment layers add an adjustment-specific body plus a shared footer (clip-to-layer-below, view-previous-state toggle, reset, visibility, delete):

| Adjustment | Body |
|---|---|
| Levels | Channel dropdown, histogram, 3 input + 2 output handles, numeric fields, 3 eyedroppers, Auto + Options…, preset dropdown |
| Curves | Channel dropdown, 256×256 curve grid, point/pencil mode, input/output fields, 3 eyedroppers, on-image adjust (scrubby), show-clipping, grid density toggle, presets |
| Hue/Saturation | Range dropdown (Master + 6), H/S/L sliders, **Colorize**, on-image adjust, range bars with 4 draggable stops, presets |
| Black & White | 6 color sliders, Auto, Tint (checkbox + swatch), on-image adjust, presets |
| Channel Mixer | Output Channel, 3–4 source sliders, Constant, Monochrome, presets |
| Selective Color | Colors dropdown (9), CMYK sliders, Relative/Absolute, presets |
| Brightness/Contrast · Vibrance · Exposure | 2 sliders + Auto + **Use Legacy** · Vibrance + Saturation · Exposure/Offset/Gamma + 3 eyedroppers + presets |
| Color Balance · Photo Filter | Tone dropdown (Shadows/Midtones/Highlights) + 3 sliders + Preserve Luminosity · Filter dropdown or Color swatch + Density + Preserve Luminosity |
| Color Lookup · Gradient Map | 3DLUT / Abstract / Device Link dropdowns + Dither · Gradient picker + Dither + Reverse + Method |
| Invert · Posterize · Threshold | *(no parameters)* · Levels (2–255) · Threshold Level + histogram |

### 4.3 History — exhaustive

**Purpose.** Navigate the command log (ADR-007) and its COW tile snapshots.

**Anatomy:** a **snapshot region** pinned at the top (always visible, never scrolls away), a 1 px divider, then the **linear state list** (virtualized). Each row: `[brush-source radio] [icon] [label] [relative time on hover]`. The current state is highlighted; states after it render at 45% alpha (they are the redo tail). Clicking a state moves the pointer there; performing a new action truncates the tail (unless non-linear mode).

| Control | Behavior |
|---|---|
| **History-brush source column** | Leftmost 20 px. A radio marker; exactly one snapshot or state is the History Brush / Erase-to-History source. |
| **Snapshot rows** | Created via the camera button or `New Snapshot…` (`Alt/⌥`-click for the dialog). Named, renameable inline. **Pinned** — a snapshot survives truncation of the state list and history-depth eviction. |
| **State rows** | One per undoable command. Icon = the command's tool/menu icon. Label = the command's past-tense display name (Spine §6 naming). |
| Footer buttons | Create new document from current state · Create new snapshot · Delete (deletes the state *and everything after it*, with confirm) |
| Panel menu | Step Forward · Step Backward · New Snapshot… · Delete · Clear History · New Document · **History Options…** |
| History Options | Automatically Create First Snapshot · Automatically Create New Snapshot When Saving · **Allow Non-Linear History** · Show New Snapshot Dialog by Default · Make Layer Visibility Changes Undoable |
| Depth | `Preferences > History`, default **50** states. Snapshots do not count toward the limit. |

**Non-linear history.** When `Allow Non-Linear History` is on, selecting an earlier state and acting does **not** truncate — the panel switches to a branch view: the mainline is a flat list, and divergent branches render indented under their fork point with a `⑂` glyph and a branch selector in the row. Only one branch is "live"; switching branches is itself an undoable navigation, not a document mutation. **Default: off**, because the flat list is the model 95% of users hold and branch UI is expensive to explain.

**Memory pressure.** History entries hold COW tile refs (C5); when the LRU cache (C3) is under pressure, the oldest *non-snapshot, non-current-neighborhood* states spill their tiles to scratch (C4). A spilled state renders with a small `⇩` glyph and is slower to reach — the panel says so in the tooltip rather than silently stalling (P7).

**Empty state:** the document-open state row only, with "Snapshots and edits will appear here."
**Error state:** if a state's tiles cannot be rehydrated from scratch, the row is struck through, marked `⚠`, and is not selectable; the tooltip explains and offers "Delete states from here."

### 4.4 Remaining panels

| Panel | Purpose | Controls | Context / panel menu | Empty / error |
|---|---|---|---|---|
| **Channels** | Composite, per-component, spot and alpha channels | Eye per channel; `Ctrl/⌘`-click loads as selection; footer: Load as selection, Save selection as channel, New channel, Delete | New/Duplicate/Delete Channel · New Spot Channel… · Merge Spot Channel · Channel Options… · Split Channels · Merge Channels… · Panel Options (thumb size) | Never empty (composite always exists) |
| **Paths** | Work path, saved paths, vector-mask entries | Row = thumbnail + name; footer: Fill with foreground, Stroke with brush, Load as selection, Make work path from selection, Add mask, New path, Delete | New/Duplicate/Delete Path · Make Work Path… · Make Selection… · Fill Path… · Stroke Path… · Clipping Path… · Define Custom Shape · Panel Options | "No paths. Draw with the Pen tool." |
| **Adjustments** | Create adjustment layers | 4-column icon grid (16 types) + a **Presets** accordion grouped by adjustment (Levels, Curves, Exposure, Hue/Sat, B&W, Channel Mixer, Selective Color) | Add clipped by default (toggle) · Icon/List view | — |
| **Color** + **Swatches** | Color mixing; named color library | Color: mode selector (Hue Cube, Brightness Cube, Color Wheel, Color Ramp, RGB/HSB/CMYK/Lab/Grayscale/Web sliders), fg/bg swatches with swap + reset, out-of-gamut ⚠ and non-web-safe ⬦ chips. Swatches: group folders, drag-reorder, search; footer New group / New swatch / Delete | Copy Color's Hex Code · Copy Color as CSS ‖ New Swatch… · Small/Large Thumbnail · Small/Large List · Preset Manager… · Import/Export (.aco, .ase, .gpl) | "No swatches in this group." |
| **Brushes** + **Brush Settings** | Preset library; engine parameters | Brushes: groups, search, size preview slider; footer New brush / New group / Delete. Settings — left checklist: Brush Tip Shape, Shape Dynamics, Scattering, Texture, Dual Brush, Color Dynamics, Transfer, Brush Pose, Noise, Wet Edges, Build-up, Smoothing, Protect Texture; core: Size, Flip X/Y, Angle, Roundness, Hardness, Spacing; **live stroke preview** at the bottom (100×48, redrawn on every parameter change, throttled to 30 Hz) | Import Brushes (.abr) · Export · Convert to Default Brush ‖ Lock/unlock section · Clear brush controls · New brush preset… | "No brushes. Import an .abr file." |
| **Character** + **Paragraph** | Type formatting | Character: font family + style, size, leading, kerning (Metrics/Optical/numeric), tracking, vertical & horizontal scale, baseline shift, color, faux bold/italic, All Caps, Small Caps, Super/Subscript, Underline, Strikethrough, language, anti-alias method. Paragraph: 7 alignment/justification buttons, left/right/first-line indent, space before/after, Hyphenate | Ligatures (Standard/Discretionary) · Fractions · Ordinals · Reset Character · No Break ‖ Justification… · Hyphenation… · Composer ▸ (Every-line / Single-line) · Roman Hanging Punctuation · Reset Paragraph | Disabled with "Select a type layer" |
| **Info** + **Navigator** | Live readouts; overview + zoom | Info: two configurable color readouts, X/Y, W/H, up to **10** color-sampler rows, document status line, tool hint line. Navigator: proxy thumbnail (mip read), draggable red view rect, zoom % field, −/+ buttons, zoom slider | Panel Options… (readout modes, status contents, show tool hints) ‖ Palette Options… (view-box color) | — |
| **Histogram** | Tonal distribution | View: Compact / Expanded / All Channels; Channel: RGB/R/G/B/Luminosity/Colors; Source: Entire Image / Selected Layer / Adjustment Composite; stats (Mean, Std Dev, Median, Pixels, Level, Count, Percentile, Cache Level); ⚠ uncached-refresh button | View modes · Show Statistics · Show Channels in Color · Uncached Refresh | — |
| **Actions** | Record/play automation | Tree: sets → actions → steps; per-row toggle-on/off and modal-control columns; footer: Stop, Record, Play, New set, New action, Delete | Button Mode · Insert Menu Item… · Insert Stop… · Insert Path · Insert Conditional… · Action Options… · Playback Options… · Load/Replace/Save/Reset Actions | "No actions. Press ● to record." |
| **Tool Presets** | Saved tool configurations | List + **Current Tool Only** checkbox; footer: New preset, Delete | Rename… · Sort by Tool · Small/Large List · Reset/Load/Save/Replace Tool Presets | "No presets for this tool." |
| **Gradients / Patterns / Shapes / Styles** | Preset libraries | Identical contract: group folders, search, thumbnail-size slider, drag-onto-canvas. Dragging a **gradient** or **pattern** onto a layer creates a **fill layer**; a **style** applies to the active layer; a **shape** places a shape layer. Footer: New group, New preset, Delete | Import (.grd/.pat/.csh/.asl) · Export · thumbnail/list views · Preset Manager… | "Empty group." |
| **Clone Source** | Clone/heal source config | 5 source slots; Show Overlay (+ Opacity, Clipped, Auto Hide, Invert); Offset X/Y; W/H scale (+ link); rotation angle; Reset; Lock Frame; Frame Offset | Reset All Sources | Slots empty until `Alt/⌥`-click sets one |
| **Notes** · **Layer Comps** *(v2)* | Annotations; saved Layers-panel snapshots | Notes: body text area, author, color, ‹ › navigation, delete. Layer Comps: rows with Apply / Update; captures visibility, position, appearance | Delete All Notes · Import Notes… ‖ New/Duplicate/Delete Layer Comp · Update · Layer Comp Options… · Restore Last Document State | "No notes." / "No layer comps." |

---

## 5. Toolbar & options bar

### 5.1 Toolbar

Order matches [R5 §1](../research/R5-photoshop-features-ui.md) with the discontinued 3D entries removed (3D was discontinued from Photoshop v22.5; do not build it). Separators (`───`) mark the visual groups.

| # | Slot | Group key | Flyout members (order) |
|---|---|---|---|
| 1 | Move | `V` | Move · Artboard |
| 2 | Marquee | `M` | Rectangular · Elliptical · Single Row · Single Column |
| 3 | Lasso | `L` | Lasso · Polygonal Lasso · Magnetic Lasso |
| 4 | Quick Select | `W` | Object Selection · Quick Selection · Magic Wand |
| 5 | Crop | `C` | Crop · Perspective Crop · Slice · Slice Select ─── *(group break above)* |
| 6 | Frame | `K` | Frame |
| 7 | Eyedropper | `I` | Eyedropper · Color Sampler · Ruler · Note · Count |
| 8 | Healing | `J` | Spot Healing · Healing Brush · Patch · Content-Aware Move · Red Eye ─── *(group break above)* |
| 9 | Brush | `B` | Brush · Pencil · Color Replacement · Mixer Brush |
| 10 | Clone Stamp | `S` | Clone Stamp · Pattern Stamp |
| 11 | History Brush | `Y` | History Brush · Art History Brush |
| 12 | Eraser | `E` | Eraser · Background Eraser · Magic Eraser |
| 13 | Gradient | `G` | Gradient · Paint Bucket |
| 14 | Blur | *(none)* | Blur · Sharpen · Smudge — **no default shortcut**, matching Photoshop. Do not copy Elements' `R`. |
| 15 | Dodge | `O` | Dodge · Burn · Sponge |
| 16 | Pen | `P` | Pen · Freeform Pen · Curvature Pen · Add Anchor · Delete Anchor · Convert Point ─── *(group break above)* |
| 17 | Type | `T` | Horizontal Type · Vertical Type · Vertical Type Mask · Horizontal Type Mask |
| 18 | Path Select | `A` | Path Selection · Direct Selection |
| 19 | Shape | `U` | Rectangle · Ellipse · Triangle · Polygon · Line · Custom Shape |
| 20 | Hand | `H` | Hand · Rotate View (`R`) ─── *(group break above)* |
| 21 | Zoom | `Z` | Zoom |
| 22 | `⋯` Edit Toolbar | — | Opens the Customize Toolbar dialog |

**Flyout behavior.** A slot with >1 member draws a 4×4 px triangle at its bottom-right. Opening: **long-press ≥ 400 ms**, or click-and-drag ≥ 4 px, or right-click, or `Alt/⌥`-click *(which instead cycles to the next member without opening the flyout, matching Photoshop)*. The flyout is a horizontal strip when the toolbar is single-column and a grid when double. `Shift`+group key cycles members; plain group key selects the last-used member. The flyout closes on selection, `Esc`, or outside-click.

**Customize Toolbar dialog** (modal, 720×520): two lists — **Toolbar** (left, showing the grouped structure with drag handles) and **Extra Tools** (right). Drag between and within. Dropping a tool onto another tool nests it into that flyout; dropping between slots creates a new slot. Footer: **Restore Defaults**, **Clear Tools**, **Save Preset…**, `Cancel` / `Done`. Any tool moved to Extra Tools remains reachable via its group shortcut and the command palette (P3). The dialog shows `layoutVersion`; tools added by an app update appear pre-placed with a "New" chip (§1.1).

**Column toggle.** A `«`/`»` chevron at the very top of the toolbar toggles single ↔ double column. Double column halves the toolbar's height requirement, which matters on 1366×768 laptops.

**Footer controls** (bottom of the toolbar, in order):

| Control | Size | Behavior |
|---|---|---|
| Foreground / background swatches | 30×30 overlapping pair | Click opens the color picker. **`X`** swaps, **`D`** resets to black/white. A 12 px reset icon top-left and a 12 px swap arrow top-right. |
| Quick Mask toggle | 26 px | **`Q`**. Toggles the selection into an editable red overlay stored as a channel. Double-click opens Quick Mask Options (color, opacity, masked-vs-selected areas). |
| Screen mode | 26 px | **`F`** cycles Standard → Full Screen with Menu Bar → Full Screen. Long-press opens the three as a flyout. |

### 5.2 Options bar

Contextual, rebuilt on every tool change, with per-tool state persisted across sessions. Anatomy left→right: **tool icon + tool-preset picker (▾)** → tool-specific control groups → `⋯` overflow → panel-toggle cluster. Right-clicking the tool icon gives **Reset Tool** / **Reset All Tools**.

```ts
// @psyclone/ui — tools/optionsSchema.ts
export type ToolId = string & { readonly __brand: 'ToolId' };
export type OptionId = string & { readonly __brand: 'OptionId' };

/** Declarative visibility/enablement, evaluated against tool state + document state. */
export type Predicate =
  | { op: 'always' }
  | { op: 'eq'; option: OptionId; value: unknown }
  | { op: 'oneOf'; option: OptionId; values: readonly unknown[] }
  | { op: 'docHas'; what: 'selection' | 'path' | 'multipleLayers' | 'typeLayer' }
  | { op: 'not'; of: Predicate }
  | { op: 'all'; of: readonly Predicate[] }
  | { op: 'any'; of: readonly Predicate[] };

export interface ControlBase {
  readonly id: OptionId;
  readonly label?: string;            // omitted → icon-only
  readonly tooltip: string;           // rich-tooltip body (§11.4)
  readonly shortcut?: string;         // shown in the tooltip; may be unbound
  readonly visibleWhen?: Predicate; readonly enabledWhen?: Predicate;
  readonly collapsePriority: 0 | 1 | 2 | 3;   // 0 = never collapses into `⋯` (§2.4)
}
type C = ControlBase;

export type OptionControl =
  | (C & { kind: 'toolPresetPicker' | 'checkbox' | 'brushPresetPicker' | 'gradientPicker'
         | 'patternPicker' | 'shapePicker' })
  | (C & { kind: 'scrubbyNumber'; min: number; max: number; step: number; softMax?: number;
           shiftMultiplier: number; unit: 'px' | '%' | 'deg' | 'none'; precision: number;
           allowExpressions: boolean })
  | (C & { kind: 'dropdown'; items: readonly { value: string; label: string; group?: string; icon?: string }[] })
  | (C & { kind: 'toggleGroup'; exclusive: boolean;
           items: readonly { value: string; icon: string; tooltip: string; shortcut?: string }[] })
  | (C & { kind: 'button'; command: string; icon: string })
  | (C & { kind: 'colorSwatch'; target: 'foreground' | 'background' | 'custom' })
  | (C & { kind: 'alignmentCluster'; axes: 'align' | 'distribute' | 'both' })
  | (C & { kind: 'panelToggle'; panel: PanelId })
  | (C & { kind: 'popoverGroup'; icon: string; controls: readonly OptionControl[] })  // the "gear"
  | { kind: 'separator' };

export interface OptionsBarSchema {
  readonly tool: ToolId;
  readonly groups: readonly { id: string; controls: readonly OptionControl[] }[];
  readonly presetCaptures: readonly OptionId[];   // what a tool preset stores
}
```

**Standard widgets.**

| Widget | Spec |
|---|---|
| **Scrubby numeric field** | Label + field. Hovering the *label* changes the cursor to `⇔` and drag adjusts (Photoshop's scrubby slider). `Shift` accelerates ×10, `Alt/⌥` decelerates ×0.1. The field accepts typed values, arrow keys (±step, ±10·step with `Shift`), and **simple arithmetic** (`100/3`, `50+20`). A `▸` triangle opens a pop-up slider; with the pop-up open, `Shift`+↑/↓ moves in 10% increments. |
| **Dropdown** | 24 px tall, opens a `@floating-ui` listbox with optional group headers and icons. Type-ahead. Blend-mode dropdowns render their 6 groups with separators. |
| **Toggle group** | Segmented icon buttons, 24×24 each, exclusive or multi. Used for selection combine modes (New/Add/Subtract/Intersect — plus Psyclone's **Exclude**, which Photopea has and Photoshop lacks), gradient types, crop overlays. |
| **Brush preset picker** | Popover 280×360: Size and Hardness scrubby sliders at top, then a virtualized preset grid with group headers, search, and a `⚙` menu (import .abr, new preset from current). |
| **Gradient picker** | Popover 300×340: preset grid grouped, plus **Edit…** which opens the gradient editor dialog (stops, midpoints, opacity stops, interpolation method: Perceptual/Linear/Classic). |
| **Alignment cluster** | 6 align + 6 distribute icon buttons in two rows of 6, plus a "Align To" dropdown (Selection / Canvas / Key Layer). |
| **Tool preset picker** | Far left, always index 0. Shows the current tool icon + `▾`. Popover lists presets for this tool with a **Current Tool Only** checkbox, plus `＋ New Preset from Current`. Presets capture exactly the option ids in `presetCaptures`. |

---

## 6. Canvas viewport

### 6.1 Zoom

| Aspect | Spec |
|---|---|
| Range & ladder | **0.1 % – 3200 %**. Below 100 % the compositor reads mip levels (C2); above 400 % it point-samples (pixel grid appears at ≥ 600 %). `Ctrl/⌘ +/-` ladder: 0.1, 0.25, 0.5, 1, 2, 3, 4, 5, 6.25, 8.33, 12.5, 16.7, 25, 33.3, 50, 66.7, 100, 133, 200, 300, 400, 600, 800, 1200, 1600, 2400, 3200 %. Wheel/pinch/scrubby zoom are **continuous**, not laddered; the status readout shows one decimal below 100 %. |
| Fit / Fill / Fit Layers / Zoom to Selection | **Fit on Screen** `Ctrl/⌘+0` = whole canvas + 16 px padding. **Fill Screen** = smaller axis fills, larger may crop. **Fit Layer(s)** `Alt+Ctrl/⌘+0` = union of selected layers' bounds. **Zoom to Selection** `Ctrl/⌘+Alt+Shift+0` [INFERRED — no Photoshop default known] = selection bounds + 16 px padding. |
| **100 %** | `Ctrl/⌘+1` — 1 document px = 1 **device** px, so on a 2× display the canvas appears half-size in CSS px. This is the correct professional behavior; a `Preferences > Interface` option "100% means 1 doc px = 1 CSS px" exists for users who disagree [INFERRED]. |
| **Print Size** | Scales so on-screen physical size ≈ printed size, using the document's ppi and the display's reported physical DPI. Because Chromium does not expose true physical display size, this uses an assumed 96 CSS-ppi baseline and a user-calibratable factor in Preferences. **[UNVERIFIED]** that any browser API gives true physical DPI. |
| Wheel | Plain wheel = vertical scroll; `Ctrl/⌘`+wheel = horizontal scroll; **`Alt/⌥`+wheel = zoom**. A preference "Zoom with scroll wheel" swaps plain-wheel to zoom. Trackpad **pinch** always zooms (Chromium delivers pinch as `wheel` with `ctrlKey: true` — the app must distinguish this from a real `Ctrl`+wheel by checking `deltaMode` and event cadence) [INFERRED]. |
| **Zoom anchoring** | All wheel/pinch/keyboard-with-cursor-over-canvas zoom anchors at the **cursor's document point**: the doc point under the cursor is invariant across the zoom. Menu/status-bar zoom anchors at the **viewport center**. Zoom-to-selection anchors at the selection center. |
| Scrubby zoom | Zoom tool drag-left/right zooms continuously, anchored at the drag origin. |

### 6.2 Pan

Spacebar → temporary Hand tool while held; release restores the previous tool. **Exception:** during an active marquee drag, spacebar repositions the marquee instead. Middle-button drag pans regardless of tool. Trackpad two-finger scroll pans in both axes. `Ctrl+Space` = temporary Zoom In (on macOS this collides with Spotlight — we register it, detect that it never fires, and surface a one-time hint); `Alt+Space` = temporary Zoom Out.

**Overscroll:** the canvas may be panned until only 32 px of it remains inside the viewport on any edge — never fully off-screen. Scroll bounds = canvas rect inflated by `viewportSize − 32px` on each axis. Rubber-band overshoot on trackpad is damped and springs back over 180 ms (suppressed under reduced-motion, §12.6).

**Birds-eye view:** hold **`H`** and press-drag → instantly zooms to fit, shows a view rectangle at the previous zoom, and on release zooms back in centered on the rectangle's release position. Requires a press-drag; a plain `H` tap selects the Hand tool. [INFERRED that H-tap-vs-hold disambiguation is by drag threshold.]

### 6.3 Rotate view

**`R`** selects Rotate View. Drag rotates the *view only* — non-destructive, per-view (not per-document, so two views of one document may have different rotations). Options bar: angle dial + numeric field, **Reset View**, **Rotate All Windows**. `Shift`-drag snaps to 15°. `Esc` during drag cancels. Rotation composes with zoom and pan into a single view matrix; all overlay geometry (ants, handles, guides, grid) is transformed by it, but **stroke widths and dash patterns are not** (§7.3).

### 6.4 Rulers, guides, grid, snapping

| Feature | Spec |
|---|---|
| **Rulers** | `Ctrl/⌘+R`. 18 px, on the top and left edges of the viewport. Units from `Preferences > Units & Rulers` (px, in, cm, mm, pt, pica, %). Right-click a ruler → unit menu. Drag from the corner box to set the ruler origin; double-click the corner box to reset it. |
| **Guides** | Drag from a ruler with any tool (Move preselected while dragging). `Alt/⌥`-drag flips orientation; `Shift`-drag snaps to ruler ticks. Drag back to a ruler to delete. `View > Lock Guides` (`Alt+Ctrl/⌘+;`), `Clear Guides`, `New Guide…`, `New Guide Layout…` (columns/rows/gutters/margins). Toggle `Ctrl/⌘+;`. Guides are **per-document**. |
| **Smart guides** | Magenta alignment guides during drag/transform, showing edge/center alignment to other layers and to the canvas, plus **measurement labels** (spacing and dimensions) while `Alt/⌥` is held with the Move tool. `View > Show > Smart Guides`. |
| **Grid** | `Ctrl/⌘+'`. Gridline every N units with M subdivisions (`Preferences > Guides, Grid & Slices`). Default 100 px / 4. The grid is **global**, not per-document (matching Photopea's model, which is the more predictable one). |
| **Pixel grid** | Auto-shown at ≥ 600 % zoom; 1 device px lines at 25% alpha. `View > Show > Pixel Grid`. |
| **Snap** | Master toggle `View > Snap` (`Shift+Ctrl/⌘+;`). Targets (`View > Snap To ▸`): **Guides, Grid, Layer, Slices, Document Bounds, All, None**. Grid snapping is unavailable while the grid is hidden. **Hold `Ctrl/⌘` to temporarily suspend snapping** while dragging with the Move tool. |
| **Snap tolerance** | **8 device px** for guides/layer edges/document bounds; **4 device px** for grid. Constant in device px, so it does not grow or shrink with zoom [INFERRED]. When two targets compete within tolerance, the nearest wins; ties break in the order Guides > Layer > Grid > Document Bounds > Slices. |

### 6.5 Multiple views and window arrangement

`Window > Arrange ▸`: **New Window for `<doc>`** (a second view of the same document — same core document, independent view matrix, independent selection *display* but shared selection state), Cascade, Tile, Consolidate All to Tabs, Match Zoom / Match Location / Match Rotation / Match All. Views of one document share the tile store and the history; a new view is cheap (a view matrix + a viewport), not a second document.

Under ADR-005, "windows" here are **tabs**, plus a tear-off gesture: dragging a tab out of the strip creates a second `BaseWindow` hosting that document's `WebContentsView`. Cascade/Tile therefore arrange *tabs into split panes inside one window*, not OS windows — because `win.setPosition()` does not work on Wayland ([R4 §2](../research/R4-electron-gpu-constraints.md)) and programmatic OS-window placement would silently no-op on modern Linux.

### 6.6 Transparency checkerboard

| Property | Value |
|---|---|
| Colors & cell size | Dark `#404040` / `#2E2E2E`; light `#FFFFFF` / `#CCCCCC`. **8 device px** default; presets None / Small (4) / Medium (8) / Large (16), plus custom colors, in `Preferences > Transparency & Gamut` |
| Scaling & rotation | **Neither scales with zoom nor rotates with Rotate View.** The checkerboard is a screen-space, axis-aligned pattern anchored to the *canvas top-left in device space*, so cells stay 8 device px at every zoom. Scaling it with zoom makes 3200 % views unreadable and 1 % views moiré. |
| Rendering | Drawn by the compositor as the bottom layer of the viewport render pass, not as a CSS background, so it is captured correctly in view snapshots and is never misaligned by subpixel scroll. |

---

## 7. Marching ants

### 7.1 Visual specification

| Property | Value | Rationale |
|---|---|---|
| Stroke width | **1 device px** | Sharp at every DPR. Never scales with zoom. |
| Dash period | **8 device px** — 4 on, 4 off | Reads as a dash at 100 % and at 3200 %; shorter periods shimmer. |
| Two-tone construction | Pass 1: solid **white** (`#FFFFFF`) 1 px path, full length. Pass 2: **black** (`#000000`) 1 px path with dash `[4,4]` and the animated offset. | The white underlay guarantees contrast on dark content; the black dashes guarantee contrast on light content. Neither colour alone reads on every background. |
| Alpha | Both passes 100 % opaque | Semi-transparent ants disappear over mid-grey. |
| Animation | Dash offset advances **one full period (8 device px) per 500 ms** → 16 device px/s, linear, looping. | Fast enough to read as "live", slow enough not to distract. |
| Direction | Offset **decreases** over time, so dashes travel **counter-clockwise around outer contours and clockwise around holes** — i.e. the marks always appear to travel with the *interior on their left*. | Consistent direction communicates which side is selected. |
| Anti-aliasing | **Off.** Snap path coordinates to device-pixel centers (`+0.5`) before stroking. | AA'd 1 px ants look like 2 px grey smears. |
| Zoom / DPR independence | Contour geometry lives in document space; it is transformed to *device* space and stroked there, so width and dash are literal device pixels at any zoom, rotation, or `devicePixelRatio`. | P6. |
| Visibility toggle | `Ctrl/⌘+H` (Extras) and `View > Show > Selection Edges`. | Matches Photoshop ([R5 §8](../research/R5-photoshop-features-ui.md)). |

### 7.2 The threshold convention

A selection is a **mask**, not a boundary. Anti-aliased, feathered, and Color-Range selections have partial coverage everywhere near the edge and therefore no single true outline. Convention:

> **The ants are the iso-contour at `alpha = 0.5` (128/255) of the selection mask.**

Consequences that must be surfaced in the UI (P7):

- A mask whose maximum value is < 0.5 has **no contour at all**. On such an operation, show the non-blocking message *"No pixels are more than 50% selected"* and still apply the selection — the selection is real, only its outline is undrawable. (This mirrors Photoshop's behavior, [R5 §8](../research/R5-photoshop-features-ui.md).)
- Heavily feathered selections show ants far inside the visually-affected region. The Properties panel's mask **Feather** value is the honest readout; the ants are not.
- Quick Mask (`Q`) is the recommended affordance for *seeing* a partial selection accurately, and the "no contour" message links to it.

### 7.3 Geometry generation

**Recommended: marching squares → polyline set → device-space stroke on a 2D overlay canvas.**

```ts
interface AntsGeometry {
  /** Closed contours in DOCUMENT space, CCW for outer, CW for holes. */
  readonly contours: readonly Float32Array[];   // [x0,y0,x1,y1,...]
  readonly selectionVersion: number;            // invalidation key
  readonly simplifiedForZoom: number;           // the zoom bucket this was simplified at
  readonly totalVertices: number;
  readonly degenerate: boolean;                 // max(mask) < 0.5
}
```

Pipeline, run in the compositor worker (never on the UI thread — Spine Rule 2):

1. **Threshold + trace.** Marching squares over the selection mask at document resolution, using bilinear interpolation of the 0.5 crossing along each cell edge, so the contour is sub-pixel accurate rather than staircased. Only tiles flagged non-empty by the selection's tile index are visited (C1), which makes a small selection in a huge document O(selection), not O(document).
2. **Stitch** cell segments into closed contours; orient outer contours CCW and holes CW (by signed area).
3. **Simplify** with Douglas–Peucker at a tolerance of **0.5 device px** converted to document units (`0.5 / (zoom · dpr)`), quantized to zoom buckets of ×2 so that ordinary zooming reuses the cache and only a doubling re-simplifies.
4. **Cache** keyed on `(selectionVersion, zoomBucket)`. Transfer as a transferable `Float32Array` to the renderer.
5. **Draw** each animation frame: transform to device space with the view matrix, `setLineDash([4,4])`, animate `lineDashOffset`, two strokes.

The overlay is a **separate 2D canvas** stacked above the WebGL/WebGPU canvas, `desynchronized: true`, `imageSmoothingEnabled: false`. Keeping chrome off the GPU canvas is what lets the document renderer hold exactly **one** GPU context ([R4 §3](../research/R4-electron-gpu-constraints.md): 16 contexts per renderer, and Chromium's own guidance is to render through one context and composite into 2D canvases) — the same single-context discipline Photopea uses, where one global WebGL2 context on a detached canvas serves the entire app ([R1 §1.3](../research/R1-photopea-gimp-krita.md)). It also hosts transform handles, guides, path outlines, and the brush cursor ring. Redrawing it is a full clear + repaint of only the visible overlay items; at 1920×1080 that is well under 1 ms for typical selections.

### 7.4 The rejected alternative: shader-based ants

A fragment shader can find the 0.5 crossing per pixel (sample the mask's 3×3 neighborhood; a pixel is on the boundary when any neighbor is on the other side of 0.5) with no tessellation, no CPU cost, and automatic zoom independence.

**Why it is not the primary path:** a shader has no **arc-length parametrization**. Dashes must be generated from some screen-space function — typically `fract((x·cosθ + y·sinθ)/period)` using the local gradient direction θ — which produces dashes whose apparent length changes with edge orientation and which visibly *swim* rather than march along the contour. It also cannot express "travel with the interior on the left."

**Where it is used:** as the automatic fallback for pathological masks (§7.6) and for the *live preview* during a Magic Wand / Color Range drag, where correctness of dash phase matters less than latency. Both paths must be pixel-comparable in the golden-image tests (`10-Testing-Strategy.md`).

### 7.5 Performance budget

| Metric | Budget |
|---|---|
| Trace + stitch + simplify, 4 MP mask, moderate selection | ≤ 8 ms in the worker |
| Per-frame stroke (main thread) | ≤ 1.0 ms at ≤ 20 000 device-space vertices |
| Cache invalidation | Only on `selectionVersion` change or a ×2 zoom-bucket change — **not** on pan, not on plain zoom within a bucket |
| Animation cost when nothing else changes | One `lineDashOffset` write + two strokes; no re-tessellation |

The animation ticks on `requestAnimationFrame` but **advances the offset from `performance.now()`, not from a frame counter**, so the speed is identical on 60 Hz and 240 Hz displays ([R4 §9](../research/R4-electron-gpu-constraints.md): never assume 60 Hz).

### 7.6 Degradation rules

| Condition | Behavior |
|---|---|
| `totalVertices > 20 000` after simplification | Keep the ants but **stop animating** (static two-tone dashed outline). Status bar shows a `⚠ complex selection` chip explaining why. |
| `totalVertices > 200 000` | Switch to the **shader edge** path: a static 1 px two-tone outline drawn by the fragment shader, no dashes. |
| Trace exceeds 33 ms | Abort, draw the selection's **bounding box** with the standard dash and a `⚠` chip; retry at idle. |
| `degenerate` (max alpha < 0.5) | Draw nothing; show the "No pixels are more than 50% selected" message once per selection change. |
| Selection is exactly the canvas rect (Select All) | Fast path: skip tracing entirely, stroke the canvas rect. |
| Extras hidden (`Ctrl/⌘+H`) | Skip all of the above; the geometry cache is retained. |

---

## 8. Cursors

### 8.1 Delivery mechanism

Cursors split into two classes, and **the split is forced by platform limits, not preference**:

- **CSS cursors** — small, fixed-size, OS-drawn: arrows, crosshairs, hand, resize, pen states. Delivered as `cursor: image-set(url(x.png) 1x, url(x@2x.png) 2x) hx hy, fallback` so HiDPI displays get the 2× bitmap. Chromium imposes a size ceiling on custom cursor images (commonly cited as 128×128 device px, and cursors are ignored above it) — **[UNVERIFIED]**, so the design must not require a custom cursor larger than 32×32 logical px.
- **Overlay-drawn cursors** — anything whose size depends on document state: the **brush-size circle**, the eyedropper ring, the clone-source overlay, the crop shield. These are drawn on the 2D overlay canvas (§7.3) with the real OS cursor set to `none` or to a bare crosshair. This is mandatory: a 900 px brush cannot be a CSS cursor.

`Preferences > Cursors` mirrors Photoshop: *Painting Cursors* = **Standard** (tool icon) / **Precise** (crosshair) / **Normal Brush Tip** (outline at 50 % of full size) / **Full Size Brush Tip**, plus **Show Crosshair in Brush Tip** and **Show Only Crosshair While Painting**; *Other Cursors* = **Standard** / **Precise**; brush-outline color configurable.

**`Caps Lock`** toggles between the standard/brush-tip cursor and the precise crosshair, for every tool that has both. Caps Lock state is read from `KeyboardEvent.getModifierState('CapsLock')` on any key or pointer event, since there is no dedicated state event.

### 8.2 Cursor inventory

Hotspots are given as `(x, y)` in the 32×32 logical cursor bitmap, origin top-left.

| Cursor | Used by | Hotspot | Notes |
|---|---|---|---|
| Arrow (`default`) · Move (4-way) | Panels & UI chrome · Move tool and drag-move | (0,0) · (16,16) | Arrow is OS-native, never custom |
| Crosshair (`crosshair`) | Precise mode, all painting tools with Caps Lock, marquee, eyedropper in precise mode | **(16,16)** | 1 device px lines with a 1 px gap at the exact center so the sampled pixel is visible |
| Tool-icon cursor | Standard mode for each tool | tip of the tool glyph, typically (4,4) | One 32×32 bitmap per tool, 1×/2× |
| **Brush circle** | Brush, Pencil, Eraser, Clone, Heal, Dodge/Burn/Sponge, Blur/Sharpen/Smudge, Quick Selection | center | Overlay-drawn. 1 device px, two-tone (black outer + white inner, both 1 px) so it reads on any content. Reflects size, roundness, and angle. |
| Brush circle — **tiny** | effective on-screen diameter **< 4 device px** | center | Circle is replaced by a fixed 4 px two-tone ring plus a center dot, so the cursor never vanishes. |
| Brush circle — **huge** | effective diameter **> 1.2 × viewport min axis** | center | Circle is clipped to the viewport; a crosshair is drawn at the center plus a corner chip reading the diameter in px, so the user retains a position reference. |
| Brush + crosshair | "Show Crosshair in Brush Tip" | center | Adds an 11 px crosshair at the circle center. |
| **Eyedropper ring** | Eyedropper, and `Alt/⌥`-sampling from any painting tool | (4,20) for the CSS glyph; ring drawn on overlay | A 48 device px ring split into two halves: current foreground (left) and the color under the cursor (right), with the sample-size square outlined at the center. Shown only when "Show Sampling Ring" is on. |
| Hand (`grab`/`grabbing`) · Zoom in / out | Hand tool & spacebar pan · Zoom tool (`Alt/⌥` inverts while held) | (16,16) · (12,12) lens center | `grabbing` while the button is down; magnifier with `+`/`−` |
| Scrubby (`⇔`) · Text I-beam (`text`) | Hovering a scrubby numeric label · Type tool over editable text | (16,16) both | Scrubby = double-headed horizontal arrow + hand glyph; I-beam has a dashed-box variant when it would create a *new* text layer |
| Crop / crop-corner · Not-allowed · Busy (`progress`) | Crop tool · illegal drop or locked-layer paint · long op with the canvas still interactive | per corner · (16,16) · (16,16) | Crop corners are rotation-aware like the resize set. Never use `wait` — it implies blocking, violating P2 |

### 8.3 Resize / rotate handles

Eight handles at N, NE, E, SE, S, SW, W, NW. The cursor must reflect the **rotated** frame, not the screen axes.

Base angles θ₀ (screen degrees, 0 = up): **N 0° · NE 45° · E 90° · SE 135° · S 180° · SW 225° · W 270° · NW 315°.**

Effective angle `θ = (θ₀ + transformRotation + viewRotation) mod 180` (resize arrows are 180°-symmetric). Render **8 sprites at 22.5° steps** (0, 22.5, 45, 67.5, 90, 112.5, 135, 157.5) and pick `round(θ / 22.5) mod 8`. Maximum angular error is 11.25°, which is imperceptible.

Rotate cursors appear **outside** the bounding box, within a 24 device px band beyond each handle; they use the same 8-sprite scheme but with a curved double-arrow glyph and are **360°-distinct**, so 16 sprites at 22.5° steps. Skew cursors (`Ctrl/⌘` over a side handle) use a parallelogram double-arrow, also 8 sprites.

### 8.4 Pen tool state cursors

| State | Condition | Glyph | Hotspot |
|---|---|---|---|
| Pen (new path) · Pen (continue) | No path in progress & not over a path · path in progress | pen + `✳` · pen alone | (4,4) |
| **Add anchor** · **Delete anchor** | Over a path segment · over an existing anchor — both with Auto Add/Delete on | pen + `＋` · pen + `−` | (4,4) |
| **Close path** · **Join paths** | Over the first anchor of this open path · over an endpoint of a *different* open path | pen + `○` · pen + `⟋` | (4,4) |
| **Convert point** | `Alt/⌥` over an anchor or handle | pen + `⌃` (chevron) | (4,4) |
| Path select · Direct select | Path Selection tool · Direct Selection tool | solid arrow · hollow arrow | (0,0) |

### 8.5 Platform notes

macOS renders custom cursors at the system cursor size (which the user can enlarge in Accessibility) — do not assume 32×32 on screen. Windows applies the system cursor scheme and scale; a custom cursor will not follow a user's custom Windows cursor theme, which is a small accessibility regression, so **every custom cursor must have a sane standard-cursor fallback** in its `cursor:` declaration. Linux/Wayland cursor scaling varies by compositor ([R4 §9](../research/R4-electron-gpu-constraints.md) on fractional scaling); test GNOME and KDE separately. On a display-scale change (`display-metrics-changed`), the cursor sprite set must be re-selected along with the canvas backing-store resize.

---

## 9. Transform & modal states

### 9.1 Transform state machine

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Armed: Ctrl/Cmd+T · Edit menu · Move tool w/ Show Transform Controls
    Armed --> Dragging: pointerdown on handle/inside/outside-band
    Dragging --> Armed: pointerup
    Armed --> Numeric: focus an options-bar field
    Numeric --> Armed: Enter / Tab / blur
    Armed --> Warp: options bar Warp toggle · right-click > Warp
    Warp --> Armed: toggle off
    Armed --> Committed: Enter · double-click inside · checkmark · tool change · another doc-mutating command
    Armed --> Cancelled: Esc · cancel button
    Committed --> Idle
    Cancelled --> Idle
```

| Aspect | Spec |
|---|---|
| Handles | 8 (4 corner, 4 side) + a movable **reference point** (hidden by default; shown via an options-bar toggle). Rotation by dragging in a 24 device px band *outside* the box. |
| Handle hit size | 12 device px square, hit-tested with a 4 px slop; corner handles win ties over side handles. |
| **Modifiers** | `Shift` = **always constrains proportion** (P5, §1.1 — proportional-by-default is a preference; `Shift` never inverts its meaning), and snaps rotation to 15°. `Alt/⌥` = scale from the reference point. `Ctrl/⌘`+corner = free distort of that corner. `Ctrl/⌘`+side = skew along that edge. `Ctrl/⌘+Shift`+side = axis-constrained skew. `Alt+Shift+Ctrl/⌘`+corner = perspective. |
| Numeric entry | Options bar exposes X, Y, W, H (with a link-ratio toggle), Angle, Skew H, Skew V, and the reference-point 3×3 picker. All are scrubby, all accept arithmetic. Editing a field applies live. |
| Reference point | 3×3 preset grid + draggable on-canvas marker; `Alt/⌥`-click inside the box sets it at the click. |
| **Warp mode** | Toggle in the options bar. 4×4 control grid (16 points) with editable Bézier handles at the corners; preset dropdown (None, Custom, Arc, Arc Lower, Arc Upper, Arch, Bulge, Shell Lower, Shell Upper, Flag, Wave, Fish, Rise, Fisheye, Inflate, Squeeze, Twist) + Bend / H / V sliders + orientation and axis flips. Split Warp Horizontally / Vertically / Crosswise adds grid divisions. |
| Commit | `Enter`/`Return`, double-click inside the box, the ✓ button, switching tools, or issuing any command that mutates the transform target. |
| Cancel | `Esc` or the ⊘ button. Restores the pre-transform state as a single history entry (i.e. the aborted transform leaves no trace). |
| Interpolation | One resample at commit time, from the *original* source pixels, using the `Preferences > General > Image Interpolation` method — never accumulated per drag. Smart Objects re-render from source. |
| Panels during transform | **Live** (§1.1). Layers, History, Info, Navigator, Properties remain interactive. |

### 9.2 Top-level interaction modes

```mermaid
stateDiagram-v2
    [*] --> Normal
    Normal --> Transform: Ctrl/Cmd+T
    Transform --> Normal: Enter / Esc
    Normal --> Crop: C (drag a crop box)
    Crop --> Normal: Enter / Esc
    Normal --> QuickMask: Q
    QuickMask --> Normal: Q
    Normal --> SelectAndMask: Alt+Ctrl/Cmd+R
    SelectAndMask --> Normal: OK / Cancel
    Normal --> TextEdit: T click / double-click a type layer
    TextEdit --> Normal: Esc / commit / tool change
    Normal --> PathInProgress: P click (open path)
    PathInProgress --> Normal: close path / Esc / Enter
    Normal --> FilterPreview: any filter with live preview
    FilterPreview --> Normal: OK / Cancel
    Normal --> Drag: pointerdown with any drag-capable tool
    Drag --> Normal: pointerup / Esc (cancels the drag)
```

| Mode | Enter | Exit | Blocks | Notes |
|---|---|---|---|---|
| **Normal** | — | — | nothing | |
| **Transform** | `Ctrl/⌘+T`, Edit > Transform ▸, drag a handle with Show Transform Controls | Enter / Esc / tool change | Mutations of the transform target only | §9.1 |
| **Crop** | `C` and drag | Enter / Esc / tool change | Nothing outside the crop rect | Crop shield dims outside the rect at a configurable opacity; **Delete Cropped Pixels** off by default (P1). |
| **Quick Mask** | `Q` | `Q` | Nothing | The selection becomes a paintable channel; the Channels panel shows a temporary "Quick Mask" row; the tab strip and title show a `[Quick Mask]` chip. |
| **Select and Mask** | `Alt+Ctrl/⌘+R` | OK / Cancel | Toolbar is replaced by the task set (Quick Select, Refine Edge Brush, Brush, Lasso, Hand, Zoom); the options bar and right dock are replaced by task controls | This is the one *task space* in the app. It is a full-viewport takeover but is still cancellable and still shows the Layers panel read-only. |
| **Text editing** | `T` click, or double-click a type layer with Move/Type | `Esc` (revert), commit (`Ctrl/⌘+Enter`), tool change, click outside | Keyboard shortcuts that are single letters (they type instead) | The keymap scope switches to `text` (§10.4), which is the single most important reason a global keydown handler is wrong. |
| **Path in progress** | `P` and click | Close the path, `Enter`, or `Esc` | Nothing | `Esc` with an in-progress path discards the *unclosed* segment, not the whole path. A second `Esc` deselects the path. |
| **Filter preview** | Any filter with a live preview | OK / Cancel | Nothing — the parameter panel floats and is movable (P2) | Preview renders at viewport resolution through the same pipeline as the final apply. |

---

## 10. Keyboard shortcuts

Modifier mapping: Windows `Ctrl` → macOS `⌘`; Windows `Alt` → macOS `⌥`; Windows right-click → macOS `Control`-click. All tables below are Psyclone defaults; every row is rebindable (§10.3).

### 10.1 Tools

| Tool group | Key | Tool group | Key |
|---|---|---|---|
| Move / Artboard | `V` | Clone Stamp / Pattern Stamp | `S` |
| Marquee family | `M` | History Brush / Art History | `Y` |
| Lasso family | `L` | Eraser family | `E` |
| Object Sel / Quick Sel / Magic Wand | `W` | Gradient / Paint Bucket | `G` |
| Crop / Perspective Crop / Slice / Slice Select | `C` | Blur / Sharpen / Smudge | *(unbound by default)* |
| Frame | `K` | Dodge / Burn / Sponge | `O` |
| Eyedropper / Sampler / Ruler / Note / Count | `I` | Pen family | `P` |
| Healing family | `J` | Type family | `T` |
| Brush / Pencil / Color Repl. / Mixer | `B` | Path Sel / Direct Sel | `A` |
| Shape family | `U` | Hand | `H` |
| Rotate View | `R` | Zoom | `Z` |
| Cycle within group | `Shift`+letter | Cycle nested (no flyout) | `Alt/⌥`-click the slot |
| Default fg/bg | `D` | Swap fg/bg | `X` |
| Quick Mask | `Q` | Cycle screen modes | `F` |
| Toggle all panels | `Tab` | Toggle panels, keep toolbar | `Shift+Tab` |

### 10.2 Commands

| Category | Action | Windows | macOS |
|---|---|---|---|
| **View** | Zoom In / Out · Fit on Screen · 100 % | `Ctrl +` / `Ctrl -` · `Ctrl+0` · `Ctrl+1` | `⌘ +` / `⌘ -` · `⌘+0` · `⌘+1` |
| | Fit Layer(s) · Zoom to Selection | `Alt+Ctrl+0` · `Alt+Shift+Ctrl+0` | `⌥⌘+0` · `⌥⇧⌘+0` |
| | Temporary Hand · Zoom In · Zoom Out | hold `Space` · `Ctrl+Space` · `Alt+Space` | `Space` · `⌘+Space` ⚠ Spotlight · `⌥+Space` |
| | Zoom with wheel · scroll vert. / horiz. | `Alt`+wheel · wheel / `Ctrl`+wheel | `⌥`+wheel · wheel / `⌘`+wheel |
| | Rulers · Guides · Grid | `Ctrl+R` · `Ctrl+;` · `Ctrl+'` | `⌘+R` · `⌘+;` · `⌘+'` |
| | Extras (hide ants/guides/grid) · Target Path | `Ctrl+H` · `Shift+Ctrl+H` | `⌘+H` ⚠ Hide App — prompted on first use · `⇧⌘+H` |
| | Snap · Lock Guides | `Shift+Ctrl+;` · `Alt+Ctrl+;` | `⇧⌘+;` · `⌥⌘+;` |
| | Proof Colors · Gamut Warning · Cycle documents | `Ctrl+Y` · `Shift+Ctrl+Y` · `Ctrl+Tab` | `⌘+Y` · `⇧⌘+Y` · `⌃+Tab` |
| **Selection** | All / Deselect / Reselect / Inverse | `Ctrl+A` / `Ctrl+D` / `Shift+Ctrl+D` / `Shift+Ctrl+I` | `⌘+A` / `⌘+D` / `⇧⌘+D` / `⇧⌘+I` |
| | Add / Subtract / Intersect while dragging | `Shift` / `Alt` / `Shift+Alt` | `⇧` / `⌥` / `⇧⌥` |
| | Constrain square/circle · from center · reposition | `Shift` · `Alt` · `Space` | `⇧` · `⌥` · `Space` |
| | Load layer transparency (· add / subtract / intersect) | `Ctrl`-click thumb (`Ctrl+Shift` / `Ctrl+Alt` / `Ctrl+Alt+Shift`) | `⌘`-click (`⌘⇧` / `⌘⌥` / `⌘⌥⇧`) |
| | Feather… · Select and Mask… · Nudge marquee 1 / 10 px | `Shift+F6` · `Alt+Ctrl+R` · arrows / `Shift`+arrows | `⇧F6` · `⌥⌘+R` · same |
| **Layers** | New Layer (dialog / no dialog) | `Shift+Ctrl+N` / `Alt+Shift+Ctrl+N` | `⇧⌘+N` / `⌥⇧⌘+N` |
| | Via Copy / Via Cut · Group / Ungroup · Clipping Mask | `Ctrl+J` / `Shift+Ctrl+J` · `Ctrl+G` / `Shift+Ctrl+G` · `Alt+Ctrl+G` | `⌘+J` / `⇧⌘+J` · `⌘+G` / `⇧⌘+G` · `⌥⌘+G` |
| | Merge Down / Merge Visible / **Stamp Visible** / Copy Merged | `Ctrl+E` / `Shift+Ctrl+E` / `Alt+Shift+Ctrl+E` / `Shift+Ctrl+C` | `⌘+E` / `⇧⌘+E` / `⌥⇧⌘+E` / `⇧⌘+C` |
| | Bring to Front / Forward / Backward / to Back | `Shift+Ctrl+]` / `Ctrl+]` / `Ctrl+[` / `Shift+Ctrl+[` | `⇧⌘+]` / `⌘+]` / `⌘+[` / `⇧⌘+[` |
| | Lock Layers… · select layer above / below · all layers | `Ctrl+/` · `Alt+]` / `Alt+[` · `Alt+Ctrl+A` | `⌘+/` · `⌥+]` / `⌥+[` · `⌥⌘+A` |
| | Solo visibility · mask grayscale · mask overlay · disable mask | `Alt`-click eye · `Alt`-click mask · `Alt+Shift`-click mask · `Shift`-click mask | `⌥` · `⌥` · `⌥⇧` · `⇧` |
| **Edit** | Undo / Redo / Toggle last state | `Ctrl+Z` / `Shift+Ctrl+Z` / `Alt+Ctrl+Z` | `⌘+Z` / `⇧⌘+Z` / `⌥⌘+Z` |
| | Free Transform / duplicate / again / again+dup | `Ctrl+T` / `Alt+Ctrl+T` / `Shift+Ctrl+T` / `Alt+Shift+Ctrl+T` | `⌘+T` / `⌥⌘+T` / `⇧⌘+T` / `⌥⇧⌘+T` |
| | Commit / cancel a modal tool state | `Enter` / `Esc` | `Return` / `Esc` |
| | Fill with fg / bg · Fill… · Image Size · Canvas Size | `Alt+Backspace` / `Ctrl+Backspace` · `Shift+F5` · `Alt+Ctrl+I` · `Alt+Ctrl+C` | `⌥+Delete` / `⌘+Delete` · `⇧F5` · `⌥⌘+I` · `⌥⌘+C` |
| | Levels / Curves / Hue-Sat / Color Balance / B&W | `Ctrl+L` / `Ctrl+M` / `Ctrl+U` / `Ctrl+B` / `Alt+Shift+Ctrl+B` | `⌘+L` / `⌘+M` / `⌘+U` / `⌘+B` / `⌥⇧⌘+B` |
| | Desaturate / Invert · Repeat Last Filter / with dialog | `Shift+Ctrl+U` / `Ctrl+I` · `Alt+Ctrl+F` / `Shift+Ctrl+F` | `⇧⌘+U` / `⌘+I` · `⌥⌘+F` / `⇧⌘+F` |
| | Nudge layer 1 / 10 px · temporary Move · **Command palette** | arrows / `Shift`+arrows · hold `Ctrl` · `Ctrl+P` | same · hold `⌘` · `⌘+P` |
| **Brush** | Size − / + · hardness − / + (25 %) | `[` / `]` · `Shift+[` / `Shift+]` | same · `⇧[` / `⇧]` |
| | Resize on canvas / hardness on canvas | `Alt`+right-drag horiz. / vert. | `Ctrl+⌥`-drag horiz. / vert. |
| | Previous / next preset · first / last | `,` / `.` · `Shift+,` / `Shift+.` | same |
| | **Opacity** (painting tool active) | `1`…`0` = 10…100 %; two digits typed fast = exact | same |
| | **Flow** · **Layer opacity** (non-painting tool) | `Shift`+`1`…`0` · `1`…`0` | same |
| | Sample color while painting · straight line · constrain · set clone source | hold `Alt` · `Shift`-click · hold `Shift` · `Alt`-click | `⌥` · `⇧`-click · `⇧` · `⌥`-click |
| **Blend modes** | Next / previous mode · direct assignment | `Shift`+`+` / `Shift`+`-` · **unbound by default** (§1.1) | same · — |
| **Panels** | Layers / Channels / Paths | `F7` / `Shift+F7` / `Alt+F7` | same |
| | Color / Swatches · Info / Histogram | `F6` / `Alt+F6` · `F8` / `Shift+F8` | same |
| | Brush Settings / Brushes · Actions / History / Properties | `F5` / `Alt+F5` · `Alt+F9` / `Alt+F10` / `Alt+F11` | same |
| | Toggle all panels / keep toolbar | `Tab` / `Shift+Tab` | same |

> **Conflict note, stated honestly:** `Shift+F5` and `Shift+F6` are taken by Fill… and Feather…, so the "Shift+Fn opens the second panel in the group" pattern breaks for Color and Brush Settings. Those two use `Alt+Fn` instead. This is a real wart inherited from the Photoshop-compatible defaults; the shortcut editor flags it.

### 10.3 Customization and conflict detection

`Edit > Keyboard Shortcuts…` (`Alt+Shift+Ctrl/⌘+K`) opens a modal with a **set** selector (Default, Photoshop-compatible, Photopea-compatible, user sets) and a **Shortcuts For** selector: **Application Menus · Panel Menus · Tools · Options Bar · Task Spaces**. Rows are searchable; a row is edited by focusing it and pressing the chord.

Conflict model:

- A binding is `(chord, scope)`. Two bindings conflict only if their chords are equal **and their scopes overlap** (§10.4). `B` in `canvas` and `B` in `text` do not conflict.
- On conflict, the editor shows an inline warning naming the other command and offers **Accept and remove the other** / **Cancel**. It never silently steals.
- Chords that the OS or Chromium reserve (`⌘+Space`, `Ctrl+Alt+Del`, `F11` on some Linux WMs) are flagged as *"may not reach the app"* rather than rejected.
- **Export to HTML** and **Import** for the whole set. Sets are per-user files, not preferences blobs, so they can be shared.

### 10.4 Dispatch: the focus/context model

**A single global `keydown` listener on `window` is wrong**, for five concrete reasons:

1. **Text fields.** With a global handler, typing "b" in a layer-rename field selects the Brush tool. Guarding with `if (target is input)` fails for `contenteditable`, for the on-canvas text editor, and for any third-party embedded field.
2. **IME composition.** During composition, `keydown` fires with `key === 'Process'` / `keyCode 229`. A global handler will fire commands mid-composition for CJK input. You must check `event.isComposing` — and you must know you are in a text scope to know that it matters.
3. **Native menu accelerators.** On Windows/Linux, an Electron `MenuItem` with an `accelerator` registers with the OS and consumes the key **before** the renderer sees it. The fix from [R4 §2](../research/R4-electron-gpu-constraints.md) is `registerAccelerator: false`, which *displays* the shortcut in the menu while leaving the key to the renderer. Which bindings need this is a per-binding decision, and a global handler has no way to express it.
4. **Panel-local keys.** `Delete` in the Layers panel deletes a layer; `Delete` over the canvas clears the selection; `Delete` in the Swatches panel deletes a swatch. Same chord, three commands, resolved by focus.
5. **Modal tool states.** In text-edit mode, single letters must type. In transform mode, `Enter` commits rather than doing whatever `Enter` normally does.

**The model.** A **scope stack**, innermost-first, resolved on each `keydown`:

```ts
export type KeyScopeName =
  | 'text'          // an editable field or the on-canvas text editor has focus
  | 'modal'         // a dialog or task space is open
  | 'toolState'     // transform / crop / path-in-progress
  | 'panel'         // a panel body has DOM focus
  | 'canvas'        // the viewport has focus
  | 'global';       // always active, lowest priority

export interface KeyBinding {
  readonly command: string;
  readonly chord: string;                  // normalized: "Ctrl+Shift+Z"
  readonly scope: KeyScopeName;
  readonly panel?: PanelId;                // narrows 'panel' scope
  readonly whenPredicate?: string;         // e.g. "doc.hasSelection"
  readonly repeatable: boolean;            // allow key-repeat (e.g. "[" / "]")
  readonly passThroughInText?: boolean;    // survives the 'text' scope swallow
  readonly displayInMenu?: string;         // mirrored to native menu, registerAccelerator:false
}
export interface KeyDispatchContext {
  readonly stack: readonly KeyScopeName[];  // e.g. ['panel','canvas','global']
  readonly focusedPanel?: PanelId;
  readonly isComposing: boolean;
  readonly toolState?: 'transform' | 'crop' | 'path' | 'text';
}
```

Rules:
- The listener is attached **once, at the app root, in the capture phase**, and immediately delegates to `resolve(chord, context)`.
- Scope `text` **swallows every unmodified chord** and all `Alt`-only chords; only `Ctrl/⌘`-modified chords fall through, and only those explicitly marked `passThroughInText`.
- `isComposing === true` → return immediately, always.
- The first binding whose scope is in the stack *and* whose `whenPredicate` passes wins. If none matches, the event is not prevented and bubbles to the browser.
- **Key-repeat** is honoured only for `repeatable` bindings (`[`, `]`, arrow nudges, zoom); everything else ignores `event.repeat`.
- **Modifier-only state** (`Space` held, `Alt` held, `Ctrl` held) is tracked separately as *transient tool modifiers*, not as bindings, and must be reset on `blur` and on `visibilitychange` — otherwise the app gets stuck in "spacebar pan" after an Alt-Tab. This is the single most common shortcut bug in canvas apps.

---

## 11. Contextual behavior & micro-interactions

| # | Interaction | Spec |
|---|---|---|
| 11.1 | **Scrubby sliders** | Any numeric *label* is scrubbable. Hover changes the cursor to `⇔` after a 120 ms dwell. Drag: 1 device px = 1 `step`. `Shift` ×10, `Alt/⌥` ×0.1. The pointer is captured and hidden during the drag and re-shown at the origin on release (so a long drag doesn't leave the window). Value commits continuously; the whole drag is **one** history entry. |
| 11.2 | **Pop-up sliders** | A `▸` next to a field opens a slider popover. `Shift`+↑/↓ moves in 10 % increments while it is open. Closes on outside-click, `Enter`, or `Esc` (which reverts). |
| 11.3 | **`Alt/⌥`-drag duplication** | Move tool: duplicates the layer. Layers panel: duplicates the layer at the drop index. Guides: `Alt`-drag flips orientation. Transform: `Alt+Ctrl/⌘+T` starts a transform on a duplicate. Path/anchor: duplicates the path. Swatches/presets: duplicates the preset. In every case the drag proxy shows a `＋` badge from the moment `Alt` is pressed, including mid-drag. |
| 11.4 | **Tooltips & rich tooltips** | Standard tooltip after 500 ms hover: `<Label> (<Shortcut>)`. **Rich tooltip** after 1200 ms (or immediately if a rich tooltip was shown in the last 3 s): a 280 px card with the label, the shortcut chip, one sentence of description, and — for tools — a short looping animation (respects reduced-motion by showing a static frame, §12.6). Rich tooltips are content-driven from the same schema as the options bar (§5.2) so they cannot drift out of sync. Disable-able in `Preferences > Interface`. |
| 11.5 | **Drag & drop** | **Files onto the canvas:** dropping an image places it as a Smart Object with a transform box active; `Shift` bypasses the transform box; dropping on the tab strip opens as a new document; dropping a `.psd`/`.psy` always opens as a document. Use `webUtils.getPathForFile()` in the preload — `File.path` was removed from Electron ([R4 §7](../research/R4-electron-gpu-constraints.md)). **Layers between documents:** drag a layer row onto another document's *tab* to switch-and-hover, then onto the canvas to drop at the pointer, or hold over the tab for 600 ms to spring-load. **Layer out to the OS:** `webContents.startDrag({file, icon})` from main — the file must already exist, so we render a PNG to a temp path first. |
| 11.6 | **Inline rename** | `F2`, double-click the name, or Enter on a focused row. The row becomes an input with the text selected. `Enter` commits, `Esc` reverts, `Tab` commits and moves to the next sibling, blur commits. Empty name reverts to the previous name. One history entry. |
| 11.7 | **Right-click context menus** | Per surface: canvas (tool-specific: e.g. Brush → brush picker + blend mode; Marquee → selection ops), layer row, mask thumbnail, panel tab (Close, Close Group, Float, Collapse), panel body (panel menu contents), tab strip (Close, Close Others, Close All, Reveal in Explorer/Finder, Duplicate, New Window for this Document), ruler (units), toolbar slot (flyout members + Reset Tool), options-bar tool icon (Reset Tool / Reset All Tools). |
| 11.8 | **Spring-loaded targets** | Hovering a collapsed layer group during a drag expands it after 600 ms; hovering a document tab switches to it after 600 ms; hovering a collapsed icon-rail entry opens its popover after 400 ms. All spring-loads revert if the drag ends elsewhere. |
| 11.9 | **Selection & focus rings** | Keyboard focus draws a 2 px accent ring with a 1 px dark outline (visible on both themes). Mouse-driven selection draws no focus ring (`:focus-visible` only). |
| 11.10 | **Undo coalescing** | Continuous interactions (a scrub, a brush stroke, a transform drag, a slider drag) produce exactly one history entry, closed on pointer-up or after 800 ms of inactivity for keyboard-driven changes. |

---

## 12. Theming, density, HiDPI, accessibility

### 12.1 Token list

Themes are CSS custom properties on `:root`, switched by a `data-theme` attribute. Never hard-code a color in a component.

| Token | Dark (default) | Light | Use |
|---|---|---|---|
| `--bg-app` / `--bg-panel` / `--bg-panel-header` | `#1E1E1E` / `#252525` / `#2D2D2D` | `#F0F0F0` / `#F7F7F7` / `#EAEAEA` | Window & menu bar, panel bodies, panel/group headers |
| `--bg-control` / `--bg-control-hover` | `#333333` / `#3D3D3D` | `#FFFFFF` / `#EFEFEF` | Fields, dropdowns, buttons |
| `--bg-canvas-surround` / `--bg-row-selected` | `#161616` / `#3A5A8C` | `#B8B8B8` / `#CFE0F7` | Area around the canvas; selected list rows |
| `--fg-primary` / `--fg-secondary` / `--fg-disabled` | `#E8E8E8` / `#A0A0A0` / `#5E5E5E` | `#1A1A1A` / `#5A5A5A` / `#A8A8A8` | Body text, labels & units, disabled |
| `--border-subtle` / `--border-strong` | `#3A3A3A` / `#4E4E4E` | `#DCDCDC` / `#B4B4B4` | Dividers; control outlines |
| `--accent` / `--accent-fg` | `#4A8CD8` / `#FFFFFF` | `#1F6FD0` / `#FFFFFF` | Focus, active tab, drop indicators |
| `--danger` / `--warning` | `#D9534F` / `#E0A030` | `#C0392B` / `#B8790C` | Destructive & error; degradation chips (P7) |
| `--checker-a` / `--checker-b` | `#404040` / `#2E2E2E` | `#FFFFFF` / `#CCCCCC` | Transparency (§6.6) |
| `--guide` / `--smart-guide` / `--grid` | `#00A0FF` / `#FF00FF` / `#808080` | same | Canvas overlays |
| `--radius-control` / `--radius-panel` / `--size-row` | `3px` / `4px` / `24px` | same | `--size-row` is density-scaled (§12.3) |
| `--font-ui` / `--font-mono` | system UI stack / system mono | same | Segoe UI Variable · SF Pro · Inter fallback; mono for Info readouts |

### 12.2 Brightness levels

Four levels per theme family, matching the Photoshop-style ladder: **Darkest / Dark / Light / Lightest**. These are not four hand-authored themes — `--bg-app` is the anchor and the other surface tokens are derived by fixed L\* offsets in OKLCH, then contrast-checked at build time. Text tokens are swapped at the Dark→Light boundary. A build-time test asserts §12.4 contrast for all four levels.

### 12.3 Density and UI scaling

| Setting | Values | Effect |
|---|---|---|
| Density | Compact / Default / Comfortable | Row height 20 / 24 / 28 px; panel padding 4 / 6 / 8 px; does **not** change font size |
| UI Scale | 100 / 125 / 150 / 175 / 200 % | Multiplies all logical dimensions in §2.3 via a root `font-size` + `rem`-based layout. **Not** `webPreferences.zoomFactor` — [R4 §9](../research/R4-electron-gpu-constraints.md) is explicit that zoom factor interacts badly with `devicePixelRatio` math and must not be used for canvas work. |
| Auto | on by default | Derives the initial UI Scale from `Display.scaleFactor`; user override sticks per display configuration. |

### 12.4 HiDPI

Canvas backing store is `cssSize × devicePixelRatio`, recomputed on `display-metrics-changed` and on window `move` between displays with differing scale factors — otherwise the document goes soft ([R4 §9](../research/R4-electron-gpu-constraints.md)). Blink's canvas limits (**268,435,456 px area, 65535 px per side**) apply to the *backing store*, so a 2× display halves the maximum CSS-pixel viewport — a non-issue given we only ever composite the viewport, never the document (Spine C1). Icons ship as SVG (crisp at any DPR); cursors ship as 1×/2× PNG pairs behind `image-set()` (§8.1). Overlay stroke widths are computed in device px and divided by DPR only at the CSS-transform boundary.

### 12.5 Contrast and keyboard navigation

- **Contrast:** body text ≥ 4.5:1 against its surface; UI glyphs, borders, and focus rings ≥ 3:1 (WCAG 2.2 AA for text and non-text contrast). Enforced by a build-time token test across **all four `(theme, brightness)` combinations** — Darkest, Dark, Light, Lightest. **[`12-Design-System.md`](12-Design-System.md) §3.1 is authoritative on the enumeration**, and §12.2's four-level brightness ladder is that enumeration: the four rungs *are* the theme, and §3.1's anchor table binds exactly one text family to each (Darkest/Dark → dark-family, Light/Lightest → light-family), so there is no cross product to take. *(This bullet previously said "all 8 theme/brightness combinations", double-counting the rungs — which already span dark to light — against the two text families. Corrected 2026-08-06; `12` OQ-12-17 resolved.)* The runner's six requirements, including that it take the **minimum** over surfaces rather than an example surface, are `12` §2.7. Canvas *content* is exempt (it is the user's image).
- **Keyboard navigation of panels:** `F6` cycles focus between major regions (toolbar → options bar → canvas → dock columns → status bar). Within a dock: `Ctrl+PageUp/PageDown` switches tabs, arrow keys move between rows, `Enter` activates, `Space` toggles, `Delete` deletes, `Alt+Enter` opens the row's properties. Panel splitters are focusable and resize with arrow keys (`react-resizable-panels` gives this for free). Every popover traps focus and restores it on close. `Esc` always closes the innermost overlay.
- **Screen readers — honest posture:** the panel/menu/dialog chrome is fully ARIA-annotated and screen-reader navigable (trees for Layers/Paths/Channels/Actions, listboxes for presets, proper labels and live regions for status). **The canvas is not, and cannot be, meaningfully described to a screen reader.** We expose a canvas summary live region (document size, active layer, tool, cursor position, selection state, last operation) and announce operation completion, but we do not pretend the image content is accessible. Non-visual image editing is out of scope; claiming otherwise would be dishonest (P7). Motor-accessibility, by contrast, *is* in scope: every command is keyboard-reachable (P3), and no interaction requires a drag that has no keyboard equivalent — nudge keys substitute for move-drag, numeric fields for transform-drag, and the Feather/Density fields for edge-refinement brushing.

### 12.6 Reduced motion

`prefers-reduced-motion: reduce` (and an explicit preference override) disables: panel/popover transitions, tab crossfades, rubber-band overscroll, rich-tooltip animations, spring-load easing, and **marching-ants animation** (ants become a static two-tone dashed outline — the dashes still communicate "selection", only the motion stops). It does **not** disable functional feedback: drop indicators, progress, and cursor changes remain.

---

## 13. Touch & iPadOS adaptation

The Spine commits to iPadOS via a WKWebView/Capacitor shell (ADR-011) over the same React UI, so the UI must be *adaptive*, not forked. `04`/`06` own the input state machines; this section owns the presentation.

### 13.1 What must change

| Concern | Desktop | Touch build |
|---|---|---|
| Minimum hit target | 24×24 px | **44×44 pt** (Apple HIG) — **[UNVERIFIED: HIG figure not re-fetched this research cycle]** |
| Toolbar · options bar | 44 px / 20 px icons · one dense row | 60 pt / 28 pt icons, single column only · scrollable chip row, complex controls open as sheets |
| Docks · panel drag-docking | resizable columns · full §3.3 | **One** right dock, 320 pt, overlay sheet that can be pinned; no multi-column, no floating windows. Drag-docking **disabled** — panels reorder in a list, because the §3.3 hit-test needs pointer precision touch does not have. |
| Menu bar · context menu | native OS menu · right-click | `☰` button → full-height menu sheet with search · long-press (500 ms) → the same menu as a sheet |
| Hover affordances · cursors | tooltips, scrubby-on-hover · §8 | None. Apple Pencil hover exists on some hardware but must never be *required*; the brush ring is drawn on the overlay under the pencil tip |

### 13.2 Gestures

**Against copying Procreate wholesale.** Procreate's gesture language (two-finger tap undo, three-finger tap redo, three-finger scrub clear, four-finger tap UI toggle) is excellent *for Procreate*, which has almost no persistent chrome and where the canvas is the entire app. Psyclone keeps a visible toolbar, options bar, and dock, so gestures compete with hit targets, and a four-finger gesture on a device that reserves system-wide four/five-finger gestures is a losing bet. We adopt the two universally-learned ones and reject the rest in favor of visible controls.

| Gesture | Action | Verdict |
|---|---|---|
| One finger drag | Paint / drag with the active tool | Adopt |
| **Apple Pencil** | Always the tool; never pans | Adopt |
| Two-finger pinch | Zoom, anchored at the pinch centroid | Adopt |
| Two-finger drag | Pan | Adopt |
| Two-finger rotate · double-tap | Rotate view (snaps to 0° within 7°) · Fit on screen | Adopt |
| **Two-finger tap · three-finger tap** | **Undo · Redo** | Adopt — near-universal on tablets |
| Three-finger swipe down | *(Procreate: copy/paste menu)* | **Reject** — collides with system gestures; use the toolbar |
| Three-finger scrub | *(Procreate: clear layer)* | **Reject** — a destructive action behind an undiscoverable gesture |
| Four-finger tap | *(Procreate: toggle UI)* | **Reject** — use an explicit `⛶` button |
| Long-press on canvas | Context menu sheet | Adopt |
| **Long-press-and-hold (Pencil)** | **Radial menu** (§13.3) | Adopt |

### 13.3 Radial menu proposal

Press-and-hold with the Pencil (or a single finger) for 350 ms without moving > 8 pt opens a **radial menu** centered at the touch point: 8 sectors at 90 pt radius, 44 pt sector depth, with a dead zone of 24 pt at the center (releasing in the dead zone cancels). Default sectors: Undo · Redo · Brush size − · Brush size + · Eyedropper · Swap fg/bg · Toggle layer visibility · More… (opens a secondary ring). Fully user-configurable, and available on desktop too, bound to a middle-click-hold by default but off unless enabled. The radial menu is a *shortcut surface*, never the only path to a command (P3).

### 13.4 Apple Pencil specifics

Per [R6 §3.8](../research/R6-cross-platform-strategy.md), constrained by what WKWebView actually exposes:

| Capability | API | Status |
|---|---|---|
| Pressure | `Touch.force` (0–1); finger touches report 0 | Works for Apple Pencil in Safari **and** WKWebView |
| Pen vs finger | `touchType === 'stylus'` | Works |
| Tilt | `altitudeAngle` / `azimuthAngle` on the touch/pointer | **Safari 18.2+**, baseline Dec 2024 |
| High-frequency samples | **`getCoalescedEvents()`** | Safari 18.2+. **Mandatory** for stroke quality — one sample per frame is not enough at 120/240 Hz. |
| Predicted samples | `getPredictedEvents()` | Safari 18.2+; use for latency hiding only, and always reconcile against the real samples |
| Low-latency Pencil path | PencilKit-class (~9 ms) | **Not available to web content.** A web-canvas app on iPad will feel measurably laggier than Procreate — [R6 §3.8](../research/R6-cross-platform-strategy.md) says this plainly, and the product positioning must not promise otherwise (P7). |
| Barrel-roll / squeeze | — | **[UNVERIFIED]** — no confirmed web API; do not design a feature that depends on it |

Rendering budget: the iPad tile-cache ceiling is **~400 MB** (Spine C3) versus ~1 GB desktop, so the touch build reduces panel thumbnail sizes by one step, caps the History depth default to 20, and disables the live brush-stroke preview in Brush Settings when memory pressure is signalled.

---

## 14. Comparison vs Photoshop and Photopea

| Area | Photoshop | Photopea | Psyclone | Verdict |
|---|---|---|---|---|
| Panel docking | Full docks, columns, groups, floating windows | **Two fixed foldable columns**, no floating, **no saved workspaces** | Full dock tree + icon rail + accordion stacks + in-window floating; workspaces with capture options | **Match Photoshop, exceed Photopea.** Falls short on cross-monitor floating panels (§3.7, Wayland) |
| Multi-document | Tabs + floating windows + `Ctrl+Tab` | Tab bar only | Tabs + tear-off to a second window; arrange = split panes | **Match.** Cascade/Tile of OS windows deliberately not implemented (Wayland) |
| Transform | Hard modal; `Shift` inverted since v21 | `Alt+Ctrl+T`; near-full parity | Tool-mode (panels live); `Shift` always constrains | **Deliberately differ** (§1.1) |
| Undo semantics | Split modern/legacy | `Ctrl+Z` toggles last two states | One model, always | **Deliberately differ** |
| Blend modes | 27 + Pass Through | 27 + Pass Through + Add | Same set; **no** default letter shortcuts | **Match set, differ on keys** (documented collisions) |
| Selection combine modes | New/Add/Subtract/Intersect | + **Exclude** | + Exclude | **Exceed Photoshop, match Photopea** |
| Marching ants | 50 % contour, static outline unspecified | "contour between selected and unselected" | Fully specified: device-px dash, degradation ladder, threshold convention | **Exceed both in specification rigor** |
| Brush engine sections | 13 | 4 | 13 planned; parity is a phase-4 target | **Falls short initially** — see `09-Implementation-Roadmap.md` |
| Neural / generative AI | Yes | None | **None in v1** — explicit non-goal | **Falls short, by choice** |
| Camera Raw workspace | Full | Decode only | Decode only in v1 | **Falls short** |
| Select and Mask | Full task space | Trimap painter | Task space (§9.2), phased | **Match, later** |
| Layer Comps / Actions | Full | Present / partial | Layer Comps v2; Actions v2 | **Falls short initially** |
| Keyboard customization | Sets, 4 categories, conflict flags, HTML export | Minimal | Sets, 5 categories, **scoped** conflict detection, HTML export/import | **Exceed both** |
| Options-bar discoverability | Poor | Poor | Declarative schema, searchable, rich tooltips | **Exceed both** |
| Cloud documents / Libraries | Yes | Storages instead | **None** — explicit non-goal (Spine §0) | **Falls short, by choice** |
| CMYK / Lab editing | Full | RGB-centric | CMYK read-only until v3 (Spine §3) | **Falls short, by plan** |
| Screen-reader support | Partial | Minimal | Chrome fully annotated, canvas honestly not | **Exceed both on chrome; honest about the canvas** |
| iPad | Separate native app | Browser | Same core, adaptive UI (§13) | **Differ** — one codebase, with a stated latency deficit vs Procreate |

---

## 15. Open questions

| ID | Question | Blocking | Owner doc |
|---|---|---|---|
| OQ-02-01 | Does Chromium enforce a hard maximum size for CSS custom cursors (commonly cited as 128×128 device px)? §8.1 assumes it does and routes all size-dependent cursors to the overlay canvas. Verify on Win/macOS/Linux at 1× and 2×. | No (design is already conservative) | 02 |
| OQ-02-02 | Panel Fn-key assignments collide with `Shift+F5` (Fill…) and `Shift+F6` (Feather…). Ship the `Alt+Fn` workaround (§10.2), or move Fill/Feather? | Phase 2 | 02 |
| OQ-02-03 | Floating panels cannot leave the app window (§3.7, Wayland + process cost). Is that acceptable for a professional multi-monitor workflow, or do we need an OS-window escape hatch on Windows/macOS only? | Phase 3 | 02 / 03 |
| OQ-02-04 | Is a `WebContentsView`-per-document shell able to keep the options bar and Layers panel in sync with a document renderer at <16 ms IPC round-trip, or does the shell need a mirrored read-model of the active document? | Phase 1 — architectural | 03 |
| OQ-02-05 | Non-linear history (§4.3): ship the branch UI at all, or is a linear list plus snapshots sufficient? Branch UI is ~3 weeks and historically low-usage in Photoshop. | Phase 4 | 02 / 04 |
| OQ-02-06 | Print Size (§6.1) needs true physical display DPI, which no browser API exposes. Ship a calibration ruler in Preferences, or drop the command? | Phase 3 | 02 |
| OQ-02-07 | Marching-ants degradation thresholds (20k / 200k vertices, §7.6) are estimates. Measure against a real corpus (hair selections, Color Range on foliage) and re-tune. | Phase 2 | 02 / 10 |
| OQ-02-08 | Should the icon rail auto-collapse thresholds (§2.4) be user-configurable, or is a fixed ladder better for support predictability? | Phase 3 | 02 |
| OQ-02-09 | Blend-mode direct-assignment keys are unbound by default (§1.1). Do we ship a "Photoshop-compatible" set that includes the known-colliding bindings, clearly labeled? | Phase 2 | 02 |
| OQ-02-10 | Radial menu (§13.3): desktop-enabled by default, or touch-only? Desktop users may find it valuable with a pen tablet. | Phase 5 | 02 / 06 |
| OQ-02-11 | Verify against a live Photoshop build: the master shortcut table (R5's highest-risk item 1 — Adobe's canonical PDF is robots-blocked), and `Shift`-during-transform semantics. Any correction lands in §10 and §9.1. | Before freezing §10 | 02 |
| OQ-02-12 | Does `Touch.force` remain the correct pressure API in a Capacitor WKWebView on iPadOS 26+, or has `PointerEvent.pressure` become reliable there? Affects whether §13.4 needs two code paths. | Phase 5 | 02 / 06 |
