# `src/main/native` — the `utilityProcess` host for the `.node` addon

**P0-13.** Component **C07** `NativeAddonHost` (`03` §4), **ADR-012**.

| File                 | Role                                                                                                                                                            |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `types.ts`           | `NativeCall` and `NativeCaps` — C07's two owned types — plus the request/response frames.                                                                       |
| `NativeAddonHost.ts` | Main-process side: forks the child, correlates requests, reports availability.                                                                                  |
| `nativeHostEntry.ts` | The child's entry point. Loads `psyclone-napi.<platform>-<arch>.node` and serves calls. A **second bundle entry** in `electron.vite.config.ts`, never imported. |

## The API discipline

Fill-my-buffer: **the caller allocates, the addon writes into the caller's buffer.** ADR-012, quoting `R4` §6 — V8's memory cage forbids externally-backed `ArrayBuffer`s since Electron 21, so an addon cannot `malloc()` a 500 MB image buffer and hand V8 a zero-copy view over it. Every data-returning entry point is a pair: `*ByteLen()` then `fill*(dest)`.

That contract holds at the **addon↔V8** boundary, which is inside the child. The **IPC** hop costs one structured-clone copy, because `R4` §3 verified that a `SharedArrayBuffer` cannot cross a process boundary in Electron and `utilityProcess.postMessage`'s transfer list takes `MessagePortMain`s, not `ArrayBuffer`s. That is correct rather than merely tolerated: the large payloads ADR-012 sends here (RAW decode, mmap scratch, large-file codecs) belong in the _core's_ memory in a renderer, so Phase 2+ hands the child a `MessagePortMain` to the document worker and the main process is never in the data path.

## Phase 0 state

The `.node` is produced by `pnpm build:napi` and is **absent from a fresh clone** — `09` §4's risk table says "the addon is empty in Phase 0 by design". The host reports `unavailable / not-built`, `03` §6.2's `CoreCapabilities.nativeAddon` is `false`, and the app runs. That is the tested path; the loaded path needs a runner that can launch Electron.

## Packaging

`electron-builder.yml` ships `native/**/*.node` and lists it under `asarUnpack` — a `.node` cannot be `dlopen`ed from inside an asar archive. `nativeHostEntry.ts`'s `CANDIDATE_DIRS` covers both the dev layout and `app.asar.unpacked/native/`.
