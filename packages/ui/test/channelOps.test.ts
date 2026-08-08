/**
 * Channel split/merge structure — P3-24.
 */
import { describe, expect, it } from 'vitest';

import {
  addAlphaChannel,
  addSpotChannel,
  buildChannelRowsWithExtras,
  canDeleteChannel,
  canSplitChannels,
  defaultRgbChannels,
  deleteChannel,
  duplicateExtraChannel,
  extractChannelGrayscaleRgba,
  mergeGrayscalePlanesRgba,
  mergeRoleFromLayerName,
  pickMergeLayerIds,
  pickMergeTabIds,
  planMergeChannels,
  planSplitChannels,
  setSpotSolidity,
} from '../src/panels/channels/channelOps.js';

describe('channelOps P3-24', () => {
  it('default RGB can split', () => {
    const ch = defaultRgbChannels();
    expect(canSplitChannels(ch)).toBe(true);
    const plan = planSplitChannels(ch);
    expect(plan.ok).toBe(true);
    if (plan.ok) {
      expect(plan.documents).toHaveLength(3);
      expect(plan.documents.map((d) => d.fromKind)).toEqual(['red', 'green', 'blue']);
    }
  });

  it('adversarial: missing blue cannot split', () => {
    const ch = defaultRgbChannels().filter((c) => c.kind !== 'blue');
    expect(canSplitChannels(ch)).toBe(false);
    expect(planSplitChannels(ch).ok).toBe(false);
  });

  it('merge requires r+g+b roles', () => {
    expect(
      planMergeChannels([
        { name: 'R', role: 'red' },
        { name: 'G', role: 'green' },
      ]).ok,
    ).toBe(false);
    const ok = planMergeChannels([
      { name: 'R', role: 'red' },
      { name: 'G', role: 'green' },
      { name: 'B', role: 'blue' },
    ]);
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(ok.channels.some((c) => c.kind === 'composite')).toBe(true);
  });

  it('pickMergeTabIds matches split tab titles', () => {
    const tabs = [
      { id: 't0', title: 'Photo' },
      { id: 't1', title: 'Red' },
      { id: 't2', title: 'Green' },
      { id: 't3', title: 'Blue' },
    ];
    expect(pickMergeTabIds(tabs)).toEqual({
      red: 't1',
      green: 't2',
      blue: 't3',
    });
    expect(pickMergeTabIds([{ id: 't1', title: 'Red' }])).toBeNull();
  });

  it('add alpha and spot are idempotent for alpha', () => {
    let ch = defaultRgbChannels();
    ch = addAlphaChannel(ch);
    const n = ch.length;
    ch = addAlphaChannel(ch);
    expect(ch.length).toBe(n);
    ch = addSpotChannel(ch, 'Pantone X');
    expect(ch.some((c) => c.kind === 'spot' && c.name === 'Pantone X')).toBe(true);
  });

  it('deleteChannel removes alpha/spot only', () => {
    let ch = defaultRgbChannels();
    ch = addAlphaChannel(ch);
    const alphaId = ch.find((c) => c.kind === 'alpha')!.id;
    expect(canDeleteChannel(ch, alphaId)).toBe(true);
    expect(canDeleteChannel(ch, 'ch-r')).toBe(false);
    const del = deleteChannel(ch, alphaId);
    expect(del.ok).toBe(true);
    if (del.ok) {
      expect(del.channels.some((c) => c.kind === 'alpha')).toBe(false);
    }
    expect(deleteChannel(ch, 'ch-rgb').ok).toBe(false);
  });

  it('spot channel has solidity and setSpotSolidity clamps', () => {
    let ch = addSpotChannel(defaultRgbChannels(), 'PMS', 50);
    const spot = ch.find((c) => c.kind === 'spot')!;
    expect(spot.solidity).toBe(50);
    expect(spot.colorRgb).toEqual([255, 0, 255]);
    ch = setSpotSolidity(ch, spot.id, 150);
    expect(ch.find((c) => c.id === spot.id)?.solidity).toBe(100);
    ch = setSpotSolidity(ch, spot.id, -5);
    expect(ch.find((c) => c.id === spot.id)?.solidity).toBe(0);
  });

  it('buildChannelRowsWithExtras keeps RGB and appends extras', () => {
    const rows = buildChannelRowsWithExtras([
      { id: 'ch-a1', name: 'Alpha 1', channelKind: 'alpha' },
      { id: 'ch-s1', name: 'PMS', channelKind: 'spot', solidity: 60 },
    ]);
    expect(rows.some((c) => c.kind === 'composite')).toBe(true);
    expect(rows.find((c) => c.id === 'ch-a1')?.kind).toBe('alpha');
    expect(rows.find((c) => c.id === 'ch-s1')?.solidity).toBe(60);
    expect(rows).toHaveLength(defaultRgbChannels().length + 2);
  });

  it('duplicateExtraChannel clones alpha/spot only', () => {
    const ch = addAlphaChannel(defaultRgbChannels());
    const alphaId = ch.find((c) => c.kind === 'alpha')!.id;
    const dup = duplicateExtraChannel(ch, alphaId);
    expect(dup.ok).toBe(true);
    if (dup.ok) {
      expect(dup.channels).toHaveLength(ch.length + 1);
      const row = dup.channels.find((c) => c.id === dup.newId);
      expect(row?.kind).toBe('alpha');
      expect(row?.name.endsWith(' copy')).toBe(true);
    }
    expect(duplicateExtraChannel(ch, 'ch-rgb').ok).toBe(false);
  });

  it('extractChannelGrayscaleRgba isolates components', () => {
    // One pixel: R=10 G=20 B=30 A=255
    const rgba = new Uint8Array([10, 20, 30, 255]);
    const r = extractChannelGrayscaleRgba(rgba, 1, 1, 0);
    expect([...r]).toEqual([10, 10, 10, 255]);
    const g = extractChannelGrayscaleRgba(rgba, 1, 1, 1);
    expect([...g]).toEqual([20, 20, 20, 255]);
    const b = extractChannelGrayscaleRgba(rgba, 1, 1, 2);
    expect([...b]).toEqual([30, 30, 30, 255]);
    // Adversarial: short buffer
    expect(extractChannelGrayscaleRgba(new Uint8Array(2), 1, 1, 0).length).toBe(0);
  });

  it('mergeGrayscalePlanesRgba rebuilds RGB', () => {
    const red = new Uint8Array([10, 10, 10, 255]);
    const green = new Uint8Array([20, 20, 20, 255]);
    const blue = new Uint8Array([30, 30, 30, 200]);
    const m = mergeGrayscalePlanesRgba(red, green, blue, 1, 1);
    expect([...m]).toEqual([10, 20, 30, 255]); // A from red plane
  });

  it('pickMergeLayerIds finds Red/Green/Blue names', () => {
    expect(
      pickMergeLayerIds([
        { id: '1', name: 'Red' },
        { id: '2', name: 'Green' },
        { id: '3', name: 'Blue' },
      ]),
    ).toEqual({ red: '1', green: '2', blue: '3' });
    expect(pickMergeLayerIds([{ id: '1', name: 'Red' }])).toBeNull();
    expect(mergeRoleFromLayerName('blue copy')).toBe('blue');
  });
});
