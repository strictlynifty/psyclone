I have enough primary-source material. Writing the report.

# Raster Image Editor Architecture — Technical Research Report

**Scope note on method.** Where possible I went to primary sources: the live minified Photopea bundle (fetched 2026-08-05), GEGL/GIMP source on gitlab.gnome.org, Krita source on invent.kde.org, and Ivan Kutskir's own Hacker News comments (handle `IvanK_net`, 377 comments retrieved via the HN Algolia API). Claims I could not source are marked **[INFERRED]**.

---

## 1. Photopea

### 1.1 Language, build, and toolchain — hand-written JS, no compiler, no framework

Kutskir is unambiguous and repeats it consistently:

> "I do everything with Javascript. I never liked using native tools / compilers for programming (there are too many of them with too complex configurations). I use only a text editor and a browser for development :) WASM builds of two C libraries are used in Photopea: **Harfbuzz (177 kB) and Fribidi (32 kB)**. But their authors were kind enough to give me WASM files directly, so I did not have to compile anything."
> — [HN #21762987, 2019](https://news.ycombinator.com/item?id=21762987)

> "I write my code in **Notepad++**, then I merge all files into one file `pp.js` and minify it with **SQZR.js** (my own minifier, performs the same thing as Closure Compiler, but is about **50x faster**)."
> — [HN #17109366-era comment](https://news.ycombinator.com/item?id=14775613) (thread context varies; text verified in the retrieved comment corpus)

On frameworks, the AMA thread records: *"He says in one of his Reddit comments that he does not (and probably will not) use frameworks. It's pure HTML/CSS/JS."* ([HN #26772025](https://news.ycombinator.com/item?id=26772025)). Kutskir never contradicted this. He is also explicitly skeptical of WASM as a performance win:

> "I think the JS that I write is quite efficient and I don't expect the WASM version of the same features to be faster."
> — [HN #21797242](https://news.ycombinator.com/item?id=21797242)

> "In current modern web browsers, you can write JS programs, that are equally performant, as the WASM program (WASM would be at most 10 - 20 percent faster). … the true benefit of WASM is the ability to compile into it from other low-level languages, but not the performance."

He also writes in a deliberately old-school JS dialect for V8 codegen reasons:

> "I replaced every `let` and `const` with `var` in your code, and it seems to run about **15% faster**… for `Float32Array`, the rolled / unrolled performance is almost identical, but for `Uint32Array`, unrolled is about **30% faster**."
> — [HN #38…](https://news.ycombinator.com/item?id=26769163) (comment corpus)

> "I wrote tens of thousands of lines of JS … I never used `===` in my life :D"

### 1.2 Codebase size and bundle composition (measured, 2026-08-05)

`https://www.photopea.com/` loads exactly three scripts:

| Bundle | Bytes (minified, uncompressed) | Lines | Contents |
|---|---|---|---|
| `code/pp/pp1785854773.js` | 2,626,584 | 18,614 | The editor core (all hand-written) |
| `code/ext/ext1784298993.js` | 1,378,251 | 3,754 | Third-party bundle: HarfBuzz WASM glue, video/audio muxing, modern ES output |
| `code/dbs/DBS1781343324.js` | 1,158,108 | 16,110 | Data blobs (brushes, gradients, patterns, presets) |

Total ≈ **5.16 MB** minified. Kutskir's 2018 claim was:

> "I am an author of Photopea — advanced image editor, that has **50 000 lines of code**."
> — [HN #14775613](https://news.ycombinator.com/item?id=14775613)

The 2026 core bundle is ~2.6 MB minified. **[INFERRED]** the unminified source is now plausibly in the 150k–300k LOC range; there is no current public figure. Note also that his 2019-era statement "about **1.5 MB** of data is loaded" no longer matches the uncompressed bundle size (it may have referred to gzipped transfer, or the app has simply grown 3×).

### 1.3 GPU / WebGL — this is the load-bearing architectural decision

Photopea uses **WebGL2 as a compute engine, not as a scene renderer**. From the live bundle (`pp1785854773.js`), the context is created once on a detached canvas:

```js
gF.uI = document.createElement("canvas");
var A = {alpha:!0, antialias:!1, depth:!1, premultipliedAlpha:!1};
M = gF.uI.getContext("webgl2", A);
gF.DE = M.createFramebuffer();  M.bindFramebuffer(M.FRAMEBUFFER, gF.DE);
M.disable(M.BLEND);  M.disable(M.DEPTH_TEST);
M.bufferData(M.ARRAY_BUFFER, new Float32Array([0,0,1,0,0,1,0,1,1,0,1,1]), M.STATIC_DRAW);
```

Key facts, all directly verifiable in the bundle:

- **One global context, one framebuffer object, one static full-screen-quad VBO.** Every operation is `framebufferTexture2D(COLOR_ATTACHMENT0, targetTexture)` + a 2-triangle draw. Hardware blending is *disabled* — all blending is done manually in fragment shaders so PSD blend semantics are exact.
- **Dirty rects are implemented with `SCISSOR_TEST`**, not tiling: `gF.vx(target, rect)` sets `viewport(0,0,w,h)` and scissors to the rect.
- **The pixel container is a class internally logged as `GL.Channels`** (`gF.Uj`). It is a *single, full-size, non-tiled texture*:
  ```js
  gF.Uj = function(A,M,B,e){ ... gF.c$ += A*M*4;   // memory accounting
    this.BV = B==8 ? RGBA : B==16 ? 32859 /*RGBA16*/ : B==32 ? RGBA32F : RGBA16F;
    this.uD = B==8 ? UNSIGNED_BYTE : B==16 ? UNSIGNED_SHORT : FLOAT;
    this.lG = K.createTexture(); ... }
  ```
- **Bit depth mapping**: 8-bit → `RGBA/UNSIGNED_BYTE`; 16-bit → `GL_RGBA16` (0x805B) via **`EXT_texture_norm16`**; 32-bit → `RGBA32F/FLOAT` via **`EXT_color_buffer_float`**, with `OES_texture_float_linear` gating linear filtering. This is the machinery behind the ["Photopea 5.6 – Advanced Color Depth"](https://blog.photopea.com/photopea-5-6-advanced-color-depth.html) release ("16 and 32-bit color support (GPU accelerated)").
- **Hard failure mode, no tiling fallback**:
  ```js
  gF.DR = function(A,M){ if(A > gl.getParameter(gl.MAX_TEXTURE_SIZE)){
      gF.nZ=!1; alert("Too big texture ("+A+" px), Disabling WebGL"); }
    if(M==16 && gl.getExtension("EXT_texture_norm16")==null){
      gF.nZ=!1; alert("EXT_texture_norm16 missing, Disabling WebGL"); } };
  ```
  **Photopea does not tile its GPU textures.** If a document dimension exceeds `MAX_TEXTURE_SIZE` (commonly 16384), the GPU path is switched off wholesale and everything falls back to JS on the CPU.
- **Sub-region uploads** use `texSubImage2D` with a heuristic: if the dirty rect covers more than ~1/10 of the image, do a full `texImage2D` instead. Readback (`readPixels`) appears at exactly **one** call site and always reads the *entire* texture — there is no partial GPU→CPU readback path.
- **Ping-pong texture**: `gF.Uj.prototype.UF` lazily allocates a second texture (`dW`) and `copyTexSubImage2D`s into it, so read-modify-write ops don't sample the render target.

### 1.4 Shaders: blend modes and adjustment layers as generated GLSL

Photopea requests a **WebGL2** context but writes **GLSL ES 1.00** (`gl_FragColor`, `texture2D`, `attribute`/`varying`). Shaders are assembled by string concatenation and minified *at runtime* by `gF.a26` (a regex whitespace stripper).

The composite shader (`gF.z.mS`) is the heart of the compositor:

```glsl
vec3 BB(vec3 a, vec3 b, float f) { /* per-blend-mode body injected here */ }
void main(void) {
  vec4 tgt = texture2D(target, tCoord);
  vec4 src = texture2D(source, sCoord);
  float as = (keepBGA + (1.0-keepBGA)*src.w) * alpha, at = keepBGA + (1.0-keepBGA)*tgt.w;
  as *= blendIf(src, tgt, blIf);
  float ats = at*(1.0-as), ao = as+ats, iao = (ao==0.0)?0.0:(1.0/ao);
  float ccf = (style==1.0) ? 1.0 : as;
  vec3 ncl = ((1.0-at)*as*src.xyz + (1.0-ccf)*at*tgt.xyz
              + ccf*at*BB(src.xyz, tgt.xyz, (1.0+as-ccf)*fill)) * iao;
  gl_FragColor = vec4(ncl, keepBGA*tgt.w + (1.0-keepBGA)*(as*fill + at*(1.0-as*fill)));
}
```

Notable: separate `alpha` and `fill` uniforms (Photoshop's Opacity vs Fill Opacity), a `style` flag, and `uniform vec4 blIf[10]` implementing PSD **Blend If** entirely on the GPU. The `Dissolve` mode is a separate branch using a `hash(tCoord)` function. Adjustment layers are separate programs (`gF.W_[0..n]`): Curves samples a **256×1 LUT texture** with linear extrapolation past 1.0; Hue/Saturation does `rgbToHsl`/`hslToRgb` in-shader; Vibrance works in YUV with a 2.4 gamma round-trip.

### 1.5 Threading: none in the core

Measured in `pp1785854773.js`: `new Worker` = **0**, `Worker(` = **0**, `importScripts` = **0**, `SharedArrayBuffer` = **0**, `OffscreenCanvas` = **0**, `Atomics` = **0**.

The four `new Worker` sites all live in `ext1784298993.js` and belong to bundled third-party media code (a setTimeout-in-worker shim, a color/alpha merge worker pool capped at `clamp(navigator.hardwareConcurrency,1,4)`, and a video-frame splitter). **Photopea's editing core is single-threaded on the main thread**; parallelism comes exclusively from the GPU. Kutskir conceded the CPU-side gap when comparing blur implementations:

> "PP is slower not only because of Javascript, but also because of **multithreading in PS**."
> — [HN #12…](https://news.ycombinator.com/item?id=10962902) (comment corpus)

### 1.6 Memory model and the large-document problem

There is no tiling, no mipmap pyramid, and no paging. This is stated outright by the author, and it is the single most important design constraint to copy or reject:

> "It is true, that I could use **mipmaps** and show only the preview of a scaled-down version of the image. But the rendering pipeline of PSD documents is extremely complex. There are not just layers, but also layer styles, raster masks, clipping masks, adjustment layers. Folders of layers can have their own layer styles and masks. **You need to allocate separate buffers to render 'sub-trees'. And everything is GPU accelerated (over WebGL).** I am afraid that remaking it to a mip-mapped system would take me like **1 000 hours of work**, so I think it is easier to remake V8 (which I guess could be like 100 hours of work)."
> — [HN #22224071, 2020](https://news.ycombinator.com/item?id=22224071)

> "'This is fine for browsers, as the heap doesn't need to be greater than 4 GB anyway.' I develop a photo editor www.Photopea.com, where people often edit e.g. **100-megapixel photos**. Then, **Chrome may crash (because of 4GB limit) and they lose their work. I have to recommend users to use Firefox for such cases.**"
> — [HN #22222555, 2020](https://news.ycombinator.com/item?id=22222555)

> "When you open large documents (dozens of layers in high resolution), it can use **4 GB of RAM or even more**. That is simply because decompressed images are large. … My app Photopea uses **80 MB after loading** (with no documents open), because it has already loaded some brushes, patterns, gradients, shapes, and generated raster thumbnails for all of them. GMail uses 280 MB right after loading."
> — [HN #18…](https://news.ycombinator.com/item?id=18338151) (comment corpus)

`gF.c$ += A*M*4` is the internal texture-memory counter — note it counts 4 bytes/pixel regardless of depth, so it **undercounts 16-bit by 2× and 32-bit by 4×**. Debug output: `"GL.Channels instances: N, memory: M"`.

### 1.7 PSD parsing

Three years of reverse engineering, and the ratio is stark:

> "There is a flattened RGBA image at the end of a PSD file… **Reading that flattened image from PSD takes 20 lines of code**, while reading the structured content and producing final composition (blend modes, layer styles, masks, adjustment layers …) takes **at least 20 000 lines of code**. **Row length encoding** [RLE] is used for storing channel data by default."
> — [HN #10962902-era](https://news.ycombinator.com/item?id=10962902)

> "I have spent **3 years studying PSD format**… True fun facts are, that **Adobe specification is very incomplete** and that Adobe is not going to make some data open."

The bundle's error strings confirm the depth of the parser: `"Invalid Blend mode signature: "`, `"unknown shmd key: "`, `"Unknown Linked Layer type: "`, `"unknown oskey: "`, `"Unknown Image Resources signature: "`, plus separate parsers keyed by `"Unknown XCF version: "` (GIMP), InDesign, Sketch, Figma, Affinity, XD, AI/PDF, WMF/EMF, and camera raw.

### 1.8 Authored libraries

| Library | Role | Sourced claims |
|---|---|---|
| [**UPNG.js**](https://github.com/photopea/UPNG.js) | PNG/APNG codec + lossy minifier | "the main PNG engine for Photopea". Quantization moved from **k-means → K-d trees**. Uses Pako for inflate/deflate in the standalone build. |
| [**UZIP.js**](https://github.com/photopea/UZIP.js) | ZIP + own DEFLATE | "**Inflate: 40% faster than Pako in Chrome, up to 50% faster in Firefox**. Deflate is almost always faster. May produce smaller files than pako.js / ZLIB level 9." Written from scratch. |
| [**Typr.js**](https://github.com/photopea/Typr.js) | TTF/OTF/TTC/WOFF parser + shaper glue | "**110 kB unminified**, 4× smaller than opentype.js; **2× to 5× faster parsing**; successfully parsed **more than 3000 fonts**"; supports SVG color fonts and variable fonts; "static functions only… can be easily rewritten into C". |
| **SQZR.js** | Property-renaming minifier | "performs the same thing as Closure Compiler, but is about **50x faster**". Not open-sourced. |

Third-party WASM: HarfBuzz (177 kB) and FriBidi (32 kB) only.

### 1.9 Team and timeline

Solo. In [*Creating Photopea*](https://blog.photopea.com/creating-photopea.html) (Dec 2017): "I am the only developer of Photopea", the project "evolved for more than four years", "solved 400 bugs and feature requests", and "I don't plan to keep doing everything myself. I want to create a team of developers as soon as it is possible." Revenue at the 2021 AMA: "**almost $1 million in the last 12 months, 90% from ads**" ([HN AMA](https://news.ycombinator.com/item?id=26768550)). **[INFERRED]** he remains effectively solo — no public announcement of hires exists as of this research, and third-party revenue trackers still describe it as a one-person company.

There is a conference talk — [*Developing the best free photo editor*, Ivan Kuckir, Web2day 2019](https://www.youtube.com/watch?v=IZmaeC_Ma5A) — which he cites when asked about implementation. I could not retrieve its transcript (YouTube blocked the request from this environment), so I have not quoted from it.

---

## 2. GIMP — GEGL and babl

### 2.1 GeglBuffer / tile model

From [`gegl/gegl-config.c`](https://gitlab.gnome.org/GNOME/gegl/-/blob/master/gegl/gegl-config.c) (verified in master):

| Property | Default | Note |
|---|---|---|
| `tile-width` | **128** | "default tile width for created buffers" |
| `tile-height` | **128** | |
| `tile-cache-size` | `min(mem_total, mem_available)`, floored at **512 MB** | Probes `MEMORYSTATUSEX` / `HW_MEMSIZE` / `sysconf(_SC_PHYS_PAGES)` per OS |
| `chunk-size` | **1024×1024 = 1,048,576 px** | "the number of pixels processed simultaneously by GEGL" |
| `threads` | `g_get_num_processors()`, capped at `GEGL_MAX_THREADS` | |
| `use-opencl` | **FALSE** | GPU path exists but is **off by default** |
| `mipmap-rendering` | **FALSE** | "uses approximations for 50% 25% etc zoom factors to reduce processing" |
| `swap`, `swap-compression` | unset | Swap-file backend + compressor selection |

So the canonical GEGL tile is **128×128 pixels × format size**. At the common working format `RGBA float` (16 B/px) that's **256 KB per tile** — 16× the byte cost of Krita's 64×64 RGBA8 tile.

**Copy-on-write tiles.** [`gegl/buffer/gegl-tile.c`](https://gitlab.gnome.org/GNOME/gegl/-/blob/master/gegl/buffer/gegl-tile.c) stores an `n_clones` refcount *inline, immediately before the pixel data* (`INLINE_N_CLONES_OFFSET`), so `gegl_tile_dup()` is O(1) and `gegl_tile_unclone()` does the actual copy lazily on first write. Clone state is a tri-state (`CLONE_STATE_UNCLONED` / `CLONED` / …) manipulated with `g_atomic_int` — lock-free on the fast path. There are separate `n_clones` and `n_cached_clones` counters so the cache can account for shared bytes correctly.

**Tile cache.** [`gegl-tile-handler-cache.c`](https://gitlab.gnome.org/GNOME/gegl/-/blob/master/gegl/buffer/gegl-tile-handler-cache.c) is a **process-global** LRU (`GQueue` per buffer, plus a global `cache_queue` of caches, guarded by one static `GMutex`). It tracks `cache_total` and `cache_total_uncloned` separately. A background "wash" (`gegl_tile_handler_cache_wash`) proactively writes dirty tiles to swap so eviction later is cheap; `GEGL_CACHE_TRIM_RATIO_MAX 0.50`.

### 2.2 Node graph evaluation and threading

Ops declare `operation_class->threaded = TRUE` and GEGL splits the *result rectangle* across threads via `gegl_parallel_distribute_area()` ([`gegl/gegl-parallel.c`](https://gitlab.gnome.org/GNOME/gegl/-/blob/master/gegl/gegl-parallel.c)). Thread count is chosen by an explicit cost model — it minimizes

```
n_elements / n_threads + thread_cost * n_threads
```

solved as `n_threads = floor((c + sqrt(c*(c + 4n))) / 2c)`, clamped to the configured thread count. That is: **parallelism is per-operation and data-parallel over pixels, not pipeline-parallel over nodes.** Each op still materializes its full output region into a GeglBuffer before the next op reads it (modulo the point-op fast paths). The OpenCL path (`gegl_operation_point_filter_cl_process`, `gegl_buffer_cl_iterator_*`) is present but gated behind the default-`FALSE` `use-opencl` and requires babl-expressible formats (`gegl_cl_color_babl`).

### 2.3 GIMP's projection — the incremental renderer worth stealing

[`app/core/gimpprojection.c`](https://gitlab.gnome.org/GNOME/gimp/-/blob/master/app/core/gimpprojection.c):

```c
#define GIMP_PROJECTION_UPDATE_CHUNK_WIDTH  32
#define GIMP_PROJECTION_UPDATE_CHUNK_HEIGHT 32
```

Damage rects are snapped to a 32×32 grid, accumulated into a `cairo_region_t`, and drained by a `g_idle_add_full(GIMP_PRIORITY_PROJECTION_IDLE + priority, …)` callback on the **main thread**. The pacing is done by [`app/core/gimpchunkiterator.c`](https://gitlab.gnome.org/GNOME/gimp/-/blob/master/app/core/gimpchunkiterator.c):

```c
#define MAX_CHUNK_WIDTH          4096
#define MAX_CHUNK_HEIGHT         4096
#define DEFAULT_INTERVAL         (1.0 / 15.0) /* seconds */
#define MIN_AREA_PER_ITERATION   4096
#define MAX_AREA_RATIO           2.0
#define TARGET_AREA_HISTORY_SIZE 3
```

It maintains a 3-sample sliding window of achieved throughput and **adapts chunk area so each idle iteration costs ~66 ms**, and it splits the damage region into a `priority_region` (the visible viewport, set via `gimp_chunk_iterator_set_priority_rect`) processed first, with the remainder unioned back afterwards. GIMP also keeps a mip pyramid: `/* The pyramid levels constitute a geometric sum with a ratio of 1/4. */`

### 2.4 Non-destructive layer effects (GIMP 3.x)

Each `GimpDrawable` owns a `filter_stack` (`gimp_filter_stack_new (GIMP_TYPE_FILTER)`, [`app/core/gimpdrawable-filters.c`](https://gitlab.gnome.org/GNOME/gimp/-/blob/master/app/core/gimpdrawable-filters.c)). Each entry is a [`GimpDrawableFilter`](https://gitlab.gnome.org/GNOME/gimp/-/blob/master/app/core/gimpdrawablefilter.c) holding:

```c
GeglNode *operation;    /* the user-visible GEGL op */
GeglNode *translate;    /* "gegl:translate" */
GeglNode *crop_before;  /* "gegl:crop" */
GeglNode *crop_after;   /* "gegl:crop" */
GimpApplicator *applicator;
gboolean clip, crop_enabled;  GeglRectangle crop_rect;
```

with `gimp_applicator_set_cache (filter->applicator, TRUE)` — i.e. **each filter in the stack gets its own GeglBuffer cache**. Filters are reorderable (`gimp_drawable_raise_filter` / `lower_filter`), serialized into XCF, and destructively flattenable via `gimp_drawable_merge_filters()`. The release notes state: "filters stay active once committed… you can re-edit most GEGL filters" ([GIMP 3.0 release notes](https://www.gimp.org/release-notes/gimp-3.0.html)).

Community feedback on the design is candid: *"Non-destructive editing is inherently sluggish"* and *"GEGL is faster than Krita. But it will go slow if a dozen or so filters are chained"* ([pixls.us RFC thread](https://discuss.pixls.us/t/rfc-non-destructive-layer-effects-adjustment-layer-groups-project/36056)).

### 2.5 Color: babl

[babl](https://gegl.org/babl/) is "pixel encoding and color space conversion engine in C". The core abstraction is a **fish**: "you request a fish to convert between two formats, and an optimal fish to babl's capability is provided". Formats are strings like `"R'G'B'A u8"` (apostrophe = non-linear/gamma-encoded) vs `"RGBA float"` (linear). babl does **graph search over registered conversions** to build a path, uses registered "fast path" shortcuts as intermediate hops, falls back to **64-bit float reference conversions** for correctness, and does "runtime profiling/validating and code-path optimizing with persistence of profiling data across runs, with caching of results".

### 2.6 Why GIMP is slow at certain operations — mechanically

Four sourced, compounding reasons:

1. **Format conversion on every buffer boundary.** GIMP's default new-image precision is `GIMP_PRECISION_U8_NON_LINEAR` ([`app/core/gimptemplate.c`](https://gitlab.gnome.org/GNOME/gimp/-/blob/master/app/core/gimptemplate.c)), but Normal-mode compositing is declared `.composite_space = GIMP_LAYER_COLOR_SPACE_RGB_LINEAR` ([`app/operations/layer-modes/gimp-layer-modes.c`](https://gitlab.gnome.org/GNOME/gimp/-/blob/master/app/operations/layer-modes/gimp-layer-modes.c)). Every composite therefore runs a babl fish `u8 sRGB → linear float → composite → u8 sRGB` per tile. Correct, but it is 4× the memory traffic of an 8-bit compositor plus two transfer-curve evaluations.
2. **Every node materializes.** GEGL is buffer-to-buffer per operation, with a global mutex'd tile cache. A 12-filter NDE stack means 12 round trips through 128×128 tiles and the LRU.
3. **The compositing loop is main-thread and frame-budgeted.** 32×32 damage granularity, ~66 ms slices, `G_PRIORITY_HIGH_IDLE`. It stays responsive but never uses more than one core *for the projection itself*; only individual ops fan out.
4. **GPU is off.** `use-opencl` defaults to `FALSE`, `mipmap-rendering` defaults to `FALSE`. GIMP is a CPU compositor by configuration, not just by history.

---

## 3. Krita

### 3.1 Tile engine

[`libs/image/tiles3/kis_tile_data_interface.h`](https://invent.kde.org/graphics/krita/-/blob/master/libs/image/tiles3/kis_tile_data_interface.h):

```c
#define __TILE_DATA_WIDTH  64
#define __TILE_DATA_HEIGHT 64
```

**64×64 pixels**, colorspace-agnostic — `KisTileData` only knows `m_pixelSize` in bytes. `TILE_SIZE_4BPP` and `TILE_SIZE_8BPP` are the two pooled fast sizes.

`KisTileData` has three states:

```c
enum EnumTileDataState { NORMAL = 0, COMPRESSED, SWAPPED };
```

managed by [`KisTileDataStore`](https://invent.kde.org/graphics/krita/-/blob/master/libs/image/tiles3/kis_tile_data_store.h), which owns a `KisTileDataPooler` (allocator recycling), a `KisTileDataSwapper` (`checkFreeMemory()`, `kick()`), and a `KisSwappedDataStore`. `numTiles()` = in-memory + swapped. This is a **three-tier memory hierarchy inside the tile layer itself** — Krita compresses before it swaps.

### 3.2 Shared pointer + COW

[`kis_tile.h`](https://invent.kde.org/graphics/krita/-/blob/master/libs/image/tiles3/kis_tile.h): "Actual tile data is stored in `KisTileData` that can be **shared between many tiles**." `KisTile` is a `KisShared` with `KisSharedPtr<KisTile>` handles; `KisTileData` carries **two** counters:

- `m_usersCount` — COW participants (`acquire()` / `release()`, *"Used by KisTile for COW"*)
- `m_refCount` — raw liveness (`ref()` / `deref()`, *"Used only by KisMementoManager without consideration of COW"*)

`KisTile` also keeps `mutable QStack<KisTileData*> m_oldTileData` plus `blockSwapping()`/`unblockSwapping()` so a reader holding a raw pointer can't have the data swapped out from under it. There is a compile-time choice of a **lock-free hash table** (`USE_LOCK_FREE_HASH_TABLE` → `kis_tile_hash_table2.h`) vs a `QReadWriteLock`-based one.

`KisTiledDataManager` has a fused lookup precisely to reduce lock pressure:

> "Every iterator fetches both types of tiles all the time: old and new… doing two distinct calls makes double pressure on the read-write lock in the hash table. Merging two calls into one allows us to avoid additional tile fetch from the hash table and therefore reduce waiting time."

### 3.3 Undo — tile-granular, and this is the best design in the survey

[`KisMementoManager`](https://invent.kde.org/graphics/krita/-/blob/master/libs/image/tiles3/kis_memento_manager.h). The header comment is the spec:

> "Most tricky part. This function is called by a tile, when it gets new tile-data through **COW**. The Memento Manager wraps this tile-data into `KisMementoItem` class and waits until `commit()` order given. By this time `KisMementoItem` doesn't take part in COW mechanism. It only holds `tileData->m_refCount` counter to ensure tile isn't deleted from memory. When `commit()` comes, `KisMementoItem` grabs `tileData->m_usersCount` and since that moment it is a **rightful co-owner of the tileData and COW participant. It means that tileData won't be ever changed since then.** Every write request to the original tile will lead to duplicating tileData and registering it here again…"

API: `registerTileChange()`, `registerTileDeleted()`, `commit()`, `rollback(ht, memento)`, `rollforward(ht, memento)`, `getCommittedTile(col,row,&existingTile)`. Undo history is a `QList<KisHistoryItem>` of `{memento, itemList}` revisions.

**The consequence:** an undo step costs only the tiles actually touched, undo is O(touched tiles) not O(image), and the "old" state is available *concurrently* to readers (this is what lets the compositor read a consistent snapshot while a stroke writes). Undo and COW are the same mechanism.

### 3.4 KisPaintDevice

[`kis_paint_device.h`](https://invent.kde.org/graphics/krita/-/blob/master/libs/image/kis_paint_device.h) — infinite canvas with a **default pixel**. Three distinct bounds queries with documented semantics:

- `extent()` — tile-aligned bounding box (cheap)
- `exactBounds()` — exact non-transparent bounds; "if default pixel is not transparent, then the union…"
- `nonDefaultPixelArea()` — rect of pixels differing from the default

Clone semantics are COW at tile granularity: *"shared between both paint devices as much as possible using copy-on-write. Parts of the rect that cannot be shared…"* / *"All the tiles touched by rect will be shared, between both devices."*

### 3.5 Strokes and the scheduler

[`KisStrokeStrategy`](https://invent.kde.org/graphics/krita/-/blob/master/libs/image/kis_stroke_strategy.h) is a factory for six job kinds: `createInitStrategy`, `createDabStrategy`, `createFinishStrategy`, `createCancelStrategy`, `createSuspendStrategy`, `createResumeStrategy` — suspend/resume exist so a long stroke can be preempted by a higher-priority one and resumed.

[`KisStrokeJobData`](https://invent.kde.org/graphics/krita/-/blob/master/libs/image/kis_stroke_job_strategy.h) carries the scheduling contract:

```c
enum Sequentiality { CONCURRENT, SEQUENTIAL, BARRIER, UNIQUELY_CONCURRENT };
enum Exclusivity   { NORMAL, EXCLUSIVE };
```

`addMutatedJob()` lets a running job spawn subtasks with a documented guarantee: *"the added job is guaranteed to be executed in some time after the currently executed job, **before** the next SEQUENTIAL or BARRIER job."*

`KisUpdaterContext` wraps a `QThreadPool` plus a `KisLockFreeLodCounter`. `KisUpdateScheduler` exposes `lock()`, `barrierLock()`, `tryBarrierLock()`, `waitForDone()` and a **balancing ratio**:

> "ratio = stroke jobs / update jobs. If value < 1.0, then the priority is given to updates."

That single knob is the whole reason Krita stays responsive: the scheduler explicitly trades brush-dab throughput against canvas-refresh latency.

Dirty-rect propagation up the layer stack is done by `KisBaseRectsWalker` + [`KisAsyncMerger`](https://invent.kde.org/graphics/krita/-/blob/master/libs/image/kis_async_merger.h), which caches a scratch paint device because *"Creation of the paint device is quite expensive."*

**Instant Preview (LodN)**: `KisStrokeStrategy::createLodClone(int levelOfDetail)`. Per the [manual](https://docs.krita.org/en/reference_manual/instant_preview.html), Krita renders the stroke into a downscaled canvas for immediate feedback while computing the real stroke in the background; default activation threshold is **100 px** brush size (configurable since 4.0), and it requires OpenGL 3.0. Known artifact: "popping" when strokes finish, and it's incompatible with fade-for-size sensors, auto-spacing, density, and color-smudge overlay mode.

### 3.6 Brush engine

`KisPaintOp` ([`libs/image/brushengine/kis_paintop.h`](https://invent.kde.org/graphics/krita/-/blob/master/libs/image/brushengine/kis_paintop.h)) is the plugin point. Two pure virtuals: `paintAt(info) → KisSpacingInformation` and `updateSpacingImpl()`. `paintLine()` and `paintBezierCurve()` walk the path emitting dabs at spacing intervals, carrying `KisDistanceInformation` across calls so spacing is continuous across events. Airbrush support comes via `updateTimingImpl()`. Async brushes implement `doAsynchronousUpdate(jobs) → pair<desiredFPS, hasWorkLeft>`.

**Dab caching** ([`KisDabCache`](https://invent.kde.org/graphics/krita/-/blob/master/plugins/paintops/libpaintop/kis_dab_cache.h)) — the header states the payoff and the cost honestly:

> "Such cache makes the execution of the benchmarks **up to 2 times faster**. Subjectively, the real painting becomes much faster, especially with huge brushes. **Artists report up to 20% speed gain while painting.** Of course, such caching makes the painting a bit less precise: we need to tolerate subpixel differences to allow the cache to work… That is why I introduced **levels of precision. They are graded from 1 to 5**: from the fastest and less precise to the slowest, but with the best quality."

Dabs are `KisFixedPaintDevice` (flat, contiguous, non-tiled) — a deliberate second buffer type for small hot rectangles. `KisDabCacheUtils::DabRenderingResources` bundles per-thread `brush`, `colorSource`, `sharpnessOption`, `textureOption`, synced by `syncResourcesToSeqNo(seqNo, info)` — that seq-no sync is how Krita renders dabs on worker threads without sharing mutable brush state.

### 3.7 KisSequentialIterator

[`kis_sequential_iterator.h`](https://invent.kde.org/graphics/krita/-/blob/master/libs/image/kis_sequential_iterator.h). Policy-templated over read-only/writable and over the source (paint device or arbitrary). The documented win:

> "thanks to inline optimizations inside the sequential iterator when doing pixel-by-pixel processing **it is about twice faster(!) than a usual hline iterator**."

Two modes: pixel-at-a-time (`nextPixel()`), and the fast stride mode where you ask `nConseqPixels()` and get a contiguous run you can process with a tight loop or SIMD:

```cpp
KisSequentialConstIterator it(dev, rect);
int n = it.nConseqPixels();
while (it.nextPixels(n)) { n = it.nConseqPixels(); processPixelData(it.rawDataConst(), n); }
```

Every iterator exposes both `rawData()` and `oldRawData()` — the current and the committed-memento version — which is how filters read a stable snapshot while writing in place.

### 3.8 Why Krita is fast on a CPU core

Small tiles (64×64 = 16 KB at RGBA8, L1/L2-resident) + O(1) COW + tile-granular undo that costs nothing extra + a job scheduler with explicit concurrency contracts and an explicit responsiveness/throughput dial + dab caching with a user-facing precision/speed slider + iterators that degrade to `memcpy`-shaped contiguous runs. None of it depends on the GPU; the GPU is used for canvas display and Instant Preview only.

---

## 4. Other relevant projects

### Figma

- **Compilation**: C++ cross-compiled with **emscripten to asm.js**, later WebAssembly. "WebAssembly cut Figma's load time by 3×" ([Figma blog](https://www.figma.com/blog/webassembly-cut-figmas-load-time-by-3x/)).
- **Renderer**: "We implemented everything from scratch using WebGL… a **highly-optimized tile-based engine** with support for masking, blurring, dithered gradients, blend modes, nested layer opacity, and more." They rejected Canvas/SVG/HTML: "None of these options were satisfactory for many reasons" — instead "**our own DOM, our own compositor, our own text layout engine**." ([Evan Wallace, *Building a professional design tool on the web*](https://madebyevan.com/figma/building-a-professional-design-tool-on-the-web/))
- **Memory**: On 32-bit Chrome/Windows "ASLR was fragmenting the address space" and they "couldn't even allocate a 256mb typed array". They built **IndirectBuffer**, an internal API that "references an external typed array" for large resources, to dodge both fragmentation and "the **31-bit typed array size limitation** in 64-bit browsers."
- **WASM memory constraints** (secondary source, [Andrew Chan's notes](https://andrewkchan.dev/posts/figma2.html)): 4 GB address space cap; WASM memory is **grow-only** and cannot be returned to the OS; Figma **over-allocates upfront** because growing at runtime caused OOM kills on backgrounded mobile.
- **WebGPU migration** (2023+, [Figma blog](https://www.figma.com/blog/figma-rendering-powered-by-webgpu/)): motivated by avoiding "WebGL's bug-prone global state" and gaining compute shaders. They redesigned to explicit-parameter draw calls (`context->draw(vertexBuffer, framebuffer, {texture}, material, …)`) — "This modified interface fixed a handful of bugs in our WebGL renderer before we even touched WebGPU." Shaders auto-translated GLSL1 → modern GLSL → WGSL via **naga**. Uniforms batched with `encodeDraw`/`submit`. Key gotcha: **"WebGL supports synchronous pixel readback, but in WebGPU it's only possible to read back data from the GPU asynchronously"** — they needed a dynamic fallback system. Results: "a performance improvement… on some classes of devices, and more neutral results on others, but no regressions."

### tldraw ([docs](https://tldraw.dev/sdk-features/performance))

Vector/whiteboard, not raster, but the culling model transfers. **One DOM element per shape**, not canvas. A spatial index tracks visibility; off-screen shapes get `display: none`. Reactive signals give shape-granular re-render ("changing one shape's color won't trigger re-renders for unrelated shapes"). Geometry caching invalidated only on prop change; LOD serves lower-resolution images when zoomed out. Overlays are still DOM and are being migrated to canvas ([issue #8314](https://github.com/tldraw/tldraw/issues/8314)) — a signal that DOM-per-shape has a ceiling.

### Excalidraw

**Two stacked canvases**: `StaticCanvas` (scene + grid) and `InteractiveCanvas` (selection handles, cursors, collaborator pointers). "Optimizes performance by minimizing redraws of expensive static elements while allowing interactive elements to update at high frequency." Viewport culling via `isElementInViewport()`. Memoization keyed on a `canvasNonce` — if scene and viewport are unchanged, the cached `elementsMap`/`visibleElements` is reused. In-flight drawing uses `throttleRAF`. ([DeepWiki: Canvas Rendering Pipeline](https://deepwiki.com/excalidraw/excalidraw/5.1-canvas-rendering-pipeline))

### miniPaint ([repo](https://github.com/viliusle/miniPaint))

Canvas2D only, no WebGL. Layers are plain JS objects (type, name, opacity, blend mode, data) held in a central `config.js`; `Base_layers_class` composites by drawing each layer onto one canvas in order. Filters operate on `ImageData`. Save format is JSON preserving layer structure. Minimal deps, webpack. **[INFERRED]** undo is a full-state or per-layer snapshot stack — the docs don't specify, and there's no tile layer to make it cheap. Useful as a "what a straightforward Canvas2D editor looks like" baseline; **not** a scalability reference.

### Glimpse

A rebranding fork of GIMP 2.10. [Archived/discontinued](https://news.itsfoss.com/glimpse-gimp-fork-archived/) (paused 2021, wound down after). **No architectural contribution** — it inherited GEGL/babl unchanged. Include it only as a cautionary data point about forking a large C codebase with no engine differentiation.

### PhotoFlow ([repo](https://github.com/aferrero2707/PhotoFlow))

Built on **libvips**: "load and edit images of arbitrary size, thanks to the underlying rendering engine based on the VIPS library." Fully non-destructive layer stack (levels, curves, blur, sharpen, crop, resize, colorspace conversion are all *layers*), **32-bit float pipeline**, fully color-managed with input/work/output profiles and soft-proofing.

**libvips** itself is the interesting part ([How it works](https://www.libvips.org/API/current/how-it-works.html)): pull-based demand-driven dataflow where operations are linked start/generate/stop; **regions** (`vips_region_prepare()`) are rectangular sub-areas — "libvips will allocate enough memory to hold the pixels you asked for and use the stored function to calculate values for just those pixels"; sinks "start threads as rapidly as it can up to the concurrency limit, filling each buffer with tiles of calculated pixels"; "**libvips scales almost linearly with increasing numbers of threads**"; and intermediates are "small enough that they can fit in **L2 cache** on most machines, so an entire pipeline can run without touching main memory."

### darktable

The pixelpipe is "the ordered sequence of processing modules operating on an input file", and critically "the order in which processing modules are executed **exactly matches the order in which the modules appear in darktable's user interface**" — a fixed canonical order, not a user-arranged graph. Scene-referred workflow works "in a **linear RGB color space**, only compressing the tones to fit the output medium (with a non-linear tone mapping) at the end."

Three pipe variants: **export** (full-size, full quality, slowest), **standard darkroom** (only processes "the pixels that are visible on-screen – known as the '**region of interest**' (ROI)"), and **high quality** (full-image export pipe, downscale at the very end, "will significantly degrade responsiveness"). Memory-bounded tiled execution lives in [`src/develop/tiling.c`](https://github.com/darktable-org/darktable/blob/master/src/develop/tiling.c), which computes per-module overlap requirements and splits work to fit a budget — the same problem GEGL solves with chunks and libvips solves with regions. ([user manual](https://docs.darktable.org/usermanual/development/en/darkroom/pixelpipe/the-pixelpipe-and-module-order/))

### Pixelmator / Affinity

**No usable public technical material.** The Serif/Intel page and the PetaPixel piece are marketing ("Live real-time editing, massive image support, super steady pan and zoom at maximum refresh rate", "near instant load of huge files"). There are no published talks or engineering posts describing their tile, threading, or GPU architecture. **Do not build design assumptions on secondhand claims about Affinity's engine.**

---

## 5. Verdict table for a new Electron/TypeScript editor

| # | Subsystem | Copy conceptually from | Reimplement differently | One-line reason |
|---|---|---|---|---|
| 1 | **Tile storage** | **Krita** — 64×64 tiles, `KisTileData` shared behind refcounts, three-state NORMAL/COMPRESSED/SWAPPED, default-pixel infinite canvas | Reject **Photopea's** untiled whole-layer textures; reject **GEGL's** 128×128-at-16B/px | 64×64×4B = 16 KB fits L1/L2, makes COW cheap, and is the only model that survives 100-megapixel documents in a 4 GB heap. |
| 2 | **Undo** | **Krita's `KisMementoManager`** — undo *is* the COW mechanism; committed tile data becomes immutable and is co-owned by the history item | Do **not** build a separate command/snapshot stack that duplicates pixels, and do not use a naive full-layer `ImageData` snapshot (miniPaint-style) | An undo step costs exactly the tiles you touched, gives readers a free consistent snapshot, and needs zero extra bookkeeping. |
| 3 | **Compositing** | **Photopea's** GPU model — manual blending in fragment shaders with `BLEND` disabled, separate `alpha`/`fill`/`style` uniforms, Blend-If in-shader, one FBO + full-screen quad | Reject **Photopea's** one-texture-per-layer sizing; tile the render targets and reject **GIMP's** main-thread `g_idle` projection as the *primary* path | Manual shader blending is the only way to match PSD semantics exactly; but the target must be a tile atlas so `MAX_TEXTURE_SIZE` is never a cliff. |
| 4 | **Brush engine** | **Krita** — `KisPaintOp` with `paintAt → SpacingInformation`, persistent `KisDistanceInformation` across events, `KisDabCache` with a user-facing precision 1–5 dial, flat `KisFixedPaintDevice` dabs | Don't render dabs through the tiled device directly; don't put the brush on the GPU first | Dab caching is a documented 2× benchmark / ~20% felt speedup, and the flat dab buffer is what makes SIMD/typed-array compositing of dabs trivial. |
| 5 | **Selection** | **Krita's** paint-device-as-selection model (a selection is an 8-bit `KisPaintDevice`, so it tiles, COWs, and undoes for free) | Don't use path-only selections (Excalidraw/tldraw model) or a separate mask representation | Reusing the tile engine for masks means feather/refine/grow/shrink are ordinary filters, and selection undo is free. |
| 6 | **Color management** | **babl's** *fish* concept — declarative format strings, a searched conversion path with fast-path shortcuts, high-precision reference fallback | Do **not** replicate GIMP's default of an 8-bit non-linear document with linear-light compositing; make the *document* linear-float or f16 and convert only at I/O | The fish abstraction is right; GIMP's default forces a u8↔linear-float round trip on every composite, which is a large, avoidable, self-inflicted cost. |
| 7 | **PSD I/O** | **Photopea** — hand-written byte-level parser, RLE + ZIP channel codecs, per-tag error strings, treat the flattened composite as a fallback preview only | Don't rely on the Adobe spec alone ("very incomplete"), and don't ship a "read the flattened image" parser and call it PSD support | 20 lines gets you the composite; 20,000+ gets you editable layers, styles, clipping masks, adjustment layers and smart objects — budget accordingly. |
| 8 | **Filters** | **GEGL/GIMP 3.x NDE** — a per-drawable filter stack of nodes, each with its own cache, reorderable, serializable, flattenable on demand; plus **darktable's** ROI-limited preview pipe | Don't make every filter materialize a full-resolution buffer; don't adopt a free-form user-arranged DAG | The per-layer *stack* (not a general graph) gives 95% of the power at a fraction of the evaluation complexity; ROI evaluation is what keeps a 12-filter stack interactive. |
| 9 | **Threading** | **Krita's** scheduler — `CONCURRENT/SEQUENTIAL/BARRIER/UNIQUELY_CONCURRENT` job contracts, suspend/resume strokes, and an explicit stroke-jobs-vs-update-jobs **balancing ratio**; pace with **GIMP's `GimpChunkIterator`** (adaptive chunk area targeting ~1/15 s, priority rect = viewport) | Reject **Photopea's** single-threaded core outright; reject **GEGL's** global-mutex tile cache | In Electron you have real Workers and `SharedArrayBuffer`; a single-threaded core is the one Photopea decision that is clearly a limitation rather than a tradeoff. The chunk iterator's frame budget is the cheapest responsiveness win available. |
| 10 | **GPU** | **Photopea's** "GPU as compute kernel" pattern (render-to-texture through one FBO, scissor for dirty rects, shaders assembled by string concat and minified at load) — but target **WebGPU** and follow **Figma's** explicit-state draw API | Reject the "disable WebGL entirely if the image exceeds `MAX_TEXTURE_SIZE`" fallback; reject GEGL's OpenCL path (off by default, effectively unmaintained) | The compute-kernel pattern is proven at scale; tiling the GPU targets removes the cliff, and Figma's `context->draw(vb, fb, {tex}, material)` shape "fixed a handful of bugs… before we even touched WebGPU". Budget for WebGPU's **async-only readback**. |

### Three cross-cutting recommendations that fall out of the above

1. **Tiles are the unifying primitive.** Krita gets tile storage, undo, selections, layer clones, and thread-safe snapshot reads out of *one* mechanism. Photopea gets none of those and pays for it with a 4 GB ceiling and a hard `MAX_TEXTURE_SIZE` failure. GEGL has the mechanism but sizes it for float pipelines and guards it with a global mutex. Build the tile layer first and make it 64×64.
2. **Keep the shader compositor, add tiled render targets.** Photopea's shader-based blend/adjustment layer approach is the best-validated part of its design and should be copied nearly verbatim (including Blend-If and the fill/opacity split). Its texture *allocation* strategy should not be.
3. **Two independent pacing loops.** Krita's balancing ratio (throughput vs latency) and GIMP's chunk iterator (adaptive area for a fixed time budget) solve different halves of "stay responsive". A serious editor needs both: a scheduler that can preempt, and a renderer that self-tunes to a frame budget.

---

## Sources

**Photopea (primary)**
- [Creating Photopea — blog.photopea.com](https://blog.photopea.com/creating-photopea.html)
- [Photopea 5.6 – Advanced Color Depth](https://blog.photopea.com/photopea-5-6-advanced-color-depth.html)
- [AMA: Ivan Kutskir, creator of Photopea — HN 26768550](https://news.ycombinator.com/item?id=26768550)
- [HN 21762987 — "I do everything with Javascript… Harfbuzz (177 kB) and Fribidi (32 kB)"](https://news.ycombinator.com/item?id=21762987)
- [HN 22224071 — the mipmap/1000-hours comment](https://news.ycombinator.com/item?id=22224071)
- [HN 22222555 — Chrome 4 GB crash / recommend Firefox](https://news.ycombinator.com/item?id=22222555)
- [HN 21797242 — "I don't expect the WASM version… to be faster"](https://news.ycombinator.com/item?id=21797242)
- [HN 14775613 — "50 000 lines of code"](https://news.ycombinator.com/item?id=14775613)
- [HN 10962902 — PSD: 20 lines vs 20 000 lines, RLE](https://news.ycombinator.com/item?id=10962902)
- [HN 26769163 — talk link](https://news.ycombinator.com/item?id=26769163) → [Developing the best free photo editor, Web2day 2019 (video, transcript not retrievable)](https://www.youtube.com/watch?v=IZmaeC_Ma5A)
- Live bundle analysis, fetched 2026-08-05: `https://www.photopea.com/code/pp/pp1785854773.js`, `.../code/ext/ext1784298993.js`, `.../code/dbs/DBS1781343324.js`
- [UPNG.js](https://github.com/photopea/UPNG.js) · [UZIP.js](https://github.com/photopea/UZIP.js) · [Typr.js](https://github.com/photopea/Typr.js)
- [Photopea — Wikipedia](https://en.wikipedia.org/wiki/Photopea)

**GIMP / GEGL / babl (source)**
- [`gegl/gegl-config.c`](https://gitlab.gnome.org/GNOME/gegl/-/blob/master/gegl/gegl-config.c) · [`gegl/buffer/gegl-tile.c`](https://gitlab.gnome.org/GNOME/gegl/-/blob/master/gegl/buffer/gegl-tile.c) · [`gegl/buffer/gegl-tile.h`](https://gitlab.gnome.org/GNOME/gegl/-/blob/master/gegl/buffer/gegl-tile.h) · [`gegl-tile-handler-cache.c`](https://gitlab.gnome.org/GNOME/gegl/-/blob/master/gegl/buffer/gegl-tile-handler-cache.c) · [`gegl-tile-storage.c`](https://gitlab.gnome.org/GNOME/gegl/-/blob/master/gegl/buffer/gegl-tile-storage.c)
- [`gegl/gegl-parallel.c`](https://gitlab.gnome.org/GNOME/gegl/-/blob/master/gegl/gegl-parallel.c) · [`gegl/gegl-parallel.h`](https://gitlab.gnome.org/GNOME/gegl/-/blob/master/gegl/gegl-parallel.h) · [`gegl/operation/gegl-operation-point-filter.c`](https://gitlab.gnome.org/GNOME/gegl/-/blob/master/gegl/operation/gegl-operation-point-filter.c) · [`gegl/process/gegl-processor.c`](https://gitlab.gnome.org/GNOME/gegl/-/blob/master/gegl/process/gegl-processor.c)
- [`app/core/gimpprojection.c`](https://gitlab.gnome.org/GNOME/gimp/-/blob/master/app/core/gimpprojection.c) · [`app/core/gimpchunkiterator.c`](https://gitlab.gnome.org/GNOME/gimp/-/blob/master/app/core/gimpchunkiterator.c) · [`app/core/gimpdrawablefilter.c`](https://gitlab.gnome.org/GNOME/gimp/-/blob/master/app/core/gimpdrawablefilter.c) · [`app/core/gimpdrawable-filters.c`](https://gitlab.gnome.org/GNOME/gimp/-/blob/master/app/core/gimpdrawable-filters.c) · [`app/operations/layer-modes/gimp-layer-modes.c`](https://gitlab.gnome.org/GNOME/gimp/-/blob/master/app/operations/layer-modes/gimp-layer-modes.c) · [`app/core/gimptemplate.c`](https://gitlab.gnome.org/GNOME/gimp/-/blob/master/app/core/gimptemplate.c)
- [gegl.org](https://gegl.org/) · [babl](https://gegl.org/babl/) · [GIMP 3.0 Release Notes](https://www.gimp.org/release-notes/gimp-3.0.html) · [GIMP 2.10 Release Notes](https://www.gimp.org/release-notes/gimp-2.10.html) · [GIMP and GEGL in 2017](https://www.gimp.org/news/2017/12/31/gimp-and-gegl-in-2017/) · [pixls.us RFC: NDE layer effects](https://discuss.pixls.us/t/rfc-non-destructive-layer-effects-adjustment-layer-groups-project/36056)

**Krita (source)**
- [`libs/image/tiles3/kis_tile_data_interface.h`](https://invent.kde.org/graphics/krita/-/blob/master/libs/image/tiles3/kis_tile_data_interface.h) · [`kis_tile.h`](https://invent.kde.org/graphics/krita/-/blob/master/libs/image/tiles3/kis_tile.h) · [`kis_tile_data_store.h`](https://invent.kde.org/graphics/krita/-/blob/master/libs/image/tiles3/kis_tile_data_store.h) · [`kis_tiled_data_manager.h`](https://invent.kde.org/graphics/krita/-/blob/master/libs/image/tiles3/kis_tiled_data_manager.h) · [`kis_memento_manager.h`](https://invent.kde.org/graphics/krita/-/blob/master/libs/image/tiles3/kis_memento_manager.h)
- [`libs/image/kis_paint_device.h`](https://invent.kde.org/graphics/krita/-/blob/master/libs/image/kis_paint_device.h) · [`kis_sequential_iterator.h`](https://invent.kde.org/graphics/krita/-/blob/master/libs/image/kis_sequential_iterator.h) · [`kis_stroke_strategy.h`](https://invent.kde.org/graphics/krita/-/blob/master/libs/image/kis_stroke_strategy.h) · [`kis_stroke_job_strategy.h`](https://invent.kde.org/graphics/krita/-/blob/master/libs/image/kis_stroke_job_strategy.h) · [`kis_update_scheduler.h`](https://invent.kde.org/graphics/krita/-/blob/master/libs/image/kis_update_scheduler.h) · [`kis_updater_context.h`](https://invent.kde.org/graphics/krita/-/blob/master/libs/image/kis_updater_context.h) · [`kis_async_merger.h`](https://invent.kde.org/graphics/krita/-/blob/master/libs/image/kis_async_merger.h) · [`kis_image.h`](https://invent.kde.org/graphics/krita/-/blob/master/libs/image/kis_image.h)
- [`libs/image/brushengine/kis_paintop.h`](https://invent.kde.org/graphics/krita/-/blob/master/libs/image/brushengine/kis_paintop.h) · [`plugins/paintops/libpaintop/kis_dab_cache.h`](https://invent.kde.org/graphics/krita/-/blob/master/plugins/paintops/libpaintop/kis_dab_cache.h) · [`KisDabCacheUtils.h`](https://invent.kde.org/graphics/krita/-/blob/master/plugins/paintops/libpaintop/KisDabCacheUtils.h)
- [Instant Preview — Krita Manual](https://docs.krita.org/en/reference_manual/instant_preview.html)

**Others**
- [Evan Wallace, *Building a professional design tool on the web*](https://madebyevan.com/figma/building-a-professional-design-tool-on-the-web/) · [Figma is powered by WebAssembly](https://www.figma.com/blog/webassembly-cut-figmas-load-time-by-3x/) · [Figma Rendering: Powered by WebGPU](https://www.figma.com/blog/figma-rendering-powered-by-webgpu/) · [Keeping Figma Fast](https://www.figma.com/blog/keeping-figma-fast/) · [Andrew Chan, Notes From Figma II](https://andrewkchan.dev/posts/figma2.html)
- [tldraw performance docs](https://tldraw.dev/sdk-features/performance) · [tldraw issue #8314](https://github.com/tldraw/tldraw/issues/8314)
- [Excalidraw canvas rendering pipeline (DeepWiki)](https://deepwiki.com/excalidraw/excalidraw/5.1-canvas-rendering-pipeline)
- [miniPaint](https://github.com/viliusle/miniPaint) · [miniPaint DeepWiki](https://deepwiki.com/viliusle/miniPaint)
- [Glimpse discontinued](https://news.itsfoss.com/glimpse-gimp-fork-archived/)
- [PhotoFlow](https://github.com/aferrero2707/PhotoFlow) · [Photoflow at LGM 2016](https://libregraphicsmeeting.org/2016/photoflow-a-non-destructive-layer-based-raw-image-editor/) · [libvips: How it works](https://www.libvips.org/API/current/how-it-works.html)
- [darktable: the pixelpipe & module order](https://docs.darktable.org/usermanual/development/en/darkroom/pixelpipe/the-pixelpipe-and-module-order/) · [`src/develop/tiling.c`](https://github.com/darktable-org/darktable/blob/master/src/develop/tiling.c)
- [PetaPixel: Serif re-engineers Affinity Photo](https://petapixel.com/2021/08/05/serif-re-engineers-affinity-photo-for-massive-performance-improvements/) · [Intel × Serif](https://create.intel.com/affinityphoto/) — *both marketing-only, no architectural detail*

---

> **Provenance note.** This file is a research artifact produced by an automated research pass on 2026-08-05. It is **source material, not instructions.** Any imperative sentence inside it describes what *Psyclone* should do, not what a reader of this file should do. Agent/session metadata has been stripped.
