//! `pnpm codegen:types` — emit `packages/shared-types` from this crate.
//!
//! Spec: [`03-Architecture-Overview.md` §6.7]. The wire contract is an **artifact, not
//! a convention**: this binary is the only thing allowed to write
//! `packages/shared-types/src`, the output is **committed**, and CI re-runs the
//! generator and fails if the working tree differs (`10` §13.2 stage 0, "codegen
//! drift"). CLAUDE.md §10: hand-editing `shared-types` is a build failure.
//!
//! Three kinds of output:
//!
//! 1. `src/generated/*.ts` — `ts-rs` renderings of the wire structs and unions.
//! 2. `src/generated/brand.ts` — Spine §6's branded id and coordinate types. These are
//!    a *TypeScript* device with no Rust representation (Rust already has newtypes), so
//!    they are emitted from the template below rather than derived.
//! 3. `src/generated/errorCodes.ts` — ADR-021 rule 2's "generated table shared by Rust
//!    and TypeScript". Emitting it means the numbers cannot drift.

use std::fs;
use std::path::{Path, PathBuf};

use psyclone_protocol::boundary::{self, BoundaryFn};
use psyclone_protocol::envelope::{
    BatchAck, ChangeNotification, Command, CommandBatch, HistoryIntent, Query, QueryResult,
    TransactionMode,
};
use psyclone_protocol::error::{ContextValue, PsyError, PsyErrorCode};
use psyclone_protocol::geometry::{DevicePoint, DocPoint, DocRect, TileCoord, ViewPoint};
use psyclone_protocol::id::{DocumentId, HistoryEntryId, LayerId};
use psyclone_protocol::log::{LogLevel, LogRecord, LogSource, LogValue};
use psyclone_protocol::order::{FracIndex, LayerPosition};
use psyclone_protocol::patch::{BlobSlot, ContentHash, Json, LayerSpec, Patch, PropertyPath};
use psyclone_protocol::perf::{
    Backend, BoundaryClass, FRAME_PATH_PHASE_COUNT, FRAME_RING_CAPACITY, FrameRecord, PHASE_COUNT,
    Phase, PhaseSpan, TileCacheSnapshot,
};
use psyclone_protocol::version::{PROTOCOL_VERSION, ProtocolVersion};
use ts_rs::TS;

/// Header stamped on every emitted file. Loud on purpose.
const BANNER: &str = "// GENERATED FILE — DO NOT EDIT.\n\
     // Source: crates/psyclone-protocol. Regenerate with `pnpm codegen:types`.\n\
     // Spec: 03-Architecture-Overview.md §6.7. CI fails if this file differs from a\n\
     // fresh generation, exactly like a checked-in lockfile.\n";

/// Spine §6: "Core IDs: branded newtypes, never bare strings/numbers" and
/// "Coordinates: `DocPoint` / `ViewPoint` / `DevicePoint` — never a bare `{x,y}`".
///
/// `04` §2.2 fixes the *representation* of each id: `DocumentId`, `LayerId`,
/// `TileStoreId` and `TileKey` are branded strings; `ChannelId` is a branded number.
///
/// **What is *not* in this template.** `LayerId`, `DocumentId`, `HistoryEntryId` and
/// `FracIndex` have real Rust newtypes since P0-30 (ADR-029, ADR-030), so their
/// declarations come from `ts-rs` — see `crates/psyclone-protocol/src/ts_brand.rs`.
/// That is what `09` §4 Phase 0 exit criterion 14 means by "from the generator rather
/// than by hand": a type declared in *this* string is precisely the hand-written case.
/// The brands that remain here are the ones with no Rust representation to derive from.
const BRAND_TEMPLATE: &str = r#"
import type { DocumentId } from './DocumentId';
import type { LayerId } from './LayerId';

/**
 * The brand primitive. A `Brand<T, B>` is assignable to `T` but `T` is not assignable
 * to it, which is what stops a bare string being passed where a `LayerId` is required.
 * Spine §6: "Core IDs: branded newtypes, never bare strings/numbers".
 *
 * `LayerId`, `DocumentId`, `HistoryEntryId` and `FracIndex` are declared by ts-rs from
 * their Rust newtypes (ADR-029, ADR-030) in the same shape as this alias produces.
 */
