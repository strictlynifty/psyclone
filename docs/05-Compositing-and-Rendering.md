# 05 — Compositing & Rendering

> **Status:** Normative for blend math, the render graph, and the GPU pipeline.
> **Conforms to:** [`_SPINE.md`](./_SPINE.md) — constraints **C1–C8**, amendments **A1–A7** (**A6 / ADR-026** originated in §13.3 of this document), §3 (rendering stack), §6 (naming). Where this document and the Spine disagree, the Spine wins and this document is a bug.
> **Owns:** blend formulas, the compositing equation, group/clip/mask semantics, the render IR shape, shader strategy, precision policy, test vectors.
> **Does not own:** data structures ([`04-Document-Model.md`](./04-Document-Model.md)), component boundaries ([`03-Architecture-Overview.md`](./03-Architecture-Overview.md)), ADR reasoning or budget derivation ([`08-Performance-and-Tech-Decisions.md`](./08-Performance-and-Tech-Decisions.md)), tool behaviour ([`06-Tools-Specification.md`](./06-Tools-Specification.md)).
> **Last updated:** 2026-08-06

**Primary source.** Nearly every formula here is reproduced verbatim from [`research/R3-blend-modes-compositing.md`](../research/R3-blend-modes-compositing.md), which recomputed and cross-checked all of it against [ISO 32000-1:2008](https://opensource.adobe.com/dc-acrobat-sdk-docs/pdfstandards/PDF32000_2008.pdf) §11.3–11.4, [Adobe's *PDF Blend Modes: Addendum*](https://printtechnologies.org/standards/files/pdf-reference-1.6-addendum-blend-modes.pdf), and [W3C *Compositing and Blending Level 1*](https://www.w3.org/TR/compositing-1/). **Do not paraphrase the math when implementing.** Where R3 marks a claim `[UNVERIFIED]`, this document carries the mark forward unchanged; those are places where Adobe publishes nothing and a confident-sounding implementation would be a lie.

**Verification status of this document.** Every numeric table in §14 was regenerated from an independent reference implementation of the formulas below and matches R3's published tables to all six printed digits. The WGSL in §10 validates clean through `naga`; all 27 blend-mode permutations of the GLSL in §10 parse and validate through `naga`'s GLSL front end. The branch-free `SetSat` in §2.8 was checked against the ISO pseudocode over 200 000 random inputs plus tie cases (max deviation 2.2 × 10⁻¹⁶).

---

## 1. The compositing model

### 1.1 The model in one paragraph

A Psyclone document renders by a **depth-first, bottom-to-top traversal of the layer tree**. Each traversal step takes an accumulated **backdrop** and one **element** (a layer or a group), computes that element's contribution, and produces a new backdrop. A **group** is a nested *transparency group* in the [PDF/ISO 32000-1 §11.4](https://opensource.adobe.com/dc-acrobat-sdk-docs/pdfstandards/PDF32000_2008.pdf) sense: its children are composited into their own accumulator, the group's backdrop contribution is then removed, and the result is composited into the parent backdrop as a single element carrying the group's own blend mode, opacity, mask and knockout. A **pass-through** group is the degenerate case that is *not* a transparency group at all — its children are spliced into the parent's stack (§4.5). The root of the tree is composited onto the document's initial backdrop, which is fully transparent black unless a Background layer is present.

### 1.2 Terms

Every term below is used with exactly this meaning throughout the document set.

| Term | Symbol | Definition |
|---|---|---|
| **Backdrop** | `Cb`, `αb` | The accumulated result of everything already composited *beneath* the current element, in the current group's coordinate frame. Straight (non-premultiplied) colour plus alpha. |
| **Source** | `Cs`, `αs` | The current element's own colour and its **total** effective alpha after the full alpha chain of §6.1. |
| **Blend function** | `B(Cb, Cs)` | A pure, per-pixel function of backdrop and source colour only. It sees **no** alpha. All 27 modes are defined by their `B`; two of them (Dissolve, Pass Through) are not blend functions at all and are handled structurally. |
| **Separable** | — | `B` applies independently per channel: `B(Cb,Cs).r = B(Cb.r, Cs.r)`. 21 of the 27 modes are separable. |
| **Non-separable** | — | `B` is a function of the whole RGB triple. Hue, Saturation, Color, Luminosity, Darker Color, Lighter Color. |
| **Shape** | `f` | The geometric coverage of an element, in `[0,1]`. Distinct from opacity. Kept separate because fractional **knockout** cannot be computed correctly if you fold shape into alpha — ISO 32000-1 §11.4.6: *"The existence of the knockout feature is the main reason for maintaining a separate shape value rather than only a single alpha."* |
| **Opacity** | `q` | A scalar multiplier on an element's contribution that is *not* geometric. Layer Opacity and Fill Opacity both live here. |
| **Isolation** | — | A group attribute. An **isolated** group composites its children onto a fully transparent initial backdrop (`α₀ = 0`), so blend modes inside it cannot see through the group. A **non-isolated** group composites its children onto the group's actual backdrop and then removes that backdrop's contribution from the result. |
| **Knockout** | — | A group attribute. In a **knockout** group each element composites against the group's *initial* backdrop rather than against the accumulated stack of preceding siblings, so only the topmost element at a point contributes. Photoshop exposes this per-layer as None / Shallow / Deep (§4.4). |
| **Pass-through** | `pass` | A group whose children composite directly against the parent backdrop. Not a compositing node; a flattening annotation. Only legal on a `GroupLayer` (INV-12 in [04 §4.1](./04-Document-Model.md)). |
| **Clipped run** | — | A maximal run of consecutive sibling layers with `clipping = true`, plus the `clipping = false` **base** layer immediately beneath them (§5). |
| **Backdrop-independent** | — | An element whose composited result does not depend on what is beneath it. The precise predicate is in §8.6; it is what makes the above/below caches valid. |

Notation follows R3 exactly: uppercase `C` is **straight** (non-premultiplied) colour, lowercase `c` is **premultiplied**. All channel values are normalized to `[0,1]`. [`04-Document-Model.md`](./04-Document-Model.md) stores `opacity` and `fillOpacity` as `u8` in `0..255`; the compositor's first act is `o = opacity / 255`, and no rounding happens again until final output.

### 1.3 The general compositing equation

This is [R3 §3.1](../research/R3-blend-modes-compositing.md), reproduced exactly. It is the single most important block of math in the project.

**W3C two-step form** ([W3C Compositing L1](https://www.w3.org/TR/compositing-1/) §10, §5.1):

```
Blend:      Cr = (1 − αb) × Cs + αb × B(Cb, Cs)          // "mix" modulated by backdrop alpha
Composite:  co = αs × Cr + αb × Cb × (1 − αs)            // source-over, premultiplied out
            αo = αs + αb × (1 − αs)
```

**Fully expanded (premultiplied) form** — ISO 32000-1 §11.3.6 NOTE 2:

```
αo × Co = (1 − αs)·αb·Cb  +  (1 − αb)·αs·Cs  +  αs·αb·B(Cb, Cs)
αo      = αs + αb·(1 − αs)
```

**Straight-alpha form** — ISO 32000-1 §11.3.3:

```
Cr = (1 − αs/αr)·Cb  +  (αs/αr)·[ (1 − αb)·Cs + αb·B(Cb, Cs) ]
```

All three are algebraically identical. The three terms of the expanded form read as **backdrop-only region**, **source-only region**, and **overlap region** — and the blend function appears in the overlap term *and nowhere else*.

**The property implementers miss most often.** ISO 32000-1: *"An alpha value of αs = 0.0 or αb = 0.0 results in no blend mode effect; setting αs = 1.0 and αb = 1.0 results in maximum blend mode effect."* Therefore:

> **INV-C1 — A blend mode over a transparent backdrop degrades to Normal.** Multiply against nothing is not black. Test vector: `Multiply, Cb=0.8, Cs=0.4, αb=0, αs=1 → Co = 0.4`, not `0`. See §14.4.

**INV-C2 — `αo = 0` is a singularity.** ISO 32000-1 §11.3.6 NOTE 1: *"If αr is zero, the result colour is undefined."* Guard it, never divide by it, and emit `(0,0,0,0)`.

**INV-C3 — Clamp inputs as well as outputs.** W3C §10 requires clamping the mix result, but the Color Dodge / Color Burn / Divide guards are comparisons against exact 0 and 1, so an input of `1.0 + 1 ulp` arriving from a filtered texture takes the wrong branch and produces `inf`/`NaN` that propagates through the entire composite.

### 1.4 Which alpha form the pipeline uses — ADR-010

[ADR-010](./08-Performance-and-Tech-Decisions.md) is binding: **straight alpha in the model, premultiplied on the GPU.** Concretely:

| Stage | Alpha form | Why |
|---|---|---|
| `TileStore` (RGBA8 / RGBA16 / RGBA32F), PSD I/O, `.psy` | **Straight** | 8-bit premultiplied storage destroys colour at low alpha — up to **127 of 255 levels** lost at `α = 1/255` ([R3 §3.3](../research/R3-blend-modes-compositing.md), reproduced in §13.2). PSD is straight. |
| GPU textures, atlas pages, composite render targets (RGBA16F) | **Premultiplied** | Source-over becomes the branch-free `co = cs + cb·(1−αs)`; correct under bilinear filtering, mipmap generation, and interpolation, where straight-alpha RGB produces halos across transparent-to-opaque edges. |
| Inside the blend kernel, for `B()` only | **Straight** | W3C §10 is explicit: *"The blending calculations must not use pre-multiplied color values."* `B` is nonlinear in every mode except Normal. |

The conversion is explicit and happens in exactly two places: at texture upload (`straight → premultiplied`) and inside the fragment kernel (`premultiplied → straight → B() → premultiplied`). The kernel skips the un-premultiply when `αb ≤ 0`, because the `αs·αb·B` term is annihilated there anyway and the answer is `Cs` (INV-C1). This is the "practical architecture" of R3 §3.2.

**Do not use GPU fixed-function blending for anything but Normal.** `glBlendFunc` / `GPUBlendState` cannot express `B()`. Psyclone disables hardware blending entirely and blends in the fragment shader, exactly as Photopea does (`M.disable(M.BLEND)`, [R1 §1.3](../research/R1-photopea-gimp-krita.md)) — this is the only way to match PSD semantics. `KHR_blend_equation_advanced` is rejected as a fast path because it covers only the PDF mode set and not Vivid/Linear/Pin Light, Hard Mix, Divide, Subtract, Darker/Lighter Color.

### 1.5 Invariants the compositor must uphold

These are the assertions a golden-image or property test should encode. [`10-Testing-Strategy.md`](./10-Testing-Strategy.md) owns how they are run.

| # | Invariant |
|---|---|
| INV-C1 | Blend over transparent backdrop ≡ Normal. |
| INV-C2 | `αo = 0 ⇒ output is (0,0,0,0)`, never a division. |
| INV-C3 | Inputs to `B()` are clamped to `[0,1]` before any guard comparison. |
| INV-C4 | Source-over is associative; the *blended* composite is not. Layers may not be reordered or pre-flattened unless the sub-stack satisfies §8.6's backdrop-independence predicate. |
| INV-C5 | `Lum(SetLum(C, l)) == l` for all `C` and all `l ∈ [0,1]`, after `ClipColor`. This is what makes Luminosity idempotent in luminance. |
| INV-C6 | Every mode is neutral at its neutral colour: Normal/Multiply at `Cs=1`, Screen at `Cs=0`, Overlay/Soft/Hard/Vivid/Linear/Pin Light at `Cs=0.5`, Difference/Exclusion/Subtract/Linear Dodge at `Cs=0`, Divide at `Cs=1`. |
| INV-C7 | The CPU and GPU compositors agree within the tolerances of §11.4 on every test vector in §14. |

---

## 2. Blend mode reference — the normative table

### 2.1 All 27 modes plus Pass Through

`B(Cb, Cs)` in normalized `[0,1]`. **PSD 4CC keys are the canonical wire value** (Spine §6, [04 §4.1](./04-Document-Model.md)) — note the significant trailing spaces in `'mul '`, `'div '`, `'hue '`, `'sat '`, `'lum '`. `clamp01(x) = min(1, max(0, x))`.

| # | Display name | 4CC | `B(Cb, Cs)` | Behaviour at 0 / 1 | Sep. |
|---|---|---|---|---|---|
| — | Pass Through | `pass` | *not a blend function* — §4.5, groups only | n/a | n/a |
| 0 | Normal | `norm` | `Cs` | identity in `Cs` | ✔ |
| 1 | Dissolve | `diss` | *not a blend function* — §2.7, alpha quantizer + Normal | n/a | ✔ |
| 2 | Darken | `dark` | `min(Cb, Cs)` | `Cs=1 → Cb`; `Cs=0 → 0` | ✔ |
| 3 | Multiply | `mul ` | `Cb · Cs` | `Cs=1 → Cb`; `Cs=0 → 0` | ✔ |
| 4 | Color Burn | `idiv` | §2.3 | `Cb=1 → 1`; `Cs=0 → 0` | ✔ |
| 5 | Linear Burn | `lbrn` | `clamp01(Cb + Cs − 1)` | `Cs=1 → Cb`; `Cs=0 → 0` | ✔ |
| 6 | Darker Color | `dkCl` | §2.6 — whole-pixel | returns `Cb` or `Cs` exactly | ✘ |
| 7 | Lighten | `lite` | `max(Cb, Cs)` | `Cs=0 → Cb`; `Cs=1 → 1` | ✔ |
| 8 | Screen | `scrn` | `1 − (1−Cb)(1−Cs) = Cb + Cs − Cb·Cs` | `Cs=0 → Cb`; `Cs=1 → 1` | ✔ |
| 9 | Color Dodge | `div ` | §2.3 | `Cb=0 → 0`; `Cs=1 → 1` | ✔ |
| 10 | Linear Dodge (Add) | `lddg` | `clamp01(Cb + Cs)` | `Cs=0 → Cb`; `Cs=1 → 1` | ✔ |
| 11 | Lighter Color | `lgCl` | §2.6 — whole-pixel | returns `Cb` or `Cs` exactly | ✘ |
| 12 | Overlay | `over` | `HardLight(Cs, Cb)` — **arguments swapped** | `Cb=0 → 0`; `Cb=1 → 1` | ✔ |
| 13 | Soft Light | `sLit` | §2.2 | `Cs=0.5 → Cb` | ✔ |
| 14 | Hard Light | `hLit` | `Cs ≤ 0.5 → Multiply(Cb, 2Cs)`; `Cs > 0.5 → Screen(Cb, 2Cs−1)` | `Cs=0.5 → Cb` | ✔ |
| 15 | Vivid Light | `vLit` | `Cs ≤ 0.5 → ColorBurn(Cb, 2Cs)`; `Cs > 0.5 → ColorDodge(Cb, 2Cs−1)` | §2.4 | ✔ |
| 16 | Linear Light | `lLit` | `clamp01(Cb + 2Cs − 1)` | `Cs=0.5 → Cb` | ✔ |
| 17 | Pin Light | `pLit` | `Cs ≤ 0.5 → min(Cb, 2Cs)`; `Cs > 0.5 → max(Cb, 2Cs−1)` | `Cs=0.5 → Cb` | ✔ |
| 18 | Hard Mix | `hMix` | `(Cb + Cs ≥ 1) ? 1 : 0` | §2.4 | ✔ |
| 19 | Difference | `diff` | `\|Cb − Cs\|` | `Cs=0 → Cb`; `Cs=1 → 1−Cb` | ✔ |
| 20 | Exclusion | `smud` | `Cb + Cs − 2·Cb·Cs` | `Cs=0 → Cb`; `Cs=1 → 1−Cb` | ✔ |
| 21 | Subtract | `fsub` | `clamp01(Cb − Cs)` = `max(0, Cb − Cs)` | `Cs=0 → Cb` | ✔ |
| 22 | Divide | `fdiv` | §2.5 | `Cs=1 → Cb` | ✔ |
| 23 | Hue | `hue ` | `SetLum(SetSat(Cs, Sat(Cb)), Lum(Cb))` | §2.8 | ✘ |
| 24 | Saturation | `sat ` | `SetLum(SetSat(Cb, Sat(Cs)), Lum(Cb))` | §2.8 | ✘ |
| 25 | Color | `colr` | `SetLum(Cs, Lum(Cb))` | §2.8 | ✘ |
| 26 | Luminosity | `lum ` | `SetLum(Cb, Lum(Cs))` | §2.8 | ✘ |

The numbering in column 1 is the **normative shader permutation index** used by `PSY_BLEND_MODE` / `BLEND_MODE` in §10 and by the ADR-019 permutation key. It is stable and must not be renumbered.

**Branch-boundary note.** For Hard Light, Overlay, Vivid Light, Linear Light and Pin Light, both branches evaluate to `Cb` at the split point, so `<` versus `≤` produces identical output. R3 verified this numerically over the full 8-bit grid. Pick `≤` and stop thinking about it.

**Two traps R3 calls out explicitly.**
1. **`lbrn` is Linear Burn, not Subtract.** Several widely-copied GLSL libraries — including [`jamieowen/glsl-blend`](https://github.com/jamieowen/glsl-blend) — ship a function named `subtract` that computes `max(base + blend − 1, 0)`. That is Linear Burn. Photoshop's Subtract is `max(Cb − Cs, 0)` (§2.5).
2. **Difference is `|Cb − Cs|`.** Naive text extraction from the ISO PDF drops the absolute-value bars. Copying the extracted `cb − cs` produces negative values that then clamp to black.

### 2.2 Soft Light — use the cubic, not the sqrt

Four formulas circulate. Psyclone implements **(A), the W3C/PDF cubic form** ([ISO 32000-1 Table 136](https://opensource.adobe.com/dc-acrobat-sdk-docs/pdfstandards/PDF32000_2008.pdf); [Adobe Addendum 2006](https://printtechnologies.org/standards/files/pdf-reference-1.6-addendum-blend-modes.pdf)):

```
B(Cb,Cs) = Cb − (1 − 2Cs)·Cb·(1 − Cb)          if Cs ≤ 0.5
         = Cb + (2Cs − 1)·(D(Cb) − Cb)          if Cs > 0.5

D(x) = ((16x − 12)·x + 4)·x      if x ≤ 0.25
     = sqrt(x)                    if x > 0.25
```

The competing **(B) "Photoshop"/pure-sqrt form** (`2·Cb·Cs + Cb²·(1−2Cs)` / `2·Cb·(1−Cs) + sqrt(Cb)·(2Cs−1)`) is **mathematically identical to (A)** on the lower branch and on the upper branch whenever `Cb > 0.25`. The *only* divergence is `Cs > 0.5 ∧ Cb ≤ 0.25`, and it is not small: **maximum absolute difference 0.06609 = 16.85 of 255 levels**, at `Cb = 5/255, Cs = 1.0`. The cubic exists precisely to cap that: `sqrt` has unbounded slope at 0 and can amplify a near-black value arbitrarily, whereas `D(x) ≤ 4x` and `D` is `C¹`-continuous with `sqrt` at `x = 0.25` (`D(0.25) = 0.5`, `D'(0.25) = 1`).

**Why (A) is the right call**, in R3's order of evidential weight: Adobe itself published (A) in the Addendum, whose stated purpose was *"more complete documentation of their behavior"* with the note *"The behavior of the blend modes themselves has not changed"*; ISO 32000-1 Table 136 carries (A) verbatim; the W3C spec, edited by Rik Cabanier of Adobe with the explicit goal of matching Adobe's model, carries (A); and [Ryan Juckett's reverse-engineered HLSL](https://www.ryanjuckett.com/photoshop-blend-modes-in-hlsl/) — which he separately corrected *against Photoshop* for the dodge/burn edges — implements (A) including the `((16*base-12)*base+4)*base` cubic. The "Photoshop uses sqrt" claim traces to a single 2005-era [Pegtop/Delphi article](http://www.pegtop.net/delphi/articles/blendmodes/softlight.htm) reproduced uncritically by [Wikipedia](https://en.wikipedia.org/wiki/Blend_modes). **[UNVERIFIED]** whether some very old Photoshop version used (B).

Wikipedia additionally states the variation occurs where *"b ≤ 0.5 and a ≤ 0.25"* — **that is wrong**; `D()` appears only in the `Cs > 0.5` branch.

The Pegtop variant `(1−2Cs)·Cb² + 2·Cs·Cb` and the illusions.hu variant `Cb ^ (2^(2·(0.5−Cs)))` are third-party inventions, shipped by [Krita](https://docs.krita.org/en/reference_manual/blending_modes.html) as separately-labelled modes. **Do not use them.** §14.5 gives the four-way discriminating vectors; `B(0.25, 1.0) = 0.5` (the `C¹` junction) is the single best regression assert.

### 2.3 Color Burn / Color Dodge — the division-by-zero edges

Three definitions exist and they genuinely differ. Psyclone uses the **W3C ordering**, which guards on `Cb` **first**:

```
color-dodge:  if (Cb <= 0) B = 0
              else if (Cs >= 1) B = 1
              else B = min(1, Cb / (1 − Cs))

color-burn:   if (Cb >= 1) B = 1
              else if (Cs <= 0) B = 0
              else B = 1 − min(1, (1 − Cb) / Cs)
```

The PDF/ISO ordering guards on `Cs` only, and differs at **exactly two points** in the entire domain:

| Mode | `Cb` | `Cs` | PDF 32000-1 / Addendum | **W3C (ours)** |
|---|---|---|---|---|
| Color Dodge | 0 | 1 | 1 | **0** |
| Color Burn | 1 | 0 | 0 | **1** |

**Why W3C.** Juckett explicitly revised his implementation on 2021-11-08 *"to better match boundary conditions of PhotoShop"* to exactly this ordering. It is also the semantically coherent choice: Color Dodge's documented invariant is that *black stays black*, Color Burn's that *white stays white*, and the PDF ordering breaks both at the corner.

**Floating-point discipline (mandatory).** Do not write the guards as exact equality tests. Clamp inputs to `[0,1]` first, then use `Cb >= 1.0` / `Cs <= 0.0` style comparisons, and additionally floor the divisor with an epsilon so the *unselected* branch cannot manufacture an `inf`:

```
den = max(1 − Cs, EPS)      // EPS = 1e-6, chosen strictly below the 16-bit quantum 1/65535 ≈ 1.53e-5
```

Because `min(1, …)` clamps the quotient anyway, the epsilon changes no result for any input representable at 8- or 16-bit depth; it only prevents `inf`/`NaN` from entering the register. Note also that `min(1, …)` must be applied **before** the outer `1 −` in Color Burn.

### 2.4 Vivid Light / Linear Light / Pin Light / Hard Mix

**Vivid Light**, written out with the W3C dodge/burn edge semantics ([R3 §1.4](../research/R3-blend-modes-compositing.md)):

```
VividLight(Cb, Cs):
  if Cs <= 0.5:
      s = 2*Cs
      if Cb == 1: return 1            # burn: backdrop white is preserved
      if s  == 0: return 0            # Cs == 0  → hard black
      return 1 - min(1, (1 - Cb) / s)
  else:
      s = 2*Cs - 1
      if Cb == 0: return 0            # dodge: backdrop black is preserved
      if s  == 1: return 1            # Cs == 1  → hard white
      return min(1, Cb / (1 - s))
```

Simplified for `0 < Cs < 1`: `Cs < 0.5 → 1 − min(1, (1−Cb)/(2Cs))`; `Cs > 0.5 → min(1, Cb/(2−2Cs))`. Vivid Light clips aggressively: `B(0.5, 0.25) = 0` and `B(0.5, 0.75) = 1`.

> **[UNVERIFIED] — Vivid Light at exactly 100%.** Adobe bug [`13451081`](https://community.adobe.com/t5/photoshop-ecosystem-bugs/p-issue-with-vivid-light-possible-bug-or-intentional/idc-p/13451081) (Photoshop 24.1.0, marked *Won't Fix*, reported present since Photoshop 7.0): Vivid Light at exactly 100% fill/opacity in the Color-Dodge half produces visibly different output than at 99%, where 99% matches the textbook result. What the 100% path actually computes is not known. If bit-parity with Photoshop at 100% Vivid Light is required, budget for a discrepancy here. Registered as **OQ-05-03**.

**Linear Light.** `LinearBurn(Cb, 2Cs)` and `LinearDodge(Cb, 2Cs−1)` collapse to the same expression, so `clamp01(Cb + 2Cs − 1)` is exact for both branches. Neutral at `Cs = 0.5`.

**Pin Light.** The branch functions take a *doubled second argument*, not the doubled blend against the raw backdrop: `min(Cb, 2Cs)` / `max(Cb, 2Cs−1)`. Neutral at `Cs = 0.5`. Pin Light is the only contrast mode that is a pure selection — it never produces a value outside `{Cb, 2Cs, 2Cs−1}`.

**Hard Mix — two inequivalent definitions, and we use the additive one.** Adobe's own description (*"Adds the red, green and blue channel values of the blend color to the RGB values of the base color. If the resulting sum for a channel is 255 or greater, it receives a value of 255; if less than 255, a value of 0"*) gives `B = (Cb + Cs ≥ 1) ? 1 : 0`. Many implementations instead threshold Vivid Light: `B = (VividLight(Cb,Cs) < 0.5) ? 0 : 1`. R3 measured **89 disagreeing pairs** over the full 8-bit × 8-bit grid, all clustered on the `Cb + Cs ≈ 1` diagonal where the dodge/burn edge guards fire — e.g. at `Cb8=0, Cs8=255` the direct form gives `1.0` and the via-Vivid-Light form gives `0.0` (the `Cb == 0 → 0` dodge guard wins). **Use the direct additive threshold**: it matches Adobe's documented description and is branch-free. Discriminating asserts: `HardMix(0.5, 0.5) = 1` and `HardMix(0, 1) = 1`.

### 2.5 Divide / Subtract — Photoshop-specific

Neither is in PDF 32000-1 or W3C Compositing Level 1. Rik Cabanier proposed adding both to CSS in 2012 ([public-fx](https://lists.w3.org/Archives/Public/public-fx/2012JulSep/0153.html), *"These blend modes are not in the PDF spec"*); they were not adopted.

```
Subtract(Cb, Cs) = max(0, Cb − Cs)
Divide(Cb, Cs)   = (Cb <= 0) ? 0 : (Cs <= 0) ? 1 : min(1, Cb / Cs)
```

**Subtract** subtracts the *blend* from the *base* — source from backdrop — clamping at 0. Not commutative, and not Linear Burn (§2.1 trap 1). Neutral colour is black.

**Divide** divides base by blend. Neutral colour is white (`Cs = 1 → Cb`). Blending with black yields white, because the unbounded quotient clamps to 1.

> **[UNVERIFIED] — `Divide(0, 0)`.** Juckett's implementation returns `1` whenever `Cs = 0`, so `Divide(0,0) = 1` (white). [PhotoBlogStop's](https://photoblogstop.com/photoshop/photoshop-blend-modes-explained/) Photoshop-focused write-up asserts the opposite: *"blending any color with black yields white … with the exception of blacks, which stay black (because 0÷0 = 0)"*. Which Photoshop does is not established. **Psyclone guards `Cb` first**, giving `Divide(0,0) = 0`, because that mirrors the Color Dodge guard ordering and preserves "black stays black" — R3's recommended default. This is the **only** cell in §14's tables where our convention differs from R3's verification table, which used the `Cs`-only guard. Registered as **OQ-05-04**; the test suite must carry both expectations behind a flag.

### 2.6 Darker Color / Lighter Color — non-separable, whole-pixel

These select the **entire RGB triple atomically**, so the result always equals either `Cb` or `Cs` exactly and no new colours are ever synthesized — unlike Darken/Lighten, which mix channels from both operands. Neither exists in PDF or W3C; both are Photoshop-only.

```
DarkerColor(Cb, Cs)  = (L(Cb) <= L(Cs)) ? Cb : Cs
LighterColor(Cb, Cs) = (L(Cb) >  L(Cs)) ? Cb : Cs
```

**Which `L()`?** Adobe's own documentation says *"Compares the total of all channel values"* — i.e. `R+G+B`. **This is demonstrably wrong.** An Adobe forum test ([`9484300`](https://community.adobe.com/t5/photoshop/darker-color-blend-mode-behaviour/m-p/9484300)) with `Cb=(225,161,49)`, `Cs=(174,154,194)` gives sums 435 vs 522 — base darker, so base should display — but Photoshop displays the *blend*. So a weighted luminance is used.

> **[UNVERIFIED] — which weights.** Both PDF `Lum` `(0.3, 0.59, 0.11)` and Rec.709 `(0.2126, 0.7152, 0.0722)` predict Photoshop's observed answer on that test case; it does not discriminate. **Psyclone uses `Lum()`** — the same function as Luminosity/Color, which is the internally consistent choice and is what Juckett implements. R3 supplies four 8-bit pairs that give *opposite* answers under the two weightings and would settle it empirically; they are carried into §14.3 as `[UNVERIFIED]`-flagged discriminators. Registered as **OQ-05-05**.

> **[UNVERIFIED] — the tie comparator.** Juckett: *"I'm not sure if the implementation for Darker Color should use a `<` or `<=`."* Ties matter only when `L(Cb) == L(Cs)` with `Cb ≠ Cs`, which is rare but reachable in 8-bit. We use `<=` for Darker and `>` for Lighter, which makes the pair complementary — every input goes to exactly one of `{Cb, Cs}` and the two modes never both pick `Cs`.

### 2.7 Dissolve — the stochastic threshold, and how to seed it

Dissolve is **not** a blend function. It is a per-pixel stochastic **alpha quantizer** applied before compositing; the composite then runs with Normal.

```
t = threshold(x, y)               ∈ [0,1), fixed per document-pixel location
α_eff = (α_s_total > t) ? 1 : 0   where α_s_total = layerOpacity · fillOpacity · maskAlpha · pixelAlpha
Co = Normal composite with α_eff
```

Two consequences: no anti-aliasing survives (soft edges become speckle), and the threshold applies to the **combined** alpha, so a soft mask and a low opacity slider feed the same threshold.

> **[UNVERIFIED] — Photoshop's own mechanism.** Wikipedia (citing no primary source) describes a pseudo-random noise dither pattern generated once at application startup, with opacity selecting a level set of it. Adobe documents nothing, and the pattern is known *not* to round-trip: Adobe community thread [`1138020`](https://community.adobe.com/questions-712/ps-not-saving-dissolve-blend-mode-correctly-1138020) reports the dissolve pattern changing on save/reopen, consistent with a session-scoped, non-persisted seed.

**Psyclone's normative rule.** The threshold field is a deterministic function of the **document-space integer pixel coordinate** and a **per-layer seed**. Never a per-frame RNG, never screen coordinates. Hashing screen coordinates makes the pattern crawl under pan and zoom; a per-frame RNG makes it boil on every redraw and makes golden-image tests impossible.

**The hash — normative, bit-exact across Rust, WGSL and GLSL.** Coordinate mixing followed by the [`lowbias32`](https://github.com/skeeto/hash-prospector) finalizer:

```
u32 mix   = (u32(x) * 0x9E3779B9) ^ (u32(y) * 0x85EBCA6B) ^ (seed * 0xC2B2AE35)
u32 h     = lowbias32(mix)
f32 t     = f32(h >> 8) * (1.0 / 16777216.0)          // 24 bits → exactly representable in f32, t < 1.0

lowbias32(h):  h ^= h >> 16;  h *= 0x7feb352d;
               h ^= h >> 15;  h *= 0x846ca68b;
               h ^= h >> 16;  return h
```

Requirements this pins down: `x`, `y` are signed document-space integers reinterpreted bit-for-bit as `u32` (WGSL `bitcast<u32>`, GLSL `uint()` — which GLSL ES 3.00 defines as value-preserving modulo 2³², i.e. the two's-complement bit pattern — Rust `as u32`); all multiplications wrap (Rust must use `wrapping_mul`); the final shift takes the **high** 24 bits, because the low bits of a multiply-xorshift finalizer are the weakest. `seed` is `LayerId`-derived and stable across sessions, so a `.psy` round-trip reproduces the pattern exactly — an improvement over Photoshop, which does not.

**`lowbias32(0) = 0` is a fixed point**, so `seed = 0` makes the document origin `(0,0)` produce `t = 0` and therefore always opaque. **Normative: the per-layer seed is drawn from `[1, 2³²−1]` and is never 0.** Verified hash values are in §14.6 under `dissolve`.

**Blue-noise option.** R3 notes a blue-noise tile is visually closer to Photoshop's grain than white noise, while a Bayer matrix is *not* (it produces visible ordered structure Photoshop does not have). Psyclone therefore permits an alternative field: a precomputed 64×64 blue-noise tile indexed by `(x mod 64, y mod 64)` with a per-layer Cranley–Patterson rotation `(x + ox, y + oy)` derived from the seed. The default is the hash, because it has no tiling period. Which one better matches Photoshop is **[UNVERIFIED]**; registered as **OQ-05-06**.

**Dissolve under mip compositing.** This is a genuine interaction (§8.5). Dissolve is *defined* at mip level 0. At level `L`, the mathematically correct result is the box-average of the level-0 thresholded composite, whose expectation is exactly the un-thresholded Normal composite. Normative rule:

- `L = 0` — evaluate the threshold exactly.
- `L = 1, 2` — composite that layer's contribution at level 0 into a scratch page and box-downsample. Only Dissolve layers pay the 4ᴸ cost, and only over the dirty region.
- `L ≥ 3` — substitute the expectation, i.e. composite as Normal with the true fractional alpha.

The export and flatten paths always run at level 0, so this approximation is preview-only. Whether Photoshop shows a visible pop at the equivalent transition is **[UNVERIFIED]**; registered as **OQ-05-07**.

### 2.8 The non-separable four — full algorithm

Reproduced **verbatim** from ISO 32000-1:2008 §11.3.5 Table 137 and Adobe's 2006 Addendum. [W3C §10.2](https://www.w3.org/TR/compositing-1/) is character-identical.

```
Lum(C) = 0.3 × C_red + 0.59 × C_green + 0.11 × C_blue

ClipColor(C)
    L = Lum(C)
    n = min(C_red, C_green, C_blue)
    x = max(C_red, C_green, C_blue)
    if n < 0.0
        C_red   = L + (((C_red   − L) × L) / (L − n))
        C_green = L + (((C_green − L) × L) / (L − n))
        C_blue  = L + (((C_blue  − L) × L) / (L − n))
    if x > 1.0
        C_red   = L + (((C_red   − L) × (1 − L)) / (x − L))
        C_green = L + (((C_green − L) × (1 − L)) / (x − L))
        C_blue  = L + (((C_blue  − L) × (1 − L)) / (x − L))
    return C

SetLum(C, l)
    d = l − Lum(C)
    C_red   = C_red   + d
    C_green = C_green + d
    C_blue  = C_blue  + d
    return ClipColor(C)

Sat(C) = max(C_red, C_green, C_blue) − min(C_red, C_green, C_blue)

// subscripts min, mid, max refer to the components having the
// minimum, middle and maximum values UPON ENTRY to the function
SetSat(C, s)
    if C_max > C_min
        C_mid = (((C_mid − C_min) × s) / (C_max − C_min))
        C_max = s
    else
        C_mid = C_max = 0.0
    C_min = 0.0
    return C
```

```
Hue(Cb, Cs)        = SetLum(SetSat(Cs, Sat(Cb)), Lum(Cb))
Saturation(Cb, Cs) = SetLum(SetSat(Cb, Sat(Cs)), Lum(Cb))
Color(Cb, Cs)      = SetLum(Cs, Lum(Cb))
Luminosity(Cb, Cs) = SetLum(Cb, Lum(Cs))
```

**The coefficients are `0.3 / 0.59 / 0.11`** — Adobe's own, published in the Addendum and ISO 32000-1. They are a rounded NTSC/Rec.601 luma, **not** Rec.709 and **not** the sRGB relative-luminance coefficients. Critically, they are applied to the **gamma-encoded** channel values (§7), so this is *luma*, not luminance, despite the spec calling the function `Lum`. Most non-Photoshop editors implement these four modes on HSV or HSL and therefore **do not match Photoshop**.

#### Implementation notes and traps

- **`SetSat` must permute, not sort in place.** The min/mid/max identification is by value *on entry*; results must be written back to the original channel positions. Juckett's HLSL does this with an explicit 6-way swizzle dispatch. A naive `sort()` loses channel identity and produces wrong hues.
- **Psyclone uses a branch-free `SetSat` that is provably equivalent** to the pseudocode above and needs no permutation at all:

  ```
  SetSat(C, s):  mn = min(C); mx = max(C)
                 if mx <= mn: return (0,0,0)
                 return (C − mn) × (s / (mx − mn))
  ```

  Proof by inspection: the min channel maps to `0`; the max channel maps to `(mx−mn)·s/(mx−mn) = s`; the mid channel maps to `(mid−mn)·s/(mx−mn)` — exactly the three spec assignments. It is also tie-independent, so it sidesteps the "which of two equal channels is `mid`" ambiguity in the spec. Verified against the spec form over 200 000 random inputs plus forced-tie cases; maximum deviation `2.2 × 10⁻¹⁶`.
- **`ClipColor` division by zero.** `L − n = 0` requires all three channels equal to `L`, but then `n < 0` implies `L < 0`, impossible for `l ∈ [0,1]`; similarly `x − L = 0` contradicts `x > 1`. Both denominators are provably nonzero **given exact arithmetic**. In float, guard anyway (`max(L − n, EPS)`), because an `l` of `1.0 + 1 ulp` from a filtered texture breaks the proof.
- **Order of the two clip branches matters.** The spec applies the `n < 0` fixup first, then re-tests `x > 1` on the **already-modified** `C`, using the `L` and `x` captured **before** the first branch. Do not compute both corrections from the original values, and do not recompute `x`.
- **Both clip branches can fire** for a high-chroma colour pushed to an extreme luminance.
- **`SetLum` is luminance-exact**: after `ClipColor`, `Lum(result) == l` still holds, because the clip is a scaling toward the neutral axis *about `L`*, which preserves `Lum`. This is INV-C5, and it is why Luminosity is idempotent in luminance.

Helper asserts for the test suite: `Lum((0.2,0.6,0.9)) = 0.513`; `Sat((0.2,0.6,0.9)) = 0.7`; `SetLum((1,0,0), 0.9) = (1.0, 0.857143, 0.857143)` (fires `x > 1`); `SetLum((0,0,1), 0.05) = (0.0, 0.0, 0.454545)` (fires `n < 0`); `SetLum((1,1,1), 0.5) = (0.5,0.5,0.5)`.

---

## 3. Opacity vs Fill

Both are `[0,1]` multipliers on the layer, stored as `u8` in [`BlendParams`](./04-Document-Model.md) §4. Adobe's distinction: **Opacity** scales the layer *and its layer effects*; **Fill Opacity** scales *"only pixels, shapes, or text on a layer without affecting the opacity of layer effects such as drop shadows."*

For **19 of the 27 modes, `40% Fill` and `40% Opacity` are pixel-identical** when no layer effects are present. For **8 modes they are not**:

> **The Special 8:** Color Burn `idiv` · Linear Burn `lbrn` · Color Dodge `div ` · Linear Dodge (Add) `lddg` · Vivid Light `vLit` · Linear Light `lLit` · Hard Mix `hMix` · Difference `diff`

**What differs.** Opacity behaves as the standard `αs` in §1.3 — it linearly interpolates between backdrop and the fully-blended result:

```
Opacity:  Co = (1 − o)·Cb + o·B(Cb, Cs)          [opaque-backdrop case]
```

Fill, for these 8 modes, instead **modulates the blend function's input**, so the mode's characteristic nonlinearity is scaled rather than crossfaded, producing a result that is *not on the straight line* between `Cb` and `B(Cb, Cs)`. The empirical signature is Hard Mix: at Fill 50% it produces a graded posterization with more than 8 colours, whereas at Opacity 50% it produces a 50% crossfade of the 8-colour hard result. PhotoBlogStop: *"If you reduce the Fill Opacity when using this mode, the number of colors in the image [increases]."* A pure output crossfade cannot do that. Adobe's own wording for `tsly = 0` corroborates the mechanism: *"treated in the same way as fill opacity including modulating blend modes."*

> **[UNVERIFIED] — the exact Fill formula for the Special 8 is not published by Adobe, and R3 found no reliable reverse-engineering of it.** R3's explicit instruction is: **do not guess a single closed form.** The 8 modes likely have individually-tuned scalings; the Vivid Light 100%-vs-99% anomaly (§2.4) is direct evidence that the Fill path is a separate code path with its own discontinuity at 1.0.

**Normative decision for Psyclone.**

| Case | Rule |
|---|---|
| Opacity, all 27 modes | `αs ← αs × opacity`, per §1.3. Exact. |
| Fill, the 19 non-special modes | Identical to Opacity: `αs ← αs × fill`. Exact. |
| Fill, the Special 8 | Pass `fill` **into the blend kernel as a third argument** and mark the result a known-divergent area. Ship a per-mode calibration LUT derived from measurement against Photoshop, not an invented formula. Until such a LUT exists, `B_fill(Cb, Cs, f) = B(Cb, Cs)` with `αs ← αs × f`, and the divergence is documented in release notes rather than hidden. |
| Fill and layer effects | Fill scales the layer's own pixels only; effects are scaled by Opacity alone. See §12.2 for where in the order this happens. |

**Corroborating implementation evidence.** Photopea's composite shader ([R1 §1.4](../research/R1-photopea-gimp-krita.md)) carries separate `alpha` and `fill` uniforms and passes `fill` **into** the blend function — `BB(src.xyz, tgt.xyz, (1.0+as-ccf)*fill)` — rather than applying it to the output, while the output-alpha term uses `as*fill`. That is an independent implementation reaching the same structural conclusion R3 does, and it is why the kernel signature in §10 takes `f` even though the default body ignores it. It is not evidence about the *formula*. Registered as **OQ-05-08**.

**Interaction with Knockout.** Setting base Fill = 0 with Knockout is the standard "cut a hole and show only the clipped content" idiom (§4.4, §5).

---

## 4. Groups, isolation, knockout, pass-through

### 4.1 The transparency-group recurrence

ISO 32000-1:2008 §11.4.4, for a group `G` with elements `E₁…Eₙ`. `Union(b, s) = 1 − (1−b)(1−s) = b + s − b·s`.

```
Initialization:  f_g0 = α_g0 = 0.0
                 (C₀, α₀) = the group's backdrop        // α₀ = 0 if the group is ISOLATED

For each Eᵢ:
    ⟨Cs_i, f_j_i, α_j_i⟩ = Composite(C_{i−1}, α_{i−1}, Eᵢ)   if Eᵢ is a group
                         = intrinsic colour, shape, shape×opacity of Eᵢ   otherwise

    f_s_i = f_j_i × f_m_i × f_k_i
    α_s_i = α_j_i × (f_m_i × q_m_i) × (f_k_i × q_k_i)

    f_g_i = Union(f_g_{i−1}, f_s_i)
    α_g_i = Union(α_g_{i−1}, α_s_i)
    α_i   = Union(α₀, α_g_i)

    C_i = (1 − α_s_i/α_i)·C_{i−1} + (α_s_i/α_i)·[ (1 − α_{i−1})·Cs_i + α_{i−1}·B_i(C_{i−1}, Cs_i) ]

Result:
    C = C_n + (C_n − C₀) × (α₀/α_g_n − α₀)
    f = f_g_n
    α = α_g_n
```

The `Result` line is **backdrop removal**, and it is almost always the thing that is wrong in third-party implementations. ISO 32000-1 NOTE 3: *"these formulas remove the contribution of the group backdrop from the computed results. This ensures that when the group is subsequently composited with that backdrop (possibly with additional shape or opacity inputs or a different blend mode), the backdrop's contribution is included only once."* The intuitive form from the same note:

```
φ_b = ((1 − α_g_n) × α₀) / Union(α₀, α_g_n)     // "backdrop fraction"
C   = (C_n − φ_b × C₀) / (1 − φ_b)
```

**The group tracks two alpha accumulators and conflating them is a bug:** `α_g_i` is group-only, excludes the backdrop, and becomes the group's result alpha; `α_i` includes the backdrop and is used *only* inside the colour recurrence.

### 4.2 Isolated groups

ISO 32000-1 §11.4.5 — exactly one line changes: `α₀ = 0.0` if the group is isolated. With `α₀ = 0` the backdrop-removal term vanishes and `C = C_n`. Practically: **a Multiply layer inside an isolated group darkens only its siblings, not the page behind the group.**

Isolation is **not a stored PSD flag**. Per [04 §4.3](./04-Document-Model.md), `GroupLayer.isolated` is derived: a group is isolated iff its blend mode is not `pass`, because Photoshop forces isolation on any non-pass-through group ([R3 §4.5](../research/R3-blend-modes-compositing.md)). This is why switching a group from Pass Through to *Normal* visibly changes the render even though "Normal" sounds like a no-op.

### 4.3 Group invariance — the theorem the caches depend on

ISO 32000-1 §11.4.4 NOTE 5: grouping is a **no-op iff both** hold:

1. the group is **non-isolated** and has the **same knockout attribute** as its parent, **and**
2. the group is composited with **Normal** blend mode and shape/opacity inputs of **1.0**.

This is exactly the definition of Pass Through (§4.5), and it is the formal basis for INV-C4 and for the caching predicate in §8.6.

### 4.4 Knockout groups

ISO 32000-1 §11.4.6: *"In a knockout group, each individual element shall be composited with the group's initial backdrop rather than with the stack of preceding elements in the group… At any given point, only the topmost object enclosing the point shall contribute."*

A subscript `b` selects which prior result serves as backdrop: `b = 0` in a knockout group, `b = i−1` otherwise. For **fractional** shape the computation is two-stage:

```
(a) composite source with the group's INITIAL backdrop, using source shape ≡ 1.0:
    α_t = Union(α_g_b, q_s_i)
    C_t = (1 − q_s_i)·α_b·C_b + q_s_i·[ (1 − α_b)·Cs_i + α_b·B_i(C_b, Cs_i) ]

(b) weighted-average that against the IMMEDIATE backdrop, weight = source shape:
    α_g_i = (1 − f_s_i)·α_g_{i−1} + f_s_i·α_t
    α_i   = Union(α₀, α_g_i)
    C_i   = [ (1 − f_s_i)·α_{i−1}·C_{i−1} + f_s_i·C_t ] / α_i
```

Isolation and knockout are **independent** attributes — four combinations, all legal. ISO 32000-1 NOTE 6 is a genuine trap: *"When a non-isolated group is nested within a knockout group, the initial backdrop of the inner group is the same as that of the outer group; it is not the immediate backdrop of the inner group."*

**Photoshop's Knockout mapped onto this.** Photoshop's Knockout is not an attribute of the layer's own group; it is a per-layer instruction to punch through to a named level. CreativePro (Photoshop 6 era, still accurate): *"The Shallow and Deep settings have the same effect on a layer unless that layer is part of a layer set. In which case, the Shallow setting knocks out all the layers until it reaches the first layer outside the set. The Deep setting knocks out to the Background of the image whether the layer is part of a layer set or not."*

| Photoshop | PDF equivalent | Psyclone |
|---|---|---|
| **None** | ordinary non-knockout stacking | `b = i−1` |
| **Shallow** | the layer's enclosing group behaves as a knockout group, initial backdrop = that group's backdrop | `b = 0` at the nearest enclosing `GroupLayer` |
| **Deep** | the knockout target is the page group's initial backdrop; knockout propagates through every enclosing group | `b = 0` at the document root |

The visible effect: with Fill Opacity < 100% and Knockout set, the layer's shape carves a hole through everything below it down to the knockout level, revealing the Background (or transparency if there is none). This is precisely the two-stage fractional-knockout formula with `f_s` = the layer's shape and `q_s` = its fill opacity.

> **[UNVERIFIED] — the `knko` byte encoding.** The published Adobe table says *"Knockout: boolean"*; implementations read `0 = None, 1 = Shallow, 2 = Deep`. [04 §4.3](./04-Document-Model.md) stores the semantic enum and round-trips the raw byte in `unknownData` when it is not 0/1/2.

### 4.5 Pass-through groups — why they are hard

A pass-through group is **not a transparency group at all** in the compositing sense. It is the invariance case of §4.3: non-isolated, non-knockout, Normal, opacity 1. Its children composite directly against the page backdrop, so a Multiply layer inside a pass-through group multiplies with everything below the *group*. Adjustment layers inside pass-through groups are the main reason the feature exists — a Curves layer inside one affects everything below the group, whereas inside an isolated (Normal) group it affects only its group siblings.

Four things make it hard, and each needs an explicit answer.

**(1) It cannot be evaluated as a sub-render.** You cannot rasterize the group to an offscreen buffer and then composite it: the children need live access to the accumulating page backdrop. A pass-through group is a *flattening annotation*, not a compositing node. **Psyclone splices its children into the parent's element list** at graph-build time (`flattenPassThrough` in §4.7).

**(2) Group opacity and group masks on a pass-through group are contradictory** — and Photoshop lets you set them anyway. Any group opacity < 100% or any group mask breaks the invariance conditions of §4.3, so the group is no longer a no-op, yet it is also not a transparency group. Photoshop resolves this by **applying them to each child**, which is *not* the same as applying them to the flattened group.

> **Normative: Psyclone matches Photoshop.** When a pass-through group carries opacity `q_G < 1`, a layer mask `m_G`, or a vector mask, the splice distributes them onto each spliced child:
> ```
> for each child E spliced out of pass-through group G:
>     E.opacity   ← E.opacity × q_G
>     E.maskAlpha ← E.maskAlpha × m_G(x,y) × v_G(x,y)      // resampled into the child's frame
> ```
> This is applied **before** each child's own blend function, so a Multiply child at 50% group opacity multiplies at 50% strength against the page — not "multiplies fully, then fades". It is mathematically distinct from wrapping the group, and it is the behaviour to match. A group mask distributed this way must be evaluated in the *group's* coordinate space and sampled per child; it is **not** intersected with each child's own mask before feathering, because feather is spatial (§6.2).

**(3) Pass-through with a non-Normal blend mode is not representable in PSD, and has no PDF form.** In the file, `lsct` carries both the folder type and a blend-mode 4CC, and `pass` occupies that slot — so "pass-through + Multiply" is mutually exclusive in the UI and in the format. [04 §4.1](./04-Document-Model.md) enforces this as INV-12: `pass` is legal only on a `GroupLayer`, and a `GroupLayer` has exactly one blend mode.

> **Normative: the combination is rejected at the model boundary, not silently reinterpreted.** If an importer (from a non-PSD format, or a future round-trip) presents a pass-through group with a non-Normal mode, Psyclone **materializes it as an isolated group carrying that mode**, records the substitution in `UnknownData`, and surfaces it as a lossy-conversion warning. The alternative — applying the mode per child — diverges from both Photoshop and PDF and is forbidden. There is no PDF representation of this construct; PDF must materialize it as a group, which changes the result. Flag it as lossy on export.

**(4) Known Photoshop bug worth a regression test.** Adobe bug [`15474990`](https://community.adobe.com/t5/photoshop-ecosystem-bugs/quot-pass-through-quot-groups-don-t-work-in-rgb-gamma-1-00-blending-mode/idi-p/15474990) (Photoshop 26.10.0): with *Blend RGB Colors Using Gamma 1.00* enabled, *"Pass Through groups don't actually pass through, they modify alpha from 50% to 25%"* — a 50%-opacity child renders as if 25%. Squaring behaviour, consistent with alpha being gamma-transformed twice. Since §7 exposes that toggle, **Psyclone must not reproduce this**: alpha is never gamma-encoded (§7.4 rule 9). Carry it as an explicit negative test.

### 4.6 The recursive composite algorithm

```mermaid
flowchart TD
    A["compositeGroup(G, backdrop C0/a0, knockoutMode)"] --> B{"G is pass-through?"}
    B -- yes --> C["splice children into parent list<br/>distribute G.opacity and G.mask onto each child<br/>(§4.5 rule 2) — no sub-render"]
    B -- no --> D["isolated = G.blendMode != 'pass'<br/>alpha0 = isolated ? 0 : a0<br/>C_acc = isolated ? 0 : C0"]
    D --> E["build element list:<br/>group consecutive clipping runs (§5)<br/>into single ClippedRun elements"]
    E --> F{"more elements?"}
    F -- yes --> G{"element kind"}
    G -- "GroupLayer" --> H["recurse: compositeGroup(child, C_acc/a_acc)"]
    G -- "ClippedRun" --> I["compositeClippedRun (§5.3)"]
    G -- "AdjustmentLayer" --> J["evaluate kernel over C_acc<br/>(reads backdrop — never cacheable)"]
    G -- "PixelLayer / Fill / Shape / Text / SmartObject" --> K["rasterize + layer effects (§12.2)"]
    H --> L["alpha chain §6.1 → alpha_s, shape f_s"]
    I --> L
    J --> L
    K --> L
    L --> M{"knockout active?"}
    M -- no --> N["C_acc = generalComposite(C_acc, a_acc, Cs, alpha_s, B_i)"]
    M -- yes --> O["two-stage fractional knockout §4.4<br/>backdrop = group initial backdrop"]
    N --> P["a_g = Union(a_g, alpha_s)<br/>a_acc = Union(alpha0, a_g)"]
    O --> P
    P --> F
    F -- no --> Q{"isolated?"}
    Q -- no --> R["backdrop removal:<br/>C = C_n + (C_n - C0)*(alpha0/a_g - alpha0)"]
    Q -- yes --> S["C = C_n"]
    R --> T["apply G.blendMode, G.opacity, G.mask<br/>as ONE element into the parent"]
    S --> T
    C --> T
```

### 4.7 Pseudocode

```
// Result carries colour (STRAIGHT), group-only alpha, and shape — three values, per §1.2.
struct Composited { C: vec3, alphaG: f32, shape: f32 }

fn compositeGroup(G: Group, C0: vec3, a0: f32, ko: KnockoutCtx, ctx: Ctx) -> Composited {

    // ---- Pass-through is a splice, not a sub-render (§4.5) ----
    if G.blendMode == 'pass' {
        // Caller must have flattened; assert rather than handle, so the invariant is visible.
        unreachable("pass-through groups are flattened by buildElements()")
    }

    let isolated = true                       // non-'pass' group ⇒ isolated (04 §4.3, INV-13)
    let alpha0   = isolated ? 0.0 : a0
    let Cbase    = isolated ? vec3(0) : C0

    var C   = Cbase                           // running colour, straight
    var aG  = 0.0                             // group-only alpha (excludes backdrop)
    var fG  = 0.0                             // group-only shape
    var a   = union(alpha0, aG)               // includes backdrop; colour recurrence only

    // Knockout target for children of THIS group.
    // Deep propagates unchanged to the root; Shallow stops here. ISO NOTE 6: a non-isolated
    // child group inherits the OUTER initial backdrop, not its own immediate one.
    let koInit = (Cbase, alpha0)

    for E in buildElements(G, ctx) {          // §4.8: flattens pass-through, groups clipped runs
        // ---- 1. produce the element's intrinsic colour, shape and opacity ----
        let (Cs, fj, aj) = match E {
            Group(g)        => { let r = compositeGroup(g, C, a, ko.descend(g), ctx);
                                 (r.C, r.shape, r.alphaG) }
            ClippedRun(r)   => compositeClippedRun(r, C, a, ctx)          // §5.3
            Adjustment(adj) => (evalAdjustment(adj, C, ctx), 1.0, 1.0)    // reads the backdrop
            Leaf(l)         => rasterizeWithEffects(l, ctx)               // §12.2
        }

        // ---- 2. alpha chain (§6.1). tsly routes layer alpha into shape or opacity. ----
        let (fm, qm) = maskFactors(E, ctx)          // layer mask x vector mask, density+feather
        let (fk, qk) = clipFactors(E, ctx)          // clipping shape from the run's base, if any
        let k        = blendIfFactor(E, Cs, C, ctx) // §6.3, multiplies shape
        var fs = fj * fm * fk * k
        var as = aj * (fm * qm) * (fk * qk) * k * (E.opacity/255) * (E.fillOpacity/255)

        if E.blendMode == 'diss' {                   // §2.7 — quantize AFTER the whole chain
            as = (as > dissolveThreshold(ctx.docXY, E.seed)) ? 1.0 : 0.0
        }

        // ---- 3. composite ----
        if ko.activeFor(E) {
            // two-stage fractional knockout (§4.4)
            let (Cb_k, ab_k) = koInit
            let at = union(aG_at_b, qs(E))
            let Ct = (1-qs(E))*ab_k*Cb_k
                   + qs(E)*((1-ab_k)*Cs + ab_k*blend(E.blendMode, Cb_k, Cs, E.fill))
            let aGnew = (1-fs)*aG + fs*at
            a  = union(alpha0, aGnew)
            C  = ((1-fs)*aPrev*C + fs*Ct) / max(a, EPS)
            aG = aGnew
        } else {
            let B  = blend(E.blendMode, C, Cs, E.fill)
            let Cr = (1 - a)*Cs + a*B                 // §1.3 blend step, uses INCLUSIVE alpha
            let ao = as + a*(1 - as)
            C  = (ao <= 0) ? vec3(0) : (as*Cr + a*C*(1 - as)) / ao
            aG = union(aG, as)
            a  = union(alpha0, aG)
        }
        fG = union(fG, fs)
    }

    // ---- 4. backdrop removal (§4.1) ----
    if !isolated && a0 > 0 {
        let phi = ((1 - aG) * alpha0) / max(union(alpha0, aG), EPS)
        C = (C - phi * C0) / max(1 - phi, EPS)
    }

    return Composited { C, alphaG: aG, shape: fG }
}
```

`compositeGroup` returns the group's contribution as a *single element*; the caller then applies the group's own blend mode, opacity, mask and knockout through exactly the same alpha chain used for a leaf layer. That symmetry is the point of the design: there is one composite step, used everywhere.

### 4.8 `buildElements` — the one place structure is rewritten

```
fn buildElements(G, ctx) -> [Element] {
    var out = []
    var i = 0
    let kids = G.children                       // bottom-to-top order
    while i < kids.len() {
        let k = kids[i]
        if k is GroupLayer && k.blendMode == 'pass' {
            // §4.5(1): splice. §4.5(2): distribute opacity and masks onto each child.
            for c in buildElements(k, ctx) {
                out.push(c.withOpacity(c.opacity * k.opacity/255)
                          .withExtraMask(k.mask, k.vectorMask, frame: k.space))
            }
        } else if !k.clipping && runAbove(kids, i).len() > 0 {
            out.push(ClippedRun { base: k, clipped: runAbove(kids, i) })   // §5
            i += runAbove(kids, i).len()
        } else {
            out.push(Leaf(k))
        }
        i += 1
    }
    return out
}
```

Nested pass-through groups flatten transitively, and the opacity/mask distribution composes multiplicatively down the chain — which is the correct reading of "applies them to each child" when the children are themselves pass-through groups.

**Related PSD controls, for completeness** (all in [04 §4](./04-Document-Model.md)):

| Control | PSD key | Effect |
|---|---|---|
| Blend Interior Effects as Group | `infx`, default **off** | **Off:** interior effects (Inner Glow/Shadow, Satin, Color/Gradient/Pattern Overlay) composite with their own modes onto the layer fill; the layer's mode then applies to the whole result. **On:** fill + interior effects are flattened into an isolated sub-group first, and the layer's mode applies to that. |
| Transparency Shapes Layer | `tsly`, default **on** | `1` routes the layer's alpha into shape `f`; `0` routes it into opacity `q`, *"treated in the same way as fill opacity including modulating blend modes"*, so effects extend to the full layer bounds instead of being clipped to the pixels. |
| Layer/Vector Mask Hides Effects | `lmgm` / `vmgm` | `0` = mask multiplies **shape before effects are generated** (effects follow the masked silhouette); `1` = mask multiplies **the composited layer+effects** at the end, as a final crossfade. For old files lacking the key, the mask's *link status* is used instead. |

---

## 5. Clipping masks

### 5.1 Semantics

A clipping mask is a **run of consecutive layers** marked `clipping = true` ("non-base"), sitting above a `clipping = false` **base**. Adobe: *"the bottommost layer, or base layer, of a clipping mask clips the content of the layers above it."*

1. **Shape.** The base layer's **transparency (alpha)** — not its colour, not its mask separately — is the clipping shape for the whole run. Every clipped layer's effective shape is multiplied by `α_base`. The base's layer mask and vector mask contribute because they are already folded into `α_base`.
2. **The clipped run composites onto the base's *fill*, not onto the page.** The base's own pixels are the backdrop for the first clipped layer. A Multiply clipped layer multiplies with the base layer's colours.
3. **The result is then composited into the page using the base layer's blend mode, opacity and shape.** This is the non-obvious part: **the base layer's blend mode governs how the entire clipped stack meets the backdrop.**
4. **`Blend Clipped Layers as Group` (`clbl`, default ON)** controls step 3.
5. **Fill Opacity of the base** scales the base's contribution and — with `clbl` ON — the whole group. Base Fill = 0 with Knockout is the "cut a hole, show only clipped content" idiom.
6. **Base layer effects render *outside* the clipped content, at the group level**; effects on clipped layers are clipped.
7. **The base's layer mask clips the run; a mask on a clipped layer does not affect its siblings.**

### 5.2 `clbl` ON vs OFF

| | `clbl` = ON (default) | `clbl` = OFF |
|---|---|---|
| Structure | base + run flattened into an **isolated group** whose blend mode, opacity and shape come from the base | base is an ordinary layer; clipped layers become ordinary siblings in the parent stack |
| Blend applications | two — each clipped layer's own mode against the accumulating clipped stack, then the base's mode against the page | one per layer; the base's mode applies **only to the base's own pixels** |
| Clipped layers' backdrop | the base's fill, then the accumulating run | the **page backdrop**, clipped to `α_base` |
| PDF mapping | isolated transparency group `{base, clipped₁…ₙ}`, group mode = base's mode, group opacity = base's opacity, plus a soft mask of shape `α_base` | siblings each carrying `α_base` as an extra soft-mask shape factor |

CreativePro: `clbl` *"causes the blending mode of the base layer to be applied to all other layers in the clipping group in addition to their own blending modes."*

### 5.3 Pseudocode

```
fn compositeClippedRun(R: ClippedRun, C0: vec3, a0: f32, ctx: Ctx) -> (vec3, f32, f32) {
    let base = R.base

    // The base's own alpha chain WITHOUT its blend mode, opacity or fill — those are
    // applied once, at the end, to the whole run (clbl ON) or to the base alone (clbl OFF).
    let (Cbase, aBaseShape) = rasterizeFillOnly(base, ctx)   // pixel alpha x layer mask x vector mask
    let clipShape = aBaseShape                                // rule 1

    if base.blendClippedAsGroup {                             // ---- clbl ON ----
        // Isolated sub-group: initial backdrop is transparent, so blend modes inside the
        // run cannot see the page. The base's own FILL is element 1 of that group.
        var C  = Cbase
        var aG = aBaseShape * (base.fillOpacity/255)
        for L in R.clipped {                                  // bottom-to-top
            let (Cs, fj, aj) = rasterizeWithEffects(L, ctx)
            let as = aj * maskAlpha(L,ctx) * clipShape
                        * (L.opacity/255) * (L.fillOpacity/255) * blendIfFactor(L, Cs, C, ctx)
            let B  = blend(L.blendMode, C, Cs, L.fill)
            let Cr = (1 - aG)*Cs + aG*B
            let ao = as + aG*(1 - as)
            C  = (ao <= 0) ? vec3(0) : (as*Cr + aG*C*(1 - as)) / ao
            aG = ao
        }
        // Base effects render OUTSIDE the clipped content, at group level (rule 6).
        let (Cg, ag) = applyBaseEffects(base, C, aG, ctx)
        // The whole group now enters the page with the BASE's mode/opacity/shape (rule 3).
        return (Cg, aBaseShape, ag * (base.opacity/255))

    } else {                                                  // ---- clbl OFF ----
        // The base is an ordinary element; the clipped layers are ordinary siblings
        // carrying clipShape as an extra shape factor. Caller composites them in order.
        emitAsSiblings(base, R.clipped, extraShape: clipShape)
        unreachable("clbl=OFF is rewritten in buildElements, not composited here")
    }
}
```

**Note the return signature.** `clbl` ON returns *shape* = `aBaseShape` and *opacity* = the group's alpha times the base's Opacity — kept separate because the base's blend mode is applied by the caller through the ordinary element path, so there is exactly one blend-composite implementation.

### 5.4 The non-obvious case: a clipped run above a non-Normal base

This is the case implementers get wrong. Suppose the base has mode **Multiply** and a clipped layer above it has mode **Screen**, `clbl` ON.

1. The Screen layer blends against the **base's own colours** — not against the page. `Screen(Cbase, Cs)`.
2. The flattened result of `{base fill, screened layer}` is then **multiplied** into the page.

So the Screen never touches the page directly, and the Multiply applies to the *screened* result rather than to the base's raw pixels. Setting the base's mode to Normal and the clipped layer's mode to Multiply is a **different** render from the reverse, and neither equals compositing the two as ordinary siblings.

With `clbl` **OFF**, the same document renders differently again: the base multiplies into the page on its own, and the Screen layer screens against the **page** (clipped to `α_base`), so the page's content shows through the screen operation. Any test corpus must cover the 2 × 2 of `{base mode Normal, non-Normal} × {clbl ON, OFF}`.

> **Known interaction bug worth a test.** Adobe bug [`657703`](https://community.adobe.com/bug-reports-711/p-blend-if-stops-working-when-there-is-a-clipped-layer-on-the-group-657703): *"Blend If stops working when there is a clipped layer on the group."* If chasing parity, test Blend If + clipping together. Whether to reproduce Photoshop's bug or the correct behaviour is **OQ-05-09**; the default is correct behaviour with a note.

---

## 6. Masks & blend-if

### 6.1 The alpha chain — one formula

All mask sources multiply. For a layer, in evaluation order:

```
α_shape   = pixelAlpha(x,y) × layerMask'(x,y) × vectorMask'(x,y) × clipShape(x,y)
α_opacity = fillOpacity × layerOpacity
α_s       = α_shape × α_opacity × blendIf(x,y)

where  layerMask'  = density(feather(rawLayerMask))          // §6.2
       vectorMask' = density(feather(rasterize(path)))
       clipShape   = α_base if the layer is in a clipped run, else 1
```

Everything is in `[0,1]`, accumulated in `f32`, and `round()` happens **only at final output**. The three spatial sources — layer transparency, layer mask, vector mask — are strictly multiplicative and commutative; Photoshop shows them as separate thumbnails but they collapse to one shape factor. `tsly = 0` moves the layer's own alpha from the `α_shape` product into `α_opacity` (§4.8).

### 6.2 Mask density and feather

Stored **per mask** in the PSD Mask Parameters block (present only if `Flags bit 4` is set): user mask density (1 byte), user mask feather (8-byte double), vector mask density, vector mask feather. See [04 §7](./04-Document-Model.md) for the `LayerMask` type.

```
feather:  m_f = gaussian(m, radiusPx)            // radius is a double, evaluated at render time
density:  m'  = 1 − d·(1 − m_f),  d = D/255      // D=255 → m' = m_f ;  D=0 → m' = 1 (mask off)
```

Density is a non-destructive **floor** on the mask: it raises the black point so a fully-masked pixel is no longer fully hidden.

> **[UNVERIFIED] — whether Photoshop applies density before or after feather.** R3: *"the natural order (and the one implied by the parameter grouping) is feather first, then density, since density is a range remap and feather is a spatial blur."* Psyclone implements **feather → density**, as written above. Registered as **OQ-05-10**. The two differ: `density(feather(m)) ≠ feather(density(m))` wherever the feather kernel spans the density floor, because the floor is affine and the blur is not applied to the constant term identically at boundaries.

Feather is a dirty-region *expander* on the mask channel — see §8.4.

### 6.3 Blend If

**Storage.** Layer blending ranges: a composite-gray source range ("This Layer"), a composite-gray destination range ("Underlying Layer"), then per-channel source and destination ranges. Each range is **four `uint8`**: `blackLo, blackHi, whiteLo, whiteHi`. That is exactly the split-slider UI — Alt/Option-dragging a triangle splits it, and the two halves are the two bytes. Unsplit sliders have `blackLo == blackHi` and `whiteLo == whiteHi`, giving a hard, aliased cutoff; split sliders give a linear ramp, which is why everyone splits them.

**Math** ([R3 §6.4](../research/R3-blend-modes-compositing.md)):

```
v = gray(pixel) ∈ [0,255]        // "gray" = the composite gray; per-channel ranges use that channel

if v <= blackLo:               k_lo = 0
elif v >= blackHi:             k_lo = 1
else:                          k_lo = (v − blackLo) / (blackHi − blackLo)

if v >= whiteHi:               k_hi = 0
elif v <= whiteLo:             k_hi = 1
else:                          k_hi = (whiteHi − v) / (whiteHi − whiteLo)

k = k_lo × k_hi

α_s ← α_s × k_thisLayer(v_source) × k_underlying(v_backdrop)
```

Defaults `blackLo = blackHi = 0`, `whiteLo = whiteHi = 255` give `k ≡ 1`. **Guard the division** when `blackHi == blackLo` (unsplit) — the branch above already does, but a vectorized shader must floor the denominator (§10).

> **[UNVERIFIED], four separate points.** R3 lists them and none is settled by Adobe: (a) whether the ramp is exactly linear in the 0–255 encoded value or has a gamma applied; (b) the exact definition of "composite gray" — most likely the same `Lum()` used elsewhere, but plausibly a simple average or the max channel; (c) whether Blend If multiplies **shape** (and therefore affects effects) or is a final crossfade; (d) whether the per-channel ranges multiply with the composite-gray range or override it. **Psyclone implements the standard reconstruction**: linear in the encoded value, `Lum()` gray, multiplied into **shape**, per-channel ranges multiplying with the composite-gray range. This matches observed behaviour, and Photopea implements Blend If entirely in-shader as `uniform vec4 blIf[10]` ([R1 §1.4](../research/R1-photopea-gimp-krita.md)), which is consistent with a shape multiplier. Registered as **OQ-05-11**.

**Blend If reads the backdrop**, which makes any layer with a non-default "Underlying Layer" range **backdrop-dependent** and therefore uncacheable in the above-cache (§8.6). That is the single most important consequence of this feature for performance.

### 6.4 Which control does what

| Control | Multiplies | Affects effects? | Storage |
|---|---|---|---|
| Layer transparency | shape `f` (or opacity `q` if `tsly=0`) | yes — generates them | channel −1 |
| Layer mask | shape `f` (or final crossfade if `lmgm=1`) | per `lmgm` | channel −2 + Layer mask data |
| Vector mask | shape `f` (or final crossfade if `vmgm=1`) | per `vmgm` | `vmsk`/`vsms` + `vmgm` |
| Mask Density | remaps mask range | — | Mask Parameters bits 0/2 |
| Mask Feather | blurs mask | — | Mask Parameters bits 1/3 |
| Fill Opacity | opacity `q`; modulates `B()` for the Special 8 | **no** | `iOpa` **[UNVERIFIED key]** |
| Opacity | opacity `q` | **yes** | layer record, 1 byte |
| Blend If | shape `f` | **[UNVERIFIED]** | Layer blending ranges |

---

## 7. Colour space & gamma — the correctness section

### 7.1 What Photoshop does, and what we do

**Photoshop blends in the document's working RGB space with the values gamma-encoded** — on the non-linear code values, not on linear light. For an sRGB document, `Multiply` of `0.5 × 0.5 = 0.25` in *encoded* space, which in linear light is not the physical product of the two luminances. The option lives at **Edit → Color Settings → Advanced → "Blend RGB Colors Using Gamma"**; a gamma of 1.00 is *"colorimetrically correct"* and *"should minimize edge artifacts"*, and Adobe's warning is the operative one for interop: *"When you select Blend RGB Colors Using Gamma, layered documents will look different when displayed in other applications than they do in Photoshop."* The checkbox is **off by default** and is an **application preference, not a document property** — there is a long-standing Adobe request ([`12249621`](https://community.adobe.com/t5/photoshop-ecosystem-ideas/photoshop-make-quot-blend-colors-using-gamma-quot-a-document-setting/idi-p/12249621)) to change that, precisely because files do not carry it.

**Psyclone's rule — Spine C8 as amended by A2, recorded as [ADR-009](./08-Performance-and-Tech-Decisions.md):**

| Document depth | Blending space | Rationale |
|---|---|---|
| 8-bit `U8`, 16-bit `U16` | **gamma-encoded document working space** | Matches Photoshop. PSD fidelity is the product's market wedge; a linear-blending Psyclone would differ from Photoshop on every Multiply and Screen layer. |
| 32-bit `F32` | **linear** | Also matches Photoshop, which blends 32-bit documents linearly. This is fidelity, not a compromise. |

Additionally, Psyclone exposes **"Blend RGB Colors Using Gamma"** as a **per-document** setting (Photoshop's is per-application), defaulting to off, serialized in `.psy`, and **not** representable in PSD — so a PSD export of a document with it enabled carries a lossy-conversion warning. `blendSpace` is a field of the ADR-019 shader permutation key, so gamma and linear are separate compiled variants rather than a runtime branch.

**Alpha is never gamma-encoded.** If colour is linearized, alpha is not. Adobe bug `15474990` (§4.5) is what happens when something does.

R1 recommends a linear-float document model with conversion only at I/O, and that is the right answer for a greenfield format. Spine A2 overrides it explicitly: R1's performance argument is acknowledged and not strong enough to beat correctness.

**Photopea** targets byte-for-byte PSD compatibility and therefore blends in the document space, gamma-encoded, with no linearization — the same default. **[UNVERIFIED]**: Photopea publishes no blend specification; R3 infers this from its stated PSD-fidelity goal and from its output matching Photoshop's default in practice. It exposes no gamma-1.0 option.

**What the specs assume.** ISO 32000-1 §11.3.4 makes the blending colour space an explicit part of the model and permits DeviceGray/RGB/CMYK, CalGray/CalRGB and equivalent ICCBased — it does **not** mandate linear. It forbids Lab and any ICCBased space representing lightness and chromaticity separately, *"because the compositing computations in such spaces do not give meaningful results when applied separately to each component."* For subtractive spaces the components are complemented before `B()` and complemented back after; for non-separable modes in CMYK, `K` comes from `Cb` for Hue/Saturation/Color and from `Cs` for Luminosity. W3C Compositing L1 specifies no blending space at all; browsers apply `mix-blend-mode` to sRGB-encoded values, matching Photoshop's default, so **treat the W3C formulas as operating on encoded sRGB**.

### 7.2 The WebGL2/WebGPU pitfalls — do / don't

The entire game is **avoiding accidental linearization**. Photoshop blends encoded values; WebGL's sRGB machinery exists to *undo* encoding. Switch it off.

| ✅ Do | ❌ Don't |
|---|---|
| Upload with a **non-sRGB internal format**: WebGL2 `gl.RGBA8`, WebGPU `'rgba8unorm'`. | **Never** `gl.SRGB8_ALPHA8`, `EXT_sRGB`'s `SRGB_ALPHA_EXT`, or WebGPU `'rgba8unorm-srgb'` for document pixels. The sampler linearizes on fetch — exactly what you don't want. |
| `gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)` before uploading any `<img>`/`<canvas>` source. | Leave `unpackColorSpaceConversion` at its default and let the browser apply its own colour management to your uploads. |
| `gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)` — the tile store is straight-alpha (ADR-010); premultiply explicitly in the upload shader. | Mix `premultipliedAlpha` on `getContext` with the opposite convention in your final shader. That produces halos. |
| Working render targets: **RGBA16F** (`EXT_color_buffer_float`, Baseline since Sept 2021; core in WebGPU). | 8-bit intermediates. §13 shows a 40-layer Soft Light stack losing **91 of 255 levels**. |
| Keep the swap chain **sRGB-unaware** and write already-encoded values; or configure the canvas with a known colour space and do the display transform yourself. | Enable `GL_FRAMEBUFFER_SRGB` / an sRGB-format render target for intermediates. Combined with an sRGB texture you get a double transform — uniformly washed-out or crushed output. |
| Implement gamma-1.00 blending **explicitly in the shader** (exact sRGB piecewise EOTF, not `pow(c, 2.2)`), as a separate permutation. | Get "linear blending" via texture formats. You need per-layer control, and alpha must stay linear. |
| Blend manually in the fragment shader with hardware blending disabled. | Use `glBlendFunc` for anything but Normal, or `KHR_blend_equation_advanced` — it covers only the PDF mode set (§1.4). |

**Where R4 and the Spine disagree, and how it resolves.** [R4 §4](../research/R4-electron-gpu-constraints.md) says of WebGL2's sRGB textures: *"Use them… Sample sRGB textures → get linear floats → composite in linear 16F → encode once on final output."* That is correct advice for a renderer that wants physically-correct compositing, and it directly contradicts **Spine C8** and [R3 §7.4](../research/R3-blend-modes-compositing.md) rule 1, which say the opposite for exactly the reason A2 gives. **The Spine wins.** We use `RGBA8` / `rgba8unorm` and blend encoded values for 8- and 16-bit documents. R4's guidance applies only inside the 32-bit-float path and inside the explicit gamma-1.00 permutation, where linearization is done in the shader, not by the sampler.

**Display transform.** Compositing output is in the document working space. The display transform (working → display profile, with intent and black-point compensation) is applied **once, in the final present pass**, as a 3D LUT texture baked by the colour engine ([ADR-020](./08-Performance-and-Tech-Decisions.md)). It is never applied to intermediate targets, and it is bypassed entirely on the export path.

---

## 8. The render graph

### 8.1 Frame lifecycle

```mermaid
flowchart LR
    IN["Input / command batch<br/>(UI thread)"] --> CMD["Core applies commands<br/>COW tile writes"]
    CMD --> DR["DirtyRegion accumulator<br/>per layer, doc space"]
    DR --> PROP["Propagate up the tree §8.3<br/>+ effect expansion §8.4"]
    PROP --> TI["Tile invalidation<br/>dirty ∩ viewport, snapped to TILE_SIZE"]
    TI --> MIP["Mip level select §8.5<br/>L = clamp(floor(log2(1/zoom)), 0, maxL)"]
    MIP --> CACHE["Consult group / above / below caches §8.6"]
    CACHE --> BUILD["Build RenderGraph<br/>passes over 512x512 atlas pages"]
    BUILD --> IR["Serialize render IR<br/>ONE boundary crossing per frame"]
    IR --> GPU["GpuBackend executes §9<br/>ping-pong RGBA16F"]
    GPU --> PRES["Present pass:<br/>display 3D LUT + resolve to surface"]
    PRES --> RAF["rAF / frame pacing"]
    BUILD -.->|"no GPU"| CPU["CPU SIMD compositor §11"]
    CPU --> PRES
```

Per [`03-Architecture-Overview.md`](./03-Architecture-Overview.md) §2, the Rust `Compositor` (C33) **emits a serialized render graph once per frame** — a flat, typed command list over 512×512 atlas pages — and the TypeScript `GpuBackend` (C41) executes it. One crossing per frame, not one per draw call. This document owns the IR's shape; doc 03 owns the fact that it exists and the objection it resolves.

### 8.2 The render IR

```ts
/** Emitted by psyclone-core once per frame. Flat, typed, no pointers into the document model. */
export interface RenderGraph {
  readonly frameId: number;
  readonly mipLevel: number;                 // §8.5 — every pass runs at this level
  readonly blendSpace: 'gamma' | 'linear';   // §7.1 — permutation key input, constant per frame
  readonly targets: readonly TargetDesc[];   // transient RGBA16F pages, indexed by ordinal
  readonly passes: readonly RenderPass[];    // executed in order; no scheduling freedom
  readonly present: PresentDesc;
}

export type RenderPass =
  | { kind: 'clear';     target: number; rect: DocRect }
  | { kind: 'upload';    target: number; page: AtlasPageId; src: TileRange }
  | { kind: 'composite'; target: number; backdrop: number; source: number;
      mask?: number; clip?: number; shader: ShaderKey; params: LayerParamsBlob; rect: DocRect }
  | { kind: 'filter';    target: number; source: number; kernel: KernelDesc; rect: DocRect }
  | { kind: 'copy';      target: number; source: number; srcRect: DocRect; dstOrigin: DocPoint }
  | { kind: 'downsample'; target: number; source: number; levels: number };
```

`ShaderKey` is the ADR-019 permutation key `{blendMode, blendSpace, hasBlendIf, isClipped, hasKnockout, fillDiffersFromOpacity}`. `LayerParamsBlob` is the packed uniform/immediate payload of §10.2. The backend may not import the document model and consumes this and nothing else.

### 8.3 Dirty-rectangle propagation through the tree

A paint stroke writes a `DocRect` on one layer. That rect must reach the root as the *minimal* set of invalidated tiles.

```
fn propagate(layer: LayerId, rect: DocRect, ctx) -> DirtySet {
    var r = rect
    var node = layer
    var out = DirtySet::new()

    loop {
        // 1. the node's own effects expand what it writes (§8.4)
        r = r.expand(writeExpansion(node))
        // 2. the node's mask can only shrink coverage, never grow it — but a FEATHERED mask
        //    grows the region whose value changed, so expand by the feather support too.
        r = r.expand(maskFeatherSupport(node))
        // 3. record at this level
        out.add(node.parentFrame(), r)

        // 4. a clipped run: a change in the BASE changes the clip shape for the whole run
        if node.isClipBase() { for L in node.clippedRun() { out.add(L.frame(), r) } }

        // 5. ascend
        let parent = node.parent()
        if parent == NONE { break }
        if parent.blendMode == 'pass' {
            // pass-through: no sub-render, so the rect passes to the grandparent unchanged
            node = parent; continue
        }
        // an isolated group materializes: expand by the GROUP's effects and mask feather
        r = r.expand(writeExpansion(parent)).expand(maskFeatherSupport(parent))
        node = parent
    }

    // 6. everything ABOVE the changed layer in each frame must recomposite over the same rect,
    //    but only the backdrop-DEPENDENT ones (§8.6); the rest come from the above-cache.
    out.markRecompositeAbove(layer, r)
    return out.snapToTiles(TILE_SIZE).intersect(ctx.viewportDocRect)
}
```

Two rects, not one, are tracked per node:

- **`writeExpand`** — how far the *output* dirty rect grows. A drop shadow with offset and blur writes outside the layer's bounds.
- **`readExpand`** — how much *valid input* is required to compute the output. For a gather filter these are equal in magnitude but apply in opposite directions: to recompute output rect `R` under a blur of support `s`, you must have valid input over `R.expand(s)`.

Inner effects have `writeExpand = 0` but `readExpand > 0`, which is why treating them as a single number produces subtly wrong results at tile boundaries.

### 8.4 Effect expansion rules

`s = ceil(3σ)` is the truncated Gaussian support (99.7%). Psyclone's blur parameter **is** σ in document pixels; the mapping from Photoshop's "Radius" control to σ is **[UNVERIFIED]** and registered as **OQ-05-12**.

| Effect | `writeExpand` | `readExpand` |
|---|---|---|
| Point ops: Levels, Curves, HSL, Invert, Color Balance, Channel Mixer, Photo Filter | 0 | 0 |
| Gaussian blur σ | `ceil(3σ)` | `ceil(3σ)` |
| Box blur radius `r`, 3× iterated (§12.4) | `3r` | `3r` |
| Motion blur length `L`, angle `θ` | `(ceil(L/2·\|cos θ\|), ceil(L/2·\|sin θ\|))` | same |
| Drop Shadow: σ, distance `d`, angle `θ`, spread `p` | `ceil(3σ) + ceil(d) + ceil(p)`, biased along `θ` | layer alpha only, expanded by `ceil(3σ)+ceil(p)` |
| Outer Glow: σ, spread `p` | `ceil(3σ) + ceil(p)` | same |
| Inner Shadow / Inner Glow: σ, choke `c` | **0** — clipped to layer alpha | `ceil(3σ) + ceil(c)` |
| Stroke, position Outside, width `w` | `ceil(w)` | `ceil(w)` |
| Stroke, position Inside / Center, width `w` | `0` / `ceil(w/2)` | `ceil(w)` |
| Bevel & Emboss: size `z`, soften `σ_s` | `ceil(z) + ceil(3σ_s)` for Outer Bevel, else 0 | `ceil(z) + ceil(3σ_s)` |
| Satin: distance `d`, size `z` | 0 | `ceil(d) + ceil(z)` |
| Color / Gradient / Pattern Overlay | 0 | 0 |
| Mask feather radius `ρ` | `ceil(3ρ)` on the mask channel | `ceil(3ρ)` |
| Layer affine transform `M`, resample kernel support `k` (bicubic 2, Lanczos3 3) | `M(rect).expand(k)` | `M⁻¹(rect).expand(k)` |
| Displace / Liquify / arbitrary warp | whole layer bounds | whole layer bounds |

Expansions **compose additively along the effect chain** and are computed in document space at mip level 0, then divided by `2^L` (rounded up) for the level being composited.

### 8.5 Tile-based compositing and mip selection

Per Spine A1 (revised): the storage tile is a **per-`TileStore` `tileSize`** defaulting to **128**, one of 64/128/256/512, persisted in `.psy` ([`04` §5.1](./04-Document-Model.md), which A1 adopted); **GPU work is batched over 512×512 atlas pages composed of storage tiles** — 4×4 of them at the default — so the GPU never sees the storage granularity, whatever the store's size happens to be.

**Composite only `dirty ∩ viewport`.** The pass rect is the union of dirty atlas pages clipped to the visible document rect. Off-screen tiles are not composited at all; they are recomputed lazily when scrolled into view, and the dirty set for them is retained (a bitset per layer per level) so scrolling back does not silently show stale pixels.

**Mip selection.** With `zoom` = device pixels per document pixel:

```
L = clamp(floor(log2(1 / zoom)), 0, maxLevel)
```

`floor` selects the level that is **finer than or equal to** what is needed, which is then minified to the exact zoom by the present pass. Examples: `zoom = 1.0 → L = 0`; `zoom = 0.5 → L = 1`; `zoom = 0.3 → L = 1` (level 1 is 0.5 px/doc px, minified 0.6×); `zoom = 0.12 → L = 3`. For `zoom > 1`, `L = 0` and the present pass magnifies.

> **The rule that matters (Spine C2): composite at the mip level matching the zoom, never at 1:1.** Compositing at 1:1 while displaying at 12% is the single most common naive failure in this class of application, and it is a 64× waste. Every source in the render graph — layer tiles, masks, group caches — is read at level `L`; effect parameters are scaled by `2^-L`.
>
> **Mip compositing is preview-only.** Blend modes are nonlinear, so compositing at level `L` is *not* the downsample of the level-0 composite. The error is bounded and visually acceptable, and Photoshop makes the same trade. **The export, flatten, and "merge visible" paths always composite at level 0**, over the full document rect, regardless of the current zoom. Any golden-image test compares level-0 output.

### 8.6 Caching — the single biggest performance lever

> **The requirement:** a brush stroke on the top layer of a 40-layer document must not recomposite 40 layers.

**Backdrop-independence predicate.** An element `E` is *backdrop-independent* iff its composited contribution can be computed without reading what is beneath it. Formally, `E` is backdrop-independent iff **all** of:

1. `E.blendMode ∈ {norm, diss}` — the only modes for which `B(Cb, Cs) = Cs`, so the `αs·αb·B` term does not read `Cb`; **or** `E` is a `GroupLayer` with `blendMode = norm` and `isolated = true`, in which case isolation cuts the dependency regardless of its contents;
2. `E` is not an `AdjustmentLayer` and carries no smart filter that reads the backdrop;
3. `E.knockout == 'none'`;
4. `E.blendIf.grayDest` and every per-channel destination range are at their defaults — a non-default "Underlying Layer" range reads the backdrop (§6.3);
5. `E` is not a clipped layer whose base lies below the cache split point;
6. if `E` is a pass-through group, **every** descendant satisfies 1–5 (because its children are spliced into this frame).

**Theorem.** A maximal run of consecutive backdrop-independent elements can be pre-flattened into a single premultiplied RGBA buffer and composited with one source-over, and the result is bit-identical to compositing them individually. *Proof sketch:* for each element in the run, `B(Cb, Cs) = Cs`, so the general equation collapses to Porter-Duff source-over, which is associative (§1.5 INV-C4). ∎

**The three caches.**

| Cache | Contents | Valid while |
|---|---|---|
| **Group cache** | The materialized composite of an isolated `GroupLayer`, at each mip level, tiled | no descendant changed, and the group's own blend params are unchanged. Isolated groups are backdrop-independent by construction, so this cache never depends on anything outside the group. |
| **Below cache** | The accumulated backdrop immediately beneath the active layer, per level, tiled | nothing at or below the active layer changed, and the active layer has not moved in z-order. Always valid — it is just the accumulated backdrop, with no assumptions. |
| **Above cache** | The maximal backdrop-independent prefix of the run **directly above** the active layer, pre-flattened to one premultiplied RGBA buffer | no layer in that prefix changed, and the prefix boundary has not moved. Invalidated by inserting an adjustment layer, changing any prefix layer's mode away from Normal, or enabling a destination Blend If range. |

**The stroke path becomes:** `below-cache (0 passes) → active layer (1 composite pass over the dirty pages) → above-cache (1 source-over pass) → present`. Two passes, independent of layer count. Layers above the first backdrop-dependent element must still be recomposited individually, which is why an adjustment layer near the top of a deep stack is the pathological case and is worth surfacing in the profiler.

**Invalidation rules.**

| Change | Invalidates |
|---|---|
| Pixel write on layer `L` | `L`'s tiles → group caches of every ancestor (expanded per §8.4) → below-cache of every layer above `L` → above-cache of every layer below `L` |
| `L.opacity` / `fillOpacity` / `blendMode` | same set; **plus** the above-cache prefix boundary is recomputed if the mode crossed the Normal/non-Normal line |
| `L.mask` edit | same as a pixel write, expanded by the mask's feather support |
| Reorder `L` | below-cache and above-cache for every layer between the old and new positions; group caches of both source and destination ancestors |
| Visibility toggle | identical to a pixel write covering `L`'s full bounds |
| Adjustment-layer parameter | every group cache above it and every below-cache above it; its own above-cache is unaffected |
| Zoom change | nothing — caches are per level; the new level's caches are populated on demand from the mip pyramid |
| Pan | nothing — caches are tiled in document space |

Cache memory is charged against the GPU texture budget in [08 §B.2.1](./08-Performance-and-Tech-Decisions.md) (≤ 512 MiB desktop, ≤ 192 MiB iPad) and evicted LRU by `(level, lastUsedFrame)`, coarsest levels last because they are cheapest to keep and most expensive to lose during a zoom-out.

---

## 9. GPU backend abstraction

### 9.1 The interface

Per Spine §3 and [ADR-004](./08-Performance-and-Tech-Decisions.md): a thin in-house abstraction, **designed around WebGPU's model and back-implemented on WebGL2** — WebGPU's concepts (bind groups, immutable pipelines, command encoders) map down to WebGL2 straightforwardly, whereas WebGL2's mutable global state machine maps up badly ([R4 §4](../research/R4-electron-gpu-constraints.md)).

```ts
export interface GpuBackend {
  readonly kind: 'webgpu' | 'webgl2';
  readonly caps: GpuCaps;

  // ---- lifecycle ----
  init(surface: HTMLCanvasElement | OffscreenCanvas): Promise<void>;
  dispose(): void;
  isLost(): boolean;
  onContextLost(cb: (reason: LostReason) => void): void;
  onContextRestored(cb: () => void): void;

  // ---- resources ----
  createTexture(d: TextureDesc): TextureHandle;
  destroyTexture(t: TextureHandle): void;
  writeTexture(t: TextureHandle, r: DocRect, data: ArrayBufferView, bytesPerRow: number): void;
  readTexture(t: TextureHandle, r: DocRect): Promise<ArrayBuffer>;   // async on BOTH backends
  copyTexture(src: TextureHandle, srcRect: DocRect, dst: TextureHandle, dstOrigin: DocPoint): void;
  generateMips(t: TextureHandle, levels: number): void;
  createBuffer(d: BufferDesc): BufferHandle;
  destroyBuffer(b: BufferHandle): void;
  writeBuffer(b: BufferHandle, offset: number, data: ArrayBufferView): void;

  // ---- pipelines (cached by key; see ADR-019) ----
  getPipeline(key: ShaderKey): PipelineHandle | 'compiling';
  precompile(keys: readonly ShaderKey[]): Promise<void>;

  // ---- execution: ONE call per frame, consuming the render IR of §8.2 ----
  submit(graph: RenderGraph): FrameToken;
  present(token: FrameToken, viewport: DocRect, displayLut: TextureHandle | null): void;
  stats(token: FrameToken): PresentStats;
}
```

Twenty-two methods. `submit()` is deliberately the only execution entry point: the backend walks the IR internally, so a per-draw boundary crossing is structurally impossible.

### 9.2 Formats, targets, ping-pong

| Purpose | WebGPU | WebGL2 |
|---|---|---|
| Layer / mask storage (atlas page) | `rgba8unorm` (8-bit doc), `rgba16uint`→`rgba16float` staging (16-bit), `rgba32float` (32-bit) | `RGBA8`, `EXT_texture_norm16` `RGBA16`, `RGBA32F` |
| Composite render target — **depth-dependent** (A6 / ADR-026) | `rgba16float` (8-bit doc), `rgba32float` (16- and 32-bit doc) | `RGBA16F` / `RGBA32F`, both via **`EXT_color_buffer_float`** — the one extension we cannot ship without |
| Mask channel | `r8unorm` | `R8` |
| Display 3D LUT | `rgba16float` 3D, linear filtering | `RGBA16F` 3D (core in WebGL2), `OES_texture_float_linear` not required at 16F |

**Never** an `*-srgb` format for document pixels (§7.2).

**Ping-pong.** Hardware blending is disabled, so a pass cannot read its own render target. The backend keeps a **pool of 512×512 pages in the document's render-target format** (§13.3 — RGBA16F at 8-bit, RGBA32F at 16- and 32-bit, so the pool's byte footprint doubles on a high-bit-depth document) and alternates: pass `i` reads page `A` as backdrop and writes page `B`; pass `i+1` swaps. The pool must hold `2 + maxGroupNestingDepth` pages per in-flight atlas page, because each open isolated group needs its own accumulator. Multi-pass effects (separable blur H then V, §12.4) ping-pong within the same pool. Photopea's single-FBO + `framebufferTexture2D` retarget pattern ([R1 §1.3](../research/R1-photopea-gimp-krita.md)) is the WebGL2 implementation; WebGPU uses one render pass per target with `TRANSIENT_ATTACHMENT` where available.

### 9.3 What degrades on the WebGL2 fallback

Spine **C7** requires every compute path to have a WebGL2 fragment-shader fallback or be explicitly desktop-only.

| Capability | WebGPU | WebGL2 fallback |
|---|---|---|
| Compute shaders, workgroup shared memory, scatter writes | yes | **none** — every kernel is a fullscreen-quad gather pass |
| Separable Gaussian blur | 2 compute dispatches with shared-memory tiling | 2 fragment passes; ~1.5–2× the bandwidth |
| Histogram / statistics / prefix sum | compute with atomics | transform feedback, or CPU readback of a downsampled proxy |
| Large convolution (> 15 taps) | compute, cached in workgroup memory | mip-downsample + blur + upsample (§12.4) becomes mandatory earlier |
| Push constants for per-draw params | `<immediate>` + `setImmediates()` (Chrome 149+) | UBO rebinding per draw |
| Storage textures | yes | none |
| Timestamp queries | optional feature | `EXT_disjoint_timer_query_webgl2`, unreliable |
| **Synchronous readback** | **no** — async only; Figma needed a dynamic fallback for exactly this ([R1 §4](../research/R1-photopea-gimp-krita.md)) | `readPixels` is synchronous (but stalls) |
| Context budget | n/a | **16 contexts per renderer, 4 in workers** ([R4 §3](../research/R4-electron-gpu-constraints.md)) |

The `readTexture` signature is `Promise`-returning on **both** backends so the calling code never branches on this. That is the one place we deliberately make WebGL2 worse than it needs to be, in exchange for one code path.

**Fallback ladder.** `WebGPU (default adapter)` → `WebGPU featureLevel: "compatibility"` (Chrome 146+, runs on OpenGL ES 3.1 and widens old-hardware coverage) → `WebGL2 + EXT_color_buffer_float` → **CPU compositor (§11)**. The decision is feature-detected once at app start, cached, and exposed as a user-overridable preference, because GPU driver quality varies enough to need an escape hatch.

### 9.4 Context loss and recovery

**The authoritative pixel data never lives only on the GPU.** GPU textures are a cache over the `TileStore`; every atlas page can be rebuilt from tiles. This is the whole recovery strategy and it must not be compromised for a performance win.

1. Register `webglcontextlost` with `preventDefault()`, and `webglcontextrestored` ([Khronos guidance](https://wikis.khronos.org/webgl/HandlingContextLost)); on WebGPU, `device.lost`.
2. On loss: mark every `TextureHandle`/`BufferHandle`/`PipelineHandle` dead, drop all group/above/below caches, and **switch the viewport to the CPU compositor (§11)** so the application stays usable rather than showing black.
3. Attempt recreation with exponential backoff (250 ms → 8 s, 6 attempts).
4. **Do not rely on `webglcontextrestored` firing.** [electron#11934](https://github.com/electron/electron/issues/11934) reports it does not fire after a GPU-process respawn, which can leave the app permanently black. A manual **"Reset GPU"** command must exist and must run the same recreate path.
5. The main process forwards `child-process-gone` (fires for GPU-process death with type and reason) and `app.getGPUFeatureStatus()` over IPC, so the renderer can distinguish a driver reset from a blocklist change and tell the user something true.

### 9.5 Why not `wgpu`, and what would change it

Spine §3 says **not `wgpu` initially**. The reasoning, so it is not relitigated: on the web `wgpu` targets WebGPU anyway, so it adds no capability, only ~1–2 MB of WASM and a second translation layer; its `gles` backend is a lowest-common-denominator translation rather than something tuned for our exact fragment-blend pipeline; and adopting it would move shader dispatch into Rust, which Spine Rule 4(b) assigns to TypeScript. **Flip conditions:** a native Metal/Vulkan shell is built (Spine §3's stated trigger); or the render-IR encode/decode measures > 2 ms per frame at 60 layers, which is [OQ-03-02](./03-Architecture-Overview.md) and whose stated fix is exactly "move dispatch into Rust via `wgpu`".

---

## 10. Shaders

### 10.1 Strategy: uber-shader vs specialized vs hybrid

| Option | For | Against |
|---|---|---|
| **(a) One uber-shader**, `switch` on a uniform | one pipeline; zero compile stalls; trivial cache | the mode is *uniform across a draw*, so branch **divergence is not the problem** — the real cost is **register pressure**: the compiler allocates for the union of all branches, and the non-separable path (`ClipColor` + `SetSat` + three temporaries) dominates, cutting occupancy for every Multiply draw too. Also a large instruction footprint. |
| **(b) N specialized shaders**, compiled on demand | minimal register pressure per variant; smallest kernels | combinatorial: 27 modes × blend space × Blend If × clipped × knockout × fill. Photopea's runtime string concatenation is this ([R1 §1.4](../research/R1-photopea-gimp-krita.md)) and pays a **first-use compile stall on the frame the user first applies a mode** — the exact jank class Impeller was built to avoid. |
| **(c) Hybrid** — one WGSL source, specialized at pipeline creation by compile-time constants, with a **bounded, enumerated** permutation key and a precompiled common set | one source of truth; each pipeline carries only its own registers; no stall for modes users actually use; the permutation count is a reviewable number | a build step; the key must genuinely be bounded |

**Decision: (c).** This is the same answer as [**ADR-019**](./08-Performance-and-Tech-Decisions.md), which this section conforms to and does not re-decide. The mechanism:

- **WGSL is the only hand-written source.** GLSL ES 3.00 is **generated offline by `naga` as a build step and committed**, so a transpiler regression shows up in a PR diff rather than at runtime. Hand-written GLSL overrides are permitted where naga's output is wrong or slow, must name the WGSL source and the reason in a comment, and are covered by a golden-image test against the WGSL path.
- **Specialization mechanism:** WGSL `override` constants (pipeline-creation constants, folded by the driver) for WebGPU; `#define` prepended to the source for WebGL2, which has no equivalent. `switch (BLEND_MODE)` with `override BLEND_MODE` is legal WGSL — case selectors must be const-expressions, the *selector expression* need not be — and folds to a single branch.
- **Permutation key:** `{blendMode, blendSpace, hasBlendIf, isClipped, hasKnockout, fillDiffersFromOpacity}`. Anything that would make it unbounded — a user expression, an arbitrary LUT size — becomes a uniform or a texture instead. Curves is one shader sampling a 256×1 LUT, following Photopea.
- **Common set precompiled at app start** (Normal, Multiply, Screen, Overlay, Soft Light, Hard Light, Color Dodge, Color Burn, Darken, Lighten × the no-Blend-If/no-knockout combinations); the rest compile lazily and are disk-cached by `{key, backend, adapterName, driverVersion}`. `getPipeline()` returns `'compiling'` and the frame falls back to the *nearest already-compiled* variant for one frame rather than stalling. Cold-start compile time is charged to budget **P12** and is [OQ-08-10](./08-Performance-and-Tech-Decisions.md).

### 10.2 WGSL — the composite kernel

Validated clean through `naga`. Mode indices are the normative numbering of §2.1.

```wgsl
// psyclone-gpu/shaders/composite.wgsl — SOURCE OF TRUTH (ADR-019)
const EPS : f32 = 1e-6;                 // < 1/65535, so it changes no representable result

override BLEND_MODE  : u32  = 0u;       // §2.1 index
override USE_MASK    : bool = false;
override USE_CLIP    : bool = false;
override USE_BLENDIF : bool = false;

struct LayerParams {
  opacity : f32, fill : f32, dissolve_seed : u32, flags : u32,
  tile_origin : vec2<i32>,              // document-space origin of this atlas page, level 0
  blend_if_this : vec4<f32>,            // blackLo, blackHi, whiteLo, whiteHi  (normalized)
  blend_if_under : vec4<f32>,
};
@group(0) @binding(0) var<uniform> P : LayerParams;
@group(0) @binding(1) var t_backdrop : texture_2d<f32>;   // PREMULTIPLIED
@group(0) @binding(2) var t_source   : texture_2d<f32>;   // PREMULTIPLIED
@group(0) @binding(3) var t_mask     : texture_2d<f32>;
@group(0) @binding(4) var t_clip     : texture_2d<f32>;

// ---------- separable blend primitives ----------
fn b_multiply(cb:vec3<f32>, cs:vec3<f32>)->vec3<f32>{ return cb*cs; }
fn b_screen  (cb:vec3<f32>, cs:vec3<f32>)->vec3<f32>{ return cb+cs-cb*cs; }
fn b_hard_light(cb:vec3<f32>, cs:vec3<f32>)->vec3<f32>{
  return select(b_screen(cb, 2.0*cs-1.0), b_multiply(cb, 2.0*cs), cs <= vec3<f32>(0.5));
}
// W3C guard ordering: backdrop first (§2.3)
fn b_color_dodge(cb:vec3<f32>, cs:vec3<f32>)->vec3<f32>{
  let d = min(vec3<f32>(1.0), cb / max(vec3<f32>(1.0)-cs, vec3<f32>(EPS)));
  let r = select(d, vec3<f32>(1.0), cs >= vec3<f32>(1.0));
  return select(r, vec3<f32>(0.0), cb <= vec3<f32>(0.0));
}
fn b_color_burn(cb:vec3<f32>, cs:vec3<f32>)->vec3<f32>{
  let d = vec3<f32>(1.0) - min(vec3<f32>(1.0), (vec3<f32>(1.0)-cb) / max(cs, vec3<f32>(EPS)));
  let r = select(d, vec3<f32>(0.0), cs <= vec3<f32>(0.0));
  return select(r, vec3<f32>(1.0), cb >= vec3<f32>(1.0));
}
// W3C/PDF cubic soft light (§2.2) — NOT the sqrt variant
fn softlight_d(x:vec3<f32>)->vec3<f32>{
  return select(sqrt(x), ((16.0*x-12.0)*x+4.0)*x, x <= vec3<f32>(0.25));
}
fn b_soft_light(cb:vec3<f32>, cs:vec3<f32>)->vec3<f32>{
  let lo = cb - (1.0-2.0*cs)*cb*(1.0-cb);
  let hi = cb + (2.0*cs-1.0)*(softlight_d(cb)-cb);
  return select(hi, lo, cs <= vec3<f32>(0.5));
}
fn b_vivid_light(cb:vec3<f32>, cs:vec3<f32>)->vec3<f32>{
  return select(b_color_dodge(cb, 2.0*cs-1.0), b_color_burn(cb, 2.0*cs), cs <= vec3<f32>(0.5));
}
fn b_pin_light(cb:vec3<f32>, cs:vec3<f32>)->vec3<f32>{
  return select(max(cb, 2.0*cs-1.0), min(cb, 2.0*cs), cs <= vec3<f32>(0.5));
}
fn b_divide(cb:vec3<f32>, cs:vec3<f32>)->vec3<f32>{           // backdrop guard first — §2.5
  let d = min(vec3<f32>(1.0), cb / max(cs, vec3<f32>(EPS)));
  let r = select(d, vec3<f32>(1.0), cs <= vec3<f32>(0.0));
  return select(r, vec3<f32>(0.0), cb <= vec3<f32>(0.0));
}

// ---------- non-separable (§2.8) ----------
fn lum(c:vec3<f32>)->f32{ return dot(c, vec3<f32>(0.3, 0.59, 0.11)); }
fn clip_color(c_in:vec3<f32>)->vec3<f32>{
  var c = c_in;
  let l = lum(c);                                   // L, n, x captured BEFORE either branch
  let n = min(c.r, min(c.g, c.b));
  let x = max(c.r, max(c.g, c.b));
  if (n < 0.0) { c = l + ((c - l) * l) / max(l - n, EPS); }
  if (x > 1.0) { c = l + ((c - l) * (1.0 - l)) / max(x - l, EPS); }   // uses MODIFIED c, ORIGINAL x
  return c;
}
fn set_lum(c:vec3<f32>, l:f32)->vec3<f32>{ return clip_color(c + (l - lum(c))); }
fn sat(c:vec3<f32>)->f32{ return max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b)); }
fn set_sat(c:vec3<f32>, s:f32)->vec3<f32>{        // branch-free, provably == ISO pseudocode §2.8
  let mn = min(c.r, min(c.g, c.b));
  let mx = max(c.r, max(c.g, c.b));
  let d  = mx - mn;
  if (d <= 0.0) { return vec3<f32>(0.0); }
  return (c - mn) * (s / d);
}

fn blend(cb:vec3<f32>, cs:vec3<f32>)->vec3<f32>{
  switch (BLEND_MODE) {
    case  2u: { return min(cb, cs); }                                          // Darken
    case  3u: { return b_multiply(cb, cs); }                                   // Multiply
    case  4u: { return b_color_burn(cb, cs); }                                 // Color Burn
    case  5u: { return clamp(cb+cs-1.0, vec3<f32>(0.0), vec3<f32>(1.0)); }     // Linear Burn
    case  6u: { return select(cs, cb, lum(cb) <= lum(cs)); }                   // Darker Color
    case  7u: { return max(cb, cs); }                                          // Lighten
    case  8u: { return b_screen(cb, cs); }                                     // Screen
    case  9u: { return b_color_dodge(cb, cs); }                                // Color Dodge
    case 10u: { return clamp(cb+cs, vec3<f32>(0.0), vec3<f32>(1.0)); }         // Linear Dodge
    case 11u: { return select(cs, cb, lum(cb) > lum(cs)); }                    // Lighter Color
    case 12u: { return b_hard_light(cs, cb); }                                 // Overlay (swapped)
    case 13u: { return b_soft_light(cb, cs); }                                 // Soft Light
    case 14u: { return b_hard_light(cb, cs); }                                 // Hard Light
    case 15u: { return b_vivid_light(cb, cs); }                                // Vivid Light
    case 16u: { return clamp(cb+2.0*cs-1.0, vec3<f32>(0.0), vec3<f32>(1.0)); } // Linear Light
    case 17u: { return b_pin_light(cb, cs); }                                  // Pin Light
    case 18u: { return select(vec3<f32>(0.0), vec3<f32>(1.0),
                              (cb+cs) >= vec3<f32>(1.0)); }                    // Hard Mix
    case 19u: { return abs(cb - cs); }                                         // Difference
    case 20u: { return cb + cs - 2.0*cb*cs; }                                  // Exclusion
    case 21u: { return max(vec3<f32>(0.0), cb - cs); }                         // Subtract
    case 22u: { return b_divide(cb, cs); }                                     // Divide
    case 23u: { return set_lum(set_sat(cs, sat(cb)), lum(cb)); }               // Hue
    case 24u: { return set_lum(set_sat(cb, sat(cs)), lum(cb)); }               // Saturation
    case 25u: { return set_lum(cs, lum(cb)); }                                 // Color
    case 26u: { return set_lum(cb, lum(cs)); }                                 // Luminosity
    default:  { return cs; }                                                   // Normal / Dissolve
  }
}

// ---------- dissolve (§2.7) ----------
fn hash_lowbias32(v:u32)->u32{
  var h = v;
  h = h ^ (h >> 16u); h = h * 0x7feb352du;
  h = h ^ (h >> 15u); h = h * 0x846ca68bu;
  h = h ^ (h >> 16u);
  return h;
}
fn dissolve_threshold(p:vec2<i32>, seed:u32)->f32{
  let k = (bitcast<u32>(p.x) * 0x9E3779B9u) ^ (bitcast<u32>(p.y) * 0x85EBCA6Bu)
        ^ (seed * 0xC2B2AE35u);
  return f32(hash_lowbias32(k) >> 8u) * (1.0 / 16777216.0);
}

// ---------- blend if (§6.3) ----------
fn blend_if_factor(v:f32, r:vec4<f32>)->f32{
  var k_lo = 1.0;
  if (v <= r.x) { k_lo = 0.0; } else if (v < r.y) { k_lo = (v - r.x) / max(r.y - r.x, EPS); }
  var k_hi = 1.0;
  if (v >= r.w) { k_hi = 0.0; } else if (v > r.z) { k_hi = (r.w - v) / max(r.w - r.z, EPS); }
  return k_lo * k_hi;
}

// ---------- the general compositing equation (§1.3) ----------
// bp: PREMULTIPLIED backdrop. cs: STRAIGHT source colour. Returns PREMULTIPLIED.
fn composite_px(bp:vec4<f32>, cs:vec3<f32>, alpha_s:f32)->vec4<f32>{
  let ab = bp.a;
  var cb = vec3<f32>(0.0);
  if (ab > 0.0) { cb = clamp(bp.rgb / ab, vec3<f32>(0.0), vec3<f32>(1.0)); }  // INV-C3
  let b  = blend(cb, cs);                    // ab == 0 ⇒ the ab*b term vanishes ⇒ Normal (INV-C1)
  let cr = (1.0 - ab) * cs + ab * b;         // W3C blend step
  let ao = alpha_s + ab * (1.0 - alpha_s);
  let co = alpha_s * cr + bp.rgb * (1.0 - alpha_s);   // premultiplied source-over
  return vec4<f32>(clamp(co, vec3<f32>(0.0), vec3<f32>(ao)), ao);             // INV-C2 via clamp
}

@fragment
fn fs_composite(@builtin(position) frag:vec4<f32>) -> @location(0) vec4<f32> {
  let px = vec2<i32>(i32(frag.x), i32(frag.y));
  let bp = textureLoad(t_backdrop, px, 0);
  let sp = textureLoad(t_source,   px, 0);
  var cs = vec3<f32>(0.0);
  if (sp.a > 0.0) { cs = clamp(sp.rgb / sp.a, vec3<f32>(0.0), vec3<f32>(1.0)); }

  var a = sp.a * P.opacity;                                    // §6.1 alpha chain
  if (USE_MASK) { a = a * textureLoad(t_mask, px, 0).r; }
  if (USE_CLIP) { a = a * textureLoad(t_clip, px, 0).a; }
  if (USE_BLENDIF) {
    var cb_s = vec3<f32>(0.0);
    if (bp.a > 0.0) { cb_s = bp.rgb / bp.a; }
    a = a * blend_if_factor(lum(cs),   P.blend_if_this);
    a = a * blend_if_factor(lum(cb_s), P.blend_if_under);
  }
  if (BLEND_MODE == 1u) {                                      // Dissolve: quantize LAST
    let doc = P.tile_origin + px;
    a = select(0.0, 1.0, a > dissolve_threshold(doc, P.dissolve_seed));
  }
  return composite_px(bp, cs, a * P.fill);
}
```

### 10.3 GLSL ES 3.00 — the generated WebGL2 fallback

Generated by `naga` per ADR-019 and committed to `psyclone-gpu/generated/`. All 27 blend-mode permutations were validated through `naga`'s GLSL front end. The translation is mechanical; only the dialect differences below need review in a PR.

| WGSL | GLSL ES 3.00 |
|---|---|
| `override BLEND_MODE : u32` | `#define PSY_BLEND_MODE n` prepended before compile — ES 3.00 has no specialization constants |
| `select(f, t, cond)` with `vec3<bool>` | `mix(f, t, cond)` with `bvec3` — same operand order; core in ES 3.00 |
| `cs <= vec3<f32>(0.5)` | `lessThanEqual(cs, vec3(0.5))` (also `greaterThanEqual`) |
| `textureLoad(t, px, 0)` | `texelFetch(t, px, 0)` |
| `bitcast<u32>(p.x)` | `uint(p.x)` — ES 3.00 defines int→uint as value-preserving modulo 2³², i.e. the two's-complement bit pattern |
| `switch (BLEND_MODE) { case 3u: … }` | `#if PSY_BLEND_MODE == 3 … #elif …` — folded by the preprocessor, so each variant contains one body |
| uniform struct | `uniform Params { … };` std140 UBO |
| — | `precision highp float; precision highp int;` required at the top |

Representative excerpt — the parts where the dialects actually differ:

```glsl
#version 300 es
precision highp float;
precision highp int;
const float EPS = 1e-6;

vec3 b_hard_light(vec3 cb, vec3 cs) {
  return mix(b_screen(cb, 2.0*cs - 1.0), b_multiply(cb, 2.0*cs), lessThanEqual(cs, vec3(0.5)));
}
vec3 b_color_dodge(vec3 cb, vec3 cs) {                 // W3C ordering, backdrop guard first
  vec3 d = min(vec3(1.0), cb / max(vec3(1.0) - cs, vec3(EPS)));
  vec3 r = mix(d, vec3(1.0), greaterThanEqual(cs, vec3(1.0)));
  return mix(r, vec3(0.0), lessThanEqual(cb, vec3(0.0)));
}
vec3 softlight_d(vec3 x) {                             // W3C/PDF cubic, not sqrt
  return mix(sqrt(x), ((16.0*x - 12.0)*x + 4.0)*x, lessThanEqual(x, vec3(0.25)));
}
float lum(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
vec3 clip_color(vec3 c) {
  float l = lum(c);
  float n = min(c.r, min(c.g, c.b));
  float x = max(c.r, max(c.g, c.b));
  if (n < 0.0) { c = l + ((c - l) * l) / max(l - n, EPS); }
  if (x > 1.0) { c = l + ((c - l) * (1.0 - l)) / max(x - l, EPS); }
  return c;
}
vec3 set_lum(vec3 c, float l) { return clip_color(c + (l - lum(c))); }
float sat(vec3 c) { return max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b)); }
vec3 set_sat(vec3 c, float s) {
  float mn = min(c.r, min(c.g, c.b)), mx = max(c.r, max(c.g, c.b)), d = mx - mn;
  if (d <= 0.0) return vec3(0.0);
  return (c - mn) * (s / d);
}
vec3 blend(vec3 cb, vec3 cs) {
#if   PSY_BLEND_MODE == 13
  return b_soft_light(cb, cs);
#elif PSY_BLEND_MODE == 18
  return mix(vec3(0.0), vec3(1.0), greaterThanEqual(cb + cs, vec3(1.0)));   // Hard Mix, additive
#elif PSY_BLEND_MODE == 23
  return set_lum(set_sat(cs, sat(cb)), lum(cb));                            // Hue
#elif PSY_BLEND_MODE == 26
  return set_lum(cb, lum(cs));                                              // Luminosity
/* … one #elif per mode index of §2.1, bodies identical to the WGSL … */
#else
  return cs;
#endif
}
uint hash_lowbias32(uint h) {
  h ^= h >> 16; h *= 0x7feb352du;
  h ^= h >> 15; h *= 0x846ca68bu;
  h ^= h >> 16;
  return h;
}
float dissolve_threshold(ivec2 p, uint seed) {
  uint k = (uint(p.x) * 0x9E3779B9u) ^ (uint(p.y) * 0x85EBCA6Bu) ^ (seed * 0xC2B2AE35u);
  return float(hash_lowbias32(k) >> 8) * (1.0 / 16777216.0);
}
vec4 composite_px(vec4 bp, vec3 cs, float alpha_s) {
  float ab = bp.a;
  vec3 cb = vec3(0.0);
  if (ab > 0.0) cb = clamp(bp.rgb / ab, 0.0, 1.0);
  vec3 cr = (1.0 - ab) * cs + ab * blend(cb, cs);
  float ao = alpha_s + ab * (1.0 - alpha_s);
  vec3 co = alpha_s * cr + bp.rgb * (1.0 - alpha_s);
  return vec4(clamp(co, vec3(0.0), vec3(ao)), ao);
}
```

### 10.4 Permutation management

`ShaderKey` is a packed `u32`: `blendMode[5] | blendSpace[1] | hasBlendIf[1] | isClipped[1] | hasKnockout[1] | fillDiffers[1]` — 10 bits, 1024 theoretical variants, of which the reachable set is far smaller (`fillDiffers` is meaningful only for the Special 8; `hasKnockout` only for non-`none`). The build step enumerates the reachable cross product, compiles every variant in CI as a correctness gate, and emits the GLSL. At runtime the cache is keyed `{key, backend, adapterName, driverVersion}` and persisted to disk; a driver upgrade invalidates it wholesale, which is correct and cheap.

---

## 11. CPU fallback path

### 11.1 When it runs

Three cases, all mandatory: (a) no GPU — driver blocklist, `app.getGPUFeatureStatus()` reports software, or the user disabled acceleration; (b) **context loss**, as the immediate stand-in while recreation is attempted (§9.4), so the app never shows black; (c) **headless / CLI export**, where there is no surface at all. The CPU compositor is also the **reference implementation** against which the GPU path is tested, so it is never allowed to rot.

### 11.2 Implementation

Rust, in `psyclone-core::compositor::cpu`, operating on `TILE_SIZE`-aligned spans.

- **SIMD.** `std::simd` (`portable_simd`) is still unstable, so the stable path is the [`wide`](https://crates.io/crates/wide) crate — `f32x8` on x86-64 AVX2, `f32x4` on aarch64 NEON, and `f32x4` mapped to WASM `simd128` under `-C target-feature=+simd128`. A `cfg(feature = "nightly_simd")` alternative selects `std::simd` where available so the migration is a feature flag, not a rewrite. Kernels are written once against a narrow `SimdF32` trait; the non-separable modes get a scalar fallback because `SetSat`/`ClipColor` branch per-lane and are not worth vectorizing until measured.
- **Layout.** Composite in **planar SoA within a tile** (R,G,B,A as four contiguous `f32` runs of `TILE_SIZE²`), not interleaved AoS. Conversion happens once on tile load. This is what makes `min`/`max`/`select` lanes free and mirrors Krita's contiguous-run iterator design ([R1 §3.7](../research/R1-photopea-gimp-krita.md)).
- **Parallelism.** `rayon` over tiles, with `par_chunks` on the tile list — the work is embarrassingly parallel because tiles do not share output. **In WASM, `rayon` needs threads, which need `SharedArrayBuffer`, which needs COOP/COEP (Spine C6).** Feature-detect `crossOriginIsolated` at startup: if true, use `wasm-bindgen-rayon`; if false, degrade to a **manual worker pool** where the compositor emits an explicit tile-range work list and each worker receives its ranges by `postMessage` with `ArrayBuffer` transfer (never structured clone), returning results the same way. Both paths sit behind one `TileExecutor` trait, and the single-threaded path is the third implementation.
- **Pacing.** Long CPU composites use GIMP's chunk-iterator idea ([R1 §2.3](../research/R1-photopea-gimp-krita.md)): a 3-sample sliding window of achieved throughput, adaptive chunk area targeting a fixed slice, and a priority region (the viewport) drained first with the remainder unioned back afterwards.

### 11.3 The parity requirement

> **Bit-identical is not achievable and must not be promised.** IEEE-754 guarantees correctly-rounded `+ − × ÷ sqrt`, so those agree exactly — but WGSL and GLSL ES specify only *ULP tolerances* for transcendentals, and neither dialect gives a portable way to forbid **fused multiply-add contraction** (`precise` is GLSL ES 3.20+/desktop 4.00+, not ES 3.00; WGSL has no equivalent). A contracted `a*b+c` differs from the un-contracted form by under 1 ULP, and that is enough to break bit-equality.

**What Psyclone requires instead — a provably-bounded difference, made tight by construction:**

1. **The CPU path mirrors the GPU's storage quantization.** Wherever the GPU materializes an RGBA16F render target — every group boundary, every ping-pong hop, every cached page — the CPU path rounds to `f16` at the same point (via the `half` crate). f16 rounding is **idempotent**, so this contributes a *fixed* error of at most 0.0623 of an 8-bit level regardless of nesting depth (measured: identical at depths 1, 2, 4, 8, 16), rather than an accumulating one.
2. **With that mirroring in place**, the remaining divergence is arithmetic only, and the tolerances are:

| Mode class | Operations | `TOL_ABS` (normalized) | in 8-bit levels |
|---|---|---|---|
| Arithmetic-only — Normal, Darken, Lighten, Multiply, Screen, Linear Burn/Dodge/Light, Difference, Exclusion, Subtract, Hard Mix, Overlay, Hard Light, Pin Light, Darker/Lighter Color | `+ − × min max abs clamp` compare | **2⁻¹³ = 1.22 × 10⁻⁴** | 0.031 |
| Division — Color Dodge, Color Burn, Vivid Light, Divide, `ClipColor`, `SetSat`, un-premultiply | adds `÷` | **2⁻¹² = 2.44 × 10⁻⁴** | 0.062 |
| Transcendental — Soft Light (`sqrt`), gamma-1.00 permutation (sRGB EOTF) | adds `sqrt`, `pow` | **2⁻¹¹ = 4.88 × 10⁻⁴** | 0.125 |

3. **Output-level rule.** After quantization to the document depth, CPU and GPU output must be **identical**, except where the pre-quantization value lies within `TOL_ABS` of a rounding tie. Such pixels may differ by exactly 1 level and must be **≤ 0.05% of the tile**. A difference of ≥ 2 levels anywhere, or a tie-band population above 0.05%, is a **test failure, not a tolerance**.
4. **32-bit float documents** use RGBA32F targets on both paths and drop the f16 mirroring; the tolerances above then apply directly at f32 precision.

`10-Testing-Strategy.md` owns the harness; §14's vectors are the input.

---

## 12. Effects & filters in the pipeline

### 12.1 Where things execute — the order

For a single layer, bottom to top of the evaluation order. This ordering is what makes layer styles non-obvious, so it is stated once and referenced everywhere.

```
1.  layer content            pixels / shape fill / text raster / smart-object raster
2.  smart filters            §12.3 — evaluated on the smart object's raster, in stack order,
                             each with its own mode + opacity, all sharing ONE filter mask
3.  layer effects            §12.2 — generated from the layer's SHAPE (post-mask if lmgm=0)
4.  layer mask, vector mask  §6.1 — multiplies shape (or crossfades the result if lmgm/vmgm = 1)
5.  blend-if                 §6.3 — multiplies shape; reads the backdrop
6.  fill opacity             §3 — pixels only; effects are NOT scaled by it
7.  clipping                 §5 — the run composites onto this layer's result if it is a base
8.  blend mode + opacity     §1.3 — the general equation, into the backdrop
9.  knockout                 §4.4 — replaces step 8's backdrop with the group's initial backdrop
```

Steps 3 and 4 swap when `lmgm`/`vmgm` = 1 (mask hides effects): the mask then becomes a final crossfade over layer+effects instead of shaping the layer before effects are generated.

### 12.2 Layer styles

The ten effects render in a fixed z-order, topmost first: **Bevel & Emboss · Stroke · Inner Shadow · Inner Glow · Satin · Color Overlay · Gradient Overlay · Pattern Overlay · Outer Glow · Drop Shadow**. Each carries its own blend mode and opacity ([04 §8](./04-Document-Model.md)), and each blends against what is beneath it *within the layer's own effect stack*, not against the page — except that "beneath it" means the page backdrop for the **exterior** effects (Outer Glow, Drop Shadow), which draw outside the layer's alpha.

> **[UNVERIFIED] — this z-order is derived from the Layer Style dialog / Layers-panel ordering confirmed against Photopea's string table ([R5 §7.4](../research/R5-photoshop-features-ui.md)), not from an Adobe rendering specification.** It is corroborated by what `Layer > Layer Style > Create Layer` produces, but Adobe publishes no normative statement. Registered as **OQ-05-13**; the PSD corpus test must pin it.

**`Blend Interior Effects as Group` (`infx`, default off)** decides how steps 3 and 8 interact:

- **off** — each interior effect (Inner Shadow, Inner Glow, Satin, Color/Gradient/Pattern Overlay) is a sibling element compositing with **its own** mode onto the layer's fill; the layer's mode then applies to the whole result.
- **on** — fill + interior effects are flattened into an **isolated sub-group** first, and the layer's mode applies to that flattened result.

Exterior effects (Drop Shadow, Outer Glow) are always outside the layer's alpha, are scaled by **Opacity but not Fill Opacity**, and are the reason `Fill = 0` shows "effects only". **Layer Knocks Out Drop Shadow** (on by default) subtracts the layer's alpha from the shadow's alpha before compositing, which is why a semi-transparent layer does not show its own shadow through itself.

**Effects on a group layer** apply to the group's flattened result, which is one of the two reasons a group is materialized even when its blend mode is Normal (the other is a group mask).

### 12.3 Smart filters

A smart filter stack lives **on the layer, above its content and below its effects** (step 2). Filters are individually toggleable and re-parameterizable, each has its own blend mode and opacity, and the whole stack shares **one** grayscale filter mask — not one mask per filter. Evaluation is a linear chain, not a graph: this is GIMP 3.x's per-drawable `filter_stack` model ([R1 §2.4](../research/R1-photopea-gimp-krita.md)), which gives ~95% of the power of a free-form DAG at a fraction of the evaluation complexity. Each filter contributes its `readExpand` to §8.4's chain, and the chain is evaluated **ROI-limited** — only over the visible region at the viewport's mip level during interaction, full-resolution on commit — which is darktable's darkroom-vs-export pipe distinction and is what keeps a 12-filter stack interactive (budgets **P6**/**P7**).

### 12.4 Gaussian blur — the three-tier strategy

| σ (document px, at the composite mip level) | Method | Error |
|---|---|---|
| σ ≤ 16 | **True separable Gaussian**, two passes (H then V), kernel radius `ceil(3σ)`, weights normalized to sum exactly 1.0 in f32 | reference |
| 16 < σ ≤ 64 | **Three iterated box blurs**, radii from the standard integer-box decomposition for the target σ | ≈ 3% peak deviation from a true Gaussian; the 3-box sum is a piecewise-quadratic B-spline approximation. Visually indistinguishable at these radii and **O(1) per pixel** instead of O(σ) |
| σ > 64 | **Mip-downsample → blur → upsample**: downsample by `2^k` where `k = floor(log2(σ/32))`, blur with `σ' = σ/2^k` at the reduced level, then bilinear-upsample | adds resampling error at high-frequency edges; acceptable because a σ > 64 blur has already destroyed that detail. **Never** run a 200-tap kernel at full resolution |

Separability is exact for a true Gaussian (the 2D kernel factors), so the two-pass form is not an approximation — only the truncation at `3σ` is, and it discards 0.3% of the mass. Box radii must be chosen so the three-box variance matches the target σ; naive equal radii undershoot. On WebGPU the H and V passes are compute dispatches with the row/column staged in workgroup memory; on WebGL2 they are fragment passes and cost roughly 1.5–2× the bandwidth (§9.3).

---

## 13. Precision & correctness

### 13.1 Why 8-bit intermediates are not acceptable

Measured by simulating a 40-layer stack against an exact-arithmetic reference, 3 000 random trials per cell, errors reported in 8-bit levels (max over trials):

| Stack (40 layers, α each) | u8 intermediates | u16 | **f16 (RGBA16F, ours)** |
|---|---|---|---|
| Normal, α = 0.05 | 4.3 | 0.013 | 0.36 |
| Multiply, α = 0.05 | 6.8 | 0.017 | 0.31 |
| **Soft Light, α = 0.50** | **91.1** | 0.574 | 3.62 |
| **Color Dodge, α = 0.15** | **248.6** | 0.033 | 0.37 |
| **Color Dodge, α = 0.50** | **255.0** | 0.004 | 0.00 |
| Mixed modes, random α | 10.0 (max), 0.59 RMS | 0.021 | 0.32 max, 0.051 RMS |

**8-bit intermediates lose the entire image** on a Color Dodge stack, and 91 of 255 levels on a Soft Light stack. The mechanism is error *amplification*, not accumulation: contractive modes (Multiply `∂B/∂Cb = Cs ≤ 1`, Screen `1−Cs ≤ 1`) keep quantization error bounded, but expansive modes do not — Color Dodge has `∂B/∂Cb = 1/(1−Cs)`, which is **255** at `Cs = 254/255`, so a single half-level rounding error becomes a full-scale error in one layer. Soft Light's `sqrt` branch has unbounded slope at 0, which is precisely why the W3C cubic exists (§2.2). A random-walk model (`√N × 0.289` levels ≈ 1.8 levels at N=40) predicts only the contractive case and is misleading.

**Therefore: floating-point working targets** — RGBA16F for 8-bit documents, RGBA32F for 16- and 32-bit documents (§13.3, Spine A6 / ADR-026). Not a preference — a correctness requirement for any document with more than a handful of non-contractive layers.

### 13.2 Premultiplied 8-bit storage is separately fatal

Round-trip error of `C → round(C·α·255)/255 → ÷α`, worst case over all `C` ([R3 §3.3](../research/R3-blend-modes-compositing.md), reproduced):

| `α` (8-bit) | 1 | 2 | 4 | 8 | 16 | 64 | 128 | 255 |
|---|---|---|---|---|---|---|---|---|
| max error (8-bit levels) | **127.0** | 63.5 | 31.8 | 15.9 | 7.9 | 2.0 | 1.0 | 0 |

At `α = 1/255` barely one bit of colour survives. This is the whole reason ADR-010 keeps the **model** straight-alpha and premultiplies only into ≥16-bit GPU textures.

### 13.3 f16 precision, and where it is not enough

| value | f16 ULP | in 8-bit levels | in 16-bit levels |
|---|---|---|---|
| 0.01 | 7.63 × 10⁻⁶ | 0.002 | 0.50 |
| 0.10 | 6.10 × 10⁻⁵ | 0.016 | 4.0 |
| 0.50 – 1.0 | 4.88 × 10⁻⁴ | 0.125 | **32.0** |

f16 is comfortably sufficient for 8-bit documents (≤ 0.125 of an output level per materialization, and f16 rounding is idempotent so it does not accumulate). **It is not sufficient for 16-bit documents**: near white, one f16 ULP spans 32 sixteen-bit levels.

> **Settled — Spine A6 / ADR-026.** Spine §3 originally listed RGBA16F as *the* working GPU format, with `U16` as a v2 bit depth. Taken together that would have silently truncated 16-bit documents to ~11 bits through every group boundary. **Amendment A6 adopted this section's measurement and made the compositing render-target format depth-dependent: RGBA16F for 8-bit documents, RGBA32F for 16-bit documents, RGBA32F for 32-bit float documents.** A6 supersedes the flat "RGBA16F on GPU" line in Spine §3 and is recorded as **ADR-026**; a flat "RGBA16F everywhere" backend is now a defect, not a simplification. It costs 2× texture bandwidth on documents that have already opted into 2× storage. This ratified and closed **OQ-05-14**.

The one case where f16 is visibly marginal even at 8-bit output is the Soft Light row of §13.1 (3.6 levels max over 3 000 adversarial trials, RMS 0.05). A6 does not rule on that case — it fixes the format by *document depth*, not by stack depth — so escalating an 8-bit document's accumulator to RGBA32F beyond some stack-depth threshold remains an unmeasured tuning question, noted on the closed OQ-05-14 entry in §16.

### 13.4 Rounding rules

- Accumulate in f32 (CPU) / f16 render targets (GPU). **`round()` exactly once**, at final output to the document depth or to the present surface.
- Round-half-away-from-zero on output (`floor(x·max + 0.5)`), matching PSD convention. Round-half-to-even would shift 8-bit midtones by half a level relative to Photoshop on flat fills.
- Clamp to `[0,1]` **before** every guarded comparison (INV-C3), not only after arithmetic.
- Never divide by `αo` without the `αo > 0` guard (INV-C2).

---

## 14. Test vectors

Every value below was regenerated from an independent reference implementation of §2 and matches [R3 §8](../research/R3-blend-modes-compositing.md)'s published tables to all six printed digits. Conventions in force: **Color Dodge/Burn — W3C ordering**; **Soft Light — W3C/PDF cubic**; **Hard Mix — direct additive threshold**; **Divide — backdrop guard first**; **Darker/Lighter Color — `Lum() = 0.3R + 0.59G + 0.11B`, `<=` / `>`**.

### 14.1 Separable modes, part 1 — corners and quarters

`B(Cb, Cs)`, six decimals. Columns are `(Cb, Cs)`.

| Mode | key | 0.00,0.00 | 0.00,1.00 | 1.00,0.00 | 1.00,1.00 | 0.25,0.75 | 0.75,0.25 | 0.50,0.50 | 0.20,0.80 |
|---|---|---|---|---|---|---|---|---|---|
| Normal | `norm` | 0.000000 | 1.000000 | 0.000000 | 1.000000 | 0.750000 | 0.250000 | 0.500000 | 0.800000 |
| Darken | `dark` | 0.000000 | 0.000000 | 0.000000 | 1.000000 | 0.250000 | 0.250000 | 0.500000 | 0.200000 |
| Multiply | `mul ` | 0.000000 | 0.000000 | 0.000000 | 1.000000 | 0.187500 | 0.187500 | 0.250000 | 0.160000 |
| Color Burn | `idiv` | 0.000000 | 0.000000 | **1.000000** | 1.000000 | 0.000000 | 0.000000 | 0.000000 | 0.000000 |
| Linear Burn | `lbrn` | 0.000000 | 0.000000 | 0.000000 | 1.000000 | 0.000000 | 0.000000 | 0.000000 | 0.000000 |
| Lighten | `lite` | 0.000000 | 1.000000 | 1.000000 | 1.000000 | 0.750000 | 0.750000 | 0.500000 | 0.800000 |
| Screen | `scrn` | 0.000000 | 1.000000 | 1.000000 | 1.000000 | 0.812500 | 0.812500 | 0.750000 | 0.840000 |
| Color Dodge | `div ` | 0.000000 | **0.000000** | 1.000000 | 1.000000 | 1.000000 | 1.000000 | 1.000000 | 1.000000 |
| Linear Dodge (Add) | `lddg` | 0.000000 | 1.000000 | 1.000000 | 1.000000 | 1.000000 | 1.000000 | 1.000000 | 1.000000 |
| Overlay | `over` | 0.000000 | 0.000000 | 1.000000 | 1.000000 | 0.375000 | 0.625000 | 0.500000 | 0.320000 |
| Soft Light | `sLit` | 0.000000 | 0.000000 | 1.000000 | 1.000000 | 0.375000 | 0.656250 | 0.500000 | 0.348800 |
| Hard Light | `hLit` | 0.000000 | 1.000000 | 0.000000 | 1.000000 | 0.625000 | 0.375000 | 0.500000 | 0.680000 |
| Vivid Light | `vLit` | 0.000000 | 0.000000 | 1.000000 | 1.000000 | 0.500000 | 0.500000 | 0.500000 | 0.500000 |
| Linear Light | `lLit` | 0.000000 | 1.000000 | 0.000000 | 1.000000 | 0.750000 | 0.250000 | 0.500000 | 0.800000 |
| Pin Light | `pLit` | 0.000000 | 1.000000 | 0.000000 | 1.000000 | 0.500000 | 0.500000 | 0.500000 | 0.600000 |
| Hard Mix | `hMix` | 0.000000 | **1.000000** | 1.000000 | 1.000000 | 1.000000 | 1.000000 | **1.000000** | 1.000000 |
| Difference | `diff` | 0.000000 | 1.000000 | 1.000000 | 0.000000 | 0.500000 | 0.500000 | 0.000000 | 0.600000 |
| Exclusion | `smud` | 0.000000 | 1.000000 | 1.000000 | 0.000000 | 0.625000 | 0.625000 | 0.500000 | 0.680000 |
| Subtract | `fsub` | 0.000000 | 0.000000 | 1.000000 | 0.000000 | 0.000000 | 0.500000 | 0.000000 | 0.000000 |
| Divide | `fdiv` | **0.000000** | 0.000000 | 1.000000 | 1.000000 | 0.333333 | 1.000000 | 1.000000 | 0.250000 |

**The five bolded cells are the discriminating asserts.** `ColorDodge(0,1) = 0` and `ColorBurn(1,0) = 1` fail under the PDF-2008 guard ordering (which gives 1 and 0). `HardMix(0,1) = 1` and `HardMix(0.5,0.5) = 1` fail if Hard Mix is implemented by thresholding Vivid Light (which gives 0 and 1). `Divide(0,0) = 0` is Psyclone's backdrop-first convention; **R3's own table uses the `Cs`-only guard and gives 1.0 here** — see OQ-05-04, and carry both expectations behind a flag.

### 14.2 Separable modes, part 2 — interior and near-boundary

| Mode | key | 0.05,0.95 | 0.95,0.05 | 0.60,0.40 | 0.40,0.60 | 0.33,0.66 | 0.10,0.10 | 0.90,0.90 | 0.50,0.51 |
|---|---|---|---|---|---|---|---|---|---|
| Normal | `norm` | 0.950000 | 0.050000 | 0.400000 | 0.600000 | 0.660000 | 0.100000 | 0.900000 | 0.510000 |
| Darken | `dark` | 0.050000 | 0.050000 | 0.400000 | 0.400000 | 0.330000 | 0.100000 | 0.900000 | 0.500000 |
| Multiply | `mul ` | 0.047500 | 0.047500 | 0.240000 | 0.240000 | 0.217800 | 0.010000 | 0.810000 | 0.255000 |
| Color Burn | `idiv` | 0.000000 | 0.000000 | 0.000000 | 0.000000 | 0.000000 | 0.000000 | 0.888889 | 0.019608 |
| Linear Burn | `lbrn` | 0.000000 | 0.000000 | 0.000000 | 0.000000 | 0.000000 | 0.000000 | 0.800000 | 0.010000 |
| Lighten | `lite` | 0.950000 | 0.950000 | 0.600000 | 0.600000 | 0.660000 | 0.100000 | 0.900000 | 0.510000 |
| Screen | `scrn` | 0.952500 | 0.952500 | 0.760000 | 0.760000 | 0.772200 | 0.190000 | 0.990000 | 0.755000 |
| Color Dodge | `div ` | 1.000000 | 1.000000 | 1.000000 | 1.000000 | 0.970588 | 0.111111 | 1.000000 | 1.000000 |
| Linear Dodge (Add) | `lddg` | 1.000000 | 1.000000 | 1.000000 | 1.000000 | 0.990000 | 0.200000 | 1.000000 | 1.000000 |
| Overlay | `over` | 0.095000 | 0.905000 | 0.520000 | 0.480000 | 0.435600 | 0.020000 | 0.980000 | 0.510000 |
| Soft Light | `sLit` | **0.159800** | 0.907250 | 0.552000 | 0.446491 | 0.408226 | 0.028000 | 0.938947 | 0.504142 |
| Hard Light | `hLit` | 0.905000 | 0.095000 | 0.480000 | 0.520000 | 0.544400 | 0.020000 | 0.980000 | 0.510000 |
| Vivid Light | `vLit` | 0.500000 | 0.500000 | 0.500000 | 0.500000 | 0.485294 | 0.000000 | 1.000000 | 0.510204 |
| Linear Light | `lLit` | 0.950000 | 0.050000 | 0.400000 | 0.600000 | 0.650000 | 0.000000 | 1.000000 | 0.520000 |
| Pin Light | `pLit` | 0.900000 | 0.100000 | 0.600000 | 0.400000 | 0.330000 | 0.100000 | 0.900000 | 0.500000 |
| Hard Mix | `hMix` | 1.000000 | 1.000000 | 1.000000 | 1.000000 | 0.000000 | 0.000000 | 1.000000 | 1.000000 |
| Difference | `diff` | 0.900000 | 0.900000 | 0.200000 | 0.200000 | 0.330000 | 0.000000 | 0.000000 | 0.010000 |
| Exclusion | `smud` | 0.905000 | 0.905000 | 0.520000 | 0.520000 | 0.554400 | 0.180000 | 0.180000 | 0.500000 |
| Subtract | `fsub` | 0.000000 | 0.900000 | 0.200000 | 0.000000 | 0.000000 | 0.000000 | 0.000000 | 0.000000 |
| Divide | `fdiv` | 0.052632 | 1.000000 | 1.000000 | 0.666667 | 0.500000 | 1.000000 | 1.000000 | 0.980392 |

### 14.3 Soft Light — variant discrimination

The single most commonly mis-implemented mode. Assert all four rows.

| `Cb` | `Cs` | **W3C/PDF cubic (correct)** | sqrt variant | Pegtop | illusions.hu |
|---|---|---|---|---|---|
| 0.05 | 0.75 | **0.111000** | 0.136803 | 0.073750 | 0.120236 |
| 0.10 | 1.00 | **0.296000** | 0.316228 | 0.190000 | 0.316228 |
| 0.20 | 0.20 | **0.104000** | 0.104000 | 0.104000 | 0.087209 |
| 0.50 | 0.75 | **0.603553** | 0.603553 | 0.625000 | 0.612547 |

Row 1 separates all four. Row 3 isolates illusions.hu. Row 4 isolates Pegtop. Additionally assert `SoftLight(0.25, 1.0) = 0.500000` — the `C¹` junction of the cubic and `sqrt` branches, and the best single regression assert for this mode.

### 14.4 Non-separable modes

Five `(Cb, Cs)` triples. `Lum(result)` is given because INV-C5 requires it to be exact.

| `Cb` | `Cs` | Mode | R | G | B | `Lum` |
|---|---|---|---|---|---|---|
| (0.2,0.6,0.9) | (0.8,0.3,0.1) | Hue | 0.885000 | 0.385000 | 0.185000 | 0.513000 |
| | | Saturation | 0.200000 | 0.600000 | 0.900000 | 0.513000 |
| | | Color | 0.885000 | 0.385000 | 0.185000 | 0.513000 |
| | | Luminosity | 0.115000 | 0.515000 | 0.815000 | 0.428000 |
| | | Darker Color | 0.800000 | 0.300000 | 0.100000 | 0.428000 |
| | | Lighter Color | 0.200000 | 0.600000 | 0.900000 | 0.513000 |
| (0.9,0.1,0.1) | (0.1,0.9,0.1) | Hue | 0.000000 | 0.576271 | 0.000000 | 0.340000 |
| | | Saturation | 0.900000 | 0.100000 | 0.100000 | 0.340000 |
| | | Color | 0.000000 | 0.576271 | 0.000000 | 0.340000 |
| | | **Luminosity** | **1.000000** | **0.388571** | **0.388571** | 0.572000 |
| | | Darker Color | 0.900000 | 0.100000 | 0.100000 | 0.340000 |
| | | Lighter Color | 0.100000 | 0.900000 | 0.100000 | 0.572000 |
| (0.5,0.5,0.5) | (0.9,0.2,0.4) | Hue | 0.500000 | 0.500000 | 0.500000 | 0.500000 |
| | | Saturation | 0.500000 | 0.500000 | 0.500000 | 0.500000 |
| | | Color | 0.968000 | 0.268000 | 0.468000 | 0.500000 |
| | | Luminosity | 0.432000 | 0.432000 | 0.432000 | 0.432000 |
| (1.0,0.0,0.0) | (0.0,0.0,1.0) | Hue | 0.213483 | 0.213483 | 1.000000 | 0.300000 |
| | | Saturation | 1.000000 | 0.000000 | 0.000000 | 0.300000 |
| | | Color | 0.213483 | 0.213483 | 1.000000 | 0.300000 |
| | | Luminosity | 0.366667 | 0.000000 | 0.000000 | 0.110000 |
| (0.25,0.5,0.75) | (0.75,0.5,0.25) | Hue | 0.655000 | 0.405000 | 0.155000 | 0.452500 |
| | | Saturation | 0.250000 | 0.500000 | 0.750000 | 0.452500 |
| | | Color | 0.655000 | 0.405000 | 0.155000 | 0.452500 |
| | | Luminosity | 0.345000 | 0.595000 | 0.845000 | 0.547500 |
| | | Darker Color | 0.250000 | 0.500000 | 0.750000 | 0.452500 |
| | | Lighter Color | 0.750000 | 0.500000 | 0.250000 | 0.547500 |

The bolded Luminosity row exercises the `x > 1` `ClipColor` branch. Row 1's `Hue == Color` is a good sanity check: `Sat(Cs) == Sat(Cb) == 0.7`, so `SetSat` is a no-op there. Row 3's `Hue == Saturation == Cb` is another: `Sat(Cb) = 0`, so a grey backdrop cannot receive a hue.

Helper asserts: `Lum((0.2,0.6,0.9)) = 0.513` · `Sat((0.2,0.6,0.9)) = 0.7` · `SetLum((1,0,0),0.9) = (1.0, 0.857143, 0.857143)` · `SetLum((0,0,1),0.05) = (0, 0, 0.454545)` · `SetLum((1,1,1),0.5) = (0.5,0.5,0.5)` · `SetSat((0.8,0.3,0.1),0.7) = (0.7,0.2,0.0)` · `SetSat((0.5,0.5,0.2),0.7) = (0.7,0.7,0.0)` (tie case) · `SetSat((0.5,0.5,0.5),0.7) = (0,0,0)`.

> **[UNVERIFIED] — Darker/Lighter Color weight discriminators.** These four 8-bit pairs give **opposite** answers under Rec.601 `Lum()` (ours) and Rec.709, and would settle OQ-05-05 empirically against Photoshop. They are carried as `xfail` until measured:
> `(196,84,20)` vs `(46,130,51)` · `(126,148,10)` vs `(208,79,203)` · `(105,88,145)` vs `(75,102,139)` · `(205,123,59)` vs `(105,156,34)`.

### 14.5 Alpha compositing

`Co = [(1−αs)·αb·Cb + (1−αb)·αs·Cs + αs·αb·B] / αo`, `αo = αs + αb(1−αs)`, `co = Co·αo`. `Cb = 0.8`, `Cs = 0.4` throughout.

| Mode | `B` | `αb` | `αs` | `Co` (straight) | `αo` | `co` (premul) |
|---|---|---|---|---|---|---|
| Normal `norm` | 0.400000 | 1.00 | 1.00 | 0.400000 | 1.000000 | 0.400000 |
| | | 0.50 | 0.50 | 0.533333 | 0.750000 | 0.400000 |
| | | **0.00** | **1.00** | 0.400000 | 1.000000 | 0.400000 |
| | | 0.25 | 0.75 | 0.430769 | 0.812500 | 0.350000 |
| Multiply `mul ` | 0.320000 | 1.00 | 1.00 | 0.320000 | 1.000000 | 0.320000 |
| | | 1.00 | 0.50 | 0.560000 | 1.000000 | 0.560000 |
| | | 0.50 | 1.00 | 0.360000 | 1.000000 | 0.360000 |
| | | 0.50 | 0.50 | 0.506667 | 0.750000 | 0.380000 |
| | | **0.00** | **1.00** | **0.400000** | 1.000000 | 0.400000 |
| | | 1.00 | 0.00 | 0.800000 | 1.000000 | 0.800000 |
| | | 0.25 | 0.75 | 0.412308 | 0.812500 | 0.335000 |
| | | **0.00** | **0.00** | **0.000000** | **0.000000** | 0.000000 |
| Screen `scrn` | 0.880000 | 1.00 | 1.00 | 0.880000 | 1.000000 | 0.880000 |
| | | 0.50 | 0.50 | 0.693333 | 0.750000 | 0.520000 |
| | | 0.00 | 1.00 | 0.400000 | 1.000000 | 0.400000 |
| | | 0.25 | 0.75 | 0.541538 | 0.812500 | 0.440000 |
| Color Dodge `div ` | 1.000000 | 1.00 | 1.00 | 1.000000 | 1.000000 | 1.000000 |
| | | 1.00 | 0.50 | 0.900000 | 1.000000 | 0.900000 |
| | | 0.50 | 0.50 | 0.733333 | 0.750000 | 0.550000 |
| | | 0.25 | 0.75 | 0.569231 | 0.812500 | 0.462500 |
| Overlay `over` | 0.760000 | 1.00 | 1.00 | 0.760000 | 1.000000 | 0.760000 |
| | | 1.00 | 0.50 | 0.780000 | 1.000000 | 0.780000 |
| | | 0.50 | 0.50 | 0.653333 | 0.750000 | 0.490000 |
| | | 0.25 | 0.75 | 0.513846 | 0.812500 | 0.417500 |

**The `αb = 0, αs = 1` rows are the essential assert (INV-C1): Multiply over a fully transparent backdrop returns `Cs = 0.4`, not black.** Any implementation returning 0 has the blend/composite order wrong. The `αb = αs = 0` row is INV-C2: output must be `(0,0,0,0)` with no division.

### 14.6 JSON — drop-in test data

The full file lives at `crates/psyclone-core/tests/data/blend-vectors.json` and is generated by `tools/gen-blend-vectors`, which is the same reference implementation used to produce the tables above. Schema and a representative slice:

```json
{
  "$schema": "psyclone/test-vectors/blend-v1",
  "space": "gamma-encoded document RGB, normalized [0,1]",
  "conventions": {
    "colorDodgeColorBurn": "W3C ordering (backdrop guard first)",
    "softLight": "W3C/PDF cubic D(x)",
    "hardMix": "direct additive threshold",
    "divide": "backdrop guard first: Divide(0,0)=0  [OQ-05-04: alt convention gives 1]",
    "darkerLighterColor": "Lum() = 0.3R+0.59G+0.11B, <= for Darker, > for Lighter  [OQ-05-05]"
  },
  "separable": {
    "_pairs": [[0,0],[0,1],[1,0],[1,1],[0.25,0.75],[0.75,0.25],[0.5,0.5],[0.2,0.8],
               [0.05,0.95],[0.95,0.05],[0.6,0.4],[0.33,0.66],[0.5,0.51]],
    "norm": [0, 1, 0, 1, 0.75, 0.25, 0.5, 0.8, 0.95, 0.05, 0.4, 0.66, 0.51],
    "dark": [0, 0, 0, 1, 0.25, 0.25, 0.5, 0.2, 0.05, 0.05, 0.4, 0.33, 0.5],
    "mul ": [0, 0, 0, 1, 0.1875, 0.1875, 0.25, 0.16, 0.0475, 0.0475, 0.24, 0.2178, 0.255],
    "idiv": [0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0.019608],
    "lbrn": [0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0.01],
    "lite": [0, 1, 1, 1, 0.75, 0.75, 0.5, 0.8, 0.95, 0.95, 0.6, 0.66, 0.51],
    "scrn": [0, 1, 1, 1, 0.8125, 0.8125, 0.75, 0.84, 0.9525, 0.9525, 0.76, 0.7722, 0.755],
    "div ": [0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.970588, 1],
    "lddg": [0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.99, 1],
    "over": [0, 0, 1, 1, 0.375, 0.625, 0.5, 0.32, 0.095, 0.905, 0.52, 0.4356, 0.51],
    "sLit": [0, 0, 1, 1, 0.375, 0.65625, 0.5, 0.3488, 0.1598, 0.90725, 0.552, 0.408226, 0.504142],
    "hLit": [0, 1, 0, 1, 0.625, 0.375, 0.5, 0.68, 0.905, 0.095, 0.48, 0.5444, 0.51],
    "vLit": [0, 0, 1, 1, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.485294, 0.510204],
    "lLit": [0, 1, 0, 1, 0.75, 0.25, 0.5, 0.8, 0.95, 0.05, 0.4, 0.65, 0.52],
    "pLit": [0, 1, 0, 1, 0.5, 0.5, 0.5, 0.6, 0.9, 0.1, 0.6, 0.33, 0.5],
    "hMix": [0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1],
    "diff": [0, 1, 1, 0, 0.5, 0.5, 0, 0.6, 0.9, 0.9, 0.2, 0.33, 0.01],
    "smud": [0, 1, 1, 0, 0.625, 0.625, 0.5, 0.68, 0.905, 0.905, 0.52, 0.5544, 0.5],
    "fsub": [0, 0, 1, 0, 0, 0.5, 0, 0, 0, 0.9, 0.2, 0, 0],
    "fdiv": [0, 0, 1, 1, 0.333333, 1, 1, 0.25, 0.052632, 1, 1, 0.5, 0.980392]
  },
  "nonSeparable": {
    "_triples": [[[0.2,0.6,0.9],[0.8,0.3,0.1]], [[0.9,0.1,0.1],[0.1,0.9,0.1]],
                 [[0.5,0.5,0.5],[0.9,0.2,0.4]], [[1,0,0],[0,0,1]],
                 [[0.25,0.5,0.75],[0.75,0.5,0.25]]],
    "hue ": [[0.885,0.385,0.185], [0,0.576271,0], [0.5,0.5,0.5],
             [0.213483,0.213483,1], [0.655,0.405,0.155]],
    "sat ": [[0.2,0.6,0.9], [0.9,0.1,0.1], [0.5,0.5,0.5], [1,0,0], [0.25,0.5,0.75]],
    "colr": [[0.885,0.385,0.185], [0,0.576271,0], [0.968,0.268,0.468],
             [0.213483,0.213483,1], [0.655,0.405,0.155]],
    "lum ": [[0.115,0.515,0.815], [1,0.388571,0.388571], [0.432,0.432,0.432],
             [0.366667,0,0], [0.345,0.595,0.845]],
    "dkCl": [[0.8,0.3,0.1], [0.9,0.1,0.1], [0.9,0.2,0.4], [0,0,1], [0.25,0.5,0.75]],
    "lgCl": [[0.2,0.6,0.9], [0.1,0.9,0.1], [0.5,0.5,0.5], [1,0,0], [0.75,0.5,0.25]]
  },
  "alphaComposite": [
    { "mode": "norm", "Cb": 0.8, "Cs": 0.4, "ab": 1.0,  "as": 1.0,  "Co": 0.4,      "ao": 1.0,    "co": 0.4 },
    { "mode": "norm", "Cb": 0.8, "Cs": 0.4, "ab": 0.5,  "as": 0.5,  "Co": 0.533333, "ao": 0.75,   "co": 0.4 },
    { "mode": "norm", "Cb": 0.8, "Cs": 0.4, "ab": 0.0,  "as": 1.0,  "Co": 0.4,      "ao": 1.0,    "co": 0.4 },
    { "mode": "norm", "Cb": 0.8, "Cs": 0.4, "ab": 0.25, "as": 0.75, "Co": 0.430769, "ao": 0.8125, "co": 0.35 },
    { "mode": "mul ", "Cb": 0.8, "Cs": 0.4, "ab": 1.0,  "as": 1.0,  "Co": 0.32,     "ao": 1.0,    "co": 0.32 },
    { "mode": "mul ", "Cb": 0.8, "Cs": 0.4, "ab": 1.0,  "as": 0.5,  "Co": 0.56,     "ao": 1.0,    "co": 0.56 },
    { "mode": "mul ", "Cb": 0.8, "Cs": 0.4, "ab": 0.5,  "as": 1.0,  "Co": 0.36,     "ao": 1.0,    "co": 0.36 },
    { "mode": "mul ", "Cb": 0.8, "Cs": 0.4, "ab": 0.5,  "as": 0.5,  "Co": 0.506667, "ao": 0.75,   "co": 0.38 },
    { "mode": "mul ", "Cb": 0.8, "Cs": 0.4, "ab": 0.0,  "as": 1.0,  "Co": 0.4,      "ao": 1.0,    "co": 0.4 },
    { "mode": "mul ", "Cb": 0.8, "Cs": 0.4, "ab": 1.0,  "as": 0.0,  "Co": 0.8,      "ao": 1.0,    "co": 0.8 },
    { "mode": "mul ", "Cb": 0.8, "Cs": 0.4, "ab": 0.25, "as": 0.75, "Co": 0.412308, "ao": 0.8125, "co": 0.335 },
    { "mode": "mul ", "Cb": 0.8, "Cs": 0.4, "ab": 0.0,  "as": 0.0,  "Co": 0.0,      "ao": 0.0,    "co": 0.0 },
    { "mode": "scrn", "Cb": 0.8, "Cs": 0.4, "ab": 0.5,  "as": 0.5,  "Co": 0.693333, "ao": 0.75,   "co": 0.52 },
    { "mode": "scrn", "Cb": 0.8, "Cs": 0.4, "ab": 0.25, "as": 0.75, "Co": 0.541538, "ao": 0.8125, "co": 0.44 },
    { "mode": "div ", "Cb": 0.8, "Cs": 0.4, "ab": 1.0,  "as": 0.5,  "Co": 0.9,      "ao": 1.0,    "co": 0.9 },
    { "mode": "div ", "Cb": 0.8, "Cs": 0.4, "ab": 0.5,  "as": 0.5,  "Co": 0.733333, "ao": 0.75,   "co": 0.55 },
    { "mode": "div ", "Cb": 0.8, "Cs": 0.4, "ab": 0.25, "as": 0.75, "Co": 0.569231, "ao": 0.8125, "co": 0.4625 },
    { "mode": "over", "Cb": 0.8, "Cs": 0.4, "ab": 1.0,  "as": 0.5,  "Co": 0.78,     "ao": 1.0,    "co": 0.78 },
    { "mode": "over", "Cb": 0.8, "Cs": 0.4, "ab": 0.5,  "as": 0.5,  "Co": 0.653333, "ao": 0.75,   "co": 0.49 },
    { "mode": "over", "Cb": 0.8, "Cs": 0.4, "ab": 0.25, "as": 0.75, "Co": 0.513846, "ao": 0.8125, "co": 0.4175 }
  ],
  "softLightVariants": {
    "_note": "assert column 'w3c'; the others must NOT match",
    "cases": [
      { "Cb": 0.05, "Cs": 0.75, "w3c": 0.111,    "sqrt": 0.136803, "pegtop": 0.07375, "illusions": 0.120236 },
      { "Cb": 0.10, "Cs": 1.00, "w3c": 0.296,    "sqrt": 0.316228, "pegtop": 0.19,    "illusions": 0.316228 },
      { "Cb": 0.20, "Cs": 0.20, "w3c": 0.104,    "sqrt": 0.104,    "pegtop": 0.104,   "illusions": 0.087209 },
      { "Cb": 0.50, "Cs": 0.75, "w3c": 0.603553, "sqrt": 0.603553, "pegtop": 0.625,   "illusions": 0.612547 },
      { "Cb": 0.25, "Cs": 1.00, "w3c": 0.5,      "sqrt": 0.5,      "pegtop": 0.375,   "illusions": 0.5 }
    ]
  },
  "helpers": {
    "Lum":    [[[0.2,0.6,0.9], 0.513], [[0.9,0.1,0.1], 0.34], [[1,1,1], 1.0]],
    "Sat":    [[[0.2,0.6,0.9], 0.7], [[0.5,0.5,0.5], 0.0]],
    "SetLum": [[[1,0,0], 0.9, [1.0,0.857143,0.857143]], [[0,0,1], 0.05, [0.0,0.0,0.454545]],
               [[1,1,1], 0.5, [0.5,0.5,0.5]]],
    "SetSat": [[[0.8,0.3,0.1], 0.7, [0.7,0.2,0.0]], [[0.5,0.5,0.2], 0.7, [0.7,0.7,0.0]],
               [[0.5,0.5,0.5], 0.7, [0.0,0.0,0.0]]]
  },
  "dissolve": {
    "_note": "assert bit-exactness across Rust / WGSL / GLSL before compositing anything",
    "lowbias32": [[0, 0], [1, 1753845952], [2, 3507691905], [3, 1408362973],
                  [4294967295, 1734902346]],
    "threshold": [
      { "x": 0,   "y": 0,   "seed": 0, "mix": 0,          "h": 0,          "t": 0.0 },
      { "x": 1,   "y": 0,   "seed": 0, "mix": 2654435769, "h": 33350994,   "t": 0.0077651143 },
      { "x": 0,   "y": 1,   "seed": 0, "mix": 2246822507, "h": 520022130,  "t": 0.1210770607 },
      { "x": 123, "y": 456, "seed": 7, "mix": 3661968904, "h": 2375081201, "t": 0.5529916286 }
    ]
  }
}
```

Tolerances for comparing an implementation against this file are §11.3's `TOL_ABS` table. The `dissolve.lowbias32` pairs exist so the hash can be verified independently of the compositor, in all three languages, before any pixel is composited.

---

## 15. Performance budget

The user-facing budgets are owned by [`08-Performance-and-Tech-Decisions.md`](./08-Performance-and-Tech-Decisions.md) §B.1 and are **not** re-decided here. This section derives what those budgets imply for the compositor in tiles and pixels, so the render graph can be sized before it is written.

**Geometry, per Spine A1 (revised), at the default `tileSize = 128`.** Storage tile 128 × 128 → 16 384 px, **64 KiB at RGBA8, 128 KiB at RGBA16F, 256 KiB at RGBA32F**. GPU atlas page **512 × 512** — fixed, independent of `tileSize`, so 4 × 4 storage tiles at the default — → 262 144 px, **2 MiB at RGBA16F** and 4 MiB at RGBA32F. Reference viewport 2560 × 1440 = 3.69 Mpx = **15 atlas pages** (5 × 3, bottom row partial), or **240 storage tiles** (20 × 12).

> **Arithmetic correction to Spine A1.** A1 states "128×128 (64 KB at RGBA8, 256 KB at RGBA16F)". 16 384 px × 8 B/px = **128 KiB**, not 256 KiB; 256 KiB is the RGBA32F figure. This is a slip in a parenthetical, not in the ruling — the tile size decision stands unchanged, and no budget in [08 §B.2](./08-Performance-and-Tech-Decisions.md) depends on it. Flagged for the Spine to correct.

**Assumed throughput** — a target to validate in the Phase 1 benchmark, not a measurement: **1.0 Gpx/s per composite pass** at RGBA16F on the reference desktop GPU, for the ~60–120 ALU-op separable kernel with two texture loads. The non-separable kernel is charged at **0.4 Gpx/s** (`ClipColor` + `SetSat` + the division). CPU: **150 Mpx/s per core** for a separable f32 SIMD kernel, **40 Mpx/s per core** non-separable; 8 cores → ~1.2 Gpx/s and ~0.3 Gpx/s.

| Op | Doc-08 budget | Composite work implied | Passes | Time at 1 Gpx/s |
|---|---|---|---|---|
| **Brush dab**, 100 px brush, zoom 1:1 | **P1** 32 ms pointer-to-photon; **P3** 16.7 ms steady | dirty ≈ 200 × 200 px → snaps to at most 2 × 2 storage tiles = 4 tiles = 65 kpx (worst case 1 atlas page) | 2 — active layer + above-cache (§8.6) | **0.13 ms** for 4 tiles, 0.52 ms for a full page. Comfortable; the budget is spent on input latency and present, not compositing. |
| **Brush dab**, above-cache invalid (adjustment layer above) | same | same pixels × depth to the first backdrop-dependent element | 2 + *k* | 0.13 ms × (2 + *k*). *k* > 20 breaks P3 — surface it in the profiler. |
| **Layer reorder**, 60 layers | **P5** 100 ms | full viewport, all layers between old and new z (both caches invalid across the span) | ≤ 60 | 3.69 Mpx × 60 = 221 Mpx → **221 ms**. **Over budget at full resolution.** Mitigation is mandatory: composite the first frame at `L+1` (¼ the pixels → 55 ms) and refine asynchronously. |
| **Adjustment slider drag** | **P6** 16.7 ms at proxy resolution | viewport at the *current* mip level, from the adjustment layer up | 1 + layers above | 3.69 Mpx × (1 + 10) = 41 Mpx → 41 ms at L=0. **Drop one mip level during drag** → 10 Mpx → **10 ms**. This is why P6 says "at proxy resolution". |
| **Adjustment commit** | **P7** 300 ms | full document, all layers above | as above | 6000 × 4000 = 24 Mpx × 11 = 264 Mpx → 264 ms. Inside budget, off the interaction path, progressive by tile. |
| **Zoom step** | **P4** 16.7 ms | one full viewport at the new level; group caches at that level are usually cold | ≤ depth of backdrop-dependent stack | worst 3.69 Mpx × 12 = 44 Mpx → 44 ms. Mitigation: present the *old* level upscaled for one frame while the new level fills, so the frame budget is met and the refinement is one frame late. |
| **Pan** | **P4** 16.7 ms | only newly-exposed tiles — typically one tile row/column, 225 → ~15 tiles | 2 | **0.5 ms**. Caches are tiled in document space, so pan is nearly free. |
| **Export PNG** 6000 × 4000 | **P11** 3 s | full document at **level 0**, every layer, no caches, no viewport clip | 60 | 24 Mpx × 60 = 1 440 Mpx → **1.44 s** GPU. CPU fallback at 1.2 Gpx/s → 1.2 s separable, ~3.6 s if the stack is non-separable-heavy — at the budget edge, which is the honest answer. |

**Three rules that fall out of this table.**

1. **The above/below cache is not an optimization, it is the design.** Without it, a brush dab costs 60 passes instead of 2, and P1/P3 are unreachable at any plausible fill rate.
2. **Anything that touches the whole viewport across many layers must drop a mip level for the interactive frame** and refine after. Reorder, adjustment drag and zoom all fall in this class. This is Krita's Instant Preview / LodN trade and darktable's ROI pipe, applied to the same problem.
3. **Export is the only path with no budget slack and no shortcuts available** — level 0, no cache, no clipping — so it is the one place where the non-separable kernel's 2.5× cost is worth optimizing.

**Per-frame ceilings**, derived from **P3** (16.7 ms) with 60% of the frame allocated to compositing and the rest to input, IR encode, present and slack:

| | 60 Hz | 120 Hz |
|---|---|---|
| Composite budget | 10 ms | 5 ms |
| Pixels at 1 Gpx/s | **10 Mpx** | **5 Mpx** |
| Atlas pages (512²) | 38 | 19 |
| Storage tiles (128²) | 610 | 305 |
| Render IR size ceiling | ≤ 2 ms encode+decode, per [OQ-03-02](./03-Architecture-Overview.md) | same |

---

## 16. Open questions

Registered per this document's `OQ-05-nn` namespace. Each names what would settle it.

| # | Question | Why it is open | How to settle |
|---|---|---|---|
| **OQ-05-01** | Does compositing at mip level `L` diverge visibly from the downsampled level-0 composite on real documents? | Blend modes are nonlinear so the two are not equal; the magnitude is unmeasured and mode-dependent. Photoshop makes the same trade, so the bar is "not worse than Photoshop", not "exact". | Golden-image diff of `composite(L)` vs `downsample(composite(0))` across the PSD corpus at L = 1..4, per blend mode. If any mode exceeds 2 levels mean, force it to composite at level 0 and downsample. |
| **OQ-05-02** | Is the per-frame render IR small enough to keep Spine Rule 4(b) tenable? | Inherited from [OQ-03-02](./03-Architecture-Overview.md); the IR shape in §8.2 is this document's contribution to it and is unmeasured. | Phase 2 HUD: measure encode + decode at 60 layers / 4K. > 2 ms ⇒ prototype `wgpu` in the core (§9.5). |
| **OQ-05-03** | What does Photoshop compute for Vivid Light at exactly 100% fill/opacity? | **[UNVERIFIED]** — Adobe bug `13451081`, marked Won't Fix, present since PS 7.0; 99% matches the textbook result and 100% does not. | Measure a 100%-vs-99% ramp against Photoshop across the 8-bit grid; if a closed form emerges, add it as a mode-15 special case behind a compatibility flag. |
| **OQ-05-04** | `Divide(0, 0)` — 0 or 1? | **[UNVERIFIED]** — Juckett says 1, PhotoBlogStop says 0. We chose 0 (backdrop guard first), R3's verification table used 1. | One Photoshop measurement. The test suite carries both behind a flag until then. |
| **OQ-05-05** | Which luminance weights does Darker/Lighter Color use — Rec.601 `Lum()` or Rec.709? And is the tie comparator `<` or `<=`? | **[UNVERIFIED]** — the known forum test case does not discriminate. | The four discriminating 8-bit pairs in §14.4, measured against Photoshop. |
| **OQ-05-06** | Does a 64×64 blue-noise field match Photoshop's dissolve grain better than the position hash? | **[UNVERIFIED]** — R3 says blue noise is visually closer and Bayer is definitely wrong, but Photoshop's actual field is undocumented and session-scoped. | Visual A/B at several opacities against a Photoshop screenshot; FFT of both fields. Purely cosmetic — the hash is correct and stable either way. |
| **OQ-05-07** | Does Photoshop show a visible pop when a Dissolve layer crosses the zoom threshold where dissolve degrades to its expectation (§2.7)? | **[UNVERIFIED]** — our L ≥ 3 rule is principled (the expectation of the thresholded alpha *is* the fractional alpha) but the transition is a discontinuity. | Compare against Photoshop at a zoom sweep. If Photoshop pops too, match it; if not, extend exact evaluation to L = 3 and eat the 64× cost on dissolve layers only. |
| **OQ-05-08** | The exact Fill-vs-Opacity formula for the Special 8. | **[UNVERIFIED]** — Adobe publishes nothing and R3 explicitly forbids inventing one. Photopea passes `fill` into the blend function, which corroborates the *mechanism* but not the math. | Measure a 2D sweep (`Cb × Cs`) at each of 10 fill values, per mode, against Photoshop; fit a per-mode 1D or 2D calibration LUT. Until then, ship the documented divergence. |
| **OQ-05-09** | Should we reproduce Adobe bug `657703` (Blend If stops working when a clipped layer is on the group)? | It is a bug, but PSD fidelity is the product's wedge and a golden-image corpus rendered by Photoshop will contain it. | Decide once the corpus exists. Default: correct behaviour, with the divergence documented and the corpus case marked expected-different. |
| **OQ-05-10** | Mask density before or after feather? | **[UNVERIFIED]** — R3 infers feather-then-density from the parameter grouping. The two differ at feathered boundaries. | Render a feathered mask at density 50% in Photoshop and compare both orderings. |
| **OQ-05-11** | Blend If: linear or gamma ramp; what exactly is "composite gray"; shape or final crossfade; do per-channel ranges multiply or override? | **[UNVERIFIED]** — four independent unknowns, none documented by Adobe. | Four small measurement documents, one per sub-question. The standard reconstruction we ship matches observed behaviour, so this is refinement, not correction. |
| **OQ-05-12** | What σ does Photoshop's Gaussian Blur "Radius" parameter correspond to? | **[UNVERIFIED]** — not in the research corpus, and our §8.4 expansion rules depend on it for dirty-rect correctness (not for visual match). | Blur a delta impulse at several radii in Photoshop and fit σ. Affects the parameter mapping only; the kernel is already correct. |
| **OQ-05-13** | Is the ten-effect z-order in §12.2 actually Photoshop's render order? | **[UNVERIFIED]** — derived from the Layer Style dialog / Layers-panel ordering (R5 §7.4) and corroborated by `Create Layer`, but Adobe publishes no normative statement. | A PSD with all ten effects in mutually-visible positions, rendered by Photoshop, diffed against ours. |
| **OQ-05-14** | **Resolved 2026-08-06 — ratified.** ~~Should the working GPU format be RGBA32F for 16-bit documents?~~ | §13.3's measurement (one f16 ULP spans **32 sixteen-bit levels** near white) was accepted. **Spine amendment A6 / ADR-026** makes the compositing render target depth-dependent — RGBA16F for 8-bit documents, **RGBA32F for 16- and 32-bit documents** — superseding the flat "RGBA16F" line in Spine §3. | Closed. *Residual, not part of the ratification:* whether an **8-bit** document's accumulator should escalate to RGBA32F beyond some stack-depth threshold (the Soft Light case, 3.6 levels at 40 layers) is a tuning question A6 does not rule on — settle it with a bandwidth-vs-accuracy benchmark on Profile B. |
| **OQ-05-15** | What is the real fill rate of the composite kernel on the reference GPUs? | Every number in §15 hangs off an assumed 1.0 / 0.4 Gpx/s. | `bench/composite-fillrate`: a synthetic N-layer stack at 4K, per mode, on the Phase 1 hardware matrix. This gates the §15 table being treated as a budget rather than a guess. |
| **OQ-05-16** | §1.5 **INV-C6** lists *"Normal/Multiply at `Cs=1`"* among the modes that are neutral at their neutral colour. Is that a slip? | §2.1 defines `B_norm(Cb, Cs) = Cs`, so `B_norm(Cb, 1) = 1`, not `Cb` — Normal is *"identity in `Cs`"* (§2.1's own words), which is the opposite property. Multiply *is* neutral at `Cs=1`. No other invariant depends on the claim and no test vector contradicts §2.1, so this is almost certainly a grouping artefact in INV-C6's prose rather than a maths error. Raised by **P0-22**, which could not assert INV-C6 as written. | Editorial: strike `Normal/` from INV-C6, or state explicitly which property Normal is meant to have there. `crates/psyclone-testkit/src/blend/mod.rs::every_mode_is_neutral_at_its_neutral_colour_inv_c6` carries the omission with this OQ cited, and must be updated in the same change. |
| **OQ-05-17** | §14.6's JSON is a *"representative slice"*, the full file it points at does not exist, and the generator it names does not exist. Which is the source of truth? | §14.6 says *"The full file lives at `crates/psyclone-core/tests/data/blend-vectors.json` and is generated by `tools/gen-blend-vectors`"*. Neither is in the tree, and `tools/gen-blend-vectors` is not a Cargo workspace member (`10` §12.1 names it too). So the slice is all the data there is, and it is a strict subset of §14's printed tables: **13 of §14.1+§14.2's 16 `(Cb,Cs)` pairs** (`(0.4,0.6)`, `(0.1,0.1)` and `(0.9,0.9)` absent, taking `ColorBurn(0.9,0.9)=0.888889`, `Exclusion(0.9,0.9)=0.18` and `Divide(0.4,0.6)=0.666667` with them) and **20 of §14.5's 24 alpha rows** (missing `scrn` at `(1,1)` and `(0,1)`, `div ` at `(1,1)`, `over` at `(1,1)` — one of which is an INV-C1 row). Separately, three of the four `dissolve.threshold` rows use `seed = 0`, which §2.7 forbids **for a layer**; they exercise the `lowbias32(0)=0` fixed point deliberately, but a fixture validator that enforced §2.7's seed range would reject the file. **P0-22 transcribed the slice verbatim and repaired nothing** — inventing the missing cells in the loader would make the oracle its own authority. | Write `tools/gen-blend-vectors` (a workspace member, sharing no code with `psyclone-core` or `psyclone-testkit`, per `10` §5.2's independence rule), regenerate the full file covering all 16 pairs and all 24 alpha rows, and settle OQ-10-16's path question in the same change. Until then `crates/psyclone-testkit/src/vectors.rs::BlendVectors::load` documents the gaps and `tests/blend_conformance.rs::the_fixture_reports_its_own_coverage` fails if the counts change silently. |

---

## Appendix — source index

| Topic | Where |
|---|---|
| All blend formulas, group/clip/mask semantics, gamma, test vectors | [`research/R3-blend-modes-compositing.md`](../research/R3-blend-modes-compositing.md) |
| WebGPU/WebGL2 capabilities, float textures, sRGB, context limits, colour management | [`research/R4-electron-gpu-constraints.md`](../research/R4-electron-gpu-constraints.md) |
| Photopea's shader compositor, GIMP's projection, Krita's tile engine and scheduler, Figma's WebGPU migration | [`research/R1-photopea-gimp-krita.md`](../research/R1-photopea-gimp-krita.md) |
| PSD blend keys, `iOpa`, tagged blocks | [`research/R2-psd-format-agpsd.md`](../research/R2-psd-format-agpsd.md) |
| Layer styles, smart filters, Blending Options UI | [`research/R5-photoshop-features-ui.md`](../research/R5-photoshop-features-ui.md) |
| Data types (`BlendParams`, `BlendMode`, `LayerMask`, `BlendIf`, `Knockout`) | [`04-Document-Model.md`](./04-Document-Model.md) |
| Render IR rationale, component boundaries, job scheduler | [`03-Architecture-Overview.md`](./03-Architecture-Overview.md) |
| ADR-004, ADR-009, ADR-010, ADR-013, ADR-019, ADR-020, ADR-026; budgets P1–P18 | [`08-Performance-and-Tech-Decisions.md`](./08-Performance-and-Tech-Decisions.md) |
