# Golden-image harness

Spec: [`10-Testing-Strategy.md` §5](../../docs/10-Testing-Strategy.md). This file records
the **pinned rasterizer image digests** (`10` §5.1) and the current state of the suite.

## Layout (`10` §5.1)

```
tests/golden/
├── cases/{blend,groups,clipping,masks,effects,mip,aa,recovery,psd}/
│      └── <subject>--<variant>--<depth>/case.toml
├── baseline/        ← the ONLY place a blessed image may live
├── artifacts/       ← gitignored; triptychs on failure
└── HARNESS.md       ← this file
```

Naming: `<subject>--<variant>--<depth>`, `--` between fields, `-` inside one. Blend
subjects use the PSD 4CC with trailing spaces stripped (`mul`, `div`, `sLit`), per
Spine §6. **Depth is mandatory** because A6 makes the render target depth-dependent —
the same scenario at 8- and 16-bit exercises different code.

## The rule (`10` §5.2)

> A golden is never blessed from our own output unless an independent authority verified
> that output first, and the evidence is committed alongside it.

Enforced structurally, not by convention:

| Mechanism                                                                                                                                                                               | Where                                       |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| `compare()` / `assert_golden()` have **no write path** to `baseline/`. A missing golden is a hard failure.                                                                              | `crates/psyclone-testkit/src/golden/mod.rs` |
| Blessing is a **separate binary** that refuses without `--origin`; refuses `human-blessed` without an `--evidence` file that exists; refuses `reference-impl` without a generator hash. | `pnpm golden:bless`                         |
| `origin = "reference-impl"` names `tools/gen-golden`, which has **no dependency on `psyclone-core`** — CI-enforced.                                                                     | `pnpm lint:arch`                            |
| `human-blessed` goldens carry `blessed_until` and **fail the build when expired**, before any pixel is compared.                                                                        | `Provenance::check_expiry`                  |

`PSYCLONE_PHASE` (default `phase-0`) is what the expiry is checked against, so CI can
advance the phase without editing every case file.

## Diffing (`10` §5.3)

ΔE2000 in Lab, matching `07` §13.3.2 so both tiers report in one unit. Reported per case:
mean, P99.9, max, the count and bounding box of over-threshold pixels, and **alpha
separately in output levels**. Per-test tolerances only, never a global one; a relaxed
tolerance without a `reason` fails schema validation.

The ΔE2000 implementation is itself checked against **Sharma, Wu & Dalal (2005)**'s
published test pairs — an external authority, for the same reason the images need one.

## Rasterizer pins (`10` §5.4)

**None yet, and that is correct for Phase 0.** `09` §4 Phase 0's scope-out list has no
GPU work beyond a capability probe, so there is no GPU output to stabilise. The table
below is the shape `10` §5.4 requires, to be filled before the first GPU golden lands.

| Backend         | CI rasterizer                                   | Pinned to                                    | Gate                  |
| --------------- | ----------------------------------------------- | -------------------------------------------- | --------------------- |
| CPU             | none — pure Rust, deterministic by construction | —                                            | **Blocking** (in use) |
| WebGPU, Linux   | lavapipe (Mesa)                                 | _container image digest — TBD, Phase 1_      | Blocking              |
| WebGPU, Windows | WARP (D3D12 reference)                          | _vendored DirectX Agility SDK version — TBD_ | Blocking              |
| WebGL2, all     | SwiftShader via ANGLE                           | _revision in the pinned Electron — TBD_      | Blocking              |
| Real GPUs       | the actual driver                               | —                                            | Advisory              |

> "**'Pinned' means pinned to the container-image digest, not a package name.** … A
> rasterizer that floats is not a fixed point." — `10` §5.4

Bumping a digest is a PR that re-runs the whole suite and is reviewed as a golden update
(`10` §5.5).

## Current state

The committed cases under `cases/harness/` exercise **the harness**, not the compositor —
there is no compositor in Phase 0. They have no blessed baselines, deliberately: a
baseline for a scenario nothing produces would be exactly the tautology `10` §5.2
forbids. `crates/psyclone-testkit/tests/golden_harness.rs` builds its fixtures in a
temporary directory, so no test can write into `baseline/`.

The blend cases (`cases/blend/**`) land with **P0-22**, alongside the scalar reference
implementation of `05` §14's 27 blend functions in `tools/gen-golden` — written _before_
the compositor so the oracle cannot be contaminated by the implementation (`09` §5.1).
