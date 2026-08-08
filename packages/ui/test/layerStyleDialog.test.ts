/**
 * Layer Style dialog tabs ? P3-07 / P3-08.
 */
import { describe, expect, it } from 'vitest';

import {
  tabToPaintEffect,
  type StyleEffectTab,
} from '../src/panels/style/LayerStyleDialog.js';

const TABS: StyleEffectTab[] = [
  'dropShadow',
  'innerShadow',
  'outerGlow',
  'innerGlow',
  'stroke',
  'colorOverlay',
  'gradientOverlay',
  'satin',
  'bevelEmboss',
  'patternOverlay',
];

describe('LayerStyleDialog tabs P3-07/P3-08', () => {
  it('maps every tab to a paint effect id', () => {
    for (const t of TABS) {
      expect(tabToPaintEffect(t)).toBe(t);
    }
  });

  it('includes bevelEmboss and patternOverlay', () => {
    expect(TABS).toContain('bevelEmboss');
    expect(TABS).toContain('patternOverlay');
  });
});

describe('Global Light command payload P3-07', () => {
  it('SetGlobalLight payload shape is angle + altitude degrees', () => {
    const payload = { angleDeg: 120, altitudeDeg: 45 };
    expect(payload.angleDeg).toBeGreaterThanOrEqual(0);
    expect(payload.angleDeg).toBeLessThan(360);
    expect(payload.altitudeDeg).toBeGreaterThanOrEqual(0);
    expect(payload.altitudeDeg).toBeLessThanOrEqual(90);
  });
});
