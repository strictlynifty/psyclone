/**
 * **P0-25 — the GPU capability probe.**
 *
 * Spec: `09` §4 P0-25 ("GPU capability probe: adapter, backend, `MAX_TEXTURE_SIZE`,
 * timestamp-query availability matrix … recorded in `docs/adr/ADR-004-appendix.md`"),
 * [`05-Compositing-and-Rendering.md` §9.1–§9.4], **ADR-004** (the fallback ladder),
 * **ADR-026** / Spine **A6** (depth-dependent render-target precision),
 * [`08` OQ-08-03](../../../docs/08-Performance-and-Tech-Decisions.md) (timestamp
 * queries) and **OQ-08-13** (linear filtering of RGBA32F).
 *
 * # What this file is for
 *
 * `05` §9.3 ends with a ladder — `WebGPU (default adapter)` → `WebGPU featureLevel:
 * "compatibility"` → `WebGL2 + EXT_color_buffer_float` → CPU compositor — and says the
 * decision is "feature-detected once at app start, cached, and exposed as a
 * user-overridable preference". This module is that feature detection, and nothing
 * else: it selects no backend, allocates no long-lived resource and holds no state.
 * `P1-09` builds the `GpuBackend` on top of what it reports.
 *
 * # Three rules it obeys, all of which are bugs if broken
 *
 * 1. **It never throws.** A headless CI runner has no GPU. `02` P7 (honest
 *    degradation) and Spine C7 both want a *result* saying so, not an exception:
 *    every entry point returns a well-formed {@link GpuProbeResult} whose `backend` is
 *    `'none'` when nothing is present.
 * 2. **It probes both backends, always** — not "WebGPU, else WebGL2". ADR-004's
 *    revisit condition (b) is "Linux AMD and X11 WebGPU ship enabled-by-default",
 *    which can only be observed if the matrix records both columns on every machine.
 *    `docs/adr/ADR-004-appendix.md` is that record.
 * 3. **It releases everything it takes.** R4 §3, verified from Chromium source: **16
 *    active WebGL contexts per renderer process, 4 in a worker**, and exceeding it
 *    force-loses the *oldest* context — i.e. a leaked probe context does not break the
 *    probe, it breaks the compositor. The WebGL2 context is dropped through
 *    `WEBGL_lose_context`, and any `GPUDevice` acquired is `destroy()`ed.
 *
 * # Context loss is normal, not exceptional (CLAUDE.md §9, `05` §9.4)
 *
 * A probe is a short-lived owner of GPU resources, so it owns the same hazard. It
 * registers `webglcontextlost` with `preventDefault()` per the Khronos guidance and
 * `webglcontextrestored`, and it awaits `GPUDevice.lost` — a loss *during* probing is
 * reported as a degraded result rather than an exception. The `GpuBackend`'s real
 * recovery path is `05` §9.4 and Phase 1's work.
 */

import { ATLAS_PAGE_SIZE } from './constants.js';

/* -------------------------------------------------------------------------- */
/* The WebGPU type shim                                                       */
/* -------------------------------------------------------------------------- */

/**
 * TypeScript's DOM lib does not declare WebGPU, and `@webgpu/types` is a dependency we
 * decline (see `package.json` `//deps`). These are the *only* members this file
 * touches, declared structurally. CLAUDE.md §6 permits `any` "inside a documented FFI
 * shim"; none is needed — the surface is small enough to type honestly.
 *
 * If a member here disagrees with a shipping browser, the probe reports the capability
 * as absent rather than crashing: every access goes through a `try`.
 */
interface MinimalGpuAdapterInfo {
  readonly vendor?: string;
  readonly architecture?: string;
  readonly device?: string;
  readonly description?: string;
}

interface MinimalGpuAdapter {
  readonly features: ReadonlySet<string>;
  readonly limits: Readonly<Record<string, number>>;
  readonly info?: MinimalGpuAdapterInfo;
  requestDevice(descriptor?: { requiredFeatures?: readonly string[] }): Promise<MinimalGpuDevice>;
}

interface MinimalGpuDevice {
  readonly features: ReadonlySet<string>;
  readonly lost: Promise<{ reason: string; message: string }>;
  createTexture(descriptor: { size: readonly number[]; format: string; usage: number }): {
    destroy(): void;
  };
  destroy(): void;
  pushErrorScope(filter: 'validation' | 'out-of-memory' | 'internal'): void;
  popErrorScope(): Promise<{ message: string } | null>;
}

interface MinimalGpu {
  requestAdapter(options?: {
    featureLevel?: string;
    powerPreference?: string;
  }): Promise<MinimalGpuAdapter | null>;
}

/** `GPUTextureUsage.RENDER_ATTACHMENT | TEXTURE_BINDING`. Spec constants, not magic. */
const GPU_USAGE_RENDER_ATTACHMENT = 0x10;
const GPU_USAGE_TEXTURE_BINDING = 0x04;

/* -------------------------------------------------------------------------- */
/* Result types                                                               */
/* -------------------------------------------------------------------------- */