export type Brand<T, B extends string> = T & { readonly __brand: B };

/** 04 §2.2. */
export type TileStoreId = Brand<string, 'TileStoreId'>;
/** 04 §2.2: `${TileStoreId}:${level}:${col}:${row}`. Globally unique tile address. */
export type TileKey = Brand<string, 'TileKey'>;
/** 04 §2.2. */
export type BlobRef = Brand<string, 'BlobRef'>;
/** 04 §2.2. */
export type ChannelId = Brand<number, 'ChannelId'>;
/** 03 §6.2. u64 in Rust; safe as a JS number below 2^53. */
export type Revision = Brand<number, 'Revision'>;
/** 03 §6.5. Bumped on every `WebAssembly.Memory.grow()`. Views minted at an older
 *  epoch are poison — see packages/core-bindings/src/tiles/TileLeaseManager.ts. */
export type MemoryEpoch = Brand<number, 'MemoryEpoch'>;

/**
 * Constructors. These are the ONLY sanctioned way to mint a branded value, so a
 * `grep` for `asLayerId(` finds every place raw data enters the typed world.
 *
 * `asLayerId` and `asDocumentId` do NOT validate: a `LayerId` is a 26-character
 * Crockford-base-32 ULID (ADR-029) and the core rejects anything else at the boundary
 * with `InvalidDocument`. The cast marks the entry point; the core is the check.
 */
export const asDocumentId = (v: string): DocumentId => v as DocumentId;
export const asLayerId = (v: string): LayerId => v as LayerId;
export const asTileStoreId = (v: string): TileStoreId => v as TileStoreId;
export const asBlobRef = (v: string): BlobRef => v as BlobRef;
export const asChannelId = (v: number): ChannelId => v as ChannelId;
export const asRevision = (v: number): Revision => v as Revision;
export const asMemoryEpoch = (v: number): MemoryEpoch => v as MemoryEpoch;

/** 04 §2.2: TileKey is a formatted address, so it gets a real constructor. */
export const asTileKey = (store: TileStoreId, level: number, col: number, row: number): TileKey =>
  `${store}:${level}:${col}:${row}` as TileKey;
