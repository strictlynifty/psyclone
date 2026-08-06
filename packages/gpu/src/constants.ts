/**
 * The GPU backend's fixed sizes.
 *
 * Spec: Spine **A1** rule 4, **ADR-013**.
 */

/**
 * **512×512.** Spine A1 rule 4: "GPU work batches over 512×512 atlas pages composed of
 * storage tiles, so storage granularity and GPU granularity are independent."
 *
 * This is a *fixed* constant, and it is the one number in the pixel pipeline that is.
 * The storage `tileSize` is the opposite — a per-`TileStore` field persisted in `.psy`,
 * permitted values 64/128/256/512, defaulting to 128 (A1, ADR-013) — and CLAUDE.md §9
 * calls a hard-coded `128` "a bug that stays invisible until it meets a document
 * written at another size". One page therefore holds `(512 / tileSize)²` tiles, read
 * from the store, and **never** "4×4".
 */
export const ATLAS_PAGE_SIZE = 512;
