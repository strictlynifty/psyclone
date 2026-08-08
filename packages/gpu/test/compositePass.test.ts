/**
 * Multi-mode composite pass contract (no GL context).
 */
import { describe, expect, it } from 'vitest';

import { PRECOMPILE_BLEND_MODES } from '../src/webgl2/compositePass.js';
import permutations from '../shaders/generated/permutations.json';

describe('compositePass blend modes', () => {
  it('precompile set matches permutations.json names/modes', () => {
    const expected = permutations.precompileSet as readonly {
      blendMode: number;
      name: string;
    }[];
    expect(PRECOMPILE_BLEND_MODES.length).toBe(expected.length);
    for (const e of expected) {
      const hit = PRECOMPILE_BLEND_MODES.find((p) => p.mode === e.blendMode);
      expect(hit, `missing mode ${e.blendMode} ${e.name}`).toBeTruthy();
      expect(hit!.name).toBe(e.name);
    }
  });

  it('covers 27-mode index space claim for normative table', () => {
    expect(permutations.blendModes).toBe(27);
  });
});
