//! Command-log history — component **C36** (`03` §4).
//!
//! Spec: [`03-Architecture-Overview.md` §9] and **ADR-007**: a command log with COW
//! tile snapshots, **not** full-image snapshots. `03` §9.4 owns the byte budget;
//! `03` §9.3 owns coalescing.
//!
//! The storage primitive this depends on already exists: [`crate::tiles::TileSnapshot`]
//! (`04` §5.3) makes an undo step cost only the tiles actually touched.
//!
//! **Phase 0: nothing.** ADR-007 is settled and must not be relitigated (CLAUDE.md §9).