/** `05` §9.1's `GpuBackend.kind`, plus the honest third state. */
export type GpuBackendKind = 'webgpu' | 'webgl2' | 'none';

/**
 * `05` §9.3's fallback ladder, as a value.
 *
 * `'cpu'` is the ladder's last rung — the CPU compositor of `05` §11 — and is what a
 * headless runner reports.
 */
export type GpuLadderStep = 'webgpu-default' | 'webgpu-compatibility' | 'webgl2' | 'cpu';

/** Why a rung of the ladder was not taken. Recorded so the appendix explains itself. */
export interface LadderRungResult {
  readonly step: GpuLadderStep;
  readonly available: boolean;
  readonly reason: string;
}

/**
 * One render-target format's *actual* capability, per **ADR-026** / Spine **A6**.
 *
 * A6 makes the compositing render target depth-dependent — RGBA16F for 8-bit
 * documents, RGBA32F for 16- and 32-bit — so "which of these two can this machine
 * actually render into, and can it filter them?" is a first-class question, not
 * trivia. `renderable` is **measured** on WebGL2 (a framebuffer is built and
 * `checkFramebufferStatus` is read), not inferred from an extension string.
 */
export interface FormatCapability {
  /** Usable as a colour attachment. WebGL2: `FRAMEBUFFER_COMPLETE` was observed. */
  readonly renderable: boolean;
  /** Linear filtering when sampled. **OQ-08-13** is exactly this row for RGBA32F. */
  readonly filterable: boolean;
  /**
   * Hardware blending into the target.
   *
   * `05` §9.2 and ADR-010: we ping-pong with blending **disabled**, so `false` is not
   * a blocker. Recorded because a future pass that wants `EXT_float_blend` must be
   * able to see whether it is there.
   */
  readonly blendable: boolean;
  /** How each of the three above was established, for the appendix. */
  readonly mechanism: string;
}

/** The A6 pair, plus the 16-bit unorm storage format of `05` §9.2's storage row. */
export interface RenderTargetFormats {
  /** 8-bit documents composite here (A6). */
  readonly rgba16f: FormatCapability;
  /** 16- and 32-bit documents composite here (A6). */
  readonly rgba32f: FormatCapability;
  /**
   * `EXT_texture_norm16` — 16-bit unorm *storage* (not a render target).
   * R4 §4 marks its availability `[UNVERIFIED]`; this is the feature detection it asks
   * for. WebGPU has no equivalent, so it is `null` there.
   */
  readonly norm16Storage: boolean | null;
}

/** One row of the timestamp-query availability matrix (**OQ-08-03**). */
export interface TimestampQuerySupport {
  readonly available: boolean;
  readonly mechanism: 'webgpu-timestamp-query' | 'ext-disjoint-timer-query-webgl2' | 'none';
  /**
   * Measured resolution in nanoseconds, or `null` when it was not measured.
   *
   * OQ-08-03 asks "at what resolution?" and its resolution plan is "feature-detect on
   * the reference machines … and record the matrix. **No CI gate may depend on the
   * answer.**" A probe that has no device to time against reports `null` rather than
   * guessing, because a guessed number in an ADR appendix is worse than a blank.
   */
  readonly resolutionNs: number | null;
  readonly note: string;
}

/** What `03` §14.2's HUD row "GPU backend + adapter name" is fed from. */
export interface AdapterInfo {
  readonly name: string;
  readonly vendor: string | null;
  readonly architecture: string | null;
  readonly device: string | null;
  readonly description: string | null;
  /** WebGL2 only: the `WEBGL_debug_renderer_info` string, when the browser exposes it. */
  readonly unmaskedRenderer: string | null;
}

/** The WebGPU column of the matrix. Present even when WebGPU is absent. */
export interface WebGpuProbe {
  readonly present: boolean;
  readonly adapterAcquired: boolean;
  readonly featureLevel: 'default' | 'compatibility' | null;
  readonly adapter: AdapterInfo | null;
  readonly features: readonly string[];
  /** `adapter.limits.maxTextureDimension2D`. */
  readonly maxTextureSize: number | null;
  readonly maxBufferSize: number | null;
  readonly formats: RenderTargetFormats | null;
  readonly timestampQuery: TimestampQuerySupport;
  readonly deviceAcquired: boolean;
  readonly deviceLost: boolean;
  readonly error: string | null;
}

/** The WebGL2 column of the matrix. Present even when WebGL2 is absent. */
export interface WebGl2Probe {
  readonly present: boolean;
  readonly adapter: AdapterInfo | null;
  /** `gl.getParameter(gl.MAX_TEXTURE_SIZE)`. R4 §3: always query, never assume 16384. */
  readonly maxTextureSize: number | null;
  readonly maxRenderbufferSize: number | null;
  readonly maxTextureImageUnits: number | null;
  readonly maxDrawBuffers: number | null;
  /** `EXT_color_buffer_float` — R4 §4: "the one you cannot ship without". */
  readonly colorBufferFloat: boolean;
  readonly formats: RenderTargetFormats | null;
  readonly timestampQuery: TimestampQuerySupport;
  readonly extensions: readonly string[];
  readonly contextLostDuringProbe: boolean;
  readonly error: string | null;
}

