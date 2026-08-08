# Phase 5 progress — Performance & iPad

**Last updated:** 2026-08-08  
**Tip:** `git log -1`

| ID | Status | Notes |
|---|---|---|
| P5-01 Part B profiling report | **DONE** | report + **product_profiles** criterion harness (brush/cache/memory; B.1 still GAP) |
| P5-02 Playbook entries | **DONE** | `bench/playbook-log.md` cites dab cache / proxy / predict triggers |
| P5-03 WebGPU compute + WebGL2 fallback | **DONE** | `shaders/compute/gaussian.{wgsl,frag.glsl}` + `packages/gpu/src/compute.ts` |
| P5-04 Dab cache + precision dial | **DONE** | `paint/dabcache.rs` default precision 3 |
| P5-05 Predicted input | **DONE** | `viewport/input/predict.ts` retractable IDs |
| P5-06 Scratch hardening + UI | **DONE** | checksum, free-hint Full, fsync policy, `scratch.tsx` |
| P5-07 Memory budget + MemoryBroker | **DONE** | active bias 1.5×, `memory.tsx` + live HUD wire |
| P5-08 Proxy Mode / View | **DONE (UI+core)** | `proxy.rs` + TS evaluate + non-dismissable badge + full-res action + reduced blit; core TileCache still preferred over host estimate |
| P5-09 16-bit pipeline | **DONE (U16/F32 paint + A6 clear/blit)** | 8↔16 tile convert + depth/load depth-aware; Image Mode converts paint; present allocates A6 composite RT; flatten still RGBA8; F32 paint refused; .psy persists working_depth |
| P5-10 Lr16/Lr32 ZIP prediction | **DONE** | `psd-ts/src/read/deep.ts` |
| P5-11 Display ICC napi | **DONE (Win+macOS+Linux)** | Windows ICM; macOS CGColorSpaceCopyICCData; Linux X11 `_ICC_PROFILE` dlopen; pure Wayland honest unavailable |
| P5-12 Crash recovery | **DONE** | journal force-kill test + `recovery.ts` |
| P5-13 Capacitor / iPad host | **SCAFFOLD** | CapacitorPlatformServices + ios/App README |
| P5-14 OPFS + 400 MiB + pressure | **DONE** | `pressure.rs` + `platform/scratch/opfs.ts` |
| P5-15 Touch UI | **DONE** | `app/touch/TouchShell.tsx` 44pt / 320pt dock |
| P5-16 Gestures | **DONE** | `gesture.ts` adopted set |
| P5-17 Apple Pencil | **DONE** | `pencil.ts` force/tilt |
| P5-18 Radial menu | **DONE** | `widgets/RadialMenu.tsx` |
| P5-19 Canvas budget 224 MB | **DONE** | `services/canvasbudget.ts` |
| P5-20 iPad packaging | **SCAFFOLD** | needs macOS / App Store (human) |
| P5-21 iPad B.5 report | **SCAFFOLD** | `bench/report-ipad.md` placeholders |

## Exit criteria honesty

| Criterion | Status |
|---|---|
| Reference desktop B.1 all pass | **Unmeasured** — report marks GAP |
| 400 MiB cache-thrash | **Code ready**; thrash bench not run here |
| 16-bit Exact tier 27-mode | Conversion + RT format wiring; full fixture still needed |
| iPad 30-min soak | Hardware / packaging residual |
| C7 compute fallback | Gaussian pair present |

## Verification

```
cargo test -p psyclone-core --lib   # 303+
cargo clippy -p psyclone-core --all-targets -- -D warnings
node tools/perf-report/phase5.mjs
```