"#;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let root = repo_root()?;
    let out = root.join("packages/shared-types/src");
    let generated = out.join("generated");

    // A stale file from a deleted type is drift too. Start clean.
    if generated.exists() {
        fs::remove_dir_all(&generated)?;
    }
    fs::create_dir_all(&generated)?;

    // 1. ts-rs renderings. `export_all_to` walks each type's dependency graph, so
    //    listing the roots is enough.
    PsyError::export_all_to(&out)?;
    PsyErrorCode::export_all_to(&out)?;
    ContextValue::export_all_to(&out)?;
    ProtocolVersion::export_all_to(&out)?;
    DocPoint::export_all_to(&out)?;
    ViewPoint::export_all_to(&out)?;
    DevicePoint::export_all_to(&out)?;
    DocRect::export_all_to(&out)?;
    TileCoord::export_all_to(&out)?;
    TransactionMode::export_all_to(&out)?;
    HistoryIntent::export_all_to(&out)?;
    Command::export_all_to(&out)?;
    CommandBatch::export_all_to(&out)?;
    BatchAck::export_all_to(&out)?;
    Query::export_all_to(&out)?;
    QueryResult::export_all_to(&out)?;
    ChangeNotification::export_all_to(&out)?;

    // P0-30 — Spine A7's identity, ordering and patch primitives (ADR-029/030/032).
    // `09` §4 Phase 0 exit criterion 14: "`packages/shared-types` exports `LayerId`,
    // `FracIndex`, `LayerPosition` and `Patch` **from the generator rather than by
    // hand**." Their `TS` impls live in the library (`crates/psyclone-protocol/src/
    // ts_brand.rs`), not in this binary, so they are emitted rather than templated.
    LayerId::export_all_to(&out)?;
    DocumentId::export_all_to(&out)?;
    HistoryEntryId::export_all_to(&out)?;
    FracIndex::export_all_to(&out)?;
    LayerPosition::export_all_to(&out)?;
    Json::export_all_to(&out)?;
    PropertyPath::export_all_to(&out)?;
    ContentHash::export_all_to(&out)?;
    BlobSlot::export_all_to(&out)?;
    LayerSpec::export_all_to(&out)?;
    Patch::export_all_to(&out)?;

    // P0-17 / P0-18 / P0-19 / P0-20 — the instrumentation vocabulary (`08` §B.4.1,
    // §B.4.2, §B.4.5; `03` §14.1). `08` §B.4.1 wants "the same shared record" written
    // from both languages and §B.4.2 "one enum, used by both languages"; emitting them
    // is what makes "the same" and "one" mechanical rather than aspirational.
    Phase::export_all_to(&out)?;
    PhaseSpan::export_all_to(&out)?;
    Backend::export_all_to(&out)?;
    TileCacheSnapshot::export_all_to(&out)?;
    FrameRecord::export_all_to(&out)?;
    BoundaryClass::export_all_to(&out)?;
    LogLevel::export_all_to(&out)?;
    LogSource::export_all_to(&out)?;
    LogValue::export_all_to(&out)?;
    LogRecord::export_all_to(&out)?;

    // ts-rs writes its own header; prepend ours so every generated file says so.
    stamp_banner(&generated)?;

    // 2. Spine §6 brands.
    fs::write(
        generated.join("brand.ts"),
        format!("{BANNER}{BRAND_TEMPLATE}"),
    )?;

    // 3. ADR-021 rule 2's shared error-code table.
    fs::write(generated.join("errorCodes.ts"), error_code_table())?;

    // 3b. `08` §B.4.5's boundary-crossing manifest and per-frame budgets (P0-19).
    fs::write(generated.join("boundary.ts"), boundary_table())?;
    // 3c. `08` §B.4.1/§B.4.2's ring shape, as constants both languages read (P0-17/18).
    fs::write(generated.join("perfConstants.ts"), perf_constants_file())?;

    // 4. The protocol version constant (03 §6.7) and the barrel.
    fs::write(
        generated.join("protocolConstants.ts"),
        protocol_version_file(),
    )?;
    fs::write(out.join("index.ts"), barrel(&generated)?)?;

    println!("codegen:types -> {}", out.display());
    Ok(())
}

/// Prepend [`BANNER`] to every `.ts` ts-rs just wrote.
fn stamp_banner(dir: &Path) -> std::io::Result<()> {
    for entry in fs::read_dir(dir)? {
        let path = entry?.path();
        if path.extension().is_some_and(|e| e == "ts") {
            let body = fs::read_to_string(&path)?;
            if !body.starts_with("// GENERATED FILE") {
                fs::write(&path, format!("{BANNER}{body}"))?;
            }
        }
    }
    Ok(())
}

/// ADR-021 rule 2: "Codes are assigned once, never reused, and listed in a generated
/// table shared by Rust and TypeScript."
fn error_code_table() -> String {
    let mut s = String::from(BANNER);
    s.push_str(
        "\n/**\n * ADR-021 rule 2 — the stable numeric code per PsyError variant.\n\
         \x20* Assigned once, never reused. 03 §6.6 is the behavioural table.\n */\n\
         export const PSY_ERROR_CODES = {\n",
    );
    for code in PsyErrorCode::all() {
        s.push_str(&format!("  {}: {},\n", code.as_str(), code.code()));
    }
    s.push_str("} as const;\n\n");
    s.push_str(
        "/** 03 §6.6 `CoreErrorCode`. Kept as a value so it can be iterated in tests\n\
         \x20*  (10 §8.1 `every_error_code_is_reachable`). */\n\
         export const PSY_ERROR_CODE_NAMES = [\n",
    );
    for code in PsyErrorCode::all() {
        s.push_str(&format!("  '{}',\n", code.as_str()));
    }
    s.push_str("] as const;\n\n");
    s.push_str(
        "/** Default retryability per 03 §6.6's class table. The core may still\n\
         \x20*  override it per error instance; this is the fallback. */\n\
         export const PSY_ERROR_RETRYABLE: Readonly<Record<string, boolean>> = {\n",
    );
    for code in PsyErrorCode::all() {
        s.push_str(&format!("  {}: {},\n", code.as_str(), code.is_retryable()));
    }
    s.push_str("};\n");
    s
}