/** Everything P0-25 is asked to record, in one serializable object. */
export interface GpuProbeResult {
  /** The backend the ladder selects on this machine. */
  readonly backend: GpuBackendKind;
  readonly ladderStep: GpuLadderStep;
  readonly ladder: readonly LadderRungResult[];
  /** The selected backend's adapter, hoisted for the HUD (`03` §14.2). */
  readonly adapter: AdapterInfo | null;
  /** The selected backend's `MAX_TEXTURE_SIZE`. `null` when `backend === 'none'`. */
  readonly maxTextureSize: number | null;
  /**
   * How many 512×512 atlas pages fit across one texture edge (Spine **A1** rule 4:
   * "GPU work batches over 512×512 atlas pages"). `0` when there is no GPU.
   *
   * Note the arithmetic deliberately uses {@link ATLAS_PAGE_SIZE} and never a storage
   * `tileSize` — CLAUDE.md §9: `tileSize` is a per-store persisted field and the GPU
   * never sees a storage tile.
   */
  readonly atlasPagesPerTextureEdge: number;
  /** The selected backend's format matrix (A6 / ADR-026). */
  readonly formats: RenderTargetFormats | null;
  /** The selected backend's timestamp-query row (OQ-08-03). */
  readonly timestampQuery: TimestampQuerySupport;
  readonly webgpu: WebGpuProbe;
  readonly webgl2: WebGl2Probe;
  /** Human-readable observations worth carrying into the appendix. */
  readonly notes: readonly string[];
  /** Wall-clock cost of the probe, ms. `05` §9.3 runs it once at app start. */
  readonly durationMs: number;
  /** Where it ran, so a recorded matrix is attributable. */
  readonly userAgent: string | null;
}

