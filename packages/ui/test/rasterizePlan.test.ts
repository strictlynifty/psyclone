/**
 * Rasterize plan P3-31 — adversarial.
 */
import { describe, expect, it } from 'vitest';

import {
  formatRasterizeWarnings,
  planMirrorRasterize,
} from '../src/layers/rasterizePlan.js';

describe('rasterizePlan P3-31', () => {
  it('blocks groups', () => {
    const p = planMirrorRasterize(
      { id: 'g', name: 'G', kind: 'group' },
      'layer',
    );
    expect(p.canProceed).toBe(false);
    expect(p.warnings[0]).toMatch(/group/i);
  });

  it('blocks already-pixel for layer target', () => {
    const p = planMirrorRasterize(
      { id: 'p', name: 'P', kind: 'pixel' },
      'layer',
    );
    expect(p.canProceed).toBe(false);
  });

  it('smart object warns about filters', () => {
    const p = planMirrorRasterize(
      {
        id: 's',
        name: 'SO',
        kind: 'smartObject',
        smartFilters: [{}, {}, {}],
      },
      'smartObject',
    );
    expect(p.canProceed).toBe(true);
    expect(p.warnings.some((w) => /smart filter/i.test(w))).toBe(true);
  });

  it('type and shape warn about live params', () => {
    expect(
      planMirrorRasterize({ id: 't', name: 'T', kind: 'type' }, 'type').warnings.join(
        ' ',
      ),
    ).toMatch(/text|Type/i);
    expect(
      planMirrorRasterize({ id: 's', name: 'S', kind: 'shape' }, 'shape').warnings.join(
        ' ',
      ),
    ).toMatch(/shape/i);
  });

  it('vector mask without mask blocked', () => {
    const p = planMirrorRasterize(
      { id: 'p', name: 'P', kind: 'pixel' },
      'vectorMask',
    );
    expect(p.canProceed).toBe(false);
  });

  it('vector mask with mask can proceed', () => {
    const p = planMirrorRasterize(
      { id: 'p', name: 'P', kind: 'pixel', hasLayerMask: true },
      'vectorMask',
    );
    expect(p.canProceed).toBe(true);
  });

  it('formatRasterizeWarnings joins', () => {
    const p = planMirrorRasterize(
      { id: 't', name: 'Hi', kind: 'type' },
      'type',
    );
    expect(formatRasterizeWarnings(p).length).toBeGreaterThan(5);
  });

  it('layer style without style blocked', () => {
    const p = planMirrorRasterize(
      { id: 'p', name: 'P', kind: 'pixel', hasLayerStyle: false },
      'layerStyle',
    );
    expect(p.canProceed).toBe(false);
  });

  it('layer style with style can proceed and warns bake', () => {
    const p = planMirrorRasterize(
      { id: 'p', name: 'P', kind: 'pixel', hasLayerStyle: true },
      'layerStyle',
    );
    expect(p.canProceed).toBe(true);
    expect(p.warnings.join(' ')).toMatch(/bake|cleared|style/i);
  });

  it('blocks adjustment layers (no empty-shell success)', () => {
    const p = planMirrorRasterize(
      { id: 'a', name: 'Curves', kind: 'adjustment' },
      'layer',
    );
    expect(p.canProceed).toBe(false);
    expect(p.warnings.join(' ')).toMatch(/not implemented|Merge|Flatten/i);
  });
});
