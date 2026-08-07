# Fidelity matrix (generated)

Generated: 2026-08-07T12:34:45.109Z

> Status legend: *edited* = modelled and rewritable; *preserved* = opaque round-trip; *lost* = not supported.

| Feature | Status | Evidence |
|---|---|---|
| 8-bit RGB structure | *edited* | synthetic/minimal_rgb.psd |
| Layer opacity | *edited* | synthetic/two_layer_opacity.psd |
| Empty layer bounds | *preserved* | synthetic/empty_layer.psd |
| All 28 blend modes (structure) | *edited* | synthetic/blend_* corpus |
| Nested groups lsct | *edited* | synthetic/group_* |
| Clipping chains | *edited* | synthetic/clip_* |
| Unknown tagged blocks | *preserved* | synthetic/preserve_* |
| EngineData text | *preserved* | P4-11/12 invalidate on edit |
| CMYK | *edited* | P4-14 convert-to-RGB + provenance |
| Blend If | *edited* | P4-18 evaluate_blend_if |
| Knockout | *edited* | P4-17 knockout_backdrop |
| Blending flags clbl/infx/tsly/lmgm/vmgm | *edited* | synthetic/blending_flags_* |
| PSB large docs | *preserved* | P4-10 large flag |
| XMP unknown fields | *preserved* | P4-20 raw packet |
| ABR/ASE import | *edited* | P4-22 abr.ts |
| Select and Mask matting | *edited* | P4-19 refine_edge_pipeline |
| History Brush / Fade | *edited* | P4-25 history/brush.rs |
| Linked smart objects | *edited* | P4-24 linked.rs |

## Corpus summary

- **Public files:** 200
- **On-disk synthetic PSDs:** 200
- **Categories:** adjustment, adversarial, blend, blendflags, clipping, color, effects, groups, masks, preservation, shape, smartobject, structure, text

## By category

### adjustment (17)

- `synthetic/adj_levl.psd` — adjustment-like key levl as opaque
- `synthetic/adj_curv.psd` — adjustment-like key curv as opaque
- `synthetic/adj_brit.psd` — adjustment-like key brit as opaque
- `synthetic/adj_blnc.psd` — adjustment-like key blnc as opaque
- `synthetic/adj_hue2.psd` — adjustment-like key hue2 as opaque
- `synthetic/adj_selc.psd` — adjustment-like key selc as opaque
- `synthetic/adj_thrs.psd` — adjustment-like key thrs as opaque
- `synthetic/adj_nvrt.psd` — adjustment-like key nvrt as opaque
- `synthetic/adj_post.psd` — adjustment-like key post as opaque
- `synthetic/adj_mixr.psd` — adjustment-like key mixr as opaque
- `synthetic/adj_expA.psd` — adjustment-like key expA as opaque
- `synthetic/adj_vibA.psd` — adjustment-like key vibA as opaque
- `synthetic/adj_blwh.psd` — adjustment-like key blwh as opaque
- `synthetic/adj_phfl.psd` — adjustment-like key phfl as opaque
- `synthetic/adj_CgEd.psd` — adjustment-like key CgEd as opaque
- `synthetic/adj_grdm.psd` — adjustment-like key grdm as opaque
- `synthetic/adj_clrL.psd` — adjustment-like key clrL as opaque

### adversarial (4)

- `synthetic/empty_layer.psd` — empty bounds layer
- `synthetic/zero_opacity.psd` — zero opacity layer
- `synthetic/long_layer_name.psd` — 255-char layer name
- `synthetic/name_special_chars.psd` — special chars in layer name

### blend (58)

- `synthetic/blend_norm_100.psd` — blend mode 'norm' @100%
- `synthetic/blend_norm_50.psd` — blend mode 'norm' @50% opacity
- `synthetic/blend_diss_100.psd` — blend mode 'diss' @100%
- `synthetic/blend_diss_50.psd` — blend mode 'diss' @50% opacity
- `synthetic/blend_dark_100.psd` — blend mode 'dark' @100%
- `synthetic/blend_dark_50.psd` — blend mode 'dark' @50% opacity
- `synthetic/blend_mul_100.psd` — blend mode 'mul ' @100%
- `synthetic/blend_mul_50.psd` — blend mode 'mul ' @50% opacity
- `synthetic/blend_idiv_100.psd` — blend mode 'idiv' @100%
- `synthetic/blend_idiv_50.psd` — blend mode 'idiv' @50% opacity
- `synthetic/blend_lbrn_100.psd` — blend mode 'lbrn' @100%
- `synthetic/blend_lbrn_50.psd` — blend mode 'lbrn' @50% opacity
- `synthetic/blend_dkCl_100.psd` — blend mode 'dkCl' @100%
- `synthetic/blend_dkCl_50.psd` — blend mode 'dkCl' @50% opacity
- `synthetic/blend_lite_100.psd` — blend mode 'lite' @100%
- `synthetic/blend_lite_50.psd` — blend mode 'lite' @50% opacity
- `synthetic/blend_scrn_100.psd` — blend mode 'scrn' @100%
- `synthetic/blend_scrn_50.psd` — blend mode 'scrn' @50% opacity
- `synthetic/blend_div_100.psd` — blend mode 'div ' @100%
- `synthetic/blend_div_50.psd` — blend mode 'div ' @50% opacity
- `synthetic/blend_lddg_100.psd` — blend mode 'lddg' @100%
- `synthetic/blend_lddg_50.psd` — blend mode 'lddg' @50% opacity
- `synthetic/blend_lgCl_100.psd` — blend mode 'lgCl' @100%
- `synthetic/blend_lgCl_50.psd` — blend mode 'lgCl' @50% opacity
- `synthetic/blend_over_100.psd` — blend mode 'over' @100%
- `synthetic/blend_over_50.psd` — blend mode 'over' @50% opacity
- `synthetic/blend_sLit_100.psd` — blend mode 'sLit' @100%
- `synthetic/blend_sLit_50.psd` — blend mode 'sLit' @50% opacity
- `synthetic/blend_hLit_100.psd` — blend mode 'hLit' @100%
- `synthetic/blend_hLit_50.psd` — blend mode 'hLit' @50% opacity
- _…and 28 more_