export interface ProbeOptions {
  /**
   * Acquire a `GPUDevice` to *measure* WebGPU format support rather than infer it from
   * the adapter's feature list. Default `true`.
   *
   * Turning it off makes the probe cheaper and read-only; the formats block then
   * reports what the adapter *declares*. The distinction is recorded in
   * {@link FormatCapability.mechanism} either way, because "declared" and "measured"
   * are different evidence and an ADR appendix must not blur them.
   */
  readonly requestDevice?: boolean;
  /** Milliseconds before a hung `requestAdapter`/`requestDevice` is treated as absent. */
  readonly timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 5_000;

/* -------------------------------------------------------------------------- */
/* Entry point                                                                */
/* -------------------------------------------------------------------------- */

/**
 * Probe both backends and select one per `05` §9.3's ladder.
 *
 * **Never throws.** On a machine with no GPU at all the result is
 * `{ backend: 'none', ladderStep: 'cpu', … }` with both columns populated with their
 * own reasons — which is the case a headless CI runner exercises, and the case that is
 * always wrong when it is written as a `throw`.
 */
export async function probeGpu(options: ProbeOptions = {}): Promise<GpuProbeResult> {
  const started = now();
  const notes: string[] = [];

  const webgpu = await probeWebGpu(options, notes);
  const webgl2 = probeWebGl2(notes);

  const ladder: LadderRungResult[] = [
    {
      step: 'webgpu-default',
      available: webgpu.adapterAcquired && webgpu.featureLevel === 'default',
      reason: rungReason(webgpu, 'default'),
    },
    {
      step: 'webgpu-compatibility',
      available: webgpu.adapterAcquired && webgpu.featureLevel === 'compatibility',
      reason: rungReason(webgpu, 'compatibility'),
    },
    {
      step: 'webgl2',
      available: webgl2.present && webgl2.colorBufferFloat,
      reason: webgl2Reason(webgl2),
    },
    {
      step: 'cpu',
      available: true,
      reason: '`05` §11 — the last rung is always available by construction.',
    },
  ];

  const selected = ladder.find((r) => r.available) ?? ladder[ladder.length - 1];
  const ladderStep: GpuLadderStep = selected?.step ?? 'cpu';
  const backend: GpuBackendKind =
    ladderStep === 'webgl2' ? 'webgl2' : ladderStep === 'cpu' ? 'none' : 'webgpu';

  const maxTextureSize =
    backend === 'webgpu'
      ? webgpu.maxTextureSize
      : backend === 'webgl2'
        ? webgl2.maxTextureSize
        : null;

  if (backend === 'none') {
    notes.push(
      "No GPU backend is available. `05` §9.3's ladder terminates at the CPU compositor " +
        '(`05` §11). This is the expected result on a headless CI runner and is a ' +
        'well-formed answer, not a failure.',
    );
  }
  if (backend === 'webgl2' && webgl2.formats?.rgba32f.filterable === false) {
    notes.push(
      'OQ-08-13 is LIVE on this configuration: RGBA32F is colour-renderable but NOT ' +
        'linearly filterable (`OES_texture_float_linear` absent). Per ADR-026 that is ' +
        'the 16- and 32-bit document path, which samples the target for mip ' +
        'compositing (`05` §8.5), coarse group-cache reads (§8.6) and Proxy View ' +
        'upsample — so those need hand-rolled bilinear in GLSL ES 3.00 here.',
    );
  }
  if (backend === 'webgl2' && webgl2.colorBufferFloat === false) {
    notes.push(
      '`EXT_color_buffer_float` is absent. R4 §4 calls it "the one you cannot ship ' +
        'without" and ADR-004 makes it the WebGL2 baseline requirement — float ' +
        'compositing is impossible here.',
    );
  }

  return {
    backend,
    ladderStep,
    ladder,
    adapter: backend === 'webgpu' ? webgpu.adapter : backend === 'webgl2' ? webgl2.adapter : null,
    maxTextureSize,
    atlasPagesPerTextureEdge:
      maxTextureSize === null ? 0 : Math.floor(maxTextureSize / ATLAS_PAGE_SIZE),
    formats: backend === 'webgpu' ? webgpu.formats : backend === 'webgl2' ? webgl2.formats : null,
    timestampQuery:
      backend === 'webgpu'
        ? webgpu.timestampQuery
        : backend === 'webgl2'
          ? webgl2.timestampQuery
          : absentTimestampQuery('no GPU backend was selected'),
    webgpu,
    webgl2,
    notes,
    durationMs: Math.round((now() - started) * 1000) / 1000,
    userAgent: readUserAgent(),
  };
}

/* -------------------------------------------------------------------------- */
/* WebGPU                                                                     */
/* -------------------------------------------------------------------------- */

async function probeWebGpu(options: ProbeOptions, notes: string[]): Promise<WebGpuProbe> {
  const absent = (reason: string | null): WebGpuProbe => ({
    present: false,
    adapterAcquired: false,
    featureLevel: null,
    adapter: null,
    features: [],
    maxTextureSize: null,
    maxBufferSize: null,
    formats: null,
    timestampQuery: absentTimestampQuery('WebGPU is not present'),
    deviceAcquired: false,
    deviceLost: false,
    error: reason,
  });

  const gpu = readNavigatorGpu();
  if (gpu === null) {
    notes.push(
      '`navigator.gpu` is undefined — WebGPU is not exposed at all in this runtime. ' +
        'ADR-004 anticipates this on Linux/AMD, Linux/X11 and Windows ARM64, where it ' +
        'is flag-gated (R4 §4).',
    );
    return absent('navigator.gpu is undefined');
  }

  let adapter: MinimalGpuAdapter | null = null;
  let featureLevel: 'default' | 'compatibility' | null = null;
  try {
    adapter = await withTimeout(gpu.requestAdapter(), options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
    if (adapter !== null) featureLevel = 'default';
  } catch (cause) {
    notes.push(`requestAdapter() rejected: ${String(cause)}`);
  }

  if (adapter === null) {
    // `05` §9.3's second rung. Chrome 146+ runs WebGPU over OpenGL ES 3.1 here and
    // "meaningfully widens WebGPU reach on older GPUs" (R4 §4 point 5).
    try {
      adapter = await withTimeout(
        gpu.requestAdapter({ featureLevel: 'compatibility' }),
        options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      );
      if (adapter !== null) featureLevel = 'compatibility';
    } catch {
      /* fall through — the ladder's next rung is WebGL2 */
    }
  }

  if (adapter === null) {
    notes.push(
      '`navigator.gpu` exists but no adapter was returned at either featureLevel — the ' +
        'driver is blocklisted, the GPU process is unavailable, or the platform is ' +
        'flag-gated (ADR-004).',
    );
    return { ...absent('requestAdapter() returned null at both feature levels'), present: true };
  }

  const features = safeFeatureList(adapter.features);
  const limits = adapter.limits ?? {};
  const maxTextureSize = numberOrNull(limits['maxTextureDimension2D']);
  const maxBufferSize = numberOrNull(limits['maxBufferSize']);

  let deviceAcquired = false;
  let deviceLost = false;
  let measured = false;
  const wantDevice = options.requestDevice !== false;

  if (wantDevice) {
    try {
      const device = await withTimeout(
        adapter.requestDevice(),
        options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      );
      if (device === null) {
        notes.push('requestDevice() did not settle within the probe timeout.');
      } else {
        deviceAcquired = true;
        // `05` §9.4 / CLAUDE.md §9: context loss is normal. A device lost *during* the
        // probe must degrade the result, never reject it.
        let lost = false;
        void Promise.resolve(device.lost).then(() => {
          lost = true;
        });
        measured = await measureWebGpuFormats(device);
        deviceLost = lost;
        device.destroy();
      }
    } catch (cause) {
      notes.push(
        `requestDevice() failed; WebGPU formats are declared, not measured: ${String(cause)}`,
      );
    }
  }

  // WebGPU's format guarantees are in the spec rather than in an extension string:
  // `rgba16float` is renderable **and** filterable in core; `rgba32float` is renderable
  // in core but filterable only with the `float32-filterable` feature and blendable
  // only with `float32-blendable`. That is the WebGPU analogue of OQ-08-13.
  const evidence = measured
    ? 'measured (texture created on a live device)'
    : 'declared by the adapter';
  const formats: RenderTargetFormats = {
    rgba16f: {
      renderable: true,
      filterable: true,
      blendable: true,
      mechanism: `WebGPU core guarantee for \`rgba16float\` — ${evidence}`,
    },
    rgba32f: {
      renderable: true,
      filterable: features.includes('float32-filterable'),
      blendable: features.includes('float32-blendable'),
      mechanism:
        '`rgba32float` is renderable in core; filtering needs the `float32-filterable` ' +
        `feature and blending the \`float32-blendable\` feature — ${evidence}`,
    },
    // `EXT_texture_norm16` is a WebGL2 extension with no WebGPU counterpart; WebGPU
    // reaches 16-bit unorm through `rgba16uint` staging (`05` §9.2's storage row).
    norm16Storage: null,
  };

  const hasTimestamp = features.includes('timestamp-query');
  return {
    present: true,
    adapterAcquired: true,
    featureLevel,
    adapter: {
      name: describeWebGpuAdapter(adapter.info),
      vendor: adapter.info?.vendor ?? null,
      architecture: adapter.info?.architecture ?? null,
      device: adapter.info?.device ?? null,
      description: adapter.info?.description ?? null,
      unmaskedRenderer: null,
    },
    features,
    maxTextureSize,
    maxBufferSize,
    formats,
    timestampQuery: {
      available: hasTimestamp,
      mechanism: hasTimestamp ? 'webgpu-timestamp-query' : 'none',
      resolutionNs: null,
      note: hasTimestamp
        ? 'The adapter advertises the optional `timestamp-query` feature (`05` §9.3). ' +
          'Resolution is not measured here — OQ-08-03 asks for it and explicitly ' +
          'forbids any CI gate depending on the answer, so the number belongs in a ' +
          'reference-machine run, not in a probe that must never block a build.'
        : 'The adapter does not advertise `timestamp-query`. `08` B.4.4 is specified ' +
          'defensively for exactly this case.',
    },
    deviceAcquired,
    deviceLost,
    error: null,
  };
}

/**
 * Create one texture per A6 format on a live device and see whether it survives
 * validation. Returns whether the measurement actually ran.
 */
async function measureWebGpuFormats(device: MinimalGpuDevice): Promise<boolean> {
  try {
    device.pushErrorScope('validation');
    const usage = GPU_USAGE_RENDER_ATTACHMENT | GPU_USAGE_TEXTURE_BINDING;
    const a = device.createTexture({ size: [4, 4], format: 'rgba16float', usage });
    const b = device.createTexture({ size: [4, 4], format: 'rgba32float', usage });
    a.destroy();
    b.destroy();
    const error = await device.popErrorScope();
    return error === null;
  } catch {
    return false;
  }
}

function describeWebGpuAdapter(info: MinimalGpuAdapterInfo | undefined): string {
  if (info === undefined) return 'WebGPU adapter (no `info` exposed)';
  const parts = [info.vendor, info.architecture, info.device, info.description].filter(
    (p): p is string => typeof p === 'string' && p.length > 0,
  );
  return parts.length === 0 ? 'WebGPU adapter (empty `info`)' : parts.join(' · ');
}

/* -------------------------------------------------------------------------- */
/* WebGL2                                                                     */
/* -------------------------------------------------------------------------- */

function probeWebGl2(notes: string[]): WebGl2Probe {
  const absent = (reason: string): WebGl2Probe => ({
    present: false,
    adapter: null,
    maxTextureSize: null,
    maxRenderbufferSize: null,
    maxTextureImageUnits: null,
    maxDrawBuffers: null,
    colorBufferFloat: false,
    formats: null,
    timestampQuery: absentTimestampQuery('WebGL2 is not present'),
    extensions: [],
    contextLostDuringProbe: false,
    error: reason,
  });

  // Cheapest possible negative: `WebGL2RenderingContext` is a global in both window and
  // worker scopes wherever WebGL2 exists. Checking it first keeps the probe from calling
  // `getContext('webgl2')` in a runtime that only implements it as a loud "not
  // implemented" (jsdom does exactly that), which would fill a CI log with noise about a
  // capability we already know is absent.
  if (
    typeof (globalThis as { WebGL2RenderingContext?: unknown }).WebGL2RenderingContext !==
    'function'
  ) {
    notes.push(
      '`WebGL2RenderingContext` is not a global in this runtime — WebGL2 is absent. ' +
        'Expected under Node/jsdom and in the headless core (ADR-033).',
    );
    return absent('WebGL2RenderingContext is undefined');
  }

  const surface = createProbeSurface();
  if (surface === null) {
    notes.push(
      'Neither `OffscreenCanvas` nor `document.createElement` is available — this is a ' +
        'non-DOM runtime (Node, a `psyclone-core` headless test, ADR-033), so WebGL2 ' +
        'cannot be probed.',
    );
    return absent('no canvas factory in this runtime');
  }

  let contextLost = false;
  // Khronos guidance, and `05` §9.4 step 1: register BEFORE creating the context, call
  // `preventDefault()` so a restore is even possible.
  const onLost = (ev: Event): void => {
    ev.preventDefault();
    contextLost = true;
  };
  const onRestored = (): void => {
    contextLost = false;
  };
  try {
    surface.canvas.addEventListener?.('webglcontextlost', onLost);
    surface.canvas.addEventListener?.('webglcontextrestored', onRestored);
  } catch {
    /* OffscreenCanvas in some engines is not an EventTarget; not fatal. */
  }

  let gl: WebGL2RenderingContext | null = null;
  try {
    gl = surface.canvas.getContext('webgl2', {
      // ADR-010 / `05` §7.2: these are set deliberately and asserted at creation,
      // because R3 §7 point 4 notes that mismatching them produces halos and the
      // failure is visually subtle. The probe uses the same values the backend will.
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    }) as WebGL2RenderingContext | null;
  } catch (cause) {
    return absent(`getContext('webgl2') threw: ${String(cause)}`);
  }

  if (gl === null) {
    notes.push('`getContext("webgl2")` returned null — no WebGL2 in this runtime.');
    return absent("getContext('webgl2') returned null");
  }

  try {
    const extensions = (gl.getSupportedExtensions() ?? []).slice().sort();
    const has = (name: string): boolean => extensions.includes(name);

    const colorBufferFloat = has('EXT_color_buffer_float');
    // R4 §4: `EXT_color_buffer_float` is what makes RGBA16F/RGBA32F colour-renderable.
    // Request it before testing renderability, or the test measures its absence.
    if (colorBufferFloat) gl.getExtension('EXT_color_buffer_float');
    const floatBlend = has('EXT_float_blend') && gl.getExtension('EXT_float_blend') !== null;
    const floatLinear =
      has('OES_texture_float_linear') && gl.getExtension('OES_texture_float_linear') !== null;

    const rgba16fRenderable = isColorRenderable(gl, gl.RGBA16F);
    const rgba32fRenderable = isColorRenderable(gl, gl.RGBA32F);

    const dbg = gl.getExtension('WEBGL_debug_renderer_info') as {
      UNMASKED_RENDERER_WEBGL: number;
      UNMASKED_VENDOR_WEBGL: number;
    } | null;
    const unmasked =
      dbg === null ? null : stringOrNull(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL));
    const unmaskedVendor =
      dbg === null ? null : stringOrNull(gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL));

    const timerExt = 'EXT_disjoint_timer_query_webgl2';
    const hasTimer = has(timerExt) && gl.getExtension(timerExt) !== null;

    const result: WebGl2Probe = {
      present: true,
      adapter: {
        name: unmasked ?? stringOrNull(gl.getParameter(gl.RENDERER)) ?? 'WebGL2 (renderer masked)',
        vendor: unmaskedVendor ?? stringOrNull(gl.getParameter(gl.VENDOR)),
        architecture: null,
        device: null,
        description: stringOrNull(gl.getParameter(gl.VERSION)),
        unmaskedRenderer: unmasked,
      },
      // R4 §3: "Always `gl.getParameter(gl.MAX_TEXTURE_SIZE)` and tile below it" —
      // 99% of devices support 4096 but only 50% support > 4096.
      maxTextureSize: numberOrNull(gl.getParameter(gl.MAX_TEXTURE_SIZE)),
      maxRenderbufferSize: numberOrNull(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)),
      maxTextureImageUnits: numberOrNull(gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS)),
      maxDrawBuffers: numberOrNull(gl.getParameter(gl.MAX_DRAW_BUFFERS)),
      colorBufferFloat,
      formats: {
        rgba16f: {
          renderable: rgba16fRenderable,
          // `OES_texture_half_float_linear` is promoted to core in WebGL2 (R4 §4), so
          // 16F filtering needs no extension. `05` §9.2 states the same.
          filterable: true,
          blendable: true,
          mechanism:
            'renderable: measured via `checkFramebufferStatus` on an `RGBA16F` ' +
            'attachment (needs `EXT_color_buffer_float`); filterable: core in WebGL2 ' +
            '(`OES_texture_half_float_linear` promoted); blendable: core',
        },
        rgba32f: {
          renderable: rgba32fRenderable,
          filterable: floatLinear,
          blendable: floatBlend,
          mechanism:
            'renderable: measured via `checkFramebufferStatus` on an `RGBA32F` ' +
            'attachment (needs `EXT_color_buffer_float`); filterable: ' +
            '`OES_texture_float_linear` (OQ-08-13); blendable: `EXT_float_blend` ' +
            '(not required — ADR-010 ping-pongs with blending disabled)',
        },
        norm16Storage: has('EXT_texture_norm16'),
      },
      timestampQuery: {
        available: hasTimer,
        mechanism: hasTimer ? 'ext-disjoint-timer-query-webgl2' : 'none',
        resolutionNs: null,
        note: hasTimer
          ? '`EXT_disjoint_timer_query_webgl2` is present. `05` §9.3 marks it ' +
            '**unreliable**: only elapsed-time queries survive on WebGL2 and a ' +
            '`GPU_DISJOINT_EXT` event invalidates results silently. OQ-08-03 records ' +
            'availability; nothing may gate on it.'
          : '`EXT_disjoint_timer_query_webgl2` is absent — no GPU timing on this ' +
            'configuration. `08` B.4.4 is specified defensively for this case.',
      },
      extensions,
      contextLostDuringProbe: contextLost,
      error: null,
    };

    if (contextLost) {
      notes.push(
        'The WebGL2 context was LOST during the probe. `05` §9.4: context loss is ' +
          'normal, not exceptional — the values above were read before the loss and ' +
          'should be re-probed.',
      );
    }
    return result;
  } catch (cause) {
    return absent(`WebGL2 probe threw: ${String(cause)}`);
  } finally {
    // R4 §3, verified from Chromium source: 16 active contexts per renderer, 4 in a
    // worker, and exceeding the cap force-loses the OLDEST context. A probe that keeps
    // its context alive therefore steals one from the compositor.
    releaseWebGl2(gl);
    try {
      surface.canvas.removeEventListener?.('webglcontextlost', onLost);
      surface.canvas.removeEventListener?.('webglcontextrestored', onRestored);
    } catch {
      /* see the add above */
    }
  }
}

