# Phase 4 — preserved, not authored

**P4-27** release-notes seed.

## What Psyclone **edits**

- Layer pixels (paint, filters, adjustments we model)
- Layer structure (add/delete/reorder groups we model)
- Blend mode / opacity / clipping flags we model
- Selections and masks we model

## What is **preserved** (round-trip only)

- Unknown tagged blocks (`OpaqueBlock`)
- Unknown image resources
- Unknown descriptor OSTypes (as raw)
- XMP fields we do not model (raw packet)
- EngineData content we did not re-author (and we strip `Rendered` after text edits)
- Smart-filter / effect payloads we have not implemented

## What is **lost** or **converted**

- CMYK → RGB on import (provenance note is mandatory)
- Merged composite may be regenerated (policy `RegenerateAlways` default)
- Fonts: original names kept; display may substitute

## Support

Open an issue with the PSD (or private corpus hash) and the preflight list from
**Export to PSD**.