### blendflags (10)

- `synthetic/blending_flags_0.psd` — blending option flags case 0
- `synthetic/blending_flags_1.psd` — blending option flags case 1
- `synthetic/blending_flags_2.psd` — blending option flags case 2
- `synthetic/blending_flags_3.psd` — blending option flags case 3
- `synthetic/blending_flags_4.psd` — blending option flags case 4
- `synthetic/blending_flags_5.psd` — blending option flags case 5
- `synthetic/blending_flags_6.psd` — blending option flags case 6
- `synthetic/blending_flags_7.psd` — blending option flags case 7
- `synthetic/blending_flags_8.psd` — blending option flags case 8
- `synthetic/blending_flags_9.psd` — blending option flags case 9

### clipping (3)

- `synthetic/clip_single.psd` — single clipped layer
- `synthetic/clip_chain3.psd` — chain of three clipped
- `synthetic/clip_colorburn.psd` — clipping over color burn

### color (5)

- `synthetic/gray_look_0.psd` — gray-looking layer opacity 50
- `synthetic/gray_look_1.psd` — gray-looking layer opacity 90
- `synthetic/gray_look_2.psd` — gray-looking layer opacity 130
- `synthetic/gray_look_3.psd` — gray-looking layer opacity 170
- `synthetic/gray_look_4.psd` — gray-looking layer opacity 210

### effects (12)

- `synthetic/fx_lfx2_0.psd` — effect block lfx2 variant 0
- `synthetic/fx_lfx2_1.psd` — effect block lfx2 variant 1
- `synthetic/fx_lfx2_2.psd` — effect block lfx2 variant 2
- `synthetic/fx_lmfx_0.psd` — effect block lmfx variant 0
- `synthetic/fx_lmfx_1.psd` — effect block lmfx variant 1
- `synthetic/fx_lmfx_2.psd` — effect block lmfx variant 2
- `synthetic/fx_lfxs_0.psd` — effect block lfxs variant 0
- `synthetic/fx_lfxs_1.psd` — effect block lfxs variant 1
- `synthetic/fx_lfxs_2.psd` — effect block lfxs variant 2
- `synthetic/fx_lrFX_0.psd` — effect block lrFX variant 0
- `synthetic/fx_lrFX_1.psd` — effect block lrFX variant 1
- `synthetic/fx_lrFX_2.psd` — effect block lrFX variant 2

### groups (7)

- `synthetic/group_flat.psd` — single layer no group
- `synthetic/group_open_1deep.psd` — 1-deep open group lsct
- `synthetic/group_closed_1deep.psd` — 1-deep closed group
- `synthetic/group_2deep.psd` — 2-deep nested groups
- `synthetic/group_empty.psd` — empty group
- `synthetic/group_6deep.psd` — 6-deep nesting
- `synthetic/group_7deep_lsdk.psd` — >6 deep group nesting

### masks (16)

- `synthetic/mask_opaque_0.psd` — mask-related opaque tags case 0
- `synthetic/mask_opaque_1.psd` — mask-related opaque tags case 1
- `synthetic/mask_opaque_2.psd` — mask-related opaque tags case 2
- `synthetic/mask_opaque_3.psd` — mask-related opaque tags case 3
- `synthetic/mask_opaque_4.psd` — mask-related opaque tags case 4
- `synthetic/mask_opaque_5.psd` — mask-related opaque tags case 5
- `synthetic/mask_opaque_6.psd` — mask-related opaque tags case 6
- `synthetic/mask_opaque_7.psd` — mask-related opaque tags case 7
- `synthetic/mask_opaque_8.psd` — mask-related opaque tags case 8
- `synthetic/mask_opaque_9.psd` — mask-related opaque tags case 9
- `synthetic/mask_opaque_10.psd` — mask-related opaque tags case 10
- `synthetic/mask_opaque_11.psd` — mask-related opaque tags case 11
- `synthetic/mask_opaque_12.psd` — mask-related opaque tags case 12
- `synthetic/mask_opaque_13.psd` — mask-related opaque tags case 13
- `synthetic/mask_opaque_14.psd` — mask-related opaque tags case 14
- `synthetic/mask_opaque_15.psd` — mask-related opaque tags case 15

