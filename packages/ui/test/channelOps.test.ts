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
});
