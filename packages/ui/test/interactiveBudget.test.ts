/**
 * Interactive budget scaffold — Phase 3 exit #3 (structure, not wall-clock gate).
 * Measures pure stack ops for 60 "layers" × 20 smart-filter stacks in JS;
 * paint flatten latency is measured in Rust style-stack bench.
 */
import { describe, expect, it } from 'vitest';

import {
  pushSmartFilter,
  reorderSmartFilter,
  setSmartFilterEnabled,
} from '../src/layers/smartFilters.js';

describe('interactive budget scaffold exit #3', () => {
  it('60 layer × filter stack ops complete under generous JS budget', () => {
    const t0 = performance.now();
    for (let layer = 0; layer < 60; layer++) {
      let stack: ReturnType<typeof pushSmartFilter> = [];
      for (let f = 0; f < 12; f++) {
        stack = pushSmartFilter(stack, 'gaussianBlur', f, `L${layer}-f${f}`);
      }
      stack = reorderSmartFilter(stack, 11, 0);
      stack = setSmartFilterEnabled(stack, stack[0]!.id, false);
      expect(stack).toHaveLength(12);
    }
    const ms = performance.now() - t0;
    // Not the product gate (that needs paint flatten) — adversarial: must finish.
    expect(ms).toBeLessThan(5_000);
  });
});
