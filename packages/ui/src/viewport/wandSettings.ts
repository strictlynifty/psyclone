/**
 * Magic Wand options — module singleton (Rule 2).
 * Sample Size is shared with the Eyedropper (`06` §3.6 / §4.3).
 */

import type { SampleSize } from '../color/sampleAverage.js';
import { eyedropperSettings } from './eyedropperSettings.js';

export const wandSettings = {
  /** When true, flood-fill only 4-connected region; false = all similar colours. */
  contiguous: true as boolean,
  /** Soften binary edge (`06` §3.6 Anti-alias approx). Default on. */
  antiAlias: true as boolean,
};

/** Read shared sample size (eyedropper module is canonical). */
export function wandSampleSize(): SampleSize {
  return eyedropperSettings.sampleSize;
}

/** Write shared sample size (keeps eyedropper + wand in lockstep). */
export function setWandSampleSize(size: SampleSize): void {
  eyedropperSettings.sampleSize = size;
}
