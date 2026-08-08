import { describe, expect, it } from 'vitest';

import {
  builtinRegistries,
  registryCounts,
  registrySummary,
  tryRegisterExternal,
} from '../src/registry/index.js';

describe('registry P6-09', () => {
  it('lists built-in formats including svg/tga/hdr', () => {
    const r = builtinRegistries();
    const ids = r.formats.map((f) => f.id);
    expect(ids).toContain('svg');
    expect(ids).toContain('tga');
    expect(ids).toContain('hdr');
    expect(ids).toContain('psd');
  });

  it('refuses external registration', () => {
    expect(
      tryRegisterExternal({ id: 'evil', kind: 'tool', label: 'Evil' }),
    ).toBe(false);
  });

  it('summarises counts', () => {
    const c = registryCounts();
    expect(c.formats).toBeGreaterThanOrEqual(8);
    expect(registrySummary()).toContain('external closed');
  });
});
