/**
 * Eyedropper tool — **P2-26**.
 */

import type { SampleSize, EyedropperScope } from '../../widgets/ColorPicker.js';
import { SAMPLE_SIZES } from '../../widgets/ColorPicker.js';

export interface EyedropperOptions {
  sampleSize: SampleSize;
  scope: EyedropperScope;
}

export const DEFAULT_EYEDROPPER: EyedropperOptions = {
  sampleSize: 1,
  scope: 'active',
};

export { SAMPLE_SIZES };
export type { SampleSize, EyedropperScope };
