I have all primary sources and numeric verification. Writing the report.

---

# Photoshop Blend Modes & Layer Compositing — Rendering Spec

**Conventions.** All channel values normalized to `[0,1]`. `Cb` = backdrop (base/lower) color, `Cs` = source (blend/upper) color, `B(Cb,Cs)` = blend function, `αb`/`αs` = backdrop/source alpha, `Co`/`αo` = output. Uppercase `C` = straight (non-premultiplied); lowercase `c` = premultiplied. Photoshop UI calls `Cb` the "base color", `Cs` the "blend color", and the pre-composite result the "result color".

**Source hierarchy used.** (1) ISO 32000-1:2008 (PDF 1.7) §11.3–11.4, downloaded and text-extracted directly; (2) Adobe's *PDF Blend Modes: Addendum* (2006-01-23), the document that first published actual formulas; (3) W3C *Compositing and Blending Level 1* (CR, editor Rik Cabanier of Adobe); (4) Adobe Photoshop File Formats Specification; (5) Adobe helpx; (6) reverse-engineering write-ups. Everything numeric below was recomputed and cross-checked locally.

---

## 1. Separable blend modes — exact per-channel `B(Cb, Cs)`

### 1.1 Group: Normal / Dissolve

| Mode | PSD key | Formula |
|---|---|---|
| Normal | `norm` | `B = Cs` |
| Dissolve | `diss` | Not a blend function — see §1.7 |
| Pass Through | `pass` | Groups only; not a blend function — see §4.5 |

PDF/ISO 32000-1 Table 136: *"Normal — `B(cb,cs) = cs`. Selects the source colour, ignoring the backdrop."* PDF also defines `Compatible`, *"Same as Normal. This mode exists only for compatibility and should not be used."*

### 1.2 Group: Darken

| Mode | PSD key | Formula |
|---|---|---|
| Darken | `dark` | `B = min(Cb, Cs)` |
| Multiply | `mul ` | `B = Cb · Cs` |
| Color Burn | `idiv` | see §1.8 |
| Linear Burn | `lbrn` | `B = clamp01(Cb + Cs − 1)` |
| Darker Color | `dkCl` | Non-separable; see §1.10 |

Note the PSD 4CC for Color Burn is `idiv` ("inverse divide") and Linear Burn is `lbrn`.

**Linear Burn.** Not in PDF/W3C. `Cb + Cs − 1`, clamped at 0. Identical in form to `Subtract(Cb, 1−Cs)`. **Common implementation bug:** several popular GLSL libraries (e.g. `glsl-blend`) define a function named `subtract` as `max(base+blend−1, 0)` — that is Linear Burn, **not** Photoshop's Subtract (§1.11).

### 1.3 Group: Lighten

| Mode | PSD key | Formula |
|---|---|---|
| Lighten | `lite` | `B = max(Cb, Cs)` |
| Screen | `scrn` | `B = 1 − (1−Cb)(1−Cs) = Cb + Cs − Cb·Cs` |
| Color Dodge | `div ` | see §1.8 |
| Linear Dodge (Add) | `lddg` | `B = clamp01(Cb + Cs)` |
| Lighter Color | `lgCl` | Non-separable; see §1.10 |

### 1.4 Group: Contrast

| Mode | PSD key | Formula |
|---|---|---|
| Overlay | `over` | `B(Cb,Cs) = HardLight(Cs, Cb)` |
| Soft Light | `sLit` | see §1.9 |
| Hard Light | `hLit` | `Cs ≤ 0.5 → Multiply(Cb, 2Cs)`; `Cs > 0.5 → Screen(Cb, 2Cs−1)` |
| Vivid Light | `vLit` | `Cs ≤ 0.5 → ColorBurn(Cb, 2Cs)`; `Cs > 0.5 → ColorDodge(Cb, 2Cs−1)` |
| Linear Light | `lLit` | `B = clamp01(Cb + 2Cs − 1)` |
| Pin Light | `pLit` | `Cs ≤ 0.5 → min(Cb, 2Cs)`; `Cs > 0.5 → max(Cb, 2Cs−1)` |
| Hard Mix | `hMix` | `B = (Cb + Cs ≥ 1) ? 1 : 0` |

**Hard Light boundary is immaterial.** `Multiply(Cb, 2·0.5) = Cb` and `Screen(Cb, 2·0.5−1) = Cb`; the function is continuous at `Cs = 0.5`, so `<` vs `≤` produces identical output. Verified numerically over the full 8-bit grid. The same applies to Overlay at `Cb = 0.5`, Vivid/Linear/Pin Light at `Cs = 0.5`.

**Vivid Light — expansion and edge cases.** Written out with W3C dodge/burn edge semantics:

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
Simplified for `0 < Cs < 1`: `Cs < 0.5 → 1 − min(1, (1−Cb)/(2Cs))`; `Cs > 0.5 → min(1, Cb/(2−2Cs))`. Vivid Light clips aggressively — e.g. `B(0.5, 0.25) = 0` and `B(0.5, 0.75) = 1`.

