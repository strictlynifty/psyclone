/**
 * P6-15 artboard artb/artd encode/decode.
 */
import { describe, expect, it } from 'vitest';

import {
  backgroundToCode,
  buildArtboardGroupMarkers,
  codeToBackground,
  collectArtboardsFromTagged,
  decodeArtb,
  decodeArtd,
  encodeArtb,
  encodeArtd,
  nestLayersIntoArtboardGroups,
  buildArtboardGroupMarkers as buildMarkers,
  collectMembershipFromLayerOrder,
} from '../src/write/artboards.js';

describe('artboards PSD artb/artd', () => {
  const sample = {
    id: 'ab-1',
    name: 'Web',
    x: 10,
    y: 20,
    width: 1920,
    height: 1080,
    background: 'white' as const,
    presetName: 'Web 1920×1080',
  };

  it('background code round-trip', () => {
    expect(codeToBackground(backgroundToCode('black'))).toBe('black');
    expect(codeToBackground(backgroundToCode('transparent'))).toBe(
      'transparent',
    );
  });

  it('artb self-round-trip', () => {
    const raw = encodeArtb(sample);
    expect(raw[3]).toBe(1); // version
    const d = decodeArtb(raw, 'ab-1');
    expect(d).not.toBeNull();
    expect(d!.name).toBe('Web');
    expect(d!.x).toBe(10);
    expect(d!.y).toBe(20);
    expect(d!.width).toBe(1920);
    expect(d!.height).toBe(1080);
    expect(d!.background).toBe('white');
    expect(d!.presetName).toBe('Web 1920×1080');
  });

  it('artd list self-round-trip', () => {
    const raw = encodeArtd([
      sample,
      {
        id: 'ab-2',
        name: 'Phone',
        x: 0,
        y: 0,
        width: 390,
        height: 844,
        background: 'black',
      },
    ]);
    const list = decodeArtd(raw);
    expect(list).toHaveLength(2);
    expect(list[0]!.name).toBe('Web');
    expect(list[1]!.width).toBe(390);
    expect(list[1]!.background).toBe('black');
  });

  it('group markers open/close with artb on open', () => {
    const m = buildArtboardGroupMarkers([sample]);
    expect(m).toHaveLength(2);
    expect(m[0]!.sectionDivider).toBe(1);
    expect(m[0]!.artb!.length).toBeGreaterThan(20);
    expect(m[0]!.artd!.length).toBeGreaterThan(20);
    expect(m[1]!.sectionDivider).toBe(3);
  });

  it('nests member layers inside artboard open/close', () => {
    const boards = [
      sample,
      {
        id: 'ab-2',
        name: 'Phone',
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        background: 'black' as const,
      },
    ];
    const markers = buildMarkers(boards);
    const layers = [
      { name: 'A', kind: 'pixel' as const },
      { name: 'B', kind: 'pixel' as const },
      { name: 'C', kind: 'pixel' as const },
    ];
    const ids = ['L1', 'L2', 'L3'];
    const membership = new Map([
      ['L1', 'ab-1'],
      ['L3', 'ab-2'],
    ]);
    const nested = nestLayersIntoArtboardGroups(
      boards,
      layers,
      ids,
      membership,
      markers,
    );
    // open Web, A, close, open Phone, C, close, B unassigned
    const names = nested.map((x) => x.name);
    expect(names[0]).toBe('Web');
    expect(names[1]).toBe('A');
    expect(names[2]).toBe('</Web>');
    expect(names[3]).toBe('Phone');
    expect(names[4]).toBe('C');
    expect(names[5]).toBe('</Phone>');
    expect(names[6]).toBe('B');
  });

  it('collects membership from open/close nesting', () => {
    const boards = [sample];
    const artb = encodeArtb(sample);
    const mem = collectMembershipFromLayerOrder(
      [
        {
          name: 'Web',
          sectionDivider: 1,
          taggedBlocks: { artb },
        },
        {
          name: 'Inner',
          sectionDivider: null,
          taggedBlocks: {},
        },
        {
          name: '</Web>',
          sectionDivider: 3,
          taggedBlocks: {},
        },
        {
          name: 'Outer',
          sectionDivider: null,
          taggedBlocks: {},
        },
      ],
      boards,
    );
    expect(mem.get('Inner')).toBe('ab-1');
    expect(mem.has('Outer')).toBe(false);
  });

  it('collect prefers artd then artb', () => {
    const artd = encodeArtd([sample]);
    const fromArtd = collectArtboardsFromTagged([
      {
        name: 'G',
        sectionDivider: 1,
        taggedBlocks: { artd },
      },
    ]);
    expect(fromArtd).toHaveLength(1);
    expect(fromArtd[0]!.name).toBe('Web');

    const artb = encodeArtb(sample);
    const fromArtb = collectArtboardsFromTagged([
      {
        name: 'Layer board',
        sectionDivider: 1,
        taggedBlocks: { artb },
      },
    ]);
    expect(fromArtb).toHaveLength(1);
    expect(fromArtb[0]!.width).toBe(1920);
  });
});
