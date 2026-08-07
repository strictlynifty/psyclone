# Phase 4 — preserved, not authored

**P4-27** release notes (MVP-0 fidelity claim).

Public corpus: **200** synthetic PSDs under `corpus/synthetic/` with
`corpus/MANIFEST.toml` provenance (`generated-by-psyclone`). See
`docs/fidelity-matrix.md` (generated).

## What Psyclone **edits**

- Layer pixels (paint, filters, adjustments we model)
- Layer structure (add/delete/reorder groups we model)
- Blend mode / opacity / clipping flags we model (`clbl`/`infx`/`tsly`/`lmgm`/`vmgm`, knockout, Blend If)
- Selections, Select and Mask refine-edge helpers, matting commands
- History Brush / Fade (linear history only — non-linear is out for MVP-0)
- Linked smart-object badges (resolve / modified / missing / relink)

## What is **preserved** (round-trip only)

- Unknown tagged blocks (`OpaqueBlock`) — byte-exact, same ordinal, `8B64` stays `8B64`
- Unknown image resources
- Unknown descriptor OSTypes (as raw)
- XMP fields we do not model (raw packet)
- EngineData we did not re-author (we **strip `Rendered*`** after text edits; never regenerate)
- Smart-filter / effect payloads we have not implemented
- Preservation bait keys in the corpus (`CAI `, `GenI`, `OCIO`, `frgb`, …)

## What is **lost** or **converted**

- CMYK → RGB on import (provenance note is mandatory)
- Merged composite may be regenerated (policy `RegenerateAlways` default; alternative: strip)
- Fonts: original names kept; display may substitute
- Whole-file byte identity is **not** a conformance claim (padding / field order vary)

## Support

Open an issue with the PSD (or private corpus hash) and the preflight list from
**Export to PSD**. Run `pnpm test:fidelity` (or the `fidelity` workflow) locally.