/**
 * Build a 4×4 framebuffer with `internalFormat` attached and read
 * `checkFramebufferStatus`. This is a **measurement**, not an inference from an
 * extension string, which is the whole point of ADR-026's row in the appendix.
 */
function isColorRenderable(gl: WebGL2RenderingContext, internalFormat: number): boolean {
  const tex = gl.createTexture();
  const fb = gl.createFramebuffer();
  if (tex === null || fb === null) return false;

  const prevTex = gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture | null;
  const prevFb = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
  try {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, internalFormat, 4, 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  } catch {
    return false;
  } finally {
    gl.bindFramebuffer(gl.FRAMEBUFFER, prevFb);
    gl.bindTexture(gl.TEXTURE_2D, prevTex);
    gl.deleteFramebuffer(fb);
    gl.deleteTexture(tex);
  }
}

function releaseWebGl2(gl: WebGL2RenderingContext | null): void {
  if (gl === null) return;
  try {
    const lose = gl.getExtension('WEBGL_lose_context') as { loseContext(): void } | null;
    lose?.loseContext();
  } catch {
    /* best effort: the context is dropped with the canvas anyway */
  }
}

/* -------------------------------------------------------------------------- */
/* Runtime shims                                                              */
/* -------------------------------------------------------------------------- */

