/**
 * Eyedropper options — module singleton (Rule 2).
 */

import type { SampleSize } from '../color/sampleAverage.js';

export const eyedropperSettings = {
  /** Odd square sample size for composite average (Photoshop Sample Size). */
  sampleSize: 1 as SampleSize,
};
