/**
 * P6-09 plugin registry seams — closed to external plugins.
 */
import { describe, expect, it } from 'vitest';

import {
  builtinRegistries,
  tryRegisterExternal,
} from '../src/registry/index.js';

describe('plugin registries', () => {
  it('seeds builtins including hdr format', () => {
    const r = builtinRegistries();
    expect(r.formats.some((f) => f.id === 'hdr')).toBe(true);
    expect(r.filters.some((f) => f.id === 'hdrToning')).toBe(true);
  });

  it('rejects external registration', () => {
    expect(
      tryRegisterExternal({ id: 'evil', kind: 'tool', label: 'Evil' }),
    ).toBe(false);
  });
});