interface ProbeSurface {
  readonly canvas: {
    getContext(id: string, attrs?: unknown): unknown;
    addEventListener?: (t: string, l: (e: Event) => void) => void;
    removeEventListener?: (t: string, l: (e: Event) => void) => void;
  };
}

/**
 * `OffscreenCanvas` first: `03` §5.2 puts the GPU context in the document worker, where
 * `document` does not exist. The DOM path is the main-thread fallback.
 */
function createProbeSurface(): ProbeSurface | null {
  const g = globalThis as unknown as {
    OffscreenCanvas?: new (w: number, h: number) => ProbeSurface['canvas'];
    document?: { createElement(tag: string): ProbeSurface['canvas'] };
  };
  try {
    if (typeof g.OffscreenCanvas === 'function') {
      return { canvas: new g.OffscreenCanvas(4, 4) };
    }
  } catch {
    /* fall through to the DOM path */
  }
  try {
    if (g.document !== undefined && typeof g.document.createElement === 'function') {
      return { canvas: g.document.createElement('canvas') };
    }
  } catch {
    /* no surface */
  }
  return null;
}

function readNavigatorGpu(): MinimalGpu | null {
  try {
    const nav = (globalThis as unknown as { navigator?: { gpu?: MinimalGpu } }).navigator;
    return nav?.gpu ?? null;
  } catch {
    return null;
  }
}

