// GENERATED FILE — DO NOT EDIT.
// Source: crates/psyclone-protocol. Regenerate with `pnpm codegen:types`.
// Spec: 03-Architecture-Overview.md §6.7. CI fails if this file differs from a
// fresh generation, exactly like a checked-in lockfile.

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
