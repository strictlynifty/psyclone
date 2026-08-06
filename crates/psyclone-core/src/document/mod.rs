//! Document tree, layer arena, ids, invariants, revision counter — component **C31**
//! (`03` §4).
//!
//! Spec: [`04-Document-Model.md` §2–§4, §10]. `Document::revision` is the
//! optimistic-concurrency token (`03` §6.3), and `assert_valid()` runs `04` §10's
//! `INV-01..41` in debug builds.
//!
//! **Identity is a ULID, not an arena index (ADR-029).** An earlier version of this
//! comment said `LayerId` was "an arena index + generation"; Spine **A7** item 1 settled
//! that the other way and `04` §2.3/§3.5 now carry the split, so the sentence was a
//! Spine contradiction and is removed rather than kept as history:
//!
//! * [`psyclone_protocol::LayerId`] is a **ULID** — 128 bits, client-generated, immutable
//!   for the node's life, persisted verbatim.
//! * [`psyclone_protocol::LayerHandle`] `{ index, generation }` is a **runtime
//!   accelerator**. `LayerArena` will keep a `HashMap<LayerId, LayerHandle>` and resolve
//!   once at the command-batch boundary; a handle may never appear in `.psy`, the plugin
//!   API, the undo log, the change feed or any reference that outlives the process
//!   (INV-41). It has no `Serialize` impl, so that is a compile error rather than a
//!   convention.
//! * Sibling order is [`psyclone_protocol::LayerPosition`] — `(parent, frac)` as one
//!   atomic property (ADR-030). `roots`/`children`/`parent` are **derived** indices,
//!   rebuilt from it and never serialized.
//!
//! **Phase 0: nothing else.** `09` §4 Phase 0 scope-out is explicit — no document
//! features. P0-04 asks only that the module directory exist so Phase 1 has somewhere to
//! land, and P0-30 put the *types* above in the protocol crate rather than guessing at the
//! structures that will hold them. CLAUDE.md §8: the data structures in `04` are
//! escalate-not-decide territory, so nothing is guessed here. The arena, the tree and
//! `apply(doc, cmd) -> Vec<Patch>` are P1-07 and P1-37.