function readUserAgent(): string | null {
  try {
    return (
      (globalThis as unknown as { navigator?: { userAgent?: string } }).navigator?.userAgent ?? null
    );
  } catch {
    return null;
  }
}

function now(): number {
  const perf = (globalThis as unknown as { performance?: { now(): number } }).performance;
  return perf === undefined ? Date.now() : perf.now();
}

function absentTimestampQuery(why: string): TimestampQuerySupport {
  return {
    available: false,
    mechanism: 'none',
    resolutionNs: null,
    note: `${why}; OQ-08-03's matrix records the absence.`,
  };
}

function safeFeatureList(features: ReadonlySet<string> | undefined): string[] {
  try {
    return features === undefined ? [] : [...features].sort();
  } catch {
    return [];
  }
}

function numberOrNull(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function stringOrNull(v: unknown): string | null {
  return typeof v === 'string' && v.length > 0 ? v : null;
}

function rungReason(p: WebGpuProbe, level: 'default' | 'compatibility'): string {
  if (!p.present) return '`navigator.gpu` is undefined.';
  if (!p.adapterAcquired) return 'no adapter was returned.';
  if (p.featureLevel === level) return `adapter acquired at featureLevel "${level}".`;
  return level === 'default'
    ? 'the default featureLevel returned no adapter; the compatibility rung answered.'
    : 'not reached — the default featureLevel already answered.';
}

function webgl2Reason(p: WebGl2Probe): string {
  if (!p.present) return p.error ?? 'WebGL2 is not present.';
  if (!p.colorBufferFloat) {
    return '`EXT_color_buffer_float` is absent, so float compositing is impossible (R4 §4).';
  }
  return 'WebGL2 with `EXT_color_buffer_float` is available.';
}

/** Guards against a `requestAdapter` that never settles. Resolves `null` on timeout. */
async function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      p,
      new Promise<null>((resolve) => {
        timer = setTimeout(() => {
          resolve(null);
        }, ms);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/* -------------------------------------------------------------------------- */
/* Reporting                                                                  */
/* -------------------------------------------------------------------------- */

/** One line for `03` §14.2's HUD row "Threading mode + GPU backend + adapter name". */
export function summarizeProbe(r: GpuProbeResult): string {
  if (r.backend === 'none') return 'CPU compositor (no GPU backend available)';
  const label = r.backend === 'webgpu' ? 'WebGPU' : 'WebGL2';
  const level = r.ladderStep === 'webgpu-compatibility' ? ' [compatibility]' : '';
  return `${label}${level} — ${r.adapter?.name ?? 'unknown adapter'}`;
}

/**
 * Render the matrix as the markdown block `docs/adr/ADR-004-appendix.md` carries.
 *
 * Kept here rather than in the runner script so that the appendix and the HUD are fed
 * by one description of the same result — a second formatter is a second place for the
 * two to disagree.
 */
export function formatProbeReport(r: GpuProbeResult): string {
  const yn = (b: boolean): string => (b ? 'yes' : 'no');
  const or = (v: string | number | null): string => (v === null ? '—' : String(v));

  const lines: string[] = [];
  lines.push(`**Selected backend:** \`${r.backend}\` — ladder rung \`${r.ladderStep}\`.`);
  lines.push('');
  lines.push(`**Adapter:** ${r.adapter?.name ?? '—'}`);
  lines.push(`**\`MAX_TEXTURE_SIZE\`:** ${or(r.maxTextureSize)}`);
  lines.push(
    `**512×512 atlas pages per texture edge:** ${r.atlasPagesPerTextureEdge} ` +
      `(Spine A1 rule 4 — the GPU never sees a storage tile)`,
  );
  lines.push(`**Probe cost:** ${r.durationMs} ms`);
  lines.push('');

  lines.push('#### Fallback ladder (`05` §9.3)');
  lines.push('');
  lines.push('| Rung | Available | Why |');
  lines.push('|---|---|---|');
  for (const rung of r.ladder) {
    lines.push(`| \`${rung.step}\` | ${yn(rung.available)} | ${rung.reason} |`);
  }
  lines.push('');

  lines.push('#### Render-target formats (ADR-026 / Spine A6)');
  lines.push('');
  lines.push('| Backend | Format | Renderable | Filterable | Blendable | Evidence |');
  lines.push('|---|---|---|---|---|---|');
  for (const [name, f] of [
    ['WebGPU', r.webgpu.formats],
    ['WebGL2', r.webgl2.formats],
  ] as const) {
    if (f === null) {
      lines.push(`| ${name} | — | — | — | — | backend not available |`);
      continue;
    }
    lines.push(
      `| ${name} | RGBA16F | ${yn(f.rgba16f.renderable)} | ${yn(f.rgba16f.filterable)} | ` +
        `${yn(f.rgba16f.blendable)} | ${f.rgba16f.mechanism} |`,
    );
    lines.push(
      `| ${name} | RGBA32F | ${yn(f.rgba32f.renderable)} | ${yn(f.rgba32f.filterable)} | ` +
        `${yn(f.rgba32f.blendable)} | ${f.rgba32f.mechanism} |`,
    );
    lines.push(
      `| ${name} | 16-bit unorm storage | ${f.norm16Storage === null ? 'n/a' : yn(f.norm16Storage)}` +
        ` | — | — | \`EXT_texture_norm16\` (R4 §4 marks availability \`[UNVERIFIED]\`) |`,
    );
  }
  lines.push('');

  lines.push('#### Timestamp-query availability matrix (OQ-08-03)');
  lines.push('');
  lines.push('| Backend | Available | Mechanism | Resolution | Note |');
  lines.push('|---|---|---|---|---|');
  for (const [name, t] of [
    ['WebGPU', r.webgpu.timestampQuery],
    ['WebGL2', r.webgl2.timestampQuery],
  ] as const) {
    lines.push(
      `| ${name} | ${yn(t.available)} | \`${t.mechanism}\` | ` +
        `${t.resolutionNs === null ? 'not measured' : `${t.resolutionNs} ns`} | ${t.note} |`,
    );
  }
  lines.push('');

  if (r.notes.length > 0) {
    lines.push('#### Observations');
    lines.push('');
    for (const n of r.notes) lines.push(`- ${n}`);
    lines.push('');
  }
  return lines.join('\n');
}
