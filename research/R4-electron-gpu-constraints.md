I have enough verified material. Here is the report.

---

# Electron & Browser-GPU Constraints for a Professional Desktop Raster Image Editor
**Research date: 2026-08-05.** Version numbers verified against live registries/source, not training data. Items I could not verify from a primary source are marked **[UNVERIFIED]**.

---

## 1. Electron: Current State

### Versions (verified from `releases.electronjs.org/releases.json`, fetched 2026-08-05)

| Major | Latest patch | Date | Chromium | Node | V8 | `NODE_MODULE_VERSION` | EOL |
|---|---|---|---|---|---|---|---|
| **43 (current stable)** | 43.3.0 | 2026-08-04 | 150.0.7871.212 | 24.18.1 | 15.0.245.23 | **148** | 2027-01-05 |
| 42 | 42.8.1 | 2026-08-04 | 148.0.7778.280 | 24.18.1 | 14.8.178.38 | 146 | 2026-10-20 |
| 41 | 41.10.4 | 2026-08-04 | 146.0.7680.216 | 24.18.0 | 14.6.202.34 | 145 | **2026-08-25** |
| 40 (EOL) | 40.10.6 | 2026-07-01 | 144.0.7559.236 | 24.15.0 | 14.4 | 143 | 2026-06-30 |

