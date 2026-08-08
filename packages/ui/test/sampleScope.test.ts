import { describe, expect, it } from 'vitest';

import { sampleScopeSettings } from '../src/viewport/sampleScope.js';

describe('sampleScopeSettings', () => {
  it('defaults Sample All Layers off', () => {
    expect(sampleScopeSettings.sampleAllLayers).toBe(false);
  });

  it('toggles', () => {
    sampleScopeSettings.sampleAllLayers = true;
    expect(sampleScopeSettings.sampleAllLayers).toBe(true);
    sampleScopeSettings.sampleAllLayers = false;
    expect(sampleScopeSettings.sampleAllLayers).toBe(false);
  });
});
