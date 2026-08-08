/**
 * `CoreHandle` — the surface the UI codes against.
 *
 * Spec: [`03-Architecture-Overview.md` §6.2]. This file is the TypeScript half of the
 * most important interface in the system (`03` §6): coarse, batched, serializable.
 * Spine Rule 3 — "design as if the boundary were a network hop, because on the iPad
 * shell it nearly is."
 *
 * # Phase 0 scope, and why the rest is absent rather than stubbed
 *
 * `03` §6.2 defines the full surface: `openDocument`, `createDocument`, `closeDocument`,
 * `beginInteraction`/`updateInteraction`/`commitInteraction`/`cancelInteraction`,
 * `subscribe`, `leaseTiles`, `setViewport`, `cancel`. Phase 0 has no document tree, no
 * tiles and no scheduler (`09` §4 Phase 0 scope-out), so the members that would need
 * them are **not declared**.
 *
 * That is a deliberate choice against the alternative — declaring the whole interface
 * with `todo()` bodies. `03` §6.7 makes the boundary a versioned artifact with a
 * handshake; an interface that advertises `openDocument` and rejects every call is a
 * lie the type system will help spread. Adding a member later is a `minor` bump
 * (`03` §6.7: "additive commands, additive query kinds"), which is exactly what the
 * versioning policy is designed to absorb.
 */

import type {
  BatchAck,
  Command,
  CommandBatch,
  ProtocolVersion,
  Query,
  QueryResult,
  Revision,
} from '@psyclone/shared-types';

import type { CoreError } from './protocol/error.js';
import type { Result } from './protocol/result.js';
import type { TileLeaseManager } from './tiles/TileLeaseManager.js';

/** `03` §6.2. */
export type BatchId = string & { readonly __brand: 'BatchId' };
/** `03` §6.2. */
export type JobId = string & { readonly __brand: 'JobId' };
/** `03` §6.2. */
export type InteractionId = string & { readonly __brand: 'InteractionId' };

export type { ProtocolVersion, Revision };

/**
 * `03` §6.2's capability report, negotiated at the handshake.
 *
 * Phase 0 fills in what it can honestly answer. `gpu` is `'none'` because `09` §4
 * Phase 0 scope-out permits nothing beyond a capability probe (P0-25), and `scratch` is
 * `'memory'` because neither OPFS nor the Node FS scratch store exists yet (Spine C4,
 * `04` §5.6). Reporting an aspirational capability here would be worse than reporting
 * none: every consumer branches on this.
 */
export interface CoreCapabilities {
  readonly threading: 'shared' | 'isolated';
  readonly simd: boolean;
  readonly gpu: 'webgpu' | 'webgl2' | 'none';
  readonly maxBitDepth: 8 | 16 | 32;
  /** `psyclone-napi` reachable (ADR-012). */
  readonly nativeAddon: boolean;
  readonly scratch: 'opfs' | 'nodefs' | 'memory';
  /** Granted by the `MemoryBroker` (`03` §5.1). Spine C3's byte ceiling. */
  readonly tileCacheBudgetBytes: number;
}

/** `03` §6.4's change feed. Phase 0 declares the subscription so consumers can be
 * written against it; the core emits nothing until there is something to change. */
export type Unsubscribe = () => void;

/** The Phase 0 `CoreHandle`. */
export interface CoreHandle {
  /** `03` §6.7 — compared at instantiation, before the first command. */
  readonly protocol: ProtocolVersion;
  readonly caps: CoreCapabilities;

  /**
   * The banner `09` §4 Phase 0 exit criterion 3 requires on screen:
   * `core 0.1.0 (wasm32-unknown-unknown)`, having crossed renderer → worker → wasm and
   * back.
   */
  versionBanner(): Promise<Result<string, CoreError>>;

  /** `03` §6.1 — queries are separate, asynchronous and never mutate. */
  query<Q extends Query>(q: Q): Promise<Result<QueryResult, CoreError>>;

  /**
   * `03` §6.3 — commands are batched, asynchronous and transactional. All of the batch
   * or none of it.
   */
  submit(batch: CommandBatch): Promise<Result<BatchAck, CoreError>>;

  /**
   * Shape text via core rustybuzz (**P3-15**). Optional host OpenType bytes as base64.
   * Coarse: one string + face blob, not per-glyph chatter.
   */
  shapeText?(request: {
    text: string;
    fontSize: number;
    fontB64?: string | null;
    faceIndex?: number;
  }): Promise<
    Result<
      {
        glyphIds: number[];
        advances: number[];
        fontSize: number;
        xOffsets: number[];
        yOffsets: number[];
      },
      CoreError
    >
  >;

  /**
   * Play a recorded Action against DocTree + paint (**P6-02**).
   * Action JSON is coarse (whole step list), not per-command chatter.
   */
  playAction?(action: {
    name: string;
    steps: readonly {
      commandId: string;
      params?: Record<string, unknown>;
      enabled?: boolean;
      modal?: boolean;
    }[];
  }): Promise<Result<boolean, CoreError>>;

  /**
   * Coarse artboard op on DocTree (**P6-15**). Payload is op-specific JSON.
   */
  artboardOp?(
    request: Record<string, unknown>,
  ): Promise<Result<unknown, CoreError>>;

  /**
   * Append to the open batch for a document. `03` §6.3: `CoreClient` "does not forward
   * `submit()` immediately. It maintains one open batch per document, appends to it,
   * and flushes on the earliest of" the four documented triggers.
   */
  enqueue(documentId: string, command: Command): void;

  /** Force the open batch out now — for a command that needs its ack before the UI can
   * proceed (Save, Undo, anything opening a modal). `03` §6.3 trigger (b). */
  flush(documentId: string): Promise<Result<BatchAck, CoreError> | null>;

  /** Zero-copy pixel access (`03` §6.5). `null` until a core is attached. */
  readonly tiles: TileLeaseManager | null;

  dispose(): Promise<void>;
}