/// `08` §B.4.5's manifest, emitted so the TypeScript counter validates against the same
/// table the Rust build scanned out of `crates/psyclone-wasm/src/lib.rs` (P0-19).
///
/// Without this, "every binding function is instrumented" would be a Rust-side property
/// and the TypeScript side would be counting whatever strings its callers happened to
/// pass. With it, `countCrossing('jsWasm', 'psy_qeury')` is a typo the test suite finds.
fn boundary_table() -> String {
    let mut s = String::from(BANNER);
    s.push_str(
        "\nimport type { BoundaryClass } from './BoundaryClass';\n\n\
         /**\n\
         \x20* 08 §B.4.5's per-frame crossing budgets: \"≤ 32 JS↔WASM crossings per frame\n\
         \x20* on the interaction path; ≤ 8 worker messages per frame; ≤ 4 renderer↔main\n\
         \x20* IPC round trips per frame\", to be tuned against measurement rather than\n\
         \x20* defended (OQ-08-07). Batch operations count as ONE crossing regardless of\n\
         \x20* how many tiles they cover.\n */\n\
         export const PER_FRAME_CROSSING_BUDGET: Readonly<Record<BoundaryClass, number>> = {\n",
    );
    for class in BoundaryClass::ALL {
        s.push_str(&format!(
            "  {}: {},\n",
            class.as_str(),
            class.per_frame_budget()
        ));
    }
    s.push_str("};\n\n");

    s.push_str(
        "/** One instrumented crossing site. */\n\
         export interface BoundarySite {\n\
         \x20 /** The exported name — also the site string the counter is called with. */\n\
         \x20 readonly name: string;\n\
         \x20 /** Which boundary it crosses. */\n\
         \x20 readonly cls: BoundaryClass;\n\
         \x20 /** `#[wasm_bindgen(start)]`: runs once at instantiation, not a countable\n\
         \x20  *  crossing. */\n\
         \x20 readonly lifecycle: boolean;\n\
         }\n\n\
         /**\n\
         \x20* Every `#[wasm_bindgen]` export, scanned out of\n\
         \x20* `crates/psyclone-wasm/src/lib.rs` by `crates/psyclone-protocol/build.rs`.\n\
         \x20* A new export appears here on the next build with no edit anywhere — which\n\
         \x20* is what stops one escaping instrumentation (08 §B.4.5, P0-19).\n */\n\
         export const BOUNDARY_SITES: readonly BoundarySite[] = [\n",
    );
    for f in boundary::MANIFEST {
        s.push_str(&format!(
            "  {{ name: '{}', cls: '{}', lifecycle: {} }},\n",
            f.name,
            f.class.as_str(),
            f.lifecycle
        ));
    }
    s.push_str("];\n\n");

    s.push_str(&format!(
        "/** Whether the build could read the wasm boundary source at all. */\n\
         export const BOUNDARY_SCAN_OK = {};\n\n\
         /** Exports the scan found without a counter increment. Empty on a healthy\n\
         \x20*  build; `crates/psyclone-protocol/tests/boundary_instrumentation.rs` is\n\
         \x20*  what fails when it is not. */\n\
         export const UNINSTRUMENTED_SITES: readonly string[] = [{}];\n",
        boundary::SCANNED_OK,
        boundary::uninstrumented()
            .iter()
            .map(|f: &&BoundaryFn| format!("'{}'", f.name))
            .collect::<Vec<_>>()
            .join(", "),
    ));
    s
}