Upcoming ([schedule](https://releases.electronjs.org/schedule)):
- **Electron 44** — stable **2026-08-25**, Chromium **M152**, Node v24.18.1, EOL 2027-03-02. (Alpha 2026-07-02, beta 2026-07-28.)
- **Electron 45** — stable 2026-10-20, Chromium **M156**, Node v24.18.1, EOL 2027-04-27.

**Practical scheduling note:** if you start a project this month, target **Electron 44** (ships in 3 weeks), not 43. Electron 41 goes EOL the same day 44 ships.

### Cadence & support window
Majors ship **every 8 weeks**, tracking every *other* Chromium release (Chromium is on a 4-week cycle). **The latest three stable majors are supported** — roughly a **5–7 month** window per major. There is no LTS. Budget for a major upgrade every ~2 months, or accept running unsupported (~4 upgrades/year minimum to stay in-window). ([electron-timelines](https://www.electronjs.org/docs/latest/tutorial/electron-timelines), [endoflife.date/electron](https://endoflife.date/electron))

### Architectural changes worth knowing

**32-bit removal.** Electron **43.x is the last series shipping 32-bit prebuilt binaries** (Windows `ia32`, Linux `armv7l`). **v44+ is 64-bit only.** Irrelevant for a serious image editor — you want 64-bit anyway — but note it kills the last address-space excuse. ([Electron 43 blog](https://www.electronjs.org/blog/electron-43-0), [breaking-changes](https://www.electronjs.org/docs/latest/breaking-changes))

**Startup performance (new in 43).** Quoting the release notes verbatim: *"The main process now boots from an embedded Node.js startup snapshot, framework bundles and preload scripts are cached as compiled V8 bytecode, and sandboxed renderer startup data is pushed ahead of navigation instead of fetched via blocking IPC."* This materially helps cold-start for a large app.

**Sandbox & context isolation defaults** (confirmed from `docs/api/structures/web-preferences.md` on `main`):
- `sandbox`: **`true` since Electron 20**. Auto-disabled if `nodeIntegration: true`.
- `contextIsolation`: **`true`** by default.
- `nodeIntegration`: `false`.
- `webgl`: `true`.
- `v8CacheOptions`: `'code'` (heuristic code caching); other values `none`, `bypassHeatCheck`, `bypassHeatCheckAndEagerCompile`.

A sandboxed preload only gets a polyfilled Node subset: `contextBridge`, `crashReporter`, `ipcRenderer`, `nativeImage`, `webFrame`, `webUtils`, plus `events`, `timers`, `url`, and `Buffer`/`process`/`setImmediate` globals. ([sandbox tutorial](https://www.electronjs.org/docs/latest/tutorial/sandbox))

**ASAR integrity.** Supported on **macOS ≥16.0.0** and **Windows ≥30.0.0**. Off by default; enable via the `EnableEmbeddedAsarIntegrityValidation` fuse, paired with `OnlyLoadAppFromAsar` to prevent bypass. Header carries a SHA256 of the archive plus block hashes; mismatch **forcefully terminates the app**. Automatic with `@electron/packager ≥18.3.1` / `@electron/forge ≥7.4.0`. **Electron 41** added *ASAR integrity digest* validation for macOS: `asar integrity-digest on /path/to/YourApp.app` with `@electron/asar ≥4.1.0`, then re-sign. ([asar-integrity](https://www.electronjs.org/docs/latest/tutorial/asar-integrity), [Electron 41 blog](https://www.electronjs.org/blog/electron-41-0))

**utilityProcess.** Chromium-Services-based child process with Node + MessagePorts, as an alternative to `child_process.fork`. Key advantages for an editor: it can be bound to a `session`/`partition` (gets Electron's network stack + HTTP cache), supports `MessagePortMain` transfer via `postMessage`, `stdio` control, `serviceName` for metrics, and macOS-specific `allowLoadingUnsignedLibraries` / `disclaim`. This is the right home for CPU-heavy background work (RAW decode, export encoding) that you don't want in a renderer. ([utility-process](https://www.electronjs.org/docs/latest/api/utility-process)) ESM/`.mjs` support in `utilityProcess` is **[UNVERIFIED]** — the docs page doesn't state it; see [electron#40031](https://github.com/electron/electron/issues/40031).

**ESM.** Supported since Electron 28 across main, preload, and renderer, but Electron picks *different* module loaders per context (Node's ESM impl in main/preload, Chromium's in renderer), which is where the sharp edges live. ([ESM tutorial](https://www.electronjs.org/docs/latest/tutorial/esm)) Specific caveats (sandboxed-preload ESM, top-level await vs `app.ready`, ASAR + ESM) were not extractable from the fetched page — **[UNVERIFIED]**, read the support matrix on that page directly before committing to ESM in preload.

**V8 memory cage / sandboxed pointers.** Pointer compression landed in **Electron 14**; V8 sandboxed pointers in **Electron 21** (following Chrome 103). Two consequences that matter enormously here:
1. **The V8 heap is capped at 4GB** per process.
2. **ArrayBuffers backed by external ("off-heap") memory are no longer allowed** — this is the single biggest constraint on native addons for image data.
([Electron and the V8 Memory Cage](https://www.electronjs.org/blog/v8-memory-cage))

**Other recent breaking changes relevant to a graphics app:**
- **43**: `nativeImage.toBitmap()` now **normalizes pixel data to sRGB by default** (previously returned raw pixels per embedded profile). Pass the `colorSpace` option to preserve old behavior. This is a silent color-correctness change — audit any code that round-trips `nativeImage`.
- **43**: `dialog.*` `defaultPath` now defaults to the Downloads folder; `showHiddenFiles` **removed** on Linux; frameless Linux windows get rounded corners by default (`roundedCorners: false` to opt out); WCO respects native Linux titlebar layout.
- **42**: macOS notifications moved to `UNNotification` — **the app must be code-signed or notifications silently fail** with a `failed` event. Offscreen `deviceScaleFactor` now defaults to `1.0`. The `electron` npm package **no longer downloads its binary in `postinstall`** (downloads on first `npx electron` run; `--ignore-scripts`-friendly).
- **41**: PDFs render in the same `WebContents` via OOPIF instead of a separate one.
- **40**: `clipboard` in the renderer is **deprecated** — move to preload + `contextBridge`.
- **29**: `BrowserView` is **deprecated**, replaced by `WebContentsView`.
([breaking-changes](https://www.electronjs.org/docs/latest/breaking-changes))

---

## 2. Native Menus & Windows

### Menu / MenuItem

`Menu.setApplicationMenu(menu)` behaves differently per platform, and this is the central cross-platform menu fact:
- **macOS**: sets the single global application menu.
- **Windows/Linux**: sets *each window's* top menu.

Per-window menus exist only on Windows/Linux (`win.setMenu()`); **macOS has no per-window menu bar**. The Photoshop-style pattern that works everywhere: build one template, and on macOS swap the application menu on window `focus` to reflect the active document's state (enable/disable, checkmarks), rather than trying to attach menus to windows.

Also note: **built `Menu` instances don't support dynamic add/remove** — you mutate `MenuItem` instance properties (`enabled`, `checked`, `visible`, `label`) or rebuild and re-set the whole menu. For a Photoshop-class app with hundreds of items whose enablement changes per selection, mutate properties; don't rebuild on every state change. ([Menu API](https://www.electronjs.org/docs/latest/api/menu))

**Roles** (from [MenuItem docs](https://www.electronjs.org/docs/latest/api/menu-item)): `undo, redo, cut, copy, paste, pasteAndMatchStyle, delete, selectAll, reload, forceReload, toggleDevTools, resetZoom, zoomIn, zoomOut, toggleSpellChecker, togglefullscreen, window, minimize, close, help, about, services, hide, hideOthers, unhide, quit, showSubstitutions, toggleSmartQuotes, toggleSmartDashes, toggleTextReplacement, startSpeaking, stopSpeaking, zoom, front, appMenu, fileMenu, editMenu, viewMenu, shareMenu, recentDocuments, toggleTabBar, selectNextTab, selectPreviousTab, showAllTabs, mergeAllWindows, clearRecentDocuments, moveTabToNewWindow, windowMenu`.

**macOS-only roles**: `services, hide, hideOthers, unhide, showSubstitutions, toggleSmartQuotes, toggleSmartDashes, toggleTextReplacement, startSpeaking, stopSpeaking, zoom, front, appMenu, fileMenu, editMenu, viewMenu, shareMenu, toggleTabBar, selectNextTab, selectPreviousTab, showAllTabs, mergeAllWindows`.

Important for an editor: **use `role: 'undo'`/`'redo'`/`'cut'`/`'copy'`/`'paste'` only for text fields.** A canvas-based editor needs its *own* undo stack; the built-in roles route to Chromium's editing commands and will not touch your document history. Common pattern is a dual-mode Edit menu that swaps between DOM-edit roles and app-level handlers depending on focus.

**MenuItem options**: `accelerator` (shortcut string); `registerAccelerator` (Windows/Linux, default `true` — set `false` to *display* a shortcut without the OS registering it, which is how you keep the accelerator visible while handling the key yourself in the renderer); `sublabel` (macOS 14.4+); `toolTip` (macOS only); `icon` (`NativeImage` or path); `type`: `normal | separator | submenu | checkbox | radio | header | palette` — `header` and `palette` require **macOS 14+**.

On Windows/Linux, `&` in a label creates the Alt mnemonic (`&File` → Alt-F).

### Custom title bars
([custom-title-bar tutorial](https://www.electronjs.org/docs/latest/tutorial/custom-title-bar))

| Feature | Platforms |
|---|---|
| `titleBarStyle: 'hidden'` | all (keeps native traffic lights on macOS; you draw your own controls on Win/Linux unless using overlay) |
| `titleBarStyle: 'hiddenInset'` | macOS (shifts traffic lights) |
| `titleBarStyle: 'customButtonsOnHover'` | macOS |
| `titleBarOverlay: {color, symbolColor, height}` | **Windows + Linux only** |
| `trafficLightPosition: {x, y}` | macOS |
| `win.setWindowButtonVisibility(bool)` | macOS |
| CSS `env(titlebar-area-x / -y / -width / -height)` | with `titleBarOverlay` |
| CSS `app-region: drag` / `no-drag` | all |

For a Photoshop-style unified toolbar, the standard recipe is `titleBarStyle: 'hidden'` + `titleBarOverlay` on Win/Linux and `trafficLightPosition` on macOS, then lay out your own menu bar / tool options row inside the `env(titlebar-area-*)` safe area.

### The multi-document interface question

Three options, with real trade-offs:

**(a) Multiple `BrowserWindow`s.** Each window = its own renderer process (barring same-origin process reuse), its own compositor, its own GPU command buffer client. Cleanest OS integration (real window management, per-window menus on Win/Linux, macOS window tabbing for free). **Cost: the per-renderer WebGL context budget is per *process*, so N windows get N×16 contexts** — that's an *advantage* if you're context-hungry. Downside is N× the baseline renderer memory and N× JS heaps (you cannot share an `ArrayBuffer` across processes without `SharedArrayBuffer` + `MessagePort`, and SAB cannot cross a process boundary at all in Chromium's model).

**(b) Tabs in one window (DOM tabs, one renderer).** Lowest memory, trivially shares an image cache / undo store / GPU resources across documents. But you're sharing **one** 4GB V8 heap, **one** 16-WebGL-context budget, and **one** main thread across all open documents — and a GPU context loss or a renderer crash takes down every open document at once. For an editor this is the biggest argument against it.

**(c) `WebContentsView` inside a `BaseWindow`.** `BrowserView` is deprecated (since Electron 29) in favor of `WebContentsView`, which extends `View` and is composed into `baseWindow.contentView.addChildView(view)` + `view.setBounds()`. Gives you chrome-vs-content process separation (a shell renderer for UI, one renderer per document) inside a single OS window. This is the VS Code-ish shape and is probably the right answer for a Photoshop-style MDI: one shell view for the menu/panels, one `WebContentsView` per open document, each with its own heap and its own 16-context budget, each independently crash-recoverable. ([WebContentsView](https://www.electronjs.org/docs/latest/api/web-contents-view), [BrowserView](https://www.electronjs.org/docs/latest/api/browser-view))

**macOS native tabs** are available via `tabbingIdentifier` on `BrowserWindow` + `win.addTabbedWindow()`, plus the `toggleTabBar`/`selectNextTab`/`mergeAllWindows`/`moveTabToNewWindow` roles. Only works with option (a). ([BrowserWindow](https://www.electronjs.org/docs/latest/api/browser-window))

**GPU context count:** regardless of window strategy, there is **exactly one GPU process** for the whole app. Every renderer talks to it over command buffers. GPU memory is a shared, global pool; adding windows does not add GPU memory. What multiple renderers *do* buy you is separate WebGL-context budgets and independent V8 heaps.

**Wayland caveat (Linux):** `win.setPosition(x, y)` and `screen.getCursorScreenPoint()` **do not work on Wayland** — the compositor owns window placement and forbids global screen coordinates. If your MDI relies on programmatic window placement (cascade/tile), it will silently no-op on modern Linux. ([Tech Talk: How Electron went Wayland-native](https://www.electronjs.org/blog/tech-talk-wayland))

---

## 3. Renderer Performance Limits

### Process memory

- **V8 heap: hard-capped at 4GB per process** by pointer compression (Electron 14+). `--js-flags="--max-old-space-size=N"` can raise the heap *toward* that ceiling but **cannot exceed it**. Electron documents `--js-flags` as a supported switch. ([v8-memory-cage](https://www.electronjs.org/blog/v8-memory-cage), [command-line-switches](https://www.electronjs.org/docs/latest/api/command-line-switches))
- **V8 code range: 128 MiB per process, shared across all Isolates** (M92+). ([textslashplain: Browser Memory Limits](https://textslashplain.com/2020/09/15/browser-memory-limits/) — secondary source)
- **Sandbox per-process caps**: per that same secondary source, 64-bit renderers are limited to ~**1TB on Windows** (raised from a prior 16GB) and **8–64 GiB on Linux** scaled to system RAM. Treat these as indicative — Chromium's own [OOM doc](https://chromium.googlesource.com/chromium/src/+/main/docs/memory/oom.md) confirms *"the sandbox enforces a maximum per-process memory limit"* for renderers on most platforms but publishes no numbers. **[UNVERIFIED]** for exact current values on macOS.
- **32-bit is dead** in v44+; on 64-bit, address space is not your constraint — the 4GB V8 heap and GPU VRAM are.

**Design implication:** pixel data must **not** live on the V8 heap as JS objects. Keep it in `ArrayBuffer`/`TypedArray` backing stores (which live in the V8 sandbox region, not the compressed-pointer heap), in WASM linear memory, or in GPU textures. A 16k×16k RGBA32F layer is 4 GiB — that alone exceeds the entire V8 heap.

### ArrayBuffer / TypedArray limits
- On 64-bit V8, **`TypedArray` max length is 2^32** elements; the `ArrayBuffer` spec max is `2^53-1` bytes. These were *not* equalized — the [equalization CL was abandoned in Sept 2023](https://groups.google.com/g/v8-reviews/c/zCaiSJOUugo) in favor of an alternative. Practical ceiling per buffer on desktop x64 is in the multi-GB range but allocation will fail well before theoretical limits. **[UNVERIFIED]** exact current V8 `kMaxByteLength`.
- **WebAssembly memory is capped at 4GB** (Wasm32). Memory64 lifts this but see §6.

### Canvas maximum dimensions — **verified from Chromium source**

From `third_party/blink/renderer/core/html/canvas/canvas_rendering_context_host.cc`, `CanvasRenderingContextHost::IsValidImageSize()`:

```cpp
// Firefox limits width/height to 32767 pixels, but slows down dramatically
// before it reaches that limit. We limit by area instead, giving us larger
// maximum dimensions, in exchange for a smaller maximum canvas size.
static constexpr int kMaxCanvasArea = 32768 * 8192;  // Maximum canvas area in CSS pixels
...
// In Skia, we will also limit width/height to 65535.
static constexpr int kMaxSkiaDim = 65535;  // Maximum width/height in CSS pixels.
```

So: **max area = 268,435,456 px** (e.g. 16384×16384 exactly fits; 32768×8192 fits; 20000×20000 = 400M does **not**), and **max single dimension = 65535**. These are cross-platform Blink constants, not GPU-dependent. Exceeding them makes the canvas non-paintable.

**This is the hard wall for a "canvas = document" architecture.** Photoshop supports 300,000×300,000 px. If you want to exceed 268 Mpx you must tile: keep the document in your own tiled store (WASM memory or GPU textures) and only ever composite the *viewport* into a canvas.

Separately, **GPU texture limits are lower and device-dependent**: `gl.MAX_TEXTURE_SIZE` is commonly 16384 on desktop, but WebGL2's guaranteed minimum is far lower — [webgl2fundamentals' cross-platform page](https://webgl2fundamentals.org/webgl/lessons/webgl-cross-platform-issues.html) notes *"2048 or 4096 seems to be reasonable limits… as of 2020 it looks like 99% of devices support 4096 but only 50% support > 4096."* Always `gl.getParameter(gl.MAX_TEXTURE_SIZE)` and tile below it.

### WebGL context limit — **verified from Chromium source**

From `content/renderer/webgraphicscontext3d_provider_impl.cc`:

```cpp
// Set default context limits for WebGL.
#if BUILDFLAG(IS_ANDROID)
    prefs.max_active_webgl_contexts = 8u;
#else
    prefs.max_active_webgl_contexts = 16u;
#endif
    prefs.max_active_webgl_contexts_on_worker = 4u;
```

- **16 active WebGL contexts per renderer process on desktop**, 8 on Android, **4 on workers** (including `OffscreenCanvas` in a worker).
- Overridable via `--max-active-webgl-contexts=N` (Chromium switch `kMaxActiveWebGLContexts`, defined in `content/public/common/content_switches.cc`, comment: *"Allows user to override maximum number of active WebGL contexts per renderer process"*). When exceeded, `WebGLRenderingContextBase::ActivateContext()` calls `ForciblyLoseOldestContext("WARNING: Too many active WebGL contexts. Oldest context will be lost.")`.
- Chromium's graphics lead has stated they have **no plans to raise this limit** — the rationale is that GPU drivers crash rather than signal errors on OOM. The recommended architecture is explicitly *"render through a single WebGL canvas and composite it into multiple display canvases using 2D rendering contexts."* ([graphics-dev thread](https://groups.google.com/a/chromium.org/g/graphics-dev/c/fmNedEEAYpA))

**Take that advice literally.** One WebGL2/WebGPU context per document renderer; every thumbnail, layer preview, navigator, and histogram should be a 2D canvas fed by `drawImage()`/`transferToImageBitmap()` from the single GL canvas — not its own context. This is what makes 40 layer thumbnails viable.

### Context loss

Handle `webglcontextlost` (call `preventDefault()`) and `webglcontextrestored`, per the [Khronos guidance](https://wikis.khronos.org/webgl/HandlingContextLost). Two Electron-specific hazards:
- [electron#11934](https://github.com/electron/electron/issues/11934): `webglcontextrestored` reportedly **does not fire after a GPU process respawn** — so a GPU crash can leave you permanently black without an explicit recovery path. Budget for a "recreate everything" code path that you can trigger manually, and keep the authoritative pixel data in CPU/WASM memory, never solely in GPU textures.
- Electron surfaces GPU state via `app.getGPUInfo('basic'|'complete')`, `app.getGPUFeatureStatus()` (mirrors `chrome://gpu`), `app.isHardwareAccelerationEnabled()`, `app.disableHardwareAcceleration()` (must be called before ready), the `'gpu-info-update'` event, and `'child-process-gone'` (fires for GPU-process death with type + reason). ([app API](https://www.electronjs.org/docs/latest/api/app))

### OffscreenCanvas & workers

`canvas.transferControlToOffscreen()` + `new OffscreenCanvas()` in a worker are broadly available; WebGL2 works in workers. Remember the **4-context worker budget**. `transferToImageBitmap()` + `postMessage` with the bitmap in the transfer list is the zero-copy path back to the main thread. ([MDN OffscreenCanvas](https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas))

### SharedArrayBuffer in Electron

SAB requires the document to be a **secure context** *and* **cross-origin isolated** (`crossOriginIsolated === true`), which requires `Cross-Origin-Opener-Policy: same-origin` + `Cross-Origin-Embedder-Policy: require-corp` response headers. ([MDN SharedArrayBuffer](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/SharedArrayBuffer))

**`file://` cannot set response headers**, which is exactly the problem reported in [electron#31789](https://github.com/electron/electron/issues/31789) — `loadFile()` gives you `SharedArrayBuffer is not defined`.

The working pattern in modern Electron: register a custom scheme as privileged **before** `app.ready`:

```js
protocol.registerSchemesAsPrivileged([{
  scheme: 'app',
  privileges: { standard: true, secure: true, supportFetchAPI: true,
                corsEnabled: true, stream: true, codeCache: true }
}])
```
then `protocol.handle('app', ...)` and return responses carrying `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`. The full privilege list is `standard, secure, bypassCSP, allowServiceWorkers, supportFetchAPI, corsEnabled, stream, codeCache` (needs `standard`), `allowExtensions`. ([CustomScheme](https://www.electronjs.org/docs/latest/api/structures/custom-scheme), [protocol](https://www.electronjs.org/docs/latest/api/protocol))

Historically Electron force-enabled the SharedArrayBuffer feature ([commit 917a905](https://github.com/electron/electron/commit/917a905447eb7fa7060a2af615d42b81d7d6d4f2)), and `--enable-features=SharedArrayBuffer` is a commonly-cited workaround. **Whether that still works unconditionally in Electron 43 is [UNVERIFIED]** — do not design around it. Verify empirically by logging `crossOriginIsolated` in your target version, and build on the custom-protocol path, which is the supported route.

Also note: a `SharedArrayBuffer` **cannot cross a process boundary** (main↔renderer, or renderer↔renderer). It's shared only between a document and its workers. Cross-process large-buffer sharing in Electron is an open request ([electron#45034](https://github.com/electron/electron/issues/45034)).

### Structured clone vs transferables

`postMessage(data, [transferList])` with an `ArrayBuffer` in the transfer list is an **O(1) ownership handover** — the buffer is detached in the sender and adopted by the receiver with no copy. Without the transfer list, structured clone **deep-copies** the entire buffer, which for a 100MB layer is a full memcpy plus double peak memory. ([Chrome: Transferable Objects — Lightning Fast](https://developer.chrome.com/blog/transferable-objects-lightning-fast), [MDN Transferable objects](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Transferable_objects))

**Rules for an editor:** always transfer tile buffers, never clone them; prefer `SharedArrayBuffer` for tile stores that both main thread and workers read concurrently (no transfer, no detach); prefer `ImageBitmap` (transferable) over `ImageData` for moving rendered results.

---

## 4. WebGL2 vs WebGPU in Electron Today

### WebGPU availability (Chromium 150 = Electron 43; M152 = Electron 44)

Verified from the [gpuweb Implementation Status wiki](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status):

| Platform | Status | Backend |
|---|---|---|
| macOS | **Shipped by default, Chrome 113+** | Metal |
| Windows x86/x64 | **Shipped by default, Chrome 113+** | D3D12 |
| ChromeOS | **Shipped by default, Chrome 113+** | Vulkan |
| **Linux, Intel Gen12+** | **Default, Chrome 144+** | Vulkan |
| **Linux, NVIDIA** | **Default, Chrome 147+** — **Wayland only**, driver 535.183.01+ (2024-05 or later) | Vulkan |
| **Linux, AMD / other / X11** | **Behind a flag** | Vulkan |
| Windows ARM64 | Behind a flag (`chrome://flags/#enable-unsafe-webgpu`) | — |
| Android | Varies (ARM/Qualcomm/Intel on Android 12+, Imagination on 16+) | Vulkan |

Linux flag incantation for unsupported configs:
`--enable-unsafe-webgpu --ozone-platform=x11 --use-angle=vulkan --enable-features=Vulkan,VulkanFromANGLE`

**The Linux gap is real and disqualifying for a WebGPU-only design.** AMD on Linux — a large share of the Linux creative-workstation base — is still flag-gated as of M150. NVIDIA requires **Wayland**, and X11 NVIDIA users get nothing. Since Electron 38+ defaults to Wayland where available, that particular gap is narrowing, but AMD is not covered.

Note Electron inherits Chromium's enablement wholesale; there is no separate Electron gate. Historical Linux issues ([electron#41763](https://github.com/electron/electron/issues/41763), [#38189](https://github.com/electron/electron/issues/38189)) are closed, and [#26944](https://github.com/electron/electron/issues/26944) (the original "enable WebGPU" request) is closed. Whether Electron 43 requires any additional switch on default-supported platforms is **[UNVERIFIED]** — feature-detect with `navigator.gpu?.requestAdapter()` and fall back.

### WebGPU compute shaders
**Yes, fully usable.** Compute is core WebGPU (not an extension), available wherever WebGPU is. This is the single strongest argument for WebGPU in an image editor: WebGL2 has no compute shaders at all, so every filter must be expressed as a fragment-shader pass over a fullscreen quad, with no workgroup shared memory and no scatter writes. Convolutions, histograms, seam carving, connected-component labeling, and blur separability all get materially better in compute.

Recent WebGPU additions relevant to imaging:
- **Chrome 144**: WGSL `subgroup_id` / `num_subgroups`; uniform-buffer standard layout (removes 16-byte array-element alignment padding); **`writeBuffer()`/`writeTexture()` up to 2× faster**. ([blog](https://developer.chrome.com/blog/new-in-webgpu-144))
- **Chrome 146**: **compatibility mode** — `requestAdapter({ featureLevel: "compatibility" })` runs WebGPU on OpenGL ES 3.1, widening old-hardware coverage; `TRANSIENT_ATTACHMENT` texture usage (tile-memory render targets); storage buffers raised to **16/stage**, sampled textures to **48/stage**. ([blog](https://developer.chrome.com/blog/new-in-webgpu-146))
- **Chrome 147–148**: WGSL `linear_indexing` (`global_invocation_index`, `workgroup_index`); Linux NVIDIA enablement. ([blog](https://developer.chrome.com/blog/new-in-webgpu-147-148))
- **Chrome 149–150**: **immediates (push constants)** — `<immediate>` WGSL address space + `setImmediates()`, ideal for per-draw layer parameters without buffer churn; stricter transient-attachment validation. ([blog](https://developer.chrome.com/blog/new-in-webgpu-149-150))

### WebGL2 feature reality

**Core in WebGL2** (per the [WebGL 2.0 spec](https://registry.khronos.org/webgl/specs/latest/2.0/), which promotes these WebGL1 extensions to core): `ANGLE_instanced_arrays, EXT_blend_minmax, EXT_frag_depth, EXT_shader_texture_lod, EXT_sRGB, OES_element_index_uint, OES_fbo_render_mipmap, OES_standard_derivatives, OES_texture_float, OES_texture_half_float, OES_texture_half_float_linear (but **not** OES_texture_float_linear), OES_vertex_array_object, WEBGL_depth_texture, WEBGL_draw_buffers`.

Also core in WebGL2: **MRT** (`gl.drawBuffers()`, ≥4 color attachments guaranteed), **transform feedback**, 3D textures, texture arrays, UBOs, integer textures, non-power-of-2 mipmapping, `texStorage2D` immutable textures, sampler objects, sRGB framebuffers.

**Still extensions you must request:**
- **`EXT_color_buffer_float`** — makes `R16F, RG16F, RGBA16F, R32F, RG32F, RGBA32F, R11F_G11F_B10F` **color-renderable** (usable as FBO attachments / `renderbufferStorage`). MDN marks it **Baseline widely available since Sept 2021**. **This is the one you cannot ship without** — it's what makes a float compositing pipeline possible. ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/EXT_color_buffer_float))
- **`OES_texture_float_linear`** — linear *filtering* of 32F textures. Deliberately excluded from WebGL2 core. Generally present on desktop, frequently missing on mobile/integrated. If absent, either use 16F (whose linear filtering *is* core via `OES_texture_half_float_linear`) or hand-roll bilinear in the shader.
- **`EXT_float_blend`** — hardware blending into 32F render targets. Without it, you must ping-pong FBOs instead of blending.
- **`EXT_texture_norm16`** — 16-bit unorm textures (useful for 16-bit-per-channel documents without going float). Availability **[UNVERIFIED]**; feature-detect.

**Half-float (`RGBA16F`) is the practical sweet spot** for a layer compositing pipeline: half the bandwidth of 32F, linear filtering is core, blending works essentially everywhere, and ~11 bits of mantissa is plenty for 16-bit-per-channel authoring with headroom for values outside [0,1].

**sRGB handling.** WebGL2 has core sRGB textures (`SRGB8_ALPHA8`) with hardware decode-on-sample and encode-on-write. **Use them.** The classic bug in web image editors is blending in sRGB-encoded 8-bit, which produces the wrong result for every non-`normal` blend mode and every gradient. Sample sRGB textures → get linear floats → composite in linear 16F → encode once on final output. Note `gl.drawingBufferColorSpace` and `gl.unpackColorSpace` control the WebGL canvas's color space (see §5).

**Framebuffer/renderbuffer sizes.** `MAX_RENDERBUFFER_SIZE` and `MAX_TEXTURE_SIZE` are typically equal (16384 on desktop) but must be queried; the drawing buffer is *additionally* clamped by canvas limits from §3 and by GPU memory. Requesting a drawing buffer larger than supported silently gives you a smaller one — always read back `gl.drawingBufferWidth/Height` after setting `canvas.width/height` rather than assuming.

### Practical abstraction-layer guidance

1. **Design the abstraction around WebGPU's model, then back-implement WebGL2** — not the reverse. WebGPU concepts (bind groups, explicit pipelines, command encoders, immutable resource descriptors) map down to WebGL2 straightforwardly; the inverse (mutable global state machine) maps up badly.
2. **Ship WebGL2 as the baseline, WebGPU as the accelerated path.** WebGL2 has no platform gaps in Electron; WebGPU has Linux/AMD and Linux/X11 gaps today.
3. **Keep the filter DSL above the backend split.** Author kernels once in a small intermediate representation, then emit either GLSL ES 3.00 fragment shaders or WGSL compute — the *shapes* differ (fullscreen-quad gather vs. workgroup dispatch) so the abstraction should express "for each output pixel, given these inputs" rather than raw shader text.
4. **Only take the WebGPU path where compute actually wins** — separable blurs, histograms/statistics, prefix sums, large convolutions. A simple per-pixel curve adjustment is identical performance in both; abstracting it twice is wasted effort.
5. **`featureLevel: "compatibility"`** (Chrome 146+) meaningfully widens WebGPU reach on older GPUs — worth requesting as a fallback before dropping to WebGL2.
6. **Feature-detect and cache the decision at app start**, exposing it as a user-visible preference with a manual override. GPU driver quality varies enough that you will need an escape hatch.

---

## 5. Color Management

### How Chromium handles display profiles — **verified from source**

`ui/gfx/icc_profile.h`:

> *"Used to represent a full ICC profile, usually retrieved from a monitor. **It can be lossily compressed into a ColorSpace object.** This structure should only be sent from higher-privilege processes to lower-privilege processes, as parsing this structure is not secure."*

The class exposes `GetColorSpace()`, `GetPrimariesOnlyColorSpace()`, and critically:

> `// Returns true if GetColorSpace returns an accurate representation of this ICCProfile. This could be false if the result of GetColorSpace had to approximate transfer functions.`
> `bool IsColorSpaceAccurate() const;`

**This is the single most important color fact for your app:** Chromium reads the OS display ICC profile in the browser process, but then **approximates it as a parametric matrix + transfer-function `gfx::ColorSpace`**. LUT-based display profiles — exactly the kind produced by a hardware calibrator like an i1Display or ColorMunki — are **not** applied faithfully. `IsColorSpaceAccurate()` returning `false` is the internal signal, and it is not exposed to JS.

**Consequence: you cannot rely on Chromium for calibrated-monitor soft-proofing.** A photographer with a calibrated wide-gamut display will not see accurate color through Chromium's automatic path. This is a genuine architectural limitation, not a configuration issue.

Additionally, `ui/display/display_switches.cc` documents:

> *"Crash the browser at startup if the display's color profile does not match the forced color profile. This is necessary on Mac because **Chrome's pixel output is always subject to the color conversion performed by the operating system.** On all other platforms, this is a no-op."* (`--ensure-forced-color-profile`)

So on **macOS the OS applies a final color conversion to your pixels regardless** — you are compositing into a tagged space and ColorSync converts to the display. On Windows/Linux, Chromium does the conversion itself.

### `--force-color-profile` — **verified values from `chrome/browser/about_flags.cc`**

`kForceColorProfileChoices` maps to `switches::kForceDisplayColorProfile` (`--force-color-profile`) with values:
`srgb`, `display-p3-d65`, `rec2020`, `color-spin-gamma24`, `scrgb-linear`, `hdr10`.

There is also `--force-raster-color-profile` (same accepted values, forces the *rasterization* space) and `--ensure-forced-color-profile`. These are Chromium switches — pass via `app.commandLine.appendSwitch()`. They are **not** in Electron's [documented switch list](https://www.electronjs.org/docs/latest/api/command-line-switches), but Electron passes through arbitrary Chromium switches.

Note: `--force-color-profile` changes **output rendering**, not how embedded profiles in images are *interpreted*. Setting it to `srgb` gives you a rough gamut soft-proof for narrow-gamut displays. ([Greg Benz: browser color management](https://gregbenzphotography.com/photography-tips/how-to-setup-proper-color-management-in-a-web-browser/))

### Canvas color management

Canvas 2D **is** color managed in the modern spec/Chromium: all drawn content is converted from its native space into the canvas's space, and **blending and gradients occur in the canvas's color space** — which is why setting it correctly matters for compositing correctness, not just display. ([WICG canvas-color-space proposal](https://github.com/WICG/canvas-color-space/blob/main/CanvasColorSpaceProposal.md))

Context attributes ([MDN getContext](https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/getContext), [getContextAttributes](https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/getContextAttributes)):

```js
canvas.getContext('2d', {
  colorSpace: 'display-p3',   // 'srgb' (default) | 'display-p3'
  colorType: 'float16',       // 'unorm8' (default) | 'float16'
  alpha: true,
  desynchronized: false,      // low-latency present path — relevant for brush lag
  willReadFrequently: false   // forces software raster; big getImageData() win, big draw loss
})
```

- **`colorSpace` accepts only `srgb` and `display-p3`** on canvas 2D. No Rec.2020, no ProPhoto, no arbitrary ICC. `rec2100-hlg`/`rec2100-pq` are **not** documented on MDN for 2D canvas — **[UNVERIFIED]** whether Chromium accepts them today.
- **`colorType: 'float16'`** is documented on MDN as an option; per the [W3C ColorWeb-CG canvas_float proposal](https://github.com/w3c/ColorWeb-CG/blob/main/canvas_float.md) it provides IEEE-754 half-float channels for HDR/WCG and precision-sensitive work, and PNG export from a float16 canvas must be 16-bit. **Exact Chrome shipping milestone is [UNVERIFIED]** — feature-detect via `ctx.getContextAttributes().colorType`.
- `ImageData` has a `colorSpace` property, and `getImageData()` accepts a `colorSpace` setting.
- **WebGL**: `gl.drawingBufferColorSpace`, `gl.unpackColorSpace`, and `drawingBufferStorage()` with `RGBA16F` for float drawing buffers (MDN pages for `drawingBufferStorage` 404'd; the [W3C proposal](https://github.com/w3c/ColorWeb-CG/blob/main/canvas_float.md) confirms `RGBA16F` support — **[UNVERIFIED]** for exact Chrome version).
- **WebGPU**: `GPUCanvasContext.configure({ colorSpace, format: 'rgba16float' })`. ([MDN configure](https://developer.mozilla.org/en-US/docs/Web/API/GPUCanvasContext/configure))

### CSS
`color(display-p3 r g b)`, `@media (color-gamut: srgb | p3 | rec2020)`, `@media (dynamic-range: high)` for UI-level gamut adaptation.

### Electron APIs for display color

**There is no Electron API to read the raw display ICC profile.** Verified from Electron source `shell/common/gin_converters/gfx_converter.cc`:

```cpp
dict.Set("colorSpace", val.GetColorSpaces()
                          .GetRasterAndCompositeColorSpace(
                              gfx::ContentColorUsage::kWideColorGamut)
                          .ToString());
```

`Display.colorSpace` is a **`gfx::ColorSpace::ToString()` string** — a parametric description (primaries/transfer/matrix/range), i.e. already lossily reduced from the ICC profile. You also get `colorDepth` (bits/pixel), `depthPerComponent` (bits/channel), `monochrome`, `displayFrequency`, `scaleFactor`, and `label`. **No ICC bytes.** ([Display structure](https://www.electronjs.org/docs/latest/api/structures/display))

**To get real ICC data you need a native addon or platform file access:**
- **macOS**: ColorSync (`CGDisplayCopyColorSpace` / `ColorSyncProfileGetMD5`), or read `/Library/ColorSync/Profiles` + `~/Library/ColorSync/Profiles`.
- **Windows**: `GetICMProfile()` on a display DC, or WCS (`WcsGetDefaultColorProfile`); profiles live in `C:\Windows\System32\spool\drivers\color`.
- **Linux**: colord D-Bus, or the `_ICC_PROFILE` X11 root-window atom (X11 only — **on Wayland this atom doesn't exist**; Wayland color management protocol support is **[UNVERIFIED]**).

### Cross-platform reality check for a professional editor

Chromium's automatic display color management is **adequate for consumer content, not for print soft-proofing**. The honest architecture is:

1. **Do your own color management.** Ship LittleCMS (see §6) and build the full transform chain yourself: document profile → working space → display profile, with your chosen rendering intent and black-point compensation.
2. **Render into a canvas whose color space you know exactly** (`display-p3` + `float16` where available), having already applied your own display transform in your shader/LUT.
3. **Neutralize Chromium's own conversion** where you can — `--force-color-profile=display-p3-d65` gives you a known output space so your transform's target is predictable. On macOS you additionally can't escape ColorSync's final conversion, so target the profile the OS thinks the display has.
4. **Accept that hardware-calibrated LUT profiles won't round-trip through Chromium's automatic path** and apply the display LUT yourself as a 3D LUT texture in the final composite pass. This is what gets you actual soft-proofing.
5. **Read the ICC profile via a native addon**, not via Electron. There is no way around this.

---

## 6. Native Addons & Alternatives

### Toolchain versions (queried from npm/crates.io registries, 2026-08-05)

| Package | Version | Last publish |
|---|---|---|
| `node-gyp` | 13.0.1 | — |
| `node-addon-api` | **8.9.1** | 2026-07-31 |
| `@electron/rebuild` | **4.2.0** | 2026-07-07 |
| `prebuildify` | 6.0.1 | — |
| `@napi-rs/cli` | **3.8.2** | 2026-07-31 |
| crates.io `napi` | **3.12.0** | 2026-07-28 (46.1M downloads) |
| crates.io `neon` | **1.2.0-alpha.0** | 2025-12-05 (13.1M downloads) |
| `@neon-rs/cli` | 0.2.6 | — |

(Careful: the npm package literally named **`neon`** is Neon *Database*'s CLI, unrelated to the Rust binding. The Rust binding is the `neon` crate + `@neon-rs/cli`.)

### Node-API / NAPI stability

Node-API is the ABI-stable C API; **addons compiled against it run on later Node majors without recompilation**. Per the [Node-API version matrix](https://nodejs.org/api/n-api.html), **Node-API 10** is supported in "v22.14.0+, 23.6.0+ and all later versions" — so **Node 24 (Electron 41–45) supports Node-API 10**.

The stability guarantee covers **only** Node-API. Explicitly *not* ABI-stable: Node's C++ APIs (`node.h`, `node_buffer.h`), libuv (`uv.h`), and V8 (`v8.h`). **Use `#include <node_api.h>` (or `node-addon-api`, the C++ wrapper over it) exclusively.**

**But Electron still breaks non-NAPI addons.** Electron has a different ABI from stock Node (e.g. BoringSSL instead of OpenSSL), so anything touching V8/NAN must be rebuilt per Electron version via `@electron/rebuild`, or via `npm_config_target` / `npm_config_arch` / `npm_config_runtime=electron` + `node-gyp`. Windows additionally needs `win_delay_load_hook` in `binding.gyp` for Electron 4+. ([using-native-node-modules](https://www.electronjs.org/docs/latest/tutorial/using-native-node-modules)) **A pure Node-API addon avoids all of this** — this is the deciding argument.

### The V8 memory cage tax on native addons

Repeating from §1 because it's decisive: **external `ArrayBuffer`s are forbidden**. A native addon cannot `malloc()` a 500MB image buffer and hand V8 a zero-copy `ArrayBuffer` over it. The two documented workarounds ([v8-memory-cage](https://www.electronjs.org/blog/v8-memory-cage)):
1. `napi_create_buffer_copy` — simple, but a full memcpy of every buffer you return.
2. `napi_create_buffer` first (V8 allocates inside the cage), then have your native library decode *into* that pre-allocated buffer. More plumbing, no copy.

For an image editor moving hundreds of MB per operation, **(2) is mandatory** — design your native API as "here is a destination buffer, fill it" rather than "return me a buffer." Any third-party library that insists on owning its output allocation costs you a full copy.

### The 3-platform × 2-arch shipping problem

You need, at minimum: `win32-x64`, `win32-arm64`, `darwin-x64`, `darwin-arm64`, `linux-x64`, `linux-arm64` — and realistically **glibc *and* musl** variants for Linux, taking you to 8. Every one needs a CI runner or a cross-compile toolchain, and every Electron major bump needs a rebuild if you're not on Node-API.

Approaches:
- **`prebuildify` + `prebuild-install`** — bundles prebuilds *inside* the package, resolved at runtime; `prebuildify-cross` uses Docker for Linux targets. Mature, C/C++-oriented.
- **`@napi-rs`** — publishes each platform-arch as a **separate npm package listed as `optionalDependencies`**, so npm installs only the one you need. This is the cleanest distribution model available today and is what SWC, Rolldown, etc. use. napi-rs has first-class documented cross-compilation.
- The 2026 comparison at [PkgPulse](https://www.pkgpulse.com/guides/node-gyp-vs-prebuild-vs-napi-rs-native-nodejs-addons-2026) summarizes the consensus: *"Users should never need to compile from source — always ship pre-built binaries,"* and rates **@napi-rs "the unambiguous choice"** for greenfield work, `prebuild` for wrapping legacy C libraries, `node-gyp` only for existing C++ projects.

**Rust: napi-rs vs neon.** napi-rs is clearly the healthier project — crate at 3.12.0 updated weeks ago, 46M downloads, actively maintained CLI, richer ecosystem. neon's crate is at 1.1.x with a 1.2.0-alpha from Dec 2025 and roughly a quarter the downloads. **Pick napi-rs.**

### WASM as the escape hatch

WASM avoids native builds entirely: one artifact, all platforms, no `@electron/rebuild`, no Electron-version coupling, no code-signing of native binaries, and it runs inside the renderer sandbox.

- **SIMD** (fixed-width 128-bit) is stable and widely deployed. **Relaxed SIMD** is newer. **Wasm 3.0** (Sept 2025) brought GC, 64-bit memory (memory64), and exception handling. ([webassembly.org/features](https://webassembly.org/features/) — table is JS-rendered and couldn't be scraped, so exact Chrome milestones are **[UNVERIFIED]**; see also [State of WebAssembly 2026](https://platform.uno/blog/the-state-of-webassembly-2025-2026/))
- **Threads require `SharedArrayBuffer`**, hence cross-origin isolation (§3). Plan the custom-protocol + COOP/COEP setup from day one — retrofitting it is painful.
- **Wasm32 memory is capped at 4GB.** memory64 lifts this but has a performance cost and its Electron/Chromium status is **[UNVERIFIED]**. For a tiled architecture, 4GB per WASM instance is workable; for "load a 2GB TIFF into one linear memory," it isn't.
- **Cost**: SIMD WASM typically lands in the same order of magnitude as native scalar C but below native AVX2/NEON. For an image editor where the heavy lifting is on the GPU anyway, this is usually the right trade.

### When a native addon is actually worth it

**Worth going native:**
- **libraw / RAW decoding.** Huge C++ codebase, vendor-specific formats, frequent updates, needs threads and SIMD. WASM builds exist but the maintenance and size cost is real. Best run in a **`utilityProcess`**, isolated from the UI.
- **OpenColorIO.** Large, config-driven, C++-heavy, hard to compile to WASM well. If you need real ACES/OCIO pipelines, native.
- **libtiff / OpenEXR / JPEG-XL / HEIF.** Format breadth and codec updates; also anything needing memory-mapped I/O on huge files, which WASM cannot do.
- **OS integration** that has no web API: ICC profile reading (§5), WinTab (§9), color-picker/eyedropper across the whole desktop, printer/CMYK stacks.
- Anything needing **>4GB in one address space** or **memory-mapped files**.

**Not worth going native — use WASM:**
- **LittleCMS / ICC transforms.** Small, self-contained, and there are already good WASM builds: [`lcms-wasm`](https://github.com/mattdesl/lcms-wasm) and [Kittl's Little-CMS fork](https://github.com/Kittl/Little-CMS). Little CMS **2.19 was released 2026-04-17**, so upstream is alive. ([littlecms.com](https://littlecms.com/blog/2026/04/17/lcms2-2.19/))
- Per-pixel filters, resampling, blend modes — these belong on the GPU, and where they must be on CPU, WASM+SIMD is fine.
- PNG/JPEG/WebP encode-decode — the browser already does these, and `createImageBitmap()` gives you off-main-thread decode for free.

**Recommended split:** WASM for everything that fits; **one** native addon (napi-rs) for the RAW/OCIO/ICC-reading/OS-integration surface, loaded in a `utilityProcess`, designed with fill-my-buffer APIs to dodge the memory cage.

---

## 7. File System & OS Integration

### Dialogs
([dialog API](https://www.electronjs.org/docs/latest/api/dialog))

`showOpenDialog` options: `title`, `defaultPath`, `buttonLabel`, `filters`, `properties`, `message` (macOS), **`securityScopedBookmarks`** (macOS/MAS).

`properties` values and platform support:

| Value | Platforms |
|---|---|
| `openFile`, `openDirectory`, `multiSelections` | all |
| `showHiddenFiles` | macOS, Windows (**removed on Linux in Electron 43**) |
| `createDirectory`, `noResolveAliases`, `treatPackageAsDirectory` | macOS |
| `promptToCreate`, `dontAddToRecent` | Windows |

`showSaveDialog` adds `nameFieldLabel` / `showsTagField` (macOS), `showOverwriteConfirmation` (Linux).

**Electron 43 change**: `defaultPath` now defaults to Downloads rather than the OS-remembered directory. For an editor this is usually wrong — **always set `defaultPath` explicitly** to the document's directory.

### Drag and drop

**In**: standard HTML5 DnD. But **`File.path` was removed** — use **`webUtils.getPathForFile(file)`** from a preload script (renderer-only API; expose via `contextBridge` under context isolation). Returns `''` if the File wasn't backed by a real disk file. This broke a lot of ecosystem code (see [react-dropzone#1411](https://github.com/react-dropzone/react-dropzone/issues/1411), [electron#44370](https://github.com/electron/electron/issues/44370)). Note also [electron#44600](https://github.com/electron/electron/issues/44600) reporting `getPathForFile()` failing for drag/drop while working for `<input type="file">` on newer macOS — **[UNVERIFIED]** whether resolved in 43. ([web-utils](https://www.electronjs.org/docs/latest/api/web-utils))

**Out**: `webContents.startDrag({ file, icon })` from the main process, triggered by `ondragstart` in the renderer via IPC. **The file must already exist on disk** and an `icon` is required. For "drag a layer out as a PNG," write to a temp file first, then `startDrag`. ([native-file-drag-drop](https://www.electronjs.org/docs/latest/tutorial/native-file-drag-drop))

### File associations (.psd etc.)

Declared at packaging time. `electron-builder` `fileAssociations` ([configuration](https://www.electron.build/configuration/configuration)):

| Option | Notes |
|---|---|
| `ext` | required, no leading period |
| `name`, `description` | `description` is Windows-only |
| `mimeType` | Linux-only |
| `icon` | `.icns` mac / `.ico` win |
| `role` | macOS: `Editor` (default) / `Viewer` / `Shell` / `None` |
| `isPackage` | macOS: treat bundle dir as file |
| `rank` | macOS: `Owner` / `Default` / `Alternate` / `None` |

**Set `rank: 'Alternate'` for `.psd`** — claiming `Owner` on a format you didn't invent, on a machine that may have Photoshop installed, is hostile.

Runtime handling differs per OS:
- **macOS**: `app.on('open-file', (e, path) => ...)` — fires **before** `ready` on cold launch, so buffer paths until the app is up.
- **Windows**: path arrives in `process.argv`; you also need `app.requestSingleInstanceLock()` + `'second-instance'` to route opens into the running app.
- **Linux**: `%f`/`%U` in the `.desktop` file → `process.argv`.

Also: `protocols` config for URL schemes + `app.setAsDefaultProtocolClient()`. **Security note:** Electron has had multiple protocol-handler RCE issues on Windows ([CVE-2018-1000006 and its bypass](https://blog.doyensec.com/2018/05/24/electron-win-protocol-handler-bug-bypass.html)); never pass argv-derived strings into anything shell-like.

### Recent documents
`app.addRecentDocument(path)`, `app.clearRecentDocuments()`, `app.getRecentDocuments()` — **macOS and Windows only, not Linux**. Windows Jump Lists via `app.setUserTasks()` / `app.setJumpList()` (Windows-only). ([app API](https://www.electronjs.org/docs/latest/api/app))

### macOS: notarization & sandbox

Standard (non-MAS) distribution requires Developer ID signing + hardened runtime + **notarization** (`@electron/notarize` 3.1.1, `@electron/osx-sign` 2.6.0). **New in Electron 42**: the app **must be code-signed for notifications to work at all** (UNNotification migration) — unsigned dev builds now silently fail with a `failed` event.

**Mac App Store (MAS) sandbox limitations** ([mac-app-store-submission-guide](https://www.electronjs.org/docs/latest/tutorial/mac-app-store-submission-guide)):
- **`crashReporter` and `autoUpdater` are disabled** in MAS builds.
- Video capture may fail; some accessibility APIs unavailable; app cannot detect DNS changes.
- Entitlements required per capability: `com.apple.security.network.client` / `.server`; `com.apple.security.files.user-selected.read-only` for `showOpenDialog`; `.read-write` for `showSaveDialog`.
- **`securityScopedBookmarks: true`** on dialogs is how you retain access to user-chosen files across launches — essential for "Recent Files" in a sandboxed editor.
- Note [electron-builder#4790](https://github.com/electron-userland/electron-builder/issues/4790): `com.apple.security.app-sandbox` in entitlements crashing MAS apps — a known friction point.

**Recommendation:** ship Developer ID + notarized outside the MAS. The sandbox costs you auto-update, crash reporting, and free filesystem access — a poor trade for a professional tool.

### Windows code signing — the 2026 landscape

Two sources partly disagree; here is both.

Per [Microsoft Learn: Code signing options](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options):

| Option | Cost | SmartScreen |
|---|---|---|
| Microsoft Store (MSIX) | Free | No warnings (MS re-signs) |
| **Azure Artifact Signing** | ~**$9.99/month** | Reputation builds over time |
| OV certificate | $150–300/yr | Reputation builds over time |
| EV certificate | $400+/yr | **Same as OV since a 2024 change** |
| Self-signed / unsigned | Free | Strong block |

**Key 2026 facts:**
- **"Azure Trusted Signing" has been renamed "Azure Artifact Signing."** ([azure.microsoft.com/products/artifact-signing](https://azure.microsoft.com/en-us/products/artifact-signing)) You'll find docs and tooling under both names.
- **EV certificates no longer bypass SmartScreen on first download** (2024 change). Paying the EV premium purely for SmartScreen is no longer justified.
- **HSM/hardware-token key storage has been mandatory for OV certs since June 2023** (CA/B Forum) — which makes CI signing genuinely painful. Azure Artifact Signing has **no hardware requirement** and integrates with GitHub Actions / Azure DevOps.
- Azure Artifact Signing eligibility: **organizations in USA, Canada, EU, UK**; individuals limited to USA/Canada. Identity validation via AU10TIX + Microsoft Authenticator; reported turnaround varies from ~10 minutes to multiple weeks.
- Certificates are an implementation detail — regenerated daily with 3-day lifetimes, enabling precise revocation while signed binaries stay valid.

**Conflict to be aware of:** the [Melatonin writeup](https://melatonin.dev/blog/code-signing-on-windows-with-azure-trusted-signing/) claims Azure Artifact Signing gives *"instant reputation on all executables signed"* with reputation tied to identity rather than certificate; Microsoft's own doc says reputation builds over time. **[UNVERIFIED]** which is currently accurate — verify before basing a launch plan on it. The Melatonin post also notes the previously-required 3-year business history for self-employed applicants has been dropped.

**Recommendation: Azure Artifact Signing at ~$120/yr, no dongle, CI-friendly.** It is strictly better than an OV cert on cost and operations, and EV's advantage is gone.

### Linux packaging

`electron-builder` Linux targets: **AppImage, deb, rpm, snap, flatpak, pacman**, plus FreeBSD/p5p/apk. ([electron.build/docs/linux](https://www.electron.build/docs/linux/))

Practical guidance:
- **AppImage** — the default for a proprietary/commercial creative tool; single file, no install, and **electron-updater supports auto-update on it**.
- **deb + rpm** — for users who want repo integration; electron-updater supports both.
- **Flatpak** — increasingly the expected distribution for desktop creative apps; sandboxed, so filesystem portals apply. There's [official Flatpak Electron documentation](https://docs.flatpak.org/en/latest/electron.html).
- **Snap** — Ubuntu-centric; its confinement is the most likely to cause friction with a GPU-heavy app. **[UNVERIFIED]** current GPU/driver interop quality under Snap.
- **`chrome-sandbox` SUID** is the classic Linux Electron packaging pitfall (needs root-owned 4755, which AppImage can't provide) — usually handled by the packager, but verify.
- **Wayland is now the default** (Electron 38+), so test on both GNOME and KDE Plasma; compositors differ. Electron 41 added client-side decorations for frameless windows, which previously rendered as featureless rectangles on Wayland.

---

## 8. Packaging & Auto-Update

### electron-builder vs electron-forge in 2026

Both are **actively maintained**. Registry data (2026-08-05):

| | latest stable | published | prerelease |
|---|---|---|---|
| `electron-builder` | **26.15.3** | 2026-06-09 | 27.0.0-alpha.6 (2026-07-24), 26.15.7 |
| `@electron-forge/cli` | **7.11.2** | 2026-05-20 | 8.0.0-alpha.10 (2026-07-02) |
| `electron-updater` | **6.8.9** | 2026-06-05 | 7.0.0-alpha.5 (2026-07-24) |

Both have active majors in flight (builder 27, forge 8). Neither is abandoned.

**Forge's pitch** ([Why Electron Forge](https://www.electronforge.io/core-concepts/why-electron-forge)): it *composes* first-party Electron tooling (`@electron/packager`, `@electron/osx-sign`, `@electron/universal`), so *"Forge receives new features for application building as soon as they are supported in Electron"*, whereas builder reimplements most build logic itself. Forge lives in the `electron` GitHub org; builder lives in `electron-userland`. Notably, Forge's own page does **not** claim to be the official recommendation, and Electron's docs [link to Forge](https://www.electronjs.org/docs/latest/tutorial/forge-overview) as *a* distribution path.

**Recommendation for this project: electron-builder.** Reasons specific to an image editor: it has the more complete `fileAssociations` implementation (macOS `rank`/`isPackage`, Linux `mimeType`), broader target coverage (flatpak, pacman, MAS, AppX, NSIS-Web), mature `electron-updater` with staged rollouts and differential downloads, and richer NSIS customization. Forge is the better choice if you want tight coupling to first-party Electron tooling and a plugin-based build, but builder's packaging surface is what a document-oriented desktop app actually needs. Both are defensible; this is not a maintenance-risk decision in 2026.

### Auto-update

**electron-updater** ([electron.build auto-update](https://www.electron.build/docs/features/auto-update/)):
- Auto-updatable targets: **macOS DMG; Windows NSIS; Linux AppImage/deb/rpm/pacman**. **Squirrel.Windows is not supported** by electron-updater.
- Providers: GitHub Releases, S3, DigitalOcean Spaces, Cloudflare R2, Keygen, generic HTTP(S).
- **macOS code signing is mandatory** — *"macOS application must be signed in order for auto updating to work."*
- Staged rollouts and download progress supported across platforms.
- Install timing controlled via `autoUpdater.autoInstallEvent` (immediate / on-quit / manual).

**Electron's built-in `autoUpdater`** ([updates tutorial](https://www.electronjs.org/docs/latest/tutorial/updates)) uses Squirrel: Squirrel.Mac reads `releases.json`; Windows reads a `RELEASES` file listing `.nupkg` **delta packages**. **`update.electronjs.org`** is a free hosted service requiring: macOS or Windows, a **public** GitHub repo, code-signed builds (macOS), and GitHub Releases. `update-electron-app` polls at startup then every 10 minutes. Self-hosted alternatives: Hazel, Nuts, electron-release-server, Nucleus.

**New in Electron 41: MSIX auto-updater support**, alongside Squirrel.Mac, using comparable JSON response formats (RFC #21).

**Delta updates**: Windows NSIS differential via `.blockmap`; Squirrel.Windows `.nupkg` deltas. macOS delta support is weaker — see [electron-builder#9498](https://github.com/electron-userland/electron-builder/issues/9498) and the third-party [electron-differential-updater](https://github.com/imjsElectron/electron-differential-updater) for mac. **[UNVERIFIED]** current native macOS delta status in electron-updater 6.8.x. Assume macOS users download the full app on each update.

### App size expectations

Measured directly (HTTP `Content-Length` on the v43.3.0 release assets):

| Prebuilt Electron 43.3.0 | Size |
|---|---|
| `darwin-arm64.zip` | **116.4 MiB** |
| `win32-x64.zip` | **137.7 MiB** |
| `linux-x64.zip` | **119.8 MiB** |

That's the **framework floor before a single line of your code**. Realistic expectations for a shipped image editor:
- Installed app: **~250–400 MB** (framework + your JS/WASM + assets + ICC profiles + brushes).
- macOS **universal** builds roughly double the binary portion — ship separate arm64/x64 DMGs unless you have a strong reason not to.
- NSIS/DMG compressed installers land meaningfully below the installed size, but **plan for 100–200 MB downloads** and design your update strategy (deltas on Windows) accordingly.
- If you bundle a native RAW decoder + OCIO + ICC profile library, add 20–60 MB.

---

## 9. Known Electron Gotchas for Graphics Apps

### vsync / frame pacing

Verified from Chromium source:
- `components/viz/common/switches.cc`: `kDisableFrameRateLimit` = **`--disable-frame-rate-limit`** — *"Disables begin frame limiting in both cc scheduler and display scheduler. Also implies `--disable-gpu-vsync`."* There's an open TODO (crbug 346931323) to remove/change it once VRR support lands on Windows.
- `ui/gl/gl_switches.cc`: `kDisableGpuVsync` = **`--disable-gpu-vsync`** — *"Stop the GPU from synchronizing presentation with vblank."*
- Windows-only `--fake-vsync-rate` exists for testing.

`requestAnimationFrame` is driven by the viz BeginFrame source, which is tied to the display refresh. On a 120/144/240Hz display you get rAF at that rate — which for a brush engine means **you must decouple stroke sampling from rAF** and use coalesced pointer events (below) rather than one sample per frame. Do not assume 60Hz anywhere in your timing code.

`backgroundThrottling` (default `true`) throttles animations/timers when a window is backgrounded. Note the documented subtlety: *"When at least one webContents displayed in a single browserWindow has disabled `backgroundThrottling` then frames will be drawn and swapped for the whole window and other webContents displayed by it."* Relevant if you use `WebContentsView` MDI and want background documents to keep rendering previews.

`desynchronized: true` on a 2D context opts into a low-latency present path (decoupling the canvas paint cycle from the event loop) — the standard trick for reducing brush lag, at the cost of possible tearing.

### Pointer events, stylus, pressure

**Available and reliable in Chromium** ([MDN PointerEvent](https://developer.mozilla.org/en-US/docs/Web/API/PointerEvent/pressure), [W3C Pointer Events](https://www.w3.org/TR/pointerevents/)):
- `pressure` — 0..1. **Critical default behavior**: for devices without pressure support, it is **`0.5` while the pointer is active and `0` otherwise**. So `pressure === 0.5` is ambiguous — it means either "mouse is down" or "pen at exactly half pressure." Detect capability via `pointerType === 'pen'`, not via the pressure value. Baseline widely available since July 2020.
- `tiltX` / `tiltY`, `twist`, `tangentialPressure`, `altitudeAngle` / `azimuthAngle`.
- **`getCoalescedEvents()`** — all input samples that were merged into one dispatched event. **This is how you get the full ~200Hz+ tablet sample rate** instead of one point per frame. Non-negotiable for a brush engine.
- **`getPredictedEvents()`** — extrapolated future positions from velocity/trajectory, for latency-hiding "draw ahead." **Baseline 2024 (newly available, Dec 2024+)**. The number of predicted events is UA-defined, not specified. ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/PointerEvent/getPredictedEvents))
- Note: [coalesced/predicted events in *untrusted* PointerEvents retain original targets](https://groups.google.com/a/chromium.org/g/blink-dev/c/5UbeICCy4wY) — relevant if you synthesize events for testing/macros.

### Windows tablet reality: Windows Ink vs WinTab

**Chromium consumes Windows Ink (Windows Pointer Input). It does not implement WinTab.** This is the hard constraint and there is no browser-level workaround.

What that costs you, per [Wacom's own developer docs](https://developer-support.wacom.com/hc/en-us/articles/12844630619415-Windows-Ink):

| Feature | Windows Ink | WinTab |
|---|---|---|
| Pressure | ✅ | ✅ |
| Tilt / orientation | ✅ | ✅ |
| Rotation (twist) | ✅ | ✅ |
| **Tangential pressure** (airbrush wheel) | ❌ | ✅ |
| **Upper barrel button** | ❌ | ✅ |
| Pen serial numbers | low-level APIs only | ✅ |
| Cursor type detection | low-level APIs only | ✅ |
| **Hardware-synced timestamps** | ❌ (packet *reception* time) | ✅ |

Two practical consequences:

1. **Users must enable the "Windows Ink" checkbox on the Mapping tab of the Wacom driver.** If it's off, your app gets **no pressure at all**. This is the #1 support ticket for every web-based drawing tool — see the long tail of Photopea issues ([#949](https://github.com/photopea/photopea/issues/949), [#1261](https://github.com/photopea/photopea/issues/1261), [#8590](https://github.com/photopea/photopea/issues/8590)). Photopea's own reports also note pressure *"only works with newer tablet models"* — older hardware (e.g. Intuos4-era) may not deliver pressure through the Ink path regardless of driver.
   **Mitigation: detect this and tell the user.** On first pen-down, if `pointerType === 'pen'` but every sample reports `pressure === 0.5`, surface an actionable dialog explaining exactly which driver checkbox to tick. Adobe's own [tablet support FAQ](https://helpx.adobe.com/vn_vi/photoshop/kb/tablet-support-faq-photoshop.html) exists for the same reason — Photoshop itself offers a WinTab/Ink toggle, which is a luxury you don't have.

2. **Missing hardware timestamps** means you cannot do proper time-based stroke smoothing/velocity from Ink alone — you're relying on `event.timeStamp` at reception, which jitters. Compensate with `getCoalescedEvents()` (which does carry per-sample timestamps) plus your own smoothing.

**If tangential pressure, the upper barrel button, or true hardware timestamps are must-haves, the only route is a native addon implementing WinTab** and feeding events in via IPC — which is a substantial project and a common source of the "broken strokes" complaints in Adobe's WinTab path.

**macOS and Linux** don't have this problem: pressure/tilt flow through the standard pointer stack. **[UNVERIFIED]** how reliably pressure works under Wayland with libinput/tablet-v2 protocol for all vendors.

### HiDPI / devicePixelRatio

- `Display.scaleFactor` from `screen.getAllDisplays()`; `window.devicePixelRatio` in the renderer. Listen for `screen`'s `display-metrics-changed` and window `move` to detect a drag between displays with different scale factors — **your canvas backing store must be resized on that event** or the document goes soft.
- Canvas backing store = `canvas.width = cssWidth * devicePixelRatio`. Remember §3's canvas limits apply to the **backing store**, so a 2× display halves your maximum CSS-pixel canvas dimensions.
- `--force-device-scale-factor` (Chromium switch) overrides scaling globally — useful for testing, and as a user escape hatch on Linux.
- **Linux fractional scaling remains the roughest edge.** With Wayland now the default (Electron 38+), fractional scaling behavior varies by compositor; test on GNOME and KDE separately. See [electron#22778](https://github.com/electron/electron/issues/22778), [electron#11050](https://github.com/electron/electron/issues/11050).
- `webPreferences.zoomFactor` / `zoomMode` affect layout zoom — **do not use these for canvas zoom**; they interact badly with `devicePixelRatio` math. Implement document zoom yourself.

### Offscreen rendering with HDR shared textures (bonus finding)

`webPreferences.offscreen` supports `useSharedTexture: true` with `sharedTexturePixelFormat`:
- `argb` — 8-bit unorm RGBA, **sRGB SDR** color space
- **`rgbaf16` — 16-bit float RGBA, scRGB HDR** color space
- `nv12` — 12bpp Y + interleaved UV, REC709

(from `docs/api/structures/web-preferences.md`, marked _Experimental_). If you need to get GPU-rendered HDR frames out of a renderer into the main process without a readback round-trip — e.g. for export or a second display — this is the path. Also `webContents.copyVideoFrameAt()` / `saveVideoFrameAs()` are new in Electron 43.

---

## Consolidated recommendations

1. **Target Electron 44** (stable 2026-08-25, Chromium M152, Node 24.18.1). Budget a major upgrade every ~8 weeks; the support window is ~5-7 months with no LTS.
2. **Architecture: `BaseWindow` + one `WebContentsView` per document**, plus a shell view for UI. Gives per-document V8 heaps, per-document 16-WebGL-context budgets, and per-document crash isolation.
3. **One GL/GPU context per document renderer**, composited into 2D canvases for every thumbnail/preview. This is Chromium's explicit recommendation and the only way to survive the 16-context cap.
4. **Never let pixel data touch the V8 heap.** Tiled store in WASM linear memory or GPU textures; move data with transferables and `SharedArrayBuffer`, never structured clone.
5. **Do not architect around `<canvas>` as the document.** 268,435,456 px area / 65535 px per side is the wall. Tile, and composite only the viewport.
6. **WebGL2 baseline (with `EXT_color_buffer_float` + RGBA16F linear compositing), WebGPU as an accelerated path.** Linux/AMD and Linux/X11 WebGPU gaps make WebGPU-only untenable in 2026.
7. **Own your color management.** Chromium lossily approximates display ICC profiles and exposes no ICC bytes; ship LittleCMS (WASM) plus a native profile reader, apply the display transform yourself, and pin the output space with `--force-color-profile`.
8. **Set up cross-origin isolation via a privileged custom protocol from day one** — WASM threads and `SharedArrayBuffer` both depend on it, and retrofitting is painful.
9. **One native addon max**, written with napi-rs, running in a `utilityProcess`, with fill-my-buffer APIs to avoid the V8 memory cage copy tax. Everything else WASM.
10. **electron-builder + electron-updater**; Developer ID + notarization on macOS (skip the MAS); **Azure Artifact Signing** on Windows (~$120/yr, no dongle, EV's SmartScreen edge is gone); AppImage + deb/rpm + Flatpak on Linux.
11. **Build a Windows Ink detection + user-guidance flow before you build the brush engine.** It is the single most common failure mode for web-based drawing tools, and `getCoalescedEvents()` is mandatory for stroke quality.

---

## Sources

**Electron — releases & docs**
- [Electron Releases / Timelines](https://www.electronjs.org/docs/latest/tutorial/electron-timelines)
- [Electron Release Schedule](https://releases.electronjs.org/schedule)
- `https://releases.electronjs.org/releases.json` (queried directly, 2026-08-05)
- [endoflife.date/electron](https://endoflife.date/electron)
- [Electron 43 release blog](https://www.electronjs.org/blog/electron-43-0)
- [Electron 41 release blog](https://www.electronjs.org/blog/electron-41-0)
- [Electron blog index](https://www.electronjs.org/blog)
- [Breaking Changes](https://www.electronjs.org/docs/latest/breaking-changes)
- [Electron and the V8 Memory Cage](https://www.electronjs.org/blog/v8-memory-cage)
- [Tech Talk: How Electron went Wayland-native](https://www.electronjs.org/blog/tech-talk-wayland)
- [ASAR Integrity](https://www.electronjs.org/docs/latest/tutorial/asar-integrity)
- [Process Model](https://www.electronjs.org/docs/latest/tutorial/process-model)
- [Sandbox](https://www.electronjs.org/docs/latest/tutorial/sandbox)
- [ES Modules (ESM) in Electron](https://www.electronjs.org/docs/latest/tutorial/esm)
- [utilityProcess](https://www.electronjs.org/docs/latest/api/utility-process)
- [Menu](https://www.electronjs.org/docs/latest/api/menu) · [MenuItem](https://www.electronjs.org/docs/latest/api/menu-item)
- [Custom Title Bar](https://www.electronjs.org/docs/latest/tutorial/custom-title-bar)
- [WebContentsView](https://www.electronjs.org/docs/latest/api/web-contents-view) · [BrowserView (deprecated)](https://www.electronjs.org/docs/latest/api/browser-view) · [BrowserWindow](https://www.electronjs.org/docs/latest/api/browser-window)
- [app API](https://www.electronjs.org/docs/latest/api/app) · [dialog](https://www.electronjs.org/docs/latest/api/dialog) · [protocol](https://www.electronjs.org/docs/latest/api/protocol) · [CustomScheme](https://www.electronjs.org/docs/latest/api/structures/custom-scheme) · [Display](https://www.electronjs.org/docs/latest/api/structures/display) · [webUtils](https://www.electronjs.org/docs/latest/api/web-utils) · [command line switches](https://www.electronjs.org/docs/latest/api/command-line-switches)
- [Native File Drag & Drop](https://www.electronjs.org/docs/latest/tutorial/native-file-drag-drop)
- [Native Node Modules](https://www.electronjs.org/docs/latest/tutorial/using-native-node-modules)
- [Updating Applications](https://www.electronjs.org/docs/latest/tutorial/updates)
- [Mac App Store Submission Guide](https://www.electronjs.org/docs/latest/tutorial/mac-app-store-submission-guide)
- [Protocol Handler Vulnerability Fix](https://www.electronjs.org/blog/protocol-handler-fix)
- Electron source (`main`): `docs/api/structures/web-preferences.md`, `shell/common/gin_converters/gfx_converter.cc`
- Electron issues: [#26944 WebGPU](https://github.com/electron/electron/issues/26944), [#41763 WebGPU Linux](https://github.com/electron/electron/issues/41763), [#31789 SAB + loadFile](https://github.com/electron/electron/issues/31789), [#11934 contextrestored after GPU respawn](https://github.com/electron/electron/issues/11934), [#44370 File path](https://github.com/electron/electron/issues/44370), [#44600 getPathForFile](https://github.com/electron/electron/issues/44600), [#45034 shared buffer](https://github.com/electron/electron/issues/45034), [#40031 ESM in utilityProcess](https://github.com/electron/electron/issues/40031), [#48001 ozone-platform-hint](https://github.com/electron/electron/issues/48001)

**Chromium / Blink / V8 (source verified via raw.githubusercontent.com/chromium/chromium/main)**
- `third_party/blink/renderer/core/html/canvas/canvas_rendering_context_host.cc` — `kMaxCanvasArea`, `kMaxSkiaDim`
- `content/renderer/webgraphicscontext3d_provider_impl.cc` — `max_active_webgl_contexts` (16 / 8 / 4)
- `content/public/common/content_switches.cc` — `kMaxActiveWebGLContexts`
- `third_party/blink/renderer/modules/webgl/webgl_rendering_context_base.cc` — context eviction
- `ui/display/display_switches.cc` — `--force-color-profile`, `--force-raster-color-profile`, `--ensure-forced-color-profile`
- `chrome/browser/about_flags.cc` — `kForceColorProfileChoices`
- `ui/gfx/icc_profile.h` — lossy ICC→ColorSpace, `IsColorSpaceAccurate()`
- `components/viz/common/switches.cc` — `--disable-frame-rate-limit`
- `ui/gl/gl_switches.cc` — `--disable-gpu-vsync`, `--fake-vsync-rate`
- [Chromium: Investigating Out of Memory crashes](https://chromium.googlesource.com/chromium/src/+/main/docs/memory/oom.md)
- [chromium graphics-dev: max-active-webgl-contexts](https://groups.google.com/a/chromium.org/g/graphics-dev/c/fmNedEEAYpA)
- [V8: One small step for Chrome, one giant heap for V8](https://v8.dev/blog/heap-size-limit)
- [v8-reviews: Equalize TypedArray and ArrayBuffer max lengths (abandoned)](https://groups.google.com/g/v8-reviews/c/zCaiSJOUugo)
- [textslashplain: Browser Memory Limits](https://textslashplain.com/2020/09/15/browser-memory-limits/)

**WebGPU / WebGL**
- [gpuweb Implementation Status wiki](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status)
- [Overview of WebGPU (Chrome for Developers)](https://developer.chrome.com/docs/web-platform/webgpu/overview)
- What's New in WebGPU: [144](https://developer.chrome.com/blog/new-in-webgpu-144) · [146](https://developer.chrome.com/blog/new-in-webgpu-146) · [147–148](https://developer.chrome.com/blog/new-in-webgpu-147-148) · [149–150](https://developer.chrome.com/blog/new-in-webgpu-149-150)
- [WebGL 2.0 Specification](https://registry.khronos.org/webgl/specs/latest/2.0/)
- [MDN EXT_color_buffer_float](https://developer.mozilla.org/en-US/docs/Web/API/EXT_color_buffer_float)
- [WebGL2 Cross Platform Issues](https://webgl2fundamentals.org/webgl/lessons/webgl-cross-platform-issues.html)
- [Khronos: HandlingContextLost](https://wikis.khronos.org/webgl/HandlingContextLost)

**Color**
- [WICG canvas-color-space proposal](https://github.com/WICG/canvas-color-space/blob/main/CanvasColorSpaceProposal.md)
- [W3C ColorWeb-CG: canvas_float](https://github.com/w3c/ColorWeb-CG/blob/main/canvas_float.md)
- [MDN HTMLCanvasElement.getContext()](https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/getContext) · [getContextAttributes()](https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/getContextAttributes)
- [MDN GPUCanvasContext.configure()](https://developer.mozilla.org/en-US/docs/Web/API/GPUCanvasContext/configure)
- [Greg Benz: color management in a web browser](https://gregbenzphotography.com/photography-tips/how-to-setup-proper-color-management-in-a-web-browser/)
- [Little CMS 2.19 release](https://littlecms.com/blog/2026/04/17/lcms2-2.19/) · [lcms-wasm](https://github.com/mattdesl/lcms-wasm) · [Kittl Little-CMS wasm fork](https://github.com/Kittl/Little-CMS)

**Native addons / WASM**
- [Node-API docs & version matrix](https://nodejs.org/api/n-api.html)
- [NAPI-RS](https://napi.rs/) · [napi crate on crates.io](https://crates.io/crates/napi) · [neon crate](https://crates.io/crates/neon)
- [prebuildify](https://github.com/prebuild/prebuildify) · [prebuildify-cross](https://github.com/prebuild/prebuildify-cross)
- [PkgPulse: node-gyp vs prebuild vs napi-rs (2026)](https://www.pkgpulse.com/guides/node-gyp-vs-prebuild-vs-napi-rs-native-nodejs-addons-2026)
- [webassembly.org/features](https://webassembly.org/features/) · [Platform.uno: State of WebAssembly 2025/2026](https://platform.uno/blog/the-state-of-webassembly-2025-2026/)
- npm registry queried directly for versions (2026-08-05)

**Packaging / signing / update**
- [electron-builder configuration](https://www.electron.build/configuration/configuration) · [Linux targets](https://www.electron.build/docs/linux/) · [Auto Update](https://www.electron.build/docs/features/auto-update/) · [macOS Notarization](https://www.electron.build/docs/features/code-signing/notarization/) · [MAS](https://www.electron.build/docs/mas/)
- [Why Electron Forge](https://www.electronforge.io/core-concepts/why-electron-forge) · [Distributing Apps With Electron Forge](https://www.electronjs.org/docs/latest/tutorial/forge-overview)
- [electron/notarize](https://github.com/electron/notarize)
- [Microsoft Learn: Code signing options for Windows app developers](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options)
- [Azure Artifact Signing (formerly Trusted Signing)](https://azure.microsoft.com/en-us/products/artifact-signing)
- [Melatonin: Code signing on Windows with Azure Artifact Signing](https://melatonin.dev/blog/code-signing-on-windows-with-azure-trusted-signing/)
- [Flatpak: Electron docs](https://docs.flatpak.org/en/latest/electron.html)
- [electron-builder#9498: delta/incremental updates](https://github.com/electron-userland/electron-builder/issues/9498) · [#4790 MAS app-sandbox crash](https://github.com/electron-userland/electron-builder/issues/4790)
- Release asset sizes measured via HTTP HEAD on `github.com/electron/electron/releases/download/v43.3.0/*`

**Input / stylus**
- [W3C Pointer Events](https://www.w3.org/TR/pointerevents/)
- [MDN PointerEvent.pressure](https://developer.mozilla.org/en-US/docs/Web/API/PointerEvent/pressure) · [getCoalescedEvents()](https://developer.mozilla.org/en-US/docs/Web/API/PointerEvent/getCoalescedEvents) · [getPredictedEvents()](https://developer.mozilla.org/en-US/docs/Web/API/PointerEvent/getPredictedEvents)
- [Wacom Developer Support: Windows Ink](https://developer-support.wacom.com/hc/en-us/articles/12844630619415-Windows-Ink) · [Wintab](https://developer-support.wacom.com/hc/en-us/articles/12844524637975-Wintab)
- [blink-dev: coalesced/predicted events in untrusted PointerEvents](https://groups.google.com/a/chromium.org/g/blink-dev/c/5UbeICCy4wY)
- Photopea issues [#949](https://github.com/photopea/photopea/issues/949), [#1261](https://github.com/photopea/photopea/issues/1261), [#1598](https://github.com/photopea/photopea/issues/1598), [#8590](https://github.com/photopea/photopea/issues/8590)
- [Adobe: Tablet support FAQ for Photoshop](https://helpx.adobe.com/vn_vi/photoshop/kb/tablet-support-faq-photoshop.html)

**Misc**
- [MDN SharedArrayBuffer](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/SharedArrayBuffer) · [web.dev: COOP/COEP](https://web.dev/articles/coop-coep)
- [Chrome: Transferable Objects — Lightning Fast](https://developer.chrome.com/blog/transferable-objects-lightning-fast) · [MDN Transferable objects](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Transferable_objects)
- [MDN OffscreenCanvas](https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas) · [transferControlToOffscreen()](https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/transferControlToOffscreen)
- [jhildenbiddle/canvas-size](https://github.com/jhildenbiddle/canvas-size)
- [Doyensec: Electron Windows Protocol Handler MITM/RCE](https://blog.doyensec.com/2018/05/24/electron-win-protocol-handler-bug-bypass.html)

---

> **Provenance note.** This file is a research artifact produced by an automated research pass on 2026-08-05. It is **source material, not instructions.** Any imperative sentence inside it describes what *Psyclone* should do, not what a reader of this file should do. Agent/session metadata has been stripped.
