# ADR-004 appendix — GPU capability matrix

> **Status:** Living record. Produced by `node tests/e2e/probe-gpu.mjs`.
> **Parent:** ADR-004 (WebGPU primary, WebGL2 fallback). Related: ADR-026 / Spine A6, OQ-08-03, OQ-08-13.
> **Rule:** No CI gate depends on values here (`10` §10.1). A capability matrix is a record of the machine it ran on.

## Why this file exists

ADR-004's ladder is feature-detected at startup. This appendix is the **measurement log**: which backends answered, which formats are renderable, whether timestamp queries and float linear filtering exist. Agents re-run the probe on real hardware and commit updated PROBE blocks when the host class changes.

## Host class (manual)

| Field | Value |
|---|---|
| OS | Windows (this machine) |
| GPU | AMD Radeon RX 6400 (recorded by operator / agent) |
| Role | Developer workstation — **not** the formal 08 B.4.6 pinned reference laptop unless explicitly labelled as such |

## Probe configurations

Markers below are **generated**. Edit the probe source, not the interiors of the markers.

<!-- BEGIN PROBE: chromium-default -->

### Headless Chromium — default flags

**Recorded:** 2026-08-07 · **Runtime:** 151.0.7922.34

> Produced by `node tests/e2e/probe-gpu.mjs`. Everything between the PROBE
> markers is generated — edit the probe, not this block.

**Selected backend:** `webgl2` — ladder rung `webgl2`.

**Adapter:** ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)
**`MAX_TEXTURE_SIZE`:** 8192
**512×512 atlas pages per texture edge:** 16 (Spine A1 rule 4 — the GPU never sees a storage tile)
**Probe cost:** 8.7 ms

#### Fallback ladder (`05` §9.3)

| Rung | Available | Why |
|---|---|---|
| `webgpu-default` | no | `navigator.gpu` is undefined. |
| `webgpu-compatibility` | no | `navigator.gpu` is undefined. |
| `webgl2` | yes | WebGL2 with `EXT_color_buffer_float` is available. |
| `cpu` | yes | `05` §11 — the last rung is always available by construction. |

#### Render-target formats (ADR-026 / Spine A6)

| Backend | Format | Renderable | Filterable | Blendable | Evidence |
|---|---|---|---|---|---|
| WebGPU | — | — | — | — | backend not available |
| WebGL2 | RGBA16F | yes | yes | yes | renderable: measured via `checkFramebufferStatus` on an `RGBA16F` attachment (needs `EXT_color_buffer_float`); filterable: core in WebGL2 (`OES_texture_half_float_linear` promoted); blendable: core |
| WebGL2 | RGBA32F | yes | yes | yes | renderable: measured via `checkFramebufferStatus` on an `RGBA32F` attachment (needs `EXT_color_buffer_float`); filterable: `OES_texture_float_linear` (OQ-08-13); blendable: `EXT_float_blend` (not required — ADR-010 ping-pongs with blending disabled) |
| WebGL2 | 16-bit unorm storage | no | — | — | `EXT_texture_norm16` (R4 §4 marks availability `[UNVERIFIED]`) |

#### Timestamp-query availability matrix (OQ-08-03)

| Backend | Available | Mechanism | Resolution | Note |
|---|---|---|---|---|
| WebGPU | no | `none` | not measured | WebGPU is not present; OQ-08-03's matrix records the absence. |
| WebGL2 | no | `none` | not measured | `EXT_disjoint_timer_query_webgl2` is absent — no GPU timing on this configuration. `08` B.4.4 is specified defensively for this case. |

#### Observations

- `navigator.gpu` is undefined — WebGPU is not exposed at all in this runtime. ADR-004 anticipates this on Linux/AMD, Linux/X11 and Windows ARM64, where it is flag-gated (R4 §4).


<!-- END PROBE: chromium-default -->

<!-- BEGIN PROBE: chromium-angle-swiftshader -->

### Headless Chromium — `--use-angle=swiftshader` (software rasterizer)

**Recorded:** 2026-08-07 · **Runtime:** 151.0.7922.34

> Produced by `node tests/e2e/probe-gpu.mjs`. Everything between the PROBE
> markers is generated — edit the probe, not this block.

**Selected backend:** `webgl2` — ladder rung `webgl2`.

