# 12 — Design System

> **Status:** Draft 1. Conforms to [`_SPINE.md`](_SPINE.md) (NORMATIVE) — Spine §0 fixes the product name as **Psyclone**.
> **Owns:** color, typography, spacing/sizing/radius/elevation, iconography, component states, motion, brand-mark usage, and the token pipeline. **Must not duplicate:** layout, panel/dock structure, shortcuts, or interaction state machines (`02-UI-UX-Specification.md`).
> **Primary sources:** three mockup images supplied at upload time (`color-palette.jpg`, `ui-mockup.jpg`, `icons.jpg`; provenance in §11) and `02-UI-UX-Specification.md` §1, §2, §12.
> **Marking convention:** `[INFERRED]` = a value engineered from the mockups but not literally stated by them (ramps, semantic roles, status colors, motion timings). Everything else is transcribed exactly from a source image or from `02`.

---

## 1. Status and scope

This document governs the **visual design tokens** of Psyclone: color (primitive ramps, semantic roles, theme values), typography, spacing/sizing/radius, elevation, iconography, the universal component-state matrix, motion, and brand-mark usage — plus the pipeline that turns all of it into consumable CSS custom properties. It is written to be directly implementable by a coding agent without further design input, and it supplies the concrete hex/px/ms values that `02-UI-UX-Specification.md` §12 refers to conceptually but does not itself fully specify (§12.1's token table there uses **placeholder values** — a generic dark-IDE blue accent (`#4A8CD8`) that predates and does not reflect the Psyclone mockups. This document's §3 supersedes that table's *values*; it keeps `02`'s naming convention and mechanism unchanged.

**This document does not govern layout, panel/dock structure, the toolbar/options-bar contents, or any pixel dimension tied to information architecture.** That is deliberate, not an oversight — see the IA conflict below. Every token here (a color, a type size, a spacing unit, a radius, an elevation step) is IA-independent: it applies equally to a Photoshop-style layer-centric shell or a Lightroom-style accordion/filmstrip shell. Where a shape or arrangement question arises in describing a token (e.g. "how does a panel header look"), this document describes the header's *paint* (background, border, text style), never its position.

### 1.1 Two conflicts this document works around, not through

1. **Product name.** The palette board is titled "VISION — PHOTO EDITOR"; the UI mockup's title bar reads "CYCLONE EDIT PRO"; the Spine fixes the product as **Psyclone**. All three names appear in source material for this single design system. This document uses **Psyclone** throughout per Spine §0 and does not attempt to resolve which mockup name is "correct" — see OQ-12-01.
2. **Information architecture.** The UI mockup depicts a Lightroom/Capture One-style photo editor: ADJUST/TONE/COLOR/DETAIL accordions, color-grading wheels, a bottom filmstrip, histogram+curves docked right. `02-UI-UX-Specification.md` specifies a Photoshop-style raster editor: a persistent tool bar, a contextual options bar, and layer-centric panel docking (§2–§5 of that document). **These are two different products' information architecture**, and reconciling them is out of scope for this document — it is being raised with the user directly. Every token below is chosen to be neutral with respect to that outcome.

---

## 2. Palette

### 2.1 As given — literal transcription from the palette board

| Token (board label) | Hex | Role stated on board | Where used (as shown) |
|---|---|---|---|
| Deep Charcoal | `#1A1D21` | Primary dark surface | Large swatch, eyedropper icon |
| Pure Black | `#000000` | Deepest surface / void | Large swatch, sparkle icon |
| Electric Cyan | `#00E6FF` | Primary accent | Large swatch, sun/brightness icon |
| Soft Violet | `#A78BFA` | Secondary accent | Two large swatches (gradient + solid), wave icon |
| Muted Slate Gray | `#6B7280` | Neutral / secondary UI | Large swatch, radar/ripple icon |
| Accent Highlights | `#00E6FF` / `#A78BFA` / `#E0F2FE` | Highlight trio | Three horizontal glow bars, diamond icon |

Four **Design System Principles** are named on the board with no further elaboration: **Focus, Clarity, Precision, Balance**. They are cited by name at the relevant points below (the pure-black correction cites Focus and Clarity; the canvas-neutrality rule cites Balance; the contrast-audit discipline is in service of Precision).

Two of these six values are **not bespoke** — they are exact, well-known stops from the Tailwind CSS palette: Muted Slate Gray `#6B7280` is Tailwind's `gray-500`; Soft Violet `#A78BFA` is Tailwind's `violet-400`. Electric Cyan `#00E6FF` is not a stock Tailwind (or any common palette) value — it is a bespoke, highly saturated brand cyan. This is useful: it means two-thirds of the board's non-neutral color already has a well-understood, widely-tested ramp family behind it, and only the cyan ramp had to be engineered from nothing.

### 2.2 Primitive ramps `[INFERRED]`

The board gives two neutral anchors and two accent anchors, not ramps. A professional editor needs graduated neutrals for a 6–8 level surface hierarchy (title bar → panel → panel header → control → hover → raised/popover) and graduated accents for hover/pressed/subtle states. Ramps below were generated in **OKLCH** (perceptually-uniform lightness/chroma/hue), holding hue and a smooth chroma curve constant while stepping lightness, then converting back to sRGB hex. This was done with a small Python script (not eyeballed); the two exact-anchor rows below are the script reproducing the board's own hex values bit-for-bit, which validates the method.

**Neutral ramp** — hue held at ≈256–264° (a cool blue-gray, matching both board neutrals' native hue):

| Token | Hex | Notes |
|---|---|---|
| `neutral-0` | `#FFFFFF` | |
| `neutral-50` | `#F4F5F6` | |
| `neutral-100` | `#E3E5E7` | |
| `neutral-200` | `#C4C7CD` | |
| `neutral-300` | `#A3A8AF` | |
| `neutral-400` | `#848A93` | |
| `neutral-500` | `#6B7280` | **exact anchor** — reproduces Muted Slate Gray |
| `neutral-600` | `#525863` | |
| `neutral-700` | `#3B4048` | |
| `neutral-800` | `#282C31` | |
| `neutral-900` | `#1A1D21` | **exact anchor** — reproduces Deep Charcoal |
| `neutral-950` | `#000000` | **exact anchor** — reproduces Pure Black |

Three half-steps (`neutral-650`, `-750`, `-850`) are interpolated between adjacent stops above and used only for surface elevation in §3 — they are not part of the primitive table because they exist to serve one specific job (a fine-grained near-black elevation ladder), not as general-purpose primitives.

**Cyan ramp** — hue ≈208.7° (Electric Cyan's own hue):

| Token | Hex |
|---|---|
| `cyan-50` | `#E5F8FB` |
| `cyan-100` | `#C6F1F8` |
| `cyan-200` | `#A2ECF9` |
| `cyan-300` | `#7AEAFC` |
| `cyan-400` | `#4DE9FF` |
| `cyan-500` | `#00E6FF` — **exact anchor** |
| `cyan-600` | `#00CAE3` |
| `cyan-700` | `#009FB6` |
| `cyan-800` | `#007183` |
| `cyan-900` | `#004855` |
| `cyan-950` | `#002830` |

**Violet ramp** — hue ≈293.5° (Soft Violet's own hue):

| Token | Hex |
|---|---|
| `violet-50` | `#F4F1FF` |
| `violet-100` | `#E7E1FF` |
| `violet-200` | `#D3C8FF` |
| `violet-300` | `#BEABFF` |
| `violet-400` | `#A78BFA` — **exact anchor** |
| `violet-500` | `#906FE7` |
| `violet-600` | `#7A53D1` |
| `violet-700` | `#603AAE` |
| `violet-800` | `#442382` |
| `violet-900` | `#2E165B` |
| `violet-950` | `#190A36` |

`#E0F2FE`, the third "accent highlight" chip, is kept as its own named primitive `sky-highlight-100` rather than forced into either ramp — its hue (≈237°) sits between cyan and violet and it is clearly a glow/highlight tint, not a ramp anchor.

**Status colors — `[INFERRED]`, the board specifies none.** Hues chosen to sit in the gaps between cyan (209°) and violet (294°) so the full set reads as one family, not a bolted-on Bootstrap palette: success at 152° (teal-green), warning at 70–75° (amber), danger at 25° (warm coral-red), info at 235° (a blue distinct from both accents, so status "info" chips are never confused with a clickable accent element).

| Token | Dark-family value (Darkest / Dark rungs) | Light-family value (Light / Lightest rungs) | Contrast note |
|---|---|---|---|
| `success-500` / `success-700` | `#54D581` | `#005822` | corrected twice: finding 5 (`#008A40`→`#008135`, on white), then **finding 10** (`#008135`→`#005822`, on the Light rung's `bg-app`) |
| `warning-500` / `warning-700` | `#FFB225` | `#773B00` | corrected twice: finding 6 (`#BB6A00`→`#A15200`), then **finding 10** (`#A15200`→`#773B00`) |
| `danger-500` / `danger-700` | `#FF7571` | `#980F1B` | corrected on **both** sides: light family by **finding 10** (`#C21725`→`#980F1B`), dark family by **finding 11** (`#FF645F`→`#FF7571`, lightened — the surfaces are dark, so contrast rises as the foreground lightens) |
| `info-500` / `info-700` | `#55C4FE` | `#004F7D` | corrected by **finding 10** (`#0073B2`→`#004F7D`) |

The light-family status values changed a second time because the first correction (findings 5–6) validated them **against pure white only**, and pure white is the `bg-control` of the *Lightest* brightness rung — not a surface the Light rung has at all. See §2.4's scope note.

**These are primitives, not the resolved tokens.** The semantic `success`/`warning`/`danger`/`info` roles are **rung-dependent** — resolved per brightness rung exactly as the `fg-*` family is (§3.1's "text tokens swap wholesale at the Dark→Light boundary"). The binding per-rung table, with computed worst-case ratios, is **§2.4's rung table** below; this table only names which primitive each family draws from. Settled by OQ-12-14.

### 2.3 Semantic tokens `[INFERRED]`

These are the roles components actually consume — never a bare primitive hex in a component. Dark is the primary theme (§3 covers the full four-level ladder and the light theme).

| Semantic token | Dark value | Maps to | Role |
|---|---|---|---|
| `bg-canvas-void` | `#000000` | `neutral-950` | Canvas letterbox, transparency-checker void, one of the user-selectable canvas-surround options — **never** general chrome. See §2.5. |
| `bg-app` | `#1A1D21` | `neutral-900` | Title bar, menu bar, outermost shell |
| `bg-panel` | `#212429` | `neutral-850` | Dock panel bodies; default canvas surround |
| `bg-panel-header` | `#282C31` | `neutral-800` | Panel/group headers, tab strips, options bar |
| `bg-control` | `#31363C` | `neutral-750` | Inputs, buttons, dropdowns at rest |
| `bg-control-hover` | `#3B4048` | `neutral-700` | Hover state of the above |
| `bg-raised` | `#464C55` | `neutral-650` | Popovers, menus, tooltips, floating windows, modal body |
| `bg-overlay-scrim` | `rgba(0,0,0,.6)` | — | Modal backdrop, drawn over `bg-app` |
| `bg-row-selected` | `#004855` (16% wash of `accent`) | `cyan-900` | Selected list/tree/layer row |
| `fg-primary` | `#E3E5E7` | `neutral-100` | Body text, primary labels |
| `fg-secondary` | `#A3A8AF` | `neutral-300` | Secondary labels — **scope-restricted, see finding 2** |
| `fg-tertiary` | `#8E949E` | corrected, see finding 1 | Hints, unit suffixes, timestamps — **scope-restricted** |
| `fg-disabled` | `#525863` | `neutral-600` | Disabled text (WCAG-exempt; §2.4) |
| `fg-inverse` | `#1A1D21` | `neutral-900` | Text drawn on any solid accent/status fill. **Theme-dependent — the light theme's value is `#FFFFFF` (`neutral-0`), not this one.** See findings 3 and 7 |
| `border-subtle` | `#3B4048` | `neutral-700` | Decorative dividers (WCAG-exempt) |
| `border-strong` | `#848A93` | `neutral-400` | Meaningful boundaries (input outline, required marker) |
| `accent` | `#00E6FF` | `cyan-500` | Primary interactive **component/fill** use at the 3:1 threshold: button fills, active-tab underline, checkbox fill, slider fill, selection handles |
| `accent-text` | `#00E6FF` | `cyan-500` | `accent` used **as text** at the 4.5:1 threshold: links, coloured labels. Identical to `accent` in the dark theme; **a different, darker stop in the light theme** — see finding 9 |
| `focus-ring` | `#00E6FF` | `cyan-500` | The `:focus-visible` ring, and **only** that. Identical to `accent` in the dark theme; **a different, darker stop in the light theme** — see finding 9. Validated against *every* surface a ring can land on, not one representative surface |
| `accent-hover` | `#4DE9FF` | `cyan-400` | |
| `accent-pressed` | `#00CAE3` | `cyan-600` | |
| `accent-subtle-bg` | `#004855` | `cyan-900` | Selected-row / active-tab background wash |
| `accent-secondary` | `#A78BFA` | `violet-400` | Complementary accent: color-grading wheels, gradient stops, secondary CTAs |
| `accent-secondary-hover` | `#BEABFF` | `violet-300` | |
| `accent-secondary-pressed` | `#906FE7` | `violet-500` | |
| `accent-secondary-subtle-bg` | `#2E165B` | `violet-900` | |

### 2.4 Contrast audit — computed, not eyeballed

Every ratio below was computed with a Python script implementing the WCAG relative-luminance formula (sRGB → linearized → `0.2126R + 0.7152G + 0.0722B`) and the standard contrast formula `(L₁+0.05)/(L₂+0.05)`. Thresholds: **4.5:1** for body text, **3:1** for large text (≥24px, or ≥19px bold) and non-text UI components (borders, focus rings, icons that carry meaning) per WCAG 2.2 SC 1.4.3 / 1.4.11 — matching `02` §12.5's own stated thresholds.

#### 2.4.0 Scope — and the scope bug in the first version of this audit

**The first version of this audit was too narrowly scoped, and the narrowness is the generalizable lesson, not the individual hex values it got wrong.** It audited the **dark theme** against its own surface ladder in full, and it audited the **light theme** against exactly one surface: **pure white**. That was not a light-theme audit. Pure white is the `bg-control` of the *Lightest* brightness rung only; it is not `bg-app`, it is not any surface the *Light* rung has, and it is the single easiest surface in the light family to pass against. Every light-theme token was therefore validated against the most forgiving case available and shipped as "PASS".

Building the runtime component gallery (`mockup/psyclone-components.html`) recomputed the whole matrix from the resolved CSS custom properties across both themes and all four brightness rungs and found **four further classes of failure** (findings 7–10 below) the original pass had no way to see, one of which — the focus ring, finding 9 — is a keyboard-accessibility defect rather than a cosmetic one.

**The audit's scope is now stated explicitly and is binding: both themes × all four brightness rungs, every token in every role it can occupy.** §3.1's anchor table binds each brightness rung to one text family, so the four rungs resolve to four `(theme, brightness)` combinations; these are the surfaces every ratio below is computed against.

| Rung | `bg-app` | `bg-panel` | `bg-panel-header` | `bg-control` | `bg-control-hover` | `bg-raised` |
|---|---|---|---|---|---|---|
| dark / Darkest | `#0B0D11` | `#111418` | `#181B1F` | `#222429` | `#2B2E32` | `#37393E` |
| dark / **Dark** (default) | `#1A1D21` | `#212429` | `#282C31` | `#31363C` | `#3B4048` | `#464C55` |
| light / **Light** | `#BABEC4` | `#C4C8CE` | `#CED2D8` | `#DBDFE5` | `#E8ECF2` | `#F7FBFF` |
| light / Lightest | `#E1E5EB` | `#EBEFF5` | `#F5F9FF` | `#FFFFFF` | `#FFFFFF` | `#FFFFFF` |

The four `bg-app` anchors are §3.1's; the rest of each row is §3.1's fixed OKLCH offset ladder applied to that anchor, with the Lightest rung's top three clamping to white exactly as §3.1 predicts.

**The one number that explains the whole light-theme failure set:** the *binding* surface for a light-family foreground token is `bg-app` at the **Light** rung, `#BABEC4`, whose relative luminance is **0.51252** — a mid-gray, not a near-white. The original audit's reference surface was `#FFFFFF`, luminance **1.0**. Everything below is the consequence of that substitution.

**Dark theme — text on surface** *(Dark rung; the Darkest rung is strictly easier for light-on-dark text and is re-verified in §2.7's runner)*:

| Pair | Ratio | Req. | Result |
|---|---|---|---|
| `fg-primary` on `bg-app` | 13.4:1 | 4.5 | PASS |
| `fg-primary` on `bg-panel` | 12.3:1 | 4.5 | PASS |
| `fg-primary` on `bg-raised` | 6.9:1 | 4.5 | PASS |
| `fg-secondary` on `bg-app` | 7.1:1 | 4.5 | PASS |
| `fg-secondary` on `bg-panel` | 6.5:1 | 4.5 | PASS |
| `fg-secondary` on `bg-control` | 5.1:1 | 4.5 | PASS |
| `fg-secondary` on `bg-control-hover` | **4.36:1** | 4.5 | **FAIL** |
| `fg-secondary` on `bg-raised` | **3.62:1** | 4.5 | **FAIL** |
| `fg-tertiary` (naive `neutral-400`, `#848A93`) on `bg-panel` | **4.48:1** | 4.5 | **FAIL** |
| `fg-tertiary` (corrected, `#8E949E`) on `bg-panel` | 5.10:1 | 4.5 | PASS (fix) |
| `fg-tertiary` (corrected) on `bg-panel-header` | 4.60:1 | 4.5 | PASS (fix) |
| `fg-tertiary` (corrected) on `bg-app` | 5.54:1 | 4.5 | PASS |
| `fg-tertiary` (corrected) on `bg-control` | 3.99:1 | 4.5 | still short — scope-restricted, see below |
| `border-strong` on `bg-app` (3:1 component) | 4.86:1 | 3.0 | PASS |
| `border-strong` on `bg-raised` (3:1 component) | 2.49:1 | 3.0 | **FAIL** (out of scope, see below) |

**Dark theme — accent on surface, and the pure-black question:**

| Pair | Ratio | Req. | Result |
|---|---|---|---|
| `accent` (`cyan-500`) on `bg-panel` (as text, 4.5:1) | 10.2:1 | 4.5 | PASS |
| `accent` on `bg-app` (as component, 3:1) | 11.1:1 | 3.0 | PASS |
| `accent-secondary` (`violet-400`) on `bg-panel` | 5.7:1 | 4.5 | PASS |
| **`accent` on `bg-canvas-void` (pure black, literal mockup read)** | **13.76:1** | 3.0 | PASS — but see §2.5, this is the wrong question |
| **`accent` on `bg-app` (corrected charcoal default)** | **11.08:1** | 3.0 | PASS, and materially gentler — see §2.5 |
| `fg-inverse` (near-black) on `accent` fill (button) | 11.1:1 | 4.5 | PASS |
| `fg-inverse` on `accent-secondary` fill | 6.2:1 | 4.5 | PASS |
| **naive white text on `accent` fill** | **1.53:1** | 4.5 | **FAIL** — see finding 3 |
| **naive white text on `accent-secondary` fill** | **2.72:1** | 4.5 | **FAIL** — see finding 3 |
| `fg-primary` on `accent-subtle-bg` (selected row) | 8.1:1 | 4.5 | PASS |
| `fg-primary` on `accent-secondary-subtle-bg` | 12.0:1 | 4.5 | PASS |
| `success-500` / `warning-500` / `danger-500` / `info-500` on `bg-panel` (as text) | 8.3 / 8.6 / 6.0 / 7.9 :1 | 4.5 | all PASS **on this one surface only — checking `bg-panel` alone is what hid the `danger` failure finding 11 corrects; §2.4.1 takes the minimum over all six** |
| `fg-inverse` on each status-500 fill (chip/toast) | 9.0 / 9.4 / 6.5 / 8.6 :1 | 4.5 | all PASS |
| naive white text on each status-500 fill | 1.9 / 1.8 / 2.6 / 2.0 :1 | 4.5 | all **FAIL** — same finding-3 pattern |

**Light theme — the original pass, reproduced verbatim. Every row is measured against pure white, and that is the bug:**

| Pair | Ratio | Req. | Result |
|---|---|---|---|
| `fg-primary` (`neutral-900`) on `bg-control` (`neutral-0`) | 16.9:1 | 4.5 | PASS |
| `fg-secondary` (`neutral-700`, corrected from a naive `neutral-600`) on `bg-app` (`neutral-100`) | 8.3:1 | 4.5 | PASS |
| `accent` **naive** (`cyan-500`) on white | **1.53:1** | 4.5 | **FAIL** — cyan-500 cannot be used at all on light backgrounds |
| `accent` component use, `cyan-700` on white | 3.17:1 | 3.0 | PASS *(against white — see finding 9)* |
| `accent` text use, `cyan-800` on white | 5.69:1 | 4.5 | PASS *(against white — see finding 9)* |
| `accent-secondary` naive (`violet-400`) on white | 2.72:1 | 4.5 | **FAIL** |
| `accent-secondary`, `violet-600` on white | 5.27:1 | 4.5 | PASS *(against white — see finding 8)* |
| `success-700` naive (`#008A40`) on white | **4.46:1** | 4.5 | **FAIL** |
| `success-700` corrected (`#008135`) on white | 5.01:1 | 4.5 | PASS *(against white — see finding 10)* |
| `warning-700` naive (`#BB6A00`) on white | **4.06:1** | 4.5 | **FAIL** |
| `warning-700` corrected (`#A15200`) on white | 5.64:1 | 4.5 | PASS *(against white — see finding 10)* |
| `danger-700` (`#C21725`) / `info-700` (`#0073B2`) on white | 6.1 / 5.1 :1 | 4.5 | PASS *(against white — see finding 10)* |

**Light theme, re-run properly — every token against its own *worst* surface across both light rungs.** "Worst" is the minimum over the twelve surfaces in §2.4.0's two light rows plus `accent-subtle-bg` (`cyan-100`) and `accent-secondary-subtle-bg` (`violet-100`), which selected rows and active tabs put text and rings on:

| Token, in its role | Value | Worst ratio | On | Req. | Result |
|---|---|---|---|---|---|
| `fg-primary`, text | `neutral-900` `#1A1D21` | 9.06:1 | `bg-app` @ Light | 4.5 | PASS |
| `fg-secondary`, text | `neutral-700` `#3B4048` | 5.59:1 | `bg-app` @ Light | 4.5 | PASS |
| `fg-tertiary` **naive** (`neutral-600` `#525863`) | `#525863` | **3.83:1** | `bg-app` @ Light | 4.5 | **FAIL** — also 4.26:1 on `bg-panel` @ Light. See finding 8 |
| `fg-tertiary` **corrected** | `#474D58` | 4.55:1 | `bg-app` @ Light | 4.5 | PASS (fix) |
| `accent` **before** (`cyan-700`), as component | `#009FB6` | **1.70:1** | `bg-app` @ Light | 3.0 | **FAIL** — 1.88 on `bg-panel`, 2.09 on `bg-panel-header`, 2.37 on `bg-control` @ Light, 2.50 on `bg-app` @ Lightest. See finding 9 |
| `accent` **after** (`cyan-800`), as component | `#007183` | 3.05:1 | `bg-app` @ Light | 3.0 | PASS (fix) — margin is **1.7%**; treat as a hard gate, not headroom |
| `accent-text` **before** (`cyan-800`), as text | `#007183` | **3.05:1** | `bg-app` @ Light | 4.5 | **FAIL** |
| `accent-text` **after** (`cyan-900`), as text | `#004855` | 5.47:1 | `bg-app` @ Light | 4.5 | PASS (fix) |
| `focus-ring` **before** (= `accent`, `cyan-700`) | `#009FB6` | **1.70:1** | `bg-app` @ Light | 3.0 | **FAIL** — keyboard-accessibility defect. See finding 9 |
| `focus-ring` **after** (`cyan-900`) | `#004855` | 5.47:1 | `bg-app` @ Light | 3.0 | PASS (fix) |
| `accent-hover` **before** (`cyan-600`) | `#00CAE3` | **1.07:1** | `bg-app` @ Light | 3.0 | **FAIL** — a light-theme hover that *lightened*, carried over from the dark ladder |
| `accent-hover` **after** (`cyan-900`) | `#004855` | 5.47:1 | `bg-app` @ Light | 3.0 | PASS (fix) |
| `accent-pressed` **before** (`cyan-800`) | `#007183` | 3.05:1 | `bg-app` @ Light | 3.0 | pass, but see finding 7 for its `fg-inverse` failure |
| `accent-pressed` **after** (`cyan-950`) | `#002830` | 8.36:1 | `bg-app` @ Light | 3.0 | PASS |
| `accent-secondary` **before** (`violet-600`) | `#7A53D1` | **2.82:1** | `bg-app` @ Light | 3.0 | **FAIL** |
| `accent-secondary` **after** (`violet-700`) | `#603AAE` | 4.15:1 | `bg-app` @ Light | 3.0 | PASS (fix) — component-only; it does **not** clear 4.5, and `accent-secondary` has no text role (§2.3) |
| `accent-secondary-hover` **before** (`violet-500`) | `#906FE7` | **2.00:1** | `bg-app` @ Light | 3.0 | **FAIL** |
| `accent-secondary-hover` **after** (`violet-800`) | `#442382` | 6.22:1 | `bg-app` @ Light | 3.0 | PASS (fix) |
| `accent-secondary-pressed` **before** (`violet-700`) | `#603AAE` | 4.15:1 | `bg-app` @ Light | 3.0 | pass, but see finding 7 |
| `accent-secondary-pressed` **after** (`violet-900`) | `#2E165B` | 8.14:1 | `bg-app` @ Light | 3.0 | PASS |
| `success` **before** (`#008135`), as text | `#008135` | **2.68:1** | `bg-app` @ Light | 4.5 | **FAIL** — passes only on `bg-raised` @ Light (4.82). See finding 10 |
| `success` **after** | `#005822` | 4.65:1 | `bg-app` @ Light | 4.5 | PASS (fix) |
| `warning` **before** (`#A15200`), as text | `#A15200` | **3.02:1** | `bg-app` @ Light | 4.5 | **FAIL** |
| `warning` **after** | `#773B00` | 4.67:1 | `bg-app` @ Light | 4.5 | PASS (fix) |
| `danger` **before** (`#C21725`), as text | `#C21725` | **3.27:1** | `bg-app` @ Light | 4.5 | **FAIL** |
| `danger` **after** | `#980F1B` | 4.65:1 | `bg-app` @ Light | 4.5 | PASS (fix) |
| `info` **before** (`#0073B2`), as text | `#0073B2` | **2.75:1** | `bg-app` @ Light | 4.5 | **FAIL** |
| `info` **after** | `#004F7D` | 4.66:1 | `bg-app` @ Light | 4.5 | PASS (fix) |
| `border-subtle` / `border-default` (`neutral-200`) `[INFERRED]` on `bg-app` @ Light | `#C4C7CD` | 1.10:1 | — | *n/a* | **Exempt.** Purely decorative dividers; WCAG 1.4.11 does not apply. Recorded so nobody "fixes" it |
| `border-strong` (`neutral-600`) `[INFERRED]` on `bg-app` @ Light | `#525863` | 3.83:1 | — | 3.0 | PASS — this one *is* a meaningful boundary and is held to 3:1 |

The two border rows are marked `[INFERRED]`: this document has never stated light-family border values, and the ones audited above are the ones `mockup/psyclone-components.html` had to infer to render at all. They need the same treatment as `border-default`'s definition gap — OQ-12-16.

**Light theme — text on solid fills, both themes' rule side by side.** This is where finding 3's blanket "always `fg-inverse` = near-black" rule breaks:

| Fill (light theme, corrected stop) | near-black `#1A1D21` | white `#FFFFFF` |
|---|---|---|
| `accent` `cyan-800` `#007183` | 2.97:1 **FAIL** | 5.69:1 PASS |
| `accent-hover` `cyan-900` `#004855` | 1.66:1 **FAIL** | 10.20:1 PASS |
| `accent-pressed` `cyan-950` `#002830` | 1.08:1 **FAIL** | 15.60:1 PASS |
| `accent-secondary` `violet-700` `#603AAE` | 2.19:1 **FAIL** | 7.74:1 PASS |
| `accent-secondary-hover` `violet-800` `#442382` | 1.46:1 **FAIL** | 11.61:1 PASS |
| `accent-secondary-pressed` `violet-900` `#2E165B` | 1.11:1 **FAIL** | 15.20:1 PASS |
| `success` `#005822` | 1.95:1 **FAIL** | 8.68:1 PASS |
| `warning` `#773B00` | 1.94:1 **FAIL** | 8.71:1 PASS |
| `danger` `#980F1B` | 1.95:1 **FAIL** | 8.68:1 PASS |
| `info` `#004F7D` | 1.94:1 **FAIL** | 8.70:1 PASS |

**Findings and fixes, summarized (6 failures in the original dark-theme-only pass; 4 further classes found by the two-theme × four-rung re-run; 1 more found by the per-rung status table that re-run produced):**

1. **`fg-tertiary` failed on `bg-panel`, the single most common surface in the app (4.48:1).** Fixed by giving `fg-tertiary` its own value (`#8E949E`, lightened +0.035 L in OKLCH from the naive `neutral-400`) instead of aliasing it directly to the primitive. The unmodified `neutral-400` primitive is kept for non-text uses (icon fills, `border-strong`) where the looser 3:1 threshold applies.
2. **`fg-secondary` and the corrected `fg-tertiary` both fail on `bg-control-hover` and `bg-raised`** (the two lightest chrome surfaces). This is a structural ceiling, not a color-picking mistake: pushing either token light enough to pass would make it visually indistinguishable from `fg-primary`, defeating the point of having three text weights. **Fix is a usage rule, not a hex change:** `fg-secondary`/`fg-tertiary` are valid on `bg-app`, `bg-panel`, `bg-panel-header`, and `bg-control` only. Any text drawn on `bg-control-hover` or `bg-raised` uses `fg-primary` regardless of its semantic weight — which in practice is nearly always true anyway (hover and popover text is usually the emphasized case).
   **Scope correction from the four-rung re-run: this restriction is *dark-family only*, and applying it to the light family would be a mistake.** The elevation ladder moves toward white at higher elevation in both themes; for *light* text that erodes contrast, but for the light family's *dark* text it increases it. Measured: light `fg-secondary` (`neutral-700`) worst case over all twelve light surfaces is **5.59:1** and light `fg-tertiary` (`#474D58`) is **4.55:1**, both on `bg-app` — the *least* elevated surface. In the light family, `bg-control-hover` and `bg-raised` are the *easiest* surfaces, not the hardest, and the full text ladder is available on all of them.
3. **Naive white text on any solid accent or status fill fails badly** (ratios 1.5–2.9:1) **in the dark theme.** This is the same root cause as the pure-black finding below: every accent and status hue in this system was tuned to be *light* so it glows against near-black chrome, which means it is too light for white text and needs near-black text instead. **Fix:** in the **dark** theme `fg-inverse` is near-black (`#1A1D21`), not white, and every solid-fill component (button, chip, toast, badge) pairs with `fg-inverse`. This is stated once as a rule so no component individually rediscovers it. **The rule was verified for the dark theme only and does not carry to the light theme — see finding 7, which is what "verify per theme" costs when you skip it.**
4. **`accent` (`cyan-500`) and `accent-secondary` (`violet-400`) both fail outright on light backgrounds** (1.53:1, 2.72:1) — the same values cannot serve both themes. **Fix:** the light theme uses darker stops from the same ramps rather than a parallel color scheme — see §3. **The *choice of stop* was wrong and is corrected by finding 9: each moves one further ramp step darker** (`cyan-700`→`cyan-800` component, `cyan-800`→`cyan-900` text, `violet-600`→`violet-700`), because these were also picked against pure white. The structural conclusion — same ramps, darker stops, not a second palette — stands.
5. **`success-700` fails on white** (4.46:1, a near-miss). **Fix:** darkened to `#008135` (5.01:1), same hue family.
6. **`warning-700` fails on white** (4.06:1). **Fix:** darkened/re-saturated to `#A15200` (5.64:1), still reads unambiguously as amber/orange.

*Findings 7–10 were found by the two-theme × four-rung re-run described in §2.4.0; finding 11 was found by §2.4.1's per-rung status table, which that re-run's OQ-12-14 ruling produced. Findings 1–6 above are unchanged and still correct; they were simply not the whole audit.*

7. **In the light theme, `fg-inverse` cannot be near-black, and finding 3's blanket rule is false there.** Near-black `#1A1D21` on the light-theme solid fills measures **`accent-secondary` 3.21:1, `accent-secondary-pressed` 2.19:1, `accent-pressed` 2.97:1**, and on the four status fills **success 3.38, warning 3.00, danger 2.77, info 3.30:1** — all against a 4.5:1 requirement. Finding 3 verified its rule against the dark theme's *light* fills and generalized it; the light theme's fills are *dark*, so the rule inverts. **This is not fixable by re-picking the fills**, and the arithmetic says so exactly: for near-black `#1A1D21` (L = 0.01208) to clear 4.5:1 *on* a fill, the fill needs L ≥ **0.22937**; for that same fill to clear 4.5:1 as text *on* `bg-app` at the Light rung (L = 0.51252) it needs L ≤ **0.07500**. No value satisfies both, so a light-family token cannot simultaneously be a near-black-text fill and legible chrome ink.
   **Fix:** `fg-inverse` becomes **theme-dependent** — `#1A1D21` (`neutral-900`) in the dark theme, **`#FFFFFF` (`neutral-0`) in the light theme** — and the light-theme accent/status stops move darker so white clears 4.5:1 on every one of them (5.69–15.60:1; table above). The generalizable rule replacing finding 3's constant: **on-fill text is the opposite pole from the fill, and which pole that is depends on the theme, so it is verified per theme.**
8. **`fg-tertiary` fails in the light family too — the identical bug as finding 1, one brightness rung over.** The naive light-family choice (`neutral-600`, one ramp step lighter than `fg-secondary`) measures **3.83:1 on `bg-app`** and **4.26:1 on `bg-panel`** at the **Light** rung. Finding 1 fixed exactly this shape of defect in the dark family and the same check was never run for the light one. **Fix:** the same technique — an OKLCH lightness offset from the naive stop — to **`#474D58`**, which clears 4.5:1 on all twelve light surfaces (worst 4.55:1 on `bg-app` @ Light). `[INFERRED]`, and it wants the same design sign-off finding 1 got (OQ-12-04).
9. **`accent` (`cyan-700`) fails the mandatory 3:1 focus-ring minimum against the chrome the state matrix actually puts focus rings on. This is a keyboard-accessibility defect, not a cosmetic one.** §7 makes `:focus-visible` mandatory on every interactive primitive and requires each ring to clear 3:1 against the surface it sits on; §7's matrix puts rings on panel headers, list rows, tabs, popovers and menus — not only on `bg-control`. Measured: **`bg-app` 1.70:1, `bg-panel` 1.88:1, `bg-panel-header` 2.09:1** at the Light rung, **2.50:1 / 2.74:1** on `bg-app` / `bg-panel` at Lightest, and **2.37:1 even on `bg-control`** at the Light rung — the very pairing §2.4 believed it had audited. It had not: it checked `cyan-700` against **pure white**, which is the `bg-control` of the *Lightest* rung only. A keyboard-only user on the Light rung has no visible focus indicator on most of the application chrome.
   **Fix, in two parts.**
   **(a) A dedicated `focus-ring` token that is not `accent`.** Dark theme `focus-ring` = `cyan-500` `#00E6FF` (worst 5.67:1, on `bg-raised` @ Dark) — the same value as `accent`, but now a separate token so the two themes can diverge. Light theme `focus-ring` = **`cyan-900` `#004855`** (worst **5.47:1**, on `bg-app` @ Light). `cyan-800` also technically clears at 3.05:1, and is rejected: a 1.7% margin on a mandatory accessibility requirement is not a margin, and any future tweak to §3.1's Light anchor silently breaks it.
   **(b) The rule, stated once so no component re-derives it: the focus ring's contrast is validated against *every* surface it can appear on — every surface in §2.4.0's table, in both themes, at every rung, plus `accent-subtle-bg` and `accent-secondary-subtle-bg` where an inset ring lands on a selected row — never against one representative surface.** A ring that passes on one surface and fails on another is a failed ring; the audit takes the minimum, not the example.
   The same re-run also corrected the rest of the light accent ladder, which had the same cause: `accent` `cyan-700`→**`cyan-800`** (1.70 → 3.05:1 as a component), a new `accent-text` role at **`cyan-900`** (3.05 → 5.47:1 as text, since `accent` at `cyan-800` clears 3:1 but not 4.5:1), `accent-hover` `cyan-600`→**`cyan-900`** (1.07 → 5.47:1 — the old value *lightened* on hover, a dark-theme direction carried into a light theme), `accent-pressed` `cyan-800`→**`cyan-950`**, and on the secondary ramp `accent-secondary` `violet-600`→**`violet-700`** (2.82 → 4.15:1), `accent-secondary-hover` `violet-500`→**`violet-800`** (2.00 → 6.22:1), `accent-secondary-pressed` `violet-700`→**`violet-900`**.
10. **The light-theme status colours fail as text on light chrome** — measured on `bg-app` @ Light: **success 2.68:1, warning 3.02:1, danger 3.27:1, info 2.75:1** against 4.5. Findings 5–6 corrected these tokens once, against white; `success-700` in fact clears 4.5:1 on exactly one of the twelve light surfaces (`bg-raised` @ Light, 4.82:1). A usage-scope restriction in the style of finding 2 was considered and rejected — restricting status text to `bg-raised` excludes the panels and the status bar, which is where status text lives.
   **Fix:** darken each in-family, by uniform scaling in **linear-light** space (which preserves chromaticity exactly, so the hue and saturation ratio are untouched and only lightness moves): `success` `#008135`→**`#005822`** (2.68 → 4.65:1), `warning` `#A15200`→**`#773B00`** (3.02 → 4.67:1), `danger` `#C21725`→**`#980F1B`** (3.27 → 4.65:1), `info` `#0073B2`→**`#004F7D`** (2.75 → 4.66:1). One value per status still serves both roles on the light rungs: as fill with white text they measure 8.68–8.71:1.
   **Ruled 2026-08-06 (OQ-12-14 resolved): these are the right *values* but they were the wrong *mechanism*.** They were originally written as "the light-theme status value", i.e. one value per status per theme. That cannot hold: a single value has to serve both `#0F1113`-class and `#BABEC4`-class chrome and stay both accessible and recognisable, and no value does — `#005822` on `bg-app` @ Dark measures 1.00:1 and `#54D581` on `bg-app` @ Light measures 1.00:1. **Status tokens therefore become rung-dependent, exactly as the `fg-*` family already is** (§3.1: text tokens swap wholesale at the Dark→Light boundary). The corrected dark-family values are kept as-is and these darker values are used on the light rungs only. The binding specification is §2.4.1.

11. **`danger` failed in the *dark* family too — on the default rung — and it is the one status token for which no scope exemption is available.** Measured with the old `#FF645F`: **4.20:1 as text on `bg-control` at the Dark rung** against 4.5, and **2.99:1 on `bg-raised` at the Dark rung** against the 3:1 non-text floor. Checking `bg-panel` alone (5.37:1) is what hid it; §2.7 requirement 3's minimum-over-surfaces is what exposed it. Registered as OQ-12-18 by the OQ-12-14 ruling and **resolved here by a value change, not an exemption.**
    **Why finding 2's usage restriction — the lever that saves `info` — cannot save `danger`, in two independent ways.** (a) **It does not reach the failure.** Finding 2 removes only `bg-control-hover` and `bg-raised` from scope; `danger`'s 4.20:1 is on **`bg-control`**, which is *in* scope on every rung, so the restriction leaves the failure exactly where it was. (b) **It is a rule about text, and the `bg-raised` number is not a text failure.** 2.99:1 is below the **non-text** 3:1 threshold of WCAG 2.2 SC 1.4.11, which governs a status dot, a status icon and an error border — none of which finding 2 says anything about, and none of which can be told to "use `fg-primary` instead". A dot has no fallback token. And the judgement behind both: `danger` is the one status a user must never miss, it is the one most likely to land on `bg-raised` (dialogs, toasts, inline validation), and the Dark rung is the **default theme** — so an exemption here would fail most users on the most important status, which is §2.4.0's scope mistake reproduced one level deeper.
    **The fix direction is lighter, not darker** — the dark rungs' surfaces are dark, so contrast rises as the foreground lightens. **Finding 10's uniform linear-light scaling is not directly available here:** `#FF645F`'s red channel is already clipped at linear 1.0, and the scale factor the threshold demands is *k* = 1.0826, which would push R past gamut and change chromaticity. §2.2 publishes no red ramp to step along either. The in-family equivalent for a channel-clipped colour is the minimum linear-light **tint toward the D65 white point** (`c + t·(1−c)` on each linear channel): it moves the colour along the straight line to white in CIE *xy*, which preserves the **dominant wavelength exactly** — hue is untouched and only purity and lightness move. That is the same "only lightness moves" guarantee finding 10 bought with uniform scaling, obtained the only way a clipped channel allows.
    **The minimum tint is *t* = 0.0375** (exact linear target L = 0.337790, the L that gives 4.5:1 on `bg-control` @ Dark). Its 8-bit quantization `#FF6F6B` measures **4.4897** — *below* threshold, the same quantization shortfall finding 10 hit on `warning` and `danger` and answered by stepping one further. Stepping to finding 10's own accepted margin band — all four light-family values sit at 3.3–3.7% over threshold — gives **_t_ = 0.0575, `danger-500` = `#FF7571`**, at 3.60% over. **Fix: `danger` (dark family) `#FF645F` → `#FF7571`.**

    | Surface, Dark rung | `#FF645F` | `#FF7571` | Req. |
    |---|---:|---:|---:|
    | `bg-control` (worst in scope) | **4.20:1 FAIL** | **4.66:1 PASS** | 4.5 |
    | `bg-raised` (worst of all six) | **2.99:1 FAIL** | **3.31:1 PASS** | 3.0 |
    | `bg-app` / `bg-panel` / `bg-panel-header` | 5.83 / 5.37 / 4.84 | 6.47 / 5.96 / 5.38 | 4.5 |
    | `bg-control-hover` | 3.60 | 3.99 | 3.0 |
    | on its own fill, `fg-inverse` `#1A1D21` | 5.83:1 | 6.47:1 | 4.5 |

    At the **Darkest** rung the same value measures 5.94:1 in scope and 4.42:1 unrestricted (was 5.35 / 3.98), so both rungs clear 4.5:1 on all four in-scope surfaces and 3:1 on all six. **Hue cost, stated:** OKLCH moves L 0.701 → 0.726, C 0.190 → 0.169, H 25.11° → 23.87°; CIE *xy* moves (0.51249, 0.33412) → (0.47943, 0.33343), collinear with D65 to within rounding. The result reads as a **coral/salmon red rather than a pure red — this is expected and is standard practice in dark UIs**, and it is the same trade `#FF645F` had already made in the same direction. The light family is untouched (`#980F1B` stands).
    **`success`, `warning` and `info` were checked against the identical test and need no change — this is a measured result, not an exemption granted to spare them.** On `bg-raised` @ Dark, the unrestricted worst surface: `success` **4.62:1** and `warning` **4.80:1** clear 4.5 outright, with no scope rule needed at all; `info` measures **4.42:1**, which is short of 4.5 as text but is *out of scope* for status text on the dark rungs under finding 2 (in scope it is 6.22:1) **and** clears the 3:1 non-text floor for a dot or icon with 47% margin. So finding 2's restriction is the honest answer for `info` and only `info`, and the reason `danger` could not borrow it is (a) and (b) above: `danger`'s failure was on an in-scope surface, and its `bg-raised` number was below the non-text floor the restriction does not govern. Raising `danger` far enough to clear 4.5:1 on `bg-raised` too would take it to `#FFA2A0` — a visibly pink chip — and is not required by any current rule; whether the dark ladder's hover/raised deltas should be softened to free the full text ladder is already tracked as OQ-12-05 and is not reopened here.

`border-strong` failing on `bg-raised` (2.49:1) is **noted but not "fixed"**: `border-strong` is reserved for meaningful boundaries on resting chrome (inputs, panels); on `bg-raised` surfaces, elevation is communicated by the surface-lightness step itself (§5) plus focus rings where interaction state matters, not by a generic strong border — so this pairing is out of scope rather than broken.

**`border-subtle` and `border-default` measure far below 3:1 in both themes (1.10:1 on `bg-app` @ Light, 1.34:1 @ Lightest) and this is correct, not a finding.** WCAG 2.2 SC 1.4.11 applies to visual information *required to identify a component or its state*; a purely decorative divider is explicitly exempt, and pushing these tokens to 3:1 would convert every hairline in the application into a visible rule. They are annotated **exempt** in the audit table and the executable runner in §2.7 asserts the exemption rather than the ratio, so nobody "fixes" them later.

### 2.4.1 Status tokens are rung-dependent — the binding table

Settled by the 2026-08-06 architect ruling on **OQ-12-14**. `success` / `warning` / `danger` / `info` are **not** one value each with a theme-independent meaning; they resolve per brightness rung, like `fg-primary` and `fg-inverse` do. Every ratio below was computed, not estimated, with the same script and formula as the rest of §2.4.

**Text ratios are the minimum over that rung's own six surfaces from §2.4.0's table**, per §2.7 requirement 3. On the **dark** rungs, finding 2's usage rule applies to status text as it does to `fg-secondary`/`fg-tertiary` — non-primary-weight text on `bg-control-hover` and `bg-raised` is out of scope there — so the dark rows report two numbers: the worst over the four in-scope surfaces, and the unrestricted worst. On the **light** rungs finding 2's restriction does not apply (finding 2's scope correction: the light ladder *raises* contrast for dark text), so one number governs.

| Rung | Token | Value | Worst as text, in scope | Worst as text, all six | On its own fill, with that rung's `fg-inverse` |
|---|---|---|---:|---:|---:|
| Darkest | `success` | `#54D581` | **8.29:1** `bg-control` | 6.17:1 `bg-raised` | 9.03:1 (`#1A1D21`) |
| Darkest | `warning` | `#FFB225` | **8.61:1** `bg-control` | 6.41:1 `bg-raised` | 9.38:1 (`#1A1D21`) |
| Darkest | `danger` | `#FF7571` | **5.94:1** `bg-control` | 4.42:1 `bg-raised` | 6.47:1 (`#1A1D21`) |
| Darkest | `info` | `#55C4FE` | **7.92:1** `bg-control` | 5.90:1 `bg-raised` | 8.63:1 (`#1A1D21`) |
| **Dark** | `success` | `#54D581` | **6.51:1** `bg-control` | 4.62:1 `bg-raised` | 9.03:1 (`#1A1D21`) |
| **Dark** | `warning` | `#FFB225` | **6.76:1** `bg-control` | 4.80:1 `bg-raised` | 9.38:1 (`#1A1D21`) |
| **Dark** | `danger` | `#FF7571` | **4.66:1** `bg-control` | 3.31:1 `bg-raised` | 6.47:1 (`#1A1D21`) |
| **Dark** | `info` | `#55C4FE` | **6.22:1** `bg-control` | 4.42:1 `bg-raised` | 8.63:1 (`#1A1D21`) |
| **Light** | `success` | `#005822` | **4.65:1** `bg-app` | 4.65:1 `bg-app` | 8.68:1 (`#FFFFFF`) |
| **Light** | `warning` | `#773B00` | **4.67:1** `bg-app` | 4.67:1 `bg-app` | 8.71:1 (`#FFFFFF`) |
| **Light** | `danger` | `#980F1B` | **4.65:1** `bg-app` | 4.65:1 `bg-app` | 8.68:1 (`#FFFFFF`) |
| **Light** | `info` | `#004F7D` | **4.66:1** `bg-app` | 4.66:1 `bg-app` | 8.70:1 (`#FFFFFF`) |
| Lightest | `success` | `#005822` | **6.87:1** `bg-app` | 6.87:1 `bg-app` | 8.68:1 (`#FFFFFF`) |
| Lightest | `warning` | `#773B00` | **6.89:1** `bg-app` | 6.89:1 `bg-app` | 8.71:1 (`#FFFFFF`) |
| Lightest | `danger` | `#980F1B` | **6.87:1** `bg-app` | 6.87:1 `bg-app` | 8.68:1 (`#FFFFFF`) |
| Lightest | `info` | `#004F7D` | **6.88:1** `bg-app` | 6.88:1 `bg-app` | 8.70:1 (`#FFFFFF`) |

**Every cell above clears its requirement: 4.5:1 as text on all four in-scope surfaces of its rung, and 3:1 on all six.** At the **Darkest** rung every status token clears 4.5:1 on all four in-scope surfaces and only `danger` drops below it unrestricted (4.42:1 on `bg-raised`, which finding 2's rule already excludes, and which is comfortably over the 3:1 non-text floor). The Dark rung is the binding one for the dark family, as expected: its surface ladder sits higher — `danger` at 4.66:1 and `info` at 6.22:1 are the two tightest cells in the table.

**Why a flat, non-rung value is impossible, in numbers.** The dark-family values on the *Light* rung's surfaces measure **1.00 / 1.04 / 1.40 / 1.05 :1** (success / warning / danger / info — `danger` was 1.55 before finding 11 lightened it, so the argument only got stronger) and the light-family values on the *Dark* rung's surfaces measure **1.00 / 1.01 / 1.00 / 1.00 :1**. There is no "compromise" hue in between that is both accessible on `#0F1113` and accessible on `#BABEC4` while still reading as its own status colour; this is the same structural argument finding 7 made for `fg-inverse`, one token family over.

**The two rungs of a family currently share one value, and that is a fact about today's values, not a rule.** The mechanism is per-rung; `contrast-check.ts` (§2.7) enumerates all four rungs regardless, so a future divergence — e.g. lightening the light-family statuses at the Lightest rung, where they have 2.2 ratio points of unused headroom and read less muted — is a value change inside an existing mechanism rather than a re-architecture.

> **The residual this table opened is closed: OQ-12-18 is resolved by correcting the value, with no exemption.** The old dark-family `danger` `#FF645F` measured **4.20:1** as text on `bg-control` at the Dark rung — the **default** rung — against 4.5, and **2.99:1** on `bg-raised` @ Dark, below even the 3:1 non-text floor a status dot or icon needs. It was invisible while the audit checked status text on `bg-panel` only (5.37:1, which is why the earlier table read "all PASS"); §2.7 requirement 3's minimum-over-surfaces is what exposed it. **Ruled 2026-08-06: `danger-500` (dark family) becomes `#FF7571` — 4.66:1 and 3.31:1 on those same two surfaces — and `contrast-check.ts` carries no exemption for it.** The derivation, the reason finding 2's usage restriction could not be borrowed here (it does not reach an *in-scope* surface, and a status dot is a non-text component it does not govern), and the measured confirmation that `success` / `warning` / `info` need no equivalent change are **finding 11** in §2.4.

> **`danger` is deliberately the one status held to the stricter bar.** An exemption for it would have been the §2.4.0 scope mistake one level deeper: `danger`/error is the status a user must never miss, it is the one most likely to appear on `bg-raised` (dialogs, toasts, inline validation), and the Dark rung is the default theme — so the failure would have landed on the most important status, on the most consequential surface, for most users.

### 2.5 The pure-black problem

Read literally, the mockup pairs **Pure Black** panels with **Electric Cyan** glow at ~13.8:1 contrast (computed above). That number *passes* WCAG comfortably — the problem is not accessibility-minimum, it is the opposite: **it is too much contrast for sustained work**, and this is a correction to the mockup, not a rejection of it.

Two concrete costs, stated plainly:

- **Halation and eye strain over an 8-hour session.** A saturated, bright color directly against absolute black is the same pairing that causes halation/blooming artifacts on OLED and produces visible "smearing" for users with astigmatism — a maximum-contrast edge is exactly where that artifact is worst. A photo editor's chrome is looked at for hours at a time; a marketing hero shot is looked at for seconds. What reads as dramatic in the render becomes fatiguing in the product. This is the board's own **Focus** and **Clarity** principles working against each other if pure black is taken literally: maximum edge contrast draws the eye to the chrome, not to the image, which is the opposite of focus.
- **It fights the corrected-elsewhere accent design.** §2.4 already establishes that `accent` reads better dressed down slightly (via `bg-panel`'s charcoal-family surfaces) than dialed to the theoretical maximum.

**Recommendation:** `bg-canvas-void` (`#000000`) is retained but its use is restricted to the canvas letterbox and the transparency-checkerboard void — the small area genuinely representing "nothing," where true black is correct and expected (matching every reference tool: Photoshop, Lightroom, Affinity all use true black only for that specific role). All general chrome — panels, headers, controls, the title bar — uses the charcoal-family surfaces (`bg-app` `#1A1D21` and lighter) from §2.3. `accent` on `bg-app` still measures a strong 11.08:1 — comfortably legible, materially gentler than 13.76:1, and it is what the corrected token table in §2.3 already specifies as the default, so no component has to special-case this.

### 2.6 The canvas-neutrality rule

A saturated, cyan-tinted UI biases the user's color judgement of the image being edited — this is why every reference tool in this product category (Photoshop, Lightroom, Capture One) defaults to a desaturated, neutral gray chrome immediately around the canvas, never a brand hue. This is the board's own **Balance** principle: balance between the editor's identity and the editor's honesty about the pixels it is showing you.

**Rule, binding on every surface adjacent to the canvas viewport:** chrome touching or surrounding the canvas (the viewport background, rulers, the immediate panel edges) must be neutral and desaturated — drawn from the `neutral-*` ramp only. `accent` and `accent-secondary` are permitted for **focus rings, selection handles, active-tool indication, and small interactive elements** near the canvas, but never as a large flat field adjacent to it (e.g. never as the canvas-surround fill, never as a panel background bordering the viewport).

**Canvas surround must be user-selectable**, matching the standard in this product class: a preference offering **Black / Dark Gray / Mid Gray / Light Gray / Custom**, defaulting to Dark Gray (`bg-panel`, `#212429` — one step off `bg-app`, keeping the viewport visually distinct from the chrome without resorting to the pure-black default this section argues against). This preference is orthogonal to the light/dark UI theme (§3) — a user editing high-key images in the Light UI theme may still want a dark surround for judging exposure, exactly as Lightroom allows.

### 2.7 The contrast audit is executable and runs in CI — the table above is a report, not the source of truth

**§2.4 is a snapshot of a computation, and a snapshot drifts from the tokens the moment anyone edits one.** That is not hypothetical: §2.4's own light-theme rows were correct arithmetic about the wrong surfaces for as long as they were only prose, and nothing in the repository could have told anyone. A static table cannot fail a build.

**Rule: `tools/tokens/contrast-check.ts` (§10.1) is the audit. It is a test, it is wired into `pnpm test`, and it is a blocking CI check.** The markdown table in §2.4 is generated *from* it and is regenerated whenever it changes; if the two disagree, the runner is right and §2.4 is stale.

What the runner must do, stated as requirements because they are what makes it catch the class of bug §2.4.0 describes:

1. **Enumerate, do not enumerate-by-hand.** It walks the resolved token set for **every `(theme, brightness)` combination** in §2.4.0's table and every semantic token in it — not a hand-written list of pairs. A hand-written pair list is exactly how the light theme ended up audited against one surface. Adding a token or a rung must extend the matrix automatically.
2. **Check every token in every *role* it can occupy**, since the threshold is role-dependent: text (4.5:1), large text and non-text components (3:1), on-fill text (4.5:1 against the fill), focus ring (3:1 against every surface it can land on). A token with two roles — `accent` as component and `accent-text` as text — is two checks, not one.
3. **Take the minimum over surfaces, never an example surface.** A ring or a label that passes on `bg-raised` and fails on `bg-app` is a failure. The runner reports the worst pairing and names it.
4. **Assert exemptions explicitly.** `border-subtle`, `border-default` and `fg-disabled` are WCAG-exempt (§2.4); they are declared exempt in the runner with the SC that exempts them, so an exemption is a reviewed decision in source rather than an absence of a test.
5. **Fail the build, do not warn.** Thin margins are real failures waiting to happen: `accent` as a light-theme component clears its 3:1 requirement at 3.05:1 (computed 3.0490:1 — a **1.6%** margin). A warn-only gate on a margin that thin is a gate that will be ignored. **That value was accepted by the 2026-08-06 ruling on OQ-12-15, and this requirement is the mitigation it was accepted on: the gate must be blocking before `packages/tokens` ships, not after.** A `packages/tokens` release with a non-blocking `contrast-check.ts` reopens OQ-12-15.
6. **Read the same values the browser reads.** The runner consumes `packages/tokens` (the TypeScript source of truth, §3.2), which is what generates `tokens.generated.css`; it must never carry its own copy of a hex.

**The working prototype exists.** `mockup/psyclone-components.html` implements exactly this at runtime: it reads the *resolved* CSS custom properties via `getComputedStyle`, computes WCAG relative luminance and the contrast ratio with this document's own formula, and re-renders its whole matrix on every theme/brightness switch — never a hardcoded mirror of the token values. Findings 7–10 above are its output, not a manual review's. It is the reference implementation `contrast-check.ts` should be ported from, and its `data-live-contrast="<fg>|<bg>|<threshold>"` attribute is a useful pattern to keep: it lets prose in a document assert a ratio that is recomputed rather than transcribed.

This is `02` §12.5's existing requirement — *"enforced by a build-time token test across all theme/brightness combinations"* — restated with the scope made explicit, because "all combinations" was already written down and the first audit still only ran one.

---

## 3. Theme structure

### 3.1 Two themes, four brightness levels

Dark is primary; Light exists for users who prefer it or work in bright rooms. Within each, `02` §12.2 specifies a **four-level brightness ladder** (Darkest / Dark / Light / Lightest) matching Photoshop's own UI-brightness preference, generated — not hand-authored — from one anchor value per level via fixed OKLCH lightness offsets, the same mechanism `02` already commits to. This document supplies the anchor values and the offset table `02` assumes exists:

| Level | `bg-app` anchor (OKLCH L) | `bg-app` hex | Text ladder |
|---|---|---|---|
| Darkest | 0.16 | `#0B0D11` | dark-family (light text) |
| **Dark (default)** | 0.229 | `#1A1D21` — **exact mockup value** | dark-family |
| Light | 0.80 | `#BABEC4` | light-family (dark text) |
| Lightest | 0.92 | `#E1E5EB` | light-family |

**`#BABEC4` is the binding surface for the entire light family** (relative luminance 0.51252 — a mid-gray, not a near-white), and every light-theme token in §2.3/§2.4 is validated against it, not against white.

**Settled 2026-08-06 — OQ-12-13 is resolved in favour of this table.** §10.1's `lightTheme` snippet used to say `neutral-100` `#E3E5E7` (luminance 0.78139); **that snippet was the bug and is now corrected to `#BABEC4`.** Three reasons, in order of weight:

1. **A mid-gray chrome is correct for this product class specifically.** Photoshop's four UI brightness levels top out at roughly `#B8B8B8` — near-identical to `#BABEC4` — and they do so deliberately: chrome adjacent to the canvas must be neutral *and mid-valued* or it biases the user's judgement of the image's tones. A near-white `#E3E5E7` chrome is a general-purpose-app choice imported into an image editor, which is exactly the mistake §2.6's canvas-neutrality rule already warns against.
2. **§3.1 is the fully-specified generative mechanism**; §10.1's snippet was an illustration of the pipeline's *shape*, never a second source of truth for values.
3. It is the only reading under which this section's own "at the Lightest level this clamps `bg-control`/`-control-hover`/`-raised` to pure white" sentence is literally true when the OKLCH offsets are computed.

**Every downstream corrected hex therefore stands unchanged.** Findings 8–10's values were computed against `#BABEC4` from the start, and re-verified after the ruling: `fg-tertiary` `#474D58` 4.55:1 · `accent` `cyan-800` 3.05:1 (component) · `accent-text`/`focus-ring`/`accent-hover` `cyan-900` 5.47:1 · `accent-pressed` `cyan-950` 8.36:1 · `accent-secondary` `violet-700` 4.15:1 · `-hover` `violet-800` 6.22:1 · `-pressed` `violet-900` 8.14:1 · the four light-family status values in §2.4's rung table — all worst-case on `bg-app` @ Light. Nothing in §2.4 needs recomputing.

Fixed offsets applied to every level's `bg-app` anchor to derive its full surface ladder (identical deltas at every level — this is what makes the ladder a *formula*, not four independent palettes): `bg-panel` +0.030 L, `bg-panel-header` +0.061 L, `bg-control` +0.101 L, `bg-control-hover` +0.141 L, `bg-raised` +0.186 L, clamped to `[0,1]`. At the Lightest level this clamps `bg-control`/`bg-control-hover`/`bg-raised` to pure white — an expected, honest consequence (elevation there must lean on borders, §5, since fill-lightness has run out of room), not a bug. **Text tokens swap wholesale at the Dark→Light boundary** (i.e. at Light and Lightest, `fg-primary` becomes `neutral-900`, not a lightened variant of the dark-family text) — this is the mechanism `02` §12.2 names but does not itself define; it is defined here.

### 3.2 Naming convention and mechanism

Continuing `02` §12.1's existing convention rather than inventing a parallel one: CSS custom properties on `:root`, namespaced `--bg-*` / `--fg-*` / `--border-*` / `--accent*` / status names, switched by a `data-theme` attribute (`data-theme="dark"` / `"light"`) plus a `data-brightness` attribute (`"darkest"|"dark"|"light"|"lightest"`) on the same root element. **`02` §12.1's table of literal hex values is superseded by §2.3 and §3.1 of this document** — same variable names, same mechanism, corrected values.

**Source-of-truth file format:** a TypeScript module is authoritative; CSS is a generated build artifact, following the same pattern the Spine already uses for protocol types and shaders (`pnpm codegen:types`, `pnpm codegen:shaders` — generate-and-commit, never hand-edit the output). See §10 for the concrete file layout.

**Runtime theme swap without a reflow storm.** Because every themed property a component reads is a `var(--token)` reference — never a value computed in JS and written to inline `style` — switching `data-theme`/`data-brightness` on the root triggers exactly one browser style recalculation and one repaint. No layout dimension (width, height, position, font-size) is theme-dependent, only paint properties (`color`, `background`, `border-color`, `box-shadow`) are, so the browser's layout stage is skipped entirely — there is no reflow to storm. Equally important: **no React component re-renders**, because no component state changed; the swap is invisible to the React tree. This is the same discipline `CLAUDE.md` requires of the viewport (`Rule 2`, no whole-store subscriptions) applied to theming — a theme swap must never become an excuse for a top-level context provider that re-renders the tree.

---

## 4. Typography

### 4.1 Typeface

The mockups use a geometric sans with wide tracking on headers (visible in "VISION", "CYCLONE EDIT PRO", section labels like "DARK UI COLOR PALETTE"). **No font file is supplied** — this is a look, not an asset — and bundling a specific geometric sans (e.g. a licensed family resembling Century Gothic / Poppins / Space Grotesk) has real licensing cost and diligence attached, which this document does not resolve; see OQ-12-03. Until that is decided, Psyclone ships on **system-font stacks only**:

| Role | Stack |
|---|---|
| UI (body/controls) | `-apple-system, "Segoe UI Variable", "Segoe UI", "Inter", system-ui, sans-serif` (matches `02` §12.1's existing `--font-ui`) |
| Display/headers (tracked, geometric-leaning fallback) | `"Segoe UI Variable Display", -apple-system, "Inter", system-ui, sans-serif` — no fallback perfectly reproduces the mockup's geometric character; wide letter-spacing (§4.3) does most of the visual work instead of the typeface itself |
| Numeric / monospace (readouts, coordinates) | `"Cascadia Code", "SF Mono", "JetBrains Mono", ui-monospace, monospace` (matches `02`'s `--font-mono`) |

### 4.2 Type scale

An 8-step scale, `rem`-based so it multiplies cleanly with the UI-scale factor in `02` §12.3 (100/125/150/175/200%):

| Token | Size (100% UI scale) | Line height | Weight | Use |
|---|---|---|---|---|
| `type-display` | 20px / 1.25rem | 1.2 | 600 | Splash/about headline only — not in-app chrome |
| `type-heading` | 15px | 1.3 | 600 | Dialog titles, panel-menu section headers |
| `type-label` | 13px | 1.4 | 500 | Panel headers, tab labels, button labels |
| `type-body` | 12px | 1.45 | 400 | Default control/body text — the app's dominant size |
| `type-body-emphasis` | 12px | 1.45 | 600 | Inline emphasis within body text |
| `type-caption` | 11px | 1.4 | 400 | Secondary/tertiary labels, hints, status bar |
| `type-micro` | 10px | 1.35 | 500 | Badges, count chips — the floor, see §4.4 |
| `type-mono` | 12px | 1.4 | 400 | Numeric readouts, Info panel, coordinates |

### 4.3 Letter-spacing and numeric-tabular usage

- **Headers/display text:** `letter-spacing: 0.06em` (matches the mockup's wide tracking), uppercase where the mockup shows it ("PHOTO EDITOR", "FOCUS", "CLARITY"). Body/UI text: `letter-spacing: normal` — wide tracking at 12px body size measurably hurts legibility and is a marketing-surface-only affectation, same category of correction as the icon glow (§6).
- **Numeric-tabular is mandatory for any value field a scrubby slider can drive** (`02` §5.2, §11.1: opacity, flow, size, X/Y/W/H, angle — anything with a `scrubbyNumber` control kind). Use `font-variant-numeric: tabular-nums` (or a monospace numeral stack) so digits do not change width as a value scrubs — a proportional-numeral font shifting the field's width mid-drag while the user's pointer is captured (`02` §11.1: "the pointer is captured and hidden during the drag") is a specific, avoidable jitter bug. This applies to `type-mono` fields always, and to `type-body` fields whenever they render a live-scrubbed numeric value.

### 4.4 Minimum legible sizes across UI scale

`02` §12.3's UI-scale multiplies all logical dimensions via root `font-size` + `rem` — it does not change *relative* type-scale ratios, so the practical question is the floor at 100% scale, since everything above just multiplies up cleanly:

| UI scale | `type-micro` floor | `type-caption` | Notes |
|---|---|---|---|
| 100% | 10px | 11px | The absolute floor; nothing smaller ships anywhere |
| 125% | 12.5px | 13.75px | |
| 150% | 15px | 16.5px | |
| 200% | 20px | 22px | Comfortably above any legibility concern |

No token is defined below `type-micro` (10px @ 100%) — if a design calls for something smaller, that is a sign the control needs more width, not a smaller font.

---

## 5. Spacing, sizing, radius, elevation

### 5.1 Spacing scale

8px base grid with 4px half-steps for the cases 8px is too coarse (icon-to-label gaps, tight badge padding):

`space-0 (0) · space-1 (4) · space-2 (8) · space-3 (12) · space-4 (16) · space-5 (20) · space-6 (24) · space-8 (32) · space-10 (40) · space-12 (48) · space-16 (64) · space-20 (80)` — all px at 100% UI scale, all multiplied by the same UI-scale factor as everything else.

### 5.2 Control heights — density tiers

`02` §2.3/§12.3 already fixes the density values this document must match, not reinvent: **row height 20px (Compact) / 24px (Default) / 28px (Comfortable)**, panel padding 4/6/8px respectively, and this does *not* change font size — only the surrounding box. Extending that to the rest of the control set at Default density:

| Control | Height | Compact | Comfortable |
|---|---|---|---|
| Standard row (list/tree/layer) | 24px | 20px | 28px |
| Text input / dropdown | 24px | 20px | 28px |
| Primary button | 28px | 24px | 32px |
| Icon button (toolbar/panel) | 24×24 hit target | 20×20 | 28×28 |
| Scrubby numeric field | 20px | 18px | 24px |
| Checkbox / radio | 14px box, 24px row | 12px box, 20px row | 16px box, 28px row |
| Toggle switch | 16×28px | 14×24px | 18×32px |

### 5.3 Radius

The mockup carries **two different radius languages that must not be conflated**: the palette board's decorative swatch cards use a large, soft radius (~12–16px, purely a presentation device for the board itself), while the actual application chrome in the UI mockup (panel edges, buttons, the options-bar) reads as tight and small, consistent with a dense professional tool. `02` §12.1 already fixes `--radius-control: 3px` / `--radius-panel: 4px` for exactly this reason, and this document carries those forward unchanged — they are correct and were not part of the color problem. The large soft radius is reserved for marketing/splash surfaces only, the same "reserve it for the surface it belongs to" pattern as the icon glow in §6.

### 5.4 Elevation: border-tint over shadow

On a near-black surface, a drop shadow is dark-on-dark and reads as almost nothing — the mockup itself implicitly agrees, since its panel separation comes from subtle luminance/border steps, not visible shadow. **Rule: in the dark theme, elevation is communicated primarily by a lighter border, backed by the surface-lightness step itself (§3.1's ladder), not by shadow.** In the light theme, shadows work normally (a dark shadow against a light background has real luminance delta) and are used conventionally.

| Level | Dark theme | Light theme |
|---|---|---|
| `e0` flat/inline | no border, no shadow | no border, no shadow |
| `e1` panel (resting) | `border-subtle` 1px | `border-subtle` 1px, no shadow |
| `e2` control/hover | `border-default` 1px (`neutral-600`) | `border-subtle` 1px |
| `e3` raised (popover/menu/tooltip) | `border-strong` 1px + `box-shadow: 0 4px 16px rgba(0,0,0,.35)` (subtle — a hint, not the primary cue) | `border-subtle` 1px + `box-shadow: 0 4px 12px rgba(0,0,0,.15)` |
| `e4` modal / floating window | `border-strong` 1px + `box-shadow: 0 8px 32px rgba(0,0,0,.5)` + `bg-overlay-scrim` behind | `border-default` 1px + `box-shadow: 0 8px 24px rgba(0,0,0,.2)` + scrim |

---

## 6. Iconography — and an honest critique

### 6.1 What the sample sheet shows

A 3×3 sample of neon-glow line icons on pure black:

| Position | Subject |
|---|---|
| Row 1 | Brush · Eraser · Clone/heal source pair (two linked circles) |
| Row 2 | Pen nib · Transform box (8-handle control frame) · Marquee-with-cursor (select) |
| Row 3 | Layer stack · Duplicate layer (stack + plus) · Crop/slash |

This is a genuinely encouraging sign for the project's coherence problem (§1.1): whatever the mockups' IA disagreement, **the icon *subjects* are unambiguously raster-editor tools** — brush, eraser, clone source, pen, transform, marquee select, layers, duplicate, crop — matching `02`'s Photoshop-style tool inventory (§5.1), not a photo-editor's accordion-and-wheel vocabulary. The icon set is evidence the underlying product intent leans toward `02`'s direction even though the rendered UI mockup does not.

### 6.2 The critique

The neon-glow treatment is a marketing/hero aesthetic, and it fails at UI scale for three concrete, non-cosmetic reasons:

1. **The glow smears the silhouette at the sizes that matter.** A toolbar/panel icon renders at 16–20px; an outer glow blur that reads as a nice halo at 512px (sample-sheet size) becomes a soft, indistinct blob at 16–20px, because the blur radius does not scale down with the icon — it eats the silhouette that makes a brush recognizably different from a pencil at a glance.
2. **A glow is a real, repeated compositing cost.** A blurred outer glow is a second composite pass (blur + screen/add blend) per icon. At ~300 icons rendered across toolbar, panel headers, menus, and dropdowns — many visible simultaneously in a single dock — that is not a one-time cost, it is paid on every panel repaint. `SVG` glow effects (`feGaussianBlur`) are also inconsistently accelerated across Chromium's rasterization paths, unlike a flat vector fill.
3. **A single uniform cyan removes the one channel a toolbar actually needs: state.** Active, hover, disabled, and warning states all need to be visually distinct at a glance without reading the label; a monochrome glow spends the icon's only color channel on brand decoration, leaving state expressible only through opacity or an underline, both weaker signals than color.

**Recommendation:** keep the line-art silhouettes and subject matter exactly as drawn — they are good, legible shapes at the geometric level — but for in-UI use, **drop the glow, ship flat monochrome icons that inherit `currentColor`**, and let the surrounding component (button, list row, toolbar slot) drive state color the same way every text label already does (`fg-primary` default, `accent` active, `fg-disabled` disabled, `danger` for a destructive-tool warning state). **Reserve the glow treatment for the splash screen, About box, and marketing surfaces** — exactly where §2.5 and §5.3 already send other "looks great, costs too much in the chrome" mockup elements.

### 6.3 Grid, stroke, and pixel-snapping

| Property | Value |
|---|---|
| Grid sizes | 16px, 20px, 24px — matching `02` §2.3's actual icon sizes (20×20 toolbar icons in a 32×32 hit target; 24×24 icon-rail/status-bar icons) |
| Stroke width | 1.5px at the 24px grid; 1.25px at 20px; 1px at 16px — **not** a single master scaled down uniformly. Each size is its own optically-adjusted master (the way Feather/Lucide/Material Symbols all do it), because a stroke that looks right scaled linearly from 24px reads as too thin at 16px. |
| Optical alignment | Round/curved subjects (the clone-source circles, the layer-stack diamonds) are sized ~2% larger than square/rectangular subjects at the same nominal grid, to compensate for the eye perceiving round shapes as smaller at equal bounding-box size — standard icon-design correction, not a mockup-specific fix. |
| Pixel-snapping | Icons ship as SVG (`02` §12.4: "crisp at any DPR"), so this is not a rasterization concern at arbitrary zoom — but the 1× (100% UI scale, `devicePixelRatio: 1`) case still benefits from stroke paths snapped to the pixel grid (`+0.5` offset on 1px-stroke edges, matching the same device-pixel-center convention `02` §7.1 already uses for marching-ants strokes) so a 1px stroke renders as a crisp single line rather than an anti-aliased 2px smear on non-HiDPI displays. |

### 6.4 Format: per-icon React components, not a sprite

**Decision: generate one React component per icon from a canonical SVG source folder, committed as build output** (`@psyclone/ui/icons/generated/`) — the same generate-and-commit discipline the Spine already applies to protocol types and shaders. Rejected the alternative (a single `<svg>` sprite referenced via `<use href="#icon-x">`) for three reasons specific to ~300 icons in this codebase:

- **Tree-shaking matters here.** Most panels use a small fraction of the icon set; a sprite sheet ships all ~300 regardless of which panel is open, while per-icon components let the bundler drop unused ones per code-split chunk.
- **Compile-time safety.** `icon="IconBursh"` (a typo) is a TypeScript error with components; `href="#icon-bursh"` is a silent, invisible-until-runtime blank icon with a sprite — and Safari/older-Chromium `<use xlink:href>` cross-document reference bugs have historically forced sprite-based systems to inline the sprite anyway, erasing its main advantage.
- **It composes with the existing schema.** `02` §5.2's `OptionControl`/`ControlBase` types carry icons as plain `icon: string` ids (data-driven, since the options bar is a declarative schema). A small `iconRegistry: Record<IconId, ComponentType<IconProps>>` bridges that string id to the actual generated component, giving the data-driven schema and the type-safe component tree at once.

Naming: source files `kebab-case.svg` (`brush.svg`, `layer-duplicate.svg`) → generated components `Icon` + PascalCase (`IconBrush`, `IconLayerDuplicate`), 1:1 with the `IconId` string used in schemas. A sprite build target may be added later purely as a secondary output of the same source folder if profiling ever shows a real per-icon mounting cost — not before, per the Spine's "measure, don't guess" discipline.

---

## 7. Component states

Universal matrix — every interactive primitive implements all seven states; a state a control genuinely cannot enter (e.g. a ghost button has no `selected` state) is simply not wired, never silently reinterpreted.

| Component | default | hover | active/pressed | focus-visible | disabled | selected | error |
|---|---|---|---|---|---|---|---|
| **Button — primary** | bg `accent`, fg `fg-inverse` | bg `accent-hover` | bg `accent-pressed` | + 2px `focus-ring` outline ring, 2px offset | bg `bg-control`, fg `fg-disabled`, no pointer | — | border `danger` |
| **Button — secondary** | bg `bg-control`, border `border-default`, fg `fg-primary` | bg `bg-control-hover` | bg `bg-raised` | + ring | fg `fg-disabled`, border `border-subtle` | — | border `danger` |
| **Button — ghost** | transparent, fg `fg-primary` | bg `bg-control-hover` | bg `bg-raised` | + ring | fg `fg-disabled` | — | fg `danger` |
| **Button — icon** | fg `fg-secondary` (icon = `currentColor`) | fg `fg-primary`, bg `bg-control-hover` | fg `accent`, bg `bg-raised` | + ring | fg `fg-disabled` | fg `accent`, bg `accent-subtle-bg` | fg `danger` |
| **Input (text)** | bg `bg-control`, border `border-default` | border `border-strong` | — (caret + selection) | border `accent`, + ring | bg `bg-panel`, fg `fg-disabled` | — | border `danger`, helper text `danger` |
| **Scrubby numeric field** | bg `bg-control`, `type-mono` tabular | cursor → `⇔` after 120ms dwell (`02` §11.1) | value updates live during drag, field bg `bg-raised` | border `accent` + ring | fg `fg-disabled` | — | border `danger` |
| **Slider** | track `border-default`, thumb `bg-control` + `border-strong` | thumb border `accent` | thumb fill `accent`, track-filled `accent` | thumb + ring | track/thumb `fg-disabled` opacity | — | track `danger` |
| **Dropdown** | bg `bg-control`, border `border-default`, chevron `fg-secondary` | border `border-strong` | bg `bg-raised` (open) | border `accent` + ring | fg `fg-disabled` | selected row bg `accent-subtle-bg` | border `danger` |
| **Checkbox / radio** | box `bg-control` + `border-default` | border `border-strong` | check/dot `accent` | + ring around box | box `bg-panel`, mark `fg-disabled` | box fill `accent`, mark `fg-inverse` | border `danger` |
| **Toggle switch** | track `bg-control`, thumb `neutral-0` | track `bg-control-hover` | — | + ring around track | track `bg-panel`, thumb `fg-disabled` | track `accent` (on state) | — |
| **Tab** | fg `fg-secondary`, no underline | fg `fg-primary` | — | underline `accent` 2px + ring | fg `fg-disabled` | fg `fg-primary`, underline `accent` 2px | dot indicator `danger` |
| **Panel header** | bg `bg-panel-header`, fg `fg-primary` | disclosure chevron `fg-primary` (from `fg-secondary`) | — | ring on the header's own focus target (drag handle) | n/a | bg `bg-raised` when its group is active-dragged-over (`02` §3.3) | filter-active state: 2px `accent` top border (`02` §4.1) |
| **List row (layers, swatches, etc.)** | bg transparent, fg `fg-primary` | bg `bg-control-hover` | bg `bg-raised` (during drag) | inset `focus-ring` ring (`02` §11.9: keyboard focus only, never on mouse selection) | fg `fg-disabled` | bg `bg-row-selected` (`accent-subtle-bg`) | hatched bg + `⚠` badge (`02` §4.1 error state) |
| **Tree row** | as list row | as list row | as list row | as list row | as list row | as list row, plus indent guide `border-subtle` | as list row |
| **Menu item** | fg `fg-primary` | bg `accent-subtle-bg`, fg `fg-primary` (not `accent`-tinted text — keeps text legible per §2.4 finding 3's fill/text pairing rule) | bg `accent` on commit-flash (120ms) | ring not shown (menus close on blur; arrow-key highlight uses the hover treatment) | fg `fg-disabled` | checkmark/radio glyph `accent` | fg `danger` for a destructive item, no background change |

**Focus-visible is mandatory and keyboard-driven only**, per `02` §11.9 and §12.5: a 2px **`focus-ring`** ring with a 1px dark outline for contrast on both themes, shown only via `:focus-visible` (never on mouse-driven selection).

**The ring uses the `focus-ring` token, never `accent`.** They hold the same value in the dark theme (`cyan-500` `#00E6FF`) and deliberately different values in the light theme (`focus-ring` = `cyan-900` `#004855`, `accent` = `cyan-800` `#007183`), and a component that reaches for `accent` because "it looks the same" reintroduces §2.4 finding 9 — the light-theme ring measured **1.70:1 against `bg-app`** under the old single-token scheme, against a mandatory 3:1.

**The rule the token exists to enforce: a focus ring's contrast is validated against *every* surface it can appear on — every surface in §2.4.0's table, in both themes, at every brightness rung, plus `accent-subtle-bg` and `accent-secondary-subtle-bg` where an inset ring lands on a selected row — not against one representative surface.** The audit takes the minimum over that set: dark **5.67:1** worst (on `bg-raised` @ Dark), light **5.47:1** worst (on `bg-app` @ Light). §2.7's runner enforces it on every build; a focus ring that fails contrast is a keyboard-accessibility defect and blocks the build rather than raising a warning.

---

## 8. Motion

Motion tokens govern **chrome only** — panels, menus, tooltips, buttons, tabs, popovers. They must never be wired to anything that also touches the document compositor: **nothing in this system animates in the canvas render path.** Concretely, that means no CSS transition, `requestAnimationFrame` loop, or React state update defined here may (a) be read by the Rust/WebGPU compositor, (b) drive a whole-store Zustand subscription that re-renders the viewport host, or (c) share a timer with the marching-ants/cursor overlay loop already specified in `02` §7 (which has its own, separate, already-correct budget — it is explicitly *not* touched by this document, since it lives on its own 2D overlay canvas, decoupled from both React and the GPU document compositor, per `02` §7.3).

| Token | Duration | Easing | Use |
|---|---|---|---|
| `motion-instant` | 0ms | — | Value commits, drag feedback — anything inside an already-captured pointer gesture must never add artificial delay |
| `motion-fast` | 100ms | `cubic-bezier(0.4, 0, 1, 1)` (ease-in) | Hover/pressed state changes, tooltip dismiss |
| `motion-base` | 150ms | `cubic-bezier(0.2, 0, 0, 1)` (emphasized decelerate) | Panel/popover open, tab crossfade, dropdown expand |
| `motion-slow` | 220ms | `cubic-bezier(0.2, 0, 0, 1)` | Modal/dialog entrance, workspace-switch crossfade |
| `motion-spring-load` | 400–600ms delay, no easing (a threshold, not a transition) | — | `02` §11.8 spring-loaded drag targets |

**Reduced motion.** `prefers-reduced-motion: reduce` (plus an explicit in-app override, matching `02` §12.6) collapses every `motion-*` duration above `motion-instant` to `0ms` for panel/popover transitions, tab crossfades, tooltip animation, and spring-load easing (the threshold delay itself is retained — only its easing curve is dropped). This is additive to, not a replacement for, `02` §12.6's own reduced-motion rules for the canvas overlay (marching ants, rubber-band overscroll) — that section already correctly scopes itself to overlay content; this section scopes itself to chrome, and the two never overlap.

---

## 9. Logo & brand

The UI mockup shows a **spiral/vortex mark** (a cyclone) in two places: a large centered hero treatment above the rendered monitor, and a small monochrome version in the application title bar's top-left corner — which is also exactly where `02` §2.2's ASCII wireframe already reserves a glyph slot (`⬤ Psyclone` at the far left of the 32px title bar), confirming where this mark belongs in the shell. Separately, the palette board carries a **different** pictogram — a mountain/sun icon in a rounded square, labeled "VISION" — which is further evidence of the naming/identity conflict in §1.1: the two source images do not even agree on the mark, let alone the name.

**What is not available, and is not invented here:** no vector source file for the spiral mark, no production ICO/ICNS/PNG export set, and no formal brand guideline. What follows is general best-practice for a mark of this type, marked `[INFERRED]`, not a measurement taken from the render (§11 — a perspective marketing photo cannot be measured for precise geometry).

- **Clear space `[INFERRED]`:** at least one mark-height of clear space on all sides, standard practice for a spiral/vortex form whose visual weight is concentrated toward the center.
- **Minimum size:** the mockup's spiral has multiple fine, converging arms — legible at hero size, but a multi-arm spiral with thin strokes will alias into a gray smudge below roughly 24–32px. **Recommendation:** commission a **simplified single-arm silhouette** for use at 16–24px (title bar, taskbar, favicon-equivalent contexts), and reserve the full multi-arm spiral for ≥48px contexts (About box, splash screen, Start-menu/dock tiles) — the same "simplify for small, keep detail for large" principle already applied to icons in §6.
- **App-icon export sizes needed** (standard per-platform sets, not mockup-derived):
  - **Windows `.ico`:** 16, 20, 24, 32, 40, 48, 64, 96, 128, 256 px, packed into one multi-resolution `.ico`.
  - **macOS `.icns`:** 16, 32, 64, 128, 256, 512, 1024 px (the 16/32/128/256/512 base sizes plus their `@2x` doubles, per Apple's `iconutil` convention).
  - **Linux:** a PNG set per the freedesktop icon-theme spec — 16, 22, 24, 32, 48, 64, 128, 256, 512 px — plus an SVG master if `electron-builder`'s AppImage/`.deb` targets accept one.
- **Title-bar usage:** the simplified single-arm mark at 16–20px, monochrome (`currentColor`, following the same rule as UI icons in §6 — no glow in the title bar).
- **About-box usage:** the full multi-arm spiral at 96–128px, centered — this is one of the surfaces §2.5 and §6.2 explicitly carve out as *appropriate* for the glow/hero treatment the mockup shows, since it is a marketing moment, not sustained-use chrome.

---

## 10. Implementation

### 10.1 Token pipeline

```
packages/tokens/src/
  primitives.ts        # neutral/cyan/violet/status ramps — raw hex, §2.2
  semantic.ts           # surface/text/border/accent roles per theme, §2.3
  brightness.ts         # the 4-level OKLCH-offset generator, §3.1; also resolves the
                        #  rung-dependent families — fg-*, fg-inverse and the four
                        #  status roles (§2.4.1) — per rung, not per theme
  typography.ts         # §4
  spacing.ts            # §5.1
  radius.ts             # §5.3
  elevation.ts          # §5.4
  motion.ts             # §8
  index.ts              # aggregates into one `tokens` tree, exported

tools/tokens/
  build-css.ts           # walks `tokens`, emits the committed CSS below
  contrast-check.ts       # THE §2.4 audit — not a re-run of it. Executable, wired into
                          #  `pnpm test`, blocking in CI. Enumerates every (theme,
                          #  brightness) combination × every token × every role it can
                          #  occupy, takes the MINIMUM over surfaces, and declares
                          #  WCAG exemptions explicitly. §2.7 states the six
                          #  requirements; `mockup/psyclone-components.html` is the
                          #  working prototype to port from. §2.4's markdown table is
                          #  generated from this file's output, never hand-maintained.

packages/ui/src/styles/
  tokens.generated.css    # COMMITTED build output — never hand-edited, same
                          # discipline as `packages/shared-types` (CLAUDE.md §"Do not")
```

`primitives.ts` (shape, not full content — see §2.2 for values):

```ts
export const neutral = {
  0: '#FFFFFF', 50: '#F4F5F6', 100: '#E3E5E7', 200: '#C4C7CD',
  300: '#A3A8AF', 400: '#848A93', 500: '#6B7280', 600: '#525863',
  700: '#3B4048', 800: '#282C31', 900: '#1A1D21', 950: '#000000',
} as const;
export const cyan = { 50: '#E5F8FB', /* … */ 500: '#00E6FF', /* … */ 950: '#002830' } as const;
export const violet = { 50: '#F4F1FF', /* … */ 400: '#A78BFA', /* … */ 950: '#190A36' } as const;
```

`semantic.ts` (per-theme role maps consumed by `brightness.ts` and by `build-css.ts`):

```ts
export interface SemanticTheme {
  bgApp: string; bgPanel: string; bgPanelHeader: string; bgControl: string;
  bgControlHover: string; bgRaised: string; bgCanvasVoid: string; bgRowSelected: string;
  fgPrimary: string; fgSecondary: string; fgTertiary: string; fgDisabled: string; fgInverse: string;
  borderSubtle: string; borderStrong: string;
  accent: string; accentText: string; focusRing: string;   // three roles, three tokens — §2.4 finding 9
  accentHover: string; accentPressed: string; accentSubtleBg: string;
  accentSecondary: string; accentSecondaryHover: string; accentSecondaryPressed: string;
  success: string; warning: string; danger: string; info: string;
}
// fgInverse, accent*, focusRing and the four status roles are NOT one value with a
// theme-independent meaning (§2.4 findings 7–10). The four STATUS roles are resolved
// per brightness RUNG, not per theme (§2.4.1, OQ-12-14) — brightness.ts owns that
// resolution, the same way it owns the fg-* family's swap at the Dark→Light boundary.
export const darkTheme: SemanticTheme = {
  bgApp: neutral[900], bgPanel: '#212429', fgInverse: neutral[900],
  accent: cyan[500], accentText: cyan[500], focusRing: cyan[500], /* …§2.3 */
};
export const lightTheme: SemanticTheme = {
  // Light rung. #BABEC4 is §3.1's anchor and is CORRECT: mid-valued chrome is the rule in
  // this product class (§2.6 canvas neutrality), not a general-purpose-app near-white.
  // Corrected 2026-08-06; OQ-12-13 resolved in favour of §3.1. An earlier draft of this
  // snippet said neutral[100] (#E3E5E7) — that was the bug, and it must not be restored.
  bgApp: '#BABEC4', bgPanel: '#C4C8CE', fgInverse: neutral[0],
  accent: cyan[800], accentText: cyan[900], focusRing: cyan[900], /* …§2.4's light table */
};
```

`build-css.ts` emits exactly the variable names `02` §12.1 already defines, corrected values, plus the additions this document introduces:

```css
/* GENERATED — do not hand-edit. Source: packages/tokens/src. Run `pnpm tokens:build`. */
:root[data-theme='dark'][data-brightness='dark'] {
  --bg-app: #1A1D21; --bg-panel: #212429; --bg-panel-header: #282C31;
  --bg-control: #31363C; --bg-control-hover: #3B4048; --bg-raised: #464C55;
  --bg-canvas-void: #000000; --bg-canvas-surround: var(--bg-panel);
  --fg-primary: #E3E5E7; --fg-secondary: #A3A8AF; --fg-tertiary: #8E949E;
  --fg-disabled: #525863; --fg-inverse: #1A1D21;
  --border-subtle: #3B4048; --border-strong: #848A93;
  --accent: #00E6FF; --accent-hover: #4DE9FF; --accent-pressed: #00CAE3;
  --accent-text: #00E6FF; --focus-ring: #00E6FF;   /* same as --accent HERE only */
  --accent-secondary: #A78BFA; --danger: #FF7571; --warning: #FFB225;
  --success: #54D581; --info: #55C4FE;
  --radius-control: 3px; --radius-panel: 4px; --size-row: 24px;
}
/* The light family is NOT the dark family with different surfaces — §2.4 findings 7–10.
   Note the four status values below differ from the dark block's: status is RUNG-dependent
   (§2.4.1, OQ-12-14), so the selector — not a runtime branch — is what switches them. */
:root[data-theme='light'][data-brightness='light'] {
  --bg-app: #BABEC4; --bg-panel: #C4C8CE; --bg-panel-header: #CED2D8;
  --bg-control: #DBDFE5; --bg-control-hover: #E8ECF2; --bg-raised: #F7FBFF;
  --fg-primary: #1A1D21; --fg-secondary: #3B4048; --fg-tertiary: #474D58;
  --fg-inverse: #FFFFFF;                          /* NOT near-black — finding 7 */
  --accent: #007183; --accent-hover: #004855; --accent-pressed: #002830;
  --accent-text: #004855; --focus-ring: #004855;  /* NOT --accent — finding 9 */
  --accent-secondary: #603AAE;
  --success: #005822; --warning: #773B00; --danger: #980F1B; --info: #004F7D;
}
/* [data-brightness='darkest'|'lightest'] generated identically from §3.1's anchors */
```

### 10.2 A component consuming tokens

```tsx
// packages/ui/src/widgets/Button/Button.module.css
.primary {
  background: var(--accent);
  color: var(--fg-inverse);              /* §2.4 findings 3+7 — near-black in dark, white in light */
  border-radius: var(--radius-control);
  height: var(--control-height);         /* set by the density tier, §5.2 */
  transition: background var(--motion-fast) ease;
}
.primary:hover  { background: var(--accent-hover); }
.primary:active { background: var(--accent-pressed); }
.primary:focus-visible { outline: 2px solid var(--focus-ring); outline-offset: 2px; }
                                       /* --focus-ring, never --accent — §2.4 finding 9 */
.primary:disabled { background: var(--bg-control); color: var(--fg-disabled); }
```

```tsx
// packages/ui/src/widgets/Button/Button.tsx
export function Button({ variant = 'primary', children, ...props }: ButtonProps) {
  return <button className={styles[variant]} {...props}>{children}</button>;
}
```

No hex, no `rgb()`, no theme-conditional JS branch anywhere in the component — the `data-theme`/`data-brightness` swap on the document root is the only thing that changes what these `var()` references resolve to.

### 10.3 Adding a new token — the agent workflow

1. **New semantic role from existing primitives** (e.g. a new `bg-tooltip-arrow`): add it to `semantic.ts` for *both* themes, declare its role(s) so `contrast-check.ts` knows which thresholds apply, run `pnpm tokens:build`, commit the regenerated CSS alongside the source change. This is a normal, undirected change. **You do not choose which surfaces to check it against** — §2.7's runner checks every surface in every `(theme, brightness)` combination and takes the minimum. Judging which pairings are "realistic" is precisely the step that produced §2.4 findings 7–10.
2. **New primitive (a wholly new hue or an extended ramp step):** this is a design decision, not an engineering one — flag it the same way `CLAUDE.md` §8 treats "adding any new dependency": propose it, cite which existing primitive is insufficient and why, and stop for a decision rather than picking a hue unilaterally.
3. **Never hand-edit `tokens.generated.css`.** Change the TS source and re-run the build, identically to the shader/protocol codegen discipline already in force.

Optional Tailwind or vanilla-extract adoption is **not decided** by this document or by any existing ADR — `@psyclone/ui`'s structure (`CLAUDE.md` §4) does not currently name either. If adopted later, its config must be *generated from* `packages/tokens`, never a hand-maintained duplicate of the same values — the same single-source-of-truth rule applies regardless of which styling layer sits on top.

---

## 11. Design-mockup provenance

The task brief references a ten-file mockup folder at `D:\psyclone\design-mockup\`. **Only three files were supplied to this document's author** (uploaded as `psyclone/design-mockup/{color-palette,ui-mockup,icons}.jpg`); the other seven implied by a ten-file folder — plausibly additional screens, a typography specimen, or the vector logo source §9 notes is missing — were not part of this pass. This discrepancy is registered as OQ-12-09 rather than guessed at.

| File | Format | Authoritative for | **Not** authoritative for |
|---|---|---|---|
| `color-palette.jpg` | Rendered raster board | The six named hex values transcribed verbatim in §2.1; the four named principles (Focus/Clarity/Precision/Balance); the "VISION" product name as one candidate | Any UI layout, any component shape, contrast (the board's own text-on-swatch pairings were not audited for AA — they are a presentation device, not a spec) |
| `ui-mockup.jpg` | Rendered marketing hero photo (a monitor + peripherals in a moody 3D-rendered scene, shot at an angle) | The Lightroom/Capture-One-style IA (§1.1); rough color relationships (dark chrome, cyan highlights); the spiral logo mark's existence and approximate placement (§9); the "CYCLONE EDIT PRO" name as another candidate | **Any precise pixel dimension.** This is a perspective-distorted, lit-and-composited hero render, not an orthographic UI spec — no coding agent should measure panel widths, row heights, or icon sizes off it. It is also not authoritative for exact hex values, since hero-render lighting/bloom shifts on-screen color away from the true UI values (§2's ramps are derived from the *palette board*, not sampled from this image). |
| `icons.jpg` | Rendered 3×3 icon sample sheet, neon-glow on black | The nine icon *subjects* (§6.1) as evidence of raster-editor tool scope; the fact that a glow treatment was explored | The glow treatment itself for in-UI use (§6.2's critique); exact stroke widths or grid size (the sheet is a large presentation render, not a 1:1 UI-scale export) |

---

## 12. Open questions

**Register status after the 2026-08-06 two-theme × four-rung contrast re-run (§2.4.0):** OQ-12-05 is **narrowed** (its trade-off is now known to be dark-family-only). OQ-12-06 is **narrowed** to the dark theme; the light theme's half is settled by finding 7 and is not a matter of taste — the arithmetic in that finding shows no other value is possible. OQ-12-04 is **widened** to cover the light family's `fg-tertiary`. OQ-12-07 is **superseded by OQ-12-14**. Five new entries — OQ-12-13 through OQ-12-17 — record what the re-run surfaced that needs a decision rather than a computation.

**Architect rulings, same date, applied to that register:** **OQ-12-13**, **OQ-12-14**, **OQ-12-15**, **OQ-12-17** and **OQ-12-18** are now **resolved** — see each row for the ruling and its reasoning. OQ-12-18 was opened by the OQ-12-14 ruling (taking the minimum over surfaces for the dark family, as the new rung table requires, exposed a `danger` failure the old `bg-panel`-only check could not see) and closed the same day by **finding 11**, which corrects the value rather than granting an exemption. **OQ-12-16** and the design-review entries remain open. Resolved entries are never deleted — they are marked resolved in place so the audit trail survives.

| ID | Question | Blocking | Owner |
|---|---|---|---|
| OQ-12-01 | Product name: "Psyclone" (Spine), "Vision" (palette board), "Cyclone Edit Pro" (UI mockup title bar) all appear in source material. This document uses Psyclone per Spine §0 and takes no position beyond that. | Branding, App-icon file names, title-bar string | Product |
| OQ-12-02 | IA direction: Lightroom/Capture-One-style (UI mockup) vs Photoshop-style (`02`). This document is written to be valid under either outcome, but layout work cannot proceed until this resolves. | All of `02` §2–§5; any future layout doc | Product/`02` |
| OQ-12-03 | Font bundling: ship system-font stacks only (§4.1, no licensing exposure) or commission/license a geometric display face closer to the mockup's headers? | §4.1's fallback-only stack is the default until decided | Product |
| OQ-12-04 | `fg-tertiary`'s corrected values — `#8E949E` dark (§2.4 finding 1) and **`#474D58` light (finding 8)** — plus the secondary/tertiary usage-scope restriction (finding 2) are computed fixes, not designer-reviewed ones — confirm the visual result reads as intended before locking into `tokens.generated.css`. **Widened 2026-08-06** to cover the light family; the light value is `[INFERRED]`. | §2.3, §10.1 | Design review |
| OQ-12-05 | The elevation ladder's lightness deltas (§3.1) are what force the secondary/tertiary text scope restriction (finding 2). An alternative is smaller deltas between `bg-control-hover`/`bg-raised` and their neighbors, trading a subtler hover/raised distinction for full text-weight freedom on every surface — worth a designer's opinion, not just an engineering default. **Narrowed 2026-08-06:** the trade-off exists in the **dark family only**. In the light family the same ladder *raises* contrast for dark text (worst case is `bg-app`, the least elevated surface, at 5.59:1 / 4.55:1), so the full text ladder is already available on every light surface and nothing is being traded there. The question is now solely whether the dark family's hover/raised distinction should be softened. | §3.1, §5.4 | Design review |
| OQ-12-06 | `fg-inverse` **in the dark theme** (near-black, not white) on every solid accent/status fill (§2.4 finding 3) is a direct, non-optional consequence of this palette's light-skewing accent/status hues. If the visual intent was a white-on-cyan button (a very common assumption), that intent cannot be honored in the dark theme without either darkening the accent ramp's mid stops or accepting the AA failure — flagging for explicit sign-off rather than silently picking one. **Narrowed 2026-08-06:** the light theme's answer is settled and is the opposite one — `fg-inverse` = `#FFFFFF` there (finding 7, with the impossibility proof), so this question is now dark-theme-only. | §2.3, §7 | Design review |
| OQ-12-07 | Light-theme `success-700`/`warning-700` corrections (§2.4 findings 5–6) shift both hues slightly darker/more muted than a naive first pick — confirm the shift is acceptable brand-wise. **Superseded by OQ-12-14**, which re-corrects all four status hues against the right surface and is a larger shift; answer OQ-12-14 and this one is answered with it. **OQ-12-14 was resolved 2026-08-06 and accepted the darkened values as the *light-family* values, so this row is answered with it.** | §2.2 | **Answered via OQ-12-14** |
| OQ-12-08 | Canvas-surround preference (§2.6): scope is undefined in `02` — per-document, per-workspace, or a single global preference? Also whether "Custom" should accept an arbitrary color or only a further gray-ramp step (staying inside the canvas-neutrality rule). | `02` (Preferences surface, not yet specified there) | `02` |
| OQ-12-09 | The brief's ten-file `D:\psyclone\design-mockup\` folder vs. the three files actually supplied (§11) — are seven files missing from this pass, or was the ten-file count aspirational/incorrect? Matters most for §9 (no logo source file exists in what was supplied). | §9, §11 | Product |
| OQ-12-10 | No vector/production logo asset exists in the supplied material — §9's app-icon sizes are correct standard requirements, but the actual mark (full and simplified) must still be commissioned as a deliverable before any app-icon build step can run. | §9, packaging | Design/Product |
| OQ-12-11 | Icon format (§6.4): per-icon React components chosen over a sprite. Revisit only if profiling ~300 simultaneously-mounted icons (a fully populated dock + toolbar + open menu) shows a real cost — not before. | §6.4 | Engineering, provisional |
| OQ-12-12 | Tailwind/vanilla-extract adoption (§10.3) is undecided by any existing ADR. This document's pipeline works with either or neither; the decision belongs wherever `@psyclone/ui`'s build tooling gets decided. | §10 | Engineering |
| OQ-12-13 | **RESOLVED 2026-08-06 — `bg-app` at the "Light" rung is `#BABEC4`; §10.1 was the bug and is fixed.** The conflict was §3.1's anchor `#BABEC4` (OKLCH L 0.80, luminance 0.51252, a mid-gray) against §10.1's illustrative `lightTheme` snippet's `neutral-100` `#E3E5E7` (luminance 0.78139, a near-white). **Ruling: §3.1 is correct.** A mid-gray chrome is correct *for this product class specifically* — Photoshop's four UI brightness levels top out around `#B8B8B8`, near-identical to `#BABEC4`, and deliberately so, because chrome adjacent to the canvas must be neutral **and mid-valued** or it biases the user's judgement of the image's tones. A near-white `#E3E5E7` chrome is a general-purpose-app choice imported into an image editor, which is exactly the mistake **§2.6**'s canvas-neutrality rule already warns against. §3.1 is also the fully-specified generative mechanism, and the only reading under which its own "Lightest clamps `bg-control`/`-control-hover`/`-raised` to pure white" sentence is literally true. §10.1's snippet now reads `#BABEC4`/`#C4C8CE`. **All downstream corrected hexes were computed against `#BABEC4` and therefore stand unchanged** — re-verified in §3.1; nothing in §2.4 needed recomputing. | §3.1, §2.6, §10.1, all of §2.4's light rows | **Resolved** |
| OQ-12-14 | **RESOLVED 2026-08-06 — right values, wrong mechanism: status tokens become rung-dependent.** The complaint was that `success` `#008135`→`#005822`, `warning` `#A15200`→`#773B00` (reads brown, not amber), `danger` `#C21725`→`#980F1B`, `info` `#0073B2`→`#004F7D` shift materially darker and more muted than a designer would pick by eye. Lever (b) — relaxing them via a lighter Light-rung anchor — is closed by the OQ-12-13 ruling. **Ruling: the four values are the right *value* and the wrong *mechanism*.** Status tokens must be **rung-dependent**, exactly as the `fg-*` family already is: one value cannot serve `#0F1113` chrome and `#BABEC4` chrome and stay both accessible and recognisable — measured, the dark-family values on Light-rung surfaces give **1.00 / 1.04 / 1.40 / 1.05 :1** and the light-family values on Dark-rung surfaces give **1.00 / 1.01 / 1.00 / 1.00 :1**. The corrected dark-rung values are kept as-is; these darker values are used on the **light rungs only**. Binding per-rung table with every ratio computed: **§2.4.1**. Supersedes OQ-12-07. **Opened OQ-12-18** (a `danger` failure the old `bg-panel`-only check hid), *since resolved by finding 11 — which is the one place "dark-rung values kept as-is" no longer holds: `danger` is now `#FF7571`.* | §2.2, §2.4 finding 10, §2.4.1, §3.1 | **Resolved** |
| OQ-12-15 | **RESOLVED 2026-08-06 — accepted at 3.05:1.** `accent` (`cyan-800` `#007183`) as a light-theme component measures **3.0490:1** against `bg-app` @ Light, a **1.6%** margin over the mandatory 3:1. **Ruling: it passes; accept it.** §2.7's executable CI gate is the mitigation, and splitting `accent` (component, 3:1) from `accent-text` (text, 4.5:1) is worth keeping — collapsing both to `cyan-900` would lose a real distinction to buy margin the gate already protects. **Two conditions travel with the acceptance.** The margin is thin and invisible in the rendered UI — it exists only in the audit — so (a) §2.7's `contrast-check.ts` **must be blocking before `packages/tokens` ships**, not after, and (b) any future change to §3.1's Light anchor re-opens this row automatically. A `packages/tokens` release with a non-blocking gate re-opens it. | §2.3, §2.4, §2.7 requirement 5 | **Resolved** |
| OQ-12-16 | **`border-default` is referenced but never defined.** §7's state matrix (Input, Button — secondary, Dropdown, Slider) and `02` §12.1's token table both use a resting `border-default` that is lighter than the hover state's `border-strong`, implying a third border tier; §2.3 defines only `border-subtle` (scoped "decorative dividers, WCAG-exempt") and `border-strong`. Taking §2.3's scope note literally puts a text input's resting outline on a decorative-only token. Either add `border-default` to §2.3 formally or rename §7's references. Surfaced by `mockup/psyclone-components.html`, which had to define it locally to render the matrix at all. | §2.3, §7 | Design-system owner |
| OQ-12-17 | **RESOLVED 2026-08-06 — there are four combinations, not eight; `02` §12.5 was the bug and is fixed.** **Ruling: the four brightness rungs *are* the theme** — Darkest / Dark / Light / Lightest, exactly as Photoshop models it — and §3.1's anchor table binds one text family per rung. "Dark theme × 4 brightness levels + light theme × 4" double-counts, because the rungs already span dark to light; there is no fifth surface ladder for a dark-family text set to sit on. So the enumeration is the four `(theme, brightness)` pairs §2.4.0's table and §2.7's runner already use. `02` §12.5 now says four and cross-references **`12` §3.1 as authoritative**. | §2.4.0, §2.7, §3.1, `02` §12.5 | **Resolved** |
| OQ-12-18 | **RESOLVED 2026-08-06 — the value is corrected and no exemption is carried.** The complaint: dark-family `danger` `#FF645F` measured **4.20:1** as text on `bg-control` at the Dark rung (the **default** rung) against 4.5:1, and **2.99:1 on `bg-raised` @ Dark** — below even the 3:1 non-text threshold a status dot or icon needs — with 3.98:1 there at Darkest. Opened by the OQ-12-14 ruling: taking the minimum over surfaces (§2.7 requirement 3) instead of checking `bg-panel` alone (5.37:1, which is why §2.4's dark table read "all PASS") exposes it. **Ruling: fix the value, do not exempt.** `danger`/error is the one status a user must never miss, it is the one most likely to appear on `bg-raised` (dialogs, toasts, inline validation), and the Dark rung is the default theme — an exemption would fail most users on the most important status, which is the §2.4.0 scope mistake one level deeper. The second lever — extending finding 2's usage restriction to status text — was measured and **cannot apply here** for two independent reasons: the 4.20:1 failure is on `bg-control`, which is *in* scope on every rung, and the 2.99:1 figure is a **non-text** (SC 1.4.11) failure that a usage rule about which *text* token to pick does not govern. Fix, direction **lighter** (dark surfaces): **`danger-500` `#FF645F` → `#FF7571`**, derived as the minimum linear-light tint toward D65 (uniform scaling is unavailable — R is already clipped at 1.0), which preserves dominant wavelength exactly; **4.20 → 4.66:1** on `bg-control` @ Dark and **2.99 → 3.31:1** on `bg-raised` @ Dark, with 5.94:1 / 4.42:1 at Darkest and 6.47:1 on its own fill. `success` (4.62:1) and `warning` (4.80:1) already clear 4.5 unrestricted and `info` (4.42:1) is out of scope as text under finding 2 while clearing the 3:1 non-text floor, so none of the three needs an equivalent change. Full derivation and hue cost: **§2.4 finding 11**. | §2.2, §2.4 finding 11, §2.4.1, §10.1 | **Resolved** |

---

## 13. Skin variants

**Status: informative, describing a delivered artifact, not a new normative rule.** `02` §1's dense Photoshop-style shell (`mockup/psyclone-mockup.html`) remains the primary reference implementation of this design system. This section documents a second, alternative **skin** — `mockup/psyclone-skin-modern.html` — built by fusing two externally-supplied reference designs (`good_skin1.webp`: flat dark panels, a layer tree with vertical group-nesting guide lines, a document tab bar; `good_skin2.png`: rounded floating cards, a `Properties | Layer` tab pair with an underline indicator, accordion sections, paired icon-labelled numeric fields, round-handle filled-track sliders) into Psyclone's own corrected palette. It exists to answer one question honestly: **does the token system in §2–§10 survive a materially different visual language, including all four brightness rungs, without anyone touching a hex value?** It does — every color in the skin is a `var(--token)` reference resolved by the same `data-theme`/`data-brightness` mechanism §3.2 specifies, and switching rungs required zero JavaScript branching on color.

### 13.1 What this skin changes vs. the default dense skin

| Aspect | Default skin (`psyclone-mockup.html`) | Modern skin (`psyclone-skin-modern.html`) |
|---|---|---|
| Panel chrome | Edge-docked, flush rectangular groups, no gap, no shadow (12 §5.4 e1) | Rounded floating cards (`--radius-card`, NEW) on a distinct-but-still-neutral ground, with a soft elevation shadow (`--shadow-card`, NEW) |
| Panel identity switch | Tabbed groups (Layers/Channels/Paths as separate tabs in one strip) | A single card with a `Properties \| Layer` tab pair and an underline active-indicator; each tab swaps the card's entire content, not just a sub-view |
| Properties panel | Always the same section list regardless of target (02 §4.2's table, rendered flat) | Content actively switches by the selected layer's **kind** — image layer shows Dimensions/Appearance/Effects accordions, type layer shows Character/Type Options/Paragraph accordions — both built, one hidden |
| Layer-tree nesting | Indent only (no guide rule); 32px row height | Continuous vertical nesting-guide lines per ancestor group, generous 36px row height, full-bleed (edge-to-edge) selected-row highlight |
| Numeric fields | Label + value in a single row (`.field-row`) | Paired 2-column grid with icon-glyph labels (font size, leading, kerning, tracking, vertical/horizontal scale, baseline shift each get a small custom SVG glyph in place of a text label) |
| Sliders | Native `<input type=range>`, unstyled thumb | Custom round-handle, filled-track slider (`.psy-slider`) — the fill percentage is recomputed on every input event and kept in sync with the Layer tab's inline Opacity/Fill scrubby fields (one document value, two renderings) |
| Layers bottom bar | 02 §4.1's literal top-of-panel filter bar, bottom-of-panel command row (unchanged from spec) | Kind-filter dropdown + icon row moved to the **bottom** of the Layers view, fusing both references' bottom-bar look — a deliberate 02-layout deviation, see §13.3 |
| Density | 24px default row height throughout (12 §5.2 "Default" tier) | 36px layer rows, 40px card-tab strip — intentionally denser-feeling controls traded for the rounded-card's larger touch targets; see the honest cost note in §13.4 |

### 13.2 Tokens reused unchanged

The overwhelming majority of the visual change above is **arrangement and shape, not color** — a useful, non-obvious result. Every semantic color token from §2.3, every primitive ramp from §2.2, every rung anchor and OKLCH offset from §3.1, and every rung-dependent status binding from §2.4.1 is consumed **as-is**, with the same unprefixed names §10.1's `build-css.ts` emits (`--bg-app`, `--accent`, `--fg-primary`, …) — not a parallel `--psy-*` namespace (see the skin's own on-page Deviations panel for why that phrasing in the originating brief doesn't match this document's actual §10 convention). Also reused unchanged: `--radius-control`/`--radius-panel` (12 §5.3) for every piece of chrome that is *not* part of a card (menu bar, toolbar, tab strip, options bar, dropdowns/menus outside a card); the full type scale (§4.2) and letter-spacing rule (§4.3); the 8px spacing scale (§5.1); the motion tokens (§8); the icon-format decision and the flat-no-glow rule (§6.2/§6.4) — every icon in the skin is a fresh flat-line SVG symbol, none carries a blur/glow filter; the state matrix (§7) governs hover/active/focus/disabled identically; and the canvas-neutrality rule (§2.6) — the floating cards' "darker ground" is `--bg-app` and the card body is `--bg-panel`, both drawn from the neutral ramp, exactly the relationship §3.1 already encodes one ladder step apart. No new background token was needed for the "ground vs. card" look the reference implies.

### 13.3 New tokens this skin needs

Only three, all purely shape/elevation (no new hues, no new rung logic):

| Token | Value | Scope | Why it is new |
|---|---|---|---|
| `--radius-card` | `10px` (all four rungs) | Floating card corners only | §5.3 reserves a radius this large for marketing/splash surfaces and fixes application chrome at 3–4px. The brief's rounded-card requirement directly conflicts with that guidance; this is a deliberate, scoped exception for this skin's card surfaces, not a revision to §5.3's rule for chrome generally |
| `--radius-card-control` | `6px` (all four rungs) | Dropdowns, buttons, icon-fields, toggle-icon-row buttons **inside** a `.card` only | Same rationale, one step down — card-interior controls read as too sharp-cornered against a 10px card if left at the base 3px |
| `--shadow-card` | Dark: `0 10px 32px rgba(0,0,0,.5)` · Light: `0 10px 24px rgba(0,0,0,.16)` | Card elevation only, theme-split (not rung-split, matching §5.4's own e3/e4 dark/light divide) | §5.4's existing e1–e4 ladder assumes flush, edge-docked panels where the surface-lightness step alone communicates elevation; a card that visually *floats* on a distinct ground needs a soft shadow cue in addition, kept subtle and always paired with `border-subtle` so it stays a hint, never the primary separation cue — the same restraint §5.4 already applies to e3/e4 |

No new hue, no new rung anchor, and no new status binding were needed anywhere in the skin — §2's palette and §2.4.1's rung table were sufficient as given. The nesting-guide lines reuse `--border-strong` (already used for meaningful boundaries) rather than inventing a `--nesting-guide` token; a straight reuse was sufficient once the rows' full-bleed background was solved with plain CSS background semantics (background-clip defaults to border-box, so it isn't affected by an inner content wrapper's `padding-left`) instead of a negative-margin trick.

### 13.4 The honest trade-off: density

**Rounded floating cards and 36px rows cost vertical density, and that matters more in this product category than in most.** A working session in a professional raster editor commonly keeps 6–8 panels open at once on a single dock column — Layers, Properties, History, Channels, Adjustments, Color, Swatches, Character — frequently on a 1366×768 or 1920×1080 **laptop** screen, not a 27" desktop monitor. The default dense skin's 24px rows and flush, gap-less panel groups are not merely an aesthetic choice; they are what makes 6–8 simultaneously-open panels fit without every one of them being a scroll-container. This skin's card gutter (`--space-3`, 12px, on all four sides of the dock) plus its taller 36px rows plus its 40px tab-strip header mean that **the same 8-panel workload consumes measurably more vertical space per panel** — the two-card layout this file ships (`Properties | Layer` + `History`) already fills the full 1000px-tall test viewport at only two panel groups. A real user who wants Channels, Adjustments, Color and Swatches open simultaneously alongside those two would be scrolling inside individual cards or collapsing several to their header — exactly the outcome the dense skin's flush layout exists to avoid.

This is not a reason to reject the skin — it is a reason to be explicit that **the two skins are not equally suited to every screen size and workload**, and a future decision (which skin ships as default, whether the choice is user-selectable, whether card gutters/row heights should scale down with `02` §12.3's density tiers) should be made with this trade-off named rather than discovered later by a user with a cramped 13" laptop and eight panels open. The floating-card language reads better on larger, higher-resolution displays with fewer simultaneously-open panels — closer to a photo/illustration hobbyist's single-document session than a production artist's multi-panel, multi-monitor one.

### 13.5 Open question

| ID | Question | Blocking | Owner |
|---|---|---|---|
| OQ-12-19 | Should the floating-card skin's row height and card gutter scale down at `02` §12.3's "Compact" density tier (20px rows) the way the default skin's rows already do, or is the card language inherently a "Comfortable-tier-only" aesthetic? §13.4 names the cost but does not resolve whether density-tier scaling is the mitigation or whether this skin is simply the wrong choice for space-constrained sessions regardless of density tier. | Any future decision to ship this skin as a user-selectable option (not just a mockup) | Design-system owner |