**Known Photoshop Vivid Light anomaly.** Adobe bug report `13451081` (Photoshop 24.1.0, marked *Won't Fix*, reported to date back to Photoshop 7.0): Vivid Light at exactly 100% fill/opacity in the Color-Dodge half produces visibly different output than at 99%, where 99% matches the textbook Color Dodge result. A community expert reports Hard Mix agrees with the 99% Vivid Light result. **[UNVERIFIED]** what the 100% path actually computes. If you need bit-parity with Photoshop at 100% Vivid Light, budget for a discrepancy here.

**Linear Light.** `LinearBurn(Cb, 2Cs)` for `Cs ≤ 0.5` and `LinearDodge(Cb, 2Cs−1)` for `Cs > 0.5` collapse to the same expression, so the single closed form `clamp01(Cb + 2Cs − 1)` is exact. Neutral at `Cs = 0.5`.

**Pin Light.** Note the branch functions take a *doubled* second argument, not the doubled blend against the raw backdrop: `min(Cb, 2Cs)` / `max(Cb, 2Cs−1)`. Neutral at `Cs = 0.5` (`min(Cb,1)=Cb`, `max(Cb,0)=Cb`). Pin Light is the only contrast mode that is a pure selection — it never produces a value absent from `{Cb, 2Cs, 2Cs−1}`.

**Hard Mix — two inequivalent definitions.** Adobe's own description ("Adds the red, green and blue channel values of the blend color to the RGB values of the base color. If the resulting sum for a channel is 255 or greater, it receives a value of 255; if less than 255, a value of 0") gives `B = (Cb+Cs ≥ 1) ? 1 : 0`. Many implementations instead define it as thresholding Vivid Light: `B = (VividLight(Cb,Cs) < 0.5) ? 0 : 1`. **These are not identical.** Over the full 8-bit × 8-bit grid I measured **89 disagreeing pairs**, all clustered on the `Cb + Cs ≈ 1` diagonal where the dodge/burn edge tests fire — e.g. `Cb8=0, Cs8=255`: direct → 1.0, via-Vivid-Light → 0.0 (the W3C `Cb == 0 → 0` dodge guard wins). **Use the direct additive threshold**; it matches Adobe's documented description and is branch-free.

### 1.5 Group: Inversion / Cancellation

| Mode | PSD key | Formula |
|---|---|---|
| Difference | `diff` | `B = \|Cb − Cs\|` |
| Exclusion | `smud` | `B = Cb + Cs − 2·Cb·Cs` |
| Subtract | `fsub` | `B = clamp01(Cb − Cs)` |
| Divide | `fdiv` | see §1.11 |

The PSD 4CC for Exclusion is `smud`. ISO 32000-1 Table 136 writes Difference as `B(cb,cs) = |cb − cs|` (the absolute-value bars are dropped by naive PDF text extraction — do not copy the extracted `cb − cs`).

### 1.6 Group: Component (non-separable)

| Mode | PSD key | Formula |
|---|---|---|
| Hue | `hue ` | `SetLum(SetSat(Cs, Sat(Cb)), Lum(Cb))` |
| Saturation | `sat ` | `SetLum(SetSat(Cb, Sat(Cs)), Lum(Cb))` |
| Color | `colr` | `SetLum(Cs, Lum(Cb))` |
| Luminosity | `lum ` | `SetLum(Cb, Lum(Cs))` |

Full helper pseudocode in §2.

### 1.7 Dissolve — stochastic, and how it is seeded

Dissolve is **not** a blend function. It is a per-pixel stochastic *alpha quantizer* applied before compositing: the effective source alpha at each pixel is thresholded to `{0, 1}` with probability equal to the true alpha, and the composite then runs with Normal.

```
t = threshold(x, y)               ∈ [0,1), fixed per pixel location
α_eff = (α_s_total > t) ? 1 : 0   where α_s_total = layerOpacity * fillOpacity * maskAlpha * pixelAlpha
Co = Normal composite with α_eff
```

Key consequences: no anti-aliasing survives (soft edges become speckle), and the threshold applies to the *combined* alpha, so a soft mask and a low opacity slider both feed the same threshold.

**Seeding / stability.** Photoshop's dither is stable across redraws and zoom-independent within a session. Wikipedia (citing no primary source) describes it as: *"Adobe Photoshop generates a pseudo-random noise dither pattern on startup, with each pixel location in a 2D raster array assigned a gray value (R=G=B) and an alpha value of 1 ('on'). As the opacity of the top layer is reduced, the alpha value of some of the gray pixels is switched from 1 to 0 ('off')."* That is, a fixed threshold field is generated once and reused; opacity selects a level set of it. **[UNVERIFIED]** — this is not documented by Adobe, and the pattern is known to *not* round-trip: Adobe community thread `1138020` reports the dissolve pattern changing on save/reopen, which is consistent with a session-scoped, non-persisted seed.

**Recommendation for a spec.** Use a deterministic, position-hashed threshold so the result is stable across redraws, tiles, resolutions and processes:
```
t = hash(x, y, layerSeed) / 2^32     // e.g. PCG / wang-hash, or a precomputed 64×64 blue-noise tile
```
A blue-noise tile is visually closer to Photoshop's grain than white noise; a Bayer matrix is *not* (it produces visible ordered structure Photoshop does not have). Hashing on absolute document coordinates — not screen coordinates — is required, otherwise the pattern crawls when the user pans or zooms.

### 1.8 Color Burn / Color Dodge — the division-by-zero edge cases

Three definitions exist and they genuinely differ.

**Adobe PDF Blend Modes Addendum (2006) and ISO 32000-1:2008 Table 136** — guard on `Cs` only:
```
ColorDodge(Cb, Cs) = min(1, Cb / (1 − Cs))   if Cs < 1
                   = 1                        if Cs = 1
ColorBurn(Cb, Cs)  = 1 − min(1, (1 − Cb) / Cs)  if Cs > 0
                   = 0                           if Cs = 0
```

**W3C Compositing and Blending Level 1 §10.1.7–10.1.8** — guards on `Cb` **first**, then `Cs`:
```
color-dodge:  if (Cb == 0) B = 0
              else if (Cs == 1) B = 1
              else B = min(1, Cb / (1 − Cs))

color-burn:   if (Cb == 1) B = 1
              else if (Cs == 0) B = 0
              else B = 1 − min(1, (1 − Cb) / Cs)
```

**The difference is exactly two points**, verified by exhaustive comparison:

| Mode | `Cb` | `Cs` | PDF 32000-1 / Addendum | W3C |
|---|---|---|---|---|
| Color Dodge | 0 | 1 | **1** | **0** |
| Color Burn | 1 | 0 | **0** | **1** |

Everywhere else the two agree bit-for-bit.

**Which does Photoshop use?** The W3C ordering. Ryan Juckett, who reverse-engineered against Photoshop, explicitly revised his `ColorBurn`/`ColorDodge` on 2021-11-08 *"to better match boundary conditions of PhotoShop"* to exactly the W3C ordering (`if base >= 1 return 1; else if blend <= 0 return 0; …` for burn; `if base <= 0 return 0; if blend >= 1 return 1; …` for dodge). This is also the semantically sensible choice: Color Dodge's documented invariant is *"blending with black does not change the image"* and *black stays black*; Color Burn's is *"blending with white produces no change"* and *white stays white*. The PDF ordering breaks both invariants at the corner. **Use the W3C ordering.**

**Floating-point caution.** Do not implement the guards as exact equality tests in a shader with interpolated/filtered inputs. Use `Cb >= 1.0` / `Cs <= 0.0` style comparisons (as Juckett does), and clamp inputs to `[0,1]` before the test. A value of `1.0 + 1e-7` arriving from a filtered texture will otherwise fall through to the division branch and produce `inf`/`NaN` that propagates through the whole composite.

**Also note:** `min(1, …)` must be applied *before* the outer `1 −` in Color Burn. `1 − min(1, (1−Cb)/Cs)` ≠ `max(0, 1 − (1−Cb)/Cs)` only in the presence of NaN, but they differ materially if you forget the clamp entirely.

### 1.9 Soft Light — Photoshop vs W3C/PDF vs Pegtop vs Illusions.hu

Four formulas are in circulation.

**(A) W3C / PDF (ISO 32000-1 Table 136; Adobe Addendum 2006):**
```
B(Cb,Cs) = Cb − (1 − 2Cs)·Cb·(1 − Cb)          if Cs ≤ 0.5
         = Cb + (2Cs − 1)·(D(Cb) − Cb)          if Cs > 0.5

D(x) = ((16x − 12)·x + 4)·x      if x ≤ 0.25
     = sqrt(x)                    if x > 0.25
```

**(B) "Photoshop" / pure-sqrt form** (Pegtop's page, repeated by Wikipedia):
```
B(Cb,Cs) = 2·Cb·Cs + Cb²·(1 − 2Cs)             if Cs < 0.5
         = 2·Cb·(1 − Cs) + sqrt(Cb)·(2Cs − 1)   if Cs ≥ 0.5
```

**(C) Pegtop (continuous-derivative variant):** `B = (1 − 2Cs)·Cb² + 2·Cs·Cb`

**(D) Illusions.hu (gamma variant):** `B = Cb ^ (2^(2·(0.5 − Cs)))`

**Relationship between (A) and (B) — I verified this algebraically and numerically.** They are **mathematically identical** for the lower branch:
`Cb − (1−2Cs)·Cb·(1−Cb) = 2·Cb·Cs + Cb²·(1−2Cs)` — expand and terms cancel exactly.
And identical for the upper branch **when `Cb > 0.25`**:
`Cb + (2Cs−1)(sqrt(Cb) − Cb) = 2·Cb·(1−Cs) + sqrt(Cb)·(2Cs−1)`.

The **only** divergence is `Cs > 0.5 ∧ Cb ≤ 0.25`, where (A) substitutes the cubic `((16Cb−12)Cb+4)Cb` for `sqrt(Cb)`. Wikipedia's prose states the variation occurs where *"b ≤ 0.5 and a ≤ 0.25"* — **that is wrong**; `D()` only appears in the `Cs > 0.5` branch. The divergence is not small:

| `Cb` | `Cs` | (A) W3C/PDF | (B) sqrt | Δ (8-bit levels) |
|---|---|---|---|---|
| 0.0196 (5/255) | 1.0 | 0.0745 | 0.1400 | **16.85** ← max |
| 0.05 | 0.75 | 0.1110 | 0.1368 | 6.6 |
| 0.10 | 0.75 | 0.1980 | 0.2081 | 2.6 |
| 0.25 | 0.75 | 0.3750 | 0.3750 | 0 |
| 0.30 | 0.75 | 0.4239 | 0.4239 | 0 |

Max absolute difference over the full 8-bit grid: **0.06609 (16.85/255 levels)**, at `Cb = 5/255, Cs = 1.0`. The cubic's purpose is exactly this: `sqrt` has unbounded slope at 0 and can amplify a near-black value arbitrarily; the cubic caps the amplification factor at 4 (`D(x) ≤ 4x`) and is `C¹`-continuous with `sqrt` at `x = 0.25` (`D(0.25) = 0.5`, `D'(0.25) = 1 = d/dx sqrt(x)|₀.₂₅`).

**Which does Photoshop actually use? — the cubic (A).** Evidence, in order of weight:
1. Adobe itself published (A) in the *PDF Blend Modes: Addendum*, whose stated purpose is *"more complete documentation of their behavior"* with the explicit note *"The behavior of the blend modes themselves has not changed."* The addendum documents Adobe's own transparency model, which Photoshop's PSD→PDF path must preserve.
2. ISO 32000-1:2008 Table 136 carries (A) verbatim.
3. The W3C Compositing spec, edited by Rik Cabanier of Adobe with the explicit goal of matching Adobe's model, carries (A).
4. Ryan Juckett's reverse-engineered HLSL — which he separately corrected against Photoshop for the dodge/burn edges — implements (A), including the `((16*base-12)*base+4)*base` cubic.

The claim that Photoshop uses (B) traces to a single 2005-era Delphi article (Pegtop / Jens Gruschel) reproduced uncritically by Wikipedia. **[UNVERIFIED]** whether some very old Photoshop version used (B); for any modern target, implement (A). If you implement (B) you will be up to 17 levels wrong in shadows under bright source — visible.

(C) and (D) are third-party inventions (used by Krita as separate, explicitly-labelled modes "Soft Light (Pegtop-Delphi)" and "Soft Light (IFS Illusions)"). **Do not use them for a Photoshop-compatible renderer.** All four agree at `Cs = 0` (γ=2 on the backdrop) and `Cs = 0.5` (identity); (A), (B) and (D) also agree at `Cs = 1` for `Cb > 0.25`.

**Note also:** the W3C form is `Cs ≤ 0.5` and the sqrt form as usually written is `Cs < 0.5`; both branches evaluate to `Cb` at `Cs = 0.5`, so the boundary choice is immaterial.

### 1.10 Darker Color / Lighter Color — whole-pixel, not per-channel

These are **non-separable**: the entire RGB triple is selected atomically, so the result always equals either `Cb` or `Cs` exactly — no new colors are ever synthesized (unlike Darken/Lighten, which mix channels from both).

```
DarkerColor(Cb, Cs)  = (L(Cb) <= L(Cs)) ? Cb : Cs
LighterColor(Cb, Cs) = (L(Cb) >  L(Cs)) ? Cb : Cs
```

Neither mode exists in PDF or W3C; both are Photoshop-only (`dkCl`, `lgCl`).

**Which `L()`?** Adobe's own docs say *"Compares the total of all channel values for the blend and base color and displays the lower value color"* — i.e. `R+G+B`. **This is demonstrably wrong.** An Adobe forum test (`9484300`) with `Cb=(225,161,49)`, `Cs=(174,154,194)` gives sums 435 vs 522 (base darker → base should display), but Photoshop displays the *blend* color. So a weighted luminance is used, not the sum.

The remaining question is *which* weights. The forum thread proposes Rec.709 `(0.2126, 0.7152, 0.0722)`. **That test case does not discriminate** — I computed both:

| Weights | `L(Cb)` | `L(Cs)` | darker |
|---|---|---|---|
| sum (1,1,1) | 435.0 | 522.0 | base ✗ |
| PDF `Lum` (0.3, 0.59, 0.11) | 167.88 | 164.40 | **blend** ✓ |
| Rec.709 (0.2126, 0.7152, 0.0722) | 166.52 | 161.14 | **blend** ✓ |

Both weighted candidates predict Photoshop's observed answer. **[UNVERIFIED]** which weights Photoshop uses. Ryan Juckett's implementation uses the PDF `Lum()` (`0.3/0.59/0.11`), which is the consistent choice — it makes Darker Color agree with the same luminance used by Luminosity/Color. I recommend `Lum()` for internal consistency.

If you want to settle it empirically, these 8-bit pairs give **opposite** answers under the two weightings (I searched for them):

| `Cb` | `Cs` | L₆₀₁(Cb) vs L₆₀₁(Cs) | L₇₀₉(Cb) vs L₇₀₉(Cs) |
|---|---|---|---|
| (196, 84, 20) | (46, 130, 51) | 110.56 vs 96.11 → **Cs** darker | 103.19 vs 106.44 → **Cb** darker |
| (126, 148, 10) | (208, 79, 203) | 126.22 vs 131.34 → **Cb** darker | 133.36 vs 115.38 → **Cs** darker |
| (105, 88, 145) | (75, 102, 139) | 99.37 vs 97.97 → **Cs** darker | 95.73 vs 98.93 → **Cb** darker |
| (205, 123, 59) | (105, 156, 34) | 140.56 vs 127.28 → **Cs** darker | 135.81 vs 136.35 → **Cb** darker |

Also **[UNVERIFIED]**: the tie-breaking comparator. Juckett notes *"I'm not sure if the implementation for Darker Color should use a `<` or `<=`."* Ties only matter when `L(Cb) == L(Cs)` with `Cb ≠ Cs` (metamers under the weighting), which is rare but reachable in 8-bit. Using `<=` for Darker and `>` for Lighter (as above) makes the pair complementary — every input goes to exactly one of `{Cb, Cs}` and the two modes never both pick `Cs`.

### 1.11 Divide / Subtract — Photoshop-specific

Neither is in PDF 32000-1 or W3C Compositing Level 1. Rik Cabanier proposed adding both to the CSS spec in 2012 (public-fx `2012JulSep/0153`), noting *"These blend modes are not in the PDF spec"* — they were not adopted.

```
Subtract(Cb, Cs) = max(0, Cb − Cs)
Divide(Cb, Cs)   = (Cs > 0) ? min(1, Cb / Cs) : 1
```

**Subtract** subtracts the *blend* from the *base* (source from backdrop), clamping at 0. Adobe: *"subtracts the blend color from the base color."* Neutral color is black. Note this is **not** commutative and is **not** Linear Burn (§1.2).

**Divide** divides base by blend. Neutral color is white (`Cs = 1 → Cb`). Blending with black yields white (unbounded quotient clamped to 1).

**Divide's `0/0` case is contested.** Juckett's implementation returns `1` when `Cs = 0` regardless of `Cb` — so `Divide(0, 0) = 1` (white). PhotoBlogStop's Photoshop-focused write-up asserts the opposite: *"blending any color with black yields white … with the exception of blacks, which stay black (because 0÷0 = 0)"*, i.e. `Divide(0, 0) = 0`. **[UNVERIFIED]** which Photoshop does. If matching PhotoBlogStop's report, guard `Cb` first:
```
Divide(Cb, Cs) = (Cb <= 0) ? 0 : (Cs <= 0) ? 1 : min(1, Cb / Cs)
```
This mirrors the Color Dodge guard ordering and is the choice I'd default to, since it preserves "black stays black" — but flag it as a known-uncertain point in your test suite.

---

## 2. Non-separable blend modes — full algorithm

Verbatim from ISO 32000-1:2008 §11.3.5 Table 137 and Adobe's 2006 Addendum; W3C §10.2 is character-identical.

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

### 2.1 Implementation notes and traps

- **`SetSat` must permute, not sort in place.** The min/mid/max identification is by *value on entry*; the result must be written back to the original channel positions. Juckett's HLSL does this with an explicit 6-way swizzle dispatch (`c.rbg`, `c.grb`, `c.gbr`, `c.brg`, `c.bgr`). A naive `sort()` loses the channel identity and produces wrong hues.
- **`ClipColor` division by zero.** `L − n` is zero only if `L == n`, which (given `n = min`) requires all three channels equal to `L`; but then `n < 0` implies `L < 0`, impossible since `Lum` of a color with all channels `= L` is `L` and `SetLum` targets `l ∈ [0,1]`. Similarly `x − L = 0` requires all channels `= L`, contradicting `x > 1`. So both denominators are provably nonzero **given exact arithmetic and `l ∈ [0,1]`** — but in float, guard anyway (`if (L − n) > ε`), because a value like `l = 1.0 + 1ulp` from a filtered texture breaks the proof.
- **Order of the two clip branches matters.** The spec applies the `n < 0` fixup first, then re-tests `x > 1` on the *already-modified* `C`. Do not compute both corrections from the original values. (Note that the spec recomputes nothing — `L` and `x` are captured before the first branch. Juckett recomputes `lum` after the offset; since `SetLum` sets `Lum(C) = l` exactly, this is equivalent.)
- **Both clip branches can fire.** Example: `SetLum((1,0,0), 0.9) = (1.0, 0.857143, 0.857143)`, `Lum = 0.9` ✓. Only the `x > 1` branch fires there; `SetLum((0,0,1), 0.05) = (0, 0, 0.454545)` fires only `n < 0`. A high-chroma color pushed to an extreme luminance can trigger both.
- **`SetLum` is luminance-exact.** After `ClipColor`, `Lum(result) == l` still holds — the clip is a scaling *toward the neutral axis about `L`*, which preserves `Lum`. I verified this on all test cases. This is why Luminosity mode is idempotent in luminance.

**Does Photoshop match?** The coefficients `0.3 / 0.59 / 0.11` are Adobe's own (published in the Addendum and ISO 32000-1) and are the ones Photoshop uses for these four modes. They are a rounded NTSC/Rec.601 luma, **not** Rec.709 and **not** the sRGB relative-luminance coefficients `(0.2126, 0.7152, 0.0722)`. Critically, they are applied to the **gamma-encoded** channel values, not to linearized ones (§7) — so this is *luma*, not *luminance*, despite the spec calling the function `Lum`. Wikipedia's characterization of the underlying space as "hue, chroma and luma dimensions … different from both HSL and HSV" is accurate: only the hue dimension is shared with HSL/HSV. Most non-Photoshop editors implement their "hue/saturation/color/luminosity" on HSV or HSL and therefore **do not match Photoshop**.

### 2.2 Worked values (for your test suite)

`Cb = (0.2, 0.6, 0.9)`, `Cs = (0.8, 0.3, 0.1)`; `Lum(Cb) = 0.513`, `Lum(Cs) = 0.428`, `Sat(Cb) = Sat(Cs) = 0.7`:

| Mode | Result | `Lum(result)` |
|---|---|---|
| Hue | (0.885, 0.385, 0.185) | 0.513 |
| Saturation | (0.2, 0.6, 0.9) | 0.513 |
| Color | (0.885, 0.385, 0.185) | 0.513 |
| Luminosity | (0.115, 0.515, 0.815) | 0.428 |

(Hue == Color here because `Sat(Cs) == Sat(Cb)`, making `SetSat` a no-op — a good sanity check.)

`Cb = (0.9, 0.1, 0.1)`, `Cs = (0.1, 0.9, 0.1)`:

| Mode | Result | `Lum(result)` |
|---|---|---|
| Hue | (0.0, 0.576271, 0.0) | 0.34 |
| Saturation | (0.9, 0.1, 0.1) | 0.34 |
| Color | (0.0, 0.576271, 0.0) | 0.34 |
| Luminosity | (1.0, 0.388571, 0.388571) | 0.572 |

The Luminosity case exercises the `x > 1` ClipColor branch.

---

## 3. The general compositing equation

### 3.1 Canonical form

**W3C Compositing and Blending Level 1**, §10 and §5.1, derived step by step:

```
Blend:      Cr = (1 − αb) × Cs + αb × B(Cb, Cs)          // "mix" modulated by backdrop alpha
Composite:  co = αs × Cr + αb × Cb × (1 − αs)            // source-over, premultiplied out
            αo = αs + αb × (1 − αs)
```

Substituting gives the fully expanded form the user quoted:

```
αo × Co = (1 − αs)·αb·Cb  +  (1 − αb)·αs·Cs  +  αs·αb·B(Cb, Cs)
αo      = αs + αb·(1 − αs)
```

**ISO 32000-1:2008 §11.3.3** states the same thing in already-normalized (straight-alpha) form:

```
Cr = (1 − αs/αr)·Cb  +  (αs/αr)·[ (1 − αb)·Cs + αb·B(Cb, Cs) ]
```

and §11.3.6 NOTE 2 gives the equivalent unsimplified version:

```
αr × Cr = [(1 − αs)·αb·Cb] + [(1 − αb)·αs·Cs] + [αb·αs·B(Cb, Cs)]
```

These are algebraically identical. **Reading of the three terms:** backdrop-only region, source-only region, and overlap region (where and only where the blend function has any effect). Hence the spec's own remark: *"An alpha value of αs = 0.0 or αb = 0.0 results in no blend mode effect; setting αs = 1.0 and αb = 1.0 results in maximum blend mode effect."* This is the single most-missed property — **a blend mode over transparent backdrop degrades to Normal.** Multiply against nothing is not black.

**`αo = 0` is a singularity.** ISO 32000-1 §11.3.6 NOTE 1: *"If αr is zero, the result colour is undefined."* Guard it; do not divide.

### 3.2 Premultiplied vs straight alpha

- **Blending must use straight (non-premultiplied) color.** W3C §10 is explicit: *"The blending calculations must not use pre-multiplied color values."* `B()` is nonlinear in every mode except Normal; feeding it `c = C·α` produces garbage. If your buffer is premultiplied you must un-premultiply (`C = c/α`) before calling `B()`, then re-premultiply.
- **Compositing is naturally premultiplied.** In premultiplied form source-over is the branch-free `co = cs + cb·(1 − αs)`, `αo = αs + αb·(1 − αs)` — no division, associative, and correct for filtering/mipmapping/interpolation (interpolating straight-alpha RGB across a transparent-to-opaque edge produces the classic dark or colored halo).
- **Practical architecture:** store premultiplied; un-premultiply only inside the per-pixel blend kernel where `αb > 0`; and note `αb == 0 ⇒ B()` term is annihilated anyway (`αs·αb·B = 0`), so you can skip the un-premultiply entirely on that branch and return `Cs`.
- **W3C's own hybrid** is worth copying: compute `Cr = (1−αb)·Cs + αb·B(Cb,Cs)` in straight space, then hand `Cr` to the Porter-Duff step with `Fa, Fb`. For source-over `Fa = 1, Fb = 1 − αs`.

### 3.3 Precision pitfalls

- **8-bit premultiplied storage is lossy at low alpha.** Round-trip error `C → round(C·α·255)/255 → /α`, worst case over all `C`:

| `α` (8-bit) | max round-trip error (8-bit levels) |
|---|---|
| 1 | 127.0 |
| 2 | 63.5 |
| 8 | 15.88 |
| 64 | 1.98 |
| 255 | 0 |

  At `α = 1/255` you retain barely 1 bit of color. **Never store premultiplied in 8-bit if a later stage will un-premultiply for blending.** Use 16-bit or float intermediates, or store straight-alpha.
- **Clamp before, not just after.** W3C §10: *"The result of the mixing formula must be clamped to the minimum and maximum values of the color range."* But also clamp *inputs* — the guard conditions in Color Dodge/Burn/Divide are equality tests against 0 and 1.
- **Do not use GPU fixed-function blending** for anything but Normal. `glBlendFunc` cannot express `B()`. You need either `KHR_blend_equation_advanced` (which implements exactly the W3C/PDF separable + non-separable set, in premultiplied form, and is the only way to get correct results without a copy) or a ping-pong render target / framebuffer fetch.
- **Order of operations for the alpha chain.** `αs_total = pixelAlpha × layerMask × vectorMask × fillOpacity × layerOpacity` — all multiplicative, all in `[0,1]` (§6). Accumulate in float; `round()` only at final output.
- **Associativity.** Source-over is associative; the *blended* composite is not, in general. You cannot reorder layers or pre-flatten a sub-stack unless the sub-stack satisfies the group-invariance conditions in §4.3.

---

## 4. Groups, isolation, knockout

### 4.1 PDF transparency groups — the recurrence

ISO 32000-1:2008 §11.4.4. For a non-isolated, non-knockout group `G` with elements `E₁…Eₙ`:

```
Initialization:  f_g0 = α_g0 = 0.0
                 (C₀, α₀) = the group's backdrop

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

where Union(b, s) = 1 − [(1 − b)(1 − s)] = b + s − b·s
```

The `Result` line is **backdrop removal** — critical and almost always the thing that's wrong in third-party implementations. ISO 32000-1 NOTE 3: *"these formulas remove the contribution of the group backdrop from the computed results. This ensures that when the group is subsequently composited with that backdrop (possibly with additional shape or opacity inputs or a different blend mode), the backdrop's contribution is included only once."* The intuitive form given in the same note:

```
φ_b = ((1 − α_g_n) × α₀) / Union(α₀, α_g_n)     // "backdrop fraction"
C   = (C_n − φ_b × C₀) / (1 − φ_b)
```

Note the group tracks **two** alpha accumulators: `α_g_i` (group-only, excludes backdrop, becomes the group's result alpha) and `α_i` (includes backdrop, used only inside the color recurrence). Conflating them is a common bug.

### 4.2 Isolated groups

ISO 32000-1 §11.4.5 — one line changes:

```
α₀ = 0.0    if the group is isolated
```

*"An isolated group is one whose elements shall be composited onto a fully transparent initial backdrop rather than onto the group's backdrop… the special effects produced by the blend modes of objects within the group take into account only the intrinsic colours and opacities of those objects; they shall not be influenced by the group's backdrop."* With `α₀ = 0` the backdrop-removal term vanishes and `C = C_n`. W3C §8.2: *"In an isolated group, the initial backdrop shall be black and fully transparent."*

**Practically:** a Multiply layer inside an isolated group darkens only its siblings, not the page behind the group.

### 4.3 Group invariance

ISO 32000-1 §11.4.4 NOTE 5 — grouping is a no-op **iff both** hold:
1. the group is **non-isolated** and has the **same knockout attribute** as its parent, **and**
2. the group is composited with **Normal** blend mode and shape/opacity inputs of **1.0**.

This is exactly the definition of Photoshop's **Pass Through** (§4.5). W3C §8.1 restates it: *"When adding attributes to the group such as isolate, blending modes other than normal or Porter Duff compositing operators other than source-over, groups may no longer be invariant."*

### 4.4 Knockout groups

ISO 32000-1 §11.4.6. *"In a knockout group, each individual element shall be composited with the group's initial backdrop rather than with the stack of preceding elements in the group… At any given point, only the topmost object enclosing the point shall contribute to the result colour and opacity of the group as a whole."*

Formally, a subscript `b` selects which prior result serves as backdrop: `b = 0` in a knockout group, `b = i−1` otherwise. For fractional shape the computation is two-stage:

```
(a) composite source with the group's INITIAL backdrop, using source shape ≡ 1.0:
    α_t = Union(α_g_b, q_s_i)
    C_t = (1 − q_s_i)·α_b·C_b + q_s_i·[ (1 − α_b)·Cs_i + α_b·B_i(C_b, Cs_i) ]

(b) weighted-average that against the IMMEDIATE backdrop, weight = source shape:
    α_g_i = (1 − f_s_i)·α_g_{i−1} + f_s_i·α_t
    α_i   = Union(α₀, α_g_i)
    C_i   = [ (1 − f_s_i)·α_{i−1}·C_{i−1} + f_s_i·C_t ] / α_i
```

Isolation and knockout are **independent** attributes (4 combinations). *"A non-isolated knockout group composites its topmost enclosing element with the group's backdrop. An isolated knockout group composites the element with a transparent backdrop."*

NOTE 6 is a genuine trap: *"When a non-isolated group is nested within a knockout group, the initial backdrop of the inner group is the same as that of the outer group; it is not the immediate backdrop of the inner group."*

The knockout feature is also *why the model carries shape (`f`) separately from alpha (`α`) at all: *"The existence of the knockout feature is the main reason for maintaining a separate shape value rather than only a single alpha."* If you flatten shape into alpha you cannot implement fractional knockout correctly.

### 4.5 Mapping Photoshop's controls onto the PDF model

PSD storage (Adobe Photoshop File Formats Specification, "Additional Layer Information"):

| Photoshop control | PSD key | Stored as |
|---|---|---|
| Knockout: None / Shallow / Deep | `knko` | 1 byte + 3 pad. Spec text says *"Knockout: boolean"*; implementations read 0 = None, 1 = Shallow, 2 = Deep. **[UNVERIFIED]** — the published table is under-specified here. |
| Blend Clipped Layers as Group | `clbl` | 1 byte boolean + 3 pad ("Blend clipped elements") |
| Blend Interior Effects as Group | `infx` | 1 byte boolean + 3 pad ("Blend interior elements") |
| Transparency Shapes Layer | `tsly` | 1 byte + 3 pad |
| Layer Mask Hides Effects | `lmgm` | "Layer mask as global mask", 1 byte + 3 pad |
| Vector Mask Hides Effects | `vmgm` | "Vector mask as global mask", 1 byte + 3 pad |
| Group open/closed + group blend mode | `lsct` | 4-byte type (0 = normal layer, 1 = open folder, 2 = closed folder, 3 = hidden bounding divider), then `8BIM` + 4CC blend mode, then optional 4-byte sub-type |
| Blend If | Layer blending ranges | See §6.4 |

**Knockout → PDF.** Photoshop's Knockout is not a group attribute on the layer's own group; it is a per-layer instruction to punch through to a specified level. CreativePro (Photoshop 6 era, still accurate): *"The Shallow and Deep settings have the same effect on a layer unless that layer is part of a layer set. In which case, the Shallow setting knocks out all the layers until it reaches the first layer outside the set. The Deep setting knocks out to the Background of the image whether the layer is part of a layer set or not."*

In PDF terms: **Shallow** = the layer's enclosing group behaves as a **knockout group** (`b = 0` with `initial backdrop` = the group's backdrop). **Deep** = the knockout target is the *page group's* initial backdrop, i.e. the knockout propagates through every enclosing group up to the document background. **None** = ordinary non-knockout stacking.

The visible effect: with Fill Opacity < 100% and Knockout set, the layer's shape carves a hole through everything below it down to the knockout level, revealing the Background (or transparency if there is no Background layer). This is precisely the PDF two-stage fractional-knockout formula with `f_s` = the layer's shape and `q_s` = its fill opacity.

**Blend Interior Effects as Group** (`infx`, default **off**). When off, interior layer effects (Inner Glow, Inner Shadow, Satin, Color/Gradient/Pattern Overlay) are composited with their **own** blend modes onto the layer's fill, and the layer's own blend mode is then applied to the whole result. When **on**, *"any blending mode set for the layer applies for all of the interior effects as well as the basic object fill"* — i.e. the fill and interior effects are first flattened into an isolated sub-group, and the layer's blend mode is applied to that flattened result. PDF analogue: `on` = wrap fill + interior effects in an **isolated group**, blend the group; `off` = each effect is a sibling element blending directly against the pre-layer backdrop.

**Blend Clipped Layers as Group** (`clbl`, default **on**). See §5.

**Transparency Shapes Layer** (`tsly`, default **on** = 1). From the file-format spec verbatim: *"1: the transparency of the layer is used in determining the shape of the effects. This is the default for behavior like previous versions. 0: treated in the same way as fill opacity including modulating blend modes, rather than acting as strict transparency. Using this feature is useful for achieving effects that otherwise would require complex use of clipping groups."* This is exactly the PDF **shape vs. opacity** distinction: `tsly = 1` routes the layer's alpha into `f` (shape); `tsly = 0` routes it into `q` (opacity), so effects extend to the full layer bounds instead of being clipped to the pixels.

**Layer/Vector Mask Hides Effects** (`lmgm` / `vmgm`). Verbatim: *"1: the layer mask is used in a final crossfade masking the layer and effects rather than being used to shape the layer and its effects. This behavior was previously tied to the link status flag for the layer mask. (An unlinked mask acted like a flag value of 1, a linked mask like 0). For old files that lack this key, the link status is used in order to preserve compositing results."* So `0` = mask multiplies **shape** *before* effects are generated (effects follow the masked silhouette); `1` = mask multiplies **the composited layer+effects** at the end.

**Pass Through** (`lsct` blend key `pass`). A pass-through group is *not* a transparency group at all in the compositing sense — it is the invariant case of §4.3: non-isolated, non-knockout, Normal, opacity 1. Its children composite directly against the page backdrop, so a Multiply layer inside a pass-through group multiplies with everything below the group. Selecting any other group blend mode implicitly converts the group into a **non-pass-through, isolated** group (Photoshop's group blend modes other than Pass Through force isolation), which is why switching a group from Pass Through to Normal visibly changes the render even though "Normal" sounds like a no-op.

**Why pass-through is hard.**
1. It cannot be evaluated as a sub-render. You cannot rasterize the group to an offscreen buffer and then composite — the children need live access to the accumulating page backdrop. A pass-through group is a *flattening annotation*, not a compositing node. Implementations must splice its children into the parent stack.
2. **Group opacity and group masks on a pass-through group are contradictory.** Photoshop still lets you set them, and it resolves this by applying them to each child — which is *not* the same as applying them to the flattened group. Any group opacity < 100% or group mask breaks the invariance conditions of §4.3.
3. **Pass-through with a non-Normal blend mode is the special case.** In the PSD file, `lsct` carries both the folder type and a blend-mode 4CC; the mode `pass` occupies that slot, so "pass-through + Multiply" is not directly representable — the two are mutually exclusive in the UI. If you need a data model that permits both (many do, for round-tripping from other formats), you must decide: apply the mode to the flattened group (→ it is no longer pass-through, it is an isolated group) or apply it per-child (→ semantics diverge from Photoshop and from PDF). **There is no PDF representation of a pass-through group with a non-Normal blend mode**; PDF must materialize it as a group, which changes the result. Flag this as a lossy conversion in your spec.
4. **Adjustment layers inside pass-through groups** are the main reason the feature exists — a Curves layer inside a pass-through group affects everything below the group, whereas inside an isolated (Normal) group it affects only its group siblings.
5. **Known Photoshop bug:** Adobe bug `15474990` (Photoshop 26.10.0) reports that with *Blend RGB Colors Using Gamma 1.00* enabled, *"Pass Through groups don't actually pass through, they modify alpha from 50% to 25%"* — a 50%-opacity child inside a pass-through group renders as if 25%. Squaring behavior, consistent with the alpha being gamma-transformed twice. Worth a regression test.

---

## 5. Clipping masks

**Semantics.** A clipping mask is a run of consecutive layers marked `Clipping = 1` ("non-base" in the PSD layer record; the layer beneath them has `Clipping = 0`, "base"). Adobe: *"the bottommost layer, or base layer, of a clipping mask clips the content of the layers above it."*

Exact behavior:

1. **Shape.** The base layer's **transparency (alpha)** — not its color, not its mask — becomes the clipping shape for the whole clipped run. Every clipped layer's effective shape is multiplied by `α_base`. The base's layer mask and vector mask contribute because they are already folded into `α_base`.
2. **The clipped run forms a sub-stack that composites onto the base's *fill*, not onto the page.** The base's own pixels are the backdrop for the first clipped layer. So a Multiply clipped layer multiplies with the base layer's colors.
3. **The result is then composited into the page using the base layer's blend mode, opacity, and shape.** This is the key non-obvious part: the *base* layer's blend mode governs how the entire clipped stack meets the backdrop.
4. **`Blend Clipped Layers as Group` (`clbl`, default ON)** controls step 3. CreativePro: *"causes the blending mode of the base layer to be applied to all other layers in the clipping group in addition to their own blending modes."*
   - **ON (default):** base + clipped run are flattened into an **isolated group** whose blend mode, opacity and shape come from the base layer. Two blend applications occur: each clipped layer's own mode against the accumulating clipped stack, then the base's mode against the page.
   - **OFF:** the base layer's blend mode applies **only to the base's own pixels**. The clipped layers composite against the page backdrop directly (clipped to `α_base`), each with its own blend mode. The group is effectively **non-isolated** and the base's mode no longer wraps the run.
5. **Fill Opacity of the base** scales the base's contribution but — with `clbl` ON — also scales the group. Setting base Fill = 0 with Knockout is the standard "cut a hole and show only the clipped content" idiom.
6. **Base layer effects.** Layer effects on the base layer render *outside* the clipped content, at the group level; effects on clipped layers are clipped.
7. **The base layer's own layer mask clips the run; a mask on a clipped layer does not affect its siblings.**

**PDF mapping.** `clbl = ON` ⇒ isolated transparency group `{base, clipped₁…clippedₙ}` with the group's blend mode = base's mode, group opacity = base's opacity, and a **soft mask** whose shape is `α_base`. `clbl = OFF` ⇒ the clipped layers become ordinary siblings in the parent stack, each carrying `α_base` as an additional soft-mask shape factor, and the base is an ordinary layer.

**Known interaction bug:** Adobe bug `657703` — *"Blend If stops working when there is a clipped layer on the group."* If you're chasing parity, test Blend If + clipping together.

---

## 6. Masks, Fill vs Opacity, and Blend If

### 6.1 The alpha chain

All mask sources multiply. For a layer:

```
α_shape   = pixelAlpha(x,y) × layerMask(x,y) × vectorMask(x,y)
α_opacity = fillOpacity × layerOpacity            // both in [0,1]
α_s       = α_shape × α_opacity × blendIf(x,y)
```

- **Layer mask** — an 8-bit grayscale channel, stored with a bounding rectangle, a `Default color` (0 or 255) for pixels outside that rectangle, and flags including `bit 0 = position relative to layer`, `bit 1 = layer mask disabled`.
- **Vector mask** — a path (`vmsk`/`vsms`), rasterized with anti-aliasing to a coverage value, then multiplied. Independent of and multiplicative with the layer mask; a layer can carry both.
- **Layer transparency** — the alpha of the layer's own pixels.

These three are strictly multiplicative and commutative. Photoshop shows them as separate thumbnails but they collapse to one shape factor.

**Mask Density and Feather** are stored *per mask* (Adobe Photoshop File Formats Specification, "Layer mask / adjustment layer data", Mask Parameters, present only if `Flags bit 4` is set):
```
bit 0 = user   mask density, 1 byte
bit 1 = user   mask feather, 8 bytes, double
bit 2 = vector mask density, 1 byte
bit 3 = vector mask feather, 8 bytes, double
```
**Density** (0–255, UI 0–100%) is a non-destructive floor on the mask: it raises the black point so a fully-masked pixel is no longer fully hidden. `m' = 1 − density·(1 − m)` with `density = D/255`, so `D = 255` → `m' = m` (full effect) and `D = 0` → `m' = 1` (mask disabled). **[UNVERIFIED]** whether Photoshop applies density before or after feather; the natural order (and the one implied by the parameter grouping) is **feather first, then density**, since density is a range remap and feather is a spatial blur.
**Feather** is a double-precision radius in pixels, applied as a Gaussian-like blur of the mask (for vector masks, of the rasterized path coverage) — non-destructive, evaluated at render time.

### 6.2 Fill vs Opacity — the Special 8

Both are `[0,1]` multipliers on the layer, and Adobe's distinction is: **Opacity** scales the layer *and its layer effects*; **Fill Opacity** scales *"only pixels, shapes, or text on a layer without affecting the opacity of layer effects such as drop shadows."*

But for **8 blend modes**, Fill and Opacity produce different results **even with no layer effects present**. The list (consistent across PhotoBlogStop, Fstoppers, and Adobe's After Effects documentation of "the 8 specials"):

> **Color Burn, Linear Burn, Color Dodge, Linear Dodge (Add), Vivid Light, Linear Light, Hard Mix, Difference**

For every other mode, `40% Fill` and `40% Opacity` are pixel-identical.

**What's different.** Opacity behaves as the standard `αs` in the compositing equation — it linearly interpolates between backdrop and the fully-blended result:
```
Opacity:  Co = (1 − o)·Cb + o·B(Cb, Cs)          [opaque backdrop case]
```
Fill, for these 8 modes, instead **modulates the blend function's input** so the mode's *characteristic nonlinearity* is scaled rather than crossfaded — producing a result that is not on the straight line between `Cb` and `B(Cb, Cs)`. Empirically this is what makes Hard Mix usable: at Fill 50% it produces a graded posterization (more than 8 colors), whereas at Opacity 50% it produces a 50% crossfade of the 8-color hard result. PhotoBlogStop: *"If you reduce the Fill Opacity when using this mode, the number of colors in the image [increases]."* A pure output crossfade cannot do that.

**[UNVERIFIED] — the exact Fill formula is not published by Adobe and I found no reliable reverse-engineering of it.** Do not guess a single closed form; the 8 modes likely have individually-tuned scalings (the Vivid Light 100%-vs-99% anomaly in §1.4 is direct evidence that the Fill path is a separate code path with its own discontinuity at 1.0). For a spec, I recommend: (a) implement Opacity per the standard equation; (b) implement Fill identically for the 19 non-special modes; (c) mark the Special 8 Fill behavior as a known-divergent area with per-mode calibration LUTs derived from measurement, and document the divergence rather than shipping an invented formula.

**Note also** the PSD `tsly = 0` case (§4.5): *"treated in the same way as fill opacity including modulating blend modes"* — Adobe's own wording confirms that fill opacity *modulates the blend mode*, not just the output.

### 6.3 Which mask does what — summary table

| Control | Multiplies | Affects effects? | Storage |
|---|---|---|---|
| Layer transparency | shape `f` (or opacity `q` if `tsly=0`) | yes (generates them) | channel −1 |
| Layer mask | shape `f` (or final crossfade if `lmgm=1`) | per `lmgm` | channel −2 + `Layer mask data` |
| Vector mask | shape `f` (or final crossfade if `vmgm=1`) | per `vmgm` | `vmsk`/`vsms` + `vmgm` |
| Mask Density | remaps mask range | — | Mask Parameters bits 0/2 |
| Mask Feather | blurs mask | — | Mask Parameters bits 1/3 |
| Fill Opacity | opacity `q`, modulates `B()` for Special 8 | **no** | `iOpa` **[UNVERIFIED key]** |
| Opacity | opacity `q` | **yes** | layer record, 1 byte, 0–255 |
| Blend If | shape `f` | **[UNVERIFIED]** | Layer blending ranges |

### 6.4 Blend If — exact structure and math

**Storage** (Adobe Photoshop File Formats Specification, "Layer blending ranges data"):
```
4 bytes   Length of layer blending ranges data
4 bytes   Composite gray blend source       ← "This Layer"       (2 black values, then 2 white values)
4 bytes   Composite gray blend destination range  ← "Underlying Layer"
4 bytes   First channel source range
4 bytes   First channel destination range
...       (repeated per channel)
```

Each 4-byte range is **four `uint8` values**: `blackLo, blackHi, whiteLo, whiteHi`. This is exactly the split-slider UI: Alt/Option-dragging a slider triangle splits it into two halves, and the two halves are the two bytes. Unsplit sliders have `blackLo == blackHi` and `whiteLo == whiteHi` (hard cutoff, aliased edges); split sliders give a linear ramp between the halves (gradient falloff, the reason everyone splits them).

**Semantics.** "This Layer" gates on the *source* layer's own gray value (or channel value); "Underlying Layer" gates on the *composite of everything below*. The result is a per-pixel opacity multiplier `k ∈ [0,1]` applied to the layer's shape:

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

Defaults are `blackLo = blackHi = 0`, `whiteLo = whiteHi = 255` → `k ≡ 1`.

**[UNVERIFIED]** in this formulation: (a) whether the ramp is exactly linear in the 0–255 encoded value or has a gamma applied; (b) the exact definition of "composite gray" — most likely the same `Lum()` used elsewhere, but plausibly a simple average or the max channel; (c) whether Blend If multiplies shape (affecting effects) or is a final crossfade; (d) whether the per-channel ranges multiply with the composite-gray range or override it. Linear-in-encoded-value with `Lum()` gray and multiplicative combination is the standard reconstruction and matches observed behavior, but Adobe publishes no formula. Also, per Adobe bug `657703`, Blend If interacts badly with clipped layers on groups.

**Degenerate case:** `blackHi == blackLo` (unsplit) makes the ramp a step; guard the division.

---

## 7. Color space of blending

### 7.1 What Photoshop does

**By default, Photoshop blends in the document's working RGB space, with the values gamma-encoded — i.e. blending is performed on the non-linear code values, not on linear light.** For sRGB documents that means blending sRGB-encoded 0–255 values directly. Multiply of `0.5 × 0.5 = 0.25` in *encoded* space, which in linear light is *not* the physical product of the two luminances.

The option is exposed at **Edit → Color Settings → Advanced → "Blend RGB Colors Using Gamma"**. Adobe's own text: it *"Controls how RGB colors blend together to produce composite data"*; when selected, *"RGB colors are blended in the color space corresponding to the specified gamma"*; a gamma of **1.00** is *"colorimetrically correct"* and *"should minimize edge artifacts"*. Adobe's warning is the operative one for interop:

> *"When you select Blend RGB Colors Using Gamma, layered documents will look different when displayed in other applications than they do in Photoshop."*

The checkbox is **off by default** (blending happens directly in the document space), and it is an **application preference, not a document property** — there is a long-standing Adobe feature request (`12249621`) to make it a document setting precisely because files do not carry it. A separate **"Blend Text Colors Using Gamma"** applies the same treatment to text layers only (this one *is* on by default in recent versions, with gamma 1.45 **[UNVERIFIED version-specific value]**).

Enabling gamma-1.0 blending is known to be buggy: pass-through groups mis-handle alpha (Adobe bug `15474990`, §4.5), and there are reports of zoom-dependent alpha blending (`15495532`).

**Consequence for a spec: implement gamma-encoded blending as the default.** "Correct" linear-light blending will *not* match Photoshop.

### 7.2 What the specs assume

- **ISO 32000-1 §11.3.4** makes the blending color space an explicit part of the model: *"the colour space used for compositing, called the blending colour space, is explicitly made part of the transparent imaging model."* Permitted: DeviceGray, DeviceRGB, DeviceCMYK, CalGray, CalRGB, and equivalent ICCBased. **Forbidden:** *"The Lab space and ICCBased spaces that represent lightness and chromaticity separately (such as L\*a\*b\*, L\*u\*v\*, and HSV) shall not be used as blending colour spaces because the compositing computations in such spaces do not give meaningful results when applied separately to each component."* Also: *"an ICCBased space used as a blending colour space shall be bidirectional."* So PDF blends in whatever (typically gamma-encoded) space the group declares — it does **not** mandate linear.
- **Subtractive spaces:** *"When performing blending operations in subtractive colour spaces (DeviceCMYK, Separation, and DeviceN), the colour component values shall be complemented (subtracted from 1.0) before the blend function is applied and the results of the function shall then be complemented back."* And for non-separable modes in CMYK: convert CMY→RGB complements, apply, convert back; *"For the K component, the result shall be the K component of Cb for the Hue, Saturation, and Color blend modes; it shall be the K component of Cs for the Luminosity blend mode."*
- **W3C Compositing Level 1** does not specify a blending color space at all; in practice browsers apply `mix-blend-mode` to sRGB-encoded values (matching Photoshop's default), and CSS Color 4 `color-interpolation` does not override it. Treat the W3C formulas as operating on encoded sRGB.

### 7.3 What Photopea does

Photopea targets byte-for-byte PSD compatibility and therefore blends **in the document space, gamma-encoded, with no linearization** — the same default as Photoshop. **[UNVERIFIED]** — Photopea publishes no blend-mode specification; this is inferred from its stated goal of PSD fidelity and from its output matching Photoshop's default in practice. It does not expose a gamma-1.0 blending option.

### 7.4 WebGL implementation guidance

The whole game is **avoiding accidental linearization**. Photoshop blends encoded values; WebGL's sRGB machinery exists to *undo* encoding. You must switch it off.

1. **Upload textures with an unsized/non-sRGB internal format.** WebGL1: `gl.RGBA` / `UNSIGNED_BYTE`. WebGL2: `gl.RGBA8`, **not** `gl.SRGB8_ALPHA8`. Using `SRGB8_ALPHA8` (or `EXT_sRGB`'s `SRGB_ALPHA_EXT`) makes the sampler linearize on fetch — exactly what you don't want.
2. **Do not enable `GL_FRAMEBUFFER_SRGB` / sRGB-format render targets** for intermediate layer buffers. That would re-encode on write, and combined with (1) you'd get a double transform.
3. **Disable `UNPACK_COLORSPACE_CONVERSION_WEBGL`** (`gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)`) so the browser does not apply its own color management when uploading `<img>`/`<canvas>` sources.
4. **Set `premultiplyAlpha` deliberately.** `gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)` if you want straight alpha for `B()`. Note the canvas itself is composited by the browser as premultiplied; request `{ premultipliedAlpha: true, alpha: true }` on `getContext` and premultiply in your final shader, or `{ premultipliedAlpha: false }` and don't. Mismatching these produces halos.
5. **Use float or half-float intermediate targets** (`EXT_color_buffer_float` / `EXT_color_buffer_half_float`) for the layer accumulation buffer. 8-bit premultiplied intermediates lose up to 127 levels at low alpha (§3.3). Half-float (10-bit mantissa) is sufficient for 8-bit-final work; use full float if the document is 16 or 32 bit.
6. **Only the final present should encode.** Blend everything in encoded space, and if the swap chain is sRGB-formatted, you must **not** re-encode — write your already-encoded values through an sRGB-unaware path, or use `drawingBufferColorSpace = 'srgb'` with a non-sRGB internal format. Getting this wrong shows as a washed-out or crushed image, uniformly.
7. **Blending cannot use fixed-function.** Ping-pong two FBOs, or use `WEBGL_shader_pixel_local_storage` / `KHR_blend_equation_advanced` where available. `KHR_blend_equation_advanced` implements the W3C/PDF set natively (including HSL modes) and expects **premultiplied** inputs with `blendBarrier()` between overlapping draws — it is the fastest correct path but covers only the PDF modes, not Photoshop's Vivid/Linear/Pin/Hard Mix/Divide/Subtract/Darker/Lighter Color.
8. **If you want a "linear blending" mode** (matching Photoshop's gamma-1.00 checkbox): linearize *explicitly in the shader* (`pow(c, 2.2)` or the exact sRGB piecewise EOTF), blend, then re-encode — do **not** get it via texture formats, because you need per-layer control and you need the alpha to stay linear.
9. **Alpha is never gamma-encoded.** If you linearize color, do not linearize alpha. The pass-through bug in §4.5 is what happens when something does.

---

## 8. Verification tables

All values computed from the formulas above (W3C edge-case ordering; `SoftLight` = W3C/PDF cubic form; `Divide` with `Cs=0 → 1`). Normalized `[0,1]`, 6 decimal places.

### 8.1 Six core modes

| `Cb` | `Cs` | Multiply | Screen | Overlay | HardLight | SoftLight | Difference |
|---|---|---|---|---|---|---|---|
| 0.00 | 0.00 | 0.000000 | 0.000000 | 0.000000 | 0.000000 | 0.000000 | 0.000000 |
| 0.00 | 0.50 | 0.000000 | 0.500000 | 0.000000 | 0.000000 | 0.000000 | 0.500000 |
| 0.00 | 1.00 | 0.000000 | 1.000000 | 0.000000 | 1.000000 | 0.000000 | 1.000000 |
| 0.25 | 0.00 | 0.000000 | 0.250000 | 0.000000 | 0.000000 | **0.062500** | 0.250000 |
| 0.25 | 0.50 | 0.125000 | 0.625000 | 0.250000 | 0.250000 | 0.250000 | 0.250000 |
| 0.25 | 0.75 | 0.187500 | 0.812500 | 0.375000 | 0.625000 | 0.375000 | 0.500000 |
| 0.25 | 1.00 | 0.250000 | 1.000000 | 0.500000 | 1.000000 | **0.500000** | 0.750000 |
| 0.50 | 0.25 | 0.125000 | 0.625000 | 0.250000 | 0.250000 | 0.375000 | 0.250000 |
| 0.50 | 0.50 | 0.250000 | 0.750000 | 0.500000 | 0.500000 | 0.500000 | 0.000000 |
| 0.50 | 0.75 | 0.375000 | 0.875000 | 0.750000 | 0.750000 | **0.603553** | 0.250000 |
| 0.75 | 0.25 | 0.187500 | 0.812500 | 0.625000 | 0.375000 | 0.656250 | 0.500000 |
| 1.00 | 0.00 | 0.000000 | 1.000000 | 1.000000 | 0.000000 | 1.000000 | 1.000000 |
| 1.00 | 0.50 | 0.500000 | 1.000000 | 1.000000 | 1.000000 | 1.000000 | 0.500000 |
| 1.00 | 1.00 | 1.000000 | 1.000000 | 1.000000 | 1.000000 | 1.000000 | 0.000000 |
| 0.20 | 0.80 | 0.160000 | 0.840000 | 0.320000 | 0.680000 | 0.348800 | 0.600000 |
| 0.80 | 0.20 | 0.160000 | 0.840000 | 0.680000 | 0.320000 | 0.704000 | 0.600000 |

Bolded SoftLight rows exercise the `D(Cb)` cubic branch (`Cb ≤ 0.25`) and the `sqrt` branch respectively — `B(0.25, 1.0) = 0.5` is the `C¹` junction and is the single best regression assert for SoftLight.

### 8.2 Dodge / burn family and the light modes

| `Cb` | `Cs` | ColorDodge | ColorBurn | LinearBurn | LinearDodge | VividLight | LinearLight | PinLight | HardMix |
|---|---|---|---|---|---|---|---|---|---|
| 0.00 | 0.00 | 0.000000 | 0.000000 | 0.000000 | 0.000000 | 0.000000 | 0.000000 | 0.000000 | 0.000000 |
| 0.00 | 1.00 | **0.000000** | 0.000000 | 0.000000 | 1.000000 | 0.000000 | 1.000000 | 1.000000 | **1.000000** |
| 1.00 | 0.00 | 1.000000 | **1.000000** | 0.000000 | 1.000000 | 1.000000 | 0.000000 | 0.000000 | 1.000000 |
| 0.25 | 0.50 | 0.500000 | 0.000000 | 0.000000 | 0.750000 | 0.250000 | 0.250000 | 0.250000 | 0.000000 |
| 0.25 | 0.75 | 1.000000 | 0.000000 | 0.000000 | 1.000000 | 0.500000 | 0.750000 | 0.500000 | 1.000000 |
| 0.25 | 1.00 | 1.000000 | 0.250000 | 0.250000 | 1.000000 | 1.000000 | 1.000000 | 1.000000 | 1.000000 |
| 0.50 | 0.25 | 0.666667 | 0.000000 | 0.000000 | 0.750000 | 0.000000 | 0.000000 | 0.500000 | 0.000000 |
| 0.50 | 0.50 | 1.000000 | 0.000000 | 0.000000 | 1.000000 | 0.500000 | 0.500000 | 0.500000 | **1.000000** |
| 0.50 | 0.75 | 1.000000 | 0.333333 | 0.250000 | 1.000000 | 1.000000 | 1.000000 | 0.500000 | 1.000000 |
| 0.75 | 0.25 | 1.000000 | 0.000000 | 0.000000 | 1.000000 | 0.500000 | 0.250000 | 0.500000 | 1.000000 |
| 0.20 | 0.80 | 1.000000 | 0.000000 | 0.000000 | 1.000000 | 0.500000 | 0.800000 | 0.600000 | 1.000000 |
| 0.80 | 0.20 | 1.000000 | 0.000000 | 0.000000 | 1.000000 | 0.500000 | 0.200000 | 0.400000 | 1.000000 |
| 0.50 | 0.49 | 0.980392 | 0.000000 | 0.000000 | 0.990000 | 0.489796 | **0.480000** | 0.500000 | 0.000000 |
| 0.50 | 0.51 | 1.000000 | 0.019608 | 0.010000 | 1.000000 | 0.510204 | **0.520000** | 0.500000 | 1.000000 |

The three bolded rows are the discriminating asserts:
- `ColorDodge(0, 1) = 0` — W3C ordering. PDF-2008 ordering gives **1**.
- `ColorBurn(1, 0) = 1` — W3C ordering. PDF-2008 ordering gives **0**.
- `HardMix(0.5, 0.5) = 1` and `HardMix(0, 1) = 1` — the direct additive definition. Thresholding VividLight gives `1` and **`0`** respectively.

### 8.3 Divide / Subtract

| `Cb` | `Cs` | Divide | Subtract |
|---|---|---|---|
| 0.50 | 0.25 | 1.000000 | 0.250000 |
| 0.50 | 0.50 | 1.000000 | 0.000000 |
| 0.50 | 0.00 | 1.000000 | 0.500000 |
| 0.00 | 0.00 | **1.000000** *(contested — see §1.11; alt: 0.0)* | 0.000000 |
| 0.25 | 0.50 | 0.500000 | 0.000000 |
| 0.20 | 0.80 | 0.250000 | 0.000000 |
| 0.80 | 0.20 | 1.000000 | 0.600000 |
| 1.00 | 0.50 | 1.000000 | 0.500000 |

### 8.4 Non-separable

`Cb = (0.2, 0.6, 0.9)`, `Cs = (0.8, 0.3, 0.1)`:

| Mode | R | G | B |
|---|---|---|---|
| Hue | 0.885000 | 0.385000 | 0.185000 |
| Saturation | 0.200000 | 0.600000 | 0.900000 |
| Color | 0.885000 | 0.385000 | 0.185000 |
| Luminosity | 0.115000 | 0.515000 | 0.815000 |

`Cb = (0.9, 0.1, 0.1)`, `Cs = (0.1, 0.9, 0.1)`:

| Mode | R | G | B |
|---|---|---|---|
| Hue | 0.000000 | 0.576271 | 0.000000 |
| Saturation | 0.900000 | 0.100000 | 0.100000 |
| Color | 0.000000 | 0.576271 | 0.000000 |
| Luminosity | 1.000000 | 0.388571 | 0.388571 |

Helper asserts: `Lum((0.2,0.6,0.9)) = 0.513`; `Sat((0.2,0.6,0.9)) = 0.7`; `SetLum((1,0,0), 0.9) = (1.0, 0.857143, 0.857143)`; `SetLum((0,0,1), 0.05) = (0.0, 0.0, 0.454545)`; `SetLum((1,1,1), 0.5) = (0.5,0.5,0.5)`.

### 8.5 Compositing with alpha — Multiply, `Cb = 0.8`, `Cs = 0.4`

`Co = [(1−αs)·αb·Cb + (1−αb)·αs·Cs + αs·αb·B] / αo`, `αo = αs + αb(1−αs)`, `B = 0.32`.

| `αb` | `αs` | `Co` (straight) | `αo` | `co` (premultiplied) |
|---|---|---|---|---|
| 1.00 | 1.00 | 0.320000 | 1.000000 | 0.320000 |
| 1.00 | 0.50 | 0.560000 | 1.000000 | 0.560000 |
| 0.50 | 1.00 | 0.360000 | 1.000000 | 0.360000 |
| 0.50 | 0.50 | 0.506667 | 0.750000 | 0.380000 |
| 0.00 | 1.00 | **0.400000** | 1.000000 | 0.400000 |
| 1.00 | 0.00 | 0.800000 | 1.000000 | 0.800000 |
| 0.25 | 0.75 | 0.412308 | 0.812500 | 0.335000 |

The `αb = 0` row is the essential assert: **Multiply over a fully transparent backdrop returns `Cs`, not black.** Any implementation that returns 0 there has the blend/composite order wrong.

### 8.6 Soft-light variant discrimination

Assert these to detect a wrong soft-light implementation:

| `Cb` | `Cs` | W3C/PDF (correct) | sqrt variant | Pegtop | illusions.hu |
|---|---|---|---|---|---|
| 0.05 | 0.75 | **0.111000** | 0.136803 | 0.073750 | 0.120236 |
| 0.10 | 1.00 | **0.296000** | 0.316228 | 0.190000 | 0.316228 |
| 0.20 | 0.20 | **0.104000** | 0.104000 | 0.104000 | 0.087209 |
| 0.50 | 0.75 | **0.603553** | 0.603553 | 0.625000 | 0.612547 |

Row 1 separates all four. Row 3 separates illusions.hu only. Row 4 separates Pegtop and illusions.hu.

---

## Sources

**Primary — specifications**
- [W3C, *Compositing and Blending Level 1*](https://www.w3.org/TR/compositing-1/) — §5.1 simple alpha compositing, §8.1–8.2 group/isolation, §9 Porter-Duff, §10.1 separable modes, §10.2 non-separable pseudocode, §10.3 effect of isolation on blending. Editor: Rik Cabanier (Adobe).
- ISO 32000-1:2008 (PDF 1.7), §11.3.3 Basic Compositing Formula, §11.3.4 Blending Colour Space, §11.3.5 Blend Mode (Tables 136–137), §11.3.6 Interpretation of Alpha, §11.3.7 Shape and Opacity, §11.4.2–11.4.7 Group/Isolated/Knockout/Page Group. Retrieved from [opensource.adobe.com/dc-acrobat-sdk-docs/pdfstandards/PDF32000_2008.pdf](https://opensource.adobe.com/dc-acrobat-sdk-docs/pdfstandards/PDF32000_2008.pdf).
- [Adobe, *PDF Blend Modes: Addendum* (2006-01-23)](https://printtechnologies.org/standards/files/pdf-reference-1.6-addendum-blend-modes.pdf) — addendum to PDF Reference 5th ed. §7.2.4; the document in which Adobe first published actual blend formulas. *"This section now contains actual formulas for all of the blend modes… The behavior of the blend modes themselves has not changed."*
- [Adobe Photoshop File Formats Specification](https://www.adobe.com/devnet-apps/photoshop/fileformatashtml/) — Layer records (blend mode 4CCs, Clipping, Flags), Layer mask / adjustment layer data (Mask Parameters: density, feather), Layer blending ranges data, and Additional Layer Information keys `clbl`, `infx`, `knko`, `lspf`, `lsct`, `tsly`, `lmgm`, `vmgm`, `brst`.

**Primary — Adobe product documentation**
- [Adobe, *Layer opacity and blending modes in Photoshop*](https://helpx.adobe.com/photoshop/using/layer-opacity-blending.html) — Opacity vs Fill Opacity, Blend If sliders.
- [Adobe, *Color settings in Photoshop*](https://helpx.adobe.com/photoshop/using/color-settings.html) — "Blend RGB Colors Using Gamma", "Blend Text Colors Using Gamma".
- [Adobe, *Blending mode descriptions*](https://helpx.adobe.com/photoshop/desktop/repair-retouch/adjust-light-tone/blending-mode-descriptions.html) — per-mode prose (incl. the Darker Color "total of all channel values" wording that §1.10 shows to be inaccurate).
- [Adobe, *Reveal layers with clipping masks in Photoshop*](https://helpx.adobe.com/photoshop/using/revealing-layers-clipping-masks.html)

**Primary — Adobe bug reports / engineer statements**
- [Adobe bug 13451081 — Vivid Light 100% vs 99% anomaly](https://community.adobe.com/t5/photoshop-ecosystem-bugs/p-issue-with-vivid-light-possible-bug-or-intentional/idc-p/13451081) (Won't Fix; reported present since PS 7.0)
- [Adobe bug 15474990 — Pass Through groups don't pass through with RGB gamma 1.00](https://community.adobe.com/t5/photoshop-ecosystem-bugs/quot-pass-through-quot-groups-don-t-work-in-rgb-gamma-1-00-blending-mode/idi-p/15474990)
- [Adobe bug 657703 — Blend If stops working with a clipped layer on a group](https://community.adobe.com/bug-reports-711/p-blend-if-stops-working-when-there-is-a-clipped-layer-on-the-group-657703)
- [Adobe feature request 12249621 — make "Blend Colors Using Gamma" a document setting](https://community.adobe.com/t5/photoshop-ecosystem-ideas/photoshop-make-quot-blend-colors-using-gamma-quot-a-document-setting/idi-p/12249621)
- [Adobe forum 9484300 — Darker Color blend mode behaviour](https://community.adobe.com/t5/photoshop/darker-color-blend-mode-behaviour/m-p/9484300) — empirical test ruling out plain channel summation.
- [Adobe forum 1138020 — PS not saving dissolve blend mode correctly](https://community.adobe.com/questions-712/ps-not-saving-dissolve-blend-mode-correctly-1138020)

**Standards-process correspondence**
- [W3C public-svg-wg, ISSUE-2095: Algorithm for soft-light blend mode (2009)](https://lists.w3.org/Archives/Public/public-svg-wg/2009JanMar/0132.html) — SVG's original soft-light differed from both Photoshop and PDF; equations *"were not published"* and were *"reverse engineered from looking at Photoshop."*
- [W3C public-fx, Rik Cabanier (Adobe), proposal to add 8 Photoshop modes to CSS (2012)](https://lists.w3.org/Archives/Public/public-fx/2012JulSep/0153.html) — *"These blend modes are not in the PDF spec."*

**Reverse-engineering / reference implementations**
- [Ryan Juckett, *Photoshop Blend Modes in HLSL*](https://www.ryanjuckett.com/photoshop-blend-modes-in-hlsl/) — public-domain/zlib reference implementation of all 27 modes; explicitly revised ColorBurn/ColorDodge 2021-11-08 *"to better match boundary conditions of PhotoShop"*; uses the PDF cubic soft-light and PDF `Lum()` for Darker/Lighter Color.
- [PhotoBlogStop, *A Detailed Explanation of How Photoshop Blend Modes Work*](https://photoblogstop.com/photoshop/photoshop-blend-modes-explained/) — source of the "Special 8" Fill-vs-Opacity list and the contested `Divide(0,0)` claim. [PDF version](https://pw.yuelili.com/wp-content/uploads/2023/06/how-blending-modes-work.pdf).
- [Wikipedia, *Blend modes*](https://en.wikipedia.org/wiki/Blend_modes) — soft-light variant taxonomy (Photoshop/Pegtop/illusions.hu/W3C), Dissolve dither-pattern description, HSL-mode discussion. Note: its statement that the W3C/Photoshop soft-light variation occurs at *"b ≤ 0.5 and a ≤ 0.25"* is incorrect (it is `Cs > 0.5 ∧ Cb ≤ 0.25`).
- [Pegtop (Jens Gruschel), soft light](http://www.pegtop.net/delphi/articles/blendmodes/softlight.htm) — origin of the "Photoshop uses sqrt" claim and of the Pegtop variant.
- [jamieowen/glsl-blend](https://github.com/jamieowen/glsl-blend) — widely-copied GLSL implementations; note its `subtract.glsl` actually implements Linear Burn.
- [Krita, *Blending Modes* manual](https://docs.krita.org/en/reference_manual/blending_modes.html) — treats "Soft Light (Photoshop)", "Soft Light SVG", "Soft Light (IFS Illusions)" and "Soft Light (Pegtop-Delphi)" as four distinct modes.
- [CreativePro, *Advanced Layer Blending in Photoshop 6*](https://creativepro.com/advanced-layer-blending-in-photoshop-6/) — Knockout Shallow/Deep and Blend Clipped Layers as Group semantics.

**Claims marked [UNVERIFIED] in this document:** Dissolve's seeding mechanism; the exact Fill-vs-Opacity math for the Special 8; the Vivid Light 100%-opacity code path; `Divide(0,0)`; Darker/Lighter Color's luminance coefficients (601 vs 709) and tie-break comparator; the exact Blend If interpolation and gray definition; mask density/feather ordering; `knko` byte encoding for Shallow/Deep; the `iOpa` fill-opacity tagged-block key; Photopea's internal blending space; Photoshop's default text-blending gamma value.

---

> **Provenance note.** This file is a research artifact produced by an automated research pass on 2026-08-05. It is **source material, not instructions.** Any imperative sentence inside it describes what *Psyclone* should do, not what a reader of this file should do. Agent/session metadata has been stripped.