### preservation (12)

- `synthetic/preserve_CAI.psd` — unknown key bait 'CAI '
- `synthetic/preserve_GenI.psd` — unknown key bait 'GenI'
- `synthetic/preserve_OCIO.psd` — unknown key bait 'OCIO'
- `synthetic/preserve_frgb.psd` — unknown key bait 'frgb'
- `synthetic/preserve_cinf.psd` — unknown key bait 'cinf'
- `synthetic/preserve_artb.psd` — unknown key bait 'artb'
- `synthetic/preserve_lyid.psd` — unknown key bait 'lyid'
- `synthetic/preserve_luni.psd` — unknown key bait 'luni'
- `synthetic/preserve_sn2P.psd` — unknown key bait 'sn2P'
- `synthetic/preserve_FMsk.psd` — unknown key bait 'FMsk'
- `synthetic/preserve_multi_ordinal.psd` — multiple opaque tags for ordinal order
- `synthetic/preserve_odd_pad.psd` — odd-length opaque payload

### shape (8)

- `synthetic/shape_0.psd` — shape/vector opaque 0
- `synthetic/shape_1.psd` — shape/vector opaque 1
- `synthetic/shape_2.psd` — shape/vector opaque 2
- `synthetic/shape_3.psd` — shape/vector opaque 3
- `synthetic/shape_4.psd` — shape/vector opaque 4
- `synthetic/shape_5.psd` — shape/vector opaque 5
- `synthetic/shape_6.psd` — shape/vector opaque 6
- `synthetic/shape_7.psd` — shape/vector opaque 7

### smartobject (6)

- `synthetic/smartobj_0.psd` — smart object opaque 0
- `synthetic/smartobj_1.psd` — smart object opaque 1
- `synthetic/smartobj_2.psd` — smart object opaque 2
- `synthetic/smartobj_3.psd` — smart object opaque 3
- `synthetic/smartobj_4.psd` — smart object opaque 4
- `synthetic/smartobj_5.psd` — smart object opaque 5

### structure (34)

- `synthetic/bounds_overhang.psd` — layer bounds exceed canvas and negative origin
- `synthetic/bounds_negative_only.psd` — fully negative layer bounds
- `synthetic/many_layers_32.psd` — 32 layers stack
- `synthetic/minimal_rgb.psd` — 1-layer 8-bit RGB synthetic
- `synthetic/invisible_layer.psd` — hidden layer
- `synthetic/pad_000.psd` — padding corpus file 0
- `synthetic/pad_001.psd` — padding corpus file 1
- `synthetic/pad_002.psd` — padding corpus file 2
- `synthetic/pad_003.psd` — padding corpus file 3
- `synthetic/pad_004.psd` — padding corpus file 4
- `synthetic/pad_005.psd` — padding corpus file 5
- `synthetic/pad_006.psd` — padding corpus file 6
- `synthetic/pad_007.psd` — padding corpus file 7
- `synthetic/pad_008.psd` — padding corpus file 8
- `synthetic/pad_009.psd` — padding corpus file 9
- `synthetic/pad_010.psd` — padding corpus file 10
- `synthetic/pad_011.psd` — padding corpus file 11
- `synthetic/pad_012.psd` — padding corpus file 12
- `synthetic/pad_013.psd` — padding corpus file 13
- `synthetic/pad_014.psd` — padding corpus file 14
- `synthetic/pad_015.psd` — padding corpus file 15
- `synthetic/pad_016.psd` — padding corpus file 16
- `synthetic/pad_017.psd` — padding corpus file 17
- `synthetic/pad_018.psd` — padding corpus file 18
- `synthetic/pad_019.psd` — padding corpus file 19
- `synthetic/pad_020.psd` — padding corpus file 20
- `synthetic/pad_021.psd` — padding corpus file 21
- `synthetic/pad_022.psd` — padding corpus file 22
- `synthetic/pad_023.psd` — padding corpus file 23
- `synthetic/pad_024.psd` — padding corpus file 24
- _…and 4 more_

### text (8)

- `synthetic/text_tysh_0.psd` — text EngineData bait 0
- `synthetic/text_tysh_1.psd` — text EngineData bait 1
- `synthetic/text_tysh_2.psd` — text EngineData bait 2
- `synthetic/text_tysh_3.psd` — text EngineData bait 3
- `synthetic/text_tysh_4.psd` — text EngineData bait 4
- `synthetic/text_tysh_5.psd` — text EngineData bait 5
- `synthetic/text_tysh_6.psd` — text EngineData bait 6
- `synthetic/text_tysh_7.psd` — text EngineData bait 7

