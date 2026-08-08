/**
 * Move tool options (module singleton — Rule 2: no pixels, session mirror free).
 * Mirrors Photoshop Auto-Select Layer on the Move options bar.
 */

export const moveToolSettings = {
  /** When true, pointer-down AABB hit-test sets the active layer before drag. */
  autoSelect: true as boolean,
};