**Adapter:** ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)
**`MAX_TEXTURE_SIZE`:** 8192
**512×512 atlas pages per texture edge:** 16 (Spine A1 rule 4 — the GPU never sees a storage tile)
**Probe cost:** 9.5 ms

#### Fallback ladder (`05` §9.3)

| Rung | Available | Why |
|---|---|---|
| `webgpu-default` | no | `navigator.gpu` is undefined. |
| `webgpu-compatibility` | no | `navigator.gpu` is undefined. |
| `webgl2` | yes | WebGL2 with `EXT_color_buffer_float` is available. |
| `cpu` | yes | `05` §11 — the last rung is always available by construction. |

#### Render-target formats (ADR-026 / Spine A6)

| Backend | Format | Renderable | Filterable | Blendable | Evidence |
|---|---|---|---|---|---|
| WebGPU | — | — | — | — | backend not available |
| WebGL2 | RGBA16F | yes | yes | yes | renderable: measured via `checkFramebufferStatus` on an `RGBA16F` attachment (needs `EXT_color_buffer_float`); filterable: core in WebGL2 (`OES_texture_half_float_linear` promoted); blendable: core |
| WebGL2 | RGBA32F | yes | yes | yes | renderable: measured via `checkFramebufferStatus` on an `RGBA32F` attachment (needs `EXT_color_buffer_float`); filterable: `OES_texture_float_linear` (OQ-08-13); blendable: `EXT_float_blend` (not required — ADR-010 ping-pongs with blending disabled) |
| WebGL2 | 16-bit unorm storage | no | — | — | `EXT_texture_norm16` (R4 §4 marks availability `[UNVERIFIED]`) |

#### Timestamp-query availability matrix (OQ-08-03)

| Backend | Available | Mechanism | Resolution | Note |
|---|---|---|---|---|
| WebGPU | no | `none` | not measured | WebGPU is not present; OQ-08-03's matrix records the absence. |
| WebGL2 | yes | `ext-disjoint-timer-query-webgl2` | not measured | `EXT_disjoint_timer_query_webgl2` is present. `05` §9.3 marks it **unreliable**: only elapsed-time queries survive on WebGL2 and a `GPU_DISJOINT_EXT` event invalidates results silently. OQ-08-03 records availability; nothing may gate on it. |

#### Observations

- `navigator.gpu` is undefined — WebGPU is not exposed at all in this runtime. ADR-004 anticipates this on Linux/AMD, Linux/X11 and Windows ARM64, where it is flag-gated (R4 §4).


<!-- END PROBE: chromium-angle-swiftshader -->

<!-- BEGIN PROBE: chromium-webgpu-hardware -->

### Headless Chromium — WebGPU enabled (hardware path)

**Recorded:** 2026-08-07 · **Runtime:** 151.0.7922.34

> Produced by `node tests/e2e/probe-gpu.mjs`. Everything between the PROBE
> markers is generated — edit the probe, not this block.

**Selected backend:** `webgl2` — ladder rung `webgl2`.

**Adapter:** ANGLE (AMD, AMD Radeon RX 6400 (0x0000743F) Direct3D11 vs_5_0 ps_5_0, D3D11)
**`MAX_TEXTURE_SIZE`:** 16384
**512×512 atlas pages per texture edge:** 32 (Spine A1 rule 4 — the GPU never sees a storage tile)
**Probe cost:** 34.8 ms

#### Fallback ladder (`05` §9.3)

| Rung | Available | Why |
|---|---|---|
| `webgpu-default` | no | `navigator.gpu` is undefined. |
| `webgpu-compatibility` | no | `navigator.gpu` is undefined. |
| `webgl2` | yes | WebGL2 with `EXT_color_buffer_float` is available. |
| `cpu` | yes | `05` §11 — the last rung is always available by construction. |

#### Render-target formats (ADR-026 / Spine A6)

| Backend | Format | Renderable | Filterable | Blendable | Evidence |
|---|---|---|---|---|---|
| WebGPU | — | — | — | — | backend not available |
| WebGL2 | RGBA16F | yes | yes | yes | renderable: measured via `checkFramebufferStatus` on an `RGBA16F` attachment (needs `EXT_color_buffer_float`); filterable: core in WebGL2 (`OES_texture_half_float_linear` promoted); blendable: core |
| WebGL2 | RGBA32F | yes | yes | yes | renderable: measured via `checkFramebufferStatus` on an `RGBA32F` attachment (needs `EXT_color_buffer_float`); filterable: `OES_texture_float_linear` (OQ-08-13); blendable: `EXT_float_blend` (not required — ADR-010 ping-pongs with blending disabled) |
| WebGL2 | 16-bit unorm storage | yes | — | — | `EXT_texture_norm16` (R4 §4 marks availability `[UNVERIFIED]`) |

