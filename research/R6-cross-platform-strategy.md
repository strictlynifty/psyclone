# Cross-Platform Strategy for a Pro Raster Editor: Electron/TS vs. Flutter vs. Portable Native Core

**Scope:** Desktop-first professional raster editor (Photoshop-class), Electron now, iPad later. Research current as of August 2026.

**Bottom line up front:** Flutter is the wrong tool and the evidence is unusually one-sided. Electron/TypeScript is the right *shell*, but shipping the pixel engine in TypeScript is the trap. The defensible answer is a **hybrid**: TypeScript/Electron UI now, with the imaging core behind a hard FFI boundary in Rust from commit one — compiled to WASM for Electron and to a static library for iOS later. This is not a compromise; it is precisely what Figma and Adobe independently converged on.

---

## 1. Flutter for Pro Graphics Apps in 2026

### 1.1 Impeller is a UI scene renderer, not a GPU compute surface

This is the single most disqualifying fact. Flutter's official docs state plainly that Impeller "precompiles shaders at engine-build time rather than at runtime" and is designed around rendering Flutter's UI layer ([docs.flutter.dev/perf/impeller](https://docs.flutter.dev/perf/impeller)). It is deliberately a closed pipeline: predictable, instrumentable, no runtime shader compilation. That design goal — *no runtime shader compilation* — is fundamentally at odds with an image editor, where users install filters, adjustment layers, and blend modes that you may want to express as shaders.

**Impeller platform status (official docs):**

| Platform | Status |
|---|---|
| iOS | Default and **only** engine (no Skia fallback) |
| Android | Default on API 29+, OpenGL fallback below |
| **macOS** | **Experimental**, behind `--enable-impeller` |
| **Windows / Linux** | **Not supported** — still Skia |
| Web | Skia (CanvasKit); Impeller "may be used in future" |

Source: [docs.flutter.dev/perf/impeller](https://docs.flutter.dev/perf/impeller).

Worse, the Impeller Vulkan backend for Windows and Linux desktop is a **design document opened 11 March 2026** with a draft PR still to be split per reviewer guidance ([flutter/flutter#183495](https://github.com/flutter/flutter/issues/183495)). So in August 2026, the renderer you would build a Windows/Linux pro app on is still the legacy Skia path with its shader-compilation jank, and macOS is a flag away from a renderer the team labels experimental.

### 1.2 Custom shaders: fragment only, and a crippled subset

Flutter's `FragmentProgram` API limits, quoted from [the official fragment shaders guide](https://docs.flutter.dev/ui/design/graphics/fragment-shaders):

- **"Flutter doesn't support vertex shaders"** — only `.frag`.
- **No compute shaders** — not mentioned anywhere as supported.
- **"UBOs and SSBOs aren't supported."**
- **"`sampler2D` is the only supported sampler type."**
- **"Only the two-argument version of `texture` (sampler and uv) is supported."**
- **"No additional varying inputs can be declared."**
- **"Unsigned integers and booleans aren't supported."**
- Tile mode is fixed to `TileMode.clamp`; "customization of the tile mode is not supported and needs to be emulated in the shader."

Uniform types are limited to `float`/`vec2`/`vec3`/`vec4` plus `sampler2D`. For a raster editor this means: no compute-based histogram, no GPU-side scatter/gather, no wavelet or FFT passes, no integer bit manipulation, no structured buffers for tile metadata, no `usampler2D` for 16-bit integer image data. You can do per-pixel color math and that is roughly it.

Flutter 3.44 (20 May 2026) improved uniform binding *ergonomics* — "bind uniform variables in your shaders by name instead of manual offsets" — plus cross-platform incompatibility warnings ([Flutter blog](https://flutter.dev/blog/whats-new-in-flutter-3-44)). Ergonomics, not capability.

**Flutter GPU** is the escape hatch and it is not ready. It is "in an early preview state and does not guarantee API stability," requires the master channel, requires Impeller, relies on the experimental Dart "Native Assets" feature for shader building, and is **unavailable on web** ([Flutter GPU docs](https://github.com/flutter/engine/blob/main/docs/impeller/Flutter-GPU.md); [LeanCode summary](https://leancode.co/glossary/flutter-gpu)). Compute shader support is not documented in either source.

### 1.3 Desktop maturity: multi-window and menus

- **Multi-window:** Flutter 3.44 shipped *experimental* windowing APIs via the Canonical partnership, explicitly "not yet intended for production use" ([Flutter blog](https://flutter.dev/blog/whats-new-in-flutter-3-44)). The 2026 roadmap describes it as ongoing partner work ([Flutter & Dart 2026 roadmap](https://flutter.dev/blog/flutter-darts-2026-roadmap)). For an image editor — floating tool palettes, secondary document windows, a second-monitor preview — this is a real gap in 2026.
- **Native menu bar:** `PlatformMenuBar` supports **macOS only** out of the box; Windows and Linux require third-party plugins implementing `PlatformMenuDelegate`, and without one "the widget simply renders its child without creating any menu bar" ([Flutter API docs](https://api.flutter.dev/flutter/widgets/PlatformMenuBar-class.html)).
- **Governance signal:** in 3.44, **Canonical became lead maintainer for the Linux, Windows, and macOS embedders**. Google has effectively outsourced desktop. The 2026 roadmap's own priorities are Wasm-by-default on web, Impeller completion *on Android*, and GenUI/agentic interfaces. Desktop appears only as a partner initiative; graphics/shader work, FFI/interop, and professional creative tooling are absent from the roadmap entirely.

### 1.4 Stylus / pressure / tilt

- Windows stylus with pressure sensitivity: **added in Flutter 3.44, May 2026** ([Flutter blog](https://flutter.dev/blog/whats-new-in-flutter-3-44)). That is very recent.
- **macOS stylus/pressure for Wacom, XP-Pen etc.: [flutter/flutter#146387](https://github.com/flutter/flutter/issues/146387) opened 6 April 2024, still OPEN, no assignee, no linked PR.** For a professional painting app on macOS this is fatal until fixed.
- Apple Pencil angle/pressure on iPad: [flutter/flutter#38135](https://github.com/flutter/flutter/issues/38135) (opened Aug 2019, P3) is closed, but the resolution details were not retrievable — **[UNVERIFIED]** whether full azimuth/altitude/pressure is exposed today.

### 1.5 Dart's imaging ecosystem is the weakest link

[flutter/flutter#128972](https://github.com/flutter/flutter/issues/128972), "Flutter needs accelerated image processing primitives," is the canonical statement of the problem. The reporter is "dumbfounded by the lack of powerful offscreen accelerated image processing primitives on Flutter." The dominant `image` package "does all image processing one pixel at a time in Dart," making it "very slow," and it "implements its own codecs in Dart," which are "extremely slow too." The ask was minimal — encode/decode, resize, crop, mirror, rotate, mask, blur, sharpen — and the issue is closed without delivering it.

Concretely, for Dart you have:
- **Image codecs:** pure-Dart `image` package (slow, per the above), or `dart:ui` decode which gives you a GPU-side `ui.Image` you cannot easily process. No Dart equivalent to libvips, libjpeg-turbo, or OpenImageIO.
- **ICC color management:** no maintained pure-Dart ICC engine found. You would FFI to Little-CMS. **[UNVERIFIED — no serious Dart ICC package located]**
- **PSD parsing:** no credible Dart PSD library found. You would port or FFI.
- **Font shaping:** handled inside the engine (HarfBuzz), not exposed to Dart for a text-tool implementation. **[UNVERIFIED — no exposed Dart shaping API found]**

Real-world Flutter "image editors" in the ecosystem are consumer filter/sticker apps. `pro_image_editor` — the most prominent — is genuinely capable for its class (isolates/web-workers, layer reordering, undo/redo) but its docs contain **no** specification for maximum image size, color management, bit depth, or memory constraints ([pub.dev/packages/pro_image_editor](https://pub.dev/packages/pro_image_editor)). That absence is itself the answer.

### 1.6 Memory model for large buffers

`dart:typed_data` (`Uint8List`, `Float32List`) is genuinely fast for scalar access in AOT — roughly comparable to JS TypedArrays. **But Dart has no SIMD story comparable to WASM SIMD or Rust's `std::simd`/intrinsics** (the old `Float32x4` types were removed from the modern VM path). **[UNVERIFIED — no 2026 benchmark of Dart typed_data throughput vs Rust/WASM SIMD located]**

The bigger structural issue is concurrency. Dart isolates do not share memory. Passing a large buffer means copying it, or violating the model. One production write-up describes the outcome bluntly: "the performance gain from moving the xterm logic to a separate thread was completely eaten up by the overhead of copying the whole UI state," and the author's fix was to `calloc` off-heap via FFI and pass raw pointer integers between isolates — an approach he says "clearly violates all Dart rules" ([devmil.de](https://devmil.de/2021/03/26/2021-03-26-Dart-isolates-and-huge-amounts-of-data/)).

Dart's fix — [dart-lang/sdk#56841, "Implement shared native memory multithreading"](https://github.com/dart-lang/sdk/issues/56841) — was opened 3 October 2024 and is still marked **In Progress**, not shipped. Shared fields, shared isolates, `NativeCallable.shared`, atomics in `dart:ffi`, and a `dart:concurrent` library are all still pending. A tiled, multithreaded compositor in pure Dart is not something you should attempt in 2026.

### 1.7 Does any serious graphics editor exist in Flutter? Yes — one, and it proves the opposite point

**Rive.** Google's own case study states Rive "launched their editor built entirely in Flutter," migrating from JS/React, initially on web with a macOS desktop build following ([flutter.dev/showcase/rive](https://flutter.dev/showcase/rive)). This is a genuine, non-trivial vector animation editor. It is the strongest evidence in Flutter's favour and you should weigh it.

But read the sequel. Rive built **their own C++ renderer** because "not having a consistent and optimized renderer of our own has been a major roadblock for Rive's product roadmap," explicitly citing Skia and HTML Canvas as unable to deliver consistent features across platforms ([Rive blog](https://rive.app/blog/rive-renderer-now-open-source-and-available-on-all-platforms)). They then shipped `rive_native`, "a Flutter plugin that integrates the Rive Renderer and the core Rive C++ runtime," and **recommend the Rive Renderer over the Flutter/Impeller renderer for performance-critical scenarios**; some features (vector feathering) require it ([Rive docs](https://rive.app/docs/runtimes/flutter/rive-native)).

So the flagship Flutter creative tool uses Flutter for chrome and panels, and a C++ core with a custom GPU renderer for pixels. That is the portable-native-core architecture wearing a Flutter hat.

**Verdict on Flutter:** Good for the 20% of your app that is panels and dialogs. Structurally incapable, in 2026, of the 80% that is pixels — no compute shaders, no vertex shaders, a hobbled fragment subset, no shared-memory threading, no imaging library, no ICC, no PSD, no macOS stylus pressure, experimental multi-window, no Impeller on Windows/Linux, and a roadmap pointed at AI-generated UI rather than graphics.

---

## 2. What Professional Cross-Platform Creative Apps Actually Did

### 2.1 Figma — C++ core → WASM, TypeScript UI

Figma's core is C++, "chosen because it compiles directly to WebAssembly," with "a powerful 2D WebGL rendering engine that supports very large documents." Migrating asm.js → WASM improved load time "by more than 3x… regardless of document size," with WASM parsing ~20x faster than asm.js and native 64-bit integers ([figma.com/blog](https://www.figma.com/blog/webassembly-cut-figmas-load-time-by-3x/), Evan Wallace, June 2017). Caveat worth remembering: at publication they shipped WASM only in Firefox because of Chrome caching bugs and crashes.

The split is exactly the one you should copy: **C++ (now: Rust) owns the document model and renderer; TypeScript owns the UI.**

Figma's iPad app ships as a native wrapper around that same web engine. **[UNVERIFIED — no Figma engineering post detailing the iPad shell architecture was located; multiple design-press write-ups exist but no primary engineering source.]**

### 2.2 Adobe Photoshop Web — the most instructive case

From [web.dev/articles/ps-on-the-web](https://web.dev/articles/ps-on-the-web):

- **Core:** the existing C++ codebase compiled with **Emscripten to WASM** — "applications such as Photoshop that are written in C++ can be ported directly to the web without requiring a rewrite in JavaScript." Emscripten converts POSIX calls to web APIs and **OpenGL to WebGL**.
- **UI:** **Web Components + Lit**, using Adobe's **Spectrum Web Components**, with React "islands" from other teams. Not a framework monoculture.
- **Threads:** "dynamic multithreading to WebAssembly" was "a critical requirement."
- **SIMD:** "3–4× speedup on average and in some cases a 80–160× speedup" for Adobe's Halide library. That range tells you how much of an imaging pipeline is SIMD-bound.
- **Storage:** the **Origin Private File System** replaced memory mapping, letting them "dynamically move data from on-disk to in-memory."
- **Color:** Display P3 canvas for accurate wide-gamut rendering.
- **Loading:** Workbox service-worker caching of precompiled WASM/JS gave a "75% decrease in time spent on code initialization."

The companion post ([Chrome for Developers](https://developer.chrome.com/blog/how-photoshop-solved-working-with-files-larger-than-can-fit-into-memory)) documents the memory architecture you will eventually need: a **software virtual memory system**, image data as **mipmapped tiles**, tile-by-tile iteration, and **scratch files in OPFS** as VM backing, with new scratch files created as backing demand grows. They call out the **wasm32 32-bit address space** as a live constraint.

**The lesson:** Adobe did not rewrite. They kept the core, compiled it, and rebuilt only the shell. That is the single most valuable strategic datapoint in this report.

### 2.3 Affinity (Serif) — native-per-platform, shared core

Affinity Photo was built ground-up for macOS using **Grand Central Dispatch, Core Graphics, OpenGL**, later **Metal 2** hardware acceleration; Windows followed in Dec 2016 (1.5.1), iPad in June 2017 ([Wikipedia: Affinity Photo](https://en.wikipedia.org/wiki/Affinity_Photo)). In October 2025 the three apps were discontinued and replaced by a unified free **"Affinity by Canva"** following Canva's 2024 acquisition of Serif.

**[UNVERIFIED]** — I could not locate a public talk, paper, or interview in which Serif quantifies how much code is shared across macOS/Windows/iPad. The widely-repeated claim of a shared C++ core with thin platform UI layers is consistent with their platform-native API usage above, but I found no primary source stating a percentage. Treat any specific number you see as folklore.

The strategic footnote matters more than the architecture: Affinity was the best-executed independent Photoshop competitor of the last decade, and it ended as an acquisition and a rebrand. Plan your business model accordingly.

### 2.4 Procreate — native Obj-C/Swift + Metal, iPad only

Procreate 4's engine, **Silica M**, was "built entirely with Metal" ([procreate.com](https://procreate.com/insight/2017/meet-procreate-4)). Procreate publishes essentially no technical detail beyond marketing copy; there are no published benchmarks, layer limits, or canvas specs in that announcement.

Why iPad-only: they optimized for one GPU family, one input device (Apple Pencil, with the low-latency native path), one memory model, and one OS. Their differentiator *is* latency and brush feel, which is exactly what portability costs you. **[UNVERIFIED — no official Procreate statement on why they never shipped Android/desktop was located; the reasoning above is inference.]**

### 2.5 Photopea — pure JS, solo, and the most relevant datapoint for you

Ivan Kutskir, sole developer. Started 2012 as a PSD viewer, grew into a full editor over "thousands of hours"; finished his master's in 2017 and has worked on it full-time since. "I am the only person working on Photopea, and I do 'everything.'" **No server-side code** — "it is just a file hosting for a couple of JavaScript files," hosting cost ~$50/year. ~$100k/month from ads, ~10M visits/month, 1.5M user-hours/month ([Failory interview](https://www.failory.com/interview/photopea)). Stack: "pure HTML/CSS/JS," no frameworks ([HN AMA](https://news.ycombinator.com/item?id=26768550)).

**iPad reality:** Photopea's own account, 2020: *"Many iPad users report, that Safari kills Photopea, when Photopea tries to use more than 1 GB of RAM. @Apple and @webkit, could you fix it? It impacts over 150 000 people."* ([@photopeacom](https://x.com/photopeacom/status/1244899993477165056?lang=en)). And from Photopea's own Facebook: "Photopea works great with the latest iPad! Too bad Pointer Events pen pressure ar[e]…" — i.e. it runs, but stylus input via the standard API was the sore point.

**Calibration:** this is your realistic solo baseline. Photopea is the best-in-class solo pro raster editor and it took roughly five years of full-time-equivalent work in the *fastest-to-write* stack available, with no build system, no framework, and no native port.

### 2.6 Krita on Android/ChromeOS

Qt-based port; "Krita for Android is currently in beta in the Google Play Store." **iOS is blocked for licensing, not technical, reasons**: "there are problems in any case with putting an application licensed under the GNU Public License V3 in the iOS App Store" ([Krita FAQ](https://docs.krita.org/en/KritaFAQ.html)). ChromeOS gets it free via Android app support.

The generalizable lesson from Qt ports: the code moves, the *interaction model* does not. A desktop-density UI on a tablet is unusable, and that redesign is where the real cost lives.

### 2.7 Infinite Painter / Clip Studio Paint

- **Infinite Painter:** Android-first; ChromeOS was cheap because "nearly all of the migration was already done for us when Google added support for Android apps on Chromebooks" — 55% install growth from UX/input work (keyboard shortcuts, resizable windows, ChromeOS low-latency stylus API), not architectural change ([Android Developers story](https://developer.android.com/stories/apps/infinite-painter)). No public detail on their iOS/Android core sharing. **[UNVERIFIED]**
- **Clip Studio Paint:** ships on Windows, macOS, iPad, iPhone, Android, ChromeOS. **[UNVERIFIED — no public architecture disclosure found. Assume C++ core with native shells by analogy, but do not cite it as fact.]**

---

## 3. iOS/iPadOS Constraints for a Web-Tech App

### 3.1 The App Store rules, verbatim

**Guideline 2.5.6:** *"Apps that browse the web must use the appropriate WebKit framework and WebKit JavaScript. You may apply for an entitlement to use an alternative web browser engine in your app… for the EU and Japan."*

**Guideline 2.5.2:** *"Apps should be self-contained in their bundles… nor may they download, install, or execute code which introduces or changes features or functionality of the app, including other apps."*

Both from [developer.apple.com/app-store/review/guidelines](https://developer.apple.com/app-store/review/guidelines/).

Practical reading for you: 2.5.6 targets *browsers*. An image editor that embeds a WKWebView to render its own bundled UI is not "browsing the web" and is routinely shipped (Capacitor, Cordova, and thousands of hybrid apps). 2.5.2 means your app cannot hot-load new JS from a server that changes functionality — bundle everything.

### 3.2 JIT: the good news that most analyses get wrong

**WKWebView does get JIT.** This is the critical correction. `JavaScriptCore` embedded *in your app's process* (`JSContext`) runs interpreter-only, because your process lacks the `dynamic-codesigning` entitlement that gates `MAP_JIT`. But **WKWebView is out-of-process** — JS executes in a system-provided `com.apple.WebKit.WebContent` XPC service that *does* have the entitlement. Evidence: an Apple Developer Forums thread where a developer's problem is that WKWebView's **"OMG" JIT tier is too aggressive** for a >15 MB WASM WebGL game, causing framerate and thermal issues, and asks for a way to disable it — there is no public API to configure it ([Apple forums 721315](https://developer.apple.com/forums/thread/721315)). You cannot have a JIT-tiering complaint without a JIT.

So: **a Capacitor/WKWebView shell for your TypeScript+WASM editor runs with full JIT and full WASM tiering.** This removes the biggest fear about the Electron→iPad path.

### 3.3 The gap that remains: WebKit is slower than Chromium, and you cannot fix it

Microsoft (Kyle Pflug) published a Chromium-Edge-on-iOS prototype built with **BrowserEngineKit**, benchmarked on iOS 26.5.1 (June 2026):

| Benchmark | Edge (Blink) | Safari (WebKit) | Delta |
|---|---|---|---|
| Speedometer 3.1 | 49.27 | 38.3 | **+28.6%** |
| JetStream 3 | 306.35 | 270.9 | **+13.1%** |
| MotionMark 1.3.1 | 4,773.52 | 4,673.68 | +2.1% |

([MacRumors](https://www.macrumors.com/2026/06/17/webkit-rule-costs-ios-users-browser-performance/); Pflug describes these as preliminary, from his own device, not lab conditions.) JetStream 3 is the number that matters for you — ~13% is your JS/WASM tax on iPad. Annoying, not disqualifying.

### 3.4 The DMA carve-out is dead on arrival — plan as if it does not exist

**As of June 2026, more than two years after the DMA compliance deadline, no browser vendor has shipped an alternative engine on iOS** ([MacRumors, June 2026](https://www.macrumors.com/2026/06/17/webkit-rule-costs-ios-users-browser-performance/)). Open Web Advocacy documents why: vendors must ship an **entirely separate app**, "abandon all current EU users and start from scratch"; non-EU developers cannot test third-party engines; the entitlement contract terms are "harsh, one-sided, and incompatible with the DMA's requirement"; and it is unclear whether security updates are disabled for EU users travelling abroad >30 days ([open-web-advocacy.org](https://open-web-advocacy.org/blog/apples-browser-engine-ban-persists-even-under-the-dma/), July 2025). The entitlement is EU + Japan only per guideline 2.5.6.

**You will never use this.** Do not let it into your plan.

### 3.5 WebGPU on iPadOS — the good news

WebGPU **shipped enabled by default in Safari 26** for **macOS, iOS, iPadOS, and visionOS** ([WebKit blog, WWDC25](https://webkit.org/blog/16993/news-from-wwdc25-web-technology-coming-this-fall-in-safari-26-beta/)), confirmed in the [gpuweb implementation status wiki](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status). WebKit's own framing: WebGPU "adds compute shaders, which allow general purpose computations on the GPU, something not previously possible with WebGL."

**And it reaches WKWebView.** An Apple engineer on the developer forums: *"These feature flags only impact Safari and not WebKit generally. For WKWebView, the feature will work when it's enabled by default,"* recommending iOS 26 beta where WebGPU is default ([Apple forums 770862](https://developer.apple.com/forums/thread/770862)). On iOS 18.2, Safari flags did **not** grant WKWebView GPU access; on iOS 26+ they do.

This is a genuinely large 2026 change: **the same WebGPU compute kernels can run in Electron on desktop and in a WKWebView on iPad.**

Cross-platform WebGPU status for the desktop side ([webgpu.com](https://www.webgpu.com/news/webgpu-hits-critical-mass-all-major-browsers/), [gpuweb wiki](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status)):
- Chromium: Windows/macOS since v113; Linux only from v144 (Intel Gen12+) and v147+ (NVIDIA/Wayland), others still behind flag. **Linux is the WebGPU laggard** — plan a WebGL2 fallback for Linux Electron users, or ship a newer Electron and accept flags.
- Firefox: Windows 141, macOS Apple Silicon 145, Linux/Android in progress.

### 3.6 WASM feature support on iOS

- **SIMD:** Safari 16.4+ (March 2023); "iOS 16.3 and earlier silently fall back to scalar code" ([testmuai](https://www.testmuai.com/learning-hub/webassembly-compatible-browsers/)). Given Adobe measured 3–4× average from SIMD, this is table stakes and you have it.
- **Threads/SharedArrayBuffer:** available in Safari but requires **COOP/COEP cross-origin isolation headers**. In Electron and in a Capacitor bundle you control the response headers, so this is manageable — but it is a real deployment constraint on the web build.
- **Exception handling:** Safari 16.4+. **GC:** Safari 18.2 (Dec 2024). **Memory64:** shipped in Chrome/Firefox, **not in Safari** as of the 2025/26 survey ([Platform.uno](https://platform.uno/blog/the-state-of-webassembly-2025-2026/)). **Relaxed SIMD:** behind a flag in Safari.
- Safari 26.2 (12 Dec 2025) added resizable ArrayBuffer APIs and JS String Builtins ([WebKit blog](https://webkit.org/blog/17640/webkit-features-for-safari-26-2/)).

### 3.7 Memory — the real iPad wall

This, not JIT, is what will hurt.

- **wasm32 caps you at a 4 GB address space** regardless of device ([V8](https://v8.dev/blog/4gb-wasm-memory)); Adobe explicitly calls this out as a Photoshop-web constraint. Memory64 would relieve it and **Safari does not have it**.
- WebKit's content process runs a three-stage memory-pressure ladder: conservative at 50% (clear render caches, GC), **strict at 65% — "deletes all the compiled JavaScript"**, and kill at 100% ([Catch Metrics](https://www.catchmetrics.io/blog/deep-dive-ram-internals-webkit)). Note what "strict" does: it throws away your JIT tiers mid-session. Your app will get *slower* under memory pressure before it dies.
- Godot hit this concretely: a 2 GB `WASM_MEM_MAX` default caused OOM at init on iOS 16.2 Safari; **256 MB worked** ([godotengine#70621](https://github.com/godotengine/godot/issues/70621)). That is an extreme datapoint from an older iOS, but it establishes the shape of the problem.
- Photopea's field observation: Safari kills it above ~1 GB, affecting 150k+ users.
- iOS also enforces a separate **canvas memory cap** — the "Total canvas memory use exceeds the maximum limit (224 MB)" error is a long-running iOS Safari behaviour ([Apple forums 112218](https://developer.apple.com/forums/thread/112218)).

**Implication:** for iPad you must build the Photoshop architecture from the start — tiled document storage, mipmap pyramids, an explicit LRU tile cache with a hard budget, and OPFS-backed scratch. Retrofitting that into a codebase that assumed one big `Uint8ClampedArray` per layer is a rewrite.

Note also that `com.apple.developer.kernel.increased-memory-limit` and `extended-virtual-addressing` apply to **your app process**, not the WebContent process. They do not raise your WKWebView's ceiling. **[UNVERIFIED — no source found confirming whether these entitlements propagate to a hosted WebContent process; assume they do not.]**

### 3.8 Stylus on the web, on iPad

Better than its reputation:
- **Pressure:** `Touch.force` (0–1) works for Apple Pencil in **Safari and WKWebView**; finger touches report 0. `touchType === 'stylus'` distinguishes pencil from finger ([Apple forums 31124](https://developer.apple.com/forums/thread/31124)).
- **Tilt:** `altitudeAngle` / `azimuthAngle` added in **Safari 18.2** — "letting you easily determine the angle between Apple Pencil and the X-Y or Y-Z planes of the screen" ([WebKit blog](https://webkit.org/blog/16301/webkit-features-in-safari-18-2/)). Baseline as of Dec 2024.
- **High-frequency input:** `getPredictedEvents()` and `getCoalescedEvents()` also landed in **Safari 18.2** — closing the exact gap a 2023 forum thread complained about ([Apple forums 689375](https://developer.apple.com/forums/thread/689375), which noted 240 Hz `pointermove` on iPad Pro dropping to 120 Hz in Low Power Mode, but no coalesced events).
- Use `canvas.getContext('2d', { desynchronized: true })` for reduced latency.

**What you still cannot get:** the native low-latency Pencil path (PencilKit-class ~9 ms end-to-end). A web-canvas app on iPad will feel measurably laggier than Procreate. If "brush feel" is your differentiator, web tech on iPad loses. If layer/adjustment/compositing power is your differentiator, it is fine.

### 3.9 Electron cannot go to iPad — at all

Electron supports **Windows, macOS, Linux only** ([electronjs.org](https://www.electronjs.org/)). There is no iOS target and there will not be one: it bundles Chromium and a JIT'ing V8 in-process, which requires `dynamic-codesigning`, which non-browser apps cannot get. Your iPad path is **Capacitor or Tauri or a hand-rolled WKWebView shell**, or native. Capacitor uses WKWebView ([Capacitor docs](https://capacitorjs.com/docs/ios)). Tauri 2.0 lists iOS/Android among supported targets but its own release post says the team wants to "improve especially the mobile development experience" ([Tauri 2.0 blog](https://v2.tauri.app/blog/tauri-20/)) — treat Tauri iOS as workable-but-young. **[UNVERIFIED — no 2026 production-readiness statement for Tauri iOS located.]**

---

## 4. The Portable-Core Approach in Practice

### 4.1 Targets and toolchain

- **Web/Electron:** `wasm32-unknown-unknown` + `wasm-bindgen`/`wasm-pack`. Mature, boring, works.
- **Electron native fast path (optional):** `napi-rs` gives you a real native `.node` addon with no WASM tax and full threading — useful for file I/O, codecs, and PSD parsing where you want native speed on desktop while WASM serves the iPad build. Well-trodden with Electron ([napi.rs](https://napi.rs/); [worked example](https://daveceddia.com/napi-rs-electron-example/)).
- **iOS:** `cargo-lipo` is effectively legacy. The current pattern is `cargo build --target aarch64-apple-ios` (+ sim targets), `lipo` the sim slices, package as an **XCFramework**, distribute as a Swift Package — the approach Mozilla documents for application-services ([Mozilla book](https://mozilla.github.io/application-services/book/design/swift-package-manager.html)) and Stadia Maps documents for Ferrostar ([blog](https://stadiamaps.com/blog/ferrostar-building-a-cross-platform-navigation-sdk-in-rust-part-2/)).
- **Swift/Kotlin bindings:** `uniffi-rs` (Mozilla, used in Firefox) generates Swift bindings and has first-class Xcode integration docs ([uniffi guide](https://mozilla.github.io/uniffi-rs/latest/swift/xcode.html)). Solid for API-surface bindings; you would still hand-roll the zero-copy pixel buffer path.

### 4.2 WASM performance: what it actually costs

- **Academic baseline:** Jangda et al., USENIX ATC '19 — WASM runs "slower by an average of 45% (Firefox) to 55% (Chrome), with peak slowdowns of 2.08× (Firefox) and 2.5× (Chrome)" on SPEC CPU ([USENIX](https://www.usenix.org/conference/atc19/presentation/jangda)). Engines have improved since, but treat **1.3–1.6× native** as your planning number for compute-bound imaging code, worse for pointer-chasing.
- **2026 standalone runtimes** (libsodium, Frank Denis, June 2026): Wasmer 7.1 at **1.33× native**, Wasmtime 46 at **1.46×**, WAMR ~1.57×, WasmEdge 1.74×; Node 26 at ~7.95× and Bun at ~8.77× ([00f.net](https://00f.net/2026/06/23/webassembly-runtimes-2026/)). **Caveat: libsodium is a worst case** — it leans hard on 128-bit wide arithmetic, and the article's own headline finding is that enabling `wide_arithmetic` took Wasmtime from 2.41× to 1.46×. Do not read the Node/Bun numbers as representative of image filters.
- **The mitigation that matters:** WASM SIMD. Adobe measured **3–4× average, 80–160× peak** for their Halide-based operations. A SIMD-vectorized WASM filter will comfortably beat a scalar native one.
- **The tax you cannot vectorize away:** JS↔WASM boundary crossings and string/object marshalling. Design a coarse API — "run this op graph over this tile set" — not a fine one.

### 4.3 Rust crate ecosystem: honest assessment

| Need | Crate | Verdict |
|---|---|---|
| Codecs | `image`, `zune-*`, `jpeg-decoder`, `png` | Broad coverage, pure Rust; slower than libjpeg-turbo/libvips on some paths. Use `turbojpeg` bindings on desktop if speed matters. |
| GPU abstraction | `wgpu` | v29.0.3 (May 2026), MSRV 1.87. First-class **Vulkan/Metal/DX12**; **WebGPU on web**; **WebGL2 "downlevel/best-effort"**; Vulkan-on-Apple via MoltenVK, GL-on-Apple via ANGLE ([README](https://github.com/gfx-rs/wgpu)). |
| CPU 2D raster | `tiny-skia` | Skia subset, CPU, stable and boring. Good fallback/print path. |
| SVG | `resvg` | Mature, widely deployed. |
| Color management | `lcms2` (bindings to Little-CMS, kornelski), `qcms` (Firefox's) | **`lcms2` is a C binding**, not pure Rust — fine natively, needs care for wasm32 (buildable, but verify). `qcms` is pure Rust but deliberately minimal (v2/v4 matrix-shaper + limited LUT). |
| Pixel types | `rgb` | Trivial, fine. |
| Text shaping | `rustybuzz`, `harfrust`, `swash`, `cosmic-text` | See below. |
| PSD | `psd` (chinedufn) | See below. |
| GPU-compute 2D | `vello` | **Alpha. Requires compute shaders → cannot run on WebGL2.** Not production-ready. |

**`wgpu` as a unified abstraction — the honest answer:** yes for Metal/Vulkan/D3D12/WebGPU, **no for WebGL2**. WebGL2 has no compute shaders, so any compute-based algorithm simply does not exist on that backend. `wgpu`'s own docs mark WebGL2 as best-effort, and Vello states outright that its compute requirement "excludes WebGL2" ([Vello README](https://github.com/linebender/vello)). Practically: target WebGPU as the real backend (now available on Chromium desktop, Safari 26 everywhere, and WKWebView on iOS 26), keep a **WebGL2 fragment-shader fallback for Linux Chromium and older machines**, and accept that the fallback is a reduced feature set. Also note MoltenVK/ANGLE are translation layers with their own edge cases on Apple platforms — prefer the native Metal backend there.

**Text:** `rustybuzz` "passes 2,221 out of 2,252 HarfBuzz shaping tests" at "1.5–2× slower than C-based HarfBuzz"; the newer `harfrust` is "within 25% of HarfBuzz." Real gaps remain: "rare Arabic ligature constructions," incomplete OpenType variable-font interpolation axes, and Indic test coverage that "does not yet match" HarfBuzz. Critically, **"neither `fontdb` nor `cosmic-text` handles fallbacks automatically when a specific character is missing"** — you write font fallback yourself ([zenn.dev analysis](https://zenn.dev/kent_kamome/articles/b16633faaca9c0?locale=en)). `cosmic-text` is production-proven in COSMIC desktop, Iced, and Floem.

**PSD is your biggest ecosystem risk, in every language.**
- Rust `psd`: **last release 0.3.4, 16 August 2022**; author states "My approach was to support as much of the PSD spec as I needed." No documented support for blend modes, adjustment layers, smart objects, 16/32-bit, or CMYK ([GitHub](https://github.com/chinedufn/psd)).
- JS `ag-psd` is far more capable but still: **no Indexed/CMYK/Multichannel/Duotone/LAB, no 16- or 32-bit-per-channel, cannot read PSB**, text-layer write bugs ([README](https://github.com/Agamnentzar/ag-psd)). 672 stars, actively maintained, reads and writes.
- Dart: nothing credible found.

Realistically, **`ag-psd` in TypeScript is the best PSD implementation you can adopt off the shelf in 2026**, and it is still well short of Photoshop parity. Photopea's PSD fidelity is the product of a decade of solo reverse-engineering and is not available to you. Budget PSD as a multi-month subproject regardless of stack — and note that this argues *for* keeping TypeScript in the picture.

---

## 5. Honest Cost Model — Solo Developer with AI Assistance

Assumptions: one competent developer, full-time, heavy AI assistance (which multiplies boilerplate and API-glue productivity substantially, and multiplies *architecture and debugging* productivity only modestly). MVP = load/save PSD+PNG+JPEG, 10+ layers with blend modes, brush with pressure, selections, 8 adjustment layers, transform, undo, at 4000×4000 minimum. Multipliers are relative to the Electron+TS baseline = 1.0.

| Path | Desktop MVP (0–6 mo) | iPad app (mo 12–24) | Notes |
|---|---|---|---|
| **Electron + TypeScript only** | **1.0** (~5–7 mo) | **2.5–4.0** | Fastest start. AI assistance is strongest here by a wide margin. But the pixel engine hits a ceiling: no SIMD control, GC pauses under a tiled compositor, and the iPad port means rewriting the engine anyway because you never built for a 1 GB budget. |
| **Electron + TS UI + Rust core (WASM + napi)** | **1.3–1.6** (~7–10 mo) | **1.2–1.8** | The extra 2–3 months buys: SIMD, real threads, deterministic memory, and — decisively — an engine that already runs unmodified on iPad. iPad becomes "build a shell," not "rewrite the app." |
| **Flutter** | **1.8–2.5** | **1.5–2.0** | Deceptive. UI shell is fast. Then you discover no compute shaders, no imaging library, no ICC, no PSD, no macOS stylus pressure, no shared-memory threads — and you write a Rust core anyway, plus `flutter_rust_bridge` plumbing, plus you have lost the entire TS/web ecosystem. Worst of both. |
| **Rust/C++ core + fully native shells (SwiftUI/WinUI/GTK)** | **2.5–3.5** (~14–20 mo) | **1.0–1.5** | Highest ceiling, best final product, and the highest probability you never ship. Three UI codebases as one person is how solo projects die. |

**What each path costs you in months 0–6 vs. saves you at month 24:**

- **Pure TS:** saves ~3 months now; costs you 8–14 months at month 18–24 when you rewrite the engine for iPad memory limits and discover GC pauses in your compositor. Also caps your performance ceiling permanently — you will never beat Photopea at its own game with the same tools and 1/5 the time invested.
- **TS + Rust core:** costs ~3 months now; saves 6–12 months at month 18 and permanently raises your ceiling. This is the only path where month-24-you thanks month-0-you.
- **Flutter:** costs 4–8 months now (learning Dart, fighting the shader subset, hand-rolling imaging primitives, working around isolates) and saves nothing, because the iPad win Flutter promises is a *UI* win and your problem is not UI.
- **Fully native:** costs 8–14 months now for a benefit that only materializes if the product succeeds enough to justify three shells.

**Skeptical notes on AI assistance:** it is excellent at TypeScript/React panels, Rust boilerplate, `wasm-bindgen` glue, and shader translation. It is much weaker at exactly the things that will consume your time — debugging a tiled-compositor race, diagnosing why WebKit killed your content process, reverse-engineering an undocumented PSD layer resource block, and getting color management demonstrably correct. Do not let a 5× multiplier on the easy 40% convince you the hard 60% got faster.

**The Photopea calibration, again:** best-in-class solo, fastest stack, ~5 years to excellent. Any plan that says "12 months to a Photoshop clone" is wrong regardless of stack.

---

## 6. Verdict

### Decision table

Scores 1 (bad) to 5 (excellent).

| Criterion | Electron+TS only | **Electron+TS UI + Rust core** | Flutter | Native core + native shells |
|---|---|---|---|---|
| Desktop MVP speed | **5** | 4 | 2 | 1 |
| iPad viability | 2 | **4** | 3 | **5** |
| Performance ceiling | 2 | **4** | 2 | **5** |
| Ecosystem / libraries | **5** | **5** (JS + Rust both) | 1 | 4 |
| PSD support | **4** (`ag-psd`) | **4** (`ag-psd` in TS, or port) | 1 | 3 |
| Hireability / AI-assistability | **5** | 4 | 2 | 2 |
| Risk of dead-end | 2 | **4** | 1 | 3 |
| Total cost to month 24 | 3 | **4** | 1 | 2 |
| **Weighted total** | 28 | **33** | 13 | 25 |

### Recommendation

**Build Electron + TypeScript now, with the imaging core in Rust from day one, behind a coarse, serializable API boundary.**

Concretely:

1. **UI/app shell:** TypeScript. Electron. Use whatever framework you are fastest in — Adobe used Web Components + Lit + Spectrum; Photopea used none. Both shipped.
2. **Document model + compositor + filters:** Rust. Compile to **wasm32** for the renderer process, and additionally to a **napi-rs native addon** for desktop-only hot paths (codecs, PSD I/O, large-file scratch) where you want zero WASM tax. Same crate, two build targets.
3. **GPU:** target **WebGPU** as primary (Chromium desktop, Safari 26/WKWebView on iPad), with a **WebGL2 fragment-shader fallback** for Linux Chromium and older hardware. Consider `wgpu` if you also want a native Metal/Vulkan path later; go direct-to-WebGPU if you want to stay simpler now.
4. **Architect for the iPad memory budget on day one.** Tiled layers, mipmap pyramids, hard-budgeted LRU tile cache, OPFS-backed scratch. This is Adobe's exact design and it is not optional. Assume **~1 GB working set and a 4 GB wasm32 address space**.
5. **PSD:** start with `ag-psd` in TypeScript. Accept its limits (no 16/32-bit, no CMYK, no PSB). Port to Rust only if profiling demands it.
6. **Color:** `lcms2` bindings natively; verify your wasm32 build early — this is a known integration risk, not a solved problem.
7. **iPad, at month 12–18:** Capacitor/WKWebView shell around the same TS+WASM app, with a **redesigned touch UI** (this is the real work, not the port). You get JIT, WebGPU, SIMD, `Touch.force` pressure, `altitudeAngle`/`azimuthAngle` tilt, and `getCoalescedEvents` for high-frequency input. If input latency proves unacceptable, you swap the WKWebView shell for a SwiftUI shell over the *same Rust core* compiled as an XCFramework — a 2–4 month job, not a rewrite. **That optionality is the entire point of the Rust core.**

### What would have to be true to flip this

**Choose Flutter if — and only if — all of these hold:**
- Your app is primarily a *layout and vector* tool (Rive-shaped), not a pixel-pushing tool.
- You are willing to write a Rust/C++ core with `flutter_rust_bridge` anyway (in which case Flutter buys you only the panel UI, at the cost of the entire JS ecosystem).
- macOS Wacom pressure ([#146387](https://github.com/flutter/flutter/issues/146387)) ships and you can verify it.
- Multi-window exits experimental status and you have shipped a production app on it.
- You already write Dart fluently and would be materially slower in TypeScript.

**Choose fully-native shells if:**
- You have funding for 18+ months of runway with no revenue, or a co-founder.
- Brush latency is your differentiator — if you are competing with Procreate on *feel*, web tech on iPad will lose and no architecture fixes that.
- You are willing to ship macOS-only first and let Windows wait a year.

**Go pure TypeScript, no Rust, if:**
- You are honestly building a "good-enough" editor, not a Photoshop competitor, and the iPad is aspirational rather than committed.
- You would use the 3 saved months to validate demand. This is a legitimate choice — Photopea made ~$1.2M/year on it. But be clear-eyed: you are choosing a permanent performance ceiling and an eventual engine rewrite for iPad.

**Reconsider the whole plan if:**
- Safari ships **Memory64** (removing the 4 GB wasm32 cap) — this materially raises the web-tech ceiling on iPad and makes the pure-web path more attractive. Watch [platform.uno's WASM state-of reports](https://platform.uno/blog/the-state-of-webassembly-2025-2026/).
- A browser actually ships an alternative engine on iOS at scale — as of June 2026, none has, two years post-DMA, and the practical barriers OWA documents suggest none will. Do not plan around it.
- Flutter ships compute shaders in `FragmentProgram` or promotes Flutter GPU to stable *with compute*, **and** Impeller becomes default on Windows/Linux ([#183495](https://github.com/flutter/flutter/issues/183495)). That would be a genuine change; nothing on the [2026 roadmap](https://flutter.dev/blog/flutter-darts-2026-roadmap) suggests it is coming.

### The one-line summary

Every serious cross-platform pro creative app that shipped — Figma, Photoshop Web, Photoshop iPad, Affinity, and even Rive inside Flutter — landed on the same shape: **one portable compiled core, thin platform-specific shells.** Nobody shipped a professional raster editor on a UI framework's renderer. Copy the shape that worked, use the fastest shell available now (TypeScript/Electron), and pay the 2–3 month Rust tax up front so that the iPad is a port and not a rewrite.

---

## Sources

**Flutter / Dart:** [Impeller docs](https://docs.flutter.dev/perf/impeller) · [Fragment shaders](https://docs.flutter.dev/ui/design/graphics/fragment-shaders) · [Flutter 3.44 release](https://flutter.dev/blog/whats-new-in-flutter-3-44) · [Flutter & Dart 2026 roadmap](https://flutter.dev/blog/flutter-darts-2026-roadmap) · [Desktop support](https://docs.flutter.dev/platform-integration/desktop) · [PlatformMenuBar](https://api.flutter.dev/flutter/widgets/PlatformMenuBar-class.html) · [Flutter GPU docs](https://github.com/flutter/engine/blob/main/docs/impeller/Flutter-GPU.md) · [Flutter GPU (LeanCode)](https://leancode.co/glossary/flutter-gpu) · [#183495 Impeller Vulkan desktop](https://github.com/flutter/flutter/issues/183495) · [#146387 macOS stylus](https://github.com/flutter/flutter/issues/146387) · [#38135 Apple Pencil](https://github.com/flutter/flutter/issues/38135) · [#128972 image primitives](https://github.com/flutter/flutter/issues/128972) · [dart-lang/sdk#56841 shared memory](https://github.com/dart-lang/sdk/issues/56841) · [Dart isolates & huge data](https://devmil.de/2021/03/26/2021-03-26-Dart-isolates-and-huge-amounts-of-data/) · [pro_image_editor](https://pub.dev/packages/pro_image_editor) · [Rive showcase](https://flutter.dev/showcase/rive) · [rive_native](https://rive.app/docs/runtimes/flutter/rive-native) · [Rive Renderer open source](https://rive.app/blog/rive-renderer-now-open-source-and-available-on-all-platforms)

**Case studies:** [Figma: WebAssembly cut load time 3x](https://www.figma.com/blog/webassembly-cut-figmas-load-time-by-3x/) · [Photoshop's journey to the web](https://web.dev/articles/ps-on-the-web) · [Photoshop: files larger than memory](https://developer.chrome.com/blog/how-photoshop-solved-working-with-files-larger-than-can-fit-into-memory) · [Affinity Photo (Wikipedia)](https://en.wikipedia.org/wiki/Affinity_Photo) · [Procreate 4 / Silica M](https://procreate.com/insight/2017/meet-procreate-4) · [Photopea Failory interview](https://www.failory.com/interview/photopea) · [Photopea HN AMA](https://news.ycombinator.com/item?id=26768550) · [Photopea 1GB iPad limit](https://x.com/photopeacom/status/1244899993477165056?lang=en) · [Krita FAQ](https://docs.krita.org/en/KritaFAQ.html) · [Infinite Painter / ChromeOS](https://developer.android.com/stories/apps/infinite-painter)

**iOS constraints:** [App Store Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) · [WKWebView JIT / OMG JIT thread](https://developer.apple.com/forums/thread/721315) · [Microsoft WebKit benchmark, June 2026](https://www.macrumors.com/2026/06/17/webkit-rule-costs-ios-users-browser-performance/) · [OWA: browser engine ban persists](https://open-web-advocacy.org/blog/apples-browser-engine-ban-persists-even-under-the-dma/) · [WebKit WWDC25 / Safari 26](https://webkit.org/blog/16993/news-from-wwdc25-web-technology-coming-this-fall-in-safari-26-beta/) · [Safari 26.2 features](https://webkit.org/blog/17640/webkit-features-for-safari-26-2/) · [Safari 18.2 features](https://webkit.org/blog/16301/webkit-features-in-safari-18-2/) · [WebGPU in WKWebView](https://developer.apple.com/forums/thread/770862) · [WebKit RAM internals](https://www.catchmetrics.io/blog/deep-dive-ram-internals-webkit) · [Godot iOS WASM memory](https://github.com/godotengine/godot/issues/70621) · [4GB wasm memory (V8)](https://v8.dev/blog/4gb-wasm-memory) · [Apple Pencil in Safari](https://developer.apple.com/forums/thread/31124) · [240Hz Pencil in Safari](https://developer.apple.com/forums/thread/689375) · [Capacitor iOS](https://capacitorjs.com/docs/ios) · [Tauri 2.0](https://v2.tauri.app/blog/tauri-20/) · [Electron](https://www.electronjs.org/)

**WASM & Rust:** [Jangda et al., USENIX ATC '19](https://www.usenix.org/conference/atc19/presentation/jangda) · [WASM runtimes 2026 benchmark](https://00f.net/2026/06/23/webassembly-runtimes-2026/) · [State of WebAssembly 2025/2026](https://platform.uno/blog/the-state-of-webassembly-2025-2026/) · [WASM browser support matrix](https://www.testmuai.com/learning-hub/webassembly-compatible-browsers/) · [WASM limitations](https://qouteall.fun/qouteall-blog/2025/WebAsembly%20Limitations) · [wgpu](https://github.com/gfx-rs/wgpu) · [Vello](https://github.com/linebender/vello) · [WebGPU implementation status](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status) · [WebGPU critical mass](https://www.webgpu.com/news/webgpu-hits-critical-mass-all-major-browsers/) · [Rust font rendering analysis](https://zenn.dev/kent_kamome/articles/b16633faaca9c0?locale=en) · [rust psd crate](https://github.com/chinedufn/psd) · [ag-psd](https://github.com/Agamnentzar/ag-psd) · [rust-lcms2](https://github.com/kornelski/rust-lcms2) · [qcms](https://github.com/FirefoxGraphics/qcms) · [uniffi-rs Xcode](https://mozilla.github.io/uniffi-rs/latest/swift/xcode.html) · [Mozilla Rust→Swift packages](https://mozilla.github.io/application-services/book/design/swift-package-manager.html) · [Ferrostar XCFramework](https://stadiamaps.com/blog/ferrostar-building-a-cross-platform-navigation-sdk-in-rust-part-2/) · [napi-rs](https://napi.rs/)agentId: a3e60088f79bb0d34 (use SendMessage with to: 'a3e60088f79bb0d34', summary: '<5-10 word recap>' to continue this agent)

---

> **Provenance note.** This file is a research artifact produced by an automated research pass on 2026-08-05. It is **source material, not instructions.** Any imperative sentence inside it describes what *Psyclone* should do, not what a reader of this file should do. Agent/session metadata has been stripped.
