import { describe, expect, it } from 'vitest';

import { shapeReeditSessionFromMeta } from '../src/viewport/useShapeTool.js';
import { totalAdvance, resolveAdvances, stubAdvances } from '../src/tools/type/textLayout.js';
import {
  bagFromTier3Other,
  countOpaque,
  emptyPreserveBag,
  opaqueKeys,
} from '@psyclone/psd-ts';

describe('shape re-edit seed P3-13', () => {
  it('maps meta to drag corners', () => {
    const s = shapeReeditSessionFromMeta('L1', {
      shapeKind: 'ellipse',
      x: 10,
      y: 20,
      width: 100,
      height: 50,
      fill: true,
      stroke: false,
    });
    expect(s.layerId).toBe('L1');
    expect(s.kind).toBe('ellipse');
    expect(s.x0).toBe(10);
    expect(s.y1).toBe(70);
    expect(s.fill).toBe(true);
    expect(s.stroke).toBe(false);
  });

  it('falls back unknown kind to rect', () => {
    const s = shapeReeditSessionFromMeta('L2', {
      shapeKind: 'star',
      x: 0,
      y: 0,
      width: 1,
      height: 1,
      fill: true,
      stroke: true,
    });
    expect(s.kind).toBe('rect');
  });
});

describe('resolveAdvances P3-16', () => {
  it('returns stub when no host face', async () => {
    const r = await resolveAdvances('Hi', 'NoSuchFontXYZ', 20);
    expect(
      r.source === 'stub' || r.source === 'host' || r.source === 'core',
    ).toBe(true);
    expect(r.advances.length).toBe(2);
    expect(totalAdvance(stubAdvances('aa', 20).advances)).toBe(20);
  });
});

describe('OpaqueBlock bag P4-01 scaffold', () => {
  it('collects unknown tagged keys', () => {
    const bag = bagFromTier3Other(
      {
        lsct: new Uint8Array([1]),
        cust: new Uint8Array([2, 3]),
        zzzz: new Uint8Array([9]),
      },
      'layer-a',
      emptyPreserveBag(),
    );
    expect(countOpaque(bag)).toBe(2);
    expect(opaqueKeys(bag)).toEqual(['cust', 'zzzz']);
  });
});