#### Timestamp-query availability matrix (OQ-08-03)

| Backend | Available | Mechanism | Resolution | Note |
|---|---|---|---|---|
| WebGPU | no | `none` | not measured | WebGPU is not present; OQ-08-03's matrix records the absence. |
| WebGL2 | yes | `ext-disjoint-timer-query-webgl2` | not measured | `EXT_disjoint_timer_query_webgl2` is present. `05` §9.3 marks it **unreliable**: only elapsed-time queries survive on WebGL2 and a `GPU_DISJOINT_EXT` event invalidates results silently. OQ-08-03 records availability; nothing may gate on it. |

#### Observations

- `navigator.gpu` is undefined — WebGPU is not exposed at all in this runtime. ADR-004 anticipates this on Linux/AMD, Linux/X11 and Windows ARM64, where it is flag-gated (R4 §4).


<!-- END PROBE: chromium-webgpu-hardware -->


<!-- BEGIN PROBE: chrome-stable-webgpu -->

### Google Chrome stable (headed) — WebGPU / hardware WebGL2

**Recorded:** 2026-08-07 · **Runtime:** 150.0.7871.189

> Produced by `node tests/e2e/probe-gpu.mjs`. Everything between the PROBE
> markers is generated — edit the probe, not this block.

**Selected backend:** `webgl2` — ladder rung `webgl2`.

**Adapter:** ANGLE (AMD, AMD Radeon RX 6400 (0x0000743F) Direct3D11 vs_5_0 ps_5_0, D3D11)
**`MAX_TEXTURE_SIZE`:** 16384
**512×512 atlas pages per texture edge:** 32 (Spine A1 rule 4 — the GPU never sees a storage tile)
**Probe cost:** 169.1 ms

#### Fallback ladder (`05` §9.3)

| Rung | Available | Why |
|---|---|---|
| `webgpu-default` | no | `navigator.gpu` is undefined. |
| `webgpu-compatibility` | no | `navigator.gpu` is undefined. |
| `webgl2` | yes | WebGL2 with `EXT_color_buffer_float` is available. |
| `cpu` | yes | `05` §11 — the last rung is always available by construction. |

#### Render-target formats (ADR-026 / Spine A6)

| Backend | Format | Renderable | Filterable | Blendable | Evidence |
|---|---|---|---|---|---|
| WebGPU | — | — | — | — | backend not available |
| WebGL2 | RGBA16F | yes | yes | yes | renderable: measured via `checkFramebufferStatus` on an `RGBA16F` attachment (needs `EXT_color_buffer_float`); filterable: core in WebGL2 (`OES_texture_half_float_linear` promoted); blendable: core |
| WebGL2 | RGBA32F | yes | yes | yes | renderable: measured via `checkFramebufferStatus` on an `RGBA32F` attachment (needs `EXT_color_buffer_float`); filterable: `OES_texture_float_linear` (OQ-08-13); blendable: `EXT_float_blend` (not required — ADR-010 ping-pongs with blending disabled) |
| WebGL2 | 16-bit unorm storage | yes | — | — | `EXT_texture_norm16` (R4 §4 marks availability `[UNVERIFIED]`) |

#### Timestamp-query availability matrix (OQ-08-03)

| Backend | Available | Mechanism | Resolution | Note |
|---|---|---|---|---|
| WebGPU | no | `none` | not measured | WebGPU is not present; OQ-08-03's matrix records the absence. |
| WebGL2 | yes | `ext-disjoint-timer-query-webgl2` | not measured | `EXT_disjoint_timer_query_webgl2` is present. `05` §9.3 marks it **unreliable**: only elapsed-time queries survive on WebGL2 and a `GPU_DISJOINT_EXT` event invalidates results silently. OQ-08-03 records availability; nothing may gate on it. |

#### Observations

- `navigator.gpu` is undefined — WebGPU is not exposed at all in this runtime. ADR-004 anticipates this on Linux/AMD, Linux/X11 and Windows ARM64, where it is flag-gated (R4 §4).


<!-- END PROBE: chrome-stable-webgpu -->

