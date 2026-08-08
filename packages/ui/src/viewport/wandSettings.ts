/**
 * Magic Wand options — module singleton (Rule 2).
 */

export const wandSettings = {
  /** When true, flood-fill only 4-connected region; false = all similar colours. */
  contiguous: true as boolean,
  /** Soften binary edge (`06` §3.6 Anti-alias approx). Default on. */
  antiAlias: true as boolean,
};