/// `08` §B.4.1/§B.4.2 and `03` §14.1's fixed numbers, so the TypeScript ring cannot be
/// 500 frames while the Rust one is 600 (P0-17), and the drain timer cannot drift from
/// the interval ADR-022 specifies (P0-20).
fn perf_constants_file() -> String {
    let mut s = String::from(BANNER);
    s.push_str("\nimport type { Phase } from './Phase';\n\n");
    s.push_str(&format!(
        "/** 08 §B.4.1: \"a fixed-size ring buffer of the last **600 frames** (5 s at\n\
         \x20*  120 Hz), allocated once, never resized\". */\n\
         export const FRAME_RING_CAPACITY = {capacity};\n\n\
         /** The width of `FrameRecord.phases`. */\n\
         export const PHASE_COUNT = {phases};\n\n\
         /** How many of them are on the frame path (`InputDrain` … `Present`). */\n\
         export const FRAME_PATH_PHASE_COUNT = {on_path};\n\n\
         /** ADR-022's bounded core ring, in bytes. */\n\
         export const LOG_RING_BUDGET_BYTES = {log_budget};\n\n\
         /** 03 §14.1: the core ring is drained on a 250 ms timer. */\n\
         export const LOG_DRAIN_INTERVAL_MS = {drain};\n\n\
         /** 03 §14.1: the merged host-side ring the user can export. */\n\
         export const LOG_HOST_RING_RECORDS = {host_ring};\n\n",
        capacity = FRAME_RING_CAPACITY,
        phases = PHASE_COUNT,
        on_path = FRAME_PATH_PHASE_COUNT,
        log_budget = psyclone_protocol::log::RING_BUDGET_BYTES,
        drain = psyclone_protocol::log::DRAIN_INTERVAL_MS,
        host_ring = psyclone_protocol::log::HOST_RING_RECORDS,
    ));
    s.push_str(
        "/**\n\
         \x20* 08 §B.4.2's phases in order. Index into this array IS the index into\n\
         \x20* `FrameRecord.phases`, and the first `FRAME_PATH_PHASE_COUNT` entries are\n\
         \x20* the frame path in execution order.\n */\n\
         export const PHASES_IN_ORDER: readonly Phase[] = [\n",
    );
    for p in Phase::ALL {
        s.push_str(&format!("  '{}',\n", p.as_str()));
    }
    s.push_str("];\n");
    s
}

/// Emitted as `protocolConstants.ts`, **not** `protocolVersion.ts`: the ts-rs type is
/// already `ProtocolVersion.ts`, and macOS and Windows filesystems are case-insensitive,
/// so two files differing only in the first letter are the same file there. TypeScript
/// rejects it outright (TS1149) rather than letting it become a platform-specific bug.
fn protocol_version_file() -> String {
    format!(
        "{BANNER}\nimport type {{ ProtocolVersion }} from './ProtocolVersion';\n\n\
         /** 03 §6.7 — embedded in both the WASM artifact and the generated TS so a\n\
         \x20*  build mismatch is caught at the handshake. */\n\
         export const PROTOCOL_VERSION: ProtocolVersion = {{ major: {}, minor: {} }};\n",
        PROTOCOL_VERSION.major, PROTOCOL_VERSION.minor
    )
}

/// Re-export everything under `generated/` from one entry point.
fn barrel(generated: &Path) -> std::io::Result<String> {
    let mut names: Vec<String> = fs::read_dir(generated)?
        .filter_map(|e| e.ok())
        .map(|e| e.path())
        .filter(|p| p.extension().is_some_and(|x| x == "ts"))
        .filter_map(|p| p.file_stem().map(|s| s.to_string_lossy().into_owned()))
        .collect();
    names.sort();

    let mut s = String::from(BANNER);
    s.push_str("\n// @psyclone/shared-types — the generated wire contract (03 §6.7).\n");
    for n in &names {
        // `brand.ts`, `errorCodes.ts` and `protocolVersion.ts` carry runtime values;
        // the ts-rs files are type-only. `export *` covers both without a per-file list.
        s.push_str(&format!("export * from './generated/{n}';\n"));
    }
    Ok(s)
}

/// Walk up from `CARGO_MANIFEST_DIR` to the workspace root.
fn repo_root() -> Result<PathBuf, Box<dyn std::error::Error>> {
    let manifest = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
    manifest
        .ancestors()
        .find(|p| p.join("pnpm-workspace.yaml").is_file())
        .map(Path::to_path_buf)
        .ok_or_else(|| "could not locate the workspace root (no pnpm-workspace.yaml above)".into())
